'use strict';
(()=>{
  const byId=id=>document.getElementById(id);
  const button=byId('read-question'),status=byId('voice-status'),quiz=byId('quiz');
  const synth=window.speechSynthesis;
  let active=null,timer;
  function priority(v){
    const natural=/natural|neural|premium|enhanced|aprimorada/i.test(v.name);
    return (/^pt[-_]BR/i.test(v.lang)?100:0)+(natural?40:/google/i.test(v.name)?30:!v.localService?20:0);
  }
  synth?.getVoices();
  function toggle(reading){
    button.classList.toggle('reading',reading);
    button.title=reading?'Parar leitura':'Ouvir questão e alternativas';
    button.setAttribute('aria-label',button.title);
  }
  function stop(){
    status.textContent='';
    if(!active)return;
    active=null;
    clearTimeout(timer);
    toggle(false);
    synth.cancel();
  }
  function spoken(text){
    return text.replace(/\u00a0/g,' ')
      .replace(/R\$\s*([\d.]+)(?:,(\d\d))?/g,(_,r,c)=>r+(r==='1'?' real':' reais')+(Number(c)?' e '+Number(c)+(Number(c)===1?' centavo':' centavos'):''))
      .replace(/(\d)[. ](?=\d{3}\b)/g,'$1')
      .replace(/\b(\d{1,2}):(\d\d)\b/g,(_,h,m)=>Number(h)+(Number(h)===1?' hora':' horas')+(Number(m)?' e '+Number(m)+(Number(m)===1?' minuto':' minutos'):''))
      .replace(/\+/g,' mais ').replace(/(\d)\s*[-−](?=\s*\d)/g,'$1 menos ')
      .replace(/×/g,' vezes ').replace(/÷/g,' dividido por ').replace(/=/g,' igual a ').trim();
  }
  function unavailable(){
    stop();
    status.textContent='Leitura indisponível. Verifique se há uma voz em português no dispositivo.';
  }
  button.addEventListener('click',()=>{
    if(active){stop();return;}
    if(!synth||!window.SpeechSynthesisUtterance){unavailable();return;}
    status.textContent='';
    const story=byId('activity-story').textContent.trim();
    const prompt=byId('question').textContent.trim();
    const lines=[story+(story&&!/[.!?]$/.test(story)?'. ':' ')+prompt];
    for(const option of byId('answers').querySelectorAll('.answer')){
      const letter=option.querySelector('.answer-letter').textContent;
      const value=option.querySelector('.answer-value').textContent;
      lines.push('Letra '+letter+'. '+value+(/[.!?]$/.test(value)?'':'.'));
    }
    // Keep each sentence together for prosody, with a short pause between choices.
    const chunks=lines.map(spoken).filter(Boolean).flatMap(t=>t.length<=200?[t]:t.split(/(?<=[.!?;])\s+/));
    const voices=synth.getVoices().filter(v=>/^pt(?:[-_]|$)/i.test(v.lang)).sort((a,b)=>priority(b)-priority(a));
    let voice=voices[0];
    function next(){
      if(!chunks.length){active=null;toggle(false);return;}
      try{
        const utterance=new SpeechSynthesisUtterance(chunks[0]);
        active=utterance;
        utterance.lang=voice?.lang||'pt-BR';
        if(voice)utterance.voice=voice;
        utterance.rate=voice&&priority(voice)>=120?0.98:0.94;
        utterance.onend=()=>{
          if(active!==utterance)return;
          clearTimeout(timer);
          chunks.shift();
          if(chunks.length)timer=setTimeout(next,270);
          else next();
        };
        function retry(){
          if(active!==utterance)return;
          clearTimeout(timer);
          const local=voices.find(v=>v.localService&&v!==voice&&/^pt[-_]BR/i.test(v.lang));
          if(!voice||voice.localService||!local){unavailable();return;}
          active=null;
          synth.cancel();
          voice=local;
          next();
        }
        utterance.onerror=retry;
        utterance.onstart=()=>{if(active===utterance)clearTimeout(timer);};
        timer=setTimeout(retry,5500);
        synth.speak(utterance);
      }catch{unavailable();}
    }
    toggle(true);
    next();
  });
  new MutationObserver(stop).observe(byId('question'),{childList:true,characterData:true,subtree:true});
  new MutationObserver(stop).observe(byId('activity-content'),{attributes:true,attributeFilter:['hidden']});
  for(const id of ['confirm-answer','close-quiz','final-videos','next'])byId(id).addEventListener('click',stop);
  quiz.addEventListener('close',stop);
  window.addEventListener('pagehide',stop);
  document.addEventListener('visibilitychange',()=>{if(document.hidden)stop();});
})();
