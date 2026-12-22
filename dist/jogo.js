"use strict";
const byId=id=>document.getElementById(id);
const soundButton=byId("som"),sound=new JourneyAudio(soundButton);
const answerResult=new AnswerResult(byId("answer-result"),sound);
const planetVideo=new PlanetVideo();
const storageKey="math-nexus.espacial.v1";
const nexus=globalThis.MathNexusConnection||null;
const adminAccess=nexus?.session?.student?.role==="admin";
const lessonStaff=adminAccess||nexus?.session?.student?.role==="teacher";
const canViewAnswerKey=()=>lessonStaff||
  (nexus?.session?.student?.role==="student"&&nexus.journey?.canViewAnswerKey===true);
const canSkipLessonVideo=()=>lessonStaff&&nexus.journey?.canSkipVideo===true;
let training=null,preview=null;
const lastAccessible=()=>preview||training?WORKSHOP_INDEX-1:adminAccess?total-1:firstIncomplete();
let nexusBusy=false;
const visitKey=storageKey+".ultimo-planeta";
const total=WORLDS.length;
const fresh=(worlds=WORLDS)=>worlds.map(()=>0);
function readState(key=storageKey,worlds=WORLDS){
  if(nexus)return key===storageKey?nexus.state:emptyJourneyProgress(worlds);
  return readJourneyProgress(localStorage.getItem(key),worlds);
}
function galaxyProgress(state,worlds){return state.solved.map((n,i)=>state.completed[i]?worlds[i].perguntas.length:Math.min(n,worlds[i].perguntas.length-1));}
function readProgress(key=storageKey,worlds=WORLDS){return galaxyProgress(readState(key,worlds),worlds);}
function progressIssue(){byId("storage-notice").hidden=false;}
let {solved,completed,responses,attempts}=emptyJourneyProgress(WORLDS);
try{({solved,completed,responses,attempts}=readState());}catch{progressIssue();}
function mergeSavedProgress(saved){
  if(nexus){({solved,completed,responses,attempts}=saved);return;}
  ({solved,completed,responses,attempts}=mergeJourneyProgress({solved,completed,responses,attempts},saved,WORLDS));
}
function persistProgress(){
  if(nexus)return;
  try{localStorage.setItem(storageKey,serializeJourneyProgress(solved,completed,WORLDS,responses,attempts));}
  catch{progressIssue();}
}
function remember(i,amount,response,attempt){
  try{mergeSavedProgress(readState());}catch{progressIssue();}
  if(attempt!==attempts[i]||amount!==solved[i]+1||completed[i]||i>firstIncomplete())return false;
  responses[i][amount-1]=response;
  const result=lessonResult(WORLDS[i],responses[i]);
  solved[i]=result.answered;completed[i]=result.passed;
  persistProgress();
  return true;
}
function restartLesson(i,attempt){
  try{mergeSavedProgress(readState());}catch{progressIssue();}
  const result=lessonResult(WORLDS[i],responses[i]);
  if(attempt!==attempts[i]||!result.finished||result.passed||i>firstIncomplete())return false;
  attempts[i]++;solved[i]=0;completed[i]=false;
  responses[i]=WORLDS[i].perguntas.map(()=>null);
  persistProgress();
  return true;
}
function firstIncomplete(){
  const at=completed.findIndex(value=>!value);
  return at===-1?total-1:at;
}
const complete=i=>completed[i]===true;
const perfect=i=>complete(i)&&responses[i].length===WORLDS[i].perguntas.length&&responses[i].every(answer=>answer?.correct);
const finished=i=>i<total&&(WORLDS[i].serverManaged?WORLDS[i].serverResult.finished:solved[i]>=WORLDS[i].perguntas.length);
const allComplete=()=>completed.every(Boolean);
let lastPlanet=null;
try{if(!nexus)lastPlanet=localStorage.getItem(visitKey);}catch{progressIssue();}
function landingPlanet(){
  const last=WORLDS.findIndex(w=>w.id===lastPlanet),unlocked=firstIncomplete();
  return last>=0&&last<=lastAccessible()?last:unlocked;
}
function rememberLanding(i){
  if(!WORLDS[i])return;
  lastPlanet=WORLDS[i].id;
  try{if(!nexus)localStorage.setItem(visitKey,lastPlanet);}catch{progressIssue();}
}
let active=landingPlanet(),view="galaxy",quiz=null,mapTimer=0,flightValue=-1,activityPresentation=null;
const hitButtons=[];
let labelSizes=null;
function buildDestinations(){
  byId("destinos").replaceChildren();
  hitButtons.length=0;labelSizes=null;
  for(const [i,w] of DESTINATIONS.entries()){
    const button=document.createElement("button");button.type="button";button.className="planet-hit";
    if(i===WORKSHOP_INDEX)button.id="oficina-asteroide";
    const name=document.createElement("span");name.className="planet-name";name.textContent=w.nome;
    const state=document.createElement("span");state.className="where";name.append(state);
    const line=document.createElement("i");line.className="planet-leader";line.setAttribute("aria-hidden","true");line.hidden=true;
    button.append(name,line);
    button.addEventListener("click",()=>{
      if(view!=="map")return;
      if(i!==WORKSHOP_INDEX&&i>lastAccessible()){
        const msg=byId("map-status");msg.textContent="Conclua "+WORLDS[i-1].nome+" para liberar este planeta.";
        clearTimeout(mapTimer);mapTimer=setTimeout(()=>{msg.textContent="";},4000);return;
      }
      if(i===scene.current)home(i);
      else launch(scene.current,i);
    });
    byId("destinos").append(button);hitButtons.push(button);
  }
}
function placeMap(points,worlds,mapAmount,sun,obstacles){
  const sunName=byId("sun-name"),show=mapAmount>.62;
  sunName.hidden=!show||!sun;
  if(sun&&show){
    sunName.style.left=sun.x+"px";sunName.style.top=(sun.y+SOL.r*sun.k+4)+"px";
  }
  if(!labelSizes||labelSizes.width!==innerWidth||labelSizes.height!==innerHeight){
    const fixed=[...document.querySelectorAll(
      '.marca,#voltar-galaxia,#nav,#som,#rank-hud,#ranking .rank-profile'
    )].map(el=>{
      const r=el.getBoundingClientRect(),pad=el.id==="rank-hud"?10:3;
      return {x:r.x-pad,y:r.y-pad,w:r.width+2*pad,h:r.height+2*pad};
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
    for(const gap of (innerWidth<700?[16,31,49,72,99,124,148]:[19,42,68])){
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
function enterSystem(stage){
  if(view!=="galaxy")return;
  training=stage.training??null;
  preview=stage.preview??null;
  const changed=selectSolarSystem(stage.worlds);
  const to=(preview||training)?.lastPlanet??landingPlanet();
  const destination=DESTINATIONS[to].nome;
  byId("universo").dataset.system=String(ORBIT_LAYOUT.stage??1);
  byId("sun-name").textContent=SOL.name??"Sol";
  byId("mapa-title").textContent=preview?"Etapa 3 · Atividades em preparação":"Sistema solar";
  if(!scene||changed)buildDestinations();
  if(!scene){
    scene=new StarJourney(to,placeMap,flightProgress);
    oficina=new ShipWorkshop(scene,sound,announce,progressIssue);
  }else if(changed)scene.changeSystem(to);
  scene.isConquered=i=>planetState(i)==="complete";
  scene.isPerfect=i=>{
    if(preview)return false;
    if(!training)return perfect(i);
    const result=training.results.get(DESTINATIONS[i].id);
    return result?.state==="complete"&&result.correct===result.total&&(!result.number||result.number===1);
  };
  for(const target of scene.moonTargets||[])target.button.hidden=true;
  scene.canPlayMoon=i=>!!preview||!!training||adminAccess||complete(i);
  scene.moonTargets=preview?preview.targets:training?training.targets:nexus?moonChallenges.map(item=>({
    ...item,button:byId(item.buttonId),satellite:ORBITS[item.world].moons[item.index]
  })):[];
  scene.moonResult=moon=>{
    if(preview)return null;
    if(training)return training.status(moon.id)==="complete"?training.results.get(moon.id):null;
    if(!nexus)return null;
    const target=scene.moonTargets.find(item=>item.satellite===moon);
    return target&&nexus.moonAttempt(target.id)?.result;
  };
  if(preview||training||nexus)updateMoonLabel();
  switchView("jump");nav("Pular voo","ir-icon");
  byId("nav").focus({preventScroll:true});
  announce("Salto para o sistema solar.");
  const dock=skipped=>{
    if(preview||training?.stage===3){
      active=scene.current=to;
      showSystemMap(true);
      announce(preview?"Etapa 3. Explore o sistema Íris. Acesse o Nexus para jogar.":"Etapa 3. Explore o sistema Íris. Quatro planetas, cinco luas e um desafio final.");
      return;
    }
    home(to,{instant:skipped||scene.reduced.matches});
    announce("Você chegou "+DESTINATIONS[to].destino+".");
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
  {key:storageKey,worlds:WORLDS,enter(){enterSystem(this);}},
  {key:"math-nexus.espacial.etapa2.v1",worlds:SECOND_SYSTEM_WORLDS,
    training:new StagePractice(SECOND_SYSTEM_WORLDS,beginMoonLanding,nexus?(nexus.journey.stageTwo||{}):undefined),enter(){enterSystem(this);}},
  {key:"math-nexus.espacial.etapa3.v1",worlds:THIRD_SYSTEM_WORLDS,
    training:nexus?new StagePractice(THIRD_SYSTEM_WORLDS,beginMoonLanding,nexus.journey.stageThree||{},3):null,
    preview:nexus?null:{lastPlanet:0,targets:createMoonTargets(THIRD_SYSTEM_WORLDS,beginMoonLanding)},enter(){enterSystem(this);}}
];
const galaxy=new GalaxyMenu(stages,stage=>{
  if(stage.key===storageKey)return galaxyProgress({solved,completed},WORLDS);
  if(stage.training)return stage.worlds.map(w=>stage.training.results.get(w.id)?.answered||0);
  if(!stage.worlds.length)return [];
  try{return readProgress(stage.key,stage.worlds);}catch{progressIssue();return fresh(stage.worlds);}
},adminAccess);
document.fonts.ready.then(()=>{labelSizes=null;});
const mapControls=new ResizeObserver(()=>{labelSizes=null;});
for(const control of document.querySelectorAll('#rank-hud,#ranking .rank-profile'))mapControls.observe(control);

// Observe the native dialog so Escape, the close button and a session ending
// all restore the same scene, without changing the current view or progress.
function watchClassStats(dialog,root,exterior){
  const sync=()=>{
    const paused=dialog.open;
    root.classList.toggle("class-stats-active",paused);
    if(exterior.visible)exterior.setPaused(paused);
    else scene?.setPaused(paused);
    sound.setPaused(paused);
  };
  new MutationObserver(sync).observe(dialog,{attributes:true,attributeFilter:["open"]});
  if(dialog.open)sync();
}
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
  sound.setView(next);
  if(scene)scene.inGalaxy=galactic;
  byId("galaxia").hidden=!galactic;
  byId("galaxia").inert=next!=="galaxy";
  if(galaxy.exterior.visible!==galactic)galaxy.exterior.setVisible(galactic,oficina?.equipped);
  const canReturn=next==="map"||next==="home";
  byId("voltar-galaxia").hidden=!canReturn;
  byId("voltar-galaxia").disabled=!canReturn;
  byId("home").hidden=screen!=="home";byId("home").inert=departing;
  byId("mapa").hidden=screen!=="map"&&screen!=="arrival";byId("viagem").hidden=next!=="flight";
  byId("mapa").inert=next!=="map";
  byId("ranking").inert=departing;byId("rank-hud").inert=departing;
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
  if(scene?.lessonLanding||scene?.lessonTakeoff)return;
  if(view!=="map"&&view!=="home")return;
  if(scene.lessonDocked){leaveLandedPlanet(returnToGalaxy);return;}
  switchView("departure");nav("Pular voo","ir-icon");
  byId("nav").focus({preventScroll:true});announce("A nave vai contornar "+DESTINATIONS[scene.current].nome+" e voltar à galáxia.");
  scene.depart(galaxy.exterior.warp,(time,duration)=>{
    if(duration<1)return;
    sound.setProgress(time/duration,duration);
    const reveal=ease((time-FLYBY_REVEAL)/(duration-FLYBY_REVEAL));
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
const lessonStates={pending:"Pendente",incomplete:"Incompleto",complete:"Completo",preparing:"Em preparação"};
function planetState(i){
  if(training)return training.status(DESTINATIONS[i].id);
  if(preview)return "preparing";
  return complete(i)?"complete":finished(i)?"incomplete":"pending";
}
function updatePlanetStatus(i){
  const workshop=i===WORKSHOP_INDEX;
  const status=byId("lesson-status"),reset=byId("reset-challenge");
  status.hidden=workshop;
  reset.hidden=workshop||!adminAccess||planetState(i)==="preparing";
  reset.disabled=reset.hidden||!resetOptions(i).length;
  if(workshop)return;
  const state=planetState(i);
  status.dataset.state=state;
  byId("lesson-status-text").textContent=lessonStates[state];
}
function home(i,options={}){
  const {instant=false,focus=true,record=true}=options;
  active=i;scene.current=i;
  if(record&&(preview||training)){if(i!==WORKSHOP_INDEX)(preview||training).lastPlanet=i;}
  else if(record)rememberLanding(i);
  switchView("home");scene.setView("home",i,instant);nav("Sistema solar","mapa-icon");
  const world=DESTINATIONS[i],workshop=i===WORKSHOP_INDEX,final=i===total-1;
  const planet=byId("orbitar");
  const upcoming=!workshop&&planetState(i)==="preparing";
  planet.setAttribute("aria-describedby",workshop?"ajuda-oficina":upcoming?"ajuda-giro":training&&!nexus?"ajuda-treino":"ajuda-planeta");
  planet.setAttribute("aria-label",workshop?"Entrar na oficina":upcoming?world.nome+" · Em preparação":training&&!nexus?"Treinar em "+world.nome:"Abrir aula: "+world.nome);
  byId("title-prefix").textContent=world.prefixo;byId("title-name").textContent=world.nome;
  byId("home").classList.toggle("long",world.nome.length>8);
  const status=byId("etapa");
  status.textContent=upcoming?"Etapa 3 · "+(world.final?"Planeta 5":world.moons.length===1?"1 lua":"2 luas"):
    !preview&&!training&&final&&allComplete()?"Expedição concluída":"";
  status.hidden=!status.textContent;
  updatePlanetStatus(i);
  if(focus)byId("world-title").focus({preventScroll:true});
}
const resetDialog=byId("reset-confirm");
const resetScope=byId("reset-scope");
let resetChoices=[];
function resetOptions(i){
  if(preview)return [];
  if(training)return training.resetOptions(i);
  const world=WORLDS[i];
  const main={planetId:world.id,label:"Planeta · "+world.nome,attemptId:nexus.journey.planets[world.id]?.attempt?.id};
  return [main,...moonChallenges.filter(item=>item.world===i).map(item=>({
    planetId:item.id,label:item.label,attemptId:nexus.moonAttempt(item.id)?.id
  }))].filter(choice=>choice.attemptId);
}
function resetPrompt(){
  const choice=resetChoices[resetScope.selectedIndex];
  byId("reset-description").textContent=training&&!choice.attemptId?
    "Apagar o progresso de “"+choice.label+"” desta visita? Os outros desafios serão mantidos.":
    "Apagar suas respostas e recompensas de “"+choice.label+"”? Os outros desafios serão mantidos.";
}
resetScope.addEventListener("change",resetPrompt);
byId("reset-challenge").addEventListener("click",()=>{
  if(!adminAccess||active===WORKSHOP_INDEX||nexusBusy||view!=="home"||scene.lessonLanding||scene.lessonTakeoff)return;
  resetChoices=resetOptions(active);
  if(!resetChoices.length)return;
  resetScope.replaceChildren(...resetChoices.map(c=>new Option(c.label,c.planetId)));
  resetScope.selectedIndex=0;resetScope.hidden=resetChoices.length<2;resetPrompt();
  resetDialog.showModal();
});
byId("reset-cancel").addEventListener("click",()=>resetDialog.close());
byId("reset-accept").addEventListener("click",async()=>{
  const choice=resetChoices[resetScope.selectedIndex];
  if(!adminAccess||nexusBusy||!choice)return;
  const target={planetId:choice.planetId,attemptId:choice.attemptId};
  resetScope.disabled=true;nexusBusy=true;byId("reset-accept").disabled=true;
  try{
    if(training&&!target.attemptId){
      training.results.delete(target.planetId);
    }else{
      nexus.journey=await nexus.request("/reset-challenge",target);
      training?.restore(nexus.journey[training.progressKey]);
      if(nexus.pending?.planetId===target.planetId)nexus.pending=null;
      mergeSavedProgress(nexus.refresh());
    }
    resetDialog.close();
    const lunar=scene.moonTargets.find(item=>item.id===target.planetId);
    if(lunar){scene.moonFlags.delete(lunar.satellite);updateMoonLabel();}
    if(view==="home")home(active,{instant:true,record:false});
    announce("Desafio resetado.");
  }catch(error){byId("reset-description").textContent=error.message;}
  finally{nexusBusy=false;resetScope.disabled=false;byId("reset-accept").disabled=false;}
});
function leaveLandedPlanet(done){
  if(scene.lessonTakeoff)return;
  if(!scene.lessonDocked){done();return;}
  const root=byId("universo");root.classList.add("lesson-landing");byId("nav").disabled=true;
  scene.takeOffFromLesson(()=>{root.classList.remove("lesson-landing");byId("nav").disabled=false;done();});
}
function map(){
  if(scene.lessonTakeoff)return;
  if(scene.lessonDocked){leaveLandedPlanet(map);return;}
  showSystemMap();
}
function showSystemMap(instant=false){
  labelSizes=null;scene.mapHold=false;
  switchView("map");scene.setView("map",scene.current,instant);
  nav(scene.current===WORKSHOP_INDEX?"Meu asteroide":"Meu planeta","voltar-icon");byId("mapa-title").focus({preventScroll:true});
  refreshMapLabels();
}
function refreshMapLabels(inbound=false){
  const unlockedThrough=lastAccessible();
  for(const [i,button] of hitButtons.entries()){
    const current=i===scene.current,workshop=i===WORKSHOP_INDEX,locked=!workshop&&i>unlockedThrough;
    const badge=button.querySelector(".where");
    const progress=workshop?null:planetState(i);
    const state=current?(inbound?"Destino":"Você está aqui"):
      workshop?"Disponível":locked?"Bloqueado":lessonStates[progress];
    badge.textContent=locked||workshop&&!current?"":state;
    badge.className="where "+(current?"at":progress==="complete"?"done":progress==="incomplete"?"incomplete":"future");
    badge.hidden=!badge.textContent;
    const moons=ORBITS[i].moons.length;
    const satellites=moons===1?", uma lua":moons===2?", duas luas":"";
    button.setAttribute("aria-label",DESTINATIONS[i].nome+satellites+", "+state.toLowerCase());
    if(current&&!inbound)button.setAttribute("aria-current","step");else button.removeAttribute("aria-current");
    button.dataset.locked=String(locked);
  }
}
function launch(from,to){
  if(scene.lessonTakeoff)return;
  if(scene.lessonDocked){leaveLandedPlanet(()=>launch(from,to));return;}
  switchView("flight");nav("Pular voo","ir-icon");
  byId("flight-title").textContent="Rumo "+DESTINATIONS[to].destino;
  byId("flight-title").focus({preventScroll:true});
  scene.fly(from,to,()=>{
    home(to,{instant:true});
    announce("Você chegou "+DESTINATIONS[to].destino+"."+(to===WORKSHOP_INDEX?" Use a entrada do hangar para personalizar sua nave.":""));
  });
}
byId("nav").addEventListener("click",()=>{
  if(scene?.lessonLanding||scene?.lessonTakeoff)return;
  if(view==="jump")galaxy.exterior.finishJump(true);
  else if(view==="departure")scene.finishDeparture(true);
  else if(view==="arrival"||view==="flight")scene.finishFlight(true);
  else if(view==="map")home(scene.current);
  else if(view==="home")map();
});
function positionLessonActions(swapped=false){
  const close=byId("close-quiz"),next=byId("next");
  byId("lesson-header-actions").append(swapped?next:close);
  byId("lesson-footer-actions").append(swapped?close:next);
  close.className=swapped?"primary":"activity-exit";next.className=swapped?"activity-exit":"primary quiz-next";
}
// The moon shares the lesson renderer, never the planet's progress or unlocks.
const moonChallenges=[
  {id:"lua-soma",world:0,index:0,buttonId:"moon-extra",label:"Lua dos Números"},
  {id:"lua-media",world:2,index:0,buttonId:"moon-medium",label:"Lua 1"},
  {id:"lua-dificil",world:2,index:1,buttonId:"moon-hard",label:"Lua 2"},
  {id:"lua-economia",world:4,index:0,buttonId:"moon-savings",label:"Lua da Economia"}
];
function updateMoonLabel(){
  if(preview||training){
    for(const {id,button,label} of (preview||training).targets){
      const result=training?.results.get(id);
      const state=preview?"preparing":training.status(id);
      button.title=label+" · "+(state==="preparing"||!training.connected?lessonStates[state]:
        result?.result?"Rever desafio extra · "+result.correct+" de 7 acertos":
        result?.answered?"Continuar desafio extra · "+result.answered+" de 7 respondidas":"7 questões · Uma tentativa");
      button.setAttribute("aria-label",button.title);
    }
    return;
  }
  for(const {id,buttonId,label} of moonChallenges){
    const a=nexus.moonAttempt(id);
    const state=a?.result?"Rever desafio extra · "+a.result.correct+" de 7 acertos":
      a?.responses.length?"Continuar desafio extra · "+a.responses.length+" de 7 respondidas":
      "Desafio extra · 7 questões · Uma tentativa";
    byId(buttonId).title=label+" · "+state;
    byId(buttonId).setAttribute("aria-label",label+" · "+state);
  }
}
function moonLesson(attempt,id){
  const world={id,nome:"Desafio extra",serverManaged:true};
  world.perguntas=attempt.questions.map(q=>[q.prompt,q.choices.map(c=>c.text),null,"",""]);
  ACTIVITY_CONTENT[world.id]={title:attempt.title,items:attempt.questions.map(q=>({
    unit:"",kind:q.art?"numeracy":"remote",lesson:q.art,questionId:q.id,
    story:q.story||"",prompt:q.prompt,alt:q.art?.alt||""
  }))};
  return world;
}
function moonResponse(i){
  const a=nexus.moonAttempt(quiz.moon.id),r=a.responses[i];
  return r&&{choiceIndex:a.questions[i].choices.findIndex(c=>c.id===r.choiceId),correct:r.correct};
}
function lunarBusy(value){
  byId("universo").classList.toggle("lesson-landing",value);
  byId("nav").disabled=value;byId("voltar-galaxia").disabled=value;
  byId("reset-challenge").disabled=value||!adminAccess||!resetOptions(active).length;
}
function leaveMoon(){
  lunarBusy(true);
  scene.takeOffFromLesson(()=>{
    byId("universo").classList.remove("moon-flight");
    lunarBusy(false);
    byId("orbitar").focus({preventScroll:true});
  });
}
function showQuiz(){
  positionLessonActions();byId("close-quiz").before(soundButton);
  byId("quiz").showModal();sound.setView("quiz");
}
async function openTraining(site,finish){
  if(quiz||nexusBusy||training.status(site.id)==="preparing")return;
  let round;
  if(nexus&&training.usesBank(site.id)){
    const stage=training,target=active;
    nexusBusy=true;lunarBusy(true);
    byId("storage-notice").hidden=true;
    try{
      round=await stage.openBank(nexus,site);
      if(view!=="home"||training!==stage||active!==target)return;
    }catch(error){
      if(view==="home"&&training===stage&&active===target){
        byId("storage-notice").textContent=error.message;byId("storage-notice").hidden=false;
      }
    }finally{nexusBusy=false;lunarBusy(false);}
    if(!round){finish();return;}
  }else round=training.createRound(site);
  quiz={world:active,round,finish,step:round.responses.length,review:false};
  showQuiz();
  if(round.result)showLessonResult();else question();
}
async function openMoonLesson(item=moonChallenges[0]){
  try{
    await nexus.attempt(item.id);
    mergeSavedProgress(nexus.refresh());
    const a=nexus.moonAttempt(item.id);
    quiz={world:item.world,moon:moonLesson(a,item.id),moonFinishedOnEntry:!!a.result,attempt:a.id,step:a.responses.length,screen:"questions",review:false,answered:false};
    showQuiz();
    if(nexus.pending?.planetId===item.id&&a.responses.some(r=>r.questionId===nexus.pending.questionId))nexus.pending=null;
    if(a.result)showLessonResult();else question();
  }catch(error){
    if(quiz?.moon){quiz=null;byId("quiz").close();byId("nav").after(soundButton);}
    byId("storage-notice").textContent=error.message;byId("storage-notice").hidden=false;
    leaveMoon();
  }finally{nexusBusy=false;}
}
function beginMoonLanding(item){
  if(preview||training?.status(item.id)==="preparing"){
    if(view==="home"&&item.world===active&&scene.moonTargets.includes(item)){
      const message="Lua "+(item.index+1)+" em preparação";
      if(planetState(active)==="preparing")byId("lesson-status-text").textContent=message;
      announce(message);
    }
    return;
  }
  if((!nexus&&!training)||nexusBusy||view!=="home"||active!==item.world||!scene.canPlayMoon(item.world)||quiz||scene.tween||scene.lessonLanding||scene.lessonTakeoff)return;
  if(scene.lessonDocked){leaveLandedPlanet(()=>beginMoonLanding(item));return;}
  lunarBusy(true);nexusBusy=true;
  byId("universo").classList.add("moon-flight");
  announce("Pousando na "+item.label+" para o desafio extra.");
  scene.landForLesson(()=>{
    if(!training)return openMoonLesson(item);
    nexusBusy=false;
    openTraining(item.satellite,()=>{updateMoonLabel();leaveMoon();});
  },()=>{
    byId("universo").classList.remove("moon-flight");
    lunarBusy(false);nexusBusy=false;
  },ORBITS[item.world].moons[item.index]);
}
for(const item of moonChallenges)byId(item.buttonId).addEventListener("click",()=>beginMoonLanding(item));
function openLesson(prepared=false){
  if(preview&&active!==WORKSHOP_INDEX)return;
  if(training&&active!==WORKSHOP_INDEX){
    if(view!=="home"||nexusBusy)return;
    openTraining(training.worlds[active],()=>{
      updatePlanetStatus(active);
      leaveLandedPlanet(()=>byId("orbitar").focus({preventScroll:true}));
    });
    return;
  }
  if(nexus&&!prepared&&active!==WORKSHOP_INDEX){prepareNexusLesson();return;}
  if(view!=="home"||quiz)return;
  if(active===WORKSHOP_INDEX){oficina.enter();return;}
  try{mergeSavedProgress(readState());}catch{progressIssue();}
  if(active>lastAccessible())return;
  quiz={world:active,wasComplete:complete(active),attempt:attempts[active],step:solved[active],review:false,screen:"questions",answered:false,correct:false,selected:null};
  showQuiz();
  if(finished(active))showLessonResult();else question();
}
async function prepareNexusLesson(){
  if(nexusBusy||view!=="home"||quiz)return;
  const target=active;nexusBusy=true;
  try{
    await nexus.attempt(WORLDS[target].id);mergeSavedProgress(nexus.refresh());
    if(view==="home"&&active===target)openLesson(true);
  }catch(error){announce(error.message);byId("storage-notice").textContent=error.message;byId("storage-notice").hidden=false;}
  finally{nexusBusy=false;}
}
function beginLessonLanding(){
  if(nexusBusy)return;
  if(view!=="home"||quiz||scene.lessonLanding||scene.lessonTakeoff)return;
  if(active!==WORKSHOP_INDEX&&planetState(active)==="preparing"){
    byId("lesson-status-text").textContent=DESTINATIONS[active].final?"Desafio em preparação":"Atividade em preparação";
    return;
  }
  if(active===WORKSHOP_INDEX||(!training&&finished(active))||scene.lessonDocked){openLesson();return;}
  if(!training){
    try{mergeSavedProgress(readState());}catch{progressIssue();}
  }
  if(active>lastAccessible())return;
  const target=active;
  const busy=value=>{
    byId("universo").classList.toggle("lesson-landing",value);
    byId("orbitar").setAttribute("aria-disabled",String(value));
    byId("nav").disabled=value;byId("voltar-galaxia").disabled=value;
  };
  busy(true);announce("Pousando no planeta "+(training?training.worlds:WORLDS)[target].nome+".");
  scene.landForLesson(()=>{
    busy(false);
    if(view==="home"&&active===target)openLesson();
  },()=>busy(false));
}
byId("orbitar").addEventListener("click",beginLessonLanding);
byId("orbitar").addEventListener("keydown",e=>{
  if(e.altKey||e.ctrlKey||e.metaKey)return;
  if(e.key==="Enter"||e.key===" "){e.preventDefault();if(!e.repeat)beginLessonLanding();}
});
function syncQuizFromProgress(){
  if(!quiz)return;
  if(quiz.attempt!==attempts[quiz.world]){
    quiz.attempt=attempts[quiz.world];quiz.review=false;quiz.step=solved[quiz.world];
    quiz.screen="questions";
  }
  if(quiz.screen==="result"&&!finished(quiz.world)){quiz.step=solved[quiz.world];quiz.review=false;}
  if(quiz.step>=WORLDS[quiz.world].perguntas.length||quiz.screen==="result")showLessonResult();
  else question();
}
function videoStorageKey(current){
  const id=WORLDS[current.world].id;
  return storageKey+".video."+(id==="soma"?"":id+".")+current.attempt;
}
function localVideoCompleted(){
  try{return Number(localStorage.getItem(videoStorageKey(quiz)))>0;}
  catch{return false;}
}
function videoCheckpoint(){
  if(!quiz||quiz.moon||quiz.review)return 0;
  if(quiz.round)return quiz.round.videoDue||0;
  if(finished(quiz.world))return 0;
  const planetId=WORLDS[quiz.world].id;
  if(!Object.hasOwn(planetLessons,planetId))return 0;
  if(nexus)return nexus.journey.planets[planetId].attempt.videoDue||0;
  const count=solved[quiz.world],list=responses[quiz.world];
  if(localVideoCompleted())return 0;
  return list.slice(0,count).filter(r=>r?.correct===false).length>=2?count:0;
}
function shouldOfferVideo(){
  if(quiz.review||quiz.step!==0||quiz.videoOffered===quiz.attempt)return false;
  const id=WORLDS[quiz.world].id,lesson=planetLessons[id];
  if(!lesson)return false;
  if(quiz.moon)return true;
  if(!nexus)return !localVideoCompleted();
  const attempt=nexus.journey.planets[id]?.attempt;
  if(id==="multiplicacao"&&attempt?.title==="Multiplicação"||id==="divisao"&&attempt?.title==="Divisão")return false;
  const watched=attempt?.watched||[];
  return (lesson.parts||[lesson]).some((_,i)=>!watched.includes(i+1));
}
function showSubjectVideos(current,due,planetId){
  const attempt=nexus.journey.planets[planetId].attempt;
  // Single-video checkpoints are response counts, never player indices.
  const requiredPart=due&&!planetLessons[planetId].parts?1:due;
  const resume=current.screen==="questions"&&current.answered&&!due;
  const saveVideo=async(part,skip=false)=>{
    nexus.journey=await nexus.request("/lesson-video",{planetId,attemptId:attempt.id,checkpoint:due,part,...(skip?{skip:true}:{})});
    mergeSavedProgress(nexus.refresh());
  };
  planetVideo.show(planetId,Boolean(due),async(part,skip)=>{
    if(skip)await saveVideo(part,true);
    if(quiz!==current||resume)return;
    if(due)current.step=solved[current.world];
    question();
  },{due:requiredPart,watched:attempt.watched,onWatched:saveVideo,canSkip:canSkipLessonVideo()});
}
function hasTrainingVideos(round){
  return Array.isArray(round?.watched)&&Object.hasOwn(secondLessons,round.id);
}
function showTrainingVideos(current,due){
  const round=current.round,stage=training;
  round.videoOffered=true;
  const save=(part,skip=false)=>stage.saveVideo(nexus,round,due,part,skip);
  planetVideo.show(round.id,Boolean(due),async(part,skip)=>{
    if(skip)await save(part,true);
    if(quiz!==current||(!due&&current.screen==="questions"))return;
    if(round.result){showLessonResult();return;}
    if(round.roundId)current.step=round.responses.length;
    // An attempt begun before these lessons launched can have several topics due.
    if(round.videoDue)setTimeout(()=>{if(quiz===current)question();},0);
    else question();
  },{due,watched:round.watched,onWatched:save,canSkip:canSkipLessonVideo()});
}
byId("final-videos").addEventListener("click",()=>{
  if(!quiz||nexusBusy||quiz.review||quiz.screen!=="questions")return;
  if(quiz.round?hasTrainingVideos(quiz.round):WORLDS[quiz.world].id==="final")presentVideo(videoCheckpoint());
});
function presentVideo(due){
  const current=quiz;
  nexus?.track?.(nexus.clockKey,false);
  if(current.round)return showTrainingVideos(current,due);
  const planetId=WORLDS[current.world].id;
  current.videoOffered=current.attempt;
  const single=!planetLessons[planetId].parts;
  if(!current.moon&&nexus&&(single||Array.isArray(nexus.journey.planets[planetId].attempt.watched)))return showSubjectVideos(current,due,planetId);
  planetVideo.show(planetId,Boolean(due),async(part,skip)=>{
    if(due){
      if(nexus){
        const attempt=nexus.journey.planets[planetId].attempt;
        nexus.journey=await nexus.request("/lesson-video",{planetId,attemptId:attempt.id,checkpoint:due,...(part?{part}:{}),...(skip?{skip:true}:{})});
        mergeSavedProgress(nexus.refresh());
      }else localStorage.setItem(videoStorageKey(current),String(due));
    }
    if(quiz===current){current.step=current.moon?nexus.moonAttempt(current.moon.id).responses.length:solved[current.world];question();}
  },{canSkip:canSkipLessonVideo(),...(!nexus&&single?{
    due:due?1:0,onWatched:()=>localStorage.setItem(videoStorageKey(current),"1")
  }:{})});
}
// Official attempts only use the current key provided by Nexus.
let showAnswerKey=true;
function displayAnswerKey(){
  const toggle=byId("answer-key");
  toggle.hidden=!canViewAnswerKey()||!(quiz.keyIndex>=0);
  if(toggle.hidden)quiz.keyIndex=-1;
  toggle.setAttribute("aria-pressed",String(showAnswerKey));
  toggle.title=showAnswerKey?"Ocultar gabarito":"Mostrar gabarito";
  for(const [index,item] of [...byId("answers").children].entries()){
    const mark=item.querySelector(".answer-state"),correct=index===quiz.keyIndex;
    if(!toggle.hidden&&showAnswerKey){
      item.dataset.key=correct?"right":"wrong";
      item.setAttribute("aria-description",correct?"Resposta correta":"Resposta incorreta");
      mark.textContent=correct?"✓":"×";
    }else if(item.dataset.key){
      delete item.dataset.key;
      item.setAttribute("aria-description","");
      mark.textContent=item.classList.contains("wrong")?"×":"✓";
    }
  }
}
byId("answer-key").addEventListener("click",()=>{
  if(!canViewAnswerKey()||quiz?.screen!=="questions"||!(quiz.keyIndex>=0))return;
  showAnswerKey=!showAnswerKey;
  displayAnswerKey();
});
function question(){
  const due=videoCheckpoint();
  if(quiz.round){
    const round=quiz.round;
    if(!quiz.review&&hasTrainingVideos(round)){
      const offer=!quiz.step&&!round.videoOffered&&secondLessons[round.id].parts.some((_,i)=>!round.watched.includes(i+1));
      if(due||offer)return presentVideo(due);
    }
    return renderQuestion(round);
  }
  if(due||shouldOfferVideo()){
    presentVideo(due);
    if(quiz.moon){
      planetVideo.dialog.querySelector("#planet-video-title").textContent="Desafio extra · "+nexus.moonAttempt(quiz.moon.id).title;
      planetVideo.message="";
      planetVideo.status.textContent="";
    }
    return;
  }
  quiz.practice=!quiz.moon&&!quiz.review&&nexus?.journey?.planets[WORLDS[quiz.world].id]?.attempt?.practice||null;
  if(quiz.practice)quiz.step=quiz.practice.position-1;
  renderQuestion(quiz.moon||WORLDS[quiz.world]);
}
function renderQuestion(w){
  positionLessonActions();
  answerResult.reset();
  quiz.screen="questions";quiz.answered=false;quiz.correct=false;quiz.selected=null;
  byId("activity-content").hidden=false;byId("lesson-result").hidden=true;byId("review-lesson").hidden=true;
  const q=quiz.practice?[quiz.practice.prompt,quiz.practice.choices.map(c=>c.text)]:w.perguntas[quiz.step];
  if(!q){showLessonResult();return;}
  if(!activityPresentation)activityPresentation=new ActivityPresentation();
  const art=activityPresentation.show(w,quiz.step,quiz.practice);
  byId("final-videos").hidden=quiz.review||(w.id!=="final"&&!hasTrainingVideos(quiz.round));
  if(w.id==="final"){
    const part=nexus.journey.planets.final.attempt.questions[quiz.step].part;
    byId("activity-title").textContent=finalLessons[part-1].title;
  }else if(w.final&&art.topic){
    byId("activity-title").textContent=art.topic;
  }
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
      if(!quiz||quiz.answered||quiz.review||b.disabled||nexusBusy)return;
      quiz.selected={n,button:b};
      for(const item of choices.children)item.setAttribute("aria-pressed",String(item===b));
      byId("confirm-answer").disabled=false;
    });choices.append(b);
  }
  quiz.keyIndex=-1;
  if(quiz.round){
    if(lessonStaff)quiz.keyIndex=q[1].indexOf(q[2]);
  }else if(canViewAnswerKey()){
    const attempt=quiz.moon?nexus.moonAttempt(w.id):nexus.journey.planets[w.id]?.attempt;
    const remote=quiz.practice||attempt?.questions[quiz.step];
    if(remote?.correctChoiceId)quiz.keyIndex=remote.choices.findIndex(c=>c.id===remote.correctChoiceId);
  }
  displayAnswerKey();
  if(quiz.round){
    if(quiz.review)showAnswer(quiz.round.responses[quiz.step]);
    else byId("question").focus({preventScroll:true});
    if(quiz.round.roundId)updateNexusClock();
    return;
  }
  if(quiz.moon&&moonResponse(quiz.step))showAnswer(moonResponse(quiz.step));
  else if(!quiz.moon&&!quiz.practice&&(quiz.review||quiz.step<solved[quiz.world]))showAnswer(responses[quiz.world][quiz.step]);
  else byId("question").focus({preventScroll:true});
  if(nexus)updateNexusClock();
}
function showAnswer(response){
  const w=quiz.round||quiz.moon||WORLDS[quiz.world],q=quiz.practice?[quiz.practice.prompt,quiz.practice.choices.map(c=>c.text),null,null,""]:w.perguntas[quiz.step],feedback=byId("feedback");
  if(quiz.keyIndex>=0&&!canViewAnswerKey())displayAnswerKey();
  quiz.answered=true;quiz.correct=response?.correct??false;quiz.selected=null;
  for(const [index,item] of [...byId("answers").children].entries()){
    item.disabled=true;item.setAttribute("aria-pressed",String(index===response?.choiceIndex));
    if((nexus||quiz.round)?response?.correct&&index===response.choiceIndex:q[1][index]===q[2])item.classList.add("right");
    else if(index===response?.choiceIndex){
      item.classList.add("wrong");item.querySelector(".answer-state").textContent="×";
    }
  }
  feedback.dataset.kind=response?(response.correct?"right":"wrong"):"";
  feedback.textContent=response?.correct?"Isso mesmo! "+q[4]:"Resposta incorreta.";
  byId("confirm-answer").disabled=true;byId("confirm-answer").hidden=true;
  const retry=quiz.round&&!quiz.round.roundId&&!quiz.review&&!quiz.correct;
  const practice=!quiz.round&&!quiz.review&&nexus?.journey?.planets[w.id]?.attempt?.practice;
  byId("next").textContent=retry?"Tentar de novo":practice?"Praticar esta habilidade":
    quiz.step+1<w.perguntas.length?"Próximo desafio":"Ver resultado";
  byId("next").hidden=false;byId("next").focus({preventScroll:true});
}
function showLessonResult(){
  if(!quiz)return;
  byId("final-videos").hidden=true;
  byId("answer-key").hidden=true;
  const w=quiz.round||quiz.moon||WORLDS[quiz.world];
  const offline=quiz.round&&!w.roundId,extra=quiz.moon||quiz.round?.extra;
  let result;
  if(quiz.round){
    result=offline?{...training.results.get(w.id),finished:true,passed:true,points:0,credits:0}
      :{...w.result,finished:!!w.result};
  }else if(quiz.moon){
    const moonResult=nexus.moonAttempt(w.id).result;
    result={...moonResult,finished:!!moonResult,passed:true};
  }else result=lessonResult(w,responses[quiz.world]);
  if(!result.finished){quiz.step=quiz.moon?nexus.moonAttempt(quiz.moon.id).responses.length:solved[quiz.world];quiz.review=false;question();return;}
  positionLessonActions(!quiz.round&&!quiz.moon&&result.passed&&quiz.world<total-1);
  answerResult.reset();activityPresentation?.hide();
  quiz.screen="result";quiz.review=false;quiz.answered=true;quiz.selected=null;
  byId("activity-content").hidden=true;byId("lesson-result").hidden=false;
  byId("lesson-result").dataset.state=result.passed?"complete":"incomplete";
  byId("activity-title").textContent=activityText(ACTIVITY_CONTENT[w.id]?.title||w.nome);
  byId("activity-breadcrumb").textContent="· Etapa "+(w.stage??1)+" · "+w.nome;
  byId("quiz-progress").textContent=extra?"Resultado do desafio extra":"Resultado da aula";
  const track=byId("activity-track");
  track.setAttribute("aria-valuemax",String(result.total));track.setAttribute("aria-valuenow",String(result.total));
  track.setAttribute("aria-valuetext",result.correct+" acertos em "+result.total+" questões");track.firstElementChild.style.width="100%";
  byId("lesson-result-title").textContent=offline?"Treino concluído!":
    extra?(result.correct===7?"Desafio perfeito! Bônus de 50%":"Desafio extra concluído!"):
    result.passed?"Aula completa!":"Aula incompleta";
  const earned=quiz.round||w.serverManaged?result:lessonRewards(result,quiz.attempt+1,0,w.id);
  if(w.id==="final"||(!offline&&w.final)){
    byId("lesson-result-title").textContent=earned.points===400?"Desafio perfeito! Recompensa em dobro":
      result.passed?"Desafio final concluído!":"Desafio final incompleto";
  }
  const gain=value=>value>0?"+"+value:"0";
  byId("lesson-result-points").textContent=gain(earned.points);
  byId("lesson-result-score").textContent=Math.floor(result.correct*100/result.total)+"%";
  byId("lesson-result-count").textContent=quiz.round&&result.total===1?(result.correct?"1 acerto":"0 acertos"):
    result.correct+" de "+result.total+" acertos";
  byId("lesson-result-credits").textContent=gain(earned.credits);
  byId("feedback").textContent=offline?"Treino sem pontos. O resultado considera a primeira resposta de cada questão.":
    result.passed?"":"Acerte pelo menos "+result.required+" de "+result.total+" para passar.";
  byId("feedback").dataset.kind="";
  byId("confirm-answer").hidden=true;byId("confirm-answer").disabled=true;
  byId("review-lesson").hidden=false;
  byId("next").textContent=quiz.round||quiz.moon?(result.passed?"Concluir":"Tentar aula novamente"):result.passed?(quiz.world<total-1?"Viajar para "+WORLDS[quiz.world+1].nome:"Concluir etapa"):"Tentar aula novamente";
  byId("next").hidden=false;
  document.querySelector(".activity-scroll").scrollTop=0;
  byId("lesson-result-title").focus({preventScroll:true});
}
async function answer(n,b){
  if(!quiz||quiz.answered||quiz.review||nexusBusy||(!nexus&&b.disabled))return;
  const choiceIndex=[...byId("answers").children].indexOf(b);
  if(choiceIndex<0)return;
  if(quiz.round){
    let response;
    if(quiz.round.roundId){
      nexusBusy=true;byId("confirm-answer").disabled=true;
      try{response=await training.submitBank(nexus,quiz.round,quiz.step,choiceIndex);}
      catch(error){
        byId("feedback").textContent=error.message;byId("confirm-answer").disabled=false;
        return;
      }finally{nexusBusy=false;if(!response)updateNexusClock();}
    }else response=training.submit(quiz.round,quiz.step,choiceIndex);
    showAnswer(response);
    answerResult.show(response.correct?"right":"wrong");
    if(quiz.round.videoDue)scheduleRequiredVideo();
    return;
  }
  const q=(quiz.moon||WORLDS[quiz.world]).perguntas[quiz.step];
  if(nexus){
    const current=quiz,planet=(current.moon||WORLDS[current.world]).id;
    const attempt=current.moon?nexus.moonAttempt(current.moon.id):nexus.journey.planets[planet].attempt;
    const remote=current.practice||attempt.questions[current.step];
    nexusBusy=true;byId("confirm-answer").disabled=true;
    for(const item of byId("answers").children)item.disabled=true;
    try{
      await nexus.answer(planet,remote.id,remote.choices[choiceIndex].id);
      mergeSavedProgress(nexus.refresh());
      const response=current.moon?moonResponse(current.step):current.practice?{choiceIndex,correct:nexus.journey.planets[planet].attempt.lastPractice.correct}:responses[current.world][current.step];
      if(!response)throw new Error("Resposta ainda não confirmada. Tente novamente.");
      if(quiz===current){showAnswer(response);answerResult.show(response.correct?"right":"wrong");if(!current.moon)scheduleRequiredVideo();}
    }catch(error){if(quiz===current){byId("feedback").textContent=error.message;byId("confirm-answer").disabled=false;}}
    finally{nexusBusy=false;}
    return;
  }
  const response={choiceIndex,correct:n===q[2]};
  if(!remember(quiz.world,quiz.step+1,response,quiz.attempt)){syncQuizFromProgress();return;}
  showAnswer(response);
  answerResult.show(response.correct?"right":"wrong");
  scheduleRequiredVideo();
}
function scheduleRequiredVideo(){
  const current=quiz,due=videoCheckpoint();
  if(due){
    setTimeout(()=>{if(quiz===current&&videoCheckpoint()===due&&!planetVideo.dialog.open)presentVideo(due);},1900);
    return;
  }
  const planet=WORLDS[current.world].id,practice=nexus?.journey?.planets[planet]?.attempt?.practice;
  if(practice)setTimeout(()=>{
    if(quiz===current&&quiz.answered&&!quiz.practice&&!quiz.review&&
       nexus.journey.planets[planet].attempt.practice?.id===practice.id)question();
  },1900);
}
function closeQuiz(advance=false,revealOvni=false){
  if(!quiz||nexusBusy)return;
  if(!quiz.round||quiz.round.roundId)nexus?.track?.(nexus.clockKey,false);
  answerResult.reset();
  const q=quiz;quiz=null;activityPresentation?.hide();byId("quiz").close();
  byId("nav").after(soundButton);
  if(q.round){sound.setView("home");q.finish();return;}
  if(q.moon){
    updateMoonLabel();sound.setView("home");
    if(!q.moonFinishedOnEntry&&nexus.moonAttempt(q.moon.id).result)scene.celebrateMoon(leaveMoon);
    else leaveMoon();
    return;
  }
  if(advance===true&&q.screen==="result"&&complete(q.world)&&q.world<total-1){
    launch(q.world,q.world+1);return;
  }
  if(advance===true&&q.screen==="result"&&q.world===total-1&&allComplete()){
    if(WORLDS[q.world].id==="final"&&nexus?.session?.student?.role==="student"){
      // Show the full system immediately. The reward has its own camera and never equips the ship.
      showSystemMap(true);
      if(!revealOvni)return;
      scene.setPaused(true);
      showOvniReward(workshop=>{
        scene.setPaused(false);
        if(workshop)launch(scene.current,WORKSHOP_INDEX);
        else byId("mapa-title").focus({preventScroll:true});
      });
      return;
    }
    showGalaxy(1);
    announce("Etapa 1 concluída! Você liberou o segundo sistema solar.");return;
  }
  home(q.world,{instant:true,focus:false});
  if(!q.wasComplete&&complete(q.world))scene.celebrateConquest();
  byId("orbitar").focus({preventScroll:true});
}
byId("next").addEventListener("click",async()=>{
  if(nexusBusy)return;
  if(!quiz?.answered)return;
  if(videoCheckpoint()){presentVideo(videoCheckpoint());return;}
  if(quiz.round||quiz.moon){
    if(quiz.screen==="result"){
      if(quiz.round?.result?.passed===false){
        const next=byId("next");
        nexusBusy=true;next.disabled=true;
        try{
          quiz.round=await training.openBank(nexus,quiz.round.site,quiz.round.roundId);
          quiz.step=quiz.round.responses.length;
          quiz.review=false;
          if(quiz.round.result)showLessonResult();else question();
        }catch(error){byId("feedback").textContent=error.message;}
        finally{nexusBusy=false;next.disabled=false;updateNexusClock();}
        return;
      }
      closeQuiz();return;
    }
    if(quiz.round&&!quiz.round.roundId&&!quiz.review&&!quiz.correct){question();return;}
    if(++quiz.step>=(quiz.round||quiz.moon).perguntas.length)showLessonResult();else question();
    return;
  }
  try{mergeSavedProgress(readState());}catch{progressIssue();}
  if(quiz.attempt!==attempts[quiz.world]){syncQuizFromProgress();return;}
  if(quiz.screen==="result"){
    if(complete(quiz.world)){
      if(WORLDS[quiz.world].id!=="final"||!allComplete()||nexus?.session?.student?.role!=="student"){
        closeQuiz(true);return;
      }
      const next=byId("next"),review=byId("review-lesson");
      nexusBusy=true;next.disabled=review.disabled=true;next.textContent="Concluindo…";
      let first;
      try{first=await nexus.firstOvniVisit("reveal");}
      catch(error){byId("feedback").textContent=error.message;return;}
      finally{nexusBusy=false;next.disabled=review.disabled=false;next.textContent="Concluir etapa";}
      closeQuiz(true,first);return;
    }
    if(nexus){
      nexusBusy=true;byId("next").disabled=true;
      try{await nexus.attempt(WORLDS[quiz.world].id,true);mergeSavedProgress(nexus.refresh());quiz.attempt=attempts[quiz.world];quiz.step=0;quiz.review=false;question();}
      catch(error){byId("feedback").textContent=error.message;}
      finally{nexusBusy=false;byId("next").disabled=false;}
      return;
    }
    if(!restartLesson(quiz.world,quiz.attempt)){syncQuizFromProgress();return;}
    quiz.attempt=attempts[quiz.world];quiz.step=0;quiz.review=false;question();return;
  }
  if(!quiz.review&&nexus?.journey?.planets[WORLDS[quiz.world].id]?.attempt?.practice){question();return;}
  if(quiz.step+1>=WORLDS[quiz.world].perguntas.length){showLessonResult();return;}
  quiz.step++;question();
});
byId("review-lesson").addEventListener("click",()=>{
  if(nexusBusy||!quiz||quiz.screen!=="result")return;
  if(quiz.round||quiz.moon){quiz.review=true;quiz.step=0;question();return;}
  try{mergeSavedProgress(readState());}catch{progressIssue();}
  if(quiz.attempt!==attempts[quiz.world]){syncQuizFromProgress();return;}
  quiz.review=true;quiz.step=0;question();
});
byId("confirm-answer").addEventListener("click",()=>{
  if(!quiz?.selected||quiz.answered)return;
  answer(quiz.selected.n,quiz.selected.button);
});
byId("close-quiz").addEventListener("click",()=>closeQuiz());
byId("quiz").addEventListener("cancel",e=>{e.preventDefault();closeQuiz();});
document.addEventListener("keydown",e=>{
  if(e.key!=="Escape"||byId("quiz").open||byId("oficina").open||byId("ovni-recompensa").open||e.defaultPrevented)return;
  if(view==="map")home(scene.current);
  else if(view==="jump")galaxy.exterior.finishJump(true);
  else if(view==="departure")scene.finishDeparture(true);
  else if(view==="arrival"||view==="flight")scene.finishFlight(true);
});
window.addEventListener("storage",e=>{
  if(nexus)return;
  if(e.key===visitKey||e.key===null)lastPlanet=e.newValue??null;
  if(e.key!==null&&!stages.some(stage=>stage.key===e.key))return;
  if(e.key===storageKey||e.key===null){
    try{mergeSavedProgress(readState());}catch{return;}
    if(quiz&&!quiz.round&&(quiz.attempt!==attempts[quiz.world]||quiz.screen==="result"||!quiz.answered&&quiz.step<solved[quiz.world]))syncQuizFromProgress();
  }
  if(view==="galaxy"){galaxy.refresh();return;}
  if(view==="map")map();
  else if(view==="home"&&!quiz&&!oficina.phase)home(active,{instant:true,focus:false,record:false});
});
function updateNexusClock(){
  if(!nexus)return;
  if(quiz?.round){
    const item=quiz.round.content.items[quiz.step];
    const playing=!planetVideo.dialog.open&&quiz.round.roundId&&item&&quiz.screen==="questions"&&!quiz.answered&&!quiz.review&&!nexusBusy;
    nexus.track(playing?quiz.round.roundId+":"+item.questionId:nexus.clockKey,
      Boolean(playing&&!document.hidden&&document.hasFocus()));
    return;
  }
  const playing=!planetVideo.dialog.open&&quiz&&quiz.screen==="questions"&&!quiz.answered&&!quiz.review&&!nexus.pending;
  const attempt=playing?(quiz.moon?nexus.moonAttempt(quiz.moon.id):nexus.journey.planets[WORLDS[quiz.world].id].attempt):null;
  const key=attempt?attempt.id+":"+(quiz.practice||attempt.questions[quiz.step]).id:nexus.clockKey;
  nexus.track(key,Boolean(playing&&!document.hidden&&document.hasFocus()));
}
if(nexus){
  document.addEventListener("visibilitychange",updateNexusClock);
  window.addEventListener("focus",updateNexusClock);
  window.addEventListener("blur",()=>nexus.track(nexus.clockKey,false));
  window.addEventListener("pagehide",()=>nexus.track(nexus.clockKey,false));
}
showGalaxy(null,{focus:false});
if(nexus&&nexus.session.student.role!=="student")watchClassStats(byId("class-stats"),byId("universo"),galaxy.exterior);
