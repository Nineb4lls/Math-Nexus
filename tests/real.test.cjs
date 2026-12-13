const test=require('node:test'),assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs'),path=require('node:path');
const node=tag=>({tag,dataset:{},style:{},children:[],setAttribute(k,v){this[k]=v},append(n){this.children.push(n)},replaceChildren(){this.children=[]}});
const ctx=vm.createContext({document:{createElementNS:(_,tag)=>node(tag)}});
for(const f of ['mapas','atividades-ilustracoes'])vm.runInContext(fs.readFileSync(path.join(__dirname,'../dist',f+'.js'),'utf8'),ctx);
test('ilustrações do real mantêm valor, ordem e repetição de moedas e cédulas',()=>{
  for(const amount of [5,10,25,50,100,200,500,1000,2000,5000,10000,20000]){
    const root=node('div');
    ctx.drawNumeracyIllustration(root,{type:'real',rows:[{label:'Pagamento',money:[amount,amount]},{label:'Troco',money:[5]}]});
    const items=root.children[0].children;
    assert.deepEqual(items.filter(i=>i.tag==='image').map(i=>i.href),[amount,amount,5].map(n=>'assets/real/'+n+'.jpg'));
  }
});
test('a cantina exibe preços em reais com dois algarismos nos centavos',()=>{
  const root=node('div');
  ctx.drawNumeracyIllustration(root,{type:'real',board:'cantina',prices:[{item:'Suco',cents:305},{item:'Bolo',cents:500}]});
  assert.deepEqual(root.children[0].children.filter(x=>x.tag==='text').map(x=>x.textContent).slice(1),['Suco','R$ 3,05','Bolo','R$ 5,00']);
});
