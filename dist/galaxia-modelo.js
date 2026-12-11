"use strict";

// Seamless turbulent density for the gas material. The renderer samples it in
// model coordinates, so filaments stay attached to their individual 3D clouds.
function galacticGasMaterial() {
  const size=256, grid=new Float32Array(size*size), texture=new Uint8Array(size*size);
  let seed=94192;
  for(let i=0;i<grid.length;i++) {
    seed=(Math.imul(1664525,seed)+1013904223)>>>0;
    grid[i]=seed/4294967296;
  }
  function noise(x,y,period) {
    const a=x/period,b=y/period,ix=Math.floor(a),iy=Math.floor(b),mask=(256/period)-1;
    let fx=a-ix,fy=b-iy;
    fx=fx*fx*(3-2*fx); fy=fy*fy*(3-2*fy);
    const top=(iy&mask)*256, bottom=((iy+1)&mask)*256, left=ix&mask,right=(ix+1)&mask;
    const s=grid[top+left]*(1-fx)+grid[top+right]*fx, t=grid[bottom+left]*(1-fx)+grid[bottom+right]*fx;
    return s*(1-fy)+t*fy;
  }
  for(let y=0;y<size;y++) for(let x=0;x<size;x++) {
    const u=x+26*noise(x+63,y+31,32)+7*noise(x,y,8);
    const v=y+29*noise(x+55,y+92,32)+6*noise(x+91,y,8);
    const mass=noise(u,v,16), ridges=1-Math.abs(2*noise(u+41,v+71,8)-1);
    const grain=.44+1.18*(mass-.5)+.53*(ridges-.64)+.34*(noise(u-37,v+8,4)-.5)+.11*(noise(u,v,2)-.5);
    texture[y*256+x]=Math.round(255*Math.max(.025,Math.min(.99,grain)));
  }
  return texture;
}

// Shared centerline of the gas, dust and the three inhabited systems.
function galacticArm(radius, branch) {
    const parent = branch%2, split = branch>1;
    const a = .80 + 4.24*Math.log((radius+.105)/.48) + parent*3.06
      + .096*Math.sin(8.2*radius+parent*1.9) + .037*Math.sin(22*radius+parent*3)
      + (split ? .23+1.32*(radius-.32) : 0);
    const slope = 4.24/(radius+.105) + .787*Math.cos(8.2*radius+parent*1.9)
      + .814*Math.cos(22*radius+parent*3) + (split ? 1.32 : 0);
    const c=Math.cos(a), s=Math.sin(a), dx=c-radius*s*slope, dz=s+radius*c*slope;
    const inv=1/Math.hypot(dx,dz), tx=dx*inv,tz=dz*inv;
    const w=(.028+.059*radius)*(.9+.22*Math.sin(23*radius+branch)+.12*Math.cos(42*radius+parent));
    const y=.028*Math.sin(2*a+.6)*radius + .057*radius*radius*Math.sin(a+1.1)
      + .020*Math.sin(17*radius+branch)*radius;
    const knot=.5+.5*Math.sin(36*radius+branch+1.9*Math.sin(radius*15));
    return {x:radius*c,y,z:radius*s,tx,tz,w,knot,radius,branch};
}

const GALACTIC_SITES = [
  {center:galacticArm(.555,2), slopeX:-.14, slopeZ:.07, phase:.45},
  {center:galacticArm(.500,1), slopeX:.12, slopeZ:-.14, phase:2.6},
  {center:galacticArm(.380,0), slopeX:.04, slopeZ:.18, phase:4.4}
];

function galacticCamera(width, height, cssWidth, cssHeight, time) {
  const portrait = cssWidth/cssHeight < .9 || (cssWidth <= 600 && cssWidth/cssHeight <= 1.25);
  const tilt = portrait ? .57 : .438, roll = portrait ? .43 : .145;
  const angle = .31 + time*.023;
  const ct=Math.cos(tilt), st=Math.sin(tilt), cr=Math.cos(roll), sr=Math.sin(roll);
  const c=Math.cos(angle), s=Math.sin(angle);
  const scale = portrait ? Math.min(.74*width,.64*height) : Math.min(.47*width,1.02*height);
  const radiusPixels = Math.max(16, Math.min(27, Math.min(cssWidth,cssHeight)*.0325));
  return {
    ax:cr*c-sr*st*s, ay:-sr*ct, az:cr*s+sr*st*c,
    bx:-sr*c-cr*st*s, by:-cr*ct, bz:-sr*s+cr*st*c,
    zx:-ct*s, zy:st, zz:ct*c, distance:3.45,
    cx:width*(portrait?.50:.548), cy:height*(portrait?.435:.475), scale,
    systemRadius:radiusPixels*(width/cssWidth)/scale
  };
}

