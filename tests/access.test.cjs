const test=require('node:test'),assert=require('node:assert/strict');
const {zenithProfile}=require('../server/access.cjs');
const grades={a:'2º Ano',b:'3º Ano',c:'4° Ano',d:'5º Ano',e:'6º Ano',f:'3ª série EM'};
const check=profile=>zenithProfile('uid',key=>profile[key],id=>grades[id]);
test('administrators and verified class memberships',async()=>{
  assert.equal((await check({role:'admin'})).classId,null);
  for(const id of ['b','c','d'])assert.equal((await check({role:'student',turmaId:id})).classId,id);
  assert.equal((await check({role:'teacher',classIds:{0:'a',1:'d'}})).classId,'d');
  for(const profile of [{role:'teacher',classIds:['a','e']},{role:'student',classId:'f'},
    {role:'student',classId:'a'},{role:'student'},{role:'other',classId:'b'}]){
    await assert.rejects(check(profile),{status:403});
  }
});
