"use strict";
const planetLessons={
  soma:{src:"assets/videoaula-numeros.mp4",title:"Planeta dos Números",label:"Videoaula sobre o sistema de numeração decimal"},
  subtracao:{src:"assets/videoaula-mapas.mp4",title:"Mapas e figuras",label:"Videoaula Siga o mapa! Trajetos, localização e figuras"},
  multiplicacao:{title:"Adição e subtração",parts:[
    {src:"assets/videoaula-operacoes-1.mp4",title:"Contas sem reagrupamento",label:"Igualdades, cálculo mental e contas sem reagrupamento"},
    {src:"assets/videoaula-operacoes-2.mp4",title:"Contas com reagrupamento",label:"Adição e subtração com reagrupamento"}
  ]},
  divisao:{title:"Medidas de tempo",parts:[
    {src:"assets/videoaula-tempo-1.mp4",title:"Leitura de relógios",label:"Relógios, horas, minutos e segundos"},
    {src:"assets/videoaula-tempo-2.mp4",title:"Intervalos de tempo",label:"Início, término e duração de atividades"}
  ]},
  nucleo:{title:"Calcular para economizar",parts:[
    {src:"assets/videoaula-economia-1.mp4",title:"Cédulas, moedas e trocas",label:"Dinheiro, cédulas, moedas e equivalências"},
    {src:"assets/videoaula-economia-2.mp4",title:"Compras, vendas e troco",label:"Compra, venda e cálculo do troco"}
  ]}
};
const finalLessons=[{...planetLessons.soma,title:"Números"},planetLessons.subtracao,
  ...planetLessons.multiplicacao.parts,...planetLessons.divisao.parts,...planetLessons.nucleo.parts];
planetLessons.final={title:"Desafio final",parts:finalLessons};

// Mission order matches the chapter banks. Each moon offers just its own lesson.
const secondChapters={
  "e2-reta":{title:"Ao infinito e além",parts:[
    {src:"assets/videoaula-reta-1.mp4",title:"Ordenar números na reta numérica",minimumMs:176500,kinds:["ordem"]},
    {src:"assets/videoaula-reta-2.mp4",title:"Adição e subtração na reta numérica",minimumMs:145500,kinds:["saltos"],moon:"e2-saltos"},
    {src:"assets/videoaula-reta-3.mp4",title:"Regra das sequências numéricas",minimumMs:141000,kinds:["sequencia"],moon:"e2-sequencia"}
  ]},
  "e2-formas":{title:"Meu projeto de papel",parts:[
    {src:"assets/videoaula-formas-1.mp4",title:"Sólidos geométricos",minimumMs:161500,kinds:["solido","molde"],moon:"e2-solidos"},
    {src:"assets/videoaula-formas-2.mp4",title:"Figuras planas e quadriláteros",minimumMs:147500,kinds:["plana"],moon:"e2-planas"}
  ]},
  "e2-medidas":{title:"Ao redor e dentro das figuras",parts:[
    {src:"assets/videoaula-medidas-1.mp4",title:"Medidas de comprimento",minimumMs:199500,kinds:["comprimento"],moon:"e2-comprimento"},
    {src:"assets/videoaula-medidas-2.mp4",title:"Área e perímetro na malha quadriculada",minimumMs:139000,kinds:["area","perimetro"],moon:"e2-malha"}
  ]}
};
const secondParts=Object.values(secondChapters).flatMap(chapter=>chapter.parts);
const secondLessons={...secondChapters,"e2-final":{title:"Desafio final",parts:secondParts}};
for(const part of secondParts){
  if(part.moon)secondLessons[part.moon]={title:part.title,parts:[part]};
}
Object.assign(planetLessons,secondLessons);
if(typeof module!=="undefined")module.exports={secondLessons};

