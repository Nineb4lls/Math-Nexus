// Portal-side reference. Call from the Zenith card and call close on logout/unmount.
export function openMath(currentFirebaseUser, card=document.activeElement){
  if(!currentFirebaseUser)throw new Error('Entre na sua conta primeiro.');
  const origin='https://math-nexus-ten.vercel.app';
  const panel=document.createElement('dialog');
  panel.setAttribute('aria-label','Zenith');
  panel.style.cssText='position:fixed;inset:0;margin:0;padding:0;border:0;width:100%;max-width:none;height:100dvh;max-height:none;background:#091422;color:white;';
  const frame=document.createElement('iframe');
  frame.title='Zenith';
  frame.style.cssText='width:100%;height:100%;min-height:0;border:0;';
  const back=document.createElement('button');
  back.type='button';back.textContent='← Voltar ao Nexus';
  back.style.cssText='justify-self:start;margin:6px 12px max(6px,env(safe-area-inset-bottom)) max(12px,env(safe-area-inset-left));padding:10px 16px;border-radius:24px;color:white;background:#17253b;border:1px solid #678;';
  panel.append(frame,back);
  const controller=new AbortController(),requests=new Set();
  function close(){
    if(!panel.isConnected)return;
    controller.abort();
    window.removeEventListener('message',receive);
    panel.close();panel.remove();card?.focus();
  }
  async function receive(event){
    if(event.origin!==origin||event.source!==frame.contentWindow)return;
    if(event.data?.type==='math-nexus:close'){close();return;}
    if(event.data?.type!=='math-nexus:ready')return;
    const {requestId,challenge}=event.data;
    if(typeof requestId!=='string'||typeof challenge!=='string'||!/^[A-Za-z0-9_-]{43}$/.test(challenge)||requests.has(requestId))return;
    requests.add(requestId);
    try{
      const idToken=await currentFirebaseUser.getIdToken();
      const response=await fetch(origin+'/api/math/launch',{method:'POST',signal:controller.signal,
        headers:{'Content-Type':'application/json',Authorization:'Bearer '+idToken},body:JSON.stringify({challenge})});
      const result=await response.json();
      if(!response.ok)throw new Error(result.error||'Não foi possível conectar ao Zenith.');
      frame.contentWindow?.postMessage({type:'math-nexus:authorization',requestId,code:result.code},origin);
    }catch(error){
      if(!controller.signal.aborted)frame.contentWindow?.postMessage({type:'math-nexus:error',requestId,message:error.message},origin);
    }
  }
  back.onclick=close;
  panel.addEventListener('cancel',event=>{event.preventDefault();close();});
  window.addEventListener('message',receive);
  frame.src=origin+'/#nexus=1&connect=1';
  document.body.append(panel);panel.showModal();
  panel.style.display='grid';panel.style.gridTemplateRows='minmax(0,1fr) auto';
  return close;
}