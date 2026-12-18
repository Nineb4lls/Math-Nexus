'use strict';
function mountRanking(client) {
  if(client.session.student.role==='dev')return;
  const panel = document.querySelector('#ranking');
  const name = panel.querySelector('[data-name]'), personal = panel.querySelector('[data-personal]');
  const isStudent = client.session.student.role === 'student';
  const staff = document.querySelector('#class-stats');
  const status = staff.querySelector('[data-status]'), select = staff.querySelector('select');
  const format = new Intl.NumberFormat('pt-BR');
  const board = isStudent ? null : mountClassBoard(staff,format.format);
  let selected = '', controller, timer;
  const hud = document.querySelector('#rank-hud');
  const meters = [...hud.querySelectorAll('[data-metric]')];
  for (const meter of meters) {
    meter.addEventListener('click', () => {
      const show = meter.getAttribute('aria-pressed') !== 'true';
      for (const item of meters) item.setAttribute('aria-pressed',String(show && item === meter));
    });
    meter.addEventListener('blur', () => meter.setAttribute('aria-pressed','false'));
  }

  const medals = ['Ouro','Prata','Bronze'];
  function showMetrics(values) {
    meters.forEach((meter,i) => { meter.querySelector('b').textContent = values[i]; });
  }
  if (!isStudent) {
    const metrics = [
      ['points','Pontos da turma'],
      ['classified','Classificados'],
      ['students','Estudantes']
    ];
    hud.setAttribute('aria-label','Indicadores da turma');
    metrics.forEach(([key,label], index) => {
      const meter = meters[index];
      meter.dataset.metric = key;
      meter.querySelector('small').textContent = label;
    });
    const group = meters[2].querySelector('svg');
    group.setAttribute('viewBox','0 0 32 32');
    group.querySelector('use').setAttribute('href','#students-icon');
  }
  hud.dataset.viewer = isStudent ? 'student' : 'staff';
  panel.dataset.viewer = hud.dataset.viewer;
  hud.hidden = false;
  if(isStudent)panel.setAttribute('aria-label','Meu perfil');
  panel.hidden = false;
  const defaultName = isStudent ? 'Estudante' : 'Classificação por turma';
  name.textContent = defaultName;

  const stats = document.querySelector('#student-stats');
  let ownStanding;
  function renderStats() {
    const entries = {...client.journey?.planets};
    const labels = {soma:'Números', subtracao:'Mapas e figuras', multiplicacao:'Adição e subtração', divisao:'Medidas de tempo', nucleo:'Calcular para economizar', final:'Desafio final'};
    const stageTwo=client.journey?.stageTwo;
    const extraWorlds=stageTwo?SECOND_SYSTEM_WORLDS:[];
    for(const world of extraWorlds){
      const attempt=stageTwo[world.id];
      labels[world.id]='Etapa 2 · '+world.nome;
      entries[world.id]={completed:attempt?.result?.passed===true,attempt};
    }
    const stageThree=client.journey?.stageThree;
    if(stageThree){
      for(const world of THIRD_SYSTEM_WORLDS){
        if(!world.bankSize)continue;
        const attempt=stageThree[world.id];
        labels[world.id]='Etapa 3 · '+world.nome;
        entries[world.id]={completed:attempt?.result?.passed===true,attempt};
      }
    }
    const planets=Object.entries(entries);
    const position = ownStanding?.position;
    const values = {
      points:ownStanding ? format.format(ownStanding.points) : '—',
      position:position ? position+'º lugar' : ownStanding ? 'Sem posição' : '—',
      badge:medals[position-1] || (ownStanding ? 'Ainda sem brasão' : '—'),
      completed:planets.filter(([,p])=>p.completed).length+' de '+planets.length,
      perfect:planets.filter(([,p])=>p.completed && p.attempt?.number===1 && p.attempt.result?.correct===(p.attempt.result?.total??p.attempt.questions?.length??15)).length
    };
    stats.dataset.medal = medals[position - 1] ? String(position) : '';
    for(const field of stats.querySelectorAll('[data-stat]')) field.textContent=values[field.dataset.stat];
    const rows=Object.keys(labels).filter(id=>entries[id]).map(id=>[id,entries[id]]).map(([id,p])=>{
      const row=document.createElement('li'), title=document.createElement('span'), progress=document.createElement('span');
      title.textContent=labels[id] || p.attempt?.title || id;
      row.classList.toggle('completed', Boolean(p.completed));
      progress.textContent=p.completed?'Concluído':p.attempt?.result?'Tentar novamente':p.attempt?'Em andamento':'A iniciar';
      const a=p.attempt;
      if(a?.result)progress.textContent+=' · '+a.result.correct+'/'+(a.result.total??a.questions.length)+' acertos';
      else if(a?.total)progress.textContent+=' · '+a.answered+'/'+a.total;
      else if(a?.questions?.length)progress.textContent+=' · '+a.responses.length+'/'+a.questions.length;
      row.append(title,progress);
      return row;
    });
    stats.querySelector('[data-stats-planets]').replaceChildren(...rows);
    const extras=extraWorlds.flatMap(w=>w.moons);
    const moons=['moon','moonMedium','moonHard','moonSavings'].filter(key=>client.journey?.[key]?.result).length+
      extras.filter(m=>stageTwo[m.id]?.result).length;
    stats.querySelector('[data-journey] h3').textContent='Minha jornada · '+moons+' de '+(4+extras.length)+' luas concluídas';
  }
  {
    const profile = panel.querySelector('.rank-profile');
    // Measure the longest rendered line, including names that wrap on small screens.
    function fitPulse() {
      const range = document.createRange();
      range.selectNodeContents(name);
      const nameWidth = range.getBoundingClientRect().width;
      range.selectNodeContents(personal);
      const width = Math.max(nameWidth, range.getBoundingClientRect().width);
      if (width) profile.style.setProperty('--profile-text-width', Math.ceil(width) + 'px');
    }
    new ResizeObserver(fitPulse).observe(profile);
    new MutationObserver(fitPulse).observe(profile, {childList:true, subtree:true});
    document.fonts.ready.then(fitPulse);

  }
  if(isStudent){
    const scroller=stats.querySelector('.stats-scroll');
    const openOrbit=studentOrbit(stats);
    const tab=document.createElement('button');
    tab.type='button';tab.dataset.scope='progress';tab.textContent='Progresso';
    stats.querySelector('.board-switch').append(tab);
    const summary=stats.querySelector('[data-journey]');
    summary.hidden=true;
    stats.querySelector('[data-stat="perfect"]').previousElementSibling.title='Todos os acertos na primeira tentativa';
    summary.prepend(stats.querySelector('.stats-points'),stats.querySelector('.stats-grid'));
    const loadBoard=mountGeneralBoard(client,stats.querySelector('[data-general]'),format);
    for(const trigger of document.querySelectorAll('.stats-trigger')){
      trigger.setAttribute('aria-label','Abrir ranking e progresso');
      trigger.hidden=false;
      trigger.addEventListener('click',()=>{
        renderStats();
        openOrbit();
        scroller.scrollTop=0;
        loadBoard('class');
      });
    }
  }else{
    const trigger=panel.querySelector('.stats-trigger');
    trigger.hidden=false;
    trigger.setAttribute('aria-label','Abrir desempenho da turma');
    trigger.addEventListener('click',()=>{
      board.reset();
      staff.showModal();
      staff.querySelector('.stats-scroll').scrollTop=0;
    });
  }
  (isStudent?stats:staff).addEventListener('keydown',event=>event.stopPropagation());
  function clearClass(message){
    board?.clear();
    status.textContent=message;
  }

  function update(data) {
    if (data.classes) {
      if(!isStudent && data.selected!==selected)clearClass('Carregando turma…');
      selected = data.selected || '';
      select.replaceChildren(...data.classes.map(c => new Option(c.name,c.id)));
      select.value = selected;
      select.parentElement.hidden = isStudent || !data.classes.length ||
        (client.session.student.role!=='admin' && data.classes.length===1);
      staff.querySelector('[data-room]').textContent=select.selectedOptions[0]?.textContent || '';
      if (!isStudent) name.textContent = select.selectedOptions[0]?.textContent || defaultName;
    }
    if (!data.rows) return;
    if (isStudent) {
      const mine = data.rows.find(row => row.mine);
      ownStanding=mine;
      if(stats.open) renderStats();
      showMetrics([mine ? format.format(mine.points) : '—',mine?.position ? mine.position+'º' : '—',Number.isSafeInteger(mine?.credits) ? format.format(mine.credits) : '—']);
      name.textContent = mine?.name || defaultName;
      personal.textContent = mine ? mine.points + ' pontos · ' + (mine.position ? mine.position+'º lugar' : 'Sem posição') : '';
    } else if (selected) {
      const points = data.rows.reduce((sum,row)=>sum+row.points,0);
      const classified = data.rows.filter(row=>row.position).length;
      const count = data.rows.length;
      status.textContent='';
      board.update(data.rows,points,classified);
      const values = [points,classified,count].map(value=>format.format(value));
      showMetrics(values);
      personal.textContent = count
        ? values[0]+(points===1?' ponto':' pontos')+' · '+values[1]+' de '+values[2]+(count===1?' classificado':' classificados')
        : 'Turma sem estudantes';
    } else {
      showMetrics(['—','—','—']);
      clearClass('Nenhuma turma disponível');
      personal.textContent = 'Nenhuma turma disponível';
    }
  }

  async function connect() {
    clearTimeout(timer);
    controller?.abort();
    if (document.hidden) return;
    const current = controller = new AbortController();
    let retry = 250;
    try {
      const token = client.session.frameToken;
      const response = await fetch('/api/math/ranking'+(selected?'?classId='+encodeURIComponent(selected):''), {
        credentials:client.embedded?'omit':'same-origin', cache:'no-store', signal:current.signal,
        headers:token?{Authorization:'Bearer '+token}:{}
      });
      if (!response.ok) {
        if ([401,403].includes(response.status)) {
          ownStanding=undefined;
          if(stats.open) stats.close();
          showMetrics(['—','—','—']); 
          if(staff.open)staff.close();
          clearClass(''); personal.textContent=''; select.replaceChildren();selected='';
          name.textContent=defaultName;select.parentElement.hidden=true;staff.querySelector('[data-room]').textContent='';
        }
        throw new Error('Conexão indisponível');
      }
      const reader=response.body.pipeThrough(new TextDecoderStream()).getReader();
      let buffer='';
      while (true) {
        const {value,done}=await reader.read();
        if(done || current.signal.aborted) break;
        buffer+=value;
        const lines=buffer.split('\n');buffer=lines.pop();
        for(const line of lines) if(line.trim()) update(JSON.parse(line));
      }
    } catch {
      if (!current.signal.aborted) {
        status.textContent='Reconectando ao ranking…'; retry=3000;
      }
    } finally {
      if(!current.signal.aborted && !document.hidden) timer=setTimeout(connect,retry);
    }
  }
  select.addEventListener('change',()=>{
    selected=select.value;
    name.textContent=select.selectedOptions[0]?.textContent || defaultName;
    staff.querySelector('[data-room]').textContent=name.textContent;
    showMetrics(['—','—','—']);personal.textContent='';
    clearClass('Carregando turma…');connect();
  });
  document.addEventListener('visibilitychange',connect);
  window.addEventListener('pagehide',()=>{clearTimeout(timer);controller?.abort();});
  window.addEventListener('pageshow',e=>{if(e.persisted)connect();});
  status.textContent='Carregando ranking…';
  connect();
}

