'use strict';

// The coordinates below are shared by the game and the print edition.
function zenithMapDrawing(art){
  const items=[],ink='#213752',wire='#95aec7',blue='#2166cc',teal='#087f83',white='#ffffff',gold='#ffbb34',coral='#ea514c',
    green='#29a575',purple='#7352d0',pale='#edf5fb',colors=[blue,teal,purple,'#c44832'];
  const r=(x,y,w,h,b,f,s='none',l=0)=>items.push(['r',x,y,w,h,b,f,s,l]);
  const c=(x,y,radius,f,s='none',l=0)=>items.push(['c',x,y,radius,f,s,l]);
  const p=(a,f,s='none',l=0)=>items.push(['p',a,f,s,l]);
  const line=(a,s,l)=>p(a,'none',s,l);
  const t=(x,y,str,size=15,f=ink)=>items.push(['t',x,y,String(str),size,f]);
  const out=(w,h)=>({w,h,items});
  function symbol(k,x,y,u){
    const S=u/40;
    const box=(a,b,w,h,rad,f,s='none',l=0)=>r(x+a*S,y+b*S,w*S,h*S,rad*S,f,s,l*S);
    const dot=(a,b,v,f,s='none',l=0)=>c(x+a*S,y+b*S,v*S,f,s,l*S);
    const shape=(aa,f,s='none',l=0)=>p(aa.map((v,i)=>v*S+(i%2?y:x)),f,s,l*S);
    const draw=(aa,s,l)=>shape(aa,'none',s,l);
    switch(k){
      case 'circuloAz':case 'circuloVm':
        dot(0,0,15,k.endsWith('Az')?blue:coral,ink,1.5);break;
      case 'quadradoAz':case 'quadradoAm':
        box(-14,-14,28,28,0,k.endsWith('Az')?blue:gold,ink,1.5);break;
      case 'trianguloAm':case 'trianguloVm':
        shape([0,-17,17,13,-17,13],k.endsWith('Am')?gold:coral,ink,1.5);break;
      case 'casa':
        box(-14,-4,28,20,2,'#ffdb88',ink,1.6);
        box(-5,2,10,14,1,blue);
        shape([-18,-3,0,-18,18,-3],coral,ink,1.7);break;
      case 'sol':
        for(let i=0;i<8;i++){
          const a=i*Math.PI/4,b=Math.cos(a),d=Math.sin(a);
          draw([b*14,d*14,b*18,d*18],'#e5860d',3.6);
        }
        dot(0,0,10.4,gold,'#d77800',1.8);break;
      case 'estrela':
        shape([0,-18,5,-6,18,-6,8,3,11,16,0,9,-11,16,-8,3,-18,-6,-5,-6],gold,'#b5620d',1.9);break;
      case 'lua':
        shape([4,-17,-5,-16,-12,-11,-16,-4,-16,5,-12,12,-5,16,3,17,11,13,16,6,10,8,4,7,-2,3,-4,-4,-2,-11],purple,ink,1.4);
        dot(10,-8,3.5,gold);break;
      case 'planeta':
        dot(0,0,13,purple,ink,1.5);dot(-5,-5,3,'#bfa9ff');
        draw([-13,-1,-18,4,-19,8,-13,9,0,6,15,0,19,-5,17,-7,13,-7],ink,4.6);
        draw([-13,-1,-18,4,-19,8,-13,9,0,6,15,0,19,-5,17,-7,13,-7],gold,2.8);break;
      case 'robo':
        draw([0,-8,0,-16],ink,2.5);dot(0,-16,3,coral);
        box(-19,-4,38,12,3,'#507493',ink,1.5);
        box(-15,-10,30,26,6,'#58d5e0',ink,1.8);box(-11,-5,22,13,5,ink);
        dot(-5,1,2.7,white);dot(5,1,2.7,white);draw([-4,12,4,12],ink,2);break;
      case 'bandeira':
        shape([-9,-16,16,-16,10,-8,16,1,-9,1],coral,'#a32c34',1.5);draw([-9,-17,-9,15],ink,3);
        draw([-15,15,-3,15],ink,3);dot(-9,-17,2.2,ink);break;
      case 'cristal':
        shape([-18,-5,-10,-14,10,-14,18,-5,0,17],'#49d9eb',ink,1.8);
        shape([-8,-5,0,17,18,-5],blue);draw([-17,-5,17,-5],ink,1.3);draw([-7,-5,0,-14,7,-5,0,15,-7,-5],ink,1.4);break;
      case 'arvore':
        box(-3,4,6,14,1,'#98532a');
        shape([-16,9,-8,-2,-13,-2,0,-19,13,-2,8,-2,16,9],green,'#115948',1.7);
        shape([0,-16,10,-3,6,-3,13,8,0,8],'#0d8266');break;
      case 'flor':
        draw([0,4,0,18],teal,3);shape([0,16,4,9,13,8,9,14],green);
        for(let i=0;i<6;i++)dot(Math.cos(i*1.047)*9,Math.sin(i*1.047)*9-4,6.2,'#e63c79');
        dot(0,-4,6.2,gold,'#a72d56',1);break;
      case 'bola':
        dot(0,0,16.5,'#ff9746',ink,1.7);
        draw([-16,0,16,0],ink,1.8);draw([0,-16,0,16],ink,1.8);
        for(const a of [-1,1])draw([a*10,-12,a*7,-7,a*6,0,a*7,7,a*10,12],ink,1.8);break;
      case 'barco':
        shape([-18,6,18,6,11,15,-11,15],blue,ink,1.6);draw([-2,-17,-2,6],ink,2);
        shape([1,-16,16,2,1,2],coral);shape([-5,-11,-5,2,-16,2],gold);break;
      case 'coracao':
        shape([0,-9,5,-14,11,-14,16,-10,17,-3,14,3,0,16,-14,3,-17,-3,-16,-10,-11,-14,-5,-14],'#f15575','#ac264c',1.6);
        draw([-11,-7,-8,-9],'#ffcedc',2.5);break;
      case 'chave':
        shape([-7,0,8,-14,15,-7,12,-4,8,-8,5,-5,8,-2,5,1,2,-2,-3,4],gold,'#9c550f',1.7);
        dot(-8,8,8.8,gold,'#9c550f',1.7);dot(-8,8,3.6,white,'#9c550f',1);break;
      case 'presente':
        draw([0,-7,-8,-10,-9,-15,-6,-17,0,-9,6,-17,9,-15,8,-10,0,-7],coral,3);
        box(-14,-7,28,23,2,purple,ink,1.6);box(-16,-8,32,7,1,'#9981e0',ink,1.5);box(-3,-8,6,24,0,'#ffcb60');break;
      case 'livro':
        box(-13,-17,26,34,3,teal,ink,1.6);box(-9,9,21,5,1,white);box(-10,-16,3,24,1,'#51cbbb');
        box(-4,-11,13,6,1,'#fff0b6');draw([4,6,4,14],coral,3.5);break;
      case 'start':
        dot(0,0,10.5,blue,white,2);dot(0,0,3.5,white);break;
      case 'pedra':
        shape([-17,5,-12,-9,-4,-15,9,-12,17,-1,14,10,5,15,-11,13],'#6f7b91',ink,1.6);
        shape([-15,5,-11,-8,-4,-13,8,-10,2,-4,-8,0],'#bac4d1');
        shape([-10,11,0,6,7,-2,15,0,12,9,4,13],'#485567');break;
      default:{
        if(!/^piloto[0-3]$/.test(k))throw Error('Símbolo desconhecido');
        const points=[0,-18,15,-2,6,-2,6,15,-6,15,-6,-2,-15,-2];
        for(let j=0;j<+k[6];j++)for(let i=0;i<points.length;i+=2)[points[i],points[i+1]]=[-points[i+1],points[i]];
        shape(points,blue,ink,1.4);
      }
    }
  }

  function axes(x,y,w,h,size,fs=16){
    for(let i=0;i<w;i++)t(x+(i+.5)*size,y+h*size+fs,'ABCDEFGH'[i],fs);
    for(let i=0;i<h;i++)t(x-fs,y+(h-i-.5)*size,i+1,fs);
  }
  function board(x,y,w,h,size,mask='',hue=0){
    r(x,y,w*size,h*size,0,white);
    for(let i=0;i<mask.length;i++)if(mask[i]==='1')r(x+i%w*size,y+Math.floor(i/w)*size,size,size,0,colors[hue]);
    const edge=mask?'#8599b2':wire;
    for(let j=1;j<w;j++)line([x+j*size,y,x+j*size,y+h*size],edge,1);
    for(let j=1;j<h;j++)line([x,y+j*size,x+w*size,y+j*size],edge,1);
    r(x,y,w*size,h*size,0,'none','#4b6886',1.6);
  }
  switch(art.model){
    case 'plan':
      r(5,5,390,214,1,white,ink,3);
      art.rooms.forEach((room,i)=>{
        const x=70+i%3*130,y=47+Math.floor(i/3)*107;
        r(x-63,y-40,126,103,0,['#f6f3ff','#ecf7fc','#fff5df','#ecf6ef','#fff1ef','#f5f6fc'][i]);
        const tile=(a,b,w,h,f)=>r(x+a,y+b,w,h,3,f,ink,1.6);
        if(room==='o quarto'){
          tile(-23,-29,46,58,white);tile(-17,-25,34,12,pale);tile(-23,-9,46,38,'#8bb9e9');
        }else if(room==='o escritório'){
          tile(-40,-25,80,31,'#edc990');tile(-18,-20,36,16,ink);tile(-14,12,28,18,blue);
        }else if(room==='a cozinha'){
          tile(-24,-25,48,50,white);
          for(const a of [-11,11])for(const b of [-12,12])c(x+a,y+b,8,wire,ink,1.7);
        }else if(room==='a sala'){
          tile(-43,-18,86,40,'#9d89df');tile(-31,-8,62,30,'#c4b7ed');line([x,y-8,x,y+21],ink,1.2);
        }else if(room==='o banheiro'){
          r(x-43,y-20,86,40,18,white,ink,2);r(x-37,y-15,74,30,14,'#b6e5ef');c(x-24,y,4,ink);
        }else{
          for(const a of [-25,25]){c(x+a,y,20,'#84d4a5',teal,2);c(x+a-5,y+3,11,green);}
        }
        const txt=room.slice(2);t(x,y+46,txt[0].toUpperCase()+txt.slice(1),16);
      });
      for(const x of [135,265]){
        line([x,5,x,73],ink,3);line([x,99,x,176],ink,3);line([x,202,x,219],ink,3);
      }
      for(const x of [5,135,265]){
        line([x,112,x+51,112],ink,3);line([x+79,112,x+130,112],ink,3);
      }
      line([111,219,132,219],white,5);
      return out(400,224);
    case 'shelf':
      r(4,5,292,206,14,'#dedaf6','#8373bf',2);
      art.keys.forEach((k,i)=>{
        const x=43+i%4*71,y=42+66*Math.floor(i/4);
        r(x-32,y-30,64,60,8,white);symbol(k,x,y,49);
      });
      return out(300,216);
    case 'street':
      r(6,6,396,218,14,'#e3f4ed');r(6,91,396,48,0,'#42546b');
      for(let x=16;x<395;x+=28)line([x,115,x+12,115],white,2.5);
      art.houses.forEach((n,i)=>{
        const x=57+98*(i%4),y=i<4?49:180;
        r(x-6,i<4?80:139,12,12,0,'#becccd');
        r(x-31,y-10,62,42,3,white,ink,1.6);
        p([x-38,y-10,x,y-34,x+38,y-10],colors[(n-1)%4],ink,1.6);
        t(x,y+11,n,25);
        for(const b of [-1,1])r(x+20*b-5,y+4,10,14,1,'#97daf0','#3f7292',1);
      });
      return out(408,230);
    case 'signs':
      art.panel.forEach((n,i)=>{
        const x=56+110*i,y=55,turn=[0,1,-1,1,-1,1,-1,0][n];
        c(x,y,46,white,'#d73340',6);
        if([0,3,4,7].includes(n)){
          line([x,y+27,x,y-15],ink,7);
          p([x-12,y-11,x+12,y-11,x,y-30],ink);
        }
        if(turn){
          const b=y+([3,4].includes(n)?3:-9);
          line([x,y+27,x,b+8,x+5*turn,b,x+18*turn,b],ink,7);
          p([x+13*turn,b-12,x+13*turn,b+12,x+32*turn,b],ink);
        }
        if(n>=5)line([x-32,y-32,x+32,y+32],'#d73340',6);
        t(x,132,'Placa '+(i+1),20);
      });
      return out(442,154);
    case 'grid':{
      const {w,h}=art,sz=42;
      const xy=s=>[32+sz*('ABCDEFGH'.indexOf(s[0])+.5),6+sz*(h-Number(s[1])+.5)];
      board(32,6,w,h,sz);axes(32,6,w,h,sz,17);
      if(art.path){
        line(art.path.flatMap(xy),blue,5);
        for(const at of art.path.slice(1,-1))c(...xy(at),4.8,white,blue,2.3);
        c(...xy(art.path.at(-1)),18,white);
      }
      for(const cell of art.cells)symbol(cell.icon,...xy(cell.at),38);
      return out(40+w*sz,39+h*sz);
    }
    case 'paths':{
      const {w,h,blocked}=art,sz=72;
      const xy=(a,b)=>[34+sz*a,32+sz*(h-b)];
      for(let i=0;i<=w;i++)for(let j=0;j<=h;j++){
        const [x,y]=xy(i,j);
        if(i<w)line([x,y,x+sz,y],blue,5);
        if(j<h)line([x,y,x,y-sz],blue,5);
      }
      for(const s of blocked){
        const [a,b]=xy(s.charCodeAt(0)-65,Number(s[1])-1),[x,y]=xy(s.charCodeAt(2)-65,Number(s[3])-1);
        const m=(a+x)/2,n=(b+y)/2;
        c(m,n,15,white);
        for(const k of [-1,1])line([m-8,n+k*8,m+8,n-k*8],'#d12c39',6);
      }
      for(let i=0;i<=w;i++)for(let j=0;j<=h;j++){
        if((!i&&!j)||(i===w&&j===h)){
          c(...xy(i,j),28,pale,ink,2);symbol(i?'bandeira':'robo',...xy(i,j),48);
        }else c(...xy(i,j),7,white,ink,3);
      }
      return out(68+w*sz,64+h*sz);
    }
    case 'copies':{
      // Identical cell size across the five grids is essential here.
      r(4,7,118,216,14,'#e9edff');
      board(18,60,5,5,18,art.mask,art.hue);t(63,170,'Modelo',16);
      art.options.forEach((mask,i)=>{
        const x=150+i%2*121,y=5+Math.floor(i/2)*119;
        board(x,y,5,5,18,mask,art.hue);t(x+45,y+104,'Figura '+(i+1),15);
      });
      return out(374,239);
    }
    case 'pair':{
      const height=Math.max(...art.sizes)*5,extra=art.axes?29:0;
      [art.first,art.second].forEach((mask,i)=>{
        const s=art.sizes[i],mid=101+i*196,y=38+(height-5*s)/2;
        t(mid,15,'Malha '+(i?'B':'A'),17);
        board(mid-2.5*s,y,5,5,s,mask,art.hue);
        if(art.axes)axes(mid-2.5*s,y,5,5,s,15);
      });
      return out(380,height+49+extra);
    }
    default:throw Error('Ilustração desconhecida');
  }
}

