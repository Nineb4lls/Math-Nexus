'use strict';
function mountRanking(client) {
  const panel = document.querySelector('#ranking');
  const name = panel.querySelector('[data-name]'), personal = panel.querySelector('[data-personal]');
  const status = panel.querySelector('[data-status]'), select = panel.querySelector('select');
  const body = panel.querySelector('tbody'), isStudent = client.session.student.role === 'student';
  let selected = '', controller, timer;
  const hud = document.querySelector('#rank-hud');
  const meters = [...hud.querySelectorAll('[data-metric]')];
  const format = new Intl.NumberFormat('pt-BR');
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
  panel.hidden = false;
  const defaultName = isStudent ? 'Estudante' : 'Classificação por turma';
  name.textContent = defaultName;

  const stats = document.querySelector('#student-stats');
  let ownStanding;
  function renderStats() {
    const planets = Object.entries(client.journey?.planets || {});
    const labels = {soma:'Números', subtracao:'Mapas e figuras', multiplicacao:'Adição e subtração', divisao:'Medidas de tempo', nucleo:'Calcular para economizar'};
    const position = ownStanding?.position;
    const values = {
      points:ownStanding ? format.format(ownStanding.points) : '—',
      position:position ? position+'º lugar' : ownStanding ? 'Sem posição' : '—',
      badge:medals[position-1] || (ownStanding ? 'Ainda sem brasão' : '—'),
      completed:planets.filter(([,p])=>p.completed).length+' de '+planets.length,
      perfect:planets.filter(([,p])=>p.completed && p.attempt?.number===1 && p.attempt.result?.correct===15).length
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
  if(isStudent){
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

    const journey = stats.querySelector('[data-journey]');
    const general = stats.querySelector('[data-general]');
    const loadBoard = mountGeneralBoard(client, general, format);
    general.addEventListener('toggle',()=>{
      if(general.open){
        journey.open=false;
        loadBoard('class');
      }
    });
    journey.addEventListener('toggle',()=>{if(journey.open)general.open=false;});
    stats.addEventListener('close',()=>{general.open=false;});
    for(const trigger of document.querySelectorAll('.stats-trigger')){
      trigger.hidden=false;
      trigger.addEventListener('click',()=>{
        renderStats();
        general.open = false;
        journey.open = false;
        stats.showModal();
        stats.scrollTop = 0;
      });
    }
    stats.addEventListener('keydown',event=>event.stopPropagation());
    stats.addEventListener('cancel', event => {
      const expanded = general.open ? general : journey;
      if (!expanded.open) return;
      event.preventDefault();
      expanded.open = false;
      expanded.querySelector('summary').focus();
    });
  }

  function update(data) {
    if (data.classes) {
      selected = data.selected || '';
      select.replaceChildren(...data.classes.map(c => new Option(c.name,c.id)));
      select.value = selected;
      select.parentElement.hidden = isStudent || !data.classes.length;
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
      const values = [points,classified,count].map(value=>format.format(value));
      showMetrics(values);
      personal.textContent = count
        ? values[0]+(points===1?' ponto':' pontos')+' · '+values[1]+' de '+values[2]+(count===1?' classificado':' classificados')
        : 'Turma sem estudantes';
    } else {
      showMetrics(['—','—','—']);
      personal.textContent = 'Nenhuma turma disponível';
    }
    const colors = ['#ffcf59','#c7d6e8','#d69a6a'];
    const fragment = document.createDocumentFragment();
    for (const row of data.rows) {
      const tr = document.createElement('tr');
      if (row.mine) tr.className = 'mine';
      for (const value of [row.position ? row.position+'º' : '—',row.name,row.points+' pts'])
        tr.insertCell().textContent = value;
      const badge = tr.insertCell();
      if (row.position && row.position <= 3) {
        const svg = document.createElementNS('http://www.w3.org/2000/svg','svg');
        svg.setAttribute('viewBox','0 0 24 28'); svg.setAttribute('width','19');
        svg.setAttribute('role','img'); svg.setAttribute('aria-label','Brasão de '+medals[row.position-1]);
        const shield = document.createElementNS(svg.namespaceURI,'path');
        shield.setAttribute('d','M2 3 L12 1 L22 3 V13 Q21 21 12 27 Q3 21 2 13 Z');
        shield.setAttribute('fill',colors[row.position-1]);
        const digit = document.createElementNS(svg.namespaceURI,'text');
        digit.setAttribute('x','12'); digit.setAttribute('y','18'); digit.setAttribute('text-anchor','middle');
        digit.setAttribute('fill','#202035'); digit.setAttribute('font-weight','bold'); digit.textContent=row.position;
        svg.append(shield,digit);badge.append(svg);
      }
      fragment.append(tr);
    }
    body.replaceChildren(fragment);
    status.textContent = data.rows.length ? '' : 'Nenhum estudante nesta seleção.';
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
          body.replaceChildren(); personal.textContent=''; select.replaceChildren();selected='';
          name.textContent=defaultName;select.parentElement.hidden=true;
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
    showMetrics(['—','—','—']);personal.textContent='';
    body.replaceChildren();status.textContent='Carregando turma…';connect();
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
  function fit(){
    const dialog=section.closest('dialog');
    const overflow=section.getBoundingClientRect().bottom-dialog.getBoundingClientRect().bottom;
    if(overflow>0)dialog.scrollTop+=Math.min(overflow+10,Math.max(0,section.offsetTop-dialog.scrollTop));
  }
  async function select(next){
    const current=++version;
    scope=next;
    for(const b of buttons)b.setAttribute('aria-pressed',String(b.dataset.scope===scope));
    retry.hidden=true;table.hidden=true;
    status.textContent='Carregando classificação…';
    fit();
    try{
      const data=await client.request('/ranking?scope='+scope);
      if(current!==version||!section.open)return;
      const mine=data.rows.find(row=>row.mine);
      const label=data.scope==='school'?'Escola · 3º ao 5º ano':data.label;
      status.textContent=label+' · '+(mine?.position?'Você está em '+mine.position+'º lugar':'Você ainda não tem posição')+
        ' · '+format.format(data.count)+(data.count===1?' classificado':' classificados');
      const rows=data.rows.map(row=>{
        const tr=document.createElement('tr');
        tr.classList.toggle('mine',row.mine);
        tr.classList.toggle('gap',row.gap);
        const cell=tr.insertCell();
        if(row.position&&row.position<=3){
          const badge=document.createElement('span');
          badge.className='podium';badge.dataset.place=row.position;
          badge.textContent=row.position+'º';cell.append(badge);
        }else cell.textContent=row.position?row.position+'º':'—';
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
      if(current!==version||!section.open)return;
      status.textContent='Não foi possível carregar o ranking.';
      retry.hidden=false;
    }
    fit();
  }
  buttons.forEach(b=>b.addEventListener('click',()=>select(b.dataset.scope)));
  retry.addEventListener('click',()=>select(scope));
  return select;
}
