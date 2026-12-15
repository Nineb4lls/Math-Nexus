const test=require('node:test'),assert=require('node:assert/strict');
const {zenithProfile}=require('../server/access.cjs');
const grades={a:'2º Ano',b:'3º Ano',c:'4° Ano',d:'5º Ano',e:'6º Ano',f:'3ª série EM'};
const check=profile=>zenithProfile('uid',key=>profile[key],id=>grades[id]);
test('designated administrator uses verified Firebase email without a class assignment',async()=>{
  const identity={email:'gabrielbatista.cunha2006@gmail.com',emailVerified:true};
  const profile=verified=>zenithProfile('uid',()=>null,()=>null,{...identity,emailVerified:verified});
  assert.equal((await profile(true)).role,'admin');
  await assert.rejects(profile(false),{status:403});
});
test('administrators and verified class memberships',async()=>{
  assert.equal((await check({role:'admin'})).classId,null);
  for(const id of ['b','c','d'])assert.equal((await check({role:'student',turmaId:id})).classId,id);
  assert.equal((await check({role:'teacher',classIds:{0:'a',1:'d'}})).classId,'d');
  for(const profile of [{role:'teacher',classIds:['a','e']},{role:'student',classId:'f'},
    {role:'student',classId:'a'},{role:'student'},{role:'other',classId:'b'}]){
    await assert.rejects(check(profile),{status:403});
  }
});

test('Dev uses the account role, without administrative access or a class',async()=>{
  for(const role of ['dev','Dev'])assert.deepEqual(await check({role}),{uid:'uid',role:'dev',classId:null});
  await assert.rejects(check({role:'student',name:'Dev'}),{status:403});
});
