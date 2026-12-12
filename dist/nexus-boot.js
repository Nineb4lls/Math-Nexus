"use strict";
(async()=>{
  const params=new URLSearchParams(location.hash.slice(1));
  const launch=params.has('nexus_code'),code=params.get('nexus_code');
  const handshake=params.has('connect');
  if(handshake){params.delete('connect');params.set('nexus','1');history.replaceState(null,'',location.pathname+location.search+'#'+params);}
  if(launch){params.delete('nexus_code');params.set('nexus','1');history.replaceState(null,'',location.pathname+location.search+'#'+params);}
  const embedded=Boolean(globalThis.parent && globalThis.parent!==globalThis);
  const integrated=embedded||globalThis.MATH_NEXUS_CONFIG?.integrated===true||launch||handshake||params.has('nexus');
  if(integrated){
    const gate=document.createElement('section');gate.className='nexus-gate';gate.setAttribute('role','status');
    const title=document.createElement('h1'),message=document.createElement('p'),back=document.createElement('a');
    title.textContent='Zenith';message.textContent='Conectando sua conta…';back.textContent='Voltar ao Nexus';back.href='https://www.nexuscnd.com.br/';back.hidden=true;
    gate.append(title,message,back);document.body.append(gate);document.getElementById('universo').inert=true;
    try{
      if(launch&&(!code||code.length>2048))throw new Error('Link inválido. Abra o Zenith pelo Nexus.');
      if(launch)throw new Error('Este link não é mais válido. Abra o Zenith pelo módulo do Nexus.');
      // A newly opened module tab must bind to the portal's current account.
      // Reloading the same tab resumes its established session.
      const fromCard=params.has('nexus')&&globalThis.opener&&
        globalThis.performance?.getEntriesByType('navigation')[0]?.type==='navigate';
      const grant=embedded||handshake||fromCard?await receiveNexusLaunch():null;
      const client=new NexusClient({embedded});await client.connect(grant?.code,grant?.verifier);
      client.state=applyNexusJourney(client.journey,WORLDS,ACTIVITY_CONTENT);
      client.refresh=()=>client.state=applyNexusJourney(client.journey,WORLDS,ACTIVITY_CONTENT);
      globalThis.MathNexusConnection=client;
      mountRanking(client);
      gate.remove();document.getElementById('universo').inert=false;
    }catch(error){message.textContent=error.name==='AbortError'?'A conexão demorou. Abra o Zenith novamente pelo Nexus.':error.message;back.hidden=embedded;return;}
  }
  const script=document.createElement('script');script.src='jogo.js';document.head.append(script);
})();
