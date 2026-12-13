const test=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const ctx=vm.createContext({});
for(const file of ['questoes-planeta1','planetas','modelos','sistema','espaco','hiperespaco','som']){
  vm.runInContext(fs.readFileSync(path.join(__dirname,'../dist',file+'.js'),'utf8'),ctx);
}
const {StarJourney,SolarChart,ORBITS,SHIP_SCALE,SHIP_CLEARANCE,IDENTITY3,rotX,rotY,mul3,flybyMix,
  FLYBY_ORBIT:lap,FLYBY_BREAK:turn,FLYBY_PASS:pass,FLYBY_REVEAL:reveal,FLYBY_SECONDS:seconds}=vm.runInContext(
  '({StarJourney,SolarChart,ORBITS,SHIP_SCALE,SHIP_CLEARANCE,IDENTITY3,rotX,rotY,mul3,flybyMix,FLYBY_ORBIT,FLYBY_BREAK,FLYBY_PASS,FLYBY_REVEAL,FLYBY_SECONDS})',ctx);

function map(w,h,index,rotation=IDENTITY3){
  const scene=Object.assign(Object.create(StarJourney.prototype),{
    w,h,portrait:w/h<.9,mode:'map',active:index,current:index,clock:16,orbitalTime:47,
    orbit:{yaw:0,pitch:0,toYaw:0,toPitch:0},pointer:{x:0,y:0},parallax:{x:0,y:0},
    mapRotation:rotation,reduced:{matches:false},chart:new SolarChart(w,h),
    planets:{shuttle(center,size){assert.equal(size,SHIP_SCALE);assert.ok(center.every(Number.isFinite));}}
  });
  scene.syncView();return scene;
}

function sample(scene,time){
  scene.update(time-scene.departure.time);
  scene.submitShip(scene.camera);
  const {pos,rotation}=scene.lastShip,body=scene.worlds[scene.current];
  const point=scene.project(pos,scene.camera);
  return {point,rotation,offset:[pos.x-body.x,pos.y-body.y,pos.z-body.z]};
}

test('departure starts on the displayed berth, including a rotated or still opening map',()=>{
  for(const opening of [false,true]){
    const scene=map(1440,810,3,mul3(rotY(1.3),rotX(-.8)));
    if(opening){scene.setView('home',3,true);scene.setView('map');scene.update(.4);}
    scene.submitShip(scene.camera);
    const start=scene.project(scene.lastShip.pos,scene.camera),attitude=scene.lastShip.rotation;
    scene.depart(null,()=>{},()=>{});
    const {point,rotation}=sample(scene,0);
    assert.ok(Math.hypot(point.x-start.x,point.y-start.y,point.depth-start.depth)<1e-7);
    assert.ok(rotation.every((n,i)=>Math.abs(n-attitude[i])<1e-7));
  }
});

test('one full orbit around each current destination clears moons, rings and the workshop',()=>{
  for(let i=0;i<ORBITS.length;i++){
    const scene=map(1376,774,i,mul3(rotX(.98),rotY(1.9)));
    scene.depart(null,()=>{},()=>{});
    let first,previous,angle=0,near=false,far=false;
    for(let j=0;j<=160;j++){
      const {offset:v}=sample(scene,lap+(turn-lap)*j/160);
      const radius=Math.hypot(...v);
      assert.ok(radius>ORBITS[i].reach+SHIP_CLEARANCE);
      first??=v;
      if(previous){
        const cosine=previous.reduce((sum,n,k)=>sum+n*v[k],0)/(Math.hypot(...previous)*radius);
        angle+=Math.acos(Math.max(-1,Math.min(1,cosine)));
      }
      previous=v;
      near||=v[2]<-ORBITS[i].r;far||=v[2]>ORBITS[i].r;
    }
    assert.ok(near&&far);
    assert.ok(Math.abs(angle-2*Math.PI)<1e-5);
    assert.ok(Math.hypot(...previous.map((n,j)=>n-first[j]))<1e-6);
  }
});

test('the ship banks, approaches the lens and clears the frame before revealing the galaxy',()=>{
  for(const home of [false,true])for(const [w,h] of [[1440,810],[390,844],[844,390],[1024,1024]])for(let i=0;i<ORBITS.length;i++){
    const scene=map(w,h,i);
    if(home)scene.setView("home",i,true);
    scene.depart(null,()=>{},()=>{});
    const origin=sample(scene,turn).point;
    const {point,rotation}=sample(scene,pass);
    assert.ok(origin.x<.4*w&&point.k>origin.k*4);
    assert.ok(Math.abs(point.x-w/2)<.001&&Math.abs(point.y-h/2)<h*.08);
    assert.ok(point.k*SHIP_SCALE>.2*Math.min(w,h));
    assert.ok(rotation[0]>.6&&rotation[1]>.1&&Math.abs(rotation[5])>.30);
    const gone=sample(scene,pass+.32).point;
    assert.ok(gone.x-w>2*SHIP_SCALE*gone.k);
    assert.ok(pass+.32<reveal&&reveal<seconds);
    assert.equal(scene.current,i);
  }
});

