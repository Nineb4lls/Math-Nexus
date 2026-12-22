"use strict";

// Local exercises are for offline play. Only server-graded rounds earn rewards.
function practiceShuffle(list,random){
  const out=list.slice();
  for(let i=out.length-1;i>0;i--){
    const j=Math.floor(random()*(i+1));
    [out[i],out[j]]=[out[j],out[i]];
  }
  return out;
}
function practiceRound(site,worlds,random=Math.random){
  const topics=site.final
    ?worlds.filter(w=>!w.final).flatMap(w=>practiceShuffle(w.activities,random).slice(0,2))
    :site.activities;
  return topics.map(kind=>practiceQuestion(kind,random));
}
function practiceQuestion(kind,random=Math.random){
  const pick=list=>list[Math.floor(random()*list.length)];
  const range=n=>Array.from({length:n},(_,i)=>i);
  const label=(x,y,text)=>`<text x="${x}" y="${y}">${text}</text>`;
  const make=(prompt,answer,options,alt,art)=>{
    const distractors=practiceShuffle([...new Set(options)].filter(item=>item!==answer),random).slice(0,3);
    return {kind,prompt,answer,choices:practiceShuffle([answer,...distractors],random),alt,art};
  };
  if(kind==="ordem"||kind==="saltos"){
    const jump=kind==="saltos",step=pick([2,5,10]),start=pick([20,40,70,100,150]);
    const marks=range(7).map(i=>start+i*step);
    const direction=pick([-1,1]),distance=pick([2,3,4]),from=direction===1?1:5;
    const target=jump?from+direction*distance:pick([1,2,3,4,5]);
    const x=i=>30+60*i;
    const prompt=jump?`O robô sai do ${marks[from]} e dá ${distance} saltos de ${step} para a ${direction===1?"direita":"esquerda"}. Em que número ele para?`:
      "A bandeira marca a posição de uma sonda. Qual número está escondido na reta?";
    let art='<path d="M12 76H408" stroke="#615699" stroke-width="3"/>';
    art+=marks.map((n,i)=>`<circle cx="${x(i)}" cy="76" r="${target===i?7:4}" fill="${target===i?"#07819a":"#514487"}"/>`+label(x(i),109,i===target?"?":n)).join("");
    if(jump){
      art+=range(distance).map(i=>{
        const a=x(from+direction*i);
        return `<path d="M${a} 68q${30*direction} -66 ${60*direction} 0l${-10*direction} -5m${10*direction} 5v-11" stroke="#057d96" stroke-width="3.5" fill="none" stroke-linejoin="round"/>`;
      }).join("");
      art+=label(x(from),26,"Início");
    }else art+=`<path d="M${x(target)} 72V20" stroke="#4d457c" stroke-width="4"/><path d="M${x(target)} 20l34 12-34 12z" fill="#13889d"/>`;
    return make(prompt,marks[target],marks,"Reta com marcas igualmente espaçadas. "+marks.map((n,i)=>i===target?"interrogação":n).join(", "),art);
  }
  if(kind==="sequencia"){
    const step=pick([2,3,5,10])*pick([1,-1]),start=pick([60,80,100,120]);
    const terms=range(5).map(i=>start+step*i);
    const art=terms.map((n,i)=>`<rect x="${8+82*i}" y="33" width="76" height="68" rx="14" fill="${i===4?"#c2edf3":"#e4e1f7"}"/>`+label(46+82*i,75,i===4?"?":n)).join("");
    const answer=terms[4];
    return make("Os códigos dos satélites seguem o mesmo padrão. Qual é o próximo código?",answer,
      [answer+1,answer+step,answer+step*2,answer-1],terms.slice(0,4).join(", ")+", interrogação",art);
  }
  if(kind==="solido"||kind==="molde"){
    const nets=[
      ["Cubo","Seis quadrados iguais em forma de cruz.",'<path d="M182 13h36v36h72v36h-72v36h-36V85h-36V49h36z"/><path d="M182 49v36h72V49zm36 0v36M182 49h36" fill="none" stroke-dasharray="5 4"/>'],
      ["Cilindro","Um retângulo e dois círculos iguais, um de cada lado.",'<rect x="148" y="45" width="124" height="44"/><circle cx="210" cy="25" r="20"/><circle cx="210" cy="109" r="20"/>'],
      ["Pirâmide","Um quadrado com um triângulo em cada lado.",'<path d="M210 6l20 41 41 20-41 20-20 41-20-41-41-20 41-20z"/><rect x="190" y="47" width="40" height="40" fill="#82c8e0" stroke-dasharray="4 3"/>']
    ];
    const objects=[
      ["Cubo","um dado","Um dado com faces quadradas.",'<path d="M162 41l48-24 48 24-48 24z" fill="#b8e2ff"/><path d="M162 41l48 24v52l-48-24z"/><path d="M258 41l-48 24v52l48-24z" fill="#83b8ed"/><g fill="#373b77" stroke="none"><circle cx="210" cy="41" r="6"/><circle cx="177" cy="64" r="5"/><circle cx="195" cy="91" r="5"/><circle cx="223" cy="94" r="5"/><circle cx="234" cy="79" r="5"/><circle cx="245" cy="64" r="5"/></g>'],
      ["Cilindro","uma lata de tinta","Uma lata com duas bases circulares iguais.",'<path d="M166 29v76a44 13 0 0 0 88 0V29z"/><ellipse cx="210" cy="29" rx="44" ry="13" fill="#cfedff"/><path d="M167 52q43 22 86 0v30q-43 22-86 0" fill="#8c92eb" stroke="none"/>'],
      ["Cone","um chapéu de festa","Chapéu com uma ponta e base redonda.",'<path d="M210 14l-51 91a51 14 0 0 0 102 0z"/><path d="M177 73q33 14 66 0l11 19q-44 17-88 0" fill="#8c92eb" stroke="none"/><circle cx="210" cy="14" r="9" fill="#f7c756"/>']
    ];
    const net=kind==="molde",[answer,name,art,objectArt]=pick(net?nets:objects);
    return make(net?"Lia vai montar uma embalagem com este molde. Qual sólido ela vai formar?":`Na oficina, Bia encontrou ${name}. Qual sólido tem a mesma forma?`,
      answer,["Cubo","Cilindro","Cone","Pirâmide","Esfera"],net?name:art,
      '<g fill="#85dfde" stroke="#465090" stroke-width="2.5" stroke-linejoin="round">'+(net?art:objectArt)+'</g>');
  }
  if(kind==="plana"){
    const shapes=[
      ["Triângulo","Três lados.","210,14 278,118 142,118"],
      ["Quadrado","Quatro lados iguais e quatro cantos retos.","158,15 262,15 262,119 158,119"],
      ["Trapézio","Quatro lados e somente um par de lados paralelos.","171,24 249,24 294,110 126,110"],
      ["Retângulo","Quatro cantos retos. Dois lados mais compridos que os outros dois.","121,27 299,27 299,107 121,107"]
    ];
    const [answer,alt,points]=pick(shapes);
    const options=answer==="Quadrado"?["Triângulo","Círculo","Trapézio"]:shapes.map(s=>s[0]);
    return make("Caio recortou esta janela para a nave. Qual é o nome da figura?",answer,options,alt,
      `<polygon points="${points}" fill="#90dded" stroke="#475694" stroke-width="3" stroke-linejoin="round"/>`);
  }
  if(kind==="comprimento"){
    const start=pick([1,2,3]),size=pick([3,4,5,6]),end=start+size;
    const art=`<rect x="20" y="65" width="380" height="55" rx="6" fill="#ffe29b"/>
      <rect x="${30+36*start}" y="29" width="${36*size}" height="27" rx="3" fill="#139fad"/>
      <path d="M${30+36*start} 24v40M${30+36*end} 24v40" stroke="#3b3d75" stroke-width="2" stroke-dasharray="4 3"/>`+
      range(11).map(i=>`<path d="M${30+36*i} 65v19" stroke="#614d65" stroke-width="2"/>`+label(30+36*i,109,i)).join("");
    return make("Davi mediu uma fita com a régua. Quantos centímetros a fita mede?",size+" cm",
      [size-1,size+1,size+2,end].map(n=>n+" cm"),`Na régua, a fita começa na marca de ${start} cm e termina na de ${end} cm.`,art);
  }
  const w=pick([4,5,6,7]),h=pick([2,3,4]),area=kind==="area";
  const art=`<g transform="translate(${210-14*w},${67-14*h})">`+
    range(w*h).map(i=>`<rect x="${i%w*28}" y="${Math.floor(i/w)*28}" width="28" height="28" fill="${area?"#8adddc":"#e2f0ff"}" stroke="#65669d"/>`).join("")+
    `<rect width="${w*28}" height="${h*28}" fill="none" stroke="${area?"#497891":"#c25632"}" stroke-width="${area?2:5}" rx="1"/></g>`;
  const n=area?w*h:2*(w+h),unit=area?"":" m";
  return make(area?"Cada quadradinho representa uma placa do chão da base. Quantas placas cobrem toda a área?":"Cada lado de um quadradinho mede 1 metro. Quantos metros de cerca são necessários para dar uma volta completa no jardim?",
    n+unit,[n-2,n+2,w+h,n+1,n-1].map(k=>k+unit),`Retângulo com ${h} linhas e ${w} colunas de quadrados iguais.`,art);
}

