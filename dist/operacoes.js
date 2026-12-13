'use strict';

// Primitivas vetoriais para as figuras de adição e subtração.
function zenithOpsDrawing(art){
  const items=[],ink='#213752',wire='#95aec7',blue='#2166cc',teal='#087f83',white='#ffffff',gold='#ffbb34',coral='#ea514c',
    green='#29a575',purple='#7352d0',pale='#edf5fb',colors=[blue,teal,purple,'#c44832'];
  const r=(x,y,w,h,b,f,s='none',l=0)=>items.push(['r',x,y,w,h,b,f,s,l]);
  const c=(x,y,radius,f,s='none',l=0)=>items.push(['c',x,y,radius,f,s,l]);
  const p=(a,f,s='none',l=0)=>items.push(['p',a,f,s,l]);
  const line=(a,s,l)=>p(a,'none',s,l);
  const t=(x,y,str,size=15,f=ink)=>items.push(['t',x,y,String(str),size,f]);
  const out=(w,h)=>({w,h,items});
  function symbol(k,x,y,u,tint){
    const S=u/40;
    const box=(a,b,w,h,rad,f,s='none',l=0)=>r(x+a*S,y+b*S,w*S,h*S,rad*S,f,s,l*S);
    const dot=(a,b,v,f,s='none',l=0)=>c(x+a*S,y+b*S,v*S,f,s,l*S);
    const shape=(aa,f,s='none',l=0)=>p(aa.map((v,i)=>v*S+(i%2?y:x)),f,s,l*S);
    const draw=(aa,s,l)=>shape(aa,'none',s,l);
    switch(k){
      case 'star':
        shape([0,-18,5,-6,18,-6,8,3,11,16,0,9,-11,16,-8,3,-18,-6,-5,-6],gold,'#b5620d',1.9);break;
      case 'gem':
        shape([-18,-5,-10,-14,10,-14,18,-5,0,17],'#49d9eb',ink,1.8);
        shape([-8,-5,0,17,18,-5],blue);draw([-17,-5,17,-5],ink,1.3);draw([-7,-5,0,-14,7,-5,0,15,-7,-5],ink,1.4);break;
      case 'flower': case 'daisy':
        draw([0,4,0,18],teal,3);shape([0,16,4,9,13,8,9,14],green);
        for(let i=0;i<6;i++)dot(Math.cos(i*1.047)*9,Math.sin(i*1.047)*9-4,6.2,tint||(k==='daisy'?'#ffc326':'#e63c79'));
        dot(0,-4,5.8,k==='daisy'?'#995007':gold,'#923e0a',.9);break;
      case 'ball':
        dot(0,0,16.5,tint||'#ff9746',ink,1.7);
        draw([-16,0,16,0],ink,1.8);draw([0,-16,0,16],ink,1.8);
        for(const a of [-1,1])draw([a*10,-12,a*7,-7,a*6,0,a*7,7,a*10,12],ink,1.8);break;
      case 'robo':
        draw([0,-8,0,-16],ink,2.5);dot(0,-16,3,coral);
        box(-19,-4,38,12,3,'#507493',ink,1.5);
        box(-15,-10,30,26,6,'#58d5e0',ink,1.8);box(-11,-5,22,13,5,ink);
        dot(-5,1,2.7,white);dot(5,1,2.7,white);draw([-4,12,4,12],ink,2);break;
      case 'heart':
        shape([0,-9,5,-14,11,-14,16,-10,17,-3,14,3,0,16,-14,3,-17,-3,-16,-10,-11,-14,-5,-14],'#f15575','#ac264c',1.6);
        draw([-11,-7,-8,-9],'#ffcedc',2.5);break;
      case 'boat':
        shape([-18,6,18,6,11,15,-11,15],blue,ink,1.6);draw([-2,-17,-2,6],ink,2);
        shape([1,-16,16,2,1,2],coral);shape([-5,-11,-5,2,-16,2],gold);break;
      case 'arvore':
        box(-3,4,6,14,1,'#98532a');
        shape([-16,9,-8,-2,-13,-2,0,-19,13,-2,8,-2,16,9],green,'#115948',1.7);
        shape([0,-16,10,-3,6,-3,13,8,0,8],'#0d8266');break;
      case 'presente':
        draw([0,-7,-8,-10,-9,-15,-6,-17,0,-9,6,-17,9,-15,8,-10,0,-7],coral,3);
        box(-14,-7,28,23,2,purple,ink,1.6);box(-16,-8,32,7,1,'#9981e0',ink,1.5);box(-3,-8,6,24,0,'#ffcb60');break;
      case 'book':
        box(-13,-17,26,34,3,teal,ink,1.6);box(-9,9,21,5,1,white);box(-10,-16,3,24,1,'#51cbbb');
        box(-4,-11,13,6,1,'#fff0b6');draw([4,6,4,14],coral,3.5);break;
    case 'apple':
      draw([0,-7,-2,-17],ink,2.5);
      shape([0,-11,5,-18,14,-18,11,-12,4,-10],green,teal,1.1);
      shape([0,-8,8,-11,14,-9,17,-3,16,5,11,14,6,17,0,15,-6,17,-12,13,-17,3,-16,-5,-11,-10,-6,-11],coral,'#a72c39',1.7);
      draw([-11,2,-10,-3,-7,-5],'#fff1c8',2.5);break;
    case 'fish':
      shape([-7,-1,-18,-10,-17,10,-6,3],gold,ink,1.6);
      shape([-5,-5,-7,-14,3,-11,8,-7],blue,ink,1.5);
      shape([-12,0,-6,-7,2,-10,10,-8,18,-1,18,2,12,7,4,10,-5,8], '#50cadd',ink,1.5);
      draw([3,-8,1,-1,4,8],blue,2);
      dot(10,-2,2.6,ink);dot(10.5,-3,1,white);break;
    case 'pencil':
      shape([-18,17,-14,6,7,-15,16,-6,-5,15],tint||gold,ink,1.5);
      shape([-18,17,-14,6,-5,15],'#ffe5b3',ink,1.2);
      shape([-18,17,-16,12,-12,16],ink);
      draw([-9,10,10,-9],tint?'#ffa28a':'#c36e05',2);
      shape([6,-14,11,-19,20,-10,15,-5],coral,ink,1.4);
      draw([4,-12,13,-3],ink,2.2);break;
    case 'rocket':
      shape([-7,1,-15,8,-15,16,-5,12,5,12,15,16,15,8,7,1],blue,ink,1.5);
      shape([-4,11,0,20,4,11],gold,'#c4570b',1.4);
      shape([0,-19,6,-11,8,-4,6,11,-6,11,-8,-4,-6,-11],'#e4e9ff',ink,1.6);
      shape([0,-19,6,-10,-6,-10],coral,ink,1.4);
      dot(0,-2,4,'#3ccee3',ink,1.5);draw([-6,9,6,9],coral,3);break;
    default: throw Error('Ícone '+k);
  }
  }
  const shades=['#e7f2ff','#e4f7f1','#f0ecff','#fff1de'],brown='#94471c',cyan='#3bc0c3',dark='#293765',orange='#dc7023',rose='#bd3849';
  const seq=n=>Array.from({length:n},(_,i)=>i);
  const {model}=art;
  const curve=(x,y,xx,lift,color,weight)=>{
    const pts=[];
    for(let i=0;i<=48;i++){
      const k=i/48;
      pts.push(x+(xx-x)*k,y-lift*4*k*(1-k));
    }
    line(pts,color,weight);
  };
  const arrow=(x,y,xx,color)=>{
    line([x,y,xx-3,y],color,3);
    p([xx-9,y-6,xx+1,y,xx-9,y+6],color);
  };
  const key=(x,y,w,h,label,fc,bc,fs=21)=>{
    r(x-w/2,y-h/2,w,h,Math.min(9,h/4),bc);
    t(x,y,label,fs,fc);
  };
  if(model==='sets'){
    const {icon,a,b,join}=art;
    let index=0;
    for(let g=0;g<2;g++){
      const n=join?(g===0?a:b):g===0?Math.ceil(a/2):Math.floor(a/2);
      const yy=39+70*g;
      if(join)r(4,yy-31,396,62,15,shades[g]);
      else if(!g)r(4,8,396,132,15,pale);
      for(let j=0;j<n;j++,index++){
        const xx=202+(j-(n-1)/2)*43;
        symbol(icon==='flower'&&g===0&&join?'daisy':icon,xx,yy,38);
        if(!join&&index>=a-b){
          for(const sign of [-1,1]){
            const stroke=[xx-16,yy-17*sign,xx+16,yy+17*sign];
            line(stroke,white,6.2);line(stroke,'#9e172f',3.3);
          }
        }
      }
    }
    return out(404,148);
  }
  if(model==='scale'){
    p([199,46,168,157,230,157],blue,ink,2);
    r(149,149,100,12,6,dark);
    line([84,31,314,31],dark,6);
    c(199,31,13,gold,dark,3);c(199,31,4,dark);
    for(const g of [0,1]){
      const x=84+g*230;
      const str=g===0?art.left:art.right;
      line([x-73,115,x,31,x+73,115],wire,2.3);c(x,31,6,gold,ink,2);
      r(x-64,64,128,48,8,shades[g],colors[g],2);
      t(x,87,str,str.length>=9?19:22,str==='?'?purple:ink);
      p([x-81,113,x+81,113,x+64,130,x-64,130],colors[g],ink,1.5);
    }
    c(199,110,20,white,dark,2);t(199,108,'=',26,dark);
    return out(398,173);
  }
  if(model==='line'||model==='partners'){
    const {base,step,i,j,mode,marked}=art;
    const single=model==='line',n=single?10:7;
    const x=k=>26+k*392/n,y=single?110:127;
    line([10,y,435,y],ink,2.7);
    p([429,y-6,441,y,429,y+6],ink);
    for(const k of seq(n+1)){
      const missing=single&&((mode===0&&k===j)||(mode===1&&k===i));
      line([x(k),y-6,x(k),y+7],ink,2.2);
      if(missing)key(x(k),y+27,30,29,'?',purple,shades[2],20);
      else t(x(k),y+26,base+step*k,16,ink);
    }
    if(single){
      const dir=i<j?1:-1;
      curve(x(i),y-5,x(j),70,blue,3.5);
      c(x(i),y-5,5.5,blue);
      const k=dir*Math.min(9,Math.abs(j-i)*1.3);
      p([x(j),y+1,x(j)-k-7,y-18,x(j)-k+7,y-18],blue);
      const label=mode===2?'?':(dir>0?'+':'−')+Math.abs(j-i)*step;
      key((x(i)+x(j))/2,18,66,30,label,blue,shades[0],20);
    }else{
      for(const k of seq(4)){
        const color=k===marked?purple:[teal,blue,orange,green][k];
        curve(x(k),y-5,x(7-k),110-27*k,color,k===marked?4.7:3);
        for(const h of [k,7-k])c(x(h),y-5,4.3,color);
      }
    }
    return out(448,y+48);
  }
  if(model==='pyramid'){
    const {cells}=art;
    for(let k=0;k<6;k++){
      const tier=k<3?0:k<5?1:2,y=142-54*tier;
      const x=[70,174,278,122,226,174][k],miss=cells[k]==='?';
      const fill=miss?'#fff0c7':shades[tier],col=miss?brown:colors[tier];
      r(x-49,y-24,98,48,7,fill,col,2);t(x,y-1,cells[k],24,miss?brown:ink);
    }
    return out(348,177);
  }
  if(model==='square'){
    art.grid.forEach((v,i)=>{
      const x=35+(i%3)*59,y=34+Math.floor(i/3)*59,miss=v==='?';
      r(x-27,y-27,54,54,7,miss?'#ffe8ab':shades[0],miss?orange:'#a3bede',1.3);
      t(x,y,v,22,miss?brown:ink);
    });
    r(213,43,122,99,14,shades[2]);
    t(274,69,'Soma mágica',15,purple);
    t(274,109,art.s,32,ink);
    return out(343,187);
  }
  if(model==='cash'){
    for(let g=0;g<2;g++){
      const data=g?[...art.b,'?']:art.a,x0=233-((data.length-1)*77/2),y=43+82*g;
      r(4,y-36,432,72,12,shades[g]);key(30,y,34,34,'AB'[g],white,colors[g],19);
      for(const [m,n] of data.entries()){
        const x=x0+m*77+9;
        if(n===1){
          c(x,y,23,'#ffcf58','#9a6714',1.7);c(x,y,18,'#fff7db','#9a6714',1.3);
          t(x,y,'R$ 1',14,brown);
        }else if(n==='?'){
          if(art.note)r(x-35,y-22,70,44,5,white,purple,2);
          else {line([x-31,y,x-17,y],purple,2.6);line([x-24,y-7,x-24,y+7],purple,2.6);c(x+10,y,20,white,purple,2);}
          t(art.note?x:x+10,y,'?',23,purple);
        }else{
          const tone={2:['#b3e7ff',blue],5:['#dfd5fb',purple],10:['#ffcfca','#b93649'],20:['#ffe294',brown],50:['#f2cead','#99451b']}[n];
          r(x-35,y-21,70,42,4,tone[0],tone[1],1.4);
          r(x-30,y-16,60,32,3,'none',tone[1],.7);
          t(x,y,'R$ '+n,15,ink);
        }
      }
    }
    return out(440,168);
  }
  if(model==='cards'){
    const {list,tag}=art,nn=list.length,space=nn===2?170:nn===3?142:110;
    const ww=nn*space+8;
    for(const [i,[icon,cap,v]] of list.entries()){
      const x=4+(i+.5)*space,y=74;
      r(x-space/2+4,6,space-8,136,13,shades[i]);
      const col=colors[i];
      c(x,43,28,white);
      const tint={Azuis:'#61bfff',Verdes:'#48cb95',Vermelhas:'#df263d',Amarelas:'#ffc326',Vermelhos:'#ee413a',Rosas:'#ff6490',Cravos:'#ce2046',Tulipas:'#9354d9',Azul:'#5096fd',Amarela:'#ffcb29'}[cap];
      symbol(icon,x,43,43,tint);
      const fs=Math.min(nn===4?14:16,Math.floor((space-19)/(cap.length*.575)));
      t(x,88,cap,fs,col);
      t(x,119,v,nn===4?20:23,ink);
    }
    if(tag)key(ww/2,170,175,37,tag,white,dark,21);
    return out(ww,tag?195:149);
  }
  if(model==='blocks'||model==='abacus'){
    const blocks=model==='blocks';
    const digits=n=>[Math.floor(n/100),Math.floor(n/10)%10,n%10];
    const block=(x,y,nx,ny,z)=>{
      const w=nx*z,h=ny*z;
      r(x,y,w,h,0,ny===1?'#ffce5d':nx===1?'#ffdf89':'#ffeab9','#9d5110',1);
      for(let a=1;a<nx;a++)line([x+a*z,y,x+a*z,y+h],'#b57430',.65);
      for(let b=1;b<ny;b++)line([x,y+b*z,x+w,y+b*z],'#b57430',.65);
    };
    for(const [g,n] of [art.a,art.b].entries()){
      const center=105+228*g;
      r(center-100,6,200,blocks?144:184,14,shades[g]);
      key(center,25,37,26,'AB'[g],white,colors[g],16);
      const count=digits(n);
      if(blocks){
        const [h,d,u]=count,cell=8,barw=d?d*12-4:0,unitw=u?Math.ceil(u/4)*13-5:0;
        const groups=[h*80,barw,unitw].filter(k=>k);
        const width=groups.reduce((a,b)=>a+b,0)+(groups.length-1)*13;
        let x=center-width/2;
        if(h){block(x,54,10,10,cell);x+=93;}
        for(const j of seq(d))block(x+j*12,54,1,10,cell);
        if(d)x+=barw+13;
        for(const j of seq(u))block(x+Math.floor(j/4)*13,126-(j%4)*13,1,1,cell);
      }else{
        for(const j of seq(3)){
          const x=center-55+j*55;
          line([x,49,x,151],dark,3.3);
          for(const k of seq(count[j]))r(x-17,138-11*k,34,10,4,[purple,blue,teal][j],ink,.7);
          t(x,171,'CDU'[j],16,ink);
        }
        r(center-87,149,174,9,4,ink);
      }
    }
    if(blocks){
      r(5,160,428,36,10,'#fff7e3');
      t(219,178,'1 placa = 100       1 barra = 10       1 cubo = 1',15,brown);
    }
    return out(438,201);
  }
  if(model==='dice'){
    key(175,28,184,40,'999 pontos',white,dark,21);
    for(const [i,n] of art.values.entries()){
      const x=75+i*100,y=106;
      r(x-41,y-38,82,82,14,'#d2dded');r(x-41,y-41,82,82,14,shades[i],colors[i],2);
      const dots=n===1?[[0,0]]:n===2?[[-1,-1],[1,1]]:n===3?[[-1,-1],[0,0],[1,1]]:
        [[-1,-1],[-1,1],[1,-1],[1,1],...(n===5?[[0,0]]:n===6?[[-1,0],[1,0]]:[])];
      for(const [a,b] of dots)c(x+a*22,y+b*22,7,colors[i]);
    }
    if(art.mode===0)arrow(39,171,309,ink);
    else t(175,171,art.mode===1?'Do maior para o menor':'Do menor para o maior',16,ink);
    return out(350,186);
  }
  if(model==='trail'){
    for(const j of [0,1]){
      const x=50+170*j;
      arrow(x+42,80,x+125,colors[j]);
      key(x+83,45,65,30,art.steps[j],colors[j],shades[j],18);
    }
    for(const [i,v] of art.labels.entries()){
      const x=50+170*i;
      c(x,80,38,v==='?'?'#ffefc9':shades[0],v==='?'?orange:blue,2.4);
      t(x,79,v,23,v==='?'?brown:ink);
    }
    return out(440,146);
  }
  if(model==='petals'){
    for(let i=0;i<4;i++){
      const u=[[0,-68],[104,0],[0,68],[-104,0]][i],x=169+u[0],y=104+u[1];
      r(x-60,y-29,120,58,29,shades[i],colors[i],1.7);t(x,y,art.petals[i],19,ink);
    }
    c(169,104,36,'#ffe49a','#be6911',2.4);
    t(169,103,art.n,24,brown);
    return out(338,208);
  }
  if(model==='column'){
    const {a,op,b,result}=art;
    const texts=[a,b,result];
    const xx=[96,158,220],yy=[65,110,171];
    for(let i=0;i<3;i++){
      const x=xx[i];
      r(x-29,6,58,190,9,shades[i]);t(x,25,'CDU'[i],17,colors[i]);
    }
    t(38,109,op,30,ink);line([17,137,253,137],ink,2.5);
    for(const [j,value] of texts.entries()){
      if(value==='?'){key(158,yy[j],155,41,'?',brown,'#ffe6ab',26);continue;}
      for(const [i,digit] of value.padStart(3).split('').entries()){
        if(digit==='?')key(xx[i],yy[j],42,40,'?',brown,'#ffe5aa',25);
        else if(digit!==' ')t(xx[i],yy[j],digit,26,ink);
      }
    }
    return out(271,203);
  }
  if(model==='offers'){
    const x=[145,232,319,406];
    for(let i=0;i<4;i++){
      r(x[i]-40,8,80,146,10,shades[i]);
      key(x[i],29,80,42,'Loja '+'ABCD'[i],white,colors[i],16);
      t(x[i],78,'R$ '+art.price[i],17,ink);
      t(x[i],129,'R$ '+art.off[i],16,ink);
    }
    symbol(art.icon,51,31,42);
    t(51,78,'Preço',16,ink);t(51,129,'Desconto',16,ink);
    line([7,103,443,103],wire,1.1);
    return out(452,163);
  }
  if(model==='measure'){
    const {kind,unit,values}=art;
    const piece=(i,x,y)=>{
      const col=colors[i],label='ABC'[i];
      if(kind==='train'){
        if(i===0){
          p([x-39,y+10,x-33,y-8,x-13,y-8,x-13,y-18,x+29,y-18,x+29,y+10],col,ink,1.6);
          r(x-17,y-21,50,5,2,ink);
          r(x-29,y-18,8,11,1,ink);r(x-32,y-20,14,4,1,ink);
          r(x+13,y-12,10,11,2,'#acf1ff');
          c(x-31,y+2,3.5,gold);
          t(x,y-4,'A',16,white);
        }else{
          r(x-32,y-16,64,27,4,col,ink,1.6);
          for(const j of [-1,1]){
            r(x+18*j-6,y-10,12,12,2,'#abebff',ink,.9);
          }
          t(x,y-3,label,16,white);
        }
        r(x-35,y+8,70,5,1,ink);
        for(const j of [-1,1]){c(x+20*j,y+15,6,ink);c(x+20*j,y+15,2.5,white);}
      }else if(kind==='parcel'){
        r(x-28,y-14,56,32,2,shades[i],col,1.7);
        p([x-28,y-14,x-20,y-21,x+20,y-21,x+28,y-14],col,col,1);
        r(x-5,y-21,10,28,0,gold);
        key(x,y+3,27,23,label,white,col,15);
      }else{
        r(x-39,y-13,78,26,1,col);
        line([x-36,y-10,x+36,y-10],white,.7);
        line([x-36,y+10,x+36,y+10],white,.7);
        t(x,y-1,label,15,white);
      }
    };
    for(const [i,row] of [[0,1],[0,2],[0,1,2]].entries()){
      const y=32+57*i;
      r(4,y-26,411,52,9,i%2===0?'#f0f5fb':'#f7f9fd');
      const x=140-39*(row.length-1);
      if(kind==='train'){
        line([x,y+7,x+78*(row.length-1),y+7],ink,5);
        line([x-44,y+21,x+78*(row.length-1)+42,y+21],wire,2);
      }
      for(const [k,id] of row.entries())piece(id,x+78*k,y);
      key(348,y,115,37,values[i]+' '+unit,white,dark,19);
    }
    t(210,191,'Desenho sem escala',13,'#47627c');
    return out(420,207);
  }
  if(model==='score'){
    r(6,6,396,164,14,dark);
    t(82,31,'Placar',17,'#b4faf3');
    t(217,31,'1ª rodada',15,white);t(338,31,'2ª rodada',15,white);
    for(const [i,v] of [art.a,art.b].entries()){
      const y=75+58*i;
      r(15,y-25,378,50,8,shades[i]);
      t(82,y,v,18,colors[i]);
      for(const j of [0,1]){
        const x=217+j*121;
        line([x-60,y-16,x-60,y+16],wire,1.2);
        t(x,y,art.scores[2*i+j],22,ink);
      }
    }
    return out(408,177);
  }
  if(model==='goal'){
    r(5,6,389,164,13,pale);
    symbol(art.icon,42,41,46);
    t(158,40,art.tag,18,ink);
    key(323,41,122,45,'Meta '+art.goal,white,dark,19);
    for(const [i,v] of [art.a,art.b].entries()){
      const x=106+i*187;
      r(x-88,77,176,80,10,white,wire,1.1);
      t(x,98,(i+1)+(art.event==='mutirão'?'º ':'ª ')+art.event,16,colors[i]);t(x,133,v,26,ink);
    }
    return out(399,177);
  }

  throw Error('Modelo '+model);
}
if(typeof module!=='undefined')module.exports={zenithOpsDrawing};
