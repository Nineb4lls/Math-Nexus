"use strict";

const galaxyWorker = typeof document === "undefined";
if (galaxyWorker) importScripts("modelos.js", "galaxia-modelo.js");
const GAS_STRIDE = 16;

// Screen coordinates and vertex light for the triangulated nucleus and arm ridges.
// Both rendering paths consume the same vertices, normals and depth intervals.
class SpiralSurface {
  constructor(mesh) {
    this.mesh = mesh;
    this.vertices = new Float32Array(mesh.vertices.length / VERTEX_SIZE * 8);
    this.triangles = new Float32Array(mesh.indices.length * 6);
    this.bins = Array.from({length:64},()=>[]);
    this.ranges = [];
  }

  project(camera, particlesAtDepth) {
    const {ax,ay,az,bx,by,bz,zx,zy,zz,cx,cy,scale,distance}=camera;
    const src=this.mesh.vertices, vertices=this.vertices, indices=this.mesh.indices;
    for(let s=0,v=0;s<src.length;s+=VERTEX_SIZE,v+=8) {
      const x=src[s],y=src[s+1],z=src[s+2],nx=src[s+3],ny=src[s+4],nz=src[s+5];
      const depth=zx*x+zy*y+zz*z, f=scale/(1-depth/distance);
      vertices[v]=cx+f*(ax*x+ay*y+az*z);
      vertices[v+1]=cy+f*(bx*x+by*y+bz*z);
      vertices[v+2]=depth;
      const lx=distance*zx-x, ly=distance*zy-y, lz=distance*zz-z;
      const facing=(lx*nx+ly*ny+lz*nz)/Math.hypot(lx,ly,lz);
      const mu=Math.max(0,facing), light=Math.max(0,-.32*nx+.78*ny+.49*nz);
      const kind=src[s+6], opacity=src[s+11];
      if(kind===0) {
        const heat=mu*mu, relief=1+.025*src[s+7];
        vertices[v+3]=Math.min(1,(.91+.09*mu)*relief);
        vertices[v+4]=(.60+.37*heat)*relief;
        vertices[v+5]=(.36+.52*heat*mu)*relief;
        vertices[v+6]=opacity*mu*(.45+.55*heat)*(.78+.22*light);
      } else {
        const diffuse=(kind===2?.53:.67)+light*(kind===2?.42:.32);
        vertices[v+3]=src[s+8]*diffuse;
        vertices[v+4]=src[s+9]*diffuse;
        vertices[v+5]=src[s+10]*diffuse;
        vertices[v+6]=opacity*Math.sqrt(mu);
      }
      vertices[v+7]=facing;
    }
    for(const bin of this.bins) bin.length=0;
    for(let i=0;i<indices.length;i+=3) {
      const a=indices[i]*8,b=indices[i+1]*8,c=indices[i+2]*8;
      if(vertices[a+7]+vertices[b+7]+vertices[c+7]<=0) continue;
      const z=(vertices[a+2]+vertices[b+2]+vertices[c+2])/3;
      const bin=Math.max(0,Math.min(63,Math.floor((z+1.40)*64/2.80)));
      this.bins[bin].push(i);
    }
    let n=0;
    this.ranges.length=0;
    for(let bin=0;bin<64;bin++) {
      if(!this.bins[bin].length) continue;
      const start=n/6;
      for(const tri of this.bins[bin]) for(let k=0;k<3;k++) {
        const p=indices[tri+k]*8, out=this.triangles;
        out[n++]=vertices[p]; out[n++]=vertices[p+1];
        out[n++]=vertices[p+3]; out[n++]=vertices[p+4]; out[n++]=vertices[p+5]; out[n++]=vertices[p+6];
      }
      this.ranges.push({gasEnd:particlesAtDepth[bin], first:start,count:n/6-start});
    }
    this.vertexCount=n/6;
  }
}

