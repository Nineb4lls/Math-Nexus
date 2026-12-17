"use strict";

// Short, ungraded activities for exploring the second system. They are deliberately
// independent from Nexus attempts, the question banks and account rewards.
function practiceShuffle(list,random){
  const out=list.slice();
  for(let i=out.length-1;i>0;i--){
    const j=Math.floor(random()*(i+1));
    [out[i],out[j]]=[out[j],out[i]];
  }
  return out;
}
function practiceRound(site,worlds,random=Math.random){
  const topics=site.final
    ?worlds.filter(w=>!w.final).flatMap(w=>practiceShuffle(w.activities,random).slice(0,2))
    :site.activities;
  return topics.map(kind=>practiceQuestion(kind,random));
}
function practiceQuestion(kind,random=Math.random){
  const pick=list=>list[Math.floor(random()*list.length)];
  const range=n=>Array.from({length:n},(_,i)=>i);
  const label=(x,y,text)=>`<text x="${x}" y="${y}">${text}</text>`;
  const make=(prompt,answer,options,alt,art)=>{
    const distractors=practiceShuffle([...new Set(options)].filter(item=>item!==answer),random).slice(0,3);
    return {kind,prompt,answer,choices:practiceShuffle([answer,...distractors],random),alt,art};
  };
  if(kind==="ordem"||kind==="saltos"){
    const jump=kind==="saltos",step=pick([2,5,10]),start=pick([20,40,70,100,150]);
    const marks=range(7).map(i=>start+i*step);
    const direction=pick([-1,1]),distance=pick([2,3,4]),from=direction===1?1:5;
    const target=jump?from+direction*distance:pick([1,2,3,4,5]);
    const x=i=>30+60*i;
    const prompt=jump?`O robô sai do ${marks[from]} e dá ${distance} saltos de ${step} para a ${direction===1?"direita":"esquerda"}. Em que número ele para?`:
      "A bandeira marca a posição de uma sonda. Qual número está escondido na reta?";
    let art='<path d="M12 76H408" stroke="#615699" stroke-width="3"/>';
    art+=marks.map((n,i)=>`<circle cx="${x(i)}" cy="76" r="${target===i?7:4}" fill="${target===i?"#07819a":"#514487"}"/>`+label(x(i),109,i===target?"?":n)).join("");
    if(jump){
      art+=range(distance).map(i=>{
        const a=x(from+direction*i);
        return `<path d="M${a} 68q${30*direction} -66 ${60*direction} 0l${-10*direction} -5m${10*direction} 5v-11" stroke="#057d96" stroke-width="3.5" fill="none" stroke-linejoin="round"/>`;
      }).join("");
      art+=label(x(from),26,"Início");
    }else art+=`<path d="M${x(target)} 72V20" stroke="#4d457c" stroke-width="4"/><path d="M${x(target)} 20l34 12-34 12z" fill="#13889d"/>`;
    return make(prompt,marks[target],marks,"Reta com marcas igualmente espaçadas. "+marks.map((n,i)=>i===target?"interrogação":n).join(", "),art);
  }
  if(kind==="sequencia"){
    const step=pick([2,3,5,10])*pick([1,-1]),start=pick([60,80,100,120]);
    const terms=range(5).map(i=>start+step*i);
    const art=terms.map((n,i)=>`<rect x="${8+82*i}" y="33" width="76" height="68" rx="14" fill="${i===4?"#c2edf3":"#e4e1f7"}"/>`+label(46+82*i,75,i===4?"?":n)).join("");
    const answer=terms[4];
    return make("Os códigos dos satélites seguem o mesmo padrão. Qual é o próximo código?",answer,
      [answer+1,answer+step,answer+step*2,answer-1],terms.slice(0,4).join(", ")+", interrogação",art);
  }
  if(kind==="solido"||kind==="molde"){
    const nets=[
      ["Cubo","Seis quadrados iguais em forma de cruz.",'<path d="M182 13h36v36h72v36h-72v36h-36V85h-36V49h36z"/><path d="M182 49v36h72V49zm36 0v36M182 49h36" fill="none" stroke-dasharray="5 4"/>'],
      ["Cilindro","Um retângulo e dois círculos iguais, um de cada lado.",'<rect x="148" y="45" width="124" height="44"/><circle cx="210" cy="25" r="20"/><circle cx="210" cy="109" r="20"/>'],
      ["Pirâmide","Um quadrado com um triângulo em cada lado.",'<path d="M210 6l20 41 41 20-41 20-20 41-20-41-41-20 41-20z"/><rect x="190" y="47" width="40" height="40" fill="#82c8e0" stroke-dasharray="4 3"/>']
    ];
    const objects=[
      ["Cubo","um dado","Um dado com faces quadradas.",'<path d="M162 41l48-24 48 24-48 24z" fill="#b8e2ff"/><path d="M162 41l48 24v52l-48-24z"/><path d="M258 41l-48 24v52l48-24z" fill="#83b8ed"/><g fill="#373b77" stroke="none"><circle cx="210" cy="41" r="6"/><circle cx="177" cy="64" r="5"/><circle cx="195" cy="91" r="5"/><circle cx="223" cy="94" r="5"/><circle cx="234" cy="79" r="5"/><circle cx="245" cy="64" r="5"/></g>'],
      ["Cilindro","uma lata de tinta","Uma lata com duas bases circulares iguais.",'<path d="M166 29v76a44 13 0 0 0 88 0V29z"/><ellipse cx="210" cy="29" rx="44" ry="13" fill="#cfedff"/><path d="M167 52q43 22 86 0v30q-43 22-86 0" fill="#8c92eb" stroke="none"/>'],
      ["Cone","um chapéu de festa","Chapéu com uma ponta e base redonda.",'<path d="M210 14l-51 91a51 14 0 0 0 102 0z"/><path d="M177 73q33 14 66 0l11 19q-44 17-88 0" fill="#8c92eb" stroke="none"/><circle cx="210" cy="14" r="9" fill="#f7c756"/>']
    ];
    const net=kind==="molde",[answer,name,art,objectArt]=pick(net?nets:objects);
    return make(net?"Lia vai montar uma embalagem com este molde. Qual sólido ela vai formar?":`Na oficina, Bia encontrou ${name}. Qual sólido tem a mesma forma?`,
      answer,["Cubo","Cilindro","Cone","Pirâmide","Esfera"],net?name:art,
      '<g fill="#85dfde" stroke="#465090" stroke-width="2.5" stroke-linejoin="round">'+(net?art:objectArt)+'</g>');
  }
  if(kind==="plana"){
    const shapes=[
      ["Triângulo","Três lados.","210,14 278,118 142,118"],
      ["Quadrado","Quatro lados iguais e quatro cantos retos.","158,15 262,15 262,119 158,119"],
      ["Trapézio","Quatro lados e somente um par de lados paralelos.","171,24 249,24 294,110 126,110"],
      ["Retângulo","Quatro cantos retos. Dois lados mais compridos que os outros dois.","121,27 299,27 299,107 121,107"]
    ];
    const [answer,alt,points]=pick(shapes);
    const options=answer==="Quadrado"?["Triângulo","Círculo","Trapézio"]:shapes.map(s=>s[0]);
    return make("Caio recortou esta janela para a nave. Qual é o nome da figura?",answer,options,alt,
      `<polygon points="${points}" fill="#90dded" stroke="#475694" stroke-width="3" stroke-linejoin="round"/>`);
  }
  if(kind==="comprimento"){
    const start=pick([1,2,3]),size=pick([3,4,5,6]),end=start+size;
    const art=`<rect x="20" y="65" width="380" height="55" rx="6" fill="#ffe29b"/>
      <rect x="${30+36*start}" y="29" width="${36*size}" height="27" rx="3" fill="#139fad"/>
      <path d="M${30+36*start} 24v40M${30+36*end} 24v40" stroke="#3b3d75" stroke-width="2" stroke-dasharray="4 3"/>`+
      range(11).map(i=>`<path d="M${30+36*i} 65v19" stroke="#614d65" stroke-width="2"/>`+label(30+36*i,109,i)).join("");
    return make("Davi mediu uma fita com a régua. Quantos centímetros a fita mede?",size+" cm",
      [size-1,size+1,size+2,end].map(n=>n+" cm"),`Na régua, a fita começa na marca de ${start} cm e termina na de ${end} cm.`,art);
  }
  const w=pick([4,5,6,7]),h=pick([2,3,4]),area=kind==="area";
  const art=`<g transform="translate(${210-14*w},${67-14*h})">`+
    range(w*h).map(i=>`<rect x="${i%w*28}" y="${Math.floor(i/w)*28}" width="28" height="28" fill="${area?"#8adddc":"#e2f0ff"}" stroke="#65669d"/>`).join("")+
    `<rect width="${w*28}" height="${h*28}" fill="none" stroke="${area?"#497891":"#c25632"}" stroke-width="${area?2:5}" rx="1"/></g>`;
  const n=area?w*h:2*(w+h),unit=area?"":" m";
  return make(area?"Cada quadradinho representa uma placa do chão da base. Quantas placas cobrem toda a área?":"Cada lado de um quadradinho mede 1 metro. Quantos metros de cerca são necessários para dar uma volta completa no jardim?",
    n+unit,[n-2,n+2,w+h,n+1,n-1].map(k=>k+unit),`Retângulo com ${h} linhas e ${w} colunas de quadrados iguais.`,art);
}

