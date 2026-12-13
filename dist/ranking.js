'use strict';
function mountRanking(client) {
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
      meter.title = label;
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
    const planets = Object.entries(client.journey?.planets || {});
    const labels = {soma:'Números', subtracao:'Mapas e figuras', multiplicacao:'Adição e subtração', divisao:'Medidas de tempo', nucleo:'Calcular para economizar', final:'Desafio final'};
    const position = ownStanding?.position;
    const values = {
      points:ownStanding ? format.format(ownStanding.points) : '—',
      position:position ? position+'º lugar' : ownStanding ? 'Sem posição' : '—',
      badge:medals[position-1] || (ownStanding ? 'Ainda sem brasão' : '—'),
      completed:planets.filter(([,p])=>p.completed).length+' de '+planets.length,
      perfect:planets.filter(([,p])=>p.completed && p.attempt?.number===1 && p.attempt.result?.correct===(p.attempt.result?.total??15)).length
    };
    stats.dataset.medal = medals[position - 1] ? String(position) : '';
    for(const field of stats.querySelectorAll('[data-stat]')) field.textContent=values[field.dataset.stat];
    const rows=planets.map(([id,p])=>{
      const row=document.createElement('li'), title=document.createElement('span'), progress=document.createElement('span');
      title.textContent=labels[id] || p.attempt?.title || id;
      row.classList.toggle('completed', Boolean(p.completed));
      progress.textContent=p.completed?'Concluído':p.attempt?.result?'Tentar novamente':p.attempt?'Em andamento':'A iniciar';
      row.append(title,progress);
      return row;
    });
    stats.querySelector('[data-stats-planets]').replaceChildren(...rows);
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
    const loadBoard=mountGeneralBoard(client,stats.querySelector('[data-general]'),format);
    for(const trigger of document.querySelectorAll('.stats-trigger')){
      trigger.hidden=false;
      trigger.addEventListener('click',()=>{
        renderStats();
        stats.showModal();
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
