const test=require('node:test'),assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs');
const source=fs.readFileSync(require('node:path').join(__dirname,'../dist/nexus-boot.js'),'utf8');
async function boot(hash,{fail=false}={}){
  const loaded=[],screens=[],root={inert:false},calls=[];let replaced;
  const element=()=>({append(...c){this.children=c;},setAttribute(){},remove(){this.removed=true;}});
  const context=vm.createContext({URLSearchParams,location:{hash,pathname:'/',search:''},history:{replaceState(a,b,url){replaced=url;}},
    MATH_NEXUS_CONFIG:{integrated:false},WORLDS:[],ACTIVITY_CONTENT:{},applyNexusJourney:()=>({}),
    mountRanking(client){assert.equal(client,context.MathNexusConnection);},
    receiveNexusLaunch:async()=>({code:'secret',verifier:'verifier'}),
    NexusClient:class{async connect(code){calls.push(code);if(fail)throw Error('Sessão inválida');this.journey={};}},
    document:{createElement:element,getElementById:()=>root,body:{append:e=>screens.push(e)},head:{append:e=>loaded.push(e.src)}}});
  await vm.runInContext(source,context);return {loaded,screens,root,calls,replaced,context};
}
test('demo loads without contacting authentication',async()=>{
  const result=await boot('');assert.deepEqual(result.loaded,['jogo.js']);assert.equal(result.calls.length,0);
});
test('bound launch keeps integrated mode on reload and rejects obsolete URL grants',async()=>{
  const obsolete=await boot('#nexus_code=secret');assert.equal(obsolete.replaced,'/#nexus=1');assert.equal(obsolete.loaded.length,0);
  const result=await boot('#nexus=1&connect=1');assert.equal(result.replaced,'/#nexus=1');assert.deepEqual(result.calls,['secret']);assert.deepEqual(result.loaded,['jogo.js']);
  const reload=await boot('#nexus=1');assert.deepEqual(reload.calls,[undefined]);assert.ok(reload.context.MathNexusConnection);
});
test('invalid session blocks integrated game without falling back to demo',async()=>{
  const result=await boot('#nexus=1',{fail:true});assert.equal(result.loaded.length,0);assert.equal(result.root.inert,true);
  assert.equal(result.screens[0].children[2].href,'https://www.nexuscnd.com.br/');assert.equal(result.screens[0].children[2].hidden,false);
});
