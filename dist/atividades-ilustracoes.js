"use strict";

// Flat, scalable teaching diagrams. Quantities come from the activity metadata;
// repeated objects are counted individually, without a canvas or WebGL context.
const ACTIVITY_INK={blue:"#517d9a",blueLight:"#d8e9f3",bluePale:"#f0f6fa",gold:"#c69942",goldLight:"#f4dfad",line:"#c5d6e2",ink:"#34586e"};
const activitySvg=(drawing,viewBox="0 0 240 200")=>'<svg xmlns="http://www.w3.org/2000/svg" viewBox="'+viewBox+'" fill="none" stroke-linecap="round" stroke-linejoin="round" focusable="false">'+drawing+'</svg>';
function activityCrystal(x,y,size,blue=false){
  const c=ACTIVITY_INK,color=blue?c.blue:c.gold,light=blue?c.blueLight:c.goldLight;
  return '<g data-item="crystal" transform="translate('+x+' '+y+') scale('+size+')"><path d="M0-16 11-7 12 8 0 17-12 8-11-7Z" fill="'+light+'" stroke="'+color+'" stroke-width="1.8"/><path d="M0-16 4-5 0 17-5-4ZM-11-7-5-4 4-5 11-7" stroke="'+color+'" stroke-width="1.3"/></g>';
}
function activityProbe(x,y,size){
  const c=ACTIVITY_INK;
  return '<g data-item="probe" transform="translate('+x+' '+y+') scale('+size+')" stroke="'+c.blue+'" stroke-width="1.7"><path d="M-9 0H-26M9 0H26M0-11V-19"/><rect x="-29" y="-10" width="17" height="20" rx="2" fill="'+c.blueLight+'"/><rect x="12" y="-10" width="17" height="20" rx="2" fill="'+c.blueLight+'"/><path d="M-21-10V10M21-10V10M-29 0H-12M12 0H29"/><rect x="-9" y="-13" width="18" height="26" rx="5" fill="white"/><circle cx="0" cy="0" r="4" fill="'+c.blue+'"/><circle cx="0" cy="-20" r="2.7" fill="'+c.goldLight+'" stroke="'+c.gold+'"/></g>';
}
function activitySensor(x,y,size,gold=false){
  const c=ACTIVITY_INK,color=gold?c.gold:c.blue,light=gold?c.goldLight:c.blueLight;
  return '<g data-item="sensor" transform="translate('+x+' '+y+') scale('+size+')"><circle r="10" fill="'+light+'" stroke="'+color+'" stroke-width="1.7"/><circle r="3" fill="'+color+'"/></g>';
}
function activityTray(count,{type="crystal",blue=false,goldCount=0,columns=null}={}){
  const c=ACTIVITY_INK,cols=columns??(count>60?10:Math.min(8,Math.ceil(Math.sqrt(count*1.4)))),rows=Math.ceil(count/cols);
  const dx=190/cols,dy=132/rows;let drawing='<rect x="12" y="16" width="216" height="170" rx="15" fill="'+c.bluePale+'" stroke="'+c.line+'" stroke-width="2"/>';
  for(let i=0;i<count;i++){
    const x=25+(i%cols+.5)*dx,y=31+(Math.floor(i/cols)+.5)*dy;
    if(type==="probe")drawing+=activityProbe(x,y,Math.min(dx/64,dy/49)*.82);
    else if(type==="sensor")drawing+=activitySensor(x,y,Math.min(dx,dy)/25,i<goldCount);
    else drawing+=activityCrystal(x,y,Math.min(dx/30,dy/37,1.15)*.82,blue);
  }
  return activitySvg(drawing);
}
function activityBattery(used){
  const c=ACTIVITY_INK,color=used?c.gold:c.blue,light=used?c.goldLight:c.blueLight;
  return activitySvg('<circle cx="120" cy="104" r="82" fill="'+c.bluePale+'"/>'+ 
    '<rect x="104" y="22" width="32" height="15" rx="4" fill="'+color+'"/><rect x="76" y="35" width="88" height="144" rx="14" fill="white" stroke="'+color+'" stroke-width="3"/>'+ 
    '<rect x="85" y="44" width="70" height="126" rx="8" fill="'+light+'"/><path d="M126 65 100 112H119L113 148 141 101H122Z" fill="'+color+'"/>' );
}
function activityMoon(count){
  const c=ACTIVITY_INK;let drawing='<rect x="21" y="16" width="198" height="171" rx="12" fill="'+c.bluePale+'" stroke="'+c.line+'" stroke-width="2"/><circle cx="120" cy="100" r="68" fill="#d9e2e8" stroke="#93aab9" stroke-width="2"/>';
  for(let i=0;i<count;i++){
    const angle=i*2.39996322973,radius=57*Math.sqrt((i+.5)/count),x=120+Math.cos(angle)*radius,y=100+Math.sin(angle)*radius,r=count>30?4.4:6;
    drawing+='<circle data-item="crater" cx="'+x.toFixed(2)+'" cy="'+y.toFixed(2)+'" r="'+r+'" fill="#b6c6d2" stroke="#90a6b6" stroke-width="1.2"/>';
  }
  return activitySvg(drawing);
}
function activityDestinations(count,boxes){
  const c=ACTIVITY_INK;let drawing="";
  if(boxes){
    for(let i=0;i<count;i++){
      const col=i%3,row=Math.floor(i/3),x=26+col*68+(row?34:0),y=42+row*76;
      drawing+='<g data-item="box"><rect x="'+x+'" y="'+y+'" width="54" height="48" rx="7" fill="'+c.bluePale+'" stroke="'+c.blue+'" stroke-width="2"/><path d="M'+(x+18)+' '+(y+9)+'H'+(x+36)+'" stroke="'+c.line+'" stroke-width="4"/></g>';
    }
  }else{
    for(let i=0;i<count;i++){
      const y=36+i*43;
      drawing+='<g data-item="route"><circle cx="40" cy="'+y+'" r="5" fill="'+c.blue+'"/><path d="M53 '+y+'H166" stroke="'+c.line+'" stroke-width="3"/><circle cx="185" cy="'+y+'" r="16" fill="'+c.bluePale+'" stroke="'+c.blue+'" stroke-width="2"/><text x="185" y="'+(y+5)+'" text-anchor="middle">'+(i+1)+'</text></g>';
    }
  }
  return activitySvg(drawing);
}
function activityProbeGroup(){
  let drawing="";for(let i=0;i<6;i++)drawing+=activityProbe(45+i%3*75,65+Math.floor(i/3)*85,.9);return activitySvg(drawing);
}
function activityWideDiagram(kind){
  const c=ACTIVITY_INK,planet=(x,y,r)=>'<circle cx="'+x+'" cy="'+y+'" r="'+r+'" fill="'+c.blueLight+'" stroke="'+c.blue+'" stroke-width="2"/>';
  if(kind==="matrix"){
    let drawing="";
    for(let row=0;row<5;row++)for(let col=0;col<8;col++)drawing+=activitySensor(112+col*48,33+row*40,1.15);
    return activitySvg(drawing,"0 0 560 230");
  }
  if(kind==="route")return activitySvg('<path d="M55 68V49H505V68" stroke="'+c.line+'" stroke-width="2"/><text x="280" y="33" text-anchor="middle">Trajeto: 120 km</text>'+ 
    '<path d="M55 140H505" stroke="#dce7ee" stroke-width="10"/><path d="M55 140H231.25" stroke="'+c.blue+'" stroke-width="10"/>'+ 
    '<circle cx="55" cy="140" r="8" fill="'+c.ink+'"/><circle cx="231.25" cy="140" r="8" fill="'+c.ink+'" stroke="white" stroke-width="3"/>'+planet(505,140,14)+
    '<text x="55" y="187" text-anchor="middle">Partida</text><text x="231" y="107" text-anchor="middle">47 km</text><text x="505" y="187" text-anchor="middle">Destino</text>',"0 0 560 230");
  if(kind==="sectors"){
    let drawing="";
    for(let i=0;i<8;i++){
      const a=-Math.PI/2+i*Math.PI/4,b=a+Math.PI/4,point=t=>[280+84*Math.cos(t),115+84*Math.sin(t)].map(v=>v.toFixed(2)).join(' ');
      drawing+='<path data-item="sector" d="M280 115L'+point(a)+'A84 84 0 0 1 '+point(b)+'Z" fill="'+(i%2?'#e5eff5':'#b8d1e1')+'" stroke="#fcfdfe" stroke-width="4"/>';
    }
    return activitySvg(drawing+'<circle cx="280" cy="115" r="37" fill="#fcfdfe"/><text x="280" y="112" text-anchor="middle" style="font-size:25px;font-weight:700">32</text><text x="280" y="133" text-anchor="middle" style="font-size:15px">minutos</text>',"0 0 560 230");
  }
  const laps=kind==="laps"?4:3;let drawing='<g transform="rotate(-17 235 112)">';
  for(let i=0;i<laps;i++){
    const radius=65+i*18,angle=-.8+i*1.82;
    drawing+='<ellipse data-item="orbit" cx="235" cy="112" rx="'+radius*1.45+'" ry="'+radius*.62+'" stroke="'+c.line+'" stroke-width="2"/>'+ 
      '<circle cx="'+(235+radius*1.45*Math.cos(angle))+'" cy="'+(112+radius*.62*Math.sin(angle))+'" r="6" fill="'+c.blue+'" stroke="white" stroke-width="2"/>';
  }
  drawing+='</g>'+planet(235,112,39);
  drawing+=kind==="laps"?'<path d="M394 147Q448 173 505 122" stroke="'+c.blue+'" stroke-width="4"/><circle cx="505" cy="122" r="6" fill="'+c.ink+'"/><text x="461" y="198" text-anchor="middle">15 km</text>':
    '<rect x="432" y="65" width="64" height="53" rx="6" fill="'+c.blueLight+'" stroke="'+c.line+'" stroke-width="2"/><rect x="420" y="78" width="64" height="53" rx="6" fill="white" stroke="'+c.blue+'" stroke-width="2"/>'+planet(452,104,12)+'<text x="452" y="165" text-anchor="middle">7 fotos / volta</text>';
  return activitySvg(drawing,"0 0 560 230");
}
function drawActivityIllustration(root,art){
  if(art.kind==="training"){
    // This markup comes exclusively from the local practiceQuestion templates.
    root.className="activity-drawing";root.dataset.kind=art.kind;delete root.dataset.groups;
    root.innerHTML='<svg viewBox="0 0 420 134">'+art.svg+'</svg>';
    return;
  }
  if(art.kind==="numeracy"){drawNumeracyIllustration(root,art.lesson);return;}
  root.replaceChildren();root.dataset.kind=art.kind;root.dataset.groups=String(art.groups.length);
  const caption=group=>{
    const label=document.createElement("p"),title=document.createElement("strong"),detail=document.createElement("span");
    label.className="activity-caption";title.textContent=group.label;detail.textContent=group.detail;label.append(title,detail);return label;
  };
  const wide=["route","orbits","sectors","laps","matrix"].includes(art.kind);
  root.className=wide?"activity-drawing activity-drawing--wide":"activity-drawing activity-drawing--groups";
  if(wide){
    root.innerHTML=activityWideDiagram(art.kind);
    const labels=document.createElement("div");labels.className="activity-captions";
    for(const group of art.groups)labels.append(caption(group));root.append(labels);return;
  }
  for(const [i,group] of art.groups.entries()){
    const item=document.createElement("div");item.className="activity-artwork";
    if(art.kind==="bins")item.innerHTML=activityTray(group.count,{blue:group.color==="blue"});
    else if(art.kind==="battery")item.innerHTML=activityBattery(i===1);
    else if(art.kind==="moon")item.innerHTML=activityMoon(group.count);
    else if(art.kind==="divide")item.innerHTML=i===0?activityTray(group.count,{type:art.prop==="routes"?"probe":"crystal",blue:true}):activityDestinations(group.count,art.prop==="boxes");
    else if(art.kind==="probes")item.innerHTML=i===0?activityTray(48,{type:"sensor",goldCount:12}):activityProbeGroup();
    item.append(caption(group));root.append(item);
  }
}

