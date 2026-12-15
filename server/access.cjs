'use strict';
const {ApiError}=require('./learning.cjs');

function classIds(value){
  if(value && typeof value==='object')return Object.values(value).flatMap(classIds);
  if(typeof value!=='string' && typeof value!=='number')return [];
  const id=String(value).trim();
  return id && !/[.#$\[\]/\x00-\x1f\x7f]/.test(id)?[id]:[];
}

async function zenithProfile(uid,readField,readGrade,identity={}){
  // The portal also recognizes its designated administrator by email.
  // Only use Firebase's verified identity for this exception.
  if(identity.emailVerified===true && identity.email?.toLowerCase()==='gabrielbatista.cunha2006@gmail.com')
    return {uid,role:'admin',classId:null};
  const role=await readField('role');
  if(role==='admin')return {uid,role,classId:null};
  // A developer can fly the reward ship without being assigned to a class.
  // Keep the role separate from admin for reports, rankings and resets.
  if(typeof role==='string'&&role.toLowerCase()==='dev')return {uid,role:'dev',classId:null};
  if(role==='student'||role==='teacher'){
    const fields=await Promise.all(['classId','turmaId','classIds'].map(readField));
    for(const id of new Set(classIds(fields))){
      const grade=String(await readGrade(id)??'').trim();
      if(/^[345]\s*[º°o]?\s*(?:ano)?$/iu.test(grade))return {uid,role,classId:id};
    }
  }
  throw new ApiError(403,'O Zenith está disponível para alunos do 3º ao 5º ano, professores dessas turmas e administradores.');
}
module.exports={zenithProfile};
