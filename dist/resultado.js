"use strict";

// Decorative feedback belongs to the activity, with no dialog or focus trap.
// The persistent correction below the question announces the outcome.
class AnswerResult {
  constructor(root,audio){
    this.root=root;this.audio=audio;
    this.reduced=matchMedia("(prefers-reduced-motion: reduce)");
    document.addEventListener("visibilitychange",()=>{
      if(document.hidden)this.reset();
    });
  }
  get open(){return !this.root.hidden;}
  show(kind){
    this.reset();
    this.root.dataset.kind=kind;
    // Restart the drawing when moving quickly between results.
    void this.root.offsetWidth;
    this.root.hidden=false;
    this.audio.answer(kind);
    this.timer=setTimeout(()=>this.dismiss(),2850);
  }
  dismiss(){
    if(!this.open||this.root.classList.contains("is-leaving"))return;
    clearTimeout(this.timer);this.audio.stopAnswer();
    if(this.reduced.matches){this.reset();return;}
    this.root.classList.add("is-leaving");
    this.timer=setTimeout(()=>this.reset(),160);
  }
  reset(){
    clearTimeout(this.timer);this.timer=null;
    this.audio.stopAnswer();
    this.root.hidden=true;
    this.root.classList.remove("is-leaving");
  }
}