// Per-visit successes give feedback on the chart without granting official progress.
class StagePractice {
  constructor(worlds,land,visitMoon){
    this.worlds=worlds;this.lastPlanet=0;this.completed=new Set();
    this.land=land;this.visitMoon=visitMoon;
    this.targets=worlds.flatMap((w,world)=>w.moons.map((satellite,index)=>{
      const button=document.createElement("button");
      button.type="button";button.className="moon-extra";button.hidden=true;
      button.title="Lua "+(index+1)+" · "+satellite.label;
      button.setAttribute("aria-label",button.title);
      const item={world,index,satellite,button,label:satellite.label,id:satellite.id};
      button.addEventListener("click",()=>visitMoon(item));
      byId("universo").append(button);
      return item;
    }));
    const dialog=byId("treino");
    byId("treino-fechar").addEventListener("click",()=>dialog.close());
    byId("treino-proximo").addEventListener("click",()=>this.advance());
    dialog.addEventListener("close",()=>{
      const finish=this.round?.finish;
      this.round=null;
      finish?.();
    });
  }
  status(index){
    const world=this.worlds[index],sites=[world,...world.moons];
    const count=sites.filter(s=>this.completed.has(s.id)).length;
    if(count===sites.length)return "Treino completo";
    if(!count)return world.final?"6 questões":"Capítulo "+(index+6)+" · 2 luas";
    return count+" de "+sites.length+" treinos";
  }
  showPlanet(index){
    const world=this.worlds[index],list=byId("treinos");
    const link=(site,text,action)=>{
      const button=document.createElement("button");
      button.type="button";
      button.className=site===world?"treino-planeta":"treino-lua";
      const done=this.completed.has(site.id);
      const icon=document.createElement("i");
      icon.setAttribute("aria-hidden","true");
      if(done){icon.textContent="✓";button.classList.add("feito");}
      else icon.innerHTML='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7">'+
        (site===world?'<circle cx="12" cy="12" r="8"/><ellipse cx="12" cy="12" rx="12" ry="3" transform="rotate(-32 12 12)"/>':
          '<path d="M20.4 15.2A9.2 9.2 0 0 1 8.8 3.6a9 9 0 1 0 11.6 11.6Z"/>')+'</svg>';
      button.append(icon,text);
      const arrow=document.createElementNS("http://www.w3.org/2000/svg","svg");
      arrow.setAttribute("aria-hidden","true");
      arrow.innerHTML='<use href="#ir-icon"></use>';button.append(arrow);
      button.setAttribute("aria-label",(done?"Treino concluído. Repetir ":"Treinar ")+(site===world?"no planeta. ":"na lua. ")+text);
      button.addEventListener("click",action);
      return button;
    };
    const moons=this.targets.filter(t=>t.world===index);
    list.replaceChildren(link(world,world.topic,this.land),
      ...moons.map(t=>link(t.satellite,t.label,()=>this.visitMoon(t))));
    const caption=document.createElement("p");
    caption.textContent="Treino sem pontos · "+this.completed.size+" de 10 nesta visita";
    list.append(caption);
  }
  open(site,finish){
    if(this.round)return;
    this.round={site,finish,items:practiceRound(site,this.worlds),step:0,answered:false};
    byId("treino-titulo").textContent=site.nome||site.label;
    byId("treino").showModal();
    this.present();
  }
  present(){
    const r=this.round,q=r.items[r.step];
    r.selected=null;r.answered=false;
    byId("treino-passo").textContent="Questão "+(r.step+1)+" de "+r.items.length;
    byId("treino-pergunta").textContent=q.prompt;
    byId("treino-arte").innerHTML='<svg viewBox="0 0 420 134" role="img">'+q.art+'</svg>';
    byId("treino-arte").firstElementChild.setAttribute("aria-label",q.alt);
    const answers=byId("treino-respostas");
    const next=byId("treino-proximo");
    next.disabled=true;next.textContent="Confirmar";
    byId("treino-retorno").textContent="";
    answers.replaceChildren(...q.choices.map((value,i)=>{
      const button=document.createElement("button");button.type="button";
      button.setAttribute("aria-pressed","false");
      button.textContent=value;
      button.addEventListener("click",()=>{
        if(r.answered)return;
        r.selected=i;
        for(const b of answers.children)b.setAttribute("aria-pressed",String(b===button));
        next.disabled=false;
      });
      return button;
    }));
    byId("treino-pergunta").focus({preventScroll:true});
    byId("treino").scrollTop=0;
  }
  advance(){
    const r=this.round;
    if(!r||r.selected===null)return;
    const next=byId("treino-proximo"),last=r.step===r.items.length-1;
    if(r.answered){
      if(r.right&&last){byId("treino").close();return;}
      if(r.right)r.step++;
      this.present();return;
    }
    const q=r.items[r.step],answers=byId("treino-respostas");
    r.answered=true;r.right=q.choices[r.selected]===q.answer;
    for(const b of answers.children)b.disabled=true;
    answers.children[r.selected].classList.add(r.right?"acerto":"erro");
    if(r.right&&last)this.completed.add(r.site.id);
    byId("treino-retorno").textContent=r.right?(last?"Treino concluído!":"Você acertou!"):"Quase! Tente de novo.";
    next.textContent=r.right?(last?"Voltar ao planeta":"Próxima"):"Tentar de novo";
    next.focus({preventScroll:true});
  }
}
