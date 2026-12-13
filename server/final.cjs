'use strict';
const {builtInBank}=require('./planet-banks.cjs');

// Four consecutive questions are tied to exactly one video, numbered from 1.
const levels=['easy','easy','medium','hard'];
function finalQuestions(pick,previous){
  const questions=[];
  function append(q){
    const i=questions.length;
    questions.push({...q,position:i+1,part:1+Math.floor(i/4),difficulty:levels[i%4]});
  }
  for(const id of ['soma','subtracao']){
    const bank=builtInBank(id).questions;
    const slots=new Set();
    for(const difficulty of levels){
      const pool=bank.filter(q=>q.difficulty===difficulty&&!slots.has(q.position)&&!previous?.questions.some(old=>old.id===q.id));
      const q=pool[pick(pool.length)];
      slots.add(q.position);append(structuredClone(q));
    }
  }
  function add(prompt,correct,others,art,format=String){
    const values=[...new Set([correct,...others,correct+1,correct+2,correct+3])].slice(0,4);
    for(let i=3;i>0;i--){
      const j=pick(i+1);[values[i],values[j]]=[values[j],values[i]];
    }
    const choices=values.map((n,i)=>({id:'c'+i,text:format(n)}));
    append({id:'final-q'+(questions.length+1),version:'final-v1',prompt,art,choices,answerId:choices[values.indexOf(correct)].id});
  }
  function column(a,op,b){
    const result=op==='+'?a+b:a-b;
    add('Qual é o resultado da operação?',result,[result+10,result-10,result+1],
      {type:'operacoes',model:'column',a:String(a),b:String(b),op,result:'?',alt:a+' '+op+' '+b+' = ?'});
  }
  function scale(left,right,x){
    add('Que número completa a igualdade?',x,[x+10,x-5,x+1],
      {type:'operacoes',model:'scale',left,right,alt:left+' = '+right});
  }
  // Mental maths and equalities without regrouping.
  const n=10+pick(9);
  scale(n+' + 10','10 + ?',n);
  column(96+pick(4),'−',32+pick(4));
  column(121+pick(4),'+',234+10*pick(3));
  const k=pick(5);
  scale((785+k)+' − 253','321 + ?',211+k);
  // Carrying, borrowing and a two-step problem.
  column(17+pick(3),'+',15+pick(4));
  column(42+10*pick(4),'−',16+pick(3));
  column(248+100*pick(3),'+',176+pick(4));
  const a=286+pick(7),b=157+pick(6),c=198+pick(7);
  add('A tripulação coletou mais cristais e depois usou alguns. Quantos sobraram?',a+b-c,[a+b,a+b+c,a-b+c],
    {type:'operacoes',model:'cards',list:[['gem','Início',a],['gem','Coletou',b],['gem','Usou',c]],tag:'',alt:'Início: '+a+'. Coletou '+b+'. Usou '+c+'.'});
  const pad=n=>String(n).padStart(2,'0');
  const clock=n=>pad(Math.floor(n/60))+':'+pad(n%60);
  function displays(entries){
    const items=[];
    entries.forEach(([label,value],i)=>{
      const x=entries.length===1?200:104+i*192;
      items.push(['r',x-88,47,176,108,13,'#14294A'],['t',x,76,label,15,'#CEE5FF'],
        ['r',x-78,91,156,52,8,'#0C1E34'],['t',x,116,value,26,'#7AF3D9']);
    });
    return {type:'tempo',model:'painel',w:400,h:202,items,alt:entries.map(e=>e.join(' ')).join('. ')};
  }
  const h=6+pick(5),m=32+pick(25);
  add('Quantas horas completas o relógio indica?',h,[h+1,h-1,h+2],displays([['RELÓGIO',clock(h*60+15)]]));
  add('Quantos minutos se passaram desde a última hora cheia?',m,[m-10,m+1,60-m],displays([['RELÓGIO',clock(840+m)]]));
  const afternoon=1+pick(5);
  add('Como registrar esse horário no formato de 24 horas?',afternoon+12,[afternoon,afternoon+11,afternoon+13],
    displays([['À TARDE',clock(afternoon*60+25)]]),n=>clock(n*60+25));
  const min=2+pick(5),sec=12+pick(35),seconds=min*60+sec;
  add('Quantos segundos o cronômetro registrou ao todo?',seconds,[min*100+sec,seconds-60,seconds+60],
    displays([['CRONÔMETRO',min+' min '+sec+' s']]));
  // Intervals: elapsed time, end time, crossing the hour and a break.
  const d=10+5*pick(6),start=480+5*pick(3);
  add('Quantos minutos durou o recreio?',d,[d+5,d-5,d+10],displays([['INÍCIO',clock(start)],['FIM',clock(start+d)]]));
  const begin=780+5*pick(4),finish=begin+20;
  add('A que horas termina a leitura?',finish,[finish+10,finish-10,begin],displays([['INÍCIO',clock(begin)],['DURAÇÃO','20 min']]),clock);
  const len=35+5*pick(6);
  add('A oficina terminou às 16h15. A que horas começou?',975-len,[975+len,965-len,985-len],
    displays([['DURAÇÃO',len+' min'],['FIM','16:15']]),clock);
  const pause=10+5*pick(4),total=85+5*pick(5);
  add('Durante a visita houve uma pausa de '+pause+' minutos. Quantos minutos de atividade houve, sem contar a pausa?',
    total-pause,[total,total+pause,total-pause-10],displays([['INÍCIO','09:40'],['FIM',clock(580+total)]]));
  return questions;
}
module.exports={finalQuestions};
