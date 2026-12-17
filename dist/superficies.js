"use strict";
const MATERIAL={planet:0,ship:1,ring:2,air:3,jet:4,star:5,bay:6,glow:7,beam:8};
const SUN=unit([-.76,.55,.36]);
const ORBIT_VERTEX=`
precision highp float;
precision highp int;
attribute vec3 position, normal;
attribute vec2 texcoord;
attribute vec4 paint;
uniform vec3 center;
uniform vec4 projection;
uniform mat3 orientation;
uniform float size, thrust;
uniform int kind;
varying vec3 eyePosition, localPosition, eyeNormal;
varying vec2 uv;
varying vec4 coating;
void main(){
  vec3 p=position;
  if(kind==3)p*=1.105;
  if(kind==4)p.x+=texcoord.x*1.5*(1.-thrust);
  vec3 eye=center+orientation*p*size;
  eyePosition=eye; localPosition=p; eyeNormal=orientation*normal; uv=texcoord; coating=paint;
  gl_Position=vec4(eye.x*projection.x,eye.y*projection.y,eye.z*projection.z+projection.w,-eye.z);
}`;
const ORBIT_FRAGMENT=`
precision highp float;
precision highp int;
uniform sampler2D albedo, terrain;
uniform bool decal;
uniform vec3 center,tint,ringAxis,sun;
uniform mat3 orientation;
uniform float size,alpha,thrust,chartFill,modelShade,whiteGlow;
uniform bool ovni;
uniform vec4 bayPlane;
uniform int kind;
uniform vec3 surfaceFx;
uniform mat3 palette;
varying vec3 eyePosition, localPosition, eyeNormal;
varying vec2 uv;
varying vec4 coating;
float band(float r){
  float edges=smoothstep(1.245,1.283,r)*(1.-smoothstep(1.67,1.725,r));
  float gap=1.-.95*exp(-pow(abs(r-1.511)/.018,2.));
  float width=.003;
#ifdef FILTER_RINGS
  width=max(width,fwidth(r));
#endif
  float coarse=1.-smoothstep(.8,3.2,width*118.),fine=1.-smoothstep(.8,3.2,width*242.);
  return edges*gap*(.59+.22*coarse*cos(118.*r)+.10*fine*cos(242.*r));
}
// Project the lip and inclined landing deck toward the rock along the sun ray.
float hangarShadow(vec3 p,vec3 s){
  if(p.z<.53)return 0.;
  float shadow=0.;
  if(s.z>.025){
    float t=(.976-p.z)/s.z;
    if(t>0.&&t<.66){
      vec2 h=p.xy+t*s.xy;
      float pad=.025+.07*t;
      shadow=1.-smoothstep(-pad,pad,max(abs(h.x)-.440,abs(h.y-.045)-.247));
    }
  }
  float slope=s.y+.232*s.z;
  if(abs(slope)>.025){
    float t=(.09672-p.y-.232*p.z)/slope;
    if(t>0.&&t<1.2){
      vec2 h=p.xz+t*s.xz;
      float pad=.019+.058*t;
      float edge=max(abs(h.x)-(.318-max(0.,h.y-.98)*.12),max(.96-h.y,h.y-1.57));
      shadow=max(shadow,1.-smoothstep(-pad,pad,edge));
    }
  }
  return shadow;
}
void main(){
  vec3 v=normalize(-eyePosition),n=normalize(eyeNormal),s=sun,col=vec3(0.);
  float opacity=alpha;
  if(kind==0){
    vec3 radial=normalize(localPosition);
    vec3 tangent=normalize(vec3(radial.z+.00001,0.,-radial.x));
    vec3 south=cross(tangent,radial);
    vec2 slope=texture2D(terrain,uv).rg*2.-1.;
    vec3 detail=orientation*normalize(tangent*slope.x+south*slope.y+radial*sqrt(max(.025,1.-dot(slope,slope))));
    n=normalize(mix(n,detail,.53));
    vec3 base=palette*texture2D(albedo,uv).rgb;
    float nd=dot(n,s),nv=clamp(dot(normalize(orientation*radial),v),0.,1.);
    float phase=dot(orientation*radial,s);
    float direct=smoothstep(-.17,.82,nd)*(.21+.79*smoothstep(-.22,.36,phase));
    float shadow=1.;
    if(surfaceFx.x>.5){
      vec3 point=orientation*localPosition;
      float d=dot(ringAxis,s);
      if(abs(d)>.025){
        float t=-dot(ringAxis,point)/d;
        if(t>0.)shadow-=.60*band(length(point+s*t));
      }
    }
    if(surfaceFx.x<-.5){
      vec3 localSun=vec3(dot(orientation[0],s),dot(orientation[1],s),dot(orientation[2],s));
      shadow-=.67*hangarShadow(localPosition,localSun);
    }
    col=base*(vec3(.13,.16,.235)+shadow*direct*vec3(1.075,.995,.88));
    col+=base*chartFill*(.16+.14*max(0.,dot(n,normalize(vec3(-.20,.30,.94)))));
    col+=base*.047*max(0.,dot(n,normalize(vec3(.65,-.2,.8))));
    float rim=pow(1.-nv,3.65);
    col+=tint*rim*(.16+.42*smoothstep(-.43,.76,nd));
    if(surfaceFx.y>.5)col+=vec3(.55,.82,.92)*.19*pow(max(0.,dot(n,normalize(s+v))),24.)*direct;
    if(surfaceFx.z>.5)col+=base*smoothstep(.06,.52,base.r-base.b)*(.34+.68*(1.-direct));
    col=mix(col,vec3(1.),whiteGlow*(.08+.22*(1.-nv)*(1.-nv)));
  }else if(kind==1){
    float nd=max(dot(n,s),0.),nv=clamp(dot(n,v),0.,1.),gloss=coating.a;
    vec3 ref=reflect(-v,n),halfway=normalize(s+v);
    float fill=max(0.,dot(n,normalize(vec3(.42,-.15,.89))));
    vec3 pigment=coating.rgb;
    if(decal){
      if(min(uv.x,uv.y)<0.||max(uv.x,uv.y)>1.)discard;
      vec4 ink=texture2D(albedo,uv);
      opacity*=ink.a;
      pigment=ink.rgb;
    }
    col=pigment*(vec3(.32,.36,.41)+vec3(.83,.77,.65)*nd+vec3(.22,.24,.26)*fill+.10*max(n.y,0.));
    float lip=abs(length((localPosition.xz-vec2(.035,0.))/vec2(.60,.367))-1.);
    float seat=exp(-lip*10.)*smoothstep(.08,.28,localPosition.y)*(1.-smoothstep(.32,.42,localPosition.y));
    col*=1.-.26*seat;
    if(gloss>.85&&gloss<1.3){
      float sky=smoothstep(-.20,.76,ref.y+.26*ref.z);
      // Custom glass uses gloss 1.1. Keep the sky tint on older ships.
      col=gloss>1.05?coating.rgb*(.18+.92*sky):mix(vec3(.016,.073,.122),vec3(.072,.46,.53),sky);
      float horizon=ref.y+.19*ref.x+.12*ref.z;
      float offset=(horizon-.48)/.14;
      float ribbon=exp(-offset*offset)*smoothstep(-.55,.38,ref.z);
      col+=vec3(.16,.31,.34)*ribbon+vec3(.30,.52,.57)*pow(1.-nv,3.4);
      col+=vec3(.25,.34,.31)*smoothstep(.78,.98,dot(ref,normalize(vec3(-.48,.85,.17))));
    }else if(gloss<.85){
      // Several paints have gloss exactly 0.40. A hard cutoff here made the
      // reflection switch on and off across a single painted triangle.
      float metal=smoothstep(.40,.54,gloss);
      float reflection=smoothstep(-.12,.62,ref.y+.18*ref.z);
      col+=vec3(.15,.18,.19)*reflection*(gloss*metal);
    }
    col+=vec3(1.,.94,.81)*(.14+.63*min(gloss,1.))*pow(max(dot(n,halfway),0.),mix(22.,110.,min(gloss,1.)));
    col+=vec3(.22,.38,.49)*pow(1.-nv,4.)*(.30+gloss*.4);
    if(gloss>1.4)col=mix(coating.rgb*1.09,vec3(.94,.99,1.),.80*clamp(thrust,0.,1.));
    if(chartFill<0.)col*=gloss>1.4?.72:.93;
    if(ovni){
      // Balance the two soft lights on the white ceramic in every viewing direction.
      vec3 normal=dot(n,v)<0.?-n:n;
      vec3 r=reflect(-v,normal);
      vec3 key=normalize(vec3(-.855,.545,.245)),rim=normalize(vec3(.74,.37,-.43));
      float f=pow(1.-clamp(dot(normal,v),0.,1.),3.);
      float sunAmount=clamp(.81*dot(normal,key)+.14,0.,1.);
      float side=pow(max(0.,dot(normal,rim)),3.);
      float sky=smoothstep(-.10,.82,r.y);
      float window=(r.y-.38+.12*r.x)/.115;
      float line=exp(-window*window)*smoothstep(-.45,.4,r.z);
      float highlight=max(0.,dot(r,key)),spec=pow(highlight,39.),tight=pow(highlight,126.);
      float reflected=pow(max(0.,dot(r,normalize(vec3(-.68,.31,.75)))),24.);
      float blue=pow(max(0.,dot(r,normalize(vec3(.44,.56,-.66)))),14.);
      if(gloss>1.4){
        col=mix(pigment,vec3(1.),.29*thrust);
      }else if(gloss>.86){
        vec3 glassTone=gloss>1.04?pigment:vec3(.026,.5,.56);
        vec3 reflection=gloss>1.04?mix(glassTone,vec3(1.),.36):vec3(.24,.82,1.);
        col=mix(vec3(.009,.025,.055)+glassTone*.07,glassTone,sky);
        col+=reflection*(.58*f+.12*line+.17*blue+.24*pow(max(0.,-normal.y),3.));
        col+=vec3(.88,1.,1.)*(.43*tight+.26*spec+.14*reflected);
      }else{
        float top=.5+.5*normal.y;
        vec3 warm=vec3(1.,.944,.84);
        vec3 bounce=mix(vec3(.20,.23,.395),vec3(.435,.473,.623),top);
        col=pigment*(bounce+sunAmount*warm*.752+vec3(.207,.271,.493)*side);
        col+=warm*gloss*(.33*spec+.62*tight+.29*reflected)+vec3(.46,.6,1.)*blue*gloss;
        col+=gloss*(.14*line+.048*sky*sky)*vec3(.76,.85,1.);
        col+=mix(vec3(.34,.62,1.),vec3(.83,.82,1.),top)*f*(.22+.33*gloss);
        col+=vec3(.23,.33,.66)*side*gloss;
        float rad=length(localPosition.xz);
        float contact=1.-smoothstep(.594,.746,rad);
        float shadow=1.-smoothstep(.27,.63,length(localPosition.xz-vec2(.24,-.048)));
        float mask=smoothstep(.069,.16,localPosition.y)*(1.-smoothstep(.273,.279,localPosition.y));
        col*=1.-vec3(.43,.37,.286)*max(shadow,contact)*mask;
        col+=vec3(.0,.36,.4)*(1.-smoothstep(.3,.665,rad))*(1.-smoothstep(-.294,-.178,localPosition.y))*(.75+.5*thrust);
        vec3 excess=max(col-.90,vec3(0.));
        col=min(col,vec3(.90))+.1*(1.-exp(-excess*8.));
      }
    }
    col*=modelShade;
    // The lintel casts a moving shadow across the hull, leaving the jets lit.
    float depth=dot(bayPlane,vec4(eyePosition,1.));
    if(depth>0.&&gloss<1.4){
      float shade=smoothstep(0.,.24,depth);
      col=col*(1.-.33*shade)+vec3(.20,.30,.34)*shade*(1.-shade);
      // Soft highlights travel over the canopy as it passes the ceiling strips.
      vec2 gap=abs(vec2(depth)-vec2(${HANGAR_LIGHT_DEPTHS.join(",")}));
      float light=(1.-smoothstep(0.,.09,min(gap.x,gap.y)))*max(0.,dot(n,orientation[1]));
      col+=vec3(.095,.17,.19)*light*(.25+.75*gloss);
    }
    col=mix(col,vec3(1.),whiteGlow*(.22+.20*(1.-nv)*(1.-nv)));
  }else if(kind==2){
    float r=uv.x;
    vec3 pos=orientation*localPosition;
    float front=dot(pos,s),perp=length(pos-s*front);
    float lit=front<0.?mix(.42,1.,smoothstep(.91,1.035,perp)):1.;
    col=mix(vec3(.60,.52,.71),vec3(1.,.85,.80),.48+.35*cos(34.*r))*lit;
    opacity*=band(r);
  }else if(kind==3){
    float impact=length(cross(normalize(eyePosition),center))/size;
    float glow=exp(-max(0.,impact-1.)*(34.-14.*whiteGlow))*(1.-smoothstep(1.065,1.105,impact));
    vec3 rad=normalize(orientation*localPosition);float lit=smoothstep(-.65,.85,dot(rad,s));
    col=mix(tint,vec3(.99,.80,.58),lit*.28);
    col=mix(col,vec3(1.),.88*whiteGlow);
    opacity*=glow*(.26+.32*lit+.22*whiteGlow);
  }else if(kind==5){
    float limb=pow(clamp(dot(n,v),0.,1.),.56);
    col=palette*(texture2D(albedo,uv).rgb*mix(vec3(.99,.61,.41),vec3(1.045,1.055,1.05),limb));
  }else if(kind==6){
    if(eyePosition.z> -2.1)discard;
    col=coating.rgb;
    vec3 materialMap=texture2D(albedo,fract(uv)).rgb;
    if(coating.a<-.5){
      col*=.40+1.28*materialMap.g;
    }else if(coating.a<1.5){
      col*=coating.a>.70?.30+1.30*materialMap.b:.45+1.02*materialMap.r;
      vec3 halfRay=normalize(s+v);
      col+=vec3(.75,.80,.84)*(.033+.13*coating.a)*pow(max(0.,dot(n,halfRay)),22.);
      if(localPosition.y<.30){
        col*=1.-.71*texture2D(terrain,localPosition.xz/5.6+.5).r;
      }
    }
  }else if(kind==8){
    col=tint;
    opacity*=smoothstep(.15,.43,uv.y)*(.28+.72*(1.-uv.y))*(.45+.55*pow(1.-min(1.,abs(dot(n,v))),3.));
  }else if(kind==7){
    col=tint;
    opacity*=pow(max(-dot(n,v),0.),6.);
  }else{
    float tail=pow(1.-uv.x,1.38);
    col=mix(vec3(.10,.53,1.),vec3(.73,1.,1.),pow(1.-uv.x,4.));
    opacity*=tail*(.09+.49*smoothstep(0.,.82,max(0.,dot(n,v))));
  }
  if(opacity<.004)discard;
  float dither=fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))))-.5;
  gl_FragColor=vec4(clamp(col+dither/255.,0.,1.)*opacity,opacity);
}`;

