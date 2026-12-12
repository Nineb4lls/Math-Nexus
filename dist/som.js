"use strict";

// Six beats per phrase leave room between the notes of the flight theme.
const SPACE_SCORE = [
  {chord:[50,57,61,64], notes:[0,0,69,0,0,66]},
  {chord:[49,57,59,64], notes:[0,0,0,64,0,0]},
  {chord:[47,54,57,62], notes:[0,66,0,0,69,0]},
  {chord:[43,54,57,62], notes:[0,0,71,0,0,0]},
  {chord:[52,55,59,66], notes:[0,0,0,69,0,67]},
  {chord:[43,54,59,62], notes:[0,66,0,0,0,62]},
  {chord:[45,52,59,62], notes:[0,0,64,0,0,69]},
  {chord:[50,54,57,64], notes:[0,0,66,0,0,0]}
];
const SPACE_BEAT=60/72;
const spaceFrequency=note=>440*2**((note-69)/12);
const CLIP_RELEASE=Float32Array.from({length:33},(_,i)=>(1+Math.cos(Math.PI*i/32))/2);
// Attack and release are in seconds. Short maneuvers use a section of the
// original flyby at cruising pitch, including the quiet pass while parking.
const FLIGHT_MIX={
  departure:{level:.30,attack:.42,release:.48,region:0,rate:1.26},
  flight: {level:.17, attack:.54,release:1.60,region:0},
  arrival:{level:.095,attack:.82,release:1.45,region:.36,rate:1},
  hangar: {level:.082,attack:.44,release:.85,region:.32,rate:.90},
  galaxy: {level:.073,attack:.57,release:1.15,region:.52,rate:.93}
};
const JUMP_MIX={level:.27,attack:.20,release:.40};
const GATE_MIX={level:.17,attack:.036,release:.16};
const ANSWER_MIX={level:.52,attack:.012,release:.16};

// Original, short cues: a bright ascending chime for success and two warm,
// descending notes for another try. The accent meets the first visual pulse.
function answerRecording(context,kind){
  const rate=24000,duration=1.85,buffer=context.createBuffer(1,Math.ceil(duration*rate),rate);
  const samples=buffer.getChannelData(0),right=kind==="right";
  const notes=right?[[.06,523.25,.15,.042],[.53,659.25,.2,.15],[.69,783.99,.22,.17],[.85,1046.5,.72,.19]]:
    [[.12,349.23,.19,.11],[.56,293.66,.42,.15],[.69,261.63,.62,.12]];
  for(const [start,hz,seconds,level] of notes){
    for(let i=Math.floor(start*rate);i<Math.min(samples.length,Math.ceil((start+seconds)*rate));i++){
      const t=i/rate-start,u=t/seconds;
      const envelope=Math.min(1,t/.018)*Math.pow(1-u,2);
      const angle=2*Math.PI*hz*t;
      const tone=Math.sin(angle)+(right?.22:.07)*Math.sin(2*angle)*Math.exp(-t*7);
      samples[i]+=level*envelope*tone;
    }
  }
  return buffer;
}

// The rollers follow the same ease-in/ease-out stroke as the shutter. Only a
// door that actually reaches the jamb produces the low locking sound.
function gateRecording(context,{from,to,seconds}){
  const opening=to>from,locked=to===0,rate=24000;
  const result=context.createBuffer(1,Math.ceil((seconds+(locked?.38:.24))*rate),rate);
  const samples=result.getChannelData(0),travel=Math.abs(to-from);
  let motor=0,roller=0;
  for(let i=0;i<samples.length;i++){
    const t=i/rate,u=Math.min(1,t/seconds),speed=4*u*(1-u);
    motor+=2*Math.PI*((opening?85+44*u:121-46*u)+speed*(29+33*travel))/rate;
    roller+=2*Math.PI*(11+speed*(19+18*travel))/rate;
    const gears=Math.sin(motor)+.29*Math.sin(2*motor+.21*Math.sin(roller))+.14*Math.sin(3*motor+.45);
    let value=(.21+.13*travel)*speed*gears*(.84+.16*Math.cos(roller));
    if(opening&&from===0)value+=.085*(1-Math.exp(-t/.012))*Math.exp(-t/.053)*Math.sin(2*Math.PI*276*t);
    const contact=t-seconds;
    if(contact>=0){
      const hz=locked?84:162,angle=2*Math.PI*hz*contact;
      const body=Math.sin(angle)*Math.exp(-contact/(locked?.091:.054));
      const metal=Math.sin(2.64*angle)*Math.exp(-contact/.049);
      value+=(locked?.37:.13)*(1-Math.exp(-contact/.009))*(body+.33*metal);
    }
    samples[i]=value;
  }
  return result;
}

