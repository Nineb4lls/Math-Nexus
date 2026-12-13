'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const read=file=>fs.readFileSync(path.join(__dirname,'../dist',file),'utf8');
function node(){
  return {children:[],dataset:{},style:{},append(el){this.children.push(el);},
    setAttribute(name,value){this[name]=value;},replaceChildren(){this.children=[];}};
}

test('Planeta 3 usa o mesmo identificador, com ilustrações acessíveis na demonstração e no Nexus',()=>{
  const ctx={document:{createElementNS:node},PLANET_ONE_QUESTIONS:[],PLANET_ONE_VERSION:'test'};
  const html=read('index.html');
  let last=-1;
  for(const file of ['mapas.js','operacoes.js','atividades-ilustracoes.js','atividades.js']){
    const index=html.indexOf('src="'+file+'"');
    assert.ok(index>last);
    last=index;
    vm.runInNewContext(read(file),ctx);
  }
  vm.runInNewContext(read('planetas.js'),ctx);
  const world=vm.runInNewContext('WORLDS[2]',ctx);
  assert.equal(world.id,'multiplicacao');
  assert.equal(world.nome,'Adição e subtração');
  const {title,items}=vm.runInNewContext('ACTIVITY_CONTENT.multiplicacao',ctx);
  assert.equal(title,world.nome);
  assert.equal(items.length,world.perguntas.length);
  const remote={kind:'numeracy',lesson:{type:'operacoes',model:'cards',list:[['book','Ontem',16],['book','Hoje',29]],alt:'Livros lidos em dois dias.'}};
  for(const item of [...items,remote]){
    const root=node();
    ctx.drawActivityIllustration(root,item);
    const svg=root.children[0];
    assert.equal(svg['aria-label'],item.lesson.alt);
    assert.ok(svg.children.length>5);
    assert.doesNotMatch(JSON.stringify(svg.children),/NaN|undefined|Infinity/);
  }
});