// Project each 3D ellipsoid's three axes into a conic. Ordering by view-space
// depth lets foreground dust absorb the light of stars and gas behind it.
class SpiralProjection {
  constructor() {
    const model=makeSpiralGalaxy();
    this.points=model.points;
    this.systems=new GalacticSystemLights(this.points);
    this.surface=new SpiralSurface(model.solids);
    this.particlesAtDepth=new Int32Array(64);
    const count=this.points.length;
    this.samples=new Float32Array(count*GAS_STRIDE);
    this.ordered=new Float32Array(count*GAS_STRIDE);
    this.next=new Int32Array(count);
    this.head=new Int32Array(512);
    this.tail=new Int32Array(512);
  }

  project(width,height,cssWidth,cssHeight,time,states=[]) {
    const pixel=width/cssWidth;
    const camera=galacticCamera(width,height,cssWidth,cssHeight,time);
    const {cx,cy,scale,ax,ay,az,bx,by,bz,zx,zy,zz,distance}=camera;
    this.systems.update(camera,time,states);
    const {points,samples,head,tail,next}=this;
    head.fill(-1);
    let visible=0;
    for(let i=0;i<points.length;i++) {
      const p=points[i], {x,y,z}=p;
      const ex=ax*x+ay*y+az*z, ey=bx*x+by*y+bz*z, depth=zx*x+zy*y+zz*z;
      const perspective=1/(1-depth/distance), f=scale*perspective;
      const px=cx+f*ex, py=cy+f*ey;
      const offset=i*GAS_STRIDE;
      let rx, skew=0, ry, alpha=p.opacity;
      if(p.kind===0 || p.kind===3) {
        const gx=ex*perspective/distance, gy=ey*perspective/distance;
        const dx=ax+gx*zx, dy=ay+gx*zy, dz=az+gx*zz;
        const hx=bx+gy*zx, hy=by+gy*zy, hz=bz+gy*zz;
        const l=f*p.length, w=f*p.width,h=f*p.height;
        const u=l*(dx*p.tx+dz*p.tz), v=w*(-dx*p.tz+dz*p.tx), j=h*dy;
        const a=l*(hx*p.tx+hz*p.tz), b=w*(-hx*p.tz+hz*p.tx), k=h*hy;
        rx=Math.sqrt(u*u+v*v+j*j+.10);
        skew=(u*a+v*b+j*k)/rx;
        ry=Math.sqrt(Math.max(.10,a*a+b*b+k*k-skew*skew));
        // Inverse tangent-plane projection maps native pixels back into the
        // material at the actual height of this cloud.
        const inv=1/(f*(dx*hz-dz*hx));
        samples[offset+10]=4096+x*510+z*89+y*107;
        samples[offset+11]=4096-x*97+z*508-y*119;
        samples[offset+12]=(510*hz-89*hx)*inv;
        samples[offset+13]=(-510*dz+89*dx)*inv;
        samples[offset+14]=(-97*hz-508*hx)*inv;
        samples[offset+15]=(97*dz+508*dx)*inv;
      } else {
        const size=p.length*f, floor=(p.kind===2?1.02:p.kind===4?.78:.57)*pixel;
        rx=ry=Math.sqrt(size*size+floor*floor);
        if(p.kind===2) alpha*=.84+.16*Math.sin(time*1.04+p.phase);
        else if(p.kind===1) alpha*=Math.min(1,.40+size/(1.8*pixel));
      }
      if(px+rx<0||px-rx>width||py+Math.abs(skew)+ry<0||py-Math.abs(skew)-ry>height) continue;
      samples[offset]=px; samples[offset+1]=py; samples[offset+2]=rx; samples[offset+3]=skew; samples[offset+4]=ry;
      samples[offset+5]=p.r; samples[offset+6]=p.g; samples[offset+7]=p.b;
      samples[offset+8]=alpha; samples[offset+9]=p.kind;
      const bucket=Math.min(511,Math.max(0,Math.floor((depth+1.40)*(512/2.80))));
      if(head[bucket]<0) head[bucket]=i; else next[tail[bucket]]=i;
      tail[bucket]=i; next[i]=-1; visible++;
    }
    const ordered=this.ordered;
    let j=0;
    for(let b=0;b<head.length;b++) {
      for(let i=head[b];i>=0;i=next[i]) {
        const o=i*GAS_STRIDE;
        for(let k=0;k<GAS_STRIDE;k++) ordered[j++]=samples[o+k];
      }
      if (b%8===7) this.particlesAtDepth[b>>3]=j/GAS_STRIDE;
    }
    this.surface.project(camera,this.particlesAtDepth);
    return visible;
  }
}