// Lateral sweep and Doppler drop at the instant the hull crosses the lens.
// Keep the first orbit distant, with a brief lull behind the planet.
function flybyMix(time) {
  const pass = time - FLYBY_PASS;
  const boost = ease((pass+.94)/.85);
  const sweep = ease((pass+.16)/.34);
  return {
    gain:.30-.16*ease((pass+1.64)/.34)+.86*boost,
    pitch:1.26+.26*boost-.87*ease((pass+.045)/.18),
    pan:-.38*boost+1.04*sweep
  };
}

class CabinSound {
  constructor(context){
    this.ctx=context;
    this.master=this.gain(0,context.destination);
    this.flybyBuffer=null;
    this.jumpBuffer=null;
    this.pass=null;
    this.warp=null;
    this.shutter=null;
    this.played=new Set();
    this.gateBuffers=new Map();
    this.answerBuffers=new Map();
    this.music=this.gain(0,this.master);

    const harmonics=[0,1,.24,.10,.035];
    this.padWave=context.createPeriodicWave(new Float32Array(harmonics.length),Float32Array.from(harmonics));
    this.left=this.pan(-.32,this.music);this.right=this.pan(.32,this.music);
    this.keys=this.pan(.12,this.music);
    const echo=context.createDelay(1);
    echo.delayTime.value=.39;
    const reflection=this.filter("lowpass",1450,.7,this.gain(.19,this.left));
    this.keys.connect(echo);echo.connect(reflection);
    this.beatIndex=0;this.nextBeat=context.currentTime+.08;
  }
  gain(level,to){
    const node=this.ctx.createGain();node.gain.value=level;node.connect(to);return node;
  }
  filter(kind,hz,q,to){
    const node=this.ctx.createBiquadFilter();
    node.type=kind;node.frequency.value=hz;node.Q.value=q;node.connect(to);return node;
  }
  pan(amount,to){
    if(!this.ctx.createStereoPanner)return this.gain(1,to);
    const node=this.ctx.createStereoPanner();node.pan.value=amount;node.connect(to);return node;
  }
  smooth(param,target,tau,when=this.ctx.currentTime){
    param.setTargetAtTime(target,when,tau);
  }
  volume(on){
    this.smooth(this.master.gain,on ? .69 : 0,on ? .085 : .018);
  }
  mix(view,when=this.ctx.currentTime){
    const exploring=view==="home"||view==="map"||view==="galaxy",flying=view==="flight"||view==="arrival"||view==="hangar";
    this.smooth(this.music.gain,view==="jump" ? .38 : flying ? .58 : exploring ? .78 : .37,.48,when);
  }
  engine(view,progress,flightSeconds,when=this.ctx.currentTime){
    const buffer=this.flybyBuffer;
    const mix=FLIGHT_MIX[view];
    if(!mix||flightSeconds<1)return;
    if(progress>=1){
      if(this.pass)this.stopClip("pass",.38,when);
      return;
    }
    if(!buffer||this.played.has("pass"))return;
    const rate=view==="flight"?buffer.duration/flightSeconds:Math.min(mix.rate,buffer.duration/flightSeconds);
    const start=Math.max(0,buffer.duration-flightSeconds*rate)*mix.region;
    const elapsed=progress*flightSeconds;
    this.playClip("pass",buffer,start+elapsed*rate,rate,elapsed,flightSeconds,mix,when);
  }
  jump(time,when=this.ctx.currentTime){
    const buffer=this.jumpBuffer;
    if(buffer)this.playClip("warp",buffer,time,1,time,buffer.duration,JUMP_MIX,when);
  }
  gate(move,elapsed,when=this.ctx.currentTime){
    if(elapsed<0||elapsed>=move.seconds+.38||this.played.has("shutter"))return;
    const key=[move.from,move.to,move.seconds].join("/");
    if(!this.gateBuffers.has(key))this.gateBuffers.set(key,gateRecording(this.ctx,move));
    const buffer=this.gateBuffers.get(key);
    this.playClip("shutter",buffer,elapsed,1,elapsed,buffer.duration,GATE_MIX,when);
  }
  playClip(slot,buffer,offset,rate,elapsed,duration,mix,when){
    if(this.played.has(slot))return;
    const remaining=Math.min(duration-elapsed,(buffer.duration-offset)/rate);
    if(remaining<=.035)return;
    const source=this.ctx.createBufferSource(),fade=this.gain(1,this.master),envelope=this.gain(0,fade);
    source.buffer=buffer;source.playbackRate.value=rate;
    const levels=new Float32Array(Math.max(3,Math.ceil(remaining*64)+1));
    const flyby=mix===FLIGHT_MIX.departure;
    const pitch=flyby?new Float32Array(levels.length):null;
    const pan=flyby?new Float32Array(levels.length):null;
    for(let i=0;i<levels.length;i++){
      const t=remaining*i/(levels.length-1);
      // Joining a cue late (after decode or unmuting) also starts at silence.
      const attack=Math.min(ease((elapsed+t)/mix.attack),ease(t/Math.min(mix.attack,.24)));
      levels[i]=mix.level*attack*ease((remaining-t)/mix.release);
      if(flyby){
        const cue=flybyMix(elapsed+t);
        levels[i]*=cue.gain;pitch[i]=cue.pitch;pan[i]=cue.pan;
      }
    }
    envelope.gain.setValueCurveAtTime(levels,when,remaining);
    const clip={source,fade,end:when+remaining};
    const output=flyby?this.pan(0,envelope):envelope;
    if(flyby){
      source.playbackRate.setValueCurveAtTime(pitch,when,remaining);
      output.pan?.setValueCurveAtTime(pan,when,remaining);
    }
    this.played.add(slot);this[slot]=clip;source.connect(output);
    source.onended=()=>{
      source.disconnect();output.disconnect();fade.disconnect();
      if(output!==envelope)envelope.disconnect();
      if(this[slot]===clip)this[slot]=null;
    };
    source.start(when,offset);source.stop(clip.end);
  }
  answer(kind){
    this.stopClip("feedback",.025);
    if(!this.answerBuffers.has(kind))this.answerBuffers.set(kind,answerRecording(this.ctx,kind));
    const buffer=this.answerBuffers.get(kind);
    this.playClip("feedback",buffer,0,1,0,buffer.duration,kind==="right"?ANSWER_MIX:{...ANSWER_MIX,level:.88},this.ctx.currentTime);
  }
  stopClip(slot,release=.38,when=this.ctx.currentTime){
    this.played.delete(slot);
    const clip=this[slot];
    if(!clip)return;
    this[slot]=null;
    const tail=Math.min(release,clip.end-when);
    if(tail<=0)return;
    // A separate gain lets a skip fade from the actual audible level, even in
    // the middle of the attack or natural release already on the audio clock.
    clip.fade.gain.setValueCurveAtTime(CLIP_RELEASE,when,tail);
    clip.source.stop(when+tail);
  }
  voice(hz,shape,to,start,attack,hold,release,level){
    const ctx=this.ctx,osc=ctx.createOscillator(),env=this.gain(.0001,to);
    if(typeof shape==="string")osc.type=shape;else osc.setPeriodicWave(shape);
    osc.frequency.setValueAtTime(hz,start);
    const peak=start+attack,end=peak+hold+release;
    env.gain.setValueAtTime(.0001,start);
    env.gain.linearRampToValueAtTime(level,peak);
    env.gain.exponentialRampToValueAtTime(level*.76,peak+hold);
    env.gain.exponentialRampToValueAtTime(.0001,end);
    osc.connect(env);osc.start(start);osc.stop(end+.025);
    osc.onended=()=>{osc.disconnect();env.disconnect();};
  }
  scheduleBeat(index,when){
    const step=index%6,phrase=SPACE_SCORE[Math.floor(index/6)%SPACE_SCORE.length];
    if(step===0){
      phrase.chord.forEach((note,j)=>{
        const to=j%2===0?this.left:this.right;
        this.voice(spaceFrequency(note),this.padWave,to,when+j*.038,.88,2.8,2.3,j===0 ? .024 : .019);
      });
    }
    const note=phrase.notes[step];
    if(note){
      const hz=spaceFrequency(note);
      this.voice(hz,"sine",this.keys,when,.024,.11,1.82,.044);
      this.voice(hz*2.008,"sine",this.keys,when,.014,.025,.72,.010);
    }
  }
  schedule(){
    const now=this.ctx.currentTime;
    if(this.nextBeat<now-.25)this.nextBeat=now+.055;
    while(this.nextBeat<now+.36){
      this.scheduleBeat(this.beatIndex,this.nextBeat);
      this.beatIndex=(this.beatIndex+1)%(6*SPACE_SCORE.length);
      this.nextBeat+=SPACE_BEAT;
    }
  }
}

