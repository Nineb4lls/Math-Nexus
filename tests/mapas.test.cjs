'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),vm=require('node:vm'),path=require('node:path');
const {builtInBank}=require('../server/planet-banks.cjs');
const {validateBank,startAttempt,submitAnswer,publicJourney}=require('../server/learning.cjs');
const bank=builtInBank('subtracao');
const correct=q=>q.choices.find(c=>c.id===q.answerId).text;
const at=(x,y)=>String.fromCharCode(65+x)+(1+y);
const code=s=>[s.charCodeAt(0)-65,+s[1]-1];
const section=n=>bank.questions.filter(q=>q.position===n);

test('Mapas e figuras has a unique illustration and four distinct answers for every item',()=>{
  assert.equal(bank.title,'Mapas e figuras');
  const groups=validateBank(bank);
  assert.equal(bank.questions.length,300);
  assert.equal(new Set(bank.questions.map(q=>q.prompt)).size,300);
  for(const g of groups){
    assert.equal(g.length,20);
    for(const id of ['c0','c1','c2','c3'])assert.equal(g.filter(q=>q.answerId===id).length,5);
  }
  const node=()=>({children:[],dataset:{},style:{},append(child){this.children.push(child);},setAttribute(k,v){this[k]=v;},replaceChildren(){this.children=[];}});
  const ctx={document:{createElementNS:node}};
  for(const file of ['mapas.js','atividades-ilustracoes.js']){
    vm.runInNewContext(fs.readFileSync(path.join(__dirname,'../dist',file),'utf8'),ctx);
  }
  const rendered=new Set();
  for(const q of bank.questions){
    assert.equal(new Set(q.choices.map(c=>c.text)).size,4);
    assert.ok(q.explanation&&q.art.alt);
    const root=node();
    ctx.drawActivityIllustration(root,{kind:'numeracy',lesson:q.art});
    const svg=root.children[0];
    assert.equal(svg['aria-label'],q.art.alt);
    assert.ok(svg.children.length>5);
    const geometry=JSON.stringify(svg.children);
    assert.doesNotMatch(geometry,/NaN|undefined/);
    rendered.add(geometry);
    if(q.art.cells){
      const {w,h,cells}=q.art;
      assert.equal(new Set(cells.map(s=>s.at)).size,cells.length);
      for(const {at:s} of cells){
        const [x,y]=code(s);
        assert.ok(x>=0&&x<w&&y>=0&&y<h);
      }
    }
  }
  assert.equal(rendered.size,300);
});

test('Map attempts preserve progress and draw one different reinforcement per position',()=>{
  const initial={planets:{soma:{completed:true}}};
  const record=startAttempt(initial,'subtracao',bank);
  const a=publicJourney(record).planets.subtracao.attempt;
  assert.equal(a.questions.length,15);
  assert.equal(startAttempt(record,'subtracao',bank).planets.subtracao.currentId,a.id);
  assert.equal(record.planets.soma.completed,true);
  for(const q of a.questions){
    assert.ok(q.art&&!q.answerId&&!q.explanation);
    const variant=record.planets.subtracao.attempts[a.id].practicePool[q.position-1];
    assert.equal(q.position,variant.position);
    assert.notEqual(variant.id,q.id);
  }
  const q=a.questions[0],wrong=q.choices.find(c=>c.id!==bank.questions.find(t=>t.id===q.id).answerId);
  submitAnswer(record,{planetId:'subtracao',attemptId:a.id,questionId:q.id,choiceId:wrong.id,requestId:a.id+':'+q.id,activeMs:1000});
  const practice=publicJourney(record).planets.subtracao.attempt.practice;
  assert.equal(practice.art.type,'mapas');
  assert.notEqual(practice.id,q.id);
  assert.ok(!practice.answerId);
});

test('Robot routes are counted independently by propagating totals at intersections',()=>{
  for(const q of section(12)){
    const {blocked,w,h}=q.art;
    const totals={A1:1};
    for(let y=0;y<=h;y++)for(let x=0;x<=w;x++){
      if(!x&&!y)continue;
      const dest=at(x,y);
      totals[dest]=[at(x-1,y),at(x,y-1)].reduce((sum,source)=>sum+(blocked.includes(source+dest)?0:(totals[source]||0)),0);
    }
    assert.equal(totals[at(w,h)],Number(correct(q)),q.id);
  }
  for(const q of section(14)){
    const {cells}=q.art;
    const find=k=>cells.find(o=>o.icon===k).at;
    const obstacles=new Set(cells.filter(o=>o.icon==='pedra').map(o=>o.at));
    const allowed=q.choices.filter(c=>{
      let [x,y]=code(find('robo'));
      for(const move of c.text.split(' ')){
        if(move==='↑')y++;else if(move==='↓')y--;else if(move==='←')x--;else if(move==='→')x++;
        else assert.fail(move);
        if(obstacles.has(at(x,y))||x<0||y<0||x>=q.art.w||y>=q.art.h)return false;
      }
      return at(x,y)===find('bandeira');
    });
    assert.deepEqual(allowed.map(o=>o.id),[q.answerId],q.id);
  }
});

test('Matching and resizing require the correct set of cells and the correct scale',()=>{
  for(const q of section(9)){
    const {mask,options}=q.art;
    assert.equal(options.filter(s=>s===mask).length,1);
    assert.equal(correct(q),'Figura '+(options.indexOf(mask)+1));
  }
  for(const q of [...section(10),...section(15)]){
    const {first,second,sizes:[a,b]}=q.art;
    assert.ok(/^[01]{25}$/.test(first)&&/^[01]{25}$/.test(second));
    const changed=Array.from(first,(v,i)=>v===second[i]?null:at(i%5,4-Math.floor(i/5))).filter(Boolean);
    const scale=b>a?'Ampliação':b<a?'Redução':'Cópia do mesmo tamanho';
    if(q.position===10)assert.equal(correct(q),changed.length?'Desenho alterado':scale);
    else{
      assert.equal(changed.length,1);
      assert.equal(correct(q),scale+' · '+changed[0],q.id);
    }
  }
});