test('skipping, reduced motion and a normal finish all complete only once',()=>{
  for(const mode of ['skip','reduced','change','normal']){
    const scene=map(810,720,0),results=[];
    scene.reduced.matches=mode==='reduced';
    scene.depart(null,()=>{},skip=>results.push(skip));
    if(mode==='reduced')assert.ok(!scene.departure.flyby&&scene.departure.duration<1);
    if(mode==='change')scene.reduced.matches=true;
    if(mode==='skip')scene.finishDeparture(true);
    else scene.update(seconds);
    scene.finishDeparture(true);
    assert.deepEqual(results,[mode!=='normal']);
    assert.equal(scene.departure,null);
  }
});

test('the stereo pass sweeps right and drops in pitch as the hull leaves',()=>{
  const approach=flybyMix(pass-.16),exit=flybyMix(pass+.18);
  assert.ok(approach.pan<0&&exit.pan>0&&approach.pitch>exit.pitch);
  assert.ok(flybyMix(pass).gain>flybyMix(lap).gain);
});

test('Galáxia fica disponível no planeta e no mapa e aguarda a decolagem',()=>{
  const game=fs.readFileSync(path.join(__dirname,'../dist/jogo.js'),'utf8');
  const nodes={},byId=id=>nodes[id]??={dataset:{},style:{removeProperty(){}},toggleAttribute(){},focus(){},addEventListener(){}};
  let takeoff,departures=0;
  const scene={current:0,takeOffFromLesson(cb){takeoff=cb;},depart(){departures++;}};
  const ui=vm.createContext({byId,scene,oficina:null,view:'galaxy',galaxy:{exterior:{visible:false,setVisible(){}}},sound:{setView(){}},
    nav(){},announce(){},clearTimeout,mapTimer:0,DESTINATIONS:[{nome:'Números'}]});
  byId('universo').classList={add(){},remove(){}};
  vm.runInContext(game.slice(game.indexOf('function switchView('),game.indexOf('function home(i,'))+
    game.slice(game.indexOf('function leaveLandedPlanet('),game.indexOf('function map(){')),ui);
  const back=byId('voltar-galaxia');
  for(const mode of ['flight','arrival','jump','galaxy','map','home']){
    ui.switchView(mode);
    assert.equal(back.hidden,!['map','home'].includes(mode));
    assert.equal(back.disabled,back.hidden);
  }
  scene.lessonDocked=true;ui.returnToGalaxy();assert.equal(departures,0);
  scene.lessonDocked=false;takeoff();assert.equal(departures,1);
  assert.equal(back.hidden,true);ui.returnToGalaxy();assert.equal(departures,1);
  ui.switchView('map');ui.returnToGalaxy();assert.equal(departures,2);
});

test('a saída do planeta mantém o enquadramento inicial e completa a órbita sem aproximação',()=>{
  for(const [w,h] of [[1900,900],[390,844],[844,390],[1024,1024]])for(let i=0;i<ORBITS.length;i++){
    const scene=map(w,h,i);
    scene.setView('home',i,true);
    scene.submitShip(scene.camera);
    const start=scene.project(scene.lastShip.pos,scene.camera);
    const planet=scene.project(scene.worlds[i],scene.camera);
    scene.depart(null,()=>{},()=>{});
    assert.equal(scene.departure.duration,seconds);
    assert.ok(scene.departure.flyby.fromPlanet);
    const {point}=sample(scene,0);
    assert.ok(Math.hypot(point.x-start.x,point.y-start.y,point.depth-start.depth)<1e-6);
    let first,last,angle=0;
    for(let j=0;j<=120;j++){
      const {offset:v}=sample(scene,lap*j/120);
      assert.ok(scene.project(scene.worlds[i],scene.camera).k<=planet.k+1e-6);
    }
    for(let j=0;j<=120;j++){
      const {offset:v}=sample(scene,lap+(turn-lap)*j/120);
      assert.ok(Math.hypot(...v)>ORBITS[i].reach+SHIP_CLEARANCE);
      first??=v;
      if(last)angle+=Math.acos(last.reduce((sum,n,k)=>sum+n*v[k],0)/(Math.hypot(...last)*Math.hypot(...v)));
      last=v;
    }
    assert.ok(Math.abs(angle-2*Math.PI)<1e-5);
    assert.ok(Math.hypot(...first.map((v,k)=>v-last[k]))<1e-6);
  }
});
