'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');

function load(files,globals={}){
  const ctx=vm.createContext(globals);
  for(const f of files)vm.runInContext(fs.readFileSync(path.join(__dirname,'../dist',f+'.js'),'utf8'),ctx,{filename:f});
  return ctx;
}

function student({reduced=false,revisit=false}={}){
  let now=0,sequence=0;
  const frames=new Map(),positions=[];
  const element=()=>({
    style:{setProperty(k,v){this[k]=v;},removeProperty(k){delete this[k];}},
    addEventListener(k,fn){this[k]=fn;},setAttribute(){},focus(){}
  });
  const root={...element(),dataset:{view:'galaxy'},classList:{
    add(name){this[name]=true;},remove(name){delete this[name];}
  }};
  const form=element(),button=element();
  form.querySelector=()=>button;
  const dialog={
    ...element(),querySelector:s=>s==='form'?form:element(),
    prepend(child){this.ship=child;},showModal(){this.open=true;},
    close(){this.open=false;this.onclose();},
    addEventListener(k,fn){this['on'+k]=fn;}
  };
  const ctx=load(['modelos','espaco','ranking'],{
    document:{querySelector:()=>root,createElement:element},dialog,
    matchMedia:()=>({matches:reduced}),performance:{now:()=>now},
    requestAnimationFrame:fn=>{frames.set(++sequence,fn);return sequence;},
    cancelAnimationFrame:id=>frames.delete(id),
    galaxy:{exterior:{setRanking:u=>positions.push(u)}},
    ...(revisit?{scene:Object.freeze({rankZoom:0,rankShip:false})}:{})
  });
  const open=vm.runInContext('studentOrbit(dialog)',ctx);
  const tick=()=>{
    now+=50;
    for(const [id,fn] of [...frames]){frames.delete(id);fn(now);}
  };
  const finish=()=>{
    for(let i=0;i<40&&frames.size;i++)tick();
    assert.equal(frames.size,0);
  };
  function exit(key){
    let prevented=false;
    const event={preventDefault(){prevented=true;}};
    if(key==='Escape')dialog.oncancel(event);else form.submit(event);
    assert.ok(prevented);
  }
  return {open,tick,finish,exit,positions,dialog,root,ctx};
}

test('ranking na galáxia abre antes de existir o sistema solar e sai pelo botão ou Escape',()=>{
  for(const key of ['botão','Escape']){
    const ui=student({revisit:key==='Escape'});
    ui.open();ui.finish();
    assert.equal(ui.positions.at(-1),1);
    assert.equal(ui.dialog.ship.hidden,true);
    assert.equal(ui.dialog.style['--reveal'],1);
    assert.equal(ui.root.style['--rank-blur'],'7px');
    assert.equal(ui.root.style['--rank-fade'],0);
    const before=ui.positions.length;
    ui.exit(key);ui.tick();
    assert.ok(ui.dialog.open && ui.positions.at(-1)<1 && ui.positions.at(-1)>0);
    ui.finish();
    assert.ok(ui.positions.length>before+5);
    assert.equal(ui.positions.at(-1),0);
    assert.equal(ui.root.style['--rank-blur'],undefined);
    assert.ok(!ui.dialog.open&&!ui.root.classList['ranking-active']);
  }
});

test('fechar no meio da entrada inverte o percurso e permite reabrir',()=>{
  const ui=student();
  ui.open();for(let i=0;i<12;i++)ui.tick();
  const middle=ui.positions.at(-1);
  assert.ok(middle>0 && middle<1);
  ui.exit('Escape');ui.tick();
  assert.ok(ui.positions.at(-1)<middle && ui.positions.at(-1)>0);
  ui.finish();ui.open();ui.finish();
  assert.equal(ui.positions.at(-1),1);
  ui.dialog.close();
  assert.equal(ui.positions.at(-1),0);
});

test('movimento reduzido mantém o enquadramento sem reproduzir o voo',()=>{
  const ui=student({reduced:true});
  ui.open();ui.finish();ui.exit('botão');ui.finish();
  assert.deepEqual(ui.positions,[1,0]);
  assert.equal(ui.dialog.open,false);
});

