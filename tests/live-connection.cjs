'use strict';
// Read-only smoke checks. No real account, tokens or student data are used.
// Run manually after deployment: node tests/live-connection.cjs
const {randomBytes}=require('node:crypto');
const base='https://math-nexus-ten.vercel.app';
(async()=>{
  const checks=[
    ['session-required','/api/math/session',{},401],
    ['firebase-read-nonexistent-session','/api/math/session',{headers:{cookie:'__Host-math_session='+randomBytes(32).toString('base64url')}},401],
    ['portal-preflight','/api/math/launch',{method:'OPTIONS',headers:{origin:'https://www.nexuscnd.com.br'}},204],
    ['foreign-origin-blocked','/api/math/launch',{method:'OPTIONS',headers:{origin:'https://example.com'}},403]
  ];
  for(const [name,path,options,expected] of checks){
    const response=await fetch(base+path,{...options,signal:AbortSignal.timeout(25000)});
    const body=await response.text();
    const ok=response.status===expected&&(expected===204||response.headers.get('content-type')?.includes('application/json'));
    console.log(JSON.stringify({name,status:response.status,ok,body:body.slice(0,200)}));
    if(!ok)process.exitCode=1;
  }
})().catch(error=>{console.error(error.name,error.message);process.exitCode=1;});
