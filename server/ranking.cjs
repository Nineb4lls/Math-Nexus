'use strict';
const { ApiError, journeyRewards } = require('./learning.cjs');

function totalPoints(record) {
  return journeyRewards(record).points;
}

function syncRewards(record) {
  const {points,credits} = journeyRewards(record);
  return {...record,rankingPoints:points,credits};
}

function assignedIds(value) {
  if (typeof value === 'string') return [value];
  return Object.entries(value || {}).flatMap(([id, entry]) => entry === true ? [id] : assignedIds(entry));
}

async function classScope(services, student) {
  if (student.role === 'student') {
    const profile = await services.directory('usuarios/'+student.uid);
    if (!profile || (profile.classId || profile.turmaId) !== student.classId)
      throw new ApiError(403,'Matrícula indisponível.');
    return [{id: student.classId, name: 'Minha turma'}];
  }
  const classes = await services.directory('classes');
  let assigned;
  if (student.role === 'teacher') {
    const sources = await Promise.all(['usuarios/', 'authorized_users/'].map(root => services.directory(root + student.uid)));
    const [profile, official] = sources;
    assigned = new Set([profile?.classId,profile?.turmaId,...['classId','classIds','turmaId'].flatMap(field=>assignedIds(official?.[field]))]);
  } else if (student.role !== 'admin') throw new ApiError(403, 'Acesso indisponível.');
  return Object.entries(classes || {}).filter(([id,c]) =>
    /^[345]\s*[º°o]?\s*(?:ano)?$/iu.test(String(c.grade).trim()) && (!assigned || assigned.has(id))
  ).map(([id,c]) => {
    const grade = String(c.grade).trim()[0] + 'º ano';
    const label = String(c.name || c.nome || id).replace(/^(?:[345]\s*[º°o]?\s*ano\s*)+/iu, '');
    return {id, name: (grade + ' ' + label).trim()};
  }).sort((a,b) => a.name.localeCompare(b.name,'pt-BR',{numeric:true}));
}

function standings(members, points, viewer) {
  let position = 0, previous;
  return members.map(m => ({name:m.name, mine:m.uid === viewer, points:points.get(m.uid)}))
    .sort((a,b) => b.points-a.points || a.name.localeCompare(b.name,'pt-BR'))
    .map((m,index) => {
      if (m.points !== previous) position = index+1;
      previous = m.points;
      return {...m, position:m.points > 0 ? position : null};
    });
}

async function streamRanking(services, student, requested, res) {
  const classes = await classScope(services,student);
  const selected = requested || classes[0]?.id;
  if (selected && !classes.some(c => c.id === selected)) throw new ApiError(403,'Turma fora do seu acesso.');
  const roster = selected ? await services.roster(selected) : {};
  const members = Object.entries(roster || {}).filter(([,p]) => p?.role === 'student' &&
    (p.classId || p.turmaId) === selected).map(([uid,p]) => ({uid,name:p.name || p.nome || 'Estudante'}));
  // Only the signed-in student needs a private balance subscription.
  const ownBalance = student.role === 'student' && members.some(m => m.uid === student.uid);
  // Backfill existing approvals in the same transaction used by answers.
  await Promise.all(members.map(async ({uid}) => {
    const path = 'students/' + uid;
    if (await services.get(path+'/rankingPoints') == null ||
        (ownBalance && uid === student.uid && await services.get(path+'/credits') == null))
      await services.transaction(path, syncRewards);
  }));
  if (res.destroyed) return;
  res.setHeader('Content-Type','application/x-ndjson; charset=utf-8');
  res.setHeader('X-Accel-Buffering','no');
  res.flushHeaders();
  const emit = value => res.write(JSON.stringify(value)+'\n');
  emit({classes,selected:selected || null});
  const points = new Map(), stops = [];
  let scheduled, credits;
  function scheduleRows() {
    if (points.size !== members.length || (ownBalance && credits === undefined) || scheduled) return;
    scheduled = setImmediate(() => {
      scheduled = null;
      if (res.destroyed) return;
      const rows = standings(members,points,student.uid);
      if (ownBalance) rows.find(row => row.mine).credits = credits;
      emit({rows});
    });
  }
  await new Promise(resolve => {
    const finish = () => {
      clearTimeout(deadline);
      clearImmediate(scheduled);
      for (const stop of stops) stop();
      res.off('close',finish);
      if (!res.destroyed && !res.writableEnded) res.end();
      resolve();
    };
    // Renew the session, class permissions and roster on each reconnect.
    const deadline = setTimeout(finish, 40000);
    res.once('close',finish);
    if (!members.length) emit({rows:[]});
    if (ownBalance) {
      stops.push(services.watch('students/'+student.uid+'/credits', value => {
        credits = Number.isSafeInteger(value) ? value : 0;
        scheduleRows();
      }, finish));
    }
    for (const {uid} of members) {
      stops.push(services.watch('students/'+uid+'/rankingPoints', value => {
        points.set(uid, Number(value) || 0);
        scheduleRows();
      }, finish));
    }
  });
}
module.exports = { totalPoints, syncRewards, standings, classScope, streamRanking };
