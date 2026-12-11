"use strict";
const byId=id=>document.getElementById(id);
const soundButton=byId("som"),sound=new JourneyAudio(soundButton);
const answerResult=new AnswerResult(byId("answer-result"),sound);
const storageKey="math-nexus.espacial.v1";
const visitKey=storageKey+".ultimo-planeta";
const total=WORLDS.length;
const fresh=(worlds=WORLDS)=>worlds.map(()=>0);
function readState(key=storageKey,worlds=WORLDS){
  return readJourneyProgress(localStorage.getItem(key),worlds);
}
function readProgress(key=storageKey,worlds=WORLDS){return readState(key,worlds).solved;}
function progressIssue(){byId("storage-notice").hidden=false;}
let solved=fresh(),completed=WORLDS.map(()=>false),responses=WORLDS.map(w=>w.perguntas.map(()=>null));
try{({solved,completed,responses}=readState());}catch{progressIssue();}
function mergeSavedProgress(saved){
  solved=solved.map((n,i)=>Math.max(n,saved.solved[i]));
  completed=completed.map((value,i)=>value||saved.completed[i]);
  responses=responses.map((items,i)=>items.map((response,step)=>saved.responses[i][step]??response));
}
function remember(i,amount,response){
  try{mergeSavedProgress(readState());}catch{progressIssue();}
  if(amount<=solved[i])return false;
  responses[i][amount-1]=response;
  solved[i]=Math.max(solved[i],amount);
  if(solved[i]>=WORLDS[i].perguntas.length)completed[i]=true;
  try{
    localStorage.setItem(storageKey,serializeJourneyProgress(solved,completed,WORLDS,responses));
  }catch{progressIssue();}
  return true;
}
function firstIncomplete(){
  const at=solved.findIndex((n,i)=>!completed[i]&&n<WORLDS[i].perguntas.length);
  return at===-1?total-1:at;
}
const complete=i=>solved[i]>=WORLDS[i].perguntas.length;
const allComplete=()=>solved.every((_,i)=>completed[i]||complete(i));
let lastPlanet=null;
try{lastPlanet=localStorage.getItem(visitKey);}catch{progressIssue();}
function landingPlanet(){
  const last=WORLDS.findIndex(w=>w.id===lastPlanet),unlocked=firstIncomplete();
  return last>=0&&last<=unlocked?last:unlocked;
}
function rememberLanding(i){
  if(!WORLDS[i])return;
  lastPlanet=WORLDS[i].id;
  try{localStorage.setItem(visitKey,lastPlanet);}catch{progressIssue();}
}
let active=landingPlanet(),view="galaxy",quiz=null,mapTimer=0,flightValue=-1,activityPresentation=null;
const hitButtons=[];
for(const [i,w] of DESTINATIONS.entries()){
  const button=document.createElement("button");button.type="button";button.className="planet-hit";
  if(i===WORKSHOP_INDEX)button.id="oficina-asteroide";
  const name=document.createElement("span");name.className="planet-name";name.textContent=w.nome;
  const state=document.createElement("span");state.className="where";name.append(state);
  const line=document.createElement("i");line.className="planet-leader";line.setAttribute("aria-hidden","true");line.hidden=true;
  button.append(name,line);
  button.addEventListener("click",()=>{
    if(view!=="map")return;
    if(i!==WORKSHOP_INDEX&&i>firstIncomplete()){
      const msg=byId("map-status");msg.textContent="Conclua "+WORLDS[i-1].nome+" para liberar este planeta.";
      clearTimeout(mapTimer);mapTimer=setTimeout(()=>{msg.textContent="";},4000);return;
    }
    if(i===scene.current)home(i);
    else launch(scene.current,i);
  });
  byId("destinos").append(button);hitButtons.push(button);
}
let labelSizes=null;
function placeMap(points,worlds,mapAmount,sun,obstacles){
  const sunName=byId("sun-name"),show=mapAmount>.62;
  sunName.hidden=!show||!sun;
  if(sun&&show){
    sunName.style.left=sun.x+"px";sunName.style.top=(sun.y+SOL.r*sun.k+4)+"px";
  }
  if(!labelSizes||labelSizes.width!==innerWidth||labelSizes.height!==innerHeight){
    const fixed=[...document.querySelectorAll(".marca,#voltar-galaxia,#nav,#som,.map-heading")].map(el=>{
      const r=el.getBoundingClientRect();return {x:r.x-3,y:r.y-3,w:r.width+6,h:r.height+6};
    });
    labelSizes={width:innerWidth,height:innerHeight,fixed,prior:[],items:hitButtons.map(button=>{
      const name=button.firstElementChild,badge=name.firstElementChild;
      return {nameW:name.offsetWidth,nameH:name.offsetHeight,w:Math.max(name.offsetWidth,badge.hidden?0:badge.offsetWidth),h:name.offsetHeight+(badge.hidden?0:badge.offsetHeight+3)};
    })};
  }
  const used=[...labelSizes.fixed,...obstacles];
  const box=(x,y,w,h)=>({x:x-w/2,y,w,h});
  const padded=(rect,n)=>({x:rect.x-n,y:rect.y-n,w:rect.w+2*n,h:rect.h+2*n});
  const overlap=(a,b)=>Math.max(0,Math.min(a.x+a.w,b.x+b.w)-Math.max(a.x,b.x))*Math.max(0,Math.min(a.y+a.h,b.y+b.h)-Math.max(a.y,b.y));
  const ringNormal=apply3(scene.visibleMapRotation,RING_ORIENTATION.slice(3,6));
  const hulls=points.map((p,i)=>{
    if(!p)return null;
    const r=p.k*worlds[i].r,x=DESTINATIONS[i].rings?Math.max(1,1.74*Math.hypot(ringNormal[1],ringNormal[2])):1;
    const y=DESTINATIONS[i].rings?Math.max(1,1.74*Math.hypot(ringNormal[0],ringNormal[2])):1;
    return box(p.x,p.y-r*y,2*r*x,2*r*y);
  });
  const hitAreas=hulls.map((o,i)=>{
    if(!o)return null;
    const w=Math.max(42,o.w),h=Math.max(42,o.h);
    return box(points[i].x,points[i].y-h/2,w,h);
  });
  if(sun){
    const r=sun.k*SOL.r;
    used.push(padded(box(sun.x,sun.y-r,2*r,2*r),5),padded(box(sun.x,sun.y+r+4,sunName.offsetWidth,sunName.offsetHeight),4));
  }
  const marker=points[scene.current];
  if(marker&&view!=="arrival"){
    const rise=marker.k*worlds[scene.current].r*(DESTINATIONS[scene.current].rings?1.2:1.04);
    used.push(box(marker.x,marker.y-rise-21,18,18));
  }
  const depthOrder=[...hitButtons.keys()].sort((a,b)=>(points[b]?.depth??0)-(points[a]?.depth??0));
  for(const i of [scene.current,...hitButtons.keys()].filter((n,j,order)=>order.indexOf(n)===j)){
    const b=hitButtons[i],p=points[i];
    b.style.visibility=show&&p?"visible":"hidden";if(!p||!show)continue;
    const r=worlds[i].r*p.k,{w,h,nameW,nameH}=labelSizes.items[i],side=hulls[i].w*.5,up=hulls[i].h*.5,pad=6;
    const below=up+pad,above=-up-h-pad,beside=side+w/2+pad,diagonal=side*.72+w*.38;
    const candidates=[[0,below],[0,above],[beside,-h/2],[-beside,-h/2],
      [diagonal,below],[-diagonal,below],[diagonal,above],[-diagonal,above]];
    for(const gap of [19,42,68]){
      candidates.push([0,below+gap],[0,above-gap],[beside+gap,-h/2],[-beside-gap,-h/2],
        [diagonal,below+gap],[-diagonal,below+gap],[diagonal,above-gap],[-diagonal,above-gap]);
    }
    const outwardX=sun?p.x-sun.x:0,outwardY=sun?p.y-sun.y:1,outwardLength=Math.hypot(outwardX,outwardY)||1;
    let best,score=Infinity;
    for(const [slot,[dx,dy]] of candidates.entries()){
      const x=limit(p.x+dx,w/2+4,innerWidth-w/2-4),y=limit(p.y+dy,5,innerHeight-h-6),rect=box(x,y,w,h);
      const occupied=used.reduce((v,o)=>v+overlap(rect,o),0)+hulls.reduce((v,o,j)=>v+(o?overlap(rect,j===i?o:hitAreas[j]):0),0);
      const vx=x-p.x,vy=y+h/2-p.y,dist=Math.hypot(vx,vy)||1;
      const align=(vx*outwardX+vy*outwardY)/(dist*outwardLength);
      const leader=Math.hypot(Math.max(0,Math.abs(vx)-w/2),Math.max(0,Math.abs(vy)-h/2));
      const penalty=1000*occupied+leader+11*(1-align)+.10*dist+(labelSizes.prior[i]===slot?0:2);
      if(penalty<score){score=penalty;best={x,y,rect,slot};}
    }
    labelSizes.prior[i]=best.slot;used.push(padded(best.rect,5));
    b.style.left=p.x+"px";b.style.top=p.y+"px";b.style.width=hitAreas[i].w+"px";b.style.height=hitAreas[i].h+"px";
    b.style.zIndex=String(depthOrder.indexOf(i)+1);
    b.style.setProperty("--lx",(best.x-p.x)+"px");b.style.setProperty("--ly",(best.y-p.y)+"px");
    b.style.opacity=String(ease((mapAmount-.6)/.4));
    const dx=limit(p.x,best.x-nameW*.5,best.x+nameW*.5)-p.x,dy=limit(p.y,best.y,best.y+nameH)-p.y;
    const length=Math.hypot(dx,dy),edge=r+3,line=b.lastElementChild;
    line.hidden=length-edge<9;
    if(!line.hidden){
      line.style.width=(length-edge-2)+"px";
      line.style.transform="translate("+dx*edge/length+"px,"+dy*edge/length+"px) rotate("+Math.atan2(dy,dx)+"rad)";
    }
  }
}
function flightProgress(n,seconds){
  if(flightValue===n)return;flightValue=n;
  if(view==="arrival"){
    const opacity=scene.reduced.matches?1:ease((n/100*seconds-.22)/.85);
    byId("universo").style.setProperty("--chegada-hud",opacity);
  }
  sound.setProgress(n/100,seconds);
  const bar=byId("flight-progress");
  bar.setAttribute("aria-valuenow",String(n));bar.firstElementChild.style.transform="scaleX("+(n/100)+")";
}
let scene,oficina;
function enterFirstSystem(){
  if(view!=="galaxy")return;
  const to=landingPlanet();
  const destination=[WORLDS[to].prefixo,WORLDS[to].nome].filter(Boolean).join(" ");
  if(!scene){
    scene=new StarJourney(to,placeMap,flightProgress);
    oficina=new ShipWorkshop(scene,sound,announce,progressIssue);
  }
  switchView("jump");nav("Pular voo","ir-icon");
  byId("nav").focus({preventScroll:true});
  announce("Salto para o sistema solar.");
  const dock=skipped=>{
    home(to,{instant:skipped||scene.reduced.matches});
    announce("Você chegou ao "+destination+".");
  };
  galaxy.exterior.beginJump(skipped=>{
    if(skipped){dock(true);return;}
    switchView("arrival");
    scene.current=to;labelSizes=null;flightValue=-1;
    refreshMapLabels(true);
    scene.arrive(to,dock,galaxy.exterior.warp);
    scene.render();
    announce("Voando em direção ao "+destination+".");
  },(time,duration)=>{
    if(duration>=1)sound.setProgress(time/duration,duration);
  });
}
const stages=[
  {key:storageKey,worlds:WORLDS,enter:enterFirstSystem},
  {key:"math-nexus.espacial.etapa2.v1",worlds:[]},
  {key:"math-nexus.espacial.etapa3.v1",worlds:[]}
];
const galaxy=new GalaxyMenu(stages,stage=>{
  if(stage.key===storageKey)return solved.map((n,i)=>completed[i]?WORLDS[i].perguntas.length:n);
  if(!stage.worlds.length)return [];
  try{return readProgress(stage.key,stage.worlds);}catch{progressIssue();return fresh(stage.worlds);}
});
document.fonts.ready.then(()=>{labelSizes=null;});
const destinations=byId("destinos");
function holdMap(){if(scene)scene.mapHold=destinations.matches(":focus-within")||!!destinations.querySelector(".planet-hit:hover");}
for(const event of ["pointerover","pointerout","focusin","focusout"])destinations.addEventListener(event,()=>queueMicrotask(holdMap));
function announce(text){byId("announce").textContent=text;}
function nav(text,icon){
  byId("nav-text").textContent=text;
  byId("nav-icon").setAttribute("href","#"+icon);
}
function switchView(next){
  const galactic=next==="galaxy"||next==="jump";
  const departing=next==="departure",screen=departing?view:next,root=byId("universo");
  view=next;root.dataset.view=screen;
  root.toggleAttribute("data-saindo",departing);root.style.removeProperty("--revelar-galaxia");
  sound.setView(departing?"jump":next);
  if(scene)scene.inGalaxy=galactic;
  byId("galaxia").hidden=!galactic;
  byId("galaxia").inert=next!=="galaxy";
  if(galaxy.exterior.visible!==galactic)galaxy.exterior.setVisible(galactic,oficina?.equipped);
  byId("voltar-galaxia").hidden=next!=="home"&&next!=="map";
  byId("home").hidden=screen!=="home";byId("home").inert=departing;
  byId("mapa").hidden=screen!=="map"&&screen!=="arrival";byId("viagem").hidden=next!=="flight";
  byId("mapa").inert=next!=="map";
  byId("map-status").textContent="";clearTimeout(mapTimer);
}
function showGalaxy(selected=null,{focus=true,park=true}={}){
  const parking=park&&view!=="galaxy";
  switchView("galaxy");
  if(parking)galaxy.exterior.beginParking((progress,seconds)=>sound.setProgress(progress,seconds));
  galaxy.refresh(selected);
  if(focus)galaxy.buttons[galaxy.selected].focus({preventScroll:true});
}
function returnToGalaxy(){
  if(view!=="home"&&view!=="map")return;
  switchView("departure");nav("Pular voo","ir-icon");
  byId("nav").focus({preventScroll:true});announce("Preparando o salto de volta à galáxia.");
  scene.depart(galaxy.exterior.warp,(time,duration)=>{
    if(duration<1)return;
    sound.setProgress(time/duration,duration);
    const reveal=ease((time-JUMP_FIRE-.52)/(duration-JUMP_FIRE-.52));
    if(reveal>0){
      if(galaxy.root.hidden){
        galaxy.root.hidden=false;galaxy.exterior.setVisible(true,oficina.equipped);
      }
      byId("universo").style.setProperty("--revelar-galaxia",reveal);
    }
  },skipped=>{
    showGalaxy(null,{park:!skipped});announce("Você voltou ao mapa galáctico.");
  });
}
byId("voltar-galaxia").addEventListener("click",returnToGalaxy);
function home(i,options={}){
  const {instant=false,focus=true,record=true}=options;
  active=i;scene.current=i;
  if(record)rememberLanding(i);
  switchView("home");scene.setView("home",i,instant);nav("Sistema solar","mapa-icon");
  const world=DESTINATIONS[i],workshop=i===WORKSHOP_INDEX,final=i===total-1;
  byId("orbitar").setAttribute("aria-label",workshop?"Girar o asteroide":"Girar o planeta");
  byId("title-prefix").textContent=world.prefixo;byId("title-name").textContent=world.nome;
  byId("home").classList.toggle("long",world.nome.length>8);
  const status=byId("etapa");
  status.textContent=final&&allComplete()?"Expedição concluída":"";
  status.hidden=!status.textContent;
  byId("challenge-text").textContent=workshop?"Entrar na oficina":complete(i)?"Rever desafios":solved[i]>0?"Continuar desafio":"Começar desafio";
  if(focus)byId("world-title").focus({preventScroll:true});
}
function map(){
  labelSizes=null;scene.mapHold=false;
  switchView("map");scene.setView("map",scene.current);
  nav(scene.current===WORKSHOP_INDEX?"Meu asteroide":"Meu planeta","voltar-icon");byId("mapa-title").focus({preventScroll:true});
  refreshMapLabels();
}
function refreshMapLabels(inbound=false){
  const unlockedThrough=firstIncomplete();
  for(const [i,button] of hitButtons.entries()){
    const current=i===scene.current,workshop=i===WORKSHOP_INDEX,done=!workshop&&complete(i),locked=!workshop&&i>unlockedThrough;
    const badge=button.querySelector(".where");
    const state=current?(inbound?"Destino":"Você está aqui"):workshop?"Disponível":done?"Concluído":locked?"Bloqueado":"Liberado";
    badge.textContent=locked||workshop&&!current?"":state;
    badge.className="where "+(current?"at":done?"done":"future");badge.hidden=!badge.textContent;
    const moons=ORBITS[i].moons.length;
    const satellites=moons===1?", uma lua":moons===2?", duas luas":"";
    button.setAttribute("aria-label",DESTINATIONS[i].nome+satellites+", "+state.toLowerCase());
    if(current&&!inbound)button.setAttribute("aria-current","step");else button.removeAttribute("aria-current");
    button.dataset.locked=String(locked);
  }
}
function launch(from,to){
  switchView("flight");nav("Pular voo","ir-icon");
  byId("flight-title").textContent="Rumo "+DESTINATIONS[to].destino;
  byId("flight-title").focus({preventScroll:true});
  scene.fly(from,to,()=>{
    home(to,{instant:true});
    announce("Você chegou "+DESTINATIONS[to].destino+"."+(to===WORKSHOP_INDEX?" Use a entrada do hangar para personalizar sua nave.":""));
  });
}
byId("nav").addEventListener("click",()=>{
  if(view==="jump")galaxy.exterior.finishJump(true);
  else if(view==="departure")scene.finishDeparture(true);
  else if(view==="arrival"||view==="flight")scene.finishFlight(true);
  else if(view==="map")home(scene.current);
  else if(view==="home")map();
});
byId("desafio").addEventListener("click",()=>{
  if(active===WORKSHOP_INDEX){oficina.enter();return;}
  const review=complete(active);
  quiz={world:active,step:review?0:solved[active],review,answered:false,correct:false,selected:null};
  byId("close-quiz").before(soundButton);
  byId("quiz").showModal();sound.setView("quiz");question();
});
function question(){
  answerResult.reset();
  quiz.answered=false;quiz.correct=false;quiz.selected=null;
  const w=WORLDS[quiz.world],q=w.perguntas[quiz.step];
  if(!activityPresentation)activityPresentation=new ActivityPresentation();
  const art=activityPresentation.show(w,quiz.step);
  const choices=byId("answers");choices.replaceChildren();
  byId("feedback").textContent="";byId("feedback").dataset.kind="";
  byId("next").hidden=true;
  byId("confirm-answer").hidden=false;byId("confirm-answer").disabled=true;
  for(const [index,n] of q[1].entries()){
    const b=document.createElement("button");b.type="button";b.className="answer";b.setAttribute("aria-pressed","false");
    const letter=document.createElement("span"),value=document.createElement("span"),state=document.createElement("span");
    letter.className="answer-letter";letter.textContent=String.fromCharCode(65+index);
    value.className="answer-value";value.textContent=activityText(art.unit?n+" "+art.unit:String(n));
    state.className="answer-state";state.setAttribute("aria-hidden","true");state.textContent="✓";
    b.append(letter,value,state);
    b.addEventListener("click",()=>{
      if(!quiz||quiz.answered||b.disabled)return;
      quiz.selected={n,button:b};
      for(const item of choices.children)item.setAttribute("aria-pressed",String(item===b));
      byId("confirm-answer").disabled=false;
    });choices.append(b);
  }
  if(quiz.review||quiz.step<solved[quiz.world])showAnswer(responses[quiz.world][quiz.step]);
  else byId("question").focus({preventScroll:true});
}
function showAnswer(response){
  const w=WORLDS[quiz.world],q=w.perguntas[quiz.step],feedback=byId("feedback");
  quiz.answered=true;quiz.correct=response?.correct??false;quiz.selected=null;
  for(const [index,item] of [...byId("answers").children].entries()){
    item.disabled=true;item.setAttribute("aria-pressed",String(index===response?.choiceIndex));
    if(q[1][index]===q[2])item.classList.add("right");
    else if(index===response?.choiceIndex){
      item.classList.add("wrong");item.querySelector(".answer-state").textContent="×";
    }
  }
  feedback.dataset.kind=response?(response.correct?"right":"wrong"):"";
  feedback.textContent=(response?(response.correct?"Isso mesmo! ":"Resposta incorreta. "):"Questão já respondida. ")+q[4];
  byId("confirm-answer").disabled=true;byId("confirm-answer").hidden=true;
  const last=quiz.step+1===w.perguntas.length;
  byId("next").textContent=!last?"Próximo desafio":quiz.review?"Voltar ao planeta":quiz.world+1<total?"Viajar para "+WORLDS[quiz.world+1].nome:"Concluir expedição";
  byId("next").hidden=false;byId("next").focus({preventScroll:true});
}
function answer(n,b){
  if(!quiz||quiz.answered||quiz.review||b.disabled)return;
  const q=WORLDS[quiz.world].perguntas[quiz.step],choiceIndex=q[1].indexOf(n);
  if(choiceIndex<0)return;
  const response={choiceIndex,correct:n===q[2]};
  if(!remember(quiz.world,quiz.step+1,response)){question();return;}
  showAnswer(response);
  answerResult.show(response.correct?"right":"wrong");
}
function closeQuiz(advance=false){
  if(!quiz)return;
  answerResult.reset();
  const q=quiz;quiz=null;activityPresentation?.hide();byId("quiz").close();
  byId("nav").after(soundButton);
  if(advance===true&&q.answered&&!q.review&&q.step+1===WORLDS[q.world].perguntas.length&&q.world<total-1){
    launch(q.world,q.world+1);return;
  }
  if(advance===true&&!q.review&&q.world===total-1&&allComplete()){
    showGalaxy(1);
    announce("Etapa 1 concluída! Você liberou o segundo sistema solar.");return;
  }
  home(q.world,{instant:true,focus:false});byId("desafio").focus({preventScroll:true});
}
byId("next").addEventListener("click",()=>{
  if(!quiz?.answered)return;
  if(quiz.step+1>=WORLDS[quiz.world].perguntas.length){closeQuiz(true);return;}
  quiz.step++;question();
});
byId("confirm-answer").addEventListener("click",()=>{
  if(!quiz?.selected||quiz.answered)return;
  answer(quiz.selected.n,quiz.selected.button);
});
byId("close-quiz").addEventListener("click",()=>closeQuiz());
byId("quiz").addEventListener("cancel",e=>{e.preventDefault();closeQuiz();});
document.addEventListener("keydown",e=>{
  if(e.key!=="Escape"||byId("quiz").open||byId("oficina").open||e.defaultPrevented)return;
  if(view==="map")home(scene.current);
  else if(view==="jump")galaxy.exterior.finishJump(true);
  else if(view==="departure")scene.finishDeparture(true);
  else if(view==="arrival"||view==="flight")scene.finishFlight(true);
});
window.addEventListener("storage",e=>{
  if(e.key===visitKey||e.key===null)lastPlanet=e.newValue??null;
  if(e.key!==null&&!stages.some(stage=>stage.key===e.key))return;
  if(e.key===storageKey||e.key===null){
    try{mergeSavedProgress(readState());}catch{return;}
    if(quiz&&!quiz.answered&&quiz.step<solved[quiz.world])question();
  }
  if(view==="galaxy"){galaxy.refresh();return;}
  if(view==="map")map();
  else if(view==="home"&&!quiz&&!oficina.phase)home(active,{instant:true,focus:false,record:false});
});
showGalaxy(null,{focus:false});
