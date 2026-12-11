// Integration example for the Nexus maintainer. This file is NOT loaded by
// Math and does not modify the Nexus repository. Call from the Math card click.
export function openMath(currentFirebaseUser){
  if(!currentFirebaseUser)throw new Error('Entre na sua conta primeiro.');
  const origin='https://math-nexus-ten.vercel.app';
  let popup,used=false;
  const receive=async event=>{
    if(used||event.origin!==origin||event.source!==popup||event.data?.type!=='math-nexus:ready')return;
    const {challenge,requestId}=event.data;
    if(typeof challenge!=='string'||!/^[A-Za-z0-9_-]{43}$/.test(challenge)||typeof requestId!=='string')return;
    used=true;cleanup();
    try{
      const idToken=await currentFirebaseUser.getIdToken();
      const response=await fetch(origin+'/api/math/launch',{method:'POST',headers:{'Content-Type':'application/json',Authorization:'Bearer '+idToken},body:JSON.stringify({challenge})});
      if(!response.ok)throw new Error('Login failed');
      const {code}=await response.json();popup.postMessage({type:'math-nexus:authorization',requestId,code},origin);
    }catch{popup.postMessage({type:'math-nexus:error',requestId},origin);}
  };
  const cleanup=()=>{clearTimeout(timer);window.removeEventListener('message',receive);};
  const timer=setTimeout(cleanup,35000);
  window.addEventListener('message',receive);
  // Keep the opener for the strictly origin-checked launch handshake.
  popup=window.open(origin+'/#nexus=1&connect=1','_blank');
  if(!popup){cleanup();throw new Error('Permita abrir uma nova aba para o Math.');}
}