test('alternar o mapa e a galáxia reutiliza o diálogo sem duplicar a nave',()=>{
  const ui=student({reduced:true});
  const world={w:1280,h:700,render(){},mapAttitude:v=>v,lightAt:()=>[0,1,0],restPoint:()=>[0,0,0]};
  Object.assign(ui.ctx,{
    scene:world,SHIP_SCALE:1,devicePixelRatio:1,equippedOutfit:()=>({}),
    OrbitRenderer:class {setShuttle(){} resize(){} begin(){} shuttle(){} finish(){}}
  });
  Object.assign(ui.dialog,{clientWidth:1280,clientHeight:700});
  ui.dialog.ship.children=[{},{}];
  ui.root.dataset.view='map';
  ui.open();
  assert.ok(world.rankShip&&!ui.dialog.ship.hidden);
  assert.equal(world.rankZoom,1);
  assert.deepEqual(ui.positions,[]);
  ui.exit('Escape');ui.finish();
  ui.root.dataset.view='galaxy';
  ui.open();ui.finish();
  assert.equal(world.rankZoom,0);
  assert.ok(!world.rankShip&&ui.dialog.ship.hidden);
  assert.deepEqual(ui.positions,[1]);
  ui.exit('botão');ui.finish();
});

test('a nave equipada cabe na câmera, deixa o ranking livre e retorna ao ponto de partida',()=>{
  const ctx=load(['modelos','espaco','hiperespaco','nave-galactica'],{
    document:{hidden:false},devicePixelRatio:1,requestAnimationFrame:()=>1
  });
  const {GalaxyExterior,shuttleGeometry,shipOutfit,VERTEX_SIZE}=vm.runInContext(
    '({GalaxyExterior,shuttleGeometry,shipOutfit,VERTEX_SIZE})',ctx);
  const outfits=[{}, {wings:'flecha',span:100,wingRoll:-45,engine:'triplo',powerSize:100,finSize:100},
    {wings:'sp764',wingFlip:1,wingSweep:80,wingBank:-75,engine:'duplo',nose:'manta',noseSize:100}];
  for(const outfit of outfits){
    const ship=shuttleGeometry(true,shipOutfit(outfit));
    let time=0,focal,center,rotation;
    const sky=Object.assign(Object.create(GalaxyExterior.prototype),{
      renderer:{ship,ready:true,resize(){},begin(w,h,f){focal=f;},finish(){},shuttle(c,s,m){center=c;rotation=m;}},
      visible:true,reduced:{matches:false},volume:{elapsed:0,draw(){}},drawStars(){},
      track:{style:{transform:''},getBoundingClientRect:()=>({left:0,top:0})},parkingTime:null
    });
    for(const [w,h] of [[1900,930],[1024,650],[844,390],[390,844],[320,568]]){
      const portrait=w<h;
      const width=Math.round(portrait?w*.72:Math.min(w*.44,h*.85)),height=Math.round(width/1.5);
      const left=-width*(portrait?.24:.22),top=h*(portrait?.94:1.03)-height;
      sky.root={clientWidth:w,clientHeight:h};
      sky.berth={clientWidth:width,clientHeight:height,getBoundingClientRect:()=>({left,top,width,height})};
      for(const u of [0,.1,.25,.5,.75,.96,1,.5,0]){
        sky.setRanking(u);sky.render(time+=50);
        if(!u){assert.equal(sky.track.style.transform,'');continue;}
        const offset=sky.track.style.transform.match(/translate3d\(([-.\d]+)px,([-.\d]+)px/);
        const m=rotation,v=ship.hull.vertices;
        let x0=Infinity,x1=-Infinity,y0=Infinity,y1=-Infinity;
        for(let i=0;i<v.length;i+=VERTEX_SIZE){
          const x=v[i],y=v[i+1],z=v[i+2];
          const scale=focal/(-center[2]-m[2]*x-m[5]*y-m[8]*z);
          const px=width/2+scale*(center[0]+m[0]*x+m[3]*y+m[6]*z);
          const py=height/2-scale*(center[1]+m[1]*x+m[4]*y+m[7]*z);
          x0=Math.min(x0,px);x1=Math.max(x1,px);y0=Math.min(y0,py);y1=Math.max(y1,py);
        }
        assert.ok(x0>0&&x1<width&&y0>0&&y1<height,'casco, asas e motores dentro da câmera');
        if(u===1){
          const dx=left+Number(offset[1]),dy=top+Number(offset[2]);
          assert.ok(dx+x0>0&&dy+y0>0);
          assert.ok(dx+x1<(portrait?w:.52*w)&&dy+y1<(portrait?.25*h:h));
          assert.ok(x1-x0>width*.30 || y1-y0>height*.50);
        }
      }
    }
  }
});
