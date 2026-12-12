'use strict';

// Keep the same bank and IDs across deployments and saved attempts.
function mapBank(){
  let seed=301622;
  const int=n=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return Math.floor(seed*n/4294967296);};
  const range=n=>Array.from({length:n},(_,i)=>i);
  const mix=list=>{
    const a=[...list];
    for(let i=a.length-1;i>0;i--){const j=int(i+1);[a[i],a[j]]=[a[j],a[i]];}
    return a;
  };
  const pick=list=>list[int(list.length)];
  const questions=[],letters='ABCDEFGH';
  const coord=(x,y)=>letters[x]+(y+1);
  const coords=(w,h)=>range(w*h).map(i=>coord(i%w,Math.floor(i/w)));
  const read=s=>[letters.indexOf(s[0]),Number(s[1])-1];
  const absolute=['para cima','para a direita','para baixo','para a esquerda'];
  const vec=[[0,1],[1,0],[0,-1],[-1,0]];
  const move=(p,d,n=1)=>[p[0]+vec[d][0]*n,p[1]+vec[d][1]*n];
  const inside=([x,y],w,h)=>x>=0&&x<w&&y>=0&&y<h;
  const step=n=>n===1?'1 casa':n+' casas';
  const walk=(n,d)=>step(n)+' '+absolute[d];
  const names=['Nina','Beto','Lia','Caio','Yara','Davi','Malu','Noé','Bia','Léo','Iara','João','Clara','Hugo','Eva','Raul','Luna','Rui','Ana','Tom'];
  const icons={sol:'o Sol',lua:'a Lua',estrela:'a estrela',planeta:'o planeta com anel',robo:'o robô',bandeira:'a bandeira',cristal:'o cristal',casa:'a casa',arvore:'a árvore',flor:'a flor',bola:'a bola',barco:'o barco',coracao:'o coração',chave:'a chave',presente:'o presente',livro:'o livro'};
  const symbols=Object.keys(icons);
  const noun=k=>icons[k].slice(2),gen=k=>'d'+icons[k];
  const cap=s=>s[0].toUpperCase()+s.slice(1);
  const label=k=>cap(noun(k));
  const descriptions=k=>icons[k]||({pedra:'uma rocha',start:'a partida'})[k]||
    (k.startsWith('piloto')?'a seta de partida apontando '+absolute[+k[6]]:k);
  const others=(good,values)=>mix([...new Set(values.filter(x=>x!==good))]).slice(0,3);
  const near=(at,w,h)=>{
    const [x,y]=read(at),dist=t=>Math.abs(read(t)[0]-x)+Math.abs(read(t)[1]-y);
    return mix(coords(w,h).filter(t=>t!==at)).sort((a,b)=>dist(a)-dist(b)).slice(0,3);
  };
  const grid=(w,h,cells,desc=descriptions)=>({model:'grid',w,h,cells,
    alt:`Malha de ${w} colunas e ${h} linhas, numeradas de baixo para cima. `+
      cells.map(({at,icon})=>at+', '+desc(icon)).join('. ')+'.'});
  const dedup=new Set(),keySlots=range(15).map(()=>mix(range(20).map(n=>n%4)));
  function add(position,v,skill,prompt,art,answer,wrong,explanation){
    const answerText=String(answer),options=mix(wrong.map(String));
    if(options.length!==3||new Set([...options,answerText]).size!==4)throw Error('Opções repetidas '+position+' '+v);
    const a=keySlots[position-1][v];
    options.splice(a,0,answerText);
    const id=`mapas-p${position}-v${v+1}`;
    if(dedup.has(prompt))throw Error('Enunciado repetido '+id+': '+prompt);
    dedup.add(prompt);
    questions.push({id,version:'v1',position,difficulty:position<=5?'easy':position<=10?'medium':'hard',skill,prompt,
      art:{type:'mapas',...art},choices:options.map((text,n)=>({id:'c'+n,text})),answerId:'c'+a,explanation});
  }
  const street=houses=>({model:'street',houses,alt:'Rua horizontal. Da esquerda para a direita, casas '+houses.slice(0,4).join(', ')+' na fileira de cima e '+houses.slice(4).join(', ')+' na de baixo.'});
  const home=n=>'Casa '+n;
  const relative=['logo acima','imediatamente à direita','logo abaixo','imediatamente à esquerda'];
  const used=new Set();
  function uniqueStreet(){
    let houses;
    do{houses=mix(range(8).map(n=>n+1));}while(used.has(houses.join()));
    used.add(houses.join());return houses;
  }

  for(const v of range(20)){
    const d=v%4;
    const n=pick(range(12).filter(i=>inside(move([i%4,2-Math.floor(i/4)],d),4,3))),m=n+[-4,1,4,-1][d];
    const keys=mix(symbols).slice(0,12),key=keys[n];
    if(v>=12){
      const rooms=['a sala','a cozinha','o quarto','o banheiro','a varanda','o escritório'];
      const orderedRooms=mix(rooms);
      const indexes=range(6).filter(i=>inside(move([i%3,1-Math.floor(i/3)],d),3,2));
      const start=pick(indexes),dest=start+[-3,1,3,-1][d];
      const art={model:'plan',rooms:orderedRooms,alt:'Planta vista de cima. Da esquerda para a direita, '+orderedRooms.slice(0,3).join(', ')+' na fileira superior e '+orderedRooms.slice(3).join(', ')+' na inferior.'};
      const answer=orderedRooms[dest],title=s=>cap(s.slice(2));
      const query=`Na planta da casa de ${names[v]}, qual ambiente fica ${relative[d]} d${orderedRooms[start]} no desenho?`;
      const opts=others(answer,orderedRooms.filter(k=>k!==orderedRooms[start]));
      add(1,v,'posicao-relativa',query,art,title(answer),opts.map(title),`${cap(answer)} fica ${relative[d]} d${orderedRooms[start]} na planta.`);
      continue;
    }
    const query=[
      `Qual figura está ${relative[d]} ${gen(key)}?`,
      `Na estante, qual figura está ${relative[d]} ${gen(key)}?`,
      `Na coleção de ${names[v]}, que figura aparece ${relative[d]} ${gen(key)}?`
    ][Math.floor(v/4)];
    const art={model:'shelf',keys,alt:'Estante de cima para baixo. '+range(3).map(j=>keys.slice(4*j,4*j+4).map(noun).join(', ')).join('. ')+'.'};
    add(1,v,'posicao-relativa',query,art,label(keys[m]),others(keys[m],keys.filter(k=>k!==key)).map(label),
      `A figura ${relative[d]} ${gen(key)} é ${icons[keys[m]]}.`);
  }
  for(const v of range(20)){
    const houses=uniqueStreet(),op=v%5;
    const ref=4*int(2)+(op===1?int(3):op===2?1+int(3):op===3?int(2):int(4));
    const x=houses[ref],y=houses[ref+2],target=[ref^4,ref+1,ref-1,ref+1,ref^4][op];
    const prompt=[
      `${names[v]} mora na casa ${x}. Qual casa fica em frente à sua, do outro lado da rua?`,
      `Na rua de ${names[v]}, qual é a casa vizinha logo à direita da casa ${x} no desenho?`,
      `A encomenda de ${names[v]} vai para a casa vizinha logo à esquerda da casa ${x} no desenho. Qual é o número dela?`,
      `${names[v]} mora entre as casas ${x} e ${y} na mesma calçada. Em qual casa?`,
      `Saindo da casa ${x}, ${names[v]} atravessa a rua em linha reta. A qual casa chega?`
    ][op];
    const a=houses[target];
    add(2,v,'casas-e-referencias',prompt,street(houses),home(a),others(a,houses.filter(n=>n!==x&&(op!==3||n!==y))).map(home),
      [0,4].includes(op)?`As casas ${x} e ${a} ocupam a mesma coluna, em lados opostos da rua.`:
      op===3?`Na mesma fileira, a ordem é ${x}, ${a}, ${y}.`:`A partir da casa ${x}, conte uma casa para a ${op===1?'direita':'esquerda'}. É a de número ${a}.`);
  }
  const signs=['seguir em frente','virar à direita','virar à esquerda','seguir em frente ou virar à direita','seguir em frente ou virar à esquerda','não virar à direita','não virar à esquerda','não seguir em frente'];
  const arrows=['uma seta reta','uma seta que vira à direita','uma seta que vira à esquerda','duas setas, uma para a frente e outra à direita','duas setas, uma para a frente e outra à esquerda','uma seta para a direita cortada por uma faixa vermelha','uma seta para a esquerda cortada por uma faixa vermelha','uma seta para a frente cortada por uma faixa vermelha'];
  const signTasks=[
    'Qual placa tem uma única seta mandando seguir em frente?',
    'Qual placa manda virar à direita, sem oferecer outra opção?',
    'Qual placa orienta o motorista a virar somente à esquerda?',
    'Em qual placa há duas opções de caminho, em frente e à direita?',
    'Qual placa permite escolher entre seguir em frente e virar à esquerda?',
    'Qual placa proíbe a conversão à direita?',
    'Qual placa indica que é proibido virar à esquerda?',
    'Em qual placa a faixa vermelha impede seguir em frente?',
    'Para chegar à praça, o ônibus deve ir reto. Qual placa mostra apenas esse comando?',
    'Uma placa manda dobrar a esquina para a direita. Qual é ela?',
    'O ciclista deve fazer uma curva à esquerda. Qual placa dá só essa ordem?',
    'Duas rotas estão liberadas, uma reta e outra à direita. Qual placa mostra as duas?',
    'Dois caminhos levam à estação, um reto e outro à esquerda. Qual placa indica os dois?',
    'A rua da direita está fechada. Qual placa proíbe virar para esse lado?',
    'A rua à esquerda está em obras. Que placa proíbe entrar nela?',
    'Uma obra bloqueia o caminho reto. Qual placa proíbe seguir em frente?',
    'Qual placa mostra uma curva à direita sem faixa de proibição e sem outra seta?',
    'Qual placa mostra uma curva à esquerda sem faixa de proibição e sem outra seta?',
    'O motorista não pode fazer a curva à direita. Que placa mostra essa proibição?',
    'No cruzamento, virar à esquerda é proibido. Qual placa informa essa regra?'
  ];
  for(const v of range(20)){
    const a=v<16?v%8:[1,2,5,6][v-16];
    let panel;
    do{panel=mix([a,...others(a,range(8))]);}while(used.has(panel.join()));used.add(panel.join());
    const art={model:'signs',panel,alt:panel.map((s,i)=>`Placa ${i+1} com ${arrows[s]}.`).join(' ')};
    const answers=range(4).map(i=>'Placa '+(i+1)),ans=answers[panel.indexOf(a)];
    add(3,v,'sinalizacao',signTasks[v],art,ans,answers.filter(t=>t!==ans),`A ${ans.toLowerCase()} mostra ${arrows[a]}. A orientação é ${signs[a]}.`);
  }
  const ordered=mix(coords(5,4));
  for(const v of range(20)){
    const at=ordered[v],keys=mix(symbols).slice(0,6),ref=keys[0];
    const cells=mix([at,...mix(coords(5,4).filter(c=>c!==at)).slice(0,5)].map((c,j)=>({at:c,icon:keys[j]})));
    const which=v%2;
    const query=which?`Qual figura ocupa o quadradinho ${at} no mapa de ${names[v]}?`:
      `${names[v]} quer registrar onde está ${icons[ref]}. Qual é o código desse quadradinho?`;
    add(4,v,'leitura-de-coordenadas',query,grid(5,4,cells),which?label(ref):at,which?others(ref,keys).map(label):near(at,5,4),
      `A coluna ${at[0]} encontra a linha ${at[1]} em ${at}. Ali está ${icons[ref]}.`);
  }

  // Each route is made of unit steps. Consecutive steps form a straight leg.
  function route(lengths,w=6,h=5){
    for(;;){
      let p=read(pick(coords(w,h))),d=int(4);
      const path=[coord(...p)],stops=[path[0]],dirs=[],turns=[];
      for(let i=0;i<lengths.length;i++){
        if(i){const side=pick([1,3]);turns.push(side===1?'direita':'esquerda');d=(d+side)%4;}
        dirs.push(d);
        for(let j=0;j<lengths[i];j++){
          p=move(p,d);
          if(!inside(p,w,h)||path.includes(coord(...p)))break;
          path.push(coord(...p));
        }
        stops.push(path.at(-1));
      }
      const k=path.join();
      if(path.length===1+lengths.reduce((a,b)=>a+b)&&!used.has(k)){
        used.add(k);return {path,stops,dirs,turns};
      }
    }
  }
  const words=a=>a.slice(0,-1).join(', ')+' e '+a.at(-1);
  const role=(path,icon)=>({at:path,icon});
  const place=(at,k)=>`Em ${at} está ${icons[k]}.`;
  for(const v of range(20)){
    const lens=range(2+v%3).map(()=>1+int(2)),{path,stops,dirs}=route(lens);
    const a=path.length-1,flip=v%4===3;
    const art={...grid(6,5,[role(path[0],'start'),role(path.at(-1),'bandeira')]),path};
    art.alt+=' A linha passa, em ordem, por '+path.join(', ')+'.';
    const query=[
      `${names[v]} sai do ponto azul e segue a linha até a bandeira. Cada passo leva à casa vizinha. Quantos passos são?`,
      `Cada trecho entre dois centros de casas vizinhas vale 1 passo. Quantos passos ${names[v]} dá do ponto azul até a bandeira pela linha?`,
      `No caminho marcado, ${names[v]} conta 1 passo sempre que entra em outra casa. Sem contar a partida, quantos passos dá até a bandeira?`,
      `${names[v]} percorre a linha do ponto azul até a bandeira. Para que lado dá o último passo no desenho?`
    ][v%4];
    const ans=absolute[dirs.at(-1)],steps=n=>n===1?'1 passo':n+' passos';
    add(5,v,'leitura-de-trilhas',query,art,flip?cap(ans):steps(a),flip?others(ans,absolute).map(cap):[a-1,a+1,a+2].map(steps),
      flip?`O último trecho vai de ${stops.at(-2)} até ${stops.at(-1)}, ${ans}.`:
      `Conte as mudanças de casa em cada trecho. São ${lens.join(' + ')} = ${a} passos.`);
  }
  for(const v of range(20)){
    const lens=range(2+v%2).map(()=>1+int(3));
    const {stops,dirs}=route(lens),a=stops.at(-1),ref=symbols[v%symbols.length];
    const instructions=words(lens.map((n,i)=>walk(n,dirs[i])));
    const query=[
      `${names[v]} parte da casa onde está ${icons[ref]}. Avança ${instructions}. Em que casa termina?`,
      `Comece na casa ${gen(ref)}. Para seguir a rota de ${names[v]}, ande ${instructions}. Qual é a casa de chegada?`,
      `No jogo de ${names[v]}, mova ${icons[ref]} ${instructions}. Em que casa a figura vai parar?`,
      `A trilha de ${names[v]} começa onde está ${icons[ref]}. Siga ${instructions}. Em qual quadradinho você chega?`
    ][v%4];
    const extra=mix(coords(6,5).filter(t=>!stops.includes(t))).slice(0,2);
    const art=grid(6,5,[role(stops[0],ref),...others(ref,symbols).slice(0,2).map((k,i)=>role(extra[i],k))]);
    add(6,v,'deslocamento-na-malha',query,art,a,near(a,6,5),`As casas no início e no fim de cada trecho são ${words(stops)}. O destino é ${a}.`);
  }
  for(const v of range(20)){
    const lens=v<10?[1+int(2),2+int(2)]:[1+int(2),1+int(2),1+int(2)];
    const {stops,dirs,turns}=route(lens),a=stops.at(-1);
    const art=grid(6,5,[role(stops[0],'piloto'+dirs[0])]);
    const turn=turns.map((s,i)=>`vire à ${s} e avance ${step(lens[i+1])}`);
    const query=`${names[v]} guia o robô. Siga ${step(lens[0])} no sentido da seta, ${turn.join('. Depois, ')}. Em que casa o robô para?`;
    add(7,v,'giros-e-orientacao',query,art,a,near(a,6,5),`O robô segue ${words(dirs.map(d=>absolute[d]))}. Os pontos da rota são ${words(stops)}.`);
  }
  for(const v of range(20)){
    const lens=[1+int(3),1+int(2),1+int(2)],{path,stops,dirs}=route(lens);
    const keys=mix(symbols).slice(0,6);
    const points=[...stops,...mix(coords(6,5).filter(c=>!path.includes(c))).slice(0,2)];
    const art=grid(6,5,mix(keys.map((k,i)=>role(points[i],k))));
    const part=v%3;
    const query=[
      `${names[v]} sai de onde está ${icons[keys[0]]}. Anda ${walk(lens[0],dirs[0])} e ${walk(lens[1],dirs[1])}. Qual figura encontra ao parar?`,
      `Partindo de onde está ${icons[keys[1]]}, siga ${walk(lens[1],dirs[1])}. Depois, ande ${walk(lens[2],dirs[2])}. Que figura marca o destino de ${names[v]}?`,
      `${names[v]} chegou à casa ${gen(keys[2])} depois de andar ${walk(lens[0],dirs[0])} e ${walk(lens[1],dirs[1])}. Em qual figura começou?`
    ][part];
    const [i,j]=part===1?[1,3]:[0,2],target=part===2?0:j;
    add(8,v,'trajetos-e-pontos-de-referencia',query,art,label(keys[target]),others(keys[target],keys.filter((k,n)=>n!==(part===2?j:i))).map(label),
      `O percurso passa por ${words(stops.slice(i,j+1))}. ${place(points[target],keys[target])}`);
  }

  const motifs=[
    ['casa','00100/01110/11111/11011/11011'],['coração','01010/11111/11111/01110/00100'],
    ['barco','00100/00110/00111/11111/01110'],['árvore','00100/01110/11111/00100/00100'],
    ['seta','00100/00010/11111/00010/00100'],['guarda-chuva','01110/11111/00100/10100/11100'],
    ['coroa','10101/11111/01110/01110/00000'],['xícara','01000/11110/11101/11110/00000'],
    ['bandeira','11111/11110/10000/10000/10000'],['flor','00100/01110/00100/10100/01100'],
    ['vela','00100/00100/01110/01110/01110'],['ponte','01110/11011/10001/10001/10001'],
    ['cruz','00100/00100/11111/00100/00100'],['letra Z','11111/00010/00100/01000/11111'],
    ['escada','00001/00011/00111/01111/11111'],['ampulheta','11111/01010/00100/01010/11111'],
    ['laço','10001/11011/11111/11011/10001'],['letra F','11111/10000/11110/10000/10000'],
    ['borboleta','11011/11111/00100/01110/01010'],['raio','00011/00110/01110/01100/11000']
  ].map(([name,s])=>[name,s.replaceAll('/','')]);
  const value=i=>coord(i%5,4-Math.floor(i/5));
  const filled=(mask,b='1')=>range(25).filter(i=>mask[i]===b);
  const describe=mask=>filled(mask).map(value).join(', ');
  const toggle=(mask,i)=>mask.slice(0,i)+(mask[i]==='1'?'0':'1')+mask.slice(i+1);
  const variants=['Figura 1','Figura 2','Figura 3','Figura 4'];
  for(const v of range(20)){
    const [name,mask]=motifs[v];
    const [x,y]=mix(filled(mask)),z=pick(filled(mask,'0'));
    const options=mix([mask,toggle(mask,x),toggle(mask,z),toggle(toggle(mask,x),y)]);
    const art={model:'copies',mask,options,hue:v%4,alt:'Modelo com tinta em '+describe(mask)+'. '+options.map((s,j)=>`Figura ${j+1} com tinta em ${describe(s)}.`).join(' ')+' As colunas vão de A a E, e as linhas de 1 a 5, de baixo para cima.'};
    const a=variants[options.indexOf(mask)];
    const query=[
      `Qual figura reproduz o desenho de ${name} do modelo sem mudar a forma nem o tamanho?`,
      `${names[v]} copiou o desenho de ${name} em outra malha. Em qual figura pintou exatamente os mesmos quadradinhos?`,
      `Imagine recortar a parte pintada do modelo de ${name}. Qual figura ela cobre sem faltar nem sobrar nenhuma parte?`,
      `Qual figura é congruente ao modelo de ${name}, ou seja, tem a mesma forma e o mesmo tamanho?`
    ][v%4];
    add(9,v,'congruencia',query,art,a,variants.filter(t=>t!==a),`A ${a.toLowerCase()} repete os ${filled(mask).length} quadradinhos nas mesmas posições do modelo.`);
  }
  const scaleLabels=['Ampliação','Redução','Cópia do mesmo tamanho','Desenho alterado'];
  function pair(first,second,sizes,hue,axes){
    return {model:'pair',first,second,sizes,hue,axes,alt:
      `Duas malhas de 5 por 5. As colunas vão de A a E. As linhas vão de 1 a 5, de baixo para cima. Cada quadradinho da malha A tem lado de ${sizes[0]} unidades, e da B, ${sizes[1]}. Em A estão pintados ${describe(first)}. Em B, ${describe(second)}.`};
  }
  const mixes=mix(range(20).map(i=>i%4));
  for(const v of range(20)){
    const [name,mask]=motifs[(v*7+2)%20],a=mixes[v];
    const sizes=[[16,26],[26,16],[22,22],[22,22]][a];
    const i=pick(filled(mask)),second=a===3?toggle(mask,i):mask;
    const query=[
      `Compare o desenho de ${name} em A com o de B. O que ${names[v]} fez ao passar de A para B?`,
      `O modelo de ${name} está em A. Como você classifica a versão B? Se faltou uma parte, escolha “Desenho alterado”.`,
      `${names[v]} fez o desenho de ${name} em duas malhas. Qual opção descreve o que mudou ou se manteve de A para B?`,
      `Observe a forma e o tamanho do desenho de ${name} em A. Que tipo de cópia aparece em B?`
    ][v%4];
    const ans=scaleLabels[a];
    add(10,v,'ampliacao-e-reducao',query,pair(mask,second,sizes,v%4,false),ans,scaleLabels.filter(s=>s!==ans),
      a===3?'Em B falta um quadradinho pintado. A forma mudou.':`Os quadradinhos pintados estão nas mesmas posições. Em B, eles ${['são maiores','são menores','têm o mesmo tamanho'][a]}.`);
  }
  for(const v of range(20)){
    const houses=uniqueStreet(),d=pick([-1,1]),side=n=>n>0?'direita':'esquerda';
    const ref=int(2)*4+(d>0?0:3),homeAt=i=>houses[ref+d*i],across=i=>houses[(ref+d*i)^4];
    const op=v%5;
    const [query,chain]=[
      [`${names[v]} mora em frente à casa que fica entre as casas ${homeAt(0)} e ${homeAt(2)} na mesma calçada. Qual é a casa de ${names[v]}?`,[homeAt(1),across(1)]],
      [`Da casa ${homeAt(0)}, ${names[v]} atravessa a rua em linha reta e segue duas casas para a ${side(d)} no desenho. Em que casa para?`,[homeAt(0),across(0),across(1),across(2)]],
      [`${names[v]} sai da casa ${homeAt(0)}, anda uma casa para a ${side(d)} no desenho, atravessa a rua em linha reta e segue mais uma casa para a ${side(d)}. Aonde chega?`,[homeAt(0),homeAt(1),across(1),across(2)]],
      [`A casa de ${names[v]} fica entre duas vizinhas na mesma calçada. Uma delas está em frente à casa ${homeAt(1)}. A outra está em frente à casa ${homeAt(3)}. Onde mora ${names[v]}?`,[across(1),across(2),across(3)]],
      [`Da casa ${homeAt(3)}, ${names[v]} seguiu três casas para a ${side(-d)} no desenho. Qual casa fica bem em frente ao local de chegada?`,[homeAt(3),homeAt(2),homeAt(1),homeAt(0),across(0)]]
    ][op];
    const a=op===3?chain[1]:chain.at(-1);
    add(11,v,'pistas-de-vizinhanca',query,street(houses),home(a),others(a,houses).map(home),
      op===3?`No outro lado da rua, a casa ${a} fica entre as casas ${chain[0]} e ${chain[2]}.`:
      op===0?`A casa do meio é a ${chain[0]}. Bem em frente fica a ${a}.`:`Siga a sequência de casas ${chain.join(' → ')}.`);
  }

  // Intersections on the robot's map are connected only to the right or upwards.
  const count=(w,h,blocked)=>{
    const memo=new Map();
    function paths(x,y){
      const here=coord(x,y);
      if(x===w&&y===h)return 1;
      if(!memo.has(here))memo.set(here,[[x+1,y],[x,y+1]].reduce((sum,[i,j])=>
        i>w||j>h||blocked.includes(here+coord(i,j))?sum:sum+paths(i,j),0));
      return memo.get(here);
    }
    return [paths(1,0),paths(0,1)];
  };
  for(const v of range(20)){
    const [w,h]=[[2,2],[3,2],[2,3],[3,3],[4,2]][v%5];
    const edges=coords(w+1,h+1).filter(t=>t!=='A1').flatMap(t=>[0,1].map(d=>move(read(t),d))
      .filter(p=>inside(p,w+1,h+1)).map(p=>t+coord(...p)));
    let blocked,a,b;
    do{
      blocked=mix(edges).slice(0,1+Math.floor(v/7)).sort();
      [a,b]=count(w,h,blocked);
    }while(!a||!b||a+b>12||used.has(w+'x'+h+blocked.join()));
    used.add(w+'x'+h+blocked.join());
    const art={model:'paths',w,h,blocked,alt:`Rede de ${w+1} colunas e ${h+1} linhas de pontos. Colunas a partir de A, linhas numeradas de baixo para cima. Partida em A1 e bandeira em ${coord(w,h)}. Trechos fechados entre ${wordsOrOne(blocked.map(e=>e.slice(0,2)+' e '+e.slice(2)))}.`};
    const query=[
      `O robô de ${names[v]} só anda para cima ou para a direita pelas linhas. O X vermelho fecha o trecho. Quantos caminhos diferentes levam à bandeira?`,
      `${names[v]} programa o robô para ir até a bandeira. Ele só vai para a direita ou para cima. Sem passar pelos trechos com X, quantos caminhos pode fazer?`,
      `Para chegar à bandeira, o robô de ${names[v]} usa apenas trechos livres para cima ou para a direita. Quantas rotas diferentes existem? Cada X marca um bloqueio.`
    ][Math.floor(v/7)];
    const n=a+b;
    add(12,v,'contagem-de-caminhos',query,art,n,[n-1,n+1,n+2],
      `Começando para a direita, há ${a} ${a===1?'rota':'rotas'}. Começando para cima, há ${b}. Ao todo, ${a} + ${b} = ${n}.`);
  }
  function wordsOrOne(a){return a.length===1?a[0]:words(a);}
  const forms={circuloAz:'o círculo azul',circuloVm:'o círculo vermelho',quadradoAz:'o quadrado azul',quadradoAm:'o quadrado amarelo',trianguloAm:'o triângulo amarelo',trianguloVm:'o triângulo vermelho'};
  Object.assign(icons,forms);
  for(const v of range(20)){
    const d=v%4,delta=1+int(2),w=6,h=5;
    const cross=pick(coords(w,h).filter(s=>inside(move(read(s),d,delta),w,h)));
    const ans=coord(...move(read(cross),d,delta));
    const othersAt=coords(w,h).filter(t=>t!==ans&&t!==cross);
    const p=pick(othersAt.filter(t=>t[0]===cross[0])),q=pick(othersAt.filter(t=>t[1]===cross[1]));
    const f=mix(othersAt.filter(t=>t!==p&&t!==q)).slice(0,4),keys=mix(v%2?Object.keys(forms):symbols);
    const art=grid(w,h,mix([p,q,...f].map((t,i)=>role(t,keys[i]))));
    const col=`a coluna ${gen(keys[0])}`,row=`a linha ${gen(keys[1])}`;
    const prompt=[
      `Cruze ${col} com ${row}. Desse ponto, ande ${walk(delta,d)}. Onde está o tesouro de ${names[v]}?`,
      `${names[v]} marcou a casa onde ${row} encontra ${col}. Depois, moveu a marca ${walk(delta,d)}. Qual é a nova casa?`,
      `No mapa de ${names[v]}, encontre o ponto que está na mesma linha ${gen(keys[1])} e na mesma coluna ${gen(keys[0])}. Ande ${walk(delta,d)}. Onde você chegou?`,
      `Para achar a senha de ${names[v]}, comece no encontro entre ${col} e ${row}. Siga ${walk(delta,d)}. Qual é a coordenada final?`
    ][v%4];
    add(13,v,'cruzamento-de-pistas',prompt,art,ans,[cross,...near(ans,w,h).filter(t=>t!==cross).slice(0,2)],
      `A coluna ${p[0]} e a linha ${q[1]} se cruzam em ${cross}. Ao andar ${walk(delta,d)}, você chega a ${ans}.`);
  }
  const glyphs=['↑','→','↓','←'];
  for(const v of range(20)){
    const dx=v%2?3:2,dy=v%3?2:3,u=v%4<2?0:2,r=v%2?1:3;
    const w=5,h=5;
    let cells,ans,wrong,start,goal,rocks;
    for(;;){
      const p=[int(w-dx)+(r===3?dx:0),int(h-dy)+(u===2?dy:0)];
      start=coord(...p);goal=coord(...move(move(p,u,dy),r,dx));
      const paths=[];
      function expand(here,i,j,dirs,via){
        if(!i&&!j){paths.push({dirs,via});return;}
        for(const d of [r,u]){
          if((d===r&&!i)||(d===u&&!j))continue;
          const next=move(here,d);
          expand(next,i-(d===r?1:0),j-(d===u?1:0),[...dirs,d],[...via,coord(...next)]);
        }
      }
      expand(p,dx,dy,[],[]);
      const all=[...new Set(paths.flatMap(t=>t.via))].filter(t=>t!==goal);
      rocks=mix(all).slice(0,2+v%2);
      const k=[start,goal,...rocks.slice().sort()].join();
      const hits=t=>t.via.some(s=>rocks.includes(s));
      const good=paths.filter(t=>!hits(t)),bad=paths.filter(hits);
      if(!good.length||bad.length<3||used.has(k))continue;
      used.add(k);ans=pick(good);wrong=mix(bad).slice(0,3);
      cells=[role(start,'robo'),role(goal,'bandeira'),...rocks.map(t=>role(t,'pedra'))];break;
    }
    const show=t=>t.dirs.map(d=>glyphs[d]).join(' ');
    const query=[
      `Cada seta move o robô de ${names[v]} uma casa no desenho. Qual sequência o leva até a bandeira sem passar por uma rocha?`,
      `${names[v]} quer chegar à bandeira. Leia as setas da esquerda para a direita e mova o robô uma casa por seta. Qual rota evita todas as rochas?`,
      `As rochas bloqueiam algumas casas no mapa de ${names[v]}. Partindo do robô, avance uma casa por seta. Qual sequência chega à bandeira sem bater?`
    ][v%3];
    add(14,v,'programacao-de-rotas',query,grid(w,h,cells),show(ans),wrong.map(show),
      `A rota livre passa por ${[start,...ans.via].join(' → ')}. Nenhuma dessas casas contém uma rocha.`);
  }
  const spots=mix(coords(5,5));
  for(const v of range(20)){
    const [name,mask]=motifs[(v*9+3)%20];
    const big=v%4<2,sizes=big?[18,28]:[28,18],spot=spots[v];
    const i=read(spot)[0]+5*(4-read(spot)[1]);
    const second=toggle(mask,i),paint=mask[i]==='1';
    const art=pair(mask,second,sizes,(v+1)%4,true);
    const answer=(enlarge,c)=>(enlarge?'Ampliação':'Redução')+ ' · '+c;
    const other=pick(near(spot,5,5));
    const query=[
      `Na cópia do desenho de ${name}, um quadradinho de B ficou diferente. Para corrigir B, indique a mudança de tamanho de A para B e a casa que precisa de ajuste.`,
      `${names[v]} copiou o desenho de ${name} da malha A para B e errou uma casa. Qual é o tipo de cópia que tentou fazer e onde está o erro em B?`,
      `Compare o desenho de ${name} em A e B. B deveria ter a mesma forma de A. Que mudança de tamanho foi tentada e qual casa de B deve ser corrigida?`,
      `${names[v]} quer repetir em B o desenho de ${name} de A. Indique se a cópia será uma ampliação ou uma redução e em que casa de B é preciso mexer.`
    ][v%4];
    add(15,v,'correcao-de-malhas',query,art,answer(big,spot),[answer(!big,spot),answer(big,other),answer(!big,other)],
      `Os quadradinhos de B são ${big?'maiores':'menores'}. Para manter a forma, é preciso ${paint?'pintar':'apagar a pintura de'} ${spot} em B.`);
  }

  return {version:'mapas-c2-v1',title:'Mapas e figuras',published:true,questions};
}
module.exports=mapBank();
