"use strict";
class PlanetVideo {
  constructor() {
    this.dialog=document.getElementById("planet-video");
    this.player=this.dialog.querySelector("video");
    this.action=this.dialog.querySelector(".video-action");
    this.status=this.dialog.querySelector("[role=status]");
    this.dialog.addEventListener("cancel",event=>{
      event.preventDefault();
      if(!this.required)this.action.click();
    });
    this.player.addEventListener("seeking",()=>{
      if(!this.required)return;
      const ranges=this.player.played;
      const until=ranges.length&&ranges.start(0)<0.5?ranges.end(0):0;
      if(this.player.currentTime>until+0.6)this.player.currentTime=until;
    });
    this.player.addEventListener("ended",()=>{
      if(this.required){
        const ranges=this.player.played;
        if(!ranges.length||ranges.start(0)>0.5||ranges.end(0)<this.player.duration-0.7)return;
      }
      this.watched=true;this.action.disabled=false;
      this.action.textContent="Continuar desafio";
    });
    this.player.addEventListener("error",()=>{
      this.status.textContent="O vídeo não carregou. Verifique a conexão e tente novamente.";
      this.dialog.querySelector(".video-reload").hidden=false;
    });
    this.dialog.querySelector(".video-reload").onclick=()=>{this.player.load();this.status.textContent="";};
  }
  show(required,continueLesson) {
    if(this.dialog.open)return;
    this.required=required;this.watched=false;
    this.status.textContent=required?"Você errou três questões seguidas. Assista à aula até o fim para continuar.":"Você pode assistir agora ou começar o desafio.";
    this.action.textContent=required?"Assista para continuar":"Pular vídeo e começar";
    this.action.disabled=required;this.dialog.querySelector(".video-reload").hidden=true;
    this.player.src="assets/videoaula-numeros.mp4";this.dialog.showModal();
    this.action.onclick=async()=>{
      if(this.required&&!this.watched)return;
      this.action.disabled=true;
      try{await continueLesson();this.player.pause();this.dialog.close();document.getElementById("question")?.focus({preventScroll:true});if(nexus)updateNexusClock();}
      catch(error){this.status.textContent=error.message;this.action.disabled=false;}
    };
  }
}