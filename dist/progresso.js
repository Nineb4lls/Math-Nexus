"use strict";

// A revised question set starts at question 1 without revoking destinations
// earned in an earlier set. Historical completion is distinct from new answers.
const questionSetVersions=worlds=>worlds.map(w=>w.questionVersion||"original-v1");
function readJourneyProgress(raw,worlds){
  const state={solved:worlds.map(()=>0),completed:worlds.map(()=>false),responses:worlds.map(w=>w.perguntas.map(()=>null))};
  if(!raw)return state;
  let data;try{data=JSON.parse(raw);}catch{return state;}
  if(![1,2,3].includes(data?.v)||!Array.isArray(data.solved))return state;
  const versions=questionSetVersions(worlds);
  let unlocked=true;
  for(const [i,world] of worlds.entries()){
    if(!unlocked)break;
    const previousLimit=data.v===1?(world.legacyQuestionCount??world.perguntas.length):world.perguntas.length;
    const count=Number.isInteger(data.solved[i])?Math.max(0,Math.min(previousLimit,data.solved[i])):0;
    const sameSet=data.v===1?!world.questionVersion:data.versions?.[i]===versions[i];
    state.solved[i]=sameSet?Math.min(count,world.perguntas.length):0;
    state.completed[i]=(data.v>=2&&data.completed?.[i]===true)||count>=previousLimit;
    if(sameSet&&data.v===3){
      state.responses[i]=world.perguntas.map((question,step)=>{
        const response=data.responses?.[i]?.[step],choiceIndex=response?.choiceIndex;
        if(step>=count||!Number.isInteger(choiceIndex)||choiceIndex<0||choiceIndex>=question[1].length)return null;
        return {choiceIndex,correct:question[1][choiceIndex]===question[2]};
      });
    }
    unlocked=state.completed[i];
  }
  return state;
}
function serializeJourneyProgress(solved,completed,worlds,responses=worlds.map(w=>w.perguntas.map(()=>null))){
  // The legacy field "solved" now counts submitted questions, not just hits.
  // Keep each first answer so review never grants another attempt.
  return JSON.stringify({v:3,versions:questionSetVersions(worlds),solved,completed,responses});
}