function readImagePixels(image,w,h){
  if(!image.complete||!image.naturalWidth)return null;
  const canvas=document.createElement("canvas");canvas.width=w;canvas.height=h;
  const c=canvas.getContext("2d",{willReadFrequently:true});c.imageSmoothingQuality="high";c.drawImage(image,0,0,w,h);
  try{return c.getImageData(0,0,w,h).data;}catch{return null;}
}
class OrbitRenderer {
  constructor(canvas,backup,textures,materials,starTexture,{modelsOnly=false}={}){
    this.canvas=canvas;this.backup=backup;this.textures=textures;this.materials=materials;
    this.topology=textures.map(()=>({field:null,meshes:new Map()}));
    this.gl=canvas.getContext("webgl",{alpha:true,antialias:true,depth:true,premultipliedAlpha:true,powerPreference:"low-power"});
    this.starTexture=starTexture;this.software=new OrbitRaster(backup,[...textures,starTexture]);
    if(!modelsOnly){this.atmosphere=planetGeometry(null,80,44);this.rings=ringGeometry();this.setShuttle();}
    this.setup();
    canvas.addEventListener("webglcontextlost",event=>{event.preventDefault();this.fallback();});
    canvas.addEventListener("webglcontextrestored",()=>this.setup());
  }
  fallback(){this.ready=false;this.canvas.hidden=true;this.backup.hidden=false;}
  releaseMesh(mesh){
    const buffers=this.buffers?.get(mesh);
    if(buffers){for(const buffer of buffers)this.gl.deleteBuffer(buffer);this.buffers.delete(mesh);}
    if(this.boundMesh===mesh)this.boundMesh=null;
  }
  // The pointer preview belongs only to the workshop view. Keep it out of
  // the outfit and hit-test list so a click can never select the preview.
  setDecalPreview(decal){
    const old=this.decalPreview,signature=decal&&JSON.stringify(decal);
    if(old?old.signature===signature:!decal)return false;
    if(old)this.releaseMesh(old.mesh);
    const patch=decal&&ShipDecals.patch(this.ship,this.outfit,decal);
    if(patch){patch.signature=signature;patch.image=ShipDecals.artwork(decal);}
    this.decalPreview=patch;
    return !!(old||patch);
  }
  setShuttle(input){
    if(this.decalPreview)this.setDecalPreview(null);
    const outfit=shipOutfit(input);
    const disc=outfit.model==="ovni";
    const {decals:stickers,mountPoses,...fittings}=outfit.ovniKit||{};
    const poseKey=disc?JSON.stringify(mountPoses||{}):null;
    const moving=this.mountPoseKey!==poseKey;
    this.mountPoseKey=poseKey;
    const fitKey=disc?JSON.stringify([outfit.ovniPaint,fittings]):null;
    const rebuild=!this.outfit||this.outfit.model!==outfit.model||this.ovniFitKey!==fitKey||
      (!disc&&Object.keys(outfit).some(part=>!["decals","ovniKit","ovniPaint"].includes(part)&&this.outfit[part]!==outfit[part]));
    this.ovniFitKey=fitKey;
    const decals=(disc?stickers:outfit.decals)||[],key=JSON.stringify(decals);
    if(!rebuild&&!moving&&this.decalKey===key)return;
    if(rebuild){
      for(const model of [this.ship,this.distantShip]){
        if(!model)continue;
        for(const mesh of [model.hull,model.exhaust,model.belt,model.foot,...(model.movingParts||[])])if(mesh)this.releaseMesh(mesh);
        for(const patch of model.decals||[])if(patch)this.releaseMesh(patch.mesh);
      }
      const build=polished=>disc?ovniGeometry(polished,outfit.ovniPaint,outfit.ovniKit):shuttleGeometry(polished,outfit);
      this.ship=build(true);this.distantShip=build(false);
    }
    for(const model of [this.ship,this.distantShip]){
      if(!rebuild&&moving&&disc){
        const changed=positionOvniMounts(model,mountPoses);
        // Only upload the edited spans. The deck, cabin and light belt stay intact.
        const buffers=this.ready&&this.buffers.get(model.hull);
        if(buffers&&changed.length){
          const gl=this.gl;
          gl.bindBuffer(gl.ARRAY_BUFFER,buffers[0]);
          for(const {offset,source} of changed){
            gl.bufferSubData(gl.ARRAY_BUFFER,offset*4,model.hull.vertices.subarray(offset,offset+source.length));
          }
        }
      }
      const prev=model.decals||[];
      model.decals=decals.map((d,i)=>{
        const signature=JSON.stringify(d)+(model.mounts?.[d.part]?.signature||"");
        if(prev[i]?.signature===signature)return prev[i];
        const patch=ShipDecals.patch(model,outfit,d);
        if(patch){patch.signature=signature;patch.image=ShipDecals.artwork(d);}
        return patch;
      });
      prev.forEach((patch,i)=>{if(patch&&patch!==model.decals[i])this.releaseMesh(patch.mesh);});
    }
    this.boundMesh=null;this.decalKey=key;this.outfit=outfit;
  }
  setup(){
    const gl=this.gl;if(!gl){this.fallback();return;}
    const shader=(type,src)=>{
      const s=gl.createShader(type);gl.shaderSource(s,src);gl.compileShader(s);
      if(!gl.getShaderParameter(s,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(s));return s;
    };
    try{
      const derivatives=gl.getExtension("OES_standard_derivatives")?"#extension GL_OES_standard_derivatives : enable\n#define FILTER_RINGS\n":"";
      this.anisotropy=gl.getExtension("EXT_texture_filter_anisotropic");
      this.textureLimit=gl.getParameter(gl.MAX_TEXTURE_SIZE);
      this.filterLevel=this.anisotropy?Math.min(4,gl.getParameter(this.anisotropy.MAX_TEXTURE_MAX_ANISOTROPY_EXT)):1;
      this.bufferLimit=Math.min(gl.getParameter(gl.MAX_RENDERBUFFER_SIZE),...gl.getParameter(gl.MAX_VIEWPORT_DIMS));
      const program=gl.createProgram(),vs=shader(gl.VERTEX_SHADER,ORBIT_VERTEX),fs=shader(gl.FRAGMENT_SHADER,derivatives+ORBIT_FRAGMENT);
      gl.attachShader(program,vs);gl.attachShader(program,fs);gl.linkProgram(program);
      if(!gl.getProgramParameter(program,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(program));
      gl.useProgram(program);gl.deleteShader(vs);gl.deleteShader(fs);
      this.u={};this.attributes={};
      for(const k of ["center","orientation","projection","size","alpha","kind","surfaceFx","palette","tint","ringAxis","sun","albedo","terrain","thrust","chartFill","modelShade","whiteGlow","bayPlane","decal","ovni"])this.u[k]=gl.getUniformLocation(program,k);
      for(const k of ["position","normal","texcoord","paint"]){const loc=gl.getAttribLocation(program,k);this.attributes[k]=loc;gl.enableVertexAttribArray(loc);}
      gl.uniform1i(this.u.albedo,0);gl.uniform1i(this.u.terrain,1);gl.uniform3fv(this.u.sun,SUN);
      gl.enable(gl.DEPTH_TEST);gl.depthFunc(gl.LEQUAL);gl.enable(gl.BLEND);gl.blendFunc(gl.ONE,gl.ONE_MINUS_SRC_ALPHA);
      gl.clearColor(0,0,0,0);gl.clearDepth(1);
      this.buffers=new WeakMap();this.gpuTextures=new WeakMap();this.boundMesh=null;this.bayShadowTexture=null;this.uploadedShadow=null;
      this.dummy=gl.createTexture();gl.bindTexture(gl.TEXTURE_2D,this.dummy);
      gl.texImage2D(gl.TEXTURE_2D,0,gl.RGB,1,1,0,gl.RGB,gl.UNSIGNED_BYTE,new Uint8Array([128,128,128]));gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR);
      this.ready=true;this.initError=null;this.canvas.hidden=false;this.backup.hidden=true;
    }catch(error){this.initError=String(error);this.fallback();}
  }
  resize(w,h,density){
    this.frameWidth=w;this.frameHeight=h;
    const budget=Math.max(5600000,Math.min(8300000,w*h));
    this.bestScale=Math.min(Math.max(1.55,density*1.10),3,Math.sqrt(budget/(w*h)),(this.bufferLimit||8192)/Math.max(w,h));
    this.floorScale=Math.min(this.bestScale,Math.max(1.10,Math.min(1.65,density)));
    this.period=0;this.intervals=0;this.fastPeriods=0;this.setScale(this.bestScale);
  }
  setScale(scale){
    this.scale=scale;
    const w=Math.max(1,Math.round(this.frameWidth*scale)),h=Math.max(1,Math.round(this.frameHeight*scale));
    if(this.canvas.width!==w)this.canvas.width=w;
    if(this.canvas.height!==h)this.canvas.height=h;
  }
  adapt(ms){
    if(!this.ready||ms<=0||ms>450)return;
    this.period+=ms;this.intervals++;
    if(this.period<1650||this.intervals<12)return;
    const average=this.period/this.intervals;
    this.period=0;this.intervals=0;
    this.fastPeriods=average<40?this.fastPeriods+1:0;
    if(average>60&&this.scale>this.floorScale)this.setScale(Math.max(this.floorScale,this.scale*.86));
    else if(this.fastPeriods>=3&&this.scale<this.bestScale){this.setScale(Math.min(this.bestScale,this.scale*1.12));this.fastPeriods=0;}
  }
  geometry(i,radius,make=planetGeometry){
    const source=this.topology[i],im=this.materials[i];
    if(!source.field&&im.complete&&im.naturalWidth){
      const w=512,h=256,data=readImagePixels(im,w,h),pixels=new Uint8Array(w*h);
      if(data){for(let j=0;j<pixels.length;j++)pixels[j]=data[j*4+2];}
      else pixels.fill(128);
      source.field={w,h,pixels};source.meshes.clear();
    }
    const segments=this.ready?(radius>185?208:radius>70?104:56):(radius>130?88:48);
    if(!source.meshes.has(segments))source.meshes.set(segments,make(source.field,segments,Math.round(segments*.54)));
    return source.meshes.get(segments);
  }
  texture(image,decal=false){
    const gl=this.gl;
    if(this.gpuTextures.has(image))return this.gpuTextures.get(image);
    if(!decal&&(!image.complete||!image.naturalWidth))return this.dummy;
    const tex=gl.createTexture();gl.bindTexture(gl.TEXTURE_2D,tex);
    let pixels=image;
    if(image.naturalWidth>this.textureLimit||image.naturalHeight>this.textureLimit){
      pixels=document.createElement("canvas");const ratio=this.textureLimit/Math.max(image.naturalWidth,image.naturalHeight);
      pixels.width=Math.max(1,Math.round(image.naturalWidth*ratio));pixels.height=Math.max(1,Math.round(image.naturalHeight*ratio));
      const context=pixels.getContext("2d");context.imageSmoothingQuality="high";context.drawImage(image,0,0,pixels.width,pixels.height);
    }
    const format=decal?gl.RGBA:gl.RGB;
    try{gl.texImage2D(gl.TEXTURE_2D,0,format,format,gl.UNSIGNED_BYTE,pixels);}
    catch{gl.deleteTexture(tex);this.fallback();return this.dummy;}
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,decal?gl.CLAMP_TO_EDGE:gl.REPEAT);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);gl.generateMipmap(gl.TEXTURE_2D);
    if(this.anisotropy)gl.texParameterf(gl.TEXTURE_2D,this.anisotropy.TEXTURE_MAX_ANISOTROPY_EXT,this.filterLevel);
    this.gpuTextures.set(image,tex);return tex;
  }
  bind(mesh){
    if(this.boundMesh===mesh)return;
    const gl=this.gl;let buffers=this.buffers.get(mesh);
    if(!buffers){
      buffers=[gl.createBuffer(),gl.createBuffer()];gl.bindBuffer(gl.ARRAY_BUFFER,buffers[0]);gl.bufferData(gl.ARRAY_BUFFER,mesh.vertices,gl.STATIC_DRAW);
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,buffers[1]);gl.bufferData(gl.ELEMENT_ARRAY_BUFFER,mesh.indices,gl.STATIC_DRAW);this.buffers.set(mesh,buffers);
    }else{gl.bindBuffer(gl.ARRAY_BUFFER,buffers[0]);gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,buffers[1]);}
    const a=this.attributes,stride=VERTEX_SIZE*4;
    gl.vertexAttribPointer(a.position,3,gl.FLOAT,false,stride,0);gl.vertexAttribPointer(a.normal,3,gl.FLOAT,false,stride,12);
    gl.vertexAttribPointer(a.texcoord,2,gl.FLOAT,false,stride,24);gl.vertexAttribPointer(a.paint,4,gl.FLOAT,false,stride,32);this.boundMesh=mesh;
  }
  begin(w,h,focal,chartFill){
    this.w=w;this.h=h;this.focal=focal;this.chartFill=chartFill;this.solid=[];this.transparent=[];
  }
  star(center,r,orientation,alpha=1,blue=false){
    const palette=blue?[.12,.39,1, .09,.81,.18, 1,.08,0]:null;
    this.solid.push({kind:MATERIAL.star,palette,center,size:r,mesh:this.atmosphere,orientation,i:this.textures.length,alpha,tint:[1,.7,.2],ringAxis:[0,1,0],thrust:1,light:SUN});
  }
  planet(i,center,r,screenR,orientation,ringRotation,alpha,light,world=WORLDS[i],whiteGlow=0){
    const axis=ringRotation.slice(3,6),base={center,size:r,i,world,alpha,tint:world.cor,ringAxis:axis,thrust:1,light};
    this.solid.push({...base,kind:MATERIAL.planet,mesh:this.geometry(i,screenR),orientation,whiteGlow});
    if(!world.airless)this.transparent.push({...base,kind:MATERIAL.air,mesh:this.atmosphere,orientation,whiteGlow});
    if(world.rings)this.transparent.push({...base,kind:MATERIAL.ring,mesh:this.rings,orientation:ringRotation});
  }
  shuttle(center,size,orientation,thrust,light,still=false,heat=0,gear=0,suspension=0,whiteGlow=0,bayPlane=null){
    const cmd={center,size,orientation,thrust,shuttle:true,i:0,alpha:1,tint:[.4,.8,1],ringAxis:[0,1,0],light};
    const model=(this.ready||still)&&size*this.focal/Math.max(.11,-center[2])>32?this.ship:this.distantShip;
    if(model.belt)return submitOvni(this,model,cmd,heat,gear,suspension,whiteGlow,bayPlane);
    // The hull draw uses this channel for the emissive nozzle faces, the jet draw for exhaust length.
    this.solid.push({...cmd,thrust:heat,kind:MATERIAL.ship,mesh:model.hull,whiteGlow,bayPlane});
    for(const patch of model.decals||[]){
      if(patch)this.solid.push({...cmd,kind:MATERIAL.ship,mesh:patch.mesh,decal:patch.image,whiteGlow,bayPlane});
    }
    const preview=this.decalPreview;
    if(preview&&model===this.ship)this.solid.push({...cmd,kind:MATERIAL.ship,mesh:preview.mesh,decal:preview.image,alpha:.72});
    if(whiteGlow>0)this.glow(center,size*2.12,[1,1,1],.40*whiteGlow);
    if(gear>0)this.solid.push({...cmd,thrust:0,kind:MATERIAL.ship,mesh:landingGearGeometry(gear,suspension)});
    if(thrust>0)this.transparent.push({...cmd,kind:MATERIAL.jet,mesh:model.exhaust});
  }
  paintedModel(mesh,center,orientation,light,size=1,shade=1){
    this.solid.push({kind:MATERIAL.ship,mesh,center,orientation,light,size,shade,alpha:1,thrust:0,tint:[0,0,0],ringAxis:[0,1,0]});
  }
  // A soft, depth-tested shell around an emissive model, shared by all lights.
  glow(center,size,tint,alpha){
    this.glowMesh??=planetGeometry(null,12,8);
    this.transparent.push({kind:MATERIAL.glow,mesh:this.glowMesh,center,size,tint,alpha,
      orientation:IDENTITY3,light:[0,0,1],ringAxis:[0,1,0],thrust:0});
  }
  workshop(mesh,camera){
    const shadowKey=[this.outfit.model,this.outfit.wings,this.outfit.engine,this.outfit.fin,this.outfit.nose,this.outfit.cockpit,...SHIP_AXES.map(key=>this.outfit[key])].join("/");
    if(this.shadowKey!==shadowKey){this.floorShadow=workshopShadow(this.distantShip.hull);this.shadowKey=shadowKey;}
    this.solid.push({kind:MATERIAL.bay,mesh,center:camera.eye([0,0,0]),size:1,orientation:camera.orientation,
      i:0,alpha:1,tint:[0,0,0],ringAxis:[0,1,0],thrust:0,light:camera.light,shadow:this.floorShadow});
  }
  asteroid(pose,opening,alpha){
    const i=this.textures.length-1,{center,size,rotation:orientation,light,radius}=pose;
    const shared={i,center,size,orientation,light,alpha,tint:ASTEROID_SURFACE.cor,ringAxis:[0,1,0],thrust:1};
    this.solid.push({...shared,kind:MATERIAL.planet,mesh:this.geometry(i,radius,asteroidGeometry),world:ASTEROID_SURFACE});
    if(!this.hangar)this.hangar=hangarGeometry();
    this.solid.push({...shared,kind:MATERIAL.ship,mesh:this.hangar.housing});
    for(let row=0;row<6;row++){
      const y=-.113+row*.063+opening*.385;
      if(y>.228)break;
      this.solid.push({...shared,kind:MATERIAL.ship,mesh:this.hangar.slat,center:stationEye(pose,[0,y,.922])});
    }
  }
  gpuDraw(cmd){
    const gl=this.gl,u=this.u,k=cmd.kind;
    this.bind(cmd.mesh);
    gl.uniform3fv(u.center,cmd.center);gl.uniformMatrix3fv(u.orientation,false,cmd.orientation);
    gl.uniform1f(u.size,cmd.size);gl.uniform1f(u.alpha,cmd.alpha);gl.uniform1i(u.kind,k);
    if(k===MATERIAL.planet||k===MATERIAL.star)gl.uniformMatrix3fv(u.palette,false,cmd.world?.palette??cmd.palette??IDENTITY3);
    gl.uniform3f(u.surfaceFx,cmd.world?.asteroid?-1:cmd.world?.rings?1:0,cmd.world?.ice?1:0,cmd.world?.lava?1:0);
    gl.uniform3fv(u.tint,cmd.tint);gl.uniform3fv(u.ringAxis,cmd.ringAxis);gl.uniform1f(u.thrust,cmd.thrust);
    gl.uniform3fv(u.sun,cmd.light);gl.uniform1f(u.modelShade,cmd.shade??1);gl.uniform1f(u.whiteGlow,cmd.whiteGlow??0);
    if(k===MATERIAL.ship){
      gl.uniform1i(u.ovni,cmd.ovni?1:0);gl.uniform1i(u.decal,cmd.decal?1:0);
      if(cmd.decal){gl.activeTexture(gl.TEXTURE0);gl.bindTexture(gl.TEXTURE_2D,this.texture(cmd.decal,true));}
      if(cmd.bayPlane)gl.uniform4fv(u.bayPlane,cmd.bayPlane);
      else gl.uniform4f(u.bayPlane,0,0,0,0);
    }
    if(k===MATERIAL.star){gl.activeTexture(gl.TEXTURE0);gl.bindTexture(gl.TEXTURE_2D,this.texture(this.starTexture));}
    if(k===MATERIAL.bay){
      gl.activeTexture(gl.TEXTURE0);gl.bindTexture(gl.TEXTURE_2D,this.texture(this.textures[0]));
      gl.activeTexture(gl.TEXTURE1);
      if(!this.bayShadowTexture)this.bayShadowTexture=gl.createTexture();
      gl.bindTexture(gl.TEXTURE_2D,this.bayShadowTexture);
      if(this.uploadedShadow!==cmd.shadow){
        const {width,pixels}=cmd.shadow;
        gl.texImage2D(gl.TEXTURE_2D,0,gl.LUMINANCE,width,width,0,gl.LUMINANCE,gl.UNSIGNED_BYTE,pixels);
        gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);
        gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
        this.uploadedShadow=cmd.shadow;
      }
    }
    if(k===MATERIAL.planet){
      gl.activeTexture(gl.TEXTURE0);gl.bindTexture(gl.TEXTURE_2D,this.texture(this.textures[cmd.i]));
      gl.activeTexture(gl.TEXTURE1);gl.bindTexture(gl.TEXTURE_2D,this.texture(this.materials[cmd.i]));
    }
    if(k===MATERIAL.ring||k===MATERIAL.ship||k===MATERIAL.bay||k===MATERIAL.beam)gl.disable(gl.CULL_FACE);
    else{gl.enable(gl.CULL_FACE);gl.cullFace(k===MATERIAL.air||k===MATERIAL.glow?gl.FRONT:gl.BACK);}
    gl.drawElements(gl.TRIANGLES,cmd.mesh.indices.length,gl.UNSIGNED_SHORT,0);
  }
  finish(still=false,backdropKey=null){
    const backToFront=(a,b)=>a.center[2]-b.center[2];
    this.solid.sort(backToFront);this.transparent.sort(backToFront);
    if(this.ready){
      const gl=this.gl,near=.11,far=Math.max(256,4-(this.solid[0]?.center[2]??0));
      gl.viewport(0,0,gl.drawingBufferWidth,gl.drawingBufferHeight);gl.depthMask(true);gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
      gl.uniform4f(this.u.projection,2*this.focal/this.w,2*this.focal/this.h,-(far+near)/(far-near),-2*far*near/(far-near));
      gl.uniform1f(this.u.chartFill,this.chartFill);
      gl.activeTexture(gl.TEXTURE0);gl.bindTexture(gl.TEXTURE_2D,this.dummy);gl.activeTexture(gl.TEXTURE1);gl.bindTexture(gl.TEXTURE_2D,this.dummy);
      for(const cmd of this.solid)this.gpuDraw(cmd);
      gl.depthMask(false);for(const cmd of this.transparent)this.gpuDraw(cmd);gl.depthMask(true);
    }
    if(!this.ready)this.software.render(this.w,this.h,this.focal,this.solid,this.transparent,this.chartFill,still,backdropKey);
  }
}