class PlanetVideo {
  constructor(){
    this.dialog=document.getElementById("planet-video");
    const find=s=>this.dialog.querySelector(s);
    this.players=[find("video"),find(".video-second")];
    this.group=find(".video-parts");
    this.action=find(".video-action");
    this.status=find("[role=status]");
    this.reload=find(".video-reload");
    this.dialog.addEventListener("cancel",event=>{
      event.preventDefault();
      if(!this.locked||this.failedSave)this.action.click();
    });
    this.reload.onclick=()=>{this.player.load();this.reload.hidden=true;this.status.textContent=this.message;};
    this.players.forEach((player,i)=>this.bindPlayer(player,i));
  }
  bindPlayer(player,i){
      player.addEventListener("ratechange",()=>{
        if((this.locked||this.bySubject)&&player.playbackRate!==1)player.playbackRate=1;
      });
      player.addEventListener("seeking",()=>{
        if(!this.locked)return;
        const ranges=player.played;
        const until=ranges.length&&ranges.start(0)<0.5?ranges.end(0):0;
        if(player.currentTime>until+0.6)player.currentTime=until;
      });
      player.addEventListener("ended",()=>{
        if(!this.dialog.open||player!==this.player||this.busy)return;
        if(this.locked||this.bySubject){
          const ranges=player.played;
          if(!Number.isFinite(player.duration)||!ranges.length||ranges.start(0)>0.5||ranges.end(0)<player.duration-0.7)return;
        }
        if(this.bySubject){
          this.saveLesson(i);
          return;
        }
        this.completed.add(i+1);
        if(this.buttons[i]){
          this.buttons[i].firstElementChild.textContent=`✓ ${this.parts[i].title}`;
          this.message=this.completed.size===2?"Você concluiu as duas aulas.":"Aula concluída. Você pode seguir para o desafio ou assistir à outra aula.";
          this.status.textContent=this.message;
        }
        this.action.disabled=false;
        this.action.textContent="Continuar desafio";
      });
      player.addEventListener("error",()=>{if(player===this.player)this.showError();});
  }
  async saveLesson(i){
    if(this.completed.has(i+1))return;
    this.busy=true;this.action.disabled=true;
    try{
      await this.onWatched(i+1);
      this.completed.add(i+1);
      if(this.buttons[i])this.buttons[i].firstElementChild.textContent="✓ "+this.parts[i].title;
      this.message="Aula concluída. Você já pode continuar.";
      this.action.textContent="Continuar desafio";
      this.failedSave=false;
    }catch(error){
      this.message=error.message;
      this.action.textContent="Tentar salvar novamente";
      this.failedSave=true;
    }finally{
      this.status.textContent=this.message;this.busy=false;this.action.disabled=false;
    }
  }
  get locked(){return this.required&&(this.bySubject?!this.completed.has(this.due):!this.completed.size);}
  showError(){
    this.status.textContent="O vídeo não carregou. Verifique a conexão e tente novamente.";
    this.reload.hidden=false;
  }
  select(i){
    if(this.busy||this.failedSave||(this.bySubject&&this.required&&i+1!==this.due))return;
    const player=this.players[i],part=this.parts[i];
    this.player=player;
    this.players.forEach((p,j)=>{p.hidden=i!==j;if(p.hidden)p.pause();});
    this.buttons.forEach((b,j)=>b.setAttribute("aria-pressed",String(i===j)));
    this.status.textContent=this.message;
    this.reload.hidden=true;
    if(!this.loaded.has(i)){
      this.loaded.add(i);
      player.setAttribute("aria-label",part.label||part.title);
      player.playbackRate=1;
      player.src=part.src;
    }else if(player.error)this.showError();
  }
  show(planetId,required,continueLesson,options={}){
    if(this.dialog.open)return;
    const lesson=planetLessons[planetId];
    this.required=required;this.busy=false;
    this.canSkip=required&&options.canSkip===true;
    this.bySubject=planetId==="final"||Boolean(options.onWatched);this.due=options.due||0;
    this.onWatched=options.onWatched;this.failedSave=false;
    this.completed=new Set(options.watched||[]);this.loaded=new Set();
    this.parts=lesson.parts||[lesson];
    while(this.players.length<this.parts.length){
      const video=document.createElement("video");
      video.controls=true;video.setAttribute("playsinline","");video.preload="metadata";video.hidden=true;
      this.players.at(-1).after(video);this.bindPlayer(video,this.players.length);this.players.push(video);
    }
    this.dialog.querySelector("#planet-video-title").textContent="Videoaula · "+lesson.title;
    this.group.hidden=!lesson.parts;
    this.group.setAttribute("aria-label","Escolha uma aula");
    this.buttons=(lesson.parts||[]).map((part,i)=>{
      const button=document.createElement("button"),name=document.createElement("strong");
      button.type="button";
      name.textContent=(this.completed.has(i+1)?"✓ ":"")+part.title;
      button.hidden=this.bySubject&&required&&i+1!==this.due;
      button.append(name);
      button.onclick=()=>this.select(i);
      return button;
    });
    this.group.replaceChildren(...this.buttons);
    this.message=required
      ?(lesson.parts?"Você acumulou dois erros. Escolha uma das aulas e assista até o fim para continuar.":"Você acumulou dois erros. Assista à aula até o fim para continuar.")
      :(lesson.parts?"Você pode assistir a uma ou às duas aulas ou começar o desafio agora.":"Você pode assistir agora ou começar o desafio.");
    this.action.textContent=required?"Assista para continuar":(lesson.parts?"Começar desafio":"Pular vídeo e começar");
    this.action.disabled=required;
    if(this.bySubject&&lesson.parts){
      this.message=required?"Você errou duas questões desta matéria. Assista à aula para continuar.":"Escolha as aulas que quiser rever ou siga para as questões.";
      if(lesson.parts.length===1){
        this.group.hidden=true;
        if(!required)this.message="Você pode assistir à aula ou seguir para as questões.";
      }
      this.group.classList.add("final-list");
      if(!required)this.action.textContent="Continuar desafio";
    }else this.group.classList?.remove("final-list");
    if(this.canSkip&&this.locked){
      this.message="Você pode assistir à aula ou pular o vídeo e continuar o desafio.";
      this.action.textContent="Pular vídeo";
      this.action.disabled=false;
    }
    const unseen=this.parts.findIndex((_,i)=>!this.completed.has(i+1));
    this.select(this.due?this.due-1:Math.max(0,unseen));
    this.dialog.showModal();
    this.action.onclick=async()=>{
      if(this.failedSave&&!this.busy){await this.saveLesson(this.players.indexOf(this.player));return;}
      const skip=this.locked&&this.canSkip;
      if((this.locked&&!skip)||this.busy)return;
      this.busy=true;this.action.disabled=true;
      this.player.pause();
      try{
        const part=skip?this.players.indexOf(this.player)+1:lesson.parts?this.completed.values().next().value:undefined;
        await continueLesson(part,skip);
        this.dialog.close();
        document.getElementById("question")?.focus({preventScroll:true});
        if(nexus)updateNexusClock();
      }catch(error){this.status.textContent=error.message;this.action.disabled=false;this.busy=false;}
    };
  }
}
