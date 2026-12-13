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
  ]}
};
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
      if(!this.locked)this.action.click();
    });
    this.reload.onclick=()=>{this.player.load();this.reload.hidden=true;this.status.textContent=this.message;};
    this.players.forEach((player,i)=>{
      player.addEventListener("ratechange",()=>{
        if(this.locked&&player.playbackRate!==1)player.playbackRate=1;
      });
      player.addEventListener("seeking",()=>{
        if(!this.locked)return;
        const ranges=player.played;
        const until=ranges.length&&ranges.start(0)<0.5?ranges.end(0):0;
        if(player.currentTime>until+0.6)player.currentTime=until;
      });
      player.addEventListener("ended",()=>{
        if(!this.dialog.open||player!==this.player||this.busy)return;
        if(this.locked){
          const ranges=player.played;
          if(!Number.isFinite(player.duration)||!ranges.length||ranges.start(0)>0.5||ranges.end(0)<player.duration-0.7)return;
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
    });
  }
  get locked(){return this.required&&!this.completed.size;}
  showError(){
    this.status.textContent="O vídeo não carregou. Verifique a conexão e tente novamente.";
    this.reload.hidden=false;
  }
  select(i){
    if(this.busy)return;
    const player=this.players[i],part=this.parts[i];
    this.player=player;
    this.players.forEach((p,j)=>{p.hidden=i!==j;if(p.hidden)p.pause();});
    this.buttons.forEach((b,j)=>b.setAttribute("aria-pressed",String(i===j)));
    this.status.textContent=this.message;
    this.reload.hidden=true;
    if(!this.loaded.has(i)){
      this.loaded.add(i);
      player.setAttribute("aria-label",part.label);
      player.playbackRate=1;
      player.src=part.src;
    }else if(player.error)this.showError();
  }
  show(planetId,required,continueLesson){
    if(this.dialog.open)return;
    const lesson=planetLessons[planetId];
    this.required=required;this.busy=false;
    this.completed=new Set();this.loaded=new Set();
    this.parts=lesson.parts||[lesson];
    this.dialog.querySelector("#planet-video-title").textContent="Videoaula · "+lesson.title;
    this.group.hidden=!lesson.parts;
    this.group.setAttribute("aria-label","Escolha uma aula");
    this.buttons=(lesson.parts||[]).map((part,i)=>{
      const button=document.createElement("button"),name=document.createElement("strong");
      button.type="button";
      name.textContent=part.title;
      button.append(name);
      button.onclick=()=>this.select(i);
      return button;
    });
    this.group.replaceChildren(...this.buttons);
    this.message=required
      ?(lesson.parts?"Você acumulou três erros. Escolha uma das aulas e assista até o fim para continuar.":"Você acumulou três erros. Assista à aula até o fim para continuar.")
      :(lesson.parts?"Você pode assistir a uma ou às duas aulas ou começar o desafio agora.":"Você pode assistir agora ou começar o desafio.");
    this.action.textContent=required?"Assista para continuar":(lesson.parts?"Começar desafio":"Pular vídeo e começar");
    this.action.disabled=required;
    this.select(0);
    this.dialog.showModal();
    this.action.onclick=async()=>{
      if(this.locked||this.busy)return;
      this.busy=true;this.action.disabled=true;
      this.player.pause();
      try{
        await continueLesson(lesson.parts?this.completed.values().next().value:undefined);
        this.dialog.close();
        document.getElementById("question")?.focus({preventScroll:true});
        if(nexus)updateNexusClock();
      }catch(error){this.status.textContent=error.message;this.action.disabled=false;this.busy=false;}
    };
  }
}