function mountGeneralBoard(client,section,format){
  const buttons=[...section.querySelectorAll('[data-scope]')];
  const status=section.querySelector('.board-info'),retry=section.querySelector('.board-retry');
  const table=section.querySelector('table'),body=table.querySelector('tbody');
  let version=0,scope='class';
  async function select(next){
    const current=++version;
    scope=next;
    for(const b of buttons)b.setAttribute('aria-pressed',String(b.dataset.scope===scope));
    retry.hidden=true;table.hidden=true;
    const dialog=section.closest('dialog'),progress=next==='progress';
    dialog.querySelector('h2').textContent=progress?'Meu progresso':'Ranking geral';
    dialog.querySelector('[data-journey]').hidden=!progress;
    dialog.querySelector('.stats-scroll').scrollTop=0;
    status.hidden=progress;
    if(progress)return;
    status.textContent='Carregando classificação…';
    try{
      const data=await client.request('/ranking?scope='+scope);
      if(current!==version||!section.closest('dialog').open)return;
      const mine=data.rows.find(row=>row.mine);
      const label=data.scope==='school'?'Escola · 3º ao 5º ano':data.label;
      status.textContent=label+' · '+(mine?.position?'Você está em '+mine.position+'º lugar':'Você ainda não tem posição')+
        ' · '+format.format(data.count)+(data.count===1?' classificado':' classificados');
      const rows=data.rows.map(row=>{
        const tr=document.createElement('tr');
        tr.classList.toggle('mine',row.mine);
        tr.classList.toggle('gap',row.gap);
        insertPosition(tr,row.position);
        const person=tr.insertCell();
        person.textContent=row.name;
        if(row.mine){
          const me=document.createElement('small');me.textContent='Você';person.append(me);
        }
        tr.insertCell().textContent=row.room;
        tr.insertCell().textContent=format.format(row.points);
        return tr;
      });
      body.replaceChildren(...rows);
      table.hidden=false;
    }catch{
      if(current!==version||!section.closest('dialog').open)return;
      status.textContent='Não foi possível carregar o ranking.';
      retry.hidden=false;
    }
  }
  buttons.forEach(b=>b.addEventListener('click',()=>select(b.dataset.scope)));
  retry.addEventListener('click',()=>select(scope));
  return select;
}

