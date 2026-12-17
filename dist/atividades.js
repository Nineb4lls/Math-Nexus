"use strict";

// Presentation metadata only. Questions, answers and saved progress remain in
// WORLDS and jogo.js; the diagrams never calculate or reveal the answer.
const ACTIVITY_CONTENT={
  soma:{title:"Números até 9 999",items:PLANET_ONE_QUESTIONS.map(q=>({unit:"",kind:"numeracy",lesson:q.art,story:q.story,prompt:q.question,questionId:q.id,alt:q.art.alt}))},
  subtracao:{title:"Mapas e figuras",items:[
    {model:"street",houses:[4,6,3,2,8,7,1,5],alt:"De cima para baixo, casas 4, 6, 3 e 2 na primeira fileira e 8, 7, 1 e 5 na segunda."},
    {model:"signs",panel:[2,1,0,5],alt:"Placas numeradas em ordem, com setas para a esquerda, para a direita, em frente e para a direita com faixa de proibição."},
    {model:"grid",w:5,h:4,cells:[{at:"D3",icon:"estrela"}],alt:"Malha com uma estrela em D3. Linhas numeradas de baixo para cima."}
  ].map(art=>({unit:"",kind:"numeracy",lesson:{type:"mapas",...art},alt:art.alt}))},
  multiplicacao:{title:"Adição e subtração",items:[
    {model:"sets",icon:"star",a:6,b:2,join:true,alt:"Duas fileiras de estrelas. Seis na primeira e duas na segunda."},
    {model:"scale",left:"18 + 9",right:"30 − ?",alt:"Balança em equilíbrio. À esquerda, 18 + 9. À direita, 30 − ?."},
    {model:"column",a:"163",op:"+",b:"258",result:"?",alt:"Conta em colunas de centenas, dezenas e unidades. 163 + 258."}
  ].map(art=>({unit:"",kind:"numeracy",lesson:{type:"operacoes",...art},alt:art.alt}))},
  divisao:{title:"Divisão",items:[
    {unit:"sondas por rota",kind:"divide",prop:"routes",groups:[{count:24,label:"24 sondas",detail:"para distribuir"},{count:4,label:"4 rotas",detail:"com a mesma quantidade"}]},
    {unit:"amostras por caixa",kind:"divide",prop:"boxes",groups:[{count:35,label:"35 amostras",detail:"para guardar"},{count:5,label:"5 caixas",detail:"com a mesma quantidade"}]},
    {unit:"minutos por setor",kind:"sectors",groups:[{label:"32 minutos",detail:"de observação"},{label:"8 setores",detail:"com o mesmo tempo"}]}
  ]},
  nucleo:{title:"Desafio final",items:[
    {unit:"cristais",kind:"bins",groups:[{count:8,label:"8 cristais",detail:"caixa 1"},{count:8,label:"8 cristais",detail:"caixa 2"},{count:8,label:"8 cristais",detail:"caixa 3"},{count:6,color:"blue",label:"6 cristais",detail:"encontrados depois"}]},
    {unit:"sensores por sonda",kind:"probes",groups:[{label:"48 sensores",detail:"12 ficam na nave"},{label:"6 sondas",detail:"recebem os demais igualmente"}]},
    {unit:"km",kind:"laps",groups:[{label:"4 voltas de 9 km",detail:"ao redor do planeta"},{label:"Mais 15 km",detail:"no trecho final"}]}
  ]}
};

// Keep a number's thousands together when a sentence wraps on a narrow screen.
const activityText=value=>String(value).replace(/(\d) (?=\d{3}\b)/g,"$1\u00a0");
class ActivityPresentation{
  show(world,step,practice=null){
    const content=world.content??ACTIVITY_CONTENT[world.id],art=practice?{unit:'',kind:practice.art?'numeracy':'remote',lesson:practice.art,questionId:practice.id,story:practice.story||'',prompt:practice.prompt,alt:practice.art?.alt||''}:content.items[step],q=world.perguntas[step];
    document.getElementById("activity-title").textContent=activityText(content.title);
    document.getElementById("activity-breadcrumb").textContent="· Etapa "+(world.stage??1)+" · "+world.nome;
    const divider=q[0].lastIndexOf(". ");
    document.getElementById("activity-story").textContent=activityText(art.story??(divider<0?"":q[0].slice(0,divider+1)));
    document.getElementById("question").textContent=activityText(art.prompt??(divider<0?q[0]:q[0].slice(divider+2)));
    document.getElementById("quiz").dataset.questionId=art.questionId??world.id+"-"+(step+1);
    const track=document.getElementById("activity-track");
    track.dataset.animate=String(this.lastWorld===world.id);this.lastWorld=world.id;
    track.setAttribute("aria-valuemax",String(world.perguntas.length));
    track.setAttribute("aria-valuenow",String(step+1));
    track.setAttribute("aria-valuetext","Questão "+(step+1)+" de "+world.perguntas.length);
    track.firstElementChild.style.width=((step+1)/world.perguntas.length*100)+"%";
    document.getElementById("quiz-progress").textContent=(practice?"Reforço da questão ":"Questão ")+(step+1)+" de "+world.perguntas.length;
    const figure=document.getElementById("activity-figure");
    figure.hidden=art.kind==="remote";
    if(art.kind!=="remote"){
      figure.setAttribute("aria-label",art.alt??art.groups.map(g=>g.label+", "+g.detail).join(". ")+".");
      drawActivityIllustration(document.getElementById("activity-diagram"),art);
    }
    // Short landscape screens scroll the full dialog instead of a narrow strip.
    document.getElementById("quiz").scrollTop=0;
    document.querySelector(".activity-scroll").scrollTop=0;
    return art;
  }
  hide(){this.lastWorld=null;}
}