class JourneyAudio {
  constructor(button){
    this.button=button;this.view="home";this.progress=0;this.flightSeconds=0;
    this.doorMove=null;this.doorTime=0;this.jumpTail=false;
    this.enabled=true;this.pageAway=false;this.started=false;
    this.loading=new Set();
    this.Context=window.AudioContext||window.webkitAudioContext;
    const uid=globalThis.MathNexusConnection?.session?.student?.uid;
    this.preferenceKey=uid?"math-nexus-som."+uid:"math-nexus-som";
    try{this.enabled=localStorage.getItem(this.preferenceKey)!=="off";}catch{}
    if(!this.Context){button.hidden=true;return;}
    this.showState();
    const gesture=event=>{
      if(!event.isTrusted||event.target?.closest?.("#som")||event.ctrlKey||event.metaKey||event.altKey)return;
      if(this.enabled&&!document.hidden&&this.ctx?.state!=="running")this.play();
    };
    window.addEventListener("click",gesture,true);
    window.addEventListener("pointerup",gesture,true);
    window.addEventListener("keydown",event=>{
      if(!event.repeat&&["Enter"," ","ArrowLeft","ArrowRight","ArrowUp","ArrowDown"].includes(event.key))gesture(event);
    },true);
    button.addEventListener("click",()=>{
      this.enabled=!(this.enabled&&this.ctx?.state==="running");
    try{localStorage.setItem(this.preferenceKey,this.enabled?"on":"off");}catch{}
      if(this.enabled)this.play();else this.pause();
      this.showState();
    });
    document.addEventListener("visibilitychange",()=>this.visibility());
    window.addEventListener("pagehide",()=>{this.pageAway=true;this.pause();});
    window.addEventListener("pageshow",()=>{this.pageAway=false;this.visibility();});
  }
  showState(){
    const on=this.enabled&&this.ctx?.state==="running"&&!document.hidden&&!this.pageAway;
    this.button.setAttribute("aria-pressed",on?"true":"false");
    this.button.title=on?"Silenciar som":"Ativar som";
  }
  setView(view){
    this.stopAnswer();
    this.jumpTail=this.view==="jump"&&(view==="arrival"||view==="galaxy"&&this.progress===1);
    this.view=view;this.progress=0;this.flightSeconds=0;
    this.graph?.stopClip("pass");
    if(!this.jumpTail)this.graph?.stopClip("warp",.26);
    if(this.enabled&&this.graph&&this.ctx.state==="running"){
      this.graph.mix(view);
      if(view==="jump"||view==="arrival")this.prepareClip("jumpBuffer","super-salto.wav");
      if(FLIGHT_MIX[view])this.prepareClip("flybyBuffer","nave-voo.flac");
    }
  }
  answer(kind){
    this.stopAnswer();
    if(!this.Context||!this.enabled||document.hidden||this.pageAway||this.view!=="quiz")return;
    const request={},startedAt=performance.now();this.answerRequest=request;
    this.play();
    const play=()=>{
      if(this.answerRequest!==request)return;
      this.answerRequest=null;
      if(!this.enabled||document.hidden||this.pageAway||this.view!=="quiz"||this.ctx?.state!=="running"||performance.now()-startedAt>450)return;
      this.graph.answer(kind);
    };
    if(this.ctx?.state==="running")play();
    else if(this.resuming)this.resuming.then(play);
  }
  stopAnswer(){
    this.answerRequest=null;this.graph?.stopClip("feedback",.045);
  }
  setProgress(fraction,flightSeconds){
    this.progress=Math.min(1,Math.max(0,fraction));
    this.flightSeconds=flightSeconds;
    this.syncEffects();
  }
  setDoorMotion(move,elapsed){
    if(this.doorMove!==move)this.graph?.stopClip("shutter",.18);
    this.doorMove=move;this.doorTime=elapsed;
  }
  finishDoor(skipped){
    this.doorMove=null;
    if(skipped)this.graph?.stopClip("shutter",.18);
  }
  syncEffects(){
    if(!this.enabled||document.hidden||this.pageAway||this.ctx?.state!=="running")return;
    if(this.flightSeconds>=1&&(this.view==="jump"||this.jumpTail)){
      const lead=this.jumpTail?JUMP_SECONDS:0;
      this.graph.jump(lead+this.progress*this.flightSeconds);
    }
    this.graph.engine(this.view,this.progress,this.flightSeconds);
    if(this.view==="hangar"&&this.doorMove)this.graph.gate(this.doorMove,this.doorTime);
  }
  prepareClip(field,file){
    if(this.graph[field]||this.loading.has(field))return;
    this.loading.add(field);
    const url=(window.MN_FILES||{})[file]||"assets/"+file;
    fetch(url).then(response=>{
      if(!response.ok)throw new Error("Áudio de voo indisponível");
      return response.arrayBuffer();
    }).then(bytes=>this.ctx.decodeAudioData(bytes)).then(buffer=>{
      this.graph[field]=buffer;
      this.syncEffects();
    }).catch(()=>{}).finally(()=>{this.loading.delete(field);});
  }
  startMix(){
    if(!this.enabled||document.hidden||this.pageAway){this.pause();return;}
    this.started=true;
    this.prepareClip("jumpBuffer","super-salto.wav");
    this.prepareClip("flybyBuffer","nave-voo.flac");
    this.graph.mix(this.view);this.syncEffects();
    this.graph.volume(true);this.graph.schedule();
    if(!this.timer)this.timer=setInterval(()=>this.graph.schedule(),180);
    this.showState();
  }
  play(){
    if(!this.enabled||document.hidden||this.pageAway)return;
    clearTimeout(this.sleep);
    try{
      if(!this.ctx){
        const context=new this.Context();
        try{this.graph=new CabinSound(context);}
        catch{context.close().catch(()=>{});this.button.hidden=true;return;}
        this.ctx=context;
        this.ctx.onstatechange=()=>{
          if(this.ctx.state==="running")this.startMix();
          else{clearInterval(this.timer);this.timer=null;this.showState();}
        };
      }
      if(this.ctx.state==="running"){this.startMix();return;}
      if(!this.resuming){
        this.resuming=this.ctx.resume().then(()=>{
          if(this.ctx.state==="running")this.startMix();
        }).catch(()=>this.showState()).finally(()=>{this.resuming=null;});
      }
    }catch{this.showState();}
  }
  pause(){
    clearTimeout(this.sleep);clearInterval(this.timer);this.timer=null;
    this.answerRequest=null;
    if(!this.graph)return;
    const now=this.ctx.currentTime;
    for(const slot of ["pass","warp","shutter","feedback"])this.graph.stopClip(slot,.085,now);
    this.graph.volume(false);
    const suspend=()=>{
      if((this.enabled&&!document.hidden&&!this.pageAway)||this.ctx.state!=="running")return;
      this.ctx.suspend().then(()=>{
        if(this.enabled&&this.started&&!document.hidden&&!this.pageAway&&this.ctx.state==="suspended")this.play();
      }).catch(()=>{});
    };
    this.sleep=setTimeout(suspend,130);
    this.showState();
  }
  visibility(){
    if(document.hidden||this.pageAway)this.pause();
    else if(this.enabled&&this.started)this.play();
  }
}
