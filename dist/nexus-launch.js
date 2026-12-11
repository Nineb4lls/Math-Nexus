"use strict";
// Bind this specific new tab to the portal's launch authorization (PKCE).
async function receiveNexusLaunch(){
  const portal=window.parent && window.parent!==window ? window.parent : window.opener;
  if(!portal)throw new Error('Abra o Zenith pelo módulo do Nexus.');
  const encode=bytes=>btoa(String.fromCharCode(...bytes)).replaceAll('+','-').replaceAll('/','_').replace(/=+$/,'');
  const verifier=encode(crypto.getRandomValues(new Uint8Array(32)));
  const challenge=encode(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(verifier))));
  const requestId=crypto.randomUUID();
  return new Promise((resolve,reject)=>{
    const cleanup=()=>{clearTimeout(timer);clearTimeout(reminder);window.removeEventListener('message',receive);};
    const receive=event=>{
      if(event.origin!=='https://www.nexuscnd.com.br'||event.source!==portal||event.data?.requestId!==requestId)return;
      if(event.data.type==='math-nexus:error'){
        cleanup();
        const detail=event.data.message;
        reject(new Error(typeof detail==='string' && detail.trim()?detail.slice(0,350):'Entre novamente pelo Nexus.'));
        return;
      }
      if(event.data.type!=='math-nexus:authorization'||typeof event.data.code!=='string')return;
      cleanup();resolve({code:event.data.code,verifier});
    };
    const timer=setTimeout(()=>{cleanup();reject(new Error('A conexão com o Nexus demorou. Abra o Zenith novamente.'));},30000);
    const notify=()=>portal.postMessage({type:'math-nexus:ready',requestId,challenge},'https://www.nexuscnd.com.br');
    const reminder=setTimeout(notify,750);
    window.addEventListener('message',receive);
    notify();
  });
}