function insertPosition(tr,position){
  const cell=tr.insertCell();
  if(position&&position<=3){
    const badge=document.createElement('span');
    badge.className='podium';badge.dataset.place=position;
    badge.textContent=position+'º';cell.append(badge);
  }else cell.textContent=position?position+'º':'—';
}

function mountClassBoard(dialog,number){
  const find=selector=>dialog.querySelector(selector);
  const overview=find('[data-overview]'),search=find('input'),body=find('tbody');
  const normalize=text=>text.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().trim();
  const mean=new Intl.NumberFormat('pt-BR',{maximumFractionDigits:1});
  let rows=[];
  function render(){
    const query=normalize(search.value);
    const visible=rows.filter(row=>normalize(row.name).includes(query));
    find('[data-count]').textContent=visible.length
      ?number(visible.length)+(visible.length===1?' estudante':' estudantes')
      :rows.length?'Nenhum resultado':'Turma sem estudantes';
    find('table').hidden=!visible.length;
    body.replaceChildren(...visible.map(row=>{
      const tr=document.createElement('tr');
      tr.classList.toggle('unranked',!row.position);
      insertPosition(tr,row.position);
      tr.insertCell().textContent=row.name;
      tr.insertCell().textContent=number(row.points);
      return tr;
    }));
  }
  function reset(){search.value='';render();}
  search.addEventListener('input',render);
  return {
    reset,
    clear(){
      rows=[];reset();
      if(!dialog.querySelector('select').value)overview.hidden=true;
      for(const key of ['total','enrolled','best','average','scored','count'])find('[data-'+key+']').textContent='—';
    },
    update(next,total,ranked){
      rows=next;
      const count=rows.length;
      find('[data-total]').textContent=number(total);
      find('[data-enrolled]').textContent=number(count);
      find('[data-best]').textContent=count?number(rows[0].points):'—';
      find('[data-average]').textContent=count?mean.format(total/count):'—';
      find('[data-scored]').textContent=count?number(ranked)+' de '+number(count)+' · '+Math.round(100*ranked/count)+'%':'—';
      overview.hidden=false;
      render();
    }
  };
}

