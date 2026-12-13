'use strict';

// One variant per skill. Keep the answer key and distractor shuffle on the server.
function lunarOperations(difficulty,pick){
  const hard=difficulty==='hard',questions=[];
  function add(prompt,answer,art,alt,errors){
    const position=questions.length+1;
    const values=[...new Set([answer,...errors,answer-10,answer+10,answer+1,answer-1])].filter(n=>n>=0).slice(0,4);
    for(let i=values.length-1;i>0;i--){
      const j=pick(i+1);
      [values[i],values[j]]=[values[j],values[i]];
    }
    const choices=values.map((n,i)=>({id:'abcd'[i],text:String(n)}));
    questions.push({id:'lua-ops-'+difficulty+'-'+position,version:'lua-ops-v1',
      position,difficulty,prompt,art:{type:'operacoes',...art,alt},choices,answerId:choices[values.indexOf(answer)].id});
  }
  function column(a,op,b){
    const answer=op==='+'?a+b:a-b;
    add('Resolva a conta. Qual é o resultado?',answer,{model:'column',a:String(a),b:String(b),op,result:'?'},
      a+' '+op+' '+b+' = ?',[answer-10,answer+10,answer+(hard?-100:1)]);
  }
  const cards=list=>({model:'cards',list,tag:''});
  if(!hard){
    column(124+10*pick(4),'+',138+pick(2));
    column(375+100*pick(4),'−',148+10*pick(3));
    const a=112+pick(7),b=131+10*pick(4);
    add('Duas naves trouxeram cristais. Quantos cristais elas trouxeram juntas?',a+b,
      cards([['gem','Nave A',a],['gem','Nave B',b]]),'Nave A: '+a+' cristais. Nave B: '+b+'.',[b-a,a+b+10,a+b-1]);
    const left=42+pick(8),more=28,start=35+pick(5),x=left+more-start;
    add('Quanto vale o ponto de interrogação para que os dois lados tenham o mesmo valor?',x,
      {model:'scale',left:left+' + '+more,right:start+' + ?'},left+' + '+more+' = '+start+' + ?',[left+more,left-start,x+10]);
    const n=56+pick(9);
    add('A nave ganhou 27 unidades de energia e depois usou 19. Com quantas unidades ficou?',n+8,
      {model:'trail',labels:[n,n+27,'?'],steps:['+27','−19']},'Início: '+n+'. Some 27 e subtraia 19.',[n+27,n+46,n-8]);
    const p=247+pick(6),q=164+pick(7);
    add('A equipe Azul coletou mais estrelas que a equipe Verde. Quantas a mais?',p-q,
      cards([['star','Azul',p],['star','Verde',q]]),'Azul: '+p+'. Verde: '+q+'.',[p+q,p-q+10,p-q-1]);
    const goal=400+100*pick(3),ready=212+pick(8);
    add('A biblioteca da estação quer atingir a meta indicada. Quantos livros ainda faltam?',goal-ready,
      cards([['book','Meta',goal],['book','Recebidos',ready]]),'Meta: '+goal+' livros. Recebidos: '+ready+'.',[goal+ready,goal-ready-10,goal-ready+1]);
  }else{
    column(368+100*pick(3),'+',257+10*pick(3));
    column(502+100*pick(4),'−',178+10*pick(3));
    const a=287+pick(8),b=169+pick(6),c=198+pick(7);
    add('A nave tinha cristais, coletou mais e usou alguns no pouso. Quantos sobraram?',a+b-c,
      cards([['gem','Início',a],['gem','Coletou',b],['gem','Usou',c]]),'Início: '+a+'. Coletou '+b+'. Usou '+c+'.',[a+b,a+b+c,a-b+c]);
    const end=305+pick(8),loss=178,gain=96;
    add('A estação gastou 178 unidades de energia e recuperou 96. Quantas unidades tinha antes dessas mudanças?',end+loss-gain,
      {model:'trail',labels:['?',end-gain,end],steps:['−178','+96']},'Início desconhecido. Subtraia 178 e some 96 para chegar a '+end+'.',[end-loss+gain,end+loss,end+gain]);
    const scores=[238+pick(8),197,184,159+pick(8)],gap=scores[0]+scores[1]-scores[2]-scores[3];
    add('Cada equipe jogou duas rodadas. Quantos pontos a equipe Sol precisa ganhar para empatar com a equipe Lua?',gap,
      {model:'score',a:'Lua',b:'Sol',scores},'Lua: '+scores[0]+' e 197. Sol: 184 e '+scores[3]+'.',[scores[0]-184,197-scores[3],gap+10]);
    const goal=800+100*pick(2),first=286+pick(9),second=357+pick(8);
    add('Depois das duas doações, quantos livros ainda faltam para atingir a meta?',goal-first-second,
      {model:'goal',icon:'book',goal,a:first,b:second,tag:'Livros recebidos',event:'doação'},
      'Meta: '+goal+'. Doações: '+first+' e '+second+'.',[first+second,goal-first,goal-second]);
    const n=412+pick(8),sub=165+pick(7),k=87;
    add('Qual número completa a igualdade?',n-sub-k,{model:'scale',left:n+' − '+sub,right:k+' + ?'},
      n+' − '+sub+' = '+k+' + ?',[n-sub,n-sub+k,n-k]);
  }
  return questions;
}
module.exports={lunarOperations};
