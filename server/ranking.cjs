'use strict';
const { ApiError } = require('./learning.cjs');

function totalPoints(record) {
  let total = 0;
  for (const planet of Object.values(record?.planets || {})) {
    const passed = Object.values(planet.attempts || {}).filter(a => a.result?.passed && !a.pendingPractice)
      .sort((a, b) => a.number - b.number)[0];
    if (!passed) continue;
    const errors = (passed.practiceResponses || []).filter(r => r.correct === false).length;
    const perfect = passed.number === 1 && passed.result.correct === 15 && errors === 0;
    total += perfect ? 150 : Math.max(0, Math.round(passed.result.correct * 100 / 15 - errors * 2));
  }
  return total;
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
  // Migrate existing approvals once, inside the same transaction used by answers.
  await Promise.all(members.map(async ({uid}) => {
    const path = 'students/' + uid;
    if (await services.get(path+'/rankingPoints') == null)
      await services.transaction(path, record => ({...record,rankingPoints:totalPoints(record)}));
  }));
  if (res.destroyed) return;
  res.setHeader('Content-Type','application/x-ndjson; charset=utf-8');
  res.setHeader('X-Accel-Buffering','no');
  res.flushHeaders();
  const emit = value => res.write(JSON.stringify(value)+'\n');
  emit({classes,selected:selected || null});
  const points = new Map(), stops = [];
  let scheduled;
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
    for (const {uid} of members) {
      stops.push(services.watch('students/'+uid+'/rankingPoints', value => {
        points.set(uid, Number(value) || 0);
        if (points.size !== members.length || scheduled) return;
        scheduled = setImmediate(() => {
          scheduled = null;
          if (!res.destroyed) emit({rows:standings(members,points,student.uid)});
        });
      }, finish));
    }
  });
}
module.exports = { totalPoints, standings, classScope, streamRanking };
