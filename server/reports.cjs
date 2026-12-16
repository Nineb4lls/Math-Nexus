'use strict';
const {ApiError,key,PLANETS}=require('./learning.cjs');
const {questionSkill,SkillTotals}=require('./report-skills.cjs');
const names=['Números','Mapas e figuras','Adição e subtração','Medidas de tempo','Calcular para economizar','Desafio final'];
const labels={easy:'Fácil',medium:'Média',hard:'Difícil'};
const statuses=['Completo','Incompleto','Em andamento','Pendente'];
const day=86400000, offset=3*3600000;
const pct=(a,b)=>b?Math.round(100*a/b):0;
const avg=list=>list.length?Math.round(list.reduce((a,b)=>a+b,0)/list.length):null;
function dates(params,now){
  const preset=params.get('periodPreset')||'30d';
  const today=Math.floor((now-offset)/day)*day+offset;
  if(preset==='all')return {start:null,end:now,label:'Todo o período'};
  if(['7d','30d','90d'].includes(preset))return {start:today-(parseInt(preset)-1)*day,end:now,label:'Últimos '+parseInt(preset)+' dias'};
  if(preset!=='custom')throw new ApiError(400,'Período inválido.');
  const parse=name=>{
    const value=params.get(name);
    if(!value)return null;
    const t=Date.parse(value+'T00:00:00-03:00');
    if(!/^\d{4}-\d{2}-\d{2}$/.test(value)||!Number.isFinite(t)||new Date(t-offset).toISOString().slice(0,10)!==value)throw new ApiError(400,'Data inválida.');
    return t;
  };
  const start=parse('startDate'),last=parse('endDate'),end=last===null?now:last+day-1;
  if(start!==null&&start>end)throw new ApiError(400,'Intervalo inválido.');
  return {start,end,label:'Período personalizado'};
}
function difficulty(items){
  return Object.entries(labels).map(([difficulty,label])=>{
    const rows=items.filter(i=>i.isAnswered&&i.difficulty===difficulty),correct=rows.filter(i=>i.isCorrect).length;
    return {difficulty,label,correct,total:rows.length,percent:pct(correct,rows.length)};
  });
}
function history(record,end){
  return PLANETS.flatMap((planetId,index)=>Object.values(record?.planets?.[planetId]?.attempts||{}).filter(a=>a.startedAt<=end).map(a=>{
    const done=a.finishedAt<=end&&a.finishedAt&&a.result;
    const responses=new Map((a.responses||[]).filter(r=>r.answeredAt<=end).map(r=>[r.questionId,r]));
    const items=a.questions.map(q=>{
      const r=responses.get(q.id),text=id=>q.choices.find(c=>c.id===id)?.text??null;
      const follow=(a.practiceResponses||[]).find(x=>x.parentQuestionId===q.id&&x.answeredAt<=end);
      const extra=r&&!r.correct&&a.practicePool?.[q.position-1];
      const skill=questionSkill(q,a.bankVersion);
      const reinforcement=extra?{
        ...questionSkill(extra,a.bankVersion,skill),questionId:extra.id,parentQuestionId:q.id,
        prompt:extra.prompt,story:extra.story||null,art:extra.art||null,choices:extra.choices,correctAnswerId:extra.answerId,
        chosenChoiceId:follow?.choiceId??null,isCorrect:follow?.correct??null,answeredAt:follow?.answeredAt??null,activeMs:follow?.activeMs??null
      }:null;
      return {reinforcement,position:q.position,questionId:q.id,difficulty:q.difficulty,difficultyLabel:labels[q.difficulty],...skill,prompt:q.prompt,story:q.story||null,art:q.art||null,explanation:q.explanation||null,choices:q.choices,correctAnswerId:q.answerId,chosenChoiceId:r?.choiceId??null,chosenChoiceText:text(r?.choiceId),correctChoiceText:text(q.answerId),isAnswered:!!r,isCorrect:r?.correct??null,answeredAt:r?.answeredAt??null,activeMs:r?.activeMs??null};
    });
    const times=items.filter(i=>i.activeMs!==null);
    const oldTitle={subtracao:'Subtração',multiplicacao:'Multiplicação',divisao:'Divisão',nucleo:'Desafio final'}[planetId];
    const planetLabel=oldTitle&&a.title===oldTitle?oldTitle:names[index];
    return {attemptId:a.id,planetId,planetLabel,number:a.number,bankVersion:a.bankVersion??null,startedAt:a.startedAt,finishedAt:done?a.finishedAt:null,status:done?(done.passed?'Completo':'Incompleto'):'Em andamento',correct:items.filter(i=>i.isCorrect).length,total:items.length,answeredCount:responses.size,percent:done?Math.round(done.percent):null,activeMs:done?.activeMs??(times.length?times.reduce((s,i)=>s+i.activeMs,0):null),difficultyBreakdown:difficulty(items),items};
  })).sort((a,b)=>a.startedAt-b.startedAt||a.number-b.number);
}
function activity(a){return Math.max(a.startedAt,a.finishedAt||0,...a.items.map(i=>Math.max(i.answeredAt||0,i.reinforcement?.answeredAt||0)));}
function summary(id,list){
  const a=list.filter(x=>x.planetId===id),done=a.filter(x=>x.finishedAt),last=done.at(-1),current=a.at(-1);
  return {planetId:id,planetLabel:names[PLANETS.indexOf(id)],status:current?.status||'Pendente',attemptsCount:a.length,completedAttemptsCount:done.length,bestPercent:done.length?Math.max(...done.map(x=>x.percent)):null,lastCompletedPercent:last?.percent??null,lastCompletedCorrect:last?.correct??null,lastCompletedTotal:last?.total??null,inProgressAnsweredCount:current?.status==='Em andamento'?current.answeredCount:null,lastActivityAt:current?activity(current):null};
}
function overview(roster,records,id,range,excluded){
  const inRange=t=>t!=null&&t>=(range.start??0)&&t<=range.end;
  const weeks=new Map(),items=[],scores=[],students=[];
  const skills=new SkillTotals();
  const progression={completedFirstTry:0,completedAfterRetry:0,stillRetrying:0,inProgressOnly:0,notStarted:0,repeatComparisons:[]};
  let participating=0,finished=0,newCompletions=0;
  for(const student of roster){
    const all=history(records.get(student.uid),range.end),a=all.filter(x=>x.planetId===id),s=summary(id,a);
    const done=a.filter(x=>inRange(x.finishedAt));
    if(a.some(x=>inRange(x.startedAt)))participating++;
    finished+=done.length;
    if(done.length)scores.push(done.at(-1).percent);
    if(done.some(x=>x.status==='Completo'))newCompletions++;
    for(const x of a)for(const item of x.items)if(inRange(item.answeredAt)){
      items.push(item);
      skills.add(item,student.uid);
    }
    for(const x of done){
      const utc=new Date(x.finishedAt-offset),monday=Date.UTC(utc.getUTCFullYear(),utc.getUTCMonth(),utc.getUTCDate())-((utc.getUTCDay()+6)%7)*day;
      if(!weeks.has(monday))weeks.set(monday,new Map());
      weeks.get(monday).set(student.uid,x.percent);
    }
    const completed=a.filter(x=>x.finishedAt),first=completed[0],last=completed.at(-1);
    const category=s.status==='Pendente'?'notStarted':s.status==='Completo'?(last.number===1?'completedFirstTry':'completedAfterRetry'):completed.length?'stillRetrying':'inProgressOnly';
    progression[category]++;
    if(done.length&&completed.length>=2)progression.repeatComparisons.push({studentUid:student.uid,studentName:student.name,className:student.className,attemptsCount:a.length,firstCorrect:first.correct,firstTotal:first.total,firstPercent:first.percent,lastCorrect:last.correct,lastTotal:last.total,lastPercent:last.percent,deltaPercent:last.percent-first.percent});
    students.push({...student,completedPlanetsCount:PLANETS.filter(p=>summary(p,all).status==='Completo').length,totalPlanets:PLANETS.length,selectedPlanetStatus:s.status,attemptsCount:s.attemptsCount,completedAttemptsCount:s.completedAttemptsCount,inProgressResponsesCount:s.inProgressAnsweredCount,lastCompletedPercent:s.lastCompletedPercent,lastCompletedCorrect:s.lastCompletedCorrect,lastCompletedTotal:s.lastCompletedTotal,lastActivityAt:s.lastActivityAt});
  }
  const short=t=>new Date(t).toISOString().slice(5,10).split('-').reverse().join('/');
  const weeklyEvolution=[...weeks].sort(([a],[b])=>a-b).map(([t,map])=>({weekKey:new Date(t).toISOString().slice(0,10),weekLabel:short(t)+' – '+short(t+6*day),avgPercent:avg([...map.values()]),studentsEvaluated:map.size,attemptsConsidered:map.size}));
  const statusBreakdown=statuses.map(status=>{const count=students.filter(s=>s.selectedPlanetStatus===status).length;return {status,count,percent:pct(count,students.length)};});
  const skillsBreakdown=skills.rows(),skillsMapped=skillsBreakdown.length>0;
  const mapped=skillsBreakdown.reduce((n,s)=>n+s.total,0);
  const skillsStatusMessage=!items.length?'Nenhuma resposta no período.':
    !skillsMapped?'As questões respondidas não têm conteúdo identificado.':
    mapped<items.length?'Parte das respostas não tem conteúdo identificado.':'Conteúdos identificados.';
  return {planetId:id,planetLabel:names[PLANETS.indexOf(id)],periodStartMs:range.start,periodEndMs:range.end,periodLabel:range.label,excludedNonStudentAccounts:excluded,kpis:{participatingStudents:participating,totalEnrolledStudents:students.length,completedAttempts:finished,averageAccuracyPercent:avg(scores),studentsCompletedPlanet:statusBreakdown[0].count,newCompletionsInPeriod:newCompletions},weeklyEvolution,statusBreakdown,difficultyBreakdown:difficulty(items),skillsMapped,skillsStatusMessage,skillsBreakdown,attemptProgression:progression,students};
}
const ids=value=>typeof value==='string'?[value]:Object.entries(value||{}).flatMap(([k,v])=>v===true?[k]:typeof v==='string'?[v]:[]);
async function report(services,claims,url,target){
  const profile=await services.directory('usuarios/'+claims.uid);
  const master=claims.email_verified===true&&claims.email?.toLowerCase()==='gabrielbatista.cunha2006@gmail.com';
  const role=master?'admin':profile?.role;
  if(!['teacher','admin'].includes(role))throw new ApiError(403,'Relatórios restritos à equipe pedagógica.');
  const params=url.searchParams,classId=params.get('classId')||'all',grade=params.get('grade')||'all',id=params.get('planetId')||'soma',range=dates(params,Date.now());
  if(!PLANETS.includes(id)||!['all','3º Ano','4º Ano','5º Ano'].includes(grade))throw new ApiError(400,'Filtro inválido.');
  const eligibleClasses=[];
  const official=role==='teacher'?await services.directory('authorized_users/'+claims.uid):null;
  const assigned=new Set([...ids(profile?.classId),...ids(profile?.turmaId),...ids(official?.classIds),...ids(official?.classId),...ids(official?.turmaId)]);
  for(const [cid,c] of Object.entries(await services.directory('classes')||{})){
    const match=String(c.grade||'').trim().match(/^([345])\s*[º°o]?\s*(?:ano)?$/iu);
    if(match&&(role==='admin'||assigned.has(cid)))eligibleClasses.push({id:cid,name:c.name||c.nome||cid,grade:match[1]+'º Ano',createdAt:c.createdAt||''});
  }
  if((role==='teacher'&&classId==='all')||(classId!=='all'&&!eligibleClasses.some(c=>c.id===classId)))throw new ApiError(403,'Turma fora do seu escopo.');
  const classes=eligibleClasses.filter(c=>(classId==='all'||c.id===classId)&&(grade==='all'||c.grade===grade));
  const scope={allowed:true,role,allowConsolidated:role==='admin',eligibleClasses,eligibleGrades:[...new Set(eligibleClasses.map(c=>c.grade))].sort()};
  const roster=[],excluded=new Set(),seen=new Set();
  for(const c of classes){
    const entries=target?{[target]:await services.directory('usuarios/'+target)}:await services.roster(c.id);
    for(const [uid,user] of Object.entries(entries||{})){
      if(!key(uid)||!user||!([user.classId,user.turmaId].includes(c.id))||seen.has(uid))continue;
      if(user.role!=='student'){excluded.add(uid);continue;}
      seen.add(uid);roster.push({uid,name:user.name||user.nome||'Estudante',email:user.email||'',classId:c.id,className:c.name,grade:c.grade});
    }
  }
  if(target&&!roster.length)throw new ApiError(403,'Estudante fora do seu escopo.');
  const records=new Map();
  for(let i=0;i<roster.length;i+=12)await Promise.all(roster.slice(i,i+12).map(async s=>records.set(s.uid,await services.get('students/'+s.uid))));
  if(!target)return {scope,report:overview(roster,records,id,range,excluded.size)};
  const all=history(records.get(target),range.end);
  const attempts=all.filter(a=>activity(a)>=(range.start??0)).reverse();
  for(const attempt of attempts){
    const skills=new SkillTotals();
    for(const item of attempt.items)skills.add(item,target);
    attempt.skillBreakdown=skills.rows();
  }
  return {detail:{student:roster[0],planetSummaries:PLANETS.map(p=>summary(p,all)),attempts}};
}
module.exports={report};