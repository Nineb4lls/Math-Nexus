'use strict';
(()=>{
  const quiz=document.getElementById('quiz');
  const smaller=document.getElementById('text-smaller');
  const larger=document.getElementById('text-larger');
  const status=document.getElementById('text-size-status');
  const minimum=90,maximum=150,step=10;
  let percent=100;

  // Keep the setting between questions without storing it on a shared device.
  function resize(next){
    percent=Math.max(minimum,Math.min(maximum,next));
    quiz.style.setProperty('--reading-scale',String(percent/100));
    quiz.classList.toggle('large-text',percent>=130);
    smaller.disabled=percent===minimum;
    larger.disabled=percent===maximum;
    status.textContent='Tamanho da letra em '+percent+'%.';
  }
  smaller.addEventListener('click',()=>resize(percent-step));
  larger.addEventListener('click',()=>resize(percent+step));
  resize(percent);
})();
