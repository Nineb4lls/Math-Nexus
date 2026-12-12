"use strict";

// The bay opens along local +Z. The hull, rolling shutter and flying shuttle
// all use this same frame and depth buffer.
const ASTEROID_SURFACE={airless:true,asteroid:true,cor:[.075,.09,.11]};
const HANGAR_IDLE_OPEN=.68;
// Balance fin clearance under the two light strips against the lowest engine pod.
const HANGAR_MOUTH=[0,-.017,1.015],HANGAR_BERTH=[0,-.017,.575];
const HANGAR_RAILS=[.635,.816];
const HANGAR_LIGHT_DEPTHS=HANGAR_RAILS.map(z=>HANGAR_MOUTH[2]-z-.0045);
const HANGAR_RAMP=[0,-.115,1.51],HANGAR_APPROACH=[0,-.175,1.94];
const HANGAR_MOUNT=mul3(rotX(.78),mul3(rotY(-.34),rotZ(-.23)));

function asteroidGeometry(field,cols){
  const surface=new MeshBuilder(),detail=cols>=100?1:.75;
  const azimuth=[-Math.PI,-.38,.38,Math.PI],latitude=[Math.PI/2,.265,-.175,-Math.PI/2];
  // Ease the excavated lip into the surveyed radius around the airlock.
  function radius(a,b){
    const relief=heightAt(field,a/TAU+.5,.5-b/Math.PI)*1.7;
    const outside=Math.max(Math.abs(a)-.38,b-.265,-.175-b);
    return .997+relief*(.16+.84*ease(outside/.17));
  }
  for(let band=0;band<3;band++)for(let sector=0;sector<3;sector++){
    if(band===1&&sector===1)continue;
    const a0=azimuth[sector],a1=azimuth[sector+1],b0=latitude[band],b1=latitude[band+1];
    const nx=Math.max(2,Math.round((a1-a0)*22*detail)),ny=Math.max(2,Math.round((b0-b1)*22*detail));
    surface.grid(ny,nx,(row,col)=>{
      const a=a0+(a1-a0)*col/nx,b=b0+(b1-b0)*row/ny,cb=Math.cos(b),sb=Math.sin(b),ca=Math.cos(a),sa=Math.sin(a);
      const r=radius(a,b),e=.014;
      const east=cb>.012?(radius(a+e,b)-radius(a-e,b))/(2*e*cb*r):0;
      const north=(radius(a,Math.min(Math.PI/2,b+e))-radius(a,Math.max(-Math.PI/2,b-e)))/(2*e*r);
      const vertex=[1.055*r*cb*sa,.96*r*sb,r*cb*ca];
      vertex.normal=unit([(cb*sa-east*ca+north*sb*sa)/1.055,(sb-north*cb)/.96,cb*ca+east*sa+north*sb*ca]);
      vertex.uv=[a/TAU+.5,.5-b/Math.PI];return vertex;
    },WHITE_PAINT,{flip:true});
  }
  return surface.finish();
}

