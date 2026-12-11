"use strict";

class BlackStarField {
  constructor(width,height,focalLength,dpr,glints){
    this.width=width;
    this.height=height;
    this.focal=focalLength;
    this.glints=glints;
    this.colors=["#eff4ff","#cfdef2","#b8d7fb","#fff0d7","#e4e6e9"];
    this.previous=null;
    this.atlasSize=1.34;
    this.atlasDepth=275;
    const area=width*height;
    const random=generator(478231);
    this.atlas=this.makeAtlas(dpr,random);
    this.stars=[];
    const layers=[
      {count:limit(area/850,370,2600),z:[36,112],r:[.54,1.10],brightness:.57},
      {count:limit(area/2450,115,820),z:[15,39],r:[.75,1.51],brightness:.68},
      {count:limit(area/9800,33,196),z:[6.5,18.5],r:[.98,1.93],brightness:.76}
    ];
    for(const [layer,settings] of layers.entries()){
      for(let i=0;i<Math.round(settings.count);i++){
        const z=mix(...settings.z,random());
        const tileX=width*z*1.53/focalLength,tileY=height*z*1.53/focalLength;
        const strength=random();
        this.stars.push({
          x:(random()-.5)*tileX,y:(random()-.5)*tileY,z,tileX,tileY,layer,
          r:mix(...settings.r,strength*strength),alpha:settings.brightness+random()*.23,
          color:this.colors[Math.floor(random()*this.colors.length)],phase:random()*Math.PI*2,
          glint:strength>(layer===0?.972:.894)?Math.floor(random()*glints.length):-1
        });
      }
    }
  }
  makeAtlas(dpr,random){
    const w=this.width*this.atlasSize,h=this.height*this.atlasSize;
    const scale=Math.min(1.55,dpr,Math.sqrt(5400000/(w*h)),8192/Math.max(w,h));
    const tile=document.createElement("canvas");
    tile.width=Math.max(1,Math.round(w*scale));tile.height=Math.max(1,Math.round(h*scale));
    const c=tile.getContext("2d",{alpha:false});
    c.setTransform(tile.width/w,0,0,tile.height/h,0,0);
    c.fillStyle="#000";c.fillRect(0,0,w,h);
    const count=Math.round(limit(this.width*this.height/930,360,2580)*this.atlasSize**2);
    const clusters=Array.from({length:12},()=>[random(),random()]);
    for(let i=0;i<count;i++){
      let x=random(),y=random();
      if(i%7===0){
        const center=clusters[i%clusters.length];
        x=(1+center[0]+(random()+random()-1)*.12)%1;
        y=(1+center[1]+(random()+random()-1)*.12)%1;
      }
      x*=w;y*=h;
      const power=random(),r=.41+.82*power**3;
      c.globalAlpha=.51+.46*random();
      c.fillStyle=this.colors[Math.floor(random()*this.colors.length)];
      c.beginPath();c.arc(x,y,r,0,Math.PI*2);c.fill();
      if(power>.983){
        const extent=3.6+r*1.25;
        c.drawImage(this.glints[i%this.glints.length],x-extent,y-extent,2*extent,2*extent);
      }
    }
    return tile;
  }
  draw(c,cam,scene){
    const w=this.width,h=this.height,f=this.focal;
    const follow=scene.reduced.matches||scene.mode==="map"?0:1;
    const eye={
      x:cam.x+(.22*scene.parallax.x+.13*Math.sin(scene.clock*.21)+.17*Math.sin(scene.orbit.yaw))*follow,
      y:cam.y+(.15*scene.parallax.y+.065*Math.sin(scene.clock*.17))*follow,z:cam.z
    };
    const depth=this.atlasDepth-eye.z,zoom=this.atlasDepth/depth;
    const aw=w*this.atlasSize*zoom,ah=h*this.atlasSize*zoom;
    c.save();c.globalAlpha=1;
    c.fillStyle="#000";c.fillRect(0,0,w,h);
    c.drawImage(this.atlas,(w-aw)*.5-eye.x*f/depth,(h-ah)*.5-eye.y*f/depth,aw,ah);
    const previous=this.previous;
    const motionBlur=scene.flight&&!scene.reduced.matches&&previous&&scene.frameSeconds>0;
    c.lineCap="round";
    for(const star of this.stars){
      const dz=star.z-eye.z;
      if(dz<2)continue;
      // Repeat far outside the viewport, so crossing a tile edge remains invisible.
      const wx=star.x-Math.round((star.x-eye.x)/star.tileX)*star.tileX;
      const wy=star.y-Math.round((star.y-eye.y)/star.tileY)*star.tileY;
      const k=f/dz,x=w*.5+(wx-eye.x)*k,y=h*.5+(wy-eye.y)*k;
      if(x< -12||x>w+12||y< -12||y>h+12)continue;
      const r=limit(star.r*Math.sqrt(star.z/dz),.42,2.28);
      const alpha=star.alpha*(.94+.06*Math.sin(scene.clock*.63+star.phase))*limit((dz-2)*.7,0,1);
      if(motionBlur&&star.layer>0&&star.z-previous.z>2){
        const pk=f/(star.z-previous.z);
        const exposure=Math.min(1.1,.015/Math.max(.001,scene.frameSeconds));
        let dx=(w*.5+(wx-previous.x)*pk-x)*exposure;
        let dy=(h*.5+(wy-previous.y)*pk-y)*exposure;
        const length=Math.hypot(dx,dy);
        if(length>1.45){
          const trim=Math.min(1,17/length);
          dx*=trim;dy*=trim;
          c.globalAlpha=alpha*.39;c.lineWidth=Math.max(.62,r*.70);c.strokeStyle=star.color;
          c.beginPath();c.moveTo(x,y);c.lineTo(x+dx,y+dy);c.stroke();
        }
      }
      c.globalAlpha=alpha;c.fillStyle=star.color;
      c.beginPath();c.arc(x,y,r,0,Math.PI*2);c.fill();
      if(star.glint>=0){
        const extent=Math.min(11,r*(star.layer===2?5.1:4));
        c.drawImage(this.glints[star.glint],x-extent,y-extent,2*extent,2*extent);
      }
    }
    c.restore();
    this.previous=eye;
  }
}
