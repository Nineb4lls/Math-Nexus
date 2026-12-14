'use strict';
(()=>{
  const byId=id=>document.getElementById(id);
  const button=byId('read-question'),status=byId('voice-status'),quiz=byId('quiz');
  const synth=window.speechSynthesis;
  let active=null;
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
    const lines=[byId('activity-story').textContent,byId('question').textContent];
    for(const option of byId('answers').querySelectorAll('.answer')){
      lines.push('Alternativa '+option.querySelector('.answer-letter').textContent+', '+option.querySelector('.answer-value').textContent);
    }
    const chunks=lines.map(spoken).filter(Boolean).flatMap(t=>t.split(/(?<=[.!?;])\s+(?!\d{3}\b)/));
    const voices=synth.getVoices();
    const voice=voices.find(v=>v.localService&&/^pt[-_]BR$/i.test(v.lang))||voices.find(v=>/^pt[-_]BR$/i.test(v.lang))||voices.find(v=>/^pt\b/i.test(v.lang));
    function next(){
      if(!chunks.length){active=null;toggle(false);return;}
      try{
        const utterance=new SpeechSynthesisUtterance(chunks.shift());
        active=utterance;
        utterance.lang='pt-BR';
        if(voice)utterance.voice=voice;
        utterance.rate=0.92;
        utterance.onend=()=>{if(active===utterance)next();};
        utterance.onerror=()=>{if(active===utterance)unavailable();};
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