class StellarGPU {
  constructor(gl, capacity, surfaceCapacity, material) {
    this.gl=gl;
    const vertex=`#version 300 es
      precision highp float;
      layout(location=0) in vec4 shape;
      layout(location=1) in vec4 shade;
      layout(location=2) in vec2 optical;
      layout(location=3) in vec4 texU;
      layout(location=4) in vec2 texV;
      uniform vec2 screen;
      out vec2 local;
      out vec2 materialUV;
      flat out vec4 color;
      flat out float kind;
      void main(){
        vec2 uv=vec2((gl_VertexID%2)==1?1.0:-1.0,gl_VertexID>=2?1.0:-1.0);
        vec2 offset=vec2(shape.z*uv.x,shape.w*uv.x+shade.x*uv.y);
        vec2 pt=shape.xy+offset;
        materialUV=(texU.xy+vec2(dot(texU.zw,offset),dot(texV,offset)))/256.0;
        gl_Position=vec4(pt/screen*vec2(2.0,-2.0)+vec2(-1.0,1.0),0.0,1.0);
        local=uv; color=vec4(shade.yzw,optical.x); kind=optical.y;
      }`;
    const fragment=`#version 300 es
      precision highp float;
      in vec2 local;
      in vec2 materialUV;
      uniform sampler2D grainMap;
      flat in vec4 color;
      flat in float kind;
      out vec4 result;
      void main(){
        float v=max(0.0,1.0-dot(local,local));
        float coverage=v*v;
        if((kind>.5 && kind<1.5) || kind>3.5) coverage=min(1.0,v*1.65);
        if(kind>1.5 && kind<2.5) coverage=v*v*(.24+.76*v*v*v*v);
        if(kind<.5 || (kind>2.5 && kind<3.5)) coverage*=.16+1.90*texture(grainMap,materialUV).r;
        float a=min(1.0,color.a*coverage);
        result=vec4(color.rgb*a*(kind<.5 ? .63 : 1.0),a*(kind<.5 ? .30 : 1.0));
      }`;
    const programFor=(vs,fs)=>{
      const program=gl.createProgram();
      for(const [type,body] of [[gl.VERTEX_SHADER,vs],[gl.FRAGMENT_SHADER,fs]]) {
        const shader=gl.createShader(type);
        gl.shaderSource(shader,body); gl.compileShader(shader);
        if(!gl.getShaderParameter(shader,gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(shader));
        gl.attachShader(program,shader); gl.deleteShader(shader);
      }
      gl.linkProgram(program);
      if(!gl.getProgramParameter(program,gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(program));
      return program;
    };
    this.gasProgram=programFor(vertex,fragment);
    this.screen=gl.getUniformLocation(this.gasProgram,"screen");
    gl.useProgram(this.gasProgram);
    const grain=gl.createTexture();
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D,grain);
    gl.texImage2D(gl.TEXTURE_2D,0,gl.R8,256,256,0,gl.RED,gl.UNSIGNED_BYTE,material);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR);
    gl.generateMipmap(gl.TEXTURE_2D);
    gl.uniform1i(gl.getUniformLocation(this.gasProgram,"grainMap"),0);
    this.quads=gl.createVertexArray(); gl.bindVertexArray(this.quads);
    this.buffer=gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER,this.buffer);
    this.attributes=[[0,4,0],[1,4,16],[2,2,32],[3,4,40],[4,2,56]];
    gl.bufferData(gl.ARRAY_BUFFER,capacity*GAS_STRIDE*4,gl.DYNAMIC_DRAW);
    for(const [location,size,offset] of this.attributes) {
      gl.enableVertexAttribArray(location); gl.vertexAttribPointer(location,size,gl.FLOAT,false,GAS_STRIDE*4,offset);
      gl.vertexAttribDivisor(location,1);
    }
    this.meshProgram=programFor(`#version 300 es
      precision highp float;
      layout(location=0) in vec2 pos;
      layout(location=1) in vec4 tint;
      uniform vec2 screen;
      out vec4 color;
      void main(){color=tint;gl_Position=vec4(pos/screen*vec2(2,-2)+vec2(-1,1),0,1);}`,`#version 300 es
      precision highp float;
      in vec4 color;
      out vec4 result;
      void main(){result=vec4(color.rgb*color.a,color.a);}`);
    this.meshScreen=gl.getUniformLocation(this.meshProgram,"screen");
    this.tris=gl.createVertexArray(); gl.bindVertexArray(this.tris);
    this.meshBuffer=gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER,this.meshBuffer);
    gl.bufferData(gl.ARRAY_BUFFER,surfaceCapacity,gl.DYNAMIC_DRAW);
    gl.enableVertexAttribArray(0);gl.vertexAttribPointer(0,2,gl.FLOAT,false,24,0);
    gl.enableVertexAttribArray(1);gl.vertexAttribPointer(1,4,gl.FLOAT,false,24,8);
    gl.enable(gl.BLEND); gl.blendFunc(gl.ONE,gl.ONE_MINUS_SRC_ALPHA);
    gl.clearColor(0,0,0,1);
  }
  gas(start, count) {
    if(!count) return;
    const gl=this.gl;
    gl.useProgram(this.gasProgram); gl.bindVertexArray(this.quads); gl.bindBuffer(gl.ARRAY_BUFFER,this.buffer);
    for(const [location,size,offset] of this.attributes) {
      gl.vertexAttribPointer(location,size,gl.FLOAT,false,GAS_STRIDE*4,start*GAS_STRIDE*4+offset);
    }
    gl.drawArraysInstanced(gl.TRIANGLE_STRIP,0,4,count);
  }
  paint(data,count,w,h,surface) {
    const gl=this.gl;
    gl.viewport(0,0,w,h); gl.clear(gl.COLOR_BUFFER_BIT);
    gl.useProgram(this.gasProgram); gl.uniform2f(this.screen,w,h);
    gl.bindBuffer(gl.ARRAY_BUFFER,this.buffer); gl.bufferSubData(gl.ARRAY_BUFFER,0,data,0,count*GAS_STRIDE);
    gl.useProgram(this.meshProgram); gl.uniform2f(this.meshScreen,w,h);
    gl.bindBuffer(gl.ARRAY_BUFFER,this.meshBuffer);
    gl.bufferSubData(gl.ARRAY_BUFFER,0,surface.triangles,0,surface.vertexCount*6);
    let start=0;
    for(const range of surface.ranges) {
      this.gas(start,range.gasEnd-start);
      gl.useProgram(this.meshProgram); gl.bindVertexArray(this.tris);
      gl.drawArrays(gl.TRIANGLES,range.first,range.count);
      start=range.gasEnd;
    }
    this.gas(start,count-start);
  }
}