// Both lessons and map previews use the same targets on the moving moons.
function createMoonTargets(worlds,visitMoon){
  return worlds.flatMap((w,world)=>w.moons.map((satellite,index)=>{
    const button=document.createElement("button");
    button.type="button";button.className="moon-extra";button.hidden=true;
    const label="Lua "+(index+1)+(satellite.label?" · "+satellite.label:" do "+w.nome);
    const item={world,index,satellite,button,label,id:satellite.id};
    button.addEventListener("click",()=>visitMoon(item));
    byId("universo").append(button);
    return item;
  }));
}

// The map reads the signed-in student's progress, including interrupted activities.
class StagePractice {
  static finalTopics={2:[
    "Ordem e localização dos números",
    "Cálculos na reta numérica",
    "Sequências numéricas",
    "Sólidos e planificações",
    "Figuras planas",
    "Medidas de comprimento",
    "Área e perímetro"
  ],3:[
    "Tabuada da multiplicação",
    "Problemas de multiplicação",
    "Repartir, agrupar e interpretar sobras",
    "Partes e problemas de divisão",
    "Medidas de massa",
    "Medidas de capacidade",
    "Probabilidade",
    "Tabelas e gráficos"
  ]};
  constructor(worlds,visitMoon,progress,stage=2){
    this.stage=stage;this.progressKey=stage===3?"stageThree":"stageTwo";
    this.topics=StagePractice.finalTopics[stage];
    this.worlds=worlds;this.lastPlanet=0;this.results=new Map();
    this.targets=createMoonTargets(worlds,visitMoon);
    this.connected=progress!==undefined;
    if(this.connected)this.restore(progress);
  }
  // Optional moons have independent results, just like those of the first system.
  status(id){
    if(this.stage===3&&!this.usesBank(id))return "preparing";
    return this.results.get(id)?.state??"pending";
  }
  resetOptions(index){
    const world=this.worlds[index];
    return [{id:world.id,label:"Planeta · "+world.nome},...this.targets.filter(t=>t.world===index)]
      .filter(site=>this.results.has(site.id))
      .map(site=>({planetId:site.id,label:site.label,attemptId:this.results.get(site.id).roundId}));
  }
  bankRoundSize(id){
    if(id==="e"+this.stage+"-final")return this.topics.length*4;
    if(this.stage===2&&["e2-reta","e2-formas","e2-medidas"].includes(id))return 15;
    if(this.stage===3&&this.worlds.some(world=>world.id===id))return 15;
    return this.targets.some(target=>target.id===id)?7:0;
  }
  usesBank(id){
    return this.bankRoundSize(id)>0;
  }
  restore(progress={}){
    this.results.clear();
    for(const [id,attempt] of Object.entries(progress)){
      if(!this.usesBank(id))continue;
      const state=attempt.result?.passed?"complete":attempt.answered?"incomplete":"pending";
      this.results.set(id,{...attempt,...attempt.result,state});
    }
  }
  sync(client,reply){
    const progress=reply[this.progressKey];
    if(progress){
      client.journey[this.progressKey]=progress;
      this.restore(progress);
    }
    if(Number.isSafeInteger(reply.credits))client.journey.credits=reply.credits;
  }
  async openBank(client,site,previousRoundId){
    const request={planetId:site.id};
    if(previousRoundId)Object.assign(request,{retry:true,previousRoundId});
    const lesson=await client.request("/training",request);
    const round=this.createBankRound(site,lesson);
    this.sync(client,lesson);
    return round;
  }
  createBankRound(site,lesson){
    const size=this.bankRoundSize(site.id),nome=site.nome||site.label;
    const final=site.final===true,questions=lesson?.questions;
    // Previously assigned six-item finals remain available for resume and review.
    const legacy=site.id==="e2-final"&&questions?.length===6&&questions.every(q=>q.part==null);
    if(!size||lesson?.stage!==this.stage||lesson.id!==site.id||!lesson.roundId||!Array.isArray(questions)||(!legacy&&questions.length!==size))
      throw new Error("Desafio indisponível. Reabra a atividade.");
    if(final&&!legacy){
      const levels={easy:size/2,medium:size/4,hard:size/4};
      for(const [i,q] of questions.entries()){
        if(q.position!==i+1||q.part!==1+Math.floor(i/4)||!(levels[q.difficulty]>0))
          throw new Error("Questões do desafio final indisponíveis.");
        levels[q.difficulty]--;
      }
    }
    const responses=(lesson.responses||[]).map((r,i)=>({
      choiceIndex:questions[i].choices.findIndex(c=>c.id===r.choiceId),correct:r.correct
    }));
    return {
      id:site.id,nome,site,stage:this.stage,roundId:lesson.roundId,number:lesson.number,extra:size===7,final,
      responses,result:lesson.result,watched:lesson.watched,videoDue:lesson.videoDue||0,
      perguntas:questions.map(q=>[q.prompt,q.choices.map(c=>c.text),
        q.choices.find(c=>c.id===q.correctChoiceId)?.text??null,"",""]),
      content:{title:nome,items:questions.map(q=>({
        kind:"numeracy",lesson:q.art,story:q.story,prompt:q.prompt,alt:q.art.alt,
        topic:final?this.topics[q.part-1]:undefined,
        questionId:q.id,choiceIds:q.choices.map(c=>c.id)
      }))}
    };
  }
  async submitBank(client,round,step,choiceIndex){
    const item=round.content.items[step];
    client.track?.(client.clockKey,false);
    const reply=await client.request("/training-answer",{
      planetId:round.id,roundId:round.roundId,questionId:item.questionId,choiceId:item.choiceIds[choiceIndex],
      activeMs:Math.round(client.elapsed||0)
    });
    if(typeof reply.correct!=="boolean"||(step===round.perguntas.length-1&&!reply.result&&!reply.videoDue))
      throw new Error("Confirme a resposta novamente.");
    this.syncRound(client,round,reply);
    return round.responses[step]={choiceIndex,correct:reply.correct};
  }
  syncRound(client,round,reply){
    this.sync(client,reply);
    round.result=reply.result;
    round.videoDue=reply.videoDue||0;
    round.watched=reply.watched;
  }
  async saveVideo(client,round,checkpoint,part,skip){
    if(!round.roundId){
      round.watched.push(part);
      round.videoDue=0;
      return;
    }
    const reply=await client.request("/lesson-video",{
      planetId:round.id,roundId:round.roundId,checkpoint,part,...(skip?{skip:true}:{})
    });
    if(!Array.isArray(reply.watched)||(!skip&&!reply.watched.includes(part))||reply.videoDue===part)
      throw new Error("Confirme a conclusão da aula novamente.");
    this.syncRound(client,round,reply);
  }
  createRound(site){
    const items=practiceRound(site,this.worlds),nome=site.nome||site.label;
    return {
      id:site.id,nome,stage:2,responses:[],watched:[],errors:new Set(),
      perguntas:items.map(q=>[q.prompt,q.choices,q.answer,"",""]),
      content:{title:nome,items:items.map(q=>({
        kind:"training",activity:q.kind,story:"",prompt:q.prompt,alt:q.alt,svg:q.art
      }))}
    };
  }
  submit(round,step,choiceIndex){
    const [,choices,answer]=round.perguntas[step];
    return this.record(round,step,{choiceIndex,correct:choices[choiceIndex]===answer});
  }
  record(round,step,response){
    // Local exercises can be retried. They do not touch the account balance.
    round.responses[step]??=response;
    if(!response.correct&&typeof secondLessons!=="undefined"&&secondLessons[round.id]){
      const kind=round.content.items[step].activity;
      const part=1+secondLessons[round.id].parts.findIndex(p=>p.kinds.includes(kind));
      if(part&&!round.watched.includes(part)){
        if(round.errors.has(part))round.videoDue=part;
        round.errors.add(part);
      }
    }
    const total=round.perguntas.length;
    if(response.correct&&step===total-1){
      const correct=round.responses.filter(r=>r.correct).length;
      this.results.set(round.id,{state:"complete",total,correct});
    }else if(!this.results.has(round.id)){
      this.results.set(round.id,{state:"incomplete"});
    }
    return response;
  }
}