function hangarGeometry(){
  const housing=new MeshBuilder(),shutter=new MeshBuilder();
  const basalt=[.095,.106,.123,.29],steel=[.29,.32,.345,.53],alloy=[.51,.54,.55,.52];
  const oxidized=[.39,.285,.175,.36],deck=[.25,.26,.255,.34],dark=[.026,.048,.061,.21];
  const amber=[.97,.61,.205,1.65],ice=[.39,.82,.86,1.6];
  function quad(a,b,c,d,paint,target=housing){
    const n=unit(vcross(b.map((x,i)=>x-a[i]),d.map((x,i)=>x-a[i])));
    const offset=target.vertices.length/VERTEX_SIZE;
    for(const p of [a,b,c,d])target.vertices.push(...p,...n,0,0,...paint);
    target.indices.push(offset,offset+1,offset+2,offset,offset+2,offset+3);
  }
  function box(x0,y0,z0,x1,y1,z1,paint,target=housing){
    const a=[x0,y0,z0],b=[x1,y0,z0],c=[x1,y1,z0],d=[x0,y1,z0];
    const e=[x0,y0,z1],f=[x1,y0,z1],g=[x1,y1,z1],h=[x0,y1,z1];
    quad(e,f,g,h,paint,target);quad(b,a,d,c,paint,target);
    quad(a,e,h,d,paint,target);quad(f,b,c,g,paint,target);
    quad(h,g,c,d,paint,target);quad(a,b,f,e,paint,target);
  }
  // Concentric bevels follow the actual excavation, with an open throat,
  // two jambs and a lintel. Each loop has its own position along the tunnel.
  function opening(w,low,high,chamfer,z,curve=0){
    const corners=[[-w,low],[w,low],[w,high-chamfer],[w-chamfer,high],[-w+chamfer,high],[-w,high-chamfer]];
    const segments=[8,4,2,8,2,4],loop=[];
    for(let i=0;i<corners.length;i++){
      const a=corners[i],b=corners[(i+1)%corners.length];
      for(let j=0;j<segments[i];j++){
        const x=mix(a[0],b[0],j/segments[i]),y=mix(a[1],b[1],j/segments[i]);
        const surface=Math.sqrt(1-(x/1.055)**2-(y/.96)**2);
        loop.push([x,y,z+curve*(surface-1)]);
      }
    }
    return loop;
  }
  function connect(a,b,paint){
    for(let i=0;i<a.length;i++){const j=(i+1)%a.length;quad(a[i],a[j],b[j],b[i],paint);}
  }
  const footing=opening(.472,-.228,.324,.080,.94,1);
  const flange=opening(.468,-.224,.320,.081,1.008,1);
  const crown=opening(.435,-.201,.291,.075,1.025,.82);
  const flangeInset=opening(.379,-.159,.239,.060,1.007,.58);
  const trim=opening(.362,-.144,.220,.055,.997,.34);
  const rim=opening(.347,-.132,.205,.052,.991,.18);
  connect(footing,flange,[.30,.28,.255,.25]);connect(flange,crown,steel);connect(crown,flangeInset,alloy);
  connect(flangeInset,trim,oxidized);connect(trim,rim,steel);
  const throat=opening(.326,-.119,.186,.045,.950),back=opening(.326,-.119,.186,.045,.263);
  connect(rim,throat,basalt);connect(throat,back,dark);
  box(-.326,-.12,.240,.326,.185,.265,[.085,.116,.131,.31]);
  for(const z of HANGAR_RAILS){
    const rail=opening(.310,-.112,.171,.045,z);
    connect(opening(.328,-.120,.187,.045,z),rail,[.22,.285,.303,.43]);
    connect(rail,opening(.310,-.112,.171,.045,z-.026),basalt);
    box(-.124,.157,z,.124,.169,z+.009,[.25,.48,.54,1.55]);
  }
  for(const side of [-1,1]){
    const x=side*.368;
    box(x-.018,-.109,.957,x+.018,.097,.979,basalt);
    box(x-.010,-.076,.979,x+.010,.063,.985,amber);
    for(const z of [.56,.72,.86])box(side*.291-.012,.035,z,side*.291+.012,.070,z+.031,ice);
  }
  for(const x of [-.22,0,.22]){
    const z=.993-x*x*.42;
    box(x-.049,.240,z,x+.049,.255,z+.009,amber);
  }
  // The runway is bedded into the sill and projects away from the curved surface.
  const deckY=z=>-.126-Math.max(0,z-.96)*.232;
  const edge=z=>.318-Math.max(0,z-.98)*.12;
  function runwayStrip(x0,x1,z0,z1,lift,paint){
    quad([x0(z0),deckY(z0)+lift,z0],[x0(z1),deckY(z1)+lift,z1],[x1(z1),deckY(z1)+lift,z1],[x1(z0),deckY(z0)+lift,z0],paint);
  }
  const left=z=>-edge(z),right=z=>edge(z);
  runwayStrip(left,right,.54,1.57,0,deck);
  for(const side of [-1,1]){
    const rail=z=>side*edge(z);
    quad([rail(.98),deckY(.98),.98],[rail(1.57),deckY(1.57),1.57],
      [rail(1.57),deckY(1.57)-.040,1.57],[rail(.98),deckY(.98)-.061,.98],basalt);
    runwayStrip(z=>rail(z)-.017,z=>rail(z)+.017,.98,1.57,.004,alloy);
    for(const z of [1.01,1.16,1.31,1.46]){
      runwayStrip(s=>rail(s)-.014,s=>rail(s)+.014,z,z+.062,.008,ice);
    }
    const x=side*.206;
    quad([x,-.25,1.46],[x,-.27,1.46],[x,-.44,.882],[x,-.383,.886],steel);
  }
  for(const z of [1.12,1.29,1.46])runwayStrip(s=>-edge(s)+.036,s=>edge(s)-.036,z,z+.011,.004,basalt);
  quad([left(1.57),deckY(1.57)-.04,1.57],[right(1.57),deckY(1.57)-.04,1.57],
    [right(1.57),deckY(1.57),1.57],[left(1.57),deckY(1.57),1.57],oxidized);
  for(const x of [-.17,-.075,.02,.115]){
    runwayStrip(z=>x+(z-1.5)*.42,z=>x+.038+(z-1.5)*.42,1.505,1.552,.005,[.74,.52,.235,.31]);
  }
  // A small service gallery tucks into the shoulder of the rock.
  box(.355,-.05,.685,.626,.148,.871,steel);
  box(.371,-.026,.867,.611,.095,.893,basalt);
  for(const x of [.394,.469,.544])box(x,.016,.893,x+.047,.072,.898,ice);
  box(.377,.148,.705,.605,.168,.848,alloy);
  box(.406,.166,.729,.564,.205,.806,basalt);
  for(const x of [.424,.464,.504,.544])box(x,.203,.736,x+.011,.221,.799,steel);
  box(.514,.21,.756,.557,.255,.80,oxidized);
  box(.526,.255,.767,.545,.455,.786,alloy);
  box(.522,.449,.763,.55,.473,.791,amber);
  // One rigid slat is instanced up the opening and disappears behind the lintel.
  box(-.347,-.032,-.013,.347,.032,.006,steel,shutter);
  box(-.346,-.031,.006,.346,-.023,.010,basalt,shutter);
  box(-.021,-.021,.007,-.004,.023,.012,oxidized,shutter);
  return {housing:housing.finish(),slat:shutter.finish()};
}