// The same projected solids, native-pixel stars and optical order are rasterized
// in software when WebGL is unavailable. No photograph or lower-resolution frame is enlarged.
// Extended gas has a smooth footprint. Integrate its emission and extinction
// per depth interval, then composite at screen size. Fine filaments, dust,
// mesh silhouettes and every individual star are sampled at native resolution.
class WideGasRaster {
  constructor(w,h,step,grain) {
    this.step=step; this.grain=grain;
    this.w=Math.ceil(w/step)+2; this.h=Math.ceil(h/step)+2;
    this.light=new Uint8ClampedArray(this.w*this.h*4);
    this.rowLeft=new Int32Array(this.h); this.rowRight=new Int32Array(this.h);
    this.line=new Float32Array(this.w*4);
    this.xCell=new Int32Array(w); this.xFrac=new Float32Array(w);
    for(let x=0;x<w;x++) {
      const u=(x+.5)/step+.5, x0=Math.floor(u);
      this.xCell[x]=x0*4; this.xFrac[x]=u-x0;
    }
  }

  includes(d,i) {return d[i+9]===0 && d[i+2]>this.step*1.7 && d[i+4]>this.step*.85;}

  composite(d,start,end,pixels,w,h) {
    const step=this.step, cw=this.w, ch=this.h, light=this.light,grain=this.grain;
    this.rowLeft.fill(cw); this.rowRight.fill(-1); light.fill(0);
    let top=ch,bottom=-1;
    for(let i=start;i<end;i+=GAS_STRIDE) {
      if(!this.includes(d,i)) continue;
      const px=d[i]/step+1, py=d[i+1]/step+1, rx=d[i+2]/step, skew=d[i+3]/step, ry=d[i+4]/step;
      const red=d[i+5]*255,green=d[i+6]*255,blue=d[i+7]*255,opacity=d[i+8];
      const yy=skew*skew+ry*ry, halfH=Math.sqrt(yy), slant=rx*skew/yy,halfW=rx*ry/halfH, invW=1/(halfW*halfW);
      const y0=Math.max(0,Math.ceil(py-halfH-.5)), y1=Math.min(ch-1,Math.floor(py+halfH-.5));
      const u0=d[i+10]*2,v0=d[i+11]*2,du=d[i+12]*2*step,uy=d[i+13]*2*step,dv=d[i+14]*2*step,vy=d[i+15]*2*step;
      top=Math.min(top,y0); bottom=Math.max(bottom,y1);
      for(let row=y0;row<=y1;row++) {
        const dy=row+.5-py, central=1-dy*dy/yy;
        const mx=px+slant*dy, rad=halfW*Math.sqrt(Math.max(0,central));
        const left=Math.max(0,Math.ceil(mx-rad-.5)),right=Math.min(cw-1,Math.floor(mx+rad-.5));
        this.rowLeft[row]=Math.min(this.rowLeft[row],left);
        this.rowRight[row]=Math.max(this.rowRight[row],right);
        let p=(row*cw+left)*4, u=u0+(left+.5-px)*du+dy*uy, v=v0+(left+.5-px)*dv+dy*vy;
        for(let x=left;x<=right;x++,p+=4,u+=du,v+=dv) {
          const dx=x+.5-mx, k=Math.max(0,central-dx*dx*invW);
          const a=Math.min(1,opacity*k*k*grain[((v&511)<<9)+(u&511)]);
          const trans=1-.30*a, emit=.63*a;
          light[p]=light[p]*trans+red*emit; light[p+1]=light[p+1]*trans+green*emit;
          light[p+2]=light[p+2]*trans+blue*emit; light[p+3]=light[p+3]*trans+76.5*a;
        }
      }
    }
    if(bottom<top) return;
    const line=this.line,xCell=this.xCell,xFrac=this.xFrac;
    for(let y=Math.max(0,Math.floor((top-1.5)*step));y<Math.min(h,(bottom+.5)*step);y++) {
      const v=(y+.5)/step+.5, row=Math.floor(v), fy=v-row;
      const left=Math.max(0,Math.min(this.rowLeft[row],this.rowLeft[row+1])-1);
      const right=Math.min(cw-1,Math.max(this.rowRight[row],this.rowRight[row+1])+1);
      if(left>=right) continue;
      const base=row*cw*4, next=base+cw*4;
      for(let k=left*4;k<(right+1)*4;k++) line[k]=light[base+k]+fy*(light[next+k]-light[base+k]);
      const x0=Math.max(0,Math.floor((left-.5)*step)),x1=Math.min(w,Math.ceil((right-.5)*step));
      let p=(y*w+x0)*4;
      for(let x=x0;x<x1;x++,p+=4) {
        const i=xCell[x], fx=xFrac[x];
        const a=line[i+3]+fx*(line[i+7]-line[i+3]);
        if(a<.26&&line[i]+line[i+4]<1&&line[i+2]+line[i+6]<1) continue;
        const trans=1-a/255;
        pixels[p]=pixels[p]*trans+line[i]+fx*(line[i+4]-line[i]);
        pixels[p+1]=pixels[p+1]*trans+line[i+1]+fx*(line[i+5]-line[i+1]);
        pixels[p+2]=pixels[p+2]*trans+line[i+2]+fx*(line[i+6]-line[i+2]);
      }
    }
  }
}

class StellarRaster {
  constructor(canvas, material) {
    this.ctx=canvas.getContext("2d",{alpha:false});
    // Cache half-texel interpolation so native-pixel cloud shading is a single lookup.
    this.grain=new Float32Array(512*512);
    for(let y=0;y<512;y++) for(let x=0;x<512;x++) {
      const u=x>>1,v=y>>1,n=(u+1)&255,s=(v+1)&255;
      const top=x%2 ? (material[v*256+u]+material[v*256+n])*.5 : material[v*256+u];
      const lower=x%2 ? (material[s*256+u]+material[s*256+n])*.5 : material[s*256+u];
      this.grain[y*512+x]=.16+(1.90/255)*(y%2 ? (top+lower)*.5 : top);
    }
  }
  surface(pixels,w,h,data,{first,count}) {
    const end=(first+count)*6;
    for(let i=first*6;i<end;i+=18) {
      const ax=data[i],ay=data[i+1],bx=data[i+6],by=data[i+7],cx=data[i+12],cy=data[i+13];
      const det=(bx-ax)*(cy-ay)-(cx-ax)*(by-ay);
      if(Math.abs(det)<.0001) continue;
      const uX=(cy-ay)/det,uY=(ax-cx)/det,vX=(ay-by)/det,vY=(bx-ax)/det;
      const left=Math.max(0,Math.ceil(Math.min(ax,bx,cx)-.5)), right=Math.min(w-1,Math.floor(Math.max(ax,bx,cx)-.5));
      const top=Math.max(0,Math.ceil(Math.min(ay,by,cy)-.5)), bottom=Math.min(h-1,Math.floor(Math.max(ay,by,cy)-.5));
      for(let y=top;y<=bottom;y++) {
        let u=(left+.5-ax)*uX+(y+.5-ay)*uY,v=(left+.5-ax)*vX+(y+.5-ay)*vY;
        let p=(y*w+left)*4;
        for(let x=left;x<=right;x++,p+=4,u+=uX,v+=vX) {
          const z=1-u-v;
          if(u<0||v<0||z<0) continue;
          const a=z*data[i+5]+u*data[i+11]+v*data[i+17], trans=1-a;
          pixels[p]=pixels[p]*trans+255*a*(z*data[i+2]+u*data[i+8]+v*data[i+14]);
          pixels[p+1]=pixels[p+1]*trans+255*a*(z*data[i+3]+u*data[i+9]+v*data[i+15]);
          pixels[p+2]=pixels[p+2]*trans+255*a*(z*data[i+4]+u*data[i+10]+v*data[i+16]);
        }
      }
    }
  }
  paint(data,count,w,h,surface,depthEnds) {
    if(!this.frame || this.frame.width!==w || this.frame.height!==h) {
      this.frame=this.ctx.createImageData(w,h);
      this.clear=new Uint32Array(this.frame.data.buffer);
      const step=Math.min(4,Math.max(2,Math.ceil(Math.max(w/700,h/460))));
      this.wide=w*h>220000 ? new WideGasRaster(w,h,step,this.grain) : null;
    }
    const pixels=this.frame.data;
    this.clear.fill(0xff000000);
    let batch=0, nextGroup=0, group=0;
    const grain=this.grain;
    for(let i=0;i<count*GAS_STRIDE;i+=GAS_STRIDE) {
      while(this.wide && i===nextGroup && group<64) {
        nextGroup=depthEnds[group+3]*GAS_STRIDE;
        this.wide.composite(data,i,nextGroup,pixels,w,h);
        group+=4;
      }
      while(batch<surface.ranges.length && surface.ranges[batch].gasEnd*GAS_STRIDE===i) {
        this.surface(pixels,w,h,surface.triangles,surface.ranges[batch++]);
      }
      if(this.wide && this.wide.includes(data,i)) continue;
      const px=data[i], py=data[i+1], rx=data[i+2], skew=data[i+3], ry=data[i+4];
      const red=data[i+5]*255, green=data[i+6]*255, blue=data[i+7]*255, opacity=data[i+8], kind=data[i+9];
      const textured=kind===0 || kind===3;
      const u0=data[i+10]*2,v0=data[i+11]*2,du=data[i+12]*2,uy=data[i+13]*2,dv=data[i+14]*2,vy=data[i+15]*2;
      const yy=skew*skew+ry*ry, halfH=Math.sqrt(yy);
      const slant=rx*skew/yy, halfW=rx*ry/halfH, invW=1/(halfW*halfW);
      const y0=Math.max(0,Math.ceil(py-halfH-.5)), y1=Math.min(h-1,Math.floor(py+halfH-.5));
      for(let row=y0;row<=y1;row++) {
        const dy=row+.5-py, central=1-dy*dy/yy;
        const rowX=px+slant*dy, radius=halfW*Math.sqrt(Math.max(0,central));
        const left=Math.max(0,Math.ceil(rowX-radius-.5)),right=Math.min(w-1,Math.floor(rowX+radius-.5));
        let index=(row*w+left)*4;
        let u=u0+(left+.5-px)*du+dy*uy,vv=v0+(left+.5-px)*dv+dy*vy;
        for(let col=left;col<=right;col++,index+=4,u+=du,vv+=dv) {
          const dx=col+.5-rowX, v=Math.max(0,central-dx*dx*invW), v2=v*v;
          const coverage=textured ? v2*grain[((vv&511)<<9)+(u&511)] : (kind===1 || kind===4) ? Math.min(1,v*1.65) : v2*(.24+.76*v2*v2);
          const a=Math.min(1,opacity*coverage);
          const transmission=1-a*(kind===0?.30:1), emission=a*(kind===0?.63:1);
          pixels[index] = pixels[index]*transmission+red*emission;
          pixels[index+1] = pixels[index+1]*transmission+green*emission;
          pixels[index+2] = pixels[index+2]*transmission+blue*emission;
        }
      }
    }
    while(batch<surface.ranges.length) this.surface(pixels,w,h,surface.triangles,surface.ranges[batch++]);
    this.ctx.putImageData(this.frame,0,0);
  }
}

class SpiralRenderer {
  constructor(canvas,software,onLost) {
    this.canvas=canvas; this.scene=new SpiralProjection();
    const gl=!software && canvas.getContext("webgl2",{alpha:false,antialias:false,depth:false,powerPreference:"low-power"});
    const material=galacticGasMaterial();
    this.painter=gl ? new StellarGPU(gl,this.scene.points.length,this.scene.surface.triangles.byteLength,material) : new StellarRaster(canvas,material);
    if(gl) canvas.addEventListener("webglcontextlost",event=>{event.preventDefault();onLost();},{once:true});
  }
  draw({width,height,density,time,states}) {
    const ratio=Math.min(density,2,Math.max(1,Math.sqrt(3400000/(width*height))));
    const w=Math.max(1,Math.round(width*ratio)), h=Math.max(1,Math.round(height*ratio));
    if(this.canvas.width!==w) this.canvas.width=w;
    if(this.canvas.height!==h) this.canvas.height=h;
    const count=this.scene.project(w,h,width,height,time,states);
    this.painter.paint(this.scene.ordered,count,w,h,this.scene.surface,this.scene.particlesAtDepth);
  }
}

if(galaxyWorker) {
  let renderer;
  self.onmessage=({data})=>{
    if(data.canvas) {
      renderer=new SpiralRenderer(data.canvas,data.software,()=>self.postMessage("lost"));
    } else if(renderer) {
      renderer.draw(data); self.postMessage("painted");
    }
  };
}