const SYSTEM_HEIGHT = .022;
function projectGalacticSite(camera, site) {
  const {x,z} = site.center, y = site.center.y + SYSTEM_HEIGHT;
  const depth = camera.zx*x + camera.zy*y + camera.zz*z;
  const f = camera.scale/(1-depth/camera.distance);
  return {
    x:camera.cx + f*(camera.ax*x + camera.ay*y + camera.az*z),
    y:camera.cy + f*(camera.bx*x + camera.by*y + camera.bz*z),
    radius:f*camera.systemRadius
  };
}

// Stars, orbit traces and planets enter the same depth bins as the galaxy's dust.
// Their local orbits stay on slightly tilted planes within their spiral arms.
class GalacticSystemLights {
  constructor(points) {
    this.systems = GALACTIC_SITES.map(site => {
      const parts = [];
      const light = (u, v, size, opacity, kind, white) => {
        const part = {u,v,size,alpha:opacity,kind,white,phase:site.phase,
          x:site.center.x, y:site.center.y+SYSTEM_HEIGHT, z:site.center.z,
          r:1, g:1, b:1, length:0, opacity:0};
        parts.push(part);
        points.push(part);
        return part;
      };
      const planets = [];
      for (const [radius, samples, phase, speed] of [[1,104,site.phase,.095],[.55,62,site.phase+2.1,-.16]]) {
        for (let i=0; i<samples; i++) {
          const angle = 2*Math.PI*i/samples;
          light(radius*Math.cos(angle),radius*Math.sin(angle),.033,radius===1?.86:.68,4,.08);
        }
        const body = light(0,0,radius===1?.095:.078,.99,1,.65);
        planets.push({body,radius,phase,speed});
      }
      light(0,0,.78,.58,2,.02);
      light(0,0,.28,.92,2,.21);
      light(0,0,.128,1,1,.84);
      return {site, parts, planets};
    });
  }

  update(camera, time, states) {
    const radius = camera.systemRadius;
    for (const [i,system] of this.systems.entries()) {
      const {site,parts,planets} = system;
      const state = states[i] || (i===0 ? "liberada" : "bloqueada");
      if (system.state !== state) {
        system.state = state;
        const tint = state==="liberada" ? [1,.76,.31] : state==="concluida" ? [.44,.92,.80] : [.60,.76,1];
        for (const p of parts) {
          p.r=tint[0]+(1-tint[0])*p.white;
          p.g=tint[1]+(1-tint[1])*p.white;
          p.b=tint[2]+(1-tint[2])*p.white;
        }
      }
      for (const {body,phase,speed,radius:orbit} of planets) {
        const angle = phase + speed*time;
        body.u=orbit*Math.cos(angle);
        body.v=orbit*Math.sin(angle);
      }
      for (const p of parts) {
        p.x=site.center.x+radius*p.u;
        p.y=site.center.y+SYSTEM_HEIGHT+radius*(p.u*site.slopeX+p.v*site.slopeZ);
        p.z=site.center.z+radius*p.v;
        p.length=p.size*radius;
        const facing = camera.zx*p.u + camera.zz*p.v;
        p.opacity = p.kind===4 ? p.alpha*(.78+.22*facing) : p.alpha;
      }
    }
  }
}

