'use strict';

const levels=['easy','medium','hard'];
const perLesson=4;

// Some videos have no easy questions, others have no hard questions.
// Only consider splits covered by this lesson's actual question pool.
function splits([easy,medium,hard]){
  const options=[];
  for(let e=0;e<=Math.min(easy.length,perLesson);e++){
    for(let m=0;m<=Math.min(medium.length,perLesson-e);m++){
      const h=perLesson-e-m;
      if(h<=hard.length&&h<perLesson&&m<perLesson)options.push([e,m,h]);
    }
  }
  return options;
}

// Count valid completions for each remaining budget. Drawing uniformly
// from complete plans avoids skewing the last videos toward easier items.
function allocation(pools,pick){
  const options=pools.map(splits),memo=new Map();
  function count(i,easy,medium,hard){
    if(easy<0||medium<0||hard<0)return 0;
    if(i===options.length)return easy+medium+hard===0?1:0;
    const key=[i,easy,medium,hard].join('/');
    if(!memo.has(key)){
      let total=0;
      for(const [e,m,h] of options[i])total+=count(i+1,easy-e,medium-m,hard-h);
      memo.set(key,total);
    }
    return memo.get(key);
  }
  // Balance the whole final: four questions per lesson, half easy and a quarter each
  // medium and hard. The stages have different numbers of lessons.
  let easy=pools.length*2,medium=pools.length,hard=pools.length;
  const total=count(0,easy,medium,hard);
  if(!total)return null;
  let index=pick(total);
  const plan=[];
  for(const [i,choices] of options.entries()){
    for(const [e,m,h] of choices){
      const size=count(i+1,easy-e,medium-m,hard-h);
      if(index>=size){index-=size;continue;}
      plan.push([e,m,h]);
      easy-=e;medium-=m;hard-=h;
      break;
    }
  }
  return plan;
}

function finalQuestions(lessons,pick){
  const pools=lessons.map(lesson=>levels.map(level=>lesson.filter(q=>q.difficulty===level)));
  const plan=allocation(pools,pick);
  if(!plan)return null;
  const questions=[];
  for(const [i,counts] of plan.entries()){
    for(const [level,count] of counts.entries()){
      for(let n=0;n<count;n++){
        const pool=pools[i][level];
        const [q]=pool.splice(pick(pool.length),1);
        questions.push({...structuredClone(q),position:questions.length+1,part:i+1});
      }
    }
  }
  return questions;
}
module.exports={finalQuestions};
