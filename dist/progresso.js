"use strict";

const LESSON_PASS_PERCENT=70;
const questionSetVersions=worlds=>worlds.map(w=>w.questionVersion||"original-v1");
const requiredLessonAnswers=total=>Math.ceil(total*LESSON_PASS_PERCENT/100);
// Shared by the server and the offline demo. Only the server grants a balance.
function lessonRewards({correct,total=15,passed},attemptNumber=1,practiceErrors=0,planetId=null){
  if(!passed||!Number.isInteger(total)||total<=0||!Number.isInteger(correct)||
    correct<requiredLessonAnswers(total)||correct>total)return {points:0,credits:0};
  const perfect=correct===total&&practiceErrors===0;
  if(planetId==='final'){
    if(perfect&&attemptNumber===1)return {points:400,credits:200};
    return {points:Math.round(correct*200/total),credits:Math.floor(correct*100/total)};
  }
  const points=perfect&&attemptNumber===1 ? 150 : Math.max(0,Math.round(correct*100/total-practiceErrors*2));
  const credits=Math.floor(correct*50/total)+(perfect?10:0);
  return {points,credits};
}
if(typeof module!=='undefined')module.exports={lessonRewards,requiredLessonAnswers};

function lessonResult(world,responses=[]){
  if(world.serverManaged)return {...world.serverResult};
  const total=world.perguntas.length;
  let answered=0,correct=0;
  for(const [step,question] of world.perguntas.entries()){
    const choice=responses[step]?.choiceIndex;
    if(!Number.isInteger(choice)||choice<0||choice>=question[1].length)break;
    answered++;
    if(question[1][choice]===question[2])correct++;
  }
  const finished=total>0&&answered===total;
  return {total,answered,correct,required:requiredLessonAnswers(total),percent:total?correct/total*100:0,
    finished,passed:finished&&correct*100>=total*LESSON_PASS_PERCENT};
}
function emptyJourneyProgress(worlds){
  return {solved:worlds.map(()=>0),completed:worlds.map(()=>false),
    responses:worlds.map(w=>w.perguntas.map(()=>null)),attempts:worlds.map(()=>0)};
}
function readJourneyProgress(raw,worlds){
  const state=emptyJourneyProgress(worlds);
  if(!raw)return state;
  let data;try{data=JSON.parse(raw);}catch{return state;}
  if(![1,2,3,4].includes(data?.v)||!Array.isArray(data.solved))return state;
  const versions=questionSetVersions(worlds);
  for(const [i,world] of worlds.entries()){
    // A score needs recorded answers to this question set, not an old completion flag.
    if(data.versions?.[i]!==versions[i]||data.v<3)continue;
    state.attempts[i]=data.v===4&&Number.isSafeInteger(data.attempts?.[i])&&data.attempts[i]>=0?data.attempts[i]:0;
    const count=Number.isInteger(data.solved[i])?Math.max(0,Math.min(world.perguntas.length,data.solved[i])):0;
    for(let step=0;step<count;step++){
      const choiceIndex=data.responses?.[i]?.[step]?.choiceIndex,question=world.perguntas[step];
      if(!Number.isInteger(choiceIndex)||choiceIndex<0||choiceIndex>=question[1].length)break;
      state.responses[i][step]={choiceIndex,correct:question[1][choiceIndex]===question[2]};
    }
    const result=lessonResult(world,state.responses[i]);
    state.solved[i]=result.answered;state.completed[i]=result.passed;
  }
  return state;
}
function mergeJourneyProgress(current,saved,worlds){
  const state=emptyJourneyProgress(worlds);
  for(const [i,world] of worlds.entries()){
    const local=current.attempts[i],remote=saved.attempts[i];
    state.attempts[i]=Math.max(local,remote);
    state.responses[i]=world.perguntas.map((_,step)=>remote>local?saved.responses[i][step]:
      local>remote?current.responses[i][step]:saved.responses[i][step]??current.responses[i][step]);
    const result=lessonResult(world,state.responses[i]);
    state.solved[i]=result.answered;state.completed[i]=result.passed;
  }
  return state;
}
function serializeJourneyProgress(solved,completed,worlds,responses,attempts=worlds.map(()=>0)){
  return JSON.stringify({v:4,versions:questionSetVersions(worlds),solved,completed,responses,attempts});
}
