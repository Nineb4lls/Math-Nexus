"use strict";
// The software path projects the same solids and keeps a reciprocal-depth buffer.
// Its smaller framebuffer limits work on devices without a WebGL context.
class OrbitRaster {
  constructor(canvas,images){
    this.canvas=canvas;this.c=canvas.getContext("2d");this.images=images;this.maps=[];this.work=new WeakMap();
    this.budget=850000;this.renderTime=0;this.samples=0;
  }
  colorMap(i){
    if(this.maps[i])return this.maps[i];
    const w=1024,h=w/2,pixels=readImagePixels(this.images[i],w,h);
    if(pixels)this.maps[i]={w,h,pixels};return this.maps[i];
  }
  render(w,h,focal,solid,transparent,chartFill,still=false,backdropKey=null){
    this.chartFill=chartFill;
    const start=performance.now(),scale=still?Math.min(2.25,Math.sqrt(2400000/(w*h))):
      Math.min(Math.max(1.15,Math.min(2,window.devicePixelRatio||1)),Math.sqrt(this.budget/(w*h)));
    const rw=Math.max(1,Math.round(w*scale)),rh=Math.max(1,Math.round(h*scale));
    if(this.canvas.width!==rw||this.canvas.height!==rh||!this.frame){
      this.canvas.width=rw;this.canvas.height=rh;this.frame=this.c.createImageData(rw,rh);this.depth=new Float32Array(rw*rh);
      this.backdrop=null;
    }
    this.w=rw;this.h=rh;this.f=focal*rw/w;
    if(backdropKey&&this.backdrop?.key===backdropKey){
      this.frame.data.set(this.backdrop.color);this.depth.set(this.backdrop.depth);
    }else{
      this.frame.data.fill(0);this.depth.fill(0);
      for(const cmd of solid)if(!backdropKey||!cmd.shuttle)this.draw(cmd,true);
      for(const cmd of transparent)if(!backdropKey||!cmd.shuttle)this.draw(cmd,false);
      this.backdrop=backdropKey?{key:backdropKey,color:this.frame.data.slice(),depth:this.depth.slice()}:null;
    }
    if(backdropKey){
      for(const cmd of solid)if(cmd.shuttle)this.draw(cmd,true);
      for(const cmd of transparent)if(cmd.shuttle)this.draw(cmd,false);
    }
    this.c.putImageData(this.frame,0,0);
    if(still)return;
    this.renderTime+=performance.now()-start;this.samples++;
    if(this.samples>=20){
      const average=this.renderTime/this.samples;
      if(average>65)this.budget=Math.max(520000,this.budget*.84);
      else if(average<33)this.budget=Math.min(850000,this.budget*1.10);
      this.renderTime=0;this.samples=0;
    }
  }
  // Clip the room at the same near plane as WebGL. The observer is inside it.
  clipRoom(points,indices,count){
    const near=.11,result=[];
    let next=count;
    const intersection=(a,b)=>{
      const ai=a*12,bi=b*12,ci=next*12,da=1/points[ai+2],db=1/points[bi+2],t=(near-da)/(db-da);
      const mixAttr=j=>points[ai+j]*(1-t)+points[bi+j]*t;
      for(const j of [0,1,9,10])points[ci+j]=(points[ai+j]*da*(1-t)+points[bi+j]*db*t)/near;
      points[ci+2]=1/near;
      for(const j of [3,4,5,6,7,8,11])points[ci+j]=mixAttr(j);
      return next++;
    };
    const inside=i=>points[i*12+2]>0&&points[i*12+2]<=1/near;
    for(let i=0;i<indices.length;i+=3){
      const a=indices[i],b=indices[i+1],c=indices[i+2],va=inside(a),vb=inside(b),vc=inside(c);
      if(va&&vb&&vc){result.push(a,b,c);continue;}
      if(!va&&!vb&&!vc)continue;
      const poly=[];
      let prev=c,was=vc;
      for(const cur of [a,b,c]){
        const visible=inside(cur);
        if(was!==visible)poly.push(intersection(prev,cur));
        if(visible)poly.push(cur);
        prev=cur;was=visible;
      }
      result.push(poly[0],poly[1],poly[2]);
      if(poly.length===4)result.push(poly[0],poly[2],poly[3]);
    }
    return result;
  }
  draw(cmd,writeDepth){
    const mesh=cmd.mesh,inData=mesh.vertices,idx=mesh.indices,m=cmd.orientation,count=inData.length/VERTEX_SIZE;
    const bay=cmd.kind===MATERIAL.bay,whiteGlow=cmd.whiteGlow??0;
    let projected=this.work.get(mesh);if(!projected){projected=new Float32Array((count+(bay?idx.length/3*2:0))*12);this.work.set(mesh,projected);}
    const k=cmd.kind,globe=k===MATERIAL.planet,ring=k===MATERIAL.ring,air=k===MATERIAL.air,jet=k===MATERIAL.jet,glow=k===MATERIAL.glow;
    const star=k===MATERIAL.star,radialScale=cmd.size*(air?1.105:1),[cx,cy,cz]=cmd.center,[sx,sy,sz]=cmd.light;
    const rockSun=cmd.world?.asteroid?[vdot(m.slice(0,3),cmd.light),vdot(m.slice(3,6),cmd.light),vdot(m.slice(6,9),cmd.light)]:null;
    const smooth=(lo,hi,value)=>{const t=Math.max(0,Math.min(1,(value-lo)/(hi-lo)));return t*t*(3-2*t);};
    for(let p=0,j=0;p<inData.length;p+=VERTEX_SIZE,j+=12){
      let x=inData[p];const y=inData[p+1],z=inData[p+2],u=inData[p+6],v=inData[p+7];
      if(jet)x+=u*1.5*(1-cmd.thrust);
      const lx=m[0]*x+m[3]*y+m[6]*z,ly=m[1]*x+m[4]*y+m[7]*z,lz=m[2]*x+m[5]*y+m[8]*z;
      const ex=cx+lx*radialScale,ey=cy+ly*radialScale,ez=cz+lz*radialScale,inv=-1/(ez||.0000001);
      projected[j]=this.w/2+ex*this.f*inv;projected[j+1]=this.h/2-ey*this.f*inv;projected[j+2]=inv;
      const dist=Math.hypot(ex,ey,ez)||1,vx=-ex/dist,vy=-ey/dist,vz=-ez/dist;
      const a=inData[p+3],b=inData[p+4],c=inData[p+5];
      const nx=m[0]*a+m[3]*b+m[6]*c,ny=m[1]*a+m[4]*b+m[7]*c,nz=m[2]*a+m[5]*b+m[8]*c;
      const nd=nx*sx+ny*sy+nz*sz,nv=Math.max(0,Math.min(1,nx*vx+ny*vy+nz*vz));
      let r,g,bl,ar=0,ag=0,ab=0,alpha=cmd.alpha;
      if(globe){
        let lit=smooth(-.17,.82,nd)*(.21+.79*smooth(-.22,.36,(lx*sx+ly*sy+lz*sz)/(Math.hypot(lx,ly,lz)||1)));
        if(cmd.world?.rings){
          const ax=cmd.ringAxis,d=vdot(ax,cmd.light),t=-(ax[0]*lx+ax[1]*ly+ax[2]*lz)/d;
          if(Math.abs(d)>.025&&t>0){
            const rad=Math.hypot(lx+sx*t,ly+sy*t,lz+sz*t);
            lit*=1-.43*smooth(1.24,1.30,rad)*(1-smooth(1.66,1.73,rad));
          }
        }
        if(rockSun)lit*=1-.67*hangarShadow(x,y,z,rockSun);
        r=.15+1.075*lit;g=.18+.995*lit;bl=.255+.88*lit;
        const fill=this.chartFill*(.16+.14*Math.max(0,-.20*nx+.30*ny+.93*nz));r+=fill;g+=fill;bl+=fill;
        const rim=Math.pow(1-nv,3.65)*(.16+.38*smooth(-.43,.76,nd));
        ar=cmd.tint[0]*rim;ag=cmd.tint[1]*rim;ab=cmd.tint[2]*rim;
        if(whiteGlow){
          const amount=whiteGlow*(.08+.22*(1-nv)**2);
          r*=1-amount;g*=1-amount;bl*=1-amount;
          ar=mix(ar,1,amount);ag=mix(ag,1,amount);ab=mix(ab,1,amount);
        }
      }else if(star){
        const limb=Math.pow(nv,.56);r=.99+.055*limb;g=.61+.445*limb;bl=.41+.64*limb;
      }else if(bay){
        const finish=inData[p+11];
        let contact=1;
        if(finish>=0&&finish<1.5&&y<.30){
          const shadow=cmd.shadow,tx=Math.floor((x/shadow.span+.5)*shadow.width),tz=Math.floor((z/shadow.span+.5)*shadow.width);
          if(tx>=0&&tx<shadow.width&&tz>=0&&tz<shadow.width)contact-=.71*shadow.pixels[tz*shadow.width+tx]/255;
        }
        const hv=Math.hypot(sx+vx,sy+vy,sz+vz)||1;
        const shine=finish<0||finish>1.5?0:(.033+.13*finish)*Math.pow(Math.max(0,(nx*(sx+vx)+ny*(sy+vy)+nz*(sz+vz))/hv),22);
        r=(inData[p+8]+.75*shine)*contact;g=(inData[p+9]+.80*shine)*contact;bl=(inData[p+10]+.84*shine)*contact;
        ar=finish<-.5?1:finish>1.5?3:finish>.7?2:0;
      }else if(k===MATERIAL.ship){
        const gloss=inData[p+11],direct=Math.max(0,nd),hv=Math.hypot(sx+vx,sy+vy,sz+vz)||1;
        const shine=(.14+.62*Math.min(gloss,1))*Math.pow(Math.max(0,(nx*(sx+vx)+ny*(sy+vy)+nz*(sz+vz))/hv),22+85*Math.min(gloss,1));
        const fill=Math.max(0,.422*nx-.151*ny+.894*nz),top=.10*Math.max(ny,0);
        r=inData[p+8]*(.32+.83*direct+.22*fill+top)+shine;g=inData[p+9]*(.36+.77*direct+.24*fill+top)+shine*.95;bl=inData[p+10]*(.41+.65*direct+.26*fill+top)+shine*.85;
        if(gloss>.85&&gloss<1.3){
          const rx=2*nv*nx-vx,ry=2*nv*ny-vy,rz=2*nv*nz-vz;
          const sky=smooth(-.20,.76,ry+.26*rz),fresnel=Math.pow(1-nv,3.4);
          const horizon=(ry+.19*rx+.12*rz-.48)/.14;
          const ribbon=Math.exp(-horizon*horizon)*smooth(-.55,.38,rz);
          const tint=gloss>1.05?.18+.92*sky:0;
          r=(tint?inData[p+8]*tint:.016+.056*sky)+.30*fresnel+.16*ribbon+shine;
          g=(tint?inData[p+9]*tint:.073+.387*sky)+.52*fresnel+.31*ribbon+shine*.94;
          bl=(tint?inData[p+10]*tint:.122+.408*sky)+.57*fresnel+.34*ribbon+shine*.81;
        }else if(gloss>1.4){
          const heat=.80*limit(cmd.thrust,0,1);
          r=mix(inData[p+8],.94,heat);g=mix(inData[p+9],.99,heat);bl=mix(inData[p+10],1,heat);
        }
        if(this.chartFill<0){const gain=gloss>1.4?.72:.93;r*=gain;g*=gain;bl*=gain;}
        const shade=cmd.shade??1;r*=shade;g*=shade;bl*=shade;
        if(cmd.bayPlane&&gloss<1.4){
          const plane=cmd.bayPlane,inside=ex*plane[0]+ey*plane[1]+ez*plane[2]+plane[3];
          const shadow=smooth(0,.24,inside),gain=1-.33*shadow,rim=shadow*(1-shadow);
          r=r*gain+.20*rim;g=g*gain+.30*rim;bl=bl*gain+.34*rim;
          const gap=Math.min(Math.abs(inside-HANGAR_LIGHT_DEPTHS[0]),Math.abs(inside-HANGAR_LIGHT_DEPTHS[1]));
          const light=(1-smooth(0,.09,gap))*Math.max(0,b)*(.25+.75*gloss);
          r+=.095*light;g+=.17*light;bl+=.19*light;
        }
        if(whiteGlow){
          const amount=whiteGlow*(.22+.20*(1-nv)**2);
          r=mix(r,1,amount);g=mix(g,1,amount);bl=mix(bl,1,amount);
        }
      }else if(ring){
        const front=lx*sx+ly*sy+lz*sz,perp=Math.hypot(lx-sx*front,ly-sy*front,lz-sz*front);
        const light=front<0?.42+.58*smooth(.91,1.035,perp):1,t=.48+.35*Math.cos(34*u);
        r=(.60+.40*t)*light;g=(.52+.33*t)*light;bl=(.71+.09*t)*light;
      }else if(air){
        const impact=Math.hypot(vy*cz-vz*cy,vz*cx-vx*cz,vx*cy-vy*cx)/cmd.size,light=smooth(-.65,.85,nd);
        alpha*=Math.exp(-Math.max(0,impact-1)*(34-14*whiteGlow))*(1-smooth(1.065,1.105,impact))*(.26+.32*light+.22*whiteGlow);
        const t=light*.28;r=cmd.tint[0]*(1-t)+.99*t;g=cmd.tint[1]*(1-t)+.8*t;bl=cmd.tint[2]*(1-t)+.58*t;
        if(whiteGlow){r=mix(r,1,.88*whiteGlow);g=mix(g,1,.88*whiteGlow);bl=mix(bl,1,.88*whiteGlow);}
      }else if(glow){
        [r,g,bl]=cmd.tint;alpha*=Math.max(0,-nx*vx-ny*vy-nz*vz)**6;
      }else{
        const tail=Math.pow(1-u,4);r=.1+.63*tail;g=.53+.47*tail;bl=1;alpha*=Math.pow(1-u,1.38)*(.09+.49*smooth(0,.82,nv));
      }
      projected[j+3]=r;projected[j+4]=g;projected[j+5]=bl;projected[j+6]=ar;projected[j+7]=ag;projected[j+8]=ab;
      projected[j+9]=u*inv;projected[j+10]=v*inv;projected[j+11]=alpha;
    }
    const palette=cmd.world?.palette??cmd.palette;
    const texture=cmd.decal?ShipDecals.texels(cmd.decal):globe||star||bay?this.colorMap(cmd.i):null;
    const data=this.frame.data,depth=this.depth,W=this.w,H=this.h,A=projected;
    const triangles=bay?this.clipRoom(projected,idx,count):idx;
    for(let tri=0;tri<triangles.length;tri+=3){
      const a=triangles[tri]*12,b=triangles[tri+1]*12,c=triangles[tri+2]*12;
      const channel=bay?Math.round(A[a+6]):0;
      const tex=bay&&channel===3?null:texture;
      if(A[a+2]<=0||A[b+2]<=0||A[c+2]<=0)continue;
      const ax=A[a],ay=A[a+1],bx=A[b],by=A[b+1],cxp=A[c],cyp=A[c+1];
      const area=(bx-ax)*(cyp-ay)-(cxp-ax)*(by-ay);
      if(Math.abs(area)<.006||((globe||star||jet)&&area>0)||((air||glow)&&area<0))continue;
      const x0=Math.max(0,Math.ceil(Math.min(ax,bx,cxp)-.5)),x1=Math.min(W-1,Math.floor(Math.max(ax,bx,cxp)-.5));
      const y0=Math.max(0,Math.ceil(Math.min(ay,by,cyp)-.5)),y1=Math.min(H-1,Math.floor(Math.max(ay,by,cyp)-.5));
      const da=(by-cyp)/area,db=(cyp-ay)/area;
      for(let py=y0;py<=y1;py++){
        const dx=x0+.5-cxp,dy=py+.5-cyp;
        let wa=da*dx+(cxp-bx)*dy/area,wb=db*dx+(ax-cxp)*dy/area;
        for(let px=x0,pix=py*W+x0;px<=x1;px++,pix++,wa+=da,wb+=db){
          const wc=1-wa-wb;if(wa<-.0001||wb<-.0001||wc<-.0001)continue;
          const iz=wa*A[a+2]+wb*A[b+2]+wc*A[c+2];
          if(cmd.decal?Math.fround(iz)!==depth[pix]:iz<=depth[pix])continue;
          let alpha=wa*A[a+11]+wb*A[b+11]+wc*A[c+11];if(alpha<.004)continue;
          let r=wa*A[a+3]+wb*A[b+3]+wc*A[c+3],g=wa*A[a+4]+wb*A[b+4]+wc*A[c+4],bl=wa*A[a+5]+wb*A[b+5]+wc*A[c+5];
          if(tex){
            const u=(wa*A[a+9]+wb*A[b+9]+wc*A[c+9])/iz,v=(wa*A[a+10]+wb*A[b+10]+wc*A[c+10])/iz;
            if(cmd.decal&&(u<0||u>1||v<0||v>1))continue;
            const tx=u*tex.w-.5,ty=Math.max(0,Math.min(tex.h-1,(bay?v-Math.floor(v):v)*tex.h-.5)),col=Math.floor(tx),row=Math.floor(ty);
            const left=col&(tex.w-1),right=(col+1)&(tex.w-1),lower=Math.min(tex.h-1,row+1);
            const p00=4*(row*tex.w+left),p10=4*(row*tex.w+right),p01=4*(lower*tex.w+left),p11=4*(lower*tex.w+right);
            const fx=tx-col,fy=ty-row,w00=(1-fx)*(1-fy),w10=fx*(1-fy),w01=(1-fx)*fy,w11=fx*fy,table=tex.pixels;
            if(cmd.decal)alpha*=(w00*table[p00+3]+w10*table[p10+3]+w01*table[p01+3]+w11*table[p11+3])/255;
            if(bay){
              const grain=(w00*table[p00+channel]+w10*table[p10+channel]+w01*table[p01+channel]+w11*table[p11+channel])/255;
              const factor=channel===1?.40+1.28*grain:channel===2?.30+1.30*grain:.45+1.02*grain;
              r*=factor;g*=factor;bl*=factor;
            }else{
              let red=w00*table[p00]+w10*table[p10]+w01*table[p01]+w11*table[p11];
              let green=w00*table[p00+1]+w10*table[p10+1]+w01*table[p01+1]+w11*table[p11+1];
              let blue=w00*table[p00+2]+w10*table[p10+2]+w01*table[p01+2]+w11*table[p11+2];
              if(palette){
                const R=red,G=green,B=blue;
                red=palette[0]*R+palette[3]*G+palette[6]*B;
                green=palette[1]*R+palette[4]*G+palette[7]*B;
                blue=palette[2]*R+palette[5]*G+palette[8]*B;
              }
              const lava=cmd.world?.lava?Math.max(0,Math.min(.72,(red-blue)/220))*(1.16-r):0;
              r=(r+lava)*red/255+wa*A[a+6]+wb*A[b+6]+wc*A[c+6];
              g=(g+lava)*green/255+wa*A[a+7]+wb*A[b+7]+wc*A[c+7];
              bl=(bl+lava)*blue/255+wa*A[a+8]+wb*A[b+8]+wc*A[c+8];
            }
          }else if(ring){
            const radius=(wa*A[a+9]+wb*A[b+9]+wc*A[c+9])/iz;
            alpha*=smooth(1.245,1.283,radius)*(1-smooth(1.67,1.725,radius))*(1-.95*Math.exp(-((radius-1.511)**2)/.000324))*(.59+.22*Math.cos(118*radius)+.10*Math.cos(242*radius));
          }
          if(alpha<.004)continue;
          const i=pix*4;
          if(alpha>.995){data[i]=r*255;data[i+1]=g*255;data[i+2]=bl*255;data[i+3]=255;}
          else{
            const old=data[i+3]/255*(1-alpha),out=alpha+old;
            data[i]=(Math.min(1,r)*255*alpha+data[i]*old)/out;data[i+1]=(Math.min(1,g)*255*alpha+data[i+1]*old)/out;data[i+2]=(Math.min(1,bl)*255*alpha+data[i+2]*old)/out;data[i+3]=out*255;
          }
          if(writeDepth)depth[pix]=iz;
        }
      }
    }
  }
}