// Images of Brazilian currency from Banco Central do Brasil. Amounts are in centavos.
function realDrawing({rows=[],prices=[],board}){
  const items=[],ink='#14213f',green='#006960',purple='#5945b9';
  const rect=(x,y,w,h,c)=>items.push(['r',x,y,w,h,8,c]);
  const text=(x,y,s,size=15,color=ink)=>items.push(['t',x,y,s,size,color]);
  const price=n=>'R$ '+Math.floor(n/100)+','+String(n%100).padStart(2,'0');
  const w=420,h=rows.length===2?190:prices.length>2?184:152;
  if(!rows.length){
    rect(10,2,400,h-4,'#eef5f8');
    rect(10,2,400,36,ink);
    text(210,20,board==='feira'?'FEIRA  /  PREÇO POR BANDEJA':'CANTINA  /  PREÇO POR UNIDADE',14,'white');
    prices.forEach(({item,cents},i)=>{
      const dy=(h-40)/prices.length,y=38+dy*(i+.5);
      if(i)items.push(['p',[26,y-dy/2,394,y-dy/2],'none','#cbdae8',1]);
      text(128,y,item,17);
      text(318,y,price(cents),17,green);
    });
    return {w,h,items};
  }
  rows.forEach(({label,money},i)=>{
    const pair=rows.length===2,room=pair?306:prices.length?233:404;
    const mid=pair?263:prices.length?120:210;
    const y=pair?48+94*i:89;
    if(pair){
      rect(1,y-42,100,84,i?'#e7f6f1':'#f1edfe');
      text(51,y,label,13,i?green:purple);
    }else text(mid,18,label,16,purple);
    const sizes=money.map(n=>n>100?1.98:({5:.77,10:.72,25:.87,50:.85,100:.96})[n]);
    const gap=6,units=sizes.reduce((a,b)=>a+b,0);
    const scale=Math.min(pair?82:110,(room-gap*(money.length-1))/units);
    let x=mid-(units*scale+gap*(money.length-1))/2;
    money.forEach((n,k)=>{
      const width=scale*sizes[k];
      items.push(['real',x,y-scale/2,width,scale,n]);
      x+=width+gap;
    });
  });
  prices.forEach(({item,cents},i)=>{
    const y=h/2+74*(i-(prices.length-1)/2);
    rect(250,y-34,169,68,'#e8f7f2');
    text(334,y-14,item,14);
    text(334,y+12,price(cents),20,green);
  });
  return {w,h,items};
}

