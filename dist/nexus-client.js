"use strict";

// The server owns identity, question selection, grading and progression.
// No Firebase admin credentials or answer keys belong in this client.
class NexusClient {
  constructor({fetcher=globalThis.fetch.bind(globalThis), now=()=>performance.now(),embedded=false}={}) {
    this.embedded=embedded;
    this.fetcher=fetcher;this.now=now;this.session=null;this.journey=null;
    this.started=null;this.elapsed=0;this.clockKey=null;this.pending=null;
  }
  async request(path,body) {
    const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),15000);
    try {
      const response=await this.fetcher('/api/math'+path,{
        method:body===undefined?'GET':'POST',credentials:this.embedded?'omit':'same-origin',cache:'no-store',
        headers:{...(body===undefined?{}:{'Content-Type':'application/json','X-Math-CSRF':this.session?.csrfToken||''}),
          ...(this.embedded && this.session?.frameToken?{Authorization:'Bearer '+this.session.frameToken}:{})},
        ...(body===undefined?{}:{body:JSON.stringify(body)}),signal:controller.signal
      });
      if(!response.ok){
        if(response.status!==401){
          const detail=await response.json().catch(()=>({}));
          throw new Error(detail.error||'Não foi possível conectar. Tente novamente.');
        }
        throw new Error(response.status===401?'Entre novamente pelo cartão Zenith no Nexus.':'Não foi possível conectar. Tente novamente.');
      }
      return await response.json();
    } finally {clearTimeout(timer);}
  }
  async connect(code,verifier) {
    const session=await this.request(code?'/session/exchange':'/session',code?{code,verifier,...(this.embedded?{embedded:true}:{})}:undefined);
    if(!session?.student?.uid||typeof session.csrfToken!=='string'||!session.csrfToken)throw new Error('Não foi possível identificar sua conta. Abra o Zenith pelo Nexus.');
    this.session=session;
    this.journey=await this.request('/journey');
    return this.journey;
  }
  async firstOvniVisit(event) {
    if(this.journey.ovniVisits?.[event]===true)return false;
    const {first}=await this.request('/ovni-visit',{event});
    (this.journey.ovniVisits??={})[event]=true;
    return first===true;
  }
  async attempt(planetId,retry=false) {
    this.journey=await this.request('/attempts',{planetId,retry,previousAttemptId:retry?this.journey?.planets?.[planetId]?.attempt?.id:null});
    return this.journey;
  }
  track(key,visible) {
    if(key!==this.clockKey){this.clockKey=key;this.elapsed=0;this.started=null;}
    if(visible&&key&&this.started===null)this.started=this.now();
    else if(!visible&&this.started!==null){this.elapsed+=Math.max(0,this.now()-this.started);this.started=null;}
  }
  moonAttempt(id){
    const field={'lua-soma':'moon','lua-media':'moonMedium','lua-dificil':'moonHard','lua-economia':'moonSavings'}[id];
    return field?this.journey[field]:null;
  }
  async answer(planetId,questionId,choiceId) {
    const attempt=this.moonAttempt(planetId)||this.journey.planets[planetId].attempt;
    const key=attempt.id+':'+questionId;
    // Keep the exact request across network retries: a lost response must not
    // become a second answer, nor let the student change the submitted choice.
    if(!this.pending){
      this.track(this.clockKey,false);
      this.pending={planetId,attemptId:attempt.id,questionId,choiceId,
        activeMs:Math.round(this.elapsed),requestId:key};
    }
    if(this.pending.requestId!==key)throw new Error('Confirme a resposta pendente antes de continuar.');
    const journey=await this.request('/answers',this.pending);
    this.journey=journey;this.pending=null;
    return journey;
  }
}

function applyNexusJourney(journey,worlds,content) {
  if(!journey||!journey.planets)throw new Error('Progresso indisponível.');
  const state={solved:[],completed:[],responses:[],attempts:[]};
  const updates=[];
  for(const world of worlds){
    const entry=journey.planets[world.id],attempt=entry?.attempt;
    // Keep already assigned finals intact. Only new attempts get eight lessons.
    const final=world.id==='final',total=final?(attempt?.questions?.length===24?24:32):15,required=Math.ceil(total*.70);
    if(!entry||typeof entry.completed!=='boolean')throw new Error('Progresso incompleto.');
    let questions=[],responses=[],answered=0,correct=0;
    if(attempt){
      if(typeof attempt.id!=='string'||!Number.isSafeInteger(attempt.number)||attempt.number<1||attempt.questions?.length!==total||!Array.isArray(attempt.responses)||attempt.responses.length>total)throw new Error('Tentativa inválida.');
      const ids=new Set();
      // The final balances levels across the round. Not every video has
      // questions at all three levels in its planet's bank.
      const remaining=final?{easy:total/2,medium:total/4,hard:total/4}:null;
      questions=attempt.questions.map((q,i)=>{
        if(final){
          if(q.part!==1+Math.floor(i/4)||!(remaining[q.difficulty]>0))throw new Error('Questões inválidas.');
          remaining[q.difficulty]--;
        }else if(q.difficulty!==['easy','medium','hard'][Math.floor(i/5)])throw new Error('Questões inválidas.');
        if(!q.id||!q.version||ids.has(q.id)||q.position!==i+1||typeof q.prompt!=='string'||!Array.isArray(q.choices)||q.choices.length<2||q.choices.length>6||q.choices.some(c=>typeof c.id!=='string'||typeof c.text!=='string')||new Set(q.choices.map(c=>c.id)).size!==q.choices.length)throw new Error('Questões inválidas.');
        ids.add(q.id);
        // Deliberately never import a correct answer from a question payload.
        return [q.prompt,q.choices.map(c=>c.text),null,'',''];
      });
      responses=attempt.responses.map((r,i)=>{
        const q=attempt.questions[i],choiceIndex=q.choices.findIndex(c=>c.id===r.choiceId);
        if(r.questionId!==q.id||choiceIndex<0||typeof r.correct!=='boolean')throw new Error('Resposta inválida.');
        if(r.correct)correct++;
        questions[i][4]=r.correct&&typeof r.explanation==='string'?r.explanation:'';
        return {choiceIndex,correct:r.correct};
      });
      answered=responses.length;
      if(answered===total&&!attempt.videoDue&&!attempt.practice&&(!attempt.result||attempt.result.correct!==correct||attempt.result.passed!==(correct>=required)))throw new Error('Resultado indisponível.');
    }
    const result={total,answered,correct,required,percent:correct/total*100,finished:Boolean(attempt?.result),passed:Boolean(attempt?.result?.passed)};
    result.points=attempt?.result?.points??0;
    result.credits=attempt?.result?.credits??0;
    updates.push({world,attempt,questions,result});
    state.solved.push(answered);state.completed.push(entry.completed);state.responses.push(responses);state.attempts.push(attempt?.number||0);
  }
  for(const {world,attempt,questions,result} of updates){
    world.serverManaged=true;world.serverResult=result;
    world.perguntas=attempt?questions:Array.from({length:result.total},()=>['',[],null,'','']);
    if(attempt)content[world.id]={title:attempt.title||world.nome,items:attempt.questions.map(q=>({unit:'',kind:q.art?'numeracy':'remote',lesson:q.art,questionId:q.id,story:q.story||'',prompt:q.prompt,alt:q.art?.alt||''}))};
  }
  return state;
}

if(typeof module!=='undefined')module.exports={NexusClient,applyNexusJourney};
