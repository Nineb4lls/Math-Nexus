'use strict';
const {ExternalAccountClient}=require('google-auth-library');
const {getVercelOidcToken}=require('@vercel/oidc');
const {initializeApp,deleteApp}=require('firebase-admin/app');
const {randomUUID}=require('node:crypto');
const {zenithProfile}=require('./access.cjs');
const {getDatabase}=require('firebase-admin/database');
const {getAuth}=require('firebase-admin/auth');
const {ApiError}=require('./learning.cjs');
let services;
function getServices(){
  if(services)return services;
  const env=process.env;
  for(const name of ['GCP_PROJECT_NUMBER','GCP_WORKLOAD_IDENTITY_POOL_ID','GCP_WORKLOAD_IDENTITY_POOL_PROVIDER_ID','GCP_SERVICE_ACCOUNT_EMAIL']){
    if(!env[name])throw new ApiError(503,'Integração ainda não configurada.');
  }
  const resource=`iam.googleapis.com/projects/${env.GCP_PROJECT_NUMBER}/locations/global/workloadIdentityPools/${env.GCP_WORKLOAD_IDENTITY_POOL_ID}/providers/${env.GCP_WORKLOAD_IDENTITY_POOL_PROVIDER_ID}`;
  const client=ExternalAccountClient.fromJSON({
    type:'external_account',audience:'//'+resource,subject_token_type:'urn:ietf:params:oauth:token-type:jwt',
    token_url:'https://sts.googleapis.com/v1/token',
    service_account_impersonation_url:`https://iamcredentials.googleapis.com/v1/projects/-/serviceAccounts/${env.GCP_SERVICE_ACCOUNT_EMAIL}:generateAccessToken`,
    subject_token_supplier:{getSubjectToken:()=>getVercelOidcToken({audience:'https://'+resource})},
    scopes:['https://www.googleapis.com/auth/firebase.database','https://www.googleapis.com/auth/userinfo.email','https://www.googleapis.com/auth/cloud-platform']
  });
  const app=initializeApp({projectId:'portalcnd',databaseURL:'https://portalcnd-default-rtdb.firebaseio.com',
    credential:{getAccessToken:async()=>{const {token}=await client.getAccessToken();if(!token)throw new Error('No access token');return {access_token:token,expires_in:Math.max(1,Math.floor(((client.credentials.expiry_date||Date.now()+60000)-Date.now())/1000))};}},
    // Application-level guard, not an IAM boundary. See deployment notes.
    databaseAuthVariableOverride:{uid:'math-nexus-server',token:{math_backend:true}}
  },'math-nexus-server');
  const db=getDatabase(app),auth=getAuth(app);
  services={
    auth,
    directory:async path=>(await db.ref(path).get()).val(),
    async roster(classId){
      const lists=await Promise.all(['classId','turmaId'].map(field=>db.ref('usuarios').orderByChild(field).equalTo(classId).once('value')));
      return Object.assign({},...lists.map(s=>s.val()));
    },
    async profile(uid,identity){
      // Use the verified account's existing permission to read its own enrollment.
      const reader=initializeApp({...app.options,credential:app.options.credential,
        databaseAuthVariableOverride:{uid}},'zenith-profile-'+randomUUID());
      try{
        const scoped=getDatabase(reader),profile=scoped.ref('usuarios').child(uid);
        return await zenithProfile(uid,k=>profile.child(k).get().then(s=>s.val()),
          id=>scoped.ref('classes').child(id).child('grade').get().then(s=>s.val()),identity);
      }finally{await deleteApp(reader);}
    },
    get:async path=>(await db.ref('math_nexus/'+path).get()).val(),
    set:(path,value)=>db.ref('math_nexus/'+path).set(value),
    watch(path,update,onError){
      const ref=db.ref('math_nexus/'+path), cb=snap=>update(snap.val());
      ref.on('value',cb,onError);
      return ()=>ref.off('value',cb);
    },
    async transaction(path,update){
      const ref=db.ref('math_nexus/'+path);let problem;
      // Keep the current snapshot in the RTDB cache until the transaction ends.
      let listener;
      try{
        await new Promise((resolve,reject)=>{listener=ref.on('value',()=>resolve(),reject);});
        const result=await ref.transaction(value=>{problem=null;try{return update(value);}catch(error){problem=error;return;}},undefined,false);
        if(problem)throw problem;
        if(!result.committed)throw new ApiError(409,'Atualização não confirmada. Tente novamente.');
        return result.snapshot.val();
      }finally{if(listener)ref.off('value',listener);}
    }
  };
  return services;
}
module.exports={getServices};