function stationEye(pose,local){
  const offset=apply3(pose.rotation,local);
  return offset.map((n,i)=>pose.center[i]+n*pose.size);
}
function hangarShadow(x,y,z,sun){
  if(z<.53)return 0;
  const coverage=(edge,pad)=>1-ease((edge+pad)/(2*pad));
  let shadow=0;
  if(sun[2]>.025){
    const t=(.976-z)/sun[2];
    if(t>0&&t<.66){
      const edge=Math.max(Math.abs(x+t*sun[0])-.440,Math.abs(y+t*sun[1]-.045)-.247);
      shadow=coverage(edge,.025+.07*t);
    }
  }
  const slope=sun[1]+.232*sun[2];
  if(Math.abs(slope)>.025){
    const t=(.09672-y-.232*z)/slope;
    if(t>0&&t<1.2){
      const hitZ=z+t*sun[2],width=.318-Math.max(0,hitZ-.98)*.12;
      const edge=Math.max(Math.abs(x+t*sun[0])-width,.96-hitZ,hitZ-1.57);
      shadow=Math.max(shadow,coverage(edge,.019+.058*t));
    }
  }
  return shadow;
}
function stationProjection(scene,eye){
  const k=scene.camera.f/-eye[2];
  return {x:scene.w/2+eye[0]*k,y:scene.h/2-eye[1]*k,k,depth:-eye[2]};
}
function hangarFacesViewer(pose){
  return vdot(pose.rotation.slice(6,9),unit(pose.center.map(v=>-v)))>=.33;
}
function asteroidPose(scene,cam){
  const body=scene.worlds[WORKSHOP_INDEX],chart=scene.chart;
  const center=[body.x-cam.x,cam.y-body.y,cam.z-body.z],light=scene.lightAt(body);
  // Mount the hangar on the sunward hemisphere, relative to the orbital plane.
  // Turning the chart or flying around it reveals the other side of the rock.
  const north=[-chart.nx,chart.ny,chart.nz],east=unit(vcross(north,light));
  const surface=mul3([...east,...vcross(light,east),...light],HANGAR_MOUNT);
  const inspection=scene.workshopTurn??scene.planetRotation(WORKSHOP_INDEX);
  return {center,size:body.r,radius:body.r*cam.f/-center[2],rotation:mul3(inspection,surface),light};
}