function zenithDrawingSvg(art){
  const {w,h,items}=art.type==="real"?realDrawing(art):art.type==="tempo"?art:art.type==="operacoes"?zenithOpsDrawing(art):zenithMapDrawing(art);
  function svg(tag,attrs){
    const el=document.createElementNS('http://www.w3.org/2000/svg',tag);
    for(const [k,v] of Object.entries(attrs))el.setAttribute(k,String(v));
    return el;
  }
  const root=svg('svg',{viewBox:`0 0 ${w} ${h}`,role:'img','aria-label':art.alt,'stroke-linecap':'round','stroke-linejoin':'round'});
  const pen=(fill,stroke="none",l=0)=>({fill,stroke,'stroke-width':l});
  for(const [kind,x,y,a,b,d,f,s,l] of items){
    if(kind==='real'&&[5,10,25,50,100,200,500,1000,2000,5000,10000,20000].includes(d))
      root.append(svg('image',{x,y,width:a,height:b,href:'assets/real/'+d+'.jpg',preserveAspectRatio:'xMidYMid meet'}));
    if(kind==='r')root.append(svg('rect',{x,y,width:a,height:b,rx:d,...pen(f,s,l)}));
    if(kind==='c')root.append(svg('circle',{cx:x,cy:y,r:a,...pen(b,d,f)}));
    if(kind==='p')root.append(svg(y==='none'?'polyline':'polygon',{points:x.join(' '),...pen(y,a,b)}));
    if(kind==='t'){
      const txt=svg('text',{x,y:y+b*.35,'text-anchor':'middle'});
      txt.style.fontSize=b+'px';txt.style.fontWeight='700';txt.style.fill=d;
      txt.textContent=a;root.append(txt);
    }
  }
  return root;
}