// Lengths are in galactic radii. Gas and dust have three independent axes;
// stars have individual positions inside the disk, central bulge and halo.
function makeSpiralGalaxy() {
  let seed = 203041;
  const random = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
  const tau = 2*Math.PI, gauss = () => Math.sqrt(-2*Math.log(Math.max(1e-9,random()))) * Math.cos(tau*random());
  const clamp = (n,a,b) => Math.max(a,Math.min(b,n));
  const mix = (a,b,t) => a+(b-a)*t;
  const cloud = 0, star = 1, beacon = 2, dust = 3, points = [];
  function add(x,y,z,tx,tz,length,width,height,rgb,opacity,kind=cloud) {
    points.push({x,y,z,tx,tz,length,width,height,r:rgb[0]/255,g:rgb[1]/255,b:rgb[2]/255,opacity,kind,phase:random()*tau});
  }
  function sampleArm() {
    const k=random(), branch=k<.40?0:k<.75?1:k<.89?2:3;
    const outer=[1.06,.97,.90,.98][branch], inner=branch>1?.30:.072;
    // A tapered tip avoids a circular, cut-off outer rim.
    const r = inner+(outer-inner)*Math.pow((random()+random()*.16)/1.16,.82);
    return galacticArm(r,branch);
  }
  function put(a,offset,up,length,width,height,color,opacity,kind=cloud,along=0) {
    add(a.x-a.tz*offset+a.tx*along,a.y+up,a.z+a.tx*offset+a.tz*along,
      a.tx,a.tz,length,width,height,color,opacity,kind);
  }
  function gasColor(r,k,vein) {
    const warm=Math.exp(-r*r/.086), knot=clamp((k-.39)*1.7,0,1);
    const blue = vein ? [125+96*knot,162+67*knot,253] : [75+46*knot,88+59*knot,169+43*knot];
    return [mix(blue[0],252,warm),mix(blue[1],191,warm),mix(blue[2],141,warm)];
  }

  // Extended emitters give the arms a bounded cross-section. Small, correlated
  // filaments sit above the diffuse gas and leave transparent channels in between.
  for(let i=0;i<6300;i++) {
    const a=sampleArm(), r=a.radius, thin=i>=2000, strand=Math.floor(random()*5)-2;
    const thread=(strand*.58 + .43*Math.sin(r*35+strand*1.6+a.branch)+.13*Math.sin(r*93+strand))*a.w;
    const offset=thin ? thread+gauss()*a.w*.14 : gauss()*a.w*.62;
    const rise=(thin?.012:0) + gauss()*(thin?.010:.021)*(.48+.55*r);
    const length=thin ? .007+.022*random() : .031+.059*random();
    const width=thin ? .0020+.0054*random() : .017+.029*random();
    const height=thin ? .0033+.0075*random() : .018+.030*random();
    const opacity=(thin ? .19+.37*random() : .17+.21*random())*(.47+.80*a.knot)*(a.branch>1?.76:1);
    put(a,offset,rise,length,width,height,gasColor(r,a.knot,thin),opacity);
  }

  // The bulge is an oblate volume of warm stars. Gas lanes in front absorb
  // its light according to depth, including at its outer silhouette.
  add(0,.004,0,1,0,.285,.260,.135,[245,169,120],.48);
  add(0,.011,0,1,0,.101,.094,.067,[255,223,167],.74);
  for(let i=0;i<840;i++) {
    const x=gauss()*.104, z=gauss()*.091, y=gauss()*.057, rr=Math.hypot(x,z,y*1.55);
    const core=Math.exp(-rr*rr/.012), size=.014+.049*random(), theta=Math.atan2(z,x)+Math.PI/2;
    const color=[mix(178,255,core),mix(130,230,core),mix(135,184,core)];
    add(x,y,z,Math.cos(theta),Math.sin(theta),size*1.24,size,size*.84,color,.026+.060*core);
  }
  // Old stellar populations occupy the interarm disk as well.
  for(let i=0;i<1650;i++) {
    const theta=random()*tau, r=.07+.87*(random()+random())/2;
    const t=theta+Math.PI/2, warm=Math.exp(-r*r/.14);
    add(r*Math.cos(theta),gauss()*.022,r*Math.sin(theta),Math.cos(t),Math.sin(t),
      .045+.085*random(),.016+.032*random(),.012+.023*random(),
      [56+90*warm,64+45*warm,112+10*warm],.033+.058*random());
  }

  // Absorbing interstellar material follows the inner edge, with narrow splits
  // that weave through luminous regions. These particles darken bodies behind them.
  for(let i=0;i<2550;i++) {
    const a=sampleArm(), r=a.radius, lane=random()<.78?0:1;
    const offset=(lane===0 ? .82+.23*Math.sin(r*39+a.branch) : -.61+.16*Math.sin(r*41))*a.w;
    const d=gauss()*.0056;
    put(a,offset+d,.010+gauss()*.008,.018+.046*random(),.0028+.009*random(),.004+.011*random(),
      r<.29?[57,34,43]:[18,22,46],(.29+.51*random())*(lane?.69:1),dust);
  }

  for(let i=0;i<70;i++) {
    const a=sampleArm(), off=gauss()*a.w*.65, up=.014+random()*.012;
    const pink=i%5===0;
    put(a,off,up,.017+random()*.021,.008+random()*.011,.009,pink?[170,91,164]:[116,160,246],.62);
    for(let j=0;j<38;j++) {
      const bright=random()>.96;
      put(a,off+gauss()*.006,up+gauss()*.006,bright?.0025:.00065,0,0,
        pink?[249,188,224]:[205,229,255],.45+.49*random(),bright?beacon:star,gauss()*.013);
    }
  }

  for(let i=0;i<46500;i++) {
    const family=random(), bright=random(), size=.00032+.0009*bright**3, kind=bright>.987 ? beacon:star;
    const alpha=.22+.62*random(), hot=random(), rStar=kind===beacon?size*2.2:size;
    if(family<.72) {
      const a=sampleArm(), band=Math.floor(random()*5)-2;
      const offset=(band*.46+.25*Math.sin(a.radius*32+band*1.6+a.branch)+gauss()*.44)*a.w;
      const warm=a.radius<.235 || hot<.085;
      const color=warm?[252,211,164]:hot>.86?[212,191,252]:[175+54*bright,199+44*bright,255];
      put(a,offset,.011+gauss()*(.013+.011*a.radius),rStar,0,0,color,alpha*(.75+.25*a.knot),kind);
    } else if(family<.86) {
      const x=gauss()*.115, z=gauss()*.103, y=gauss()*.064;
      add(x,y,z,1,0,rStar,0,0,hot>.20?[255,224,174]:[253,205,174],alpha*.77,kind);
    } else {
      const r=.08+Math.sqrt(random())*.95, a=random()*tau;
      const y=gauss()*(family>.976?.125:.026)*(1.04-.48*r);
      add(r*Math.cos(a),y,r*Math.sin(a),1,0,rStar,0,0,hot<.22?[230,205,168]:[150,175,226],alpha*.67,kind);
    }
  }
  // A few resolved clusters carry a bright pinpoint inside a wider, fainter halo.
  for(let i=0;i<118;i++) {
    const a=sampleArm(), offset=gauss()*a.w*.76, up=.020+gauss()*.027;
    const radius=.0017+.0012*random(), tint=i%7===0?[255,213,159]:[198,224,255];
    put(a,offset,up,radius*2.9,0,0,tint,.51,beacon);
    put(a,offset,up,radius*.71,0,0,[252,249,243],.97,star);
  }

  // A closed triangulated photosphere and curved ridges give the densest
  // parts of the galaxy actual surfaces, built with the same mesh builder as the ship.
  const solids = new MeshBuilder();
  solids.grid(28,64,(row,col)=>{
    const lat=-Math.PI/2+Math.PI*row/28, lon=tau*col/64;
    const cos=Math.cos(lat), nx=cos*Math.cos(lon), ny=Math.sin(lat), nz=cos*Math.sin(lon);
    const relief=1+.016*Math.sin(3*lon+.8)*cos*cos+.009*Math.sin(5*lon+2*lat)*cos;
    const q=[.158*nx*relief,.007+.090*ny*relief,.146*nz*relief];
    q.normal=unit([nx/.158,ny/.090,nz/.146]);
    q.uv=[0,Math.sin(8*nx+9*ny)*Math.cos(13*nz-5*ny)];
    return q;
  },[1,.83,.60,.81],{wrap:true,flip:true});

  for(let branch=0;branch<4;branch++) {
    for(const dark of (branch<2?[false,true]:[false])) {
      const rows=136, sides=10, frames=[];
      for(let row=0;row<=rows;row++) {
        const u=row/rows, inner=branch>1?.32:.095, end=[1.00,.92,.85,.90][branch];
        const a=galacticArm(inner+u*(end-inner),branch), r=a.radius;
        const taper=Math.min(1,u*13,(1-u)*10);
        const off=(dark?.79+.23*Math.sin(39*r+branch):-.15+.31*Math.sin(35*r+branch))*a.w;
        const lobe=.65+.35*Math.sin(37*r+branch+1.3*Math.sin(12*r));
        const width=(dark?.008+.005*r:(.010+.017*r)*lobe)*taper+.0001;
        const thick=(dark?.005:.006+.016*lobe)*taper+.0001;
        const color=dark?[28,25,48]:gasColor(r,a.knot,true);
        const alpha=(dark?.32:.23)*taper*(.33+.67*lobe);
        frames.push({a,off,width,thick,up:dark?.017:.010,color:[color[0]/255,color[1]/255,color[2]/255,alpha]});
      }
      solids.grid(rows,sides,(row,col)=>{
        const {a,off,width,thick,up}=frames[row], angle=tau*col/sides;
        const c=Math.cos(angle),s=Math.sin(angle), lateral=off+c*width;
        const q=[a.x-a.tz*lateral,a.y+up+s*thick,a.z+a.tx*lateral];
        q.normal=unit([-a.tz*c/width,s/thick,a.tx*c/width]);
        q.uv=[dark?2:1,0]; return q;
      },row=>frames[row].color,{wrap:true});
    }
  }
  return {points,solids:solids.finish()};
}
