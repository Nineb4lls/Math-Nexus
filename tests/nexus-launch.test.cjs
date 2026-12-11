const test=require('node:test'),assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs'),path=require('node:path');
const {webcrypto,createHash}=require('node:crypto');
const source=fs.readFileSync(path.join(__dirname,'../dist/nexus-launch.js'),'utf8');
test('launch verifier stays in Math tab and messages require exact portal, window and request',async()=>{
  let listener,sent,timerCleared=false,resolveReady;
  const ready=new Promise(r=>resolveReady=r),portal={postMessage(data,origin){sent={data,origin};resolveReady();}};
  const context=vm.createContext({crypto:webcrypto,TextEncoder,Uint8Array,btoa:s=>Buffer.from(s,'binary').toString('base64'),
    setTimeout:()=>1,clearTimeout:()=>timerCleared=true,
    window:{opener:portal,addEventListener:(name,fn)=>listener=fn,removeEventListener:()=>listener=null}});
  vm.runInContext(source,context);const result=context.receiveNexusLaunch();await ready;
  assert.equal(sent.origin,'https://www.nexuscnd.com.br');assert.equal(sent.data.verifier,undefined);
  const data={type:'math-nexus:authorization',requestId:sent.data.requestId,code:'code'};
  listener({origin:'https://evil.invalid',source:portal,data});assert.ok(listener);
  listener({origin:sent.origin,source:{},data});assert.ok(listener);
  listener({origin:sent.origin,source:portal,data:{...data,requestId:'wrong'}});assert.ok(listener);
  listener({origin:sent.origin,source:portal,data});const grant=await result;
  assert.equal(grant.code,'code');assert.equal(createHash('sha256').update(grant.verifier).digest('base64url'),sent.data.challenge);assert.equal(timerCleared,true);assert.equal(listener,null);
});
test('embedded launch accepts the parent message and preserves the refusal reason',async()=>{
  let listener,ready;
  const announced=new Promise(resolve=>{ready=resolve;});
  const parent={postMessage:(data,origin)=>ready({data,origin})};
  const sandbox={crypto:webcrypto,TextEncoder,Uint8Array,btoa:s=>Buffer.from(s,'binary').toString('base64'),
    setTimeout:()=>1,clearTimeout:()=>{},window:{parent,opener:null,addEventListener:(_,fn)=>{listener=fn;},removeEventListener:()=>{}}};
  const context=vm.createContext(sandbox);vm.runInContext(source,context);
  const grant=context.receiveNexusLaunch(),{data,origin}=await announced;
  const error={type:'math-nexus:error',requestId:data.requestId,message:'Turma fora das séries atendidas.'};
  listener({source:{},origin,data:error});
  listener({source:parent,origin,data:error});
  await assert.rejects(grant,/Turma fora/);
});