function drawNumeracyIllustration(root,art){
  root.replaceChildren();root.className="activity-drawing numeracy-art";
  root.dataset.kind=art.type;delete root.dataset.groups;
  if(art.type==="mapas"||art.type==="operacoes"||art.type==="tempo"||art.type==="real"){root.append(zenithDrawingSvg(art));return;}
  const element=(tag,cls,text)=>{const e=document.createElement(tag);e.className=cls;if(text!==undefined)e.textContent=text;return e;};
  const orders=["UM","C","D","U"],names=["Milhar","Centena","Dezena","Unidade"];
  if(art.type==="tens"){
    const boxes=element("div","numeracy-tens");
    for(let i=0;i<art.count;i++){
      const box=element("div","numeracy-ten");box.innerHTML=activityTray(10,{columns:5});boxes.append(box);
    }
    root.append(boxes);return;
  }
  if(art.type==="units"){
    const tray=element("div","numeracy-units");tray.innerHTML=activityTray(art.count,{columns:5});root.append(tray);return;
  }
  if(art.type==="hundreds"){
    const plates=element("div","numeracy-hundreds");
    for(let i=0;i<art.count;i++){const plate=element("div","numeracy-hundred");plate.dataset.item="hundred";plate.append(element("span","","100"));plates.append(plate);}
    root.append(plates);return;
  }
  if(art.type==="place"||art.type==="abacus"){
    const board=element("div","numeracy-orders "+(art.type==="abacus"?"numeracy-abacus":"numeracy-place"));
    for(const [i,digit] of art.digits.entries()){
      const column=element("div","numeracy-order"+(art.highlight===i?" is-highlighted":""));
      if(art.type==="abacus"){
        const rod=element("div","numeracy-rod");
        for(let n=0;n<digit;n++){const bead=element("i","numeracy-bead");bead.dataset.item="bead";rod.append(bead);}
        column.append(rod);
      }
      column.append(element("strong","numeracy-order-code",orders[i]),element("span","numeracy-order-name",names[i]));
      if(art.type==="place")column.append(element("b","numeracy-order-digit",String(digit)));
      board.append(column);
    }
    root.append(board);return;
  }
  if(["sequence","cards","digits"].includes(art.type)){
    const grid=element("div","numeracy-cards numeracy-cards--"+art.type);grid.style.setProperty("--cards",art.values.length);
    for(const value of art.values)grid.append(element("span","numeracy-card"+(value==="?"?" is-missing":""),value));
    root.append(grid);return;
  }
  if(art.type==="number"){root.append(element("div","numeracy-number",art.value));return;}
  if(art.type==="words"){
    const message=element("div","numeracy-message");for(const line of art.lines)message.append(element("span","",line));root.append(message);return;
  }
  if(art.type==="expression"){
    const expression=element("div","numeracy-expression");
    for(const [i,term] of art.terms.entries()){if(i)expression.append(element("span","numeracy-plus","+"));expression.append(element("span","numeracy-term",term));}
    root.append(expression);return;
  }
  if(art.type==="calendar"){
    const calendar=element("div","numeracy-calendar");calendar.append(element("span","numeracy-calendar-heading","Última revisão"),element("strong","",art.year));
    const interval=element("p","numeracy-interval",art.interval);root.append(calendar,interval);
  }
}