// The ranking borrows the current orbit without changing navigation or saves.
function studentOrbit(dialog){
  const root=document.querySelector('#universo'), title=dialog.querySelector('h2');
  const ship=document.createElement('div');
  ship.className='ranking-craft';
  ship.hidden=true;
  ship.innerHTML='<canvas></canvas><canvas hidden></canvas>';
  ship.setAttribute('aria-hidden','true');
  dialog.prepend(ship);
  let lastPaint=0,renderer,goal=0,phase=0,frame=0,last=0,world,width,height;
  let inGalaxy=false,exterior=null;
  const reduced=matchMedia('(prefers-reduced-motion:reduce)');
  const heading=dialog.querySelector('form');
  heading.querySelector('button').setAttribute('aria-label','Fechar ranking');
  function reset(){
    cancelAnimationFrame(frame);
    frame=0;
    exterior?.setRanking(0);
    exterior=null;
    if(world){world.rankZoom=0;world.rankShip=false;}
    world=null;
    ship.hidden=true;
    root.classList.remove('ranking-active');
    root.style.removeProperty('--rank-fade');
    root.style.removeProperty('--rank-blur');
    phase=goal=0;
  }
  function back(e){
    e.preventDefault();
    goal=0;
    if(!frame){last=performance.now();frame=requestAnimationFrame(paint);}
  }
  heading.addEventListener('submit',back);
  dialog.addEventListener('cancel',back);
  dialog.addEventListener('close',()=>{if(!dialog.open)reset();});
  function paint(ms){
    frame=0;
    if(!dialog.open){reset();return;}
    if(goal&&phase===1&&ms-lastPaint<(reduced.matches?250:32)){
      frame=requestAnimationFrame(paint);return;
    }
    lastPaint=ms;
    const dt=limit((ms-last)/1000,0,.12);last=ms;
    const duration=inGalaxy?(goal?1.45:1.1):2.18;
    phase=reduced.matches?goal:limit(phase+(goal?1:-1)*dt/duration,0,1);
    if(!phase&&!goal){reset();dialog.close();return}
    root.style.setProperty('--rank-fade',1-ease(phase/.26));
    const blur=inGalaxy?ease((phase-.06)/.67):ease((phase-.52)/.36);
    root.style.setProperty('--rank-blur',blur*7+'px');
    dialog.style.setProperty('--shade',blur);
    dialog.style.setProperty('--reveal',inGalaxy?ease((phase-.53)/.47):ease((phase-.78)/.22));
    // The galaxy is available before the first visit to a solar system. It
    // owns its own animated ship, even if a previous system still has a scene.
    if(inGalaxy){
      if(!exterior&&typeof galaxy!=='undefined')exterior=galaxy.exterior;
      exterior?.setRanking(ease(phase));
      if(phase<1||!exterior)frame=requestAnimationFrame(paint);
      return;
    }
    const w=dialog.clientWidth,h=dialog.clientHeight,small=w<=720||w<h;
    // Reverse along the same timeline, even if closed mid-flight.
    const p=ease((phase-.52)/.48);
    world.rankZoom=ease(phase/.5);
    if(Boolean(world.rankShip)!==(p>0)){
      world.rankShip=p>0;
      world.render();
    }
    ship.hidden=!world.rankShip;
    if(!world.rankShip){frame=requestAnimationFrame(paint);return}
    const pt=world.rankAnchor||{x:world.w/2,y:world.h/2,k:1};
    const origin={x:pt.x/world.w,y:pt.y/world.h,size:pt.k*SHIP_SCALE*2.1};
    const cw=small?Math.min(w*.93,h*.51):Math.min(w*.58,h*1.04),ch=cw*.86;
    if(width!==cw||height!==ch){
      width=cw;height=ch;
      ship.style.width=cw+'px';ship.style.height=ch+'px';
      renderer.resize(cw,ch,Math.min(devicePixelRatio,1.6));
    }
    const arc=Math.sin(Math.PI*p),t=reduced.matches?0:ms*.001;
    const x=mix(origin.x,small?.5:.279,p)-.05*arc,y=mix(origin.y,small?.14:.535,p)-.095*arc;
    ship.style.transform='translate3d('+(w*x-cw/2)+'px,'+(h*y-ch/2+Math.sin(t*1.35)*ch*.009*p)+'px,0)';
    const yaw=mix(.38,-.96,p)+.032*Math.sin(t*.62),pitch=mix(.34,.32,p)+.13*arc+.025*Math.sin(t*.77),bank=mix(.10,-.08,p)-.23*arc+.027*Math.cos(t*.89);
    const distance=mix(14,4.9,p),scale=mix(origin.size/cw,small?.59:.79,p);
    renderer.begin(cw,ch,cw*distance*scale/2.1,0);
    const target=mul3(rotZ(bank),mul3(rotX(pitch),rotY(yaw)));
    const rotation=blendRotation(world.mapAttitude(DOCKED_ATTITUDE),target,p);
    const light=unit(world.lightAt(world.restPoint(world.current)).map((v,i)=>mix(v,[.18,.83,.57][i],p)));
    renderer.shuttle([0,0,-distance],1,rotation,mix(.2,.04,p)+.22*arc,light,true,.23*p+.2*arc);
    renderer.finish(true);
    frame=requestAnimationFrame(paint);
  }
  return ()=>{
    if(dialog.open)return;
    inGalaxy=root.dataset.view==='galaxy';
    if(!inGalaxy){
      world=scene;
      renderer??=new OrbitRenderer(ship.children[0],ship.children[1],[],[],null,{modelsOnly:true});
      renderer.setShuttle(equippedOutfit());
    }
    goal=1;lastPaint=0;last=performance.now();
    root.classList.add('ranking-active');
    dialog.showModal();title.focus({preventScroll:true});paint(last);
  };
}
