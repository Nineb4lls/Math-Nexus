"use strict";

const JUMP_ALIGN = .92;
const JUMP_FIRE = 1.56;
const JUMP_SECONDS = 2.55;
const JUMP_EXIT = .90;
const JUMP_CAMERA_DISTANCE = 4.6;
const JUMP_REAR_PITCH = .10;
const JUMP_REAR_ATTITUDE = mul3(rotX(JUMP_REAR_PITCH), rotY(Math.PI / 2));
const APPROACH_SECONDS = 4.6;
const APPROACH_DOCK = .94;

function jumpManeuver(time) {
  const align = ease(time / JUMP_ALIGN);
  const pull = ease((time - JUMP_ALIGN) / (JUMP_FIRE - JUMP_ALIGN - .07));
  const fired = Math.max(0, time - JUMP_FIRE);
  // Travel along the camera axis. Perspective makes the launch read in a few frames.
  const distance = 212 * fired * fired + 24 * (fired + .032 * Math.expm1(-fired / .032));
  const recoil = pull * Math.exp(-fired * 16);
  const arc = Math.sin(Math.PI * align);
  return {align, arc, rise:-.047 * arc + .035 * recoil, recoil, pull, distance, z:1.12 * pull - distance, heat:.72 * pull + .28 * ease(fired / .045),
    thrust:.28 + .26 * pull + 1.64 * ease(fired / .14)};
}

function planetDeparturePose(scene, cam, berth, time) {
  const {w, h} = scene;
  const origin = scene.project(berth.pos, cam);
  const {align, arc, rise, recoil, z, thrust, heat} = jumpManeuver(time);
  // Frame the actual hull for a rear view, then fire along the camera's central ray.
  const radius = Math.min(w * (scene.portrait ? .15 : .09), h * .145);
  const alignedDepth = cam.f * SHIP_SCALE / radius;
  const depth = mix(origin.depth, alignedDepth, align) - alignedDepth * z / JUMP_CAMERA_DISTANCE;
  const dx = (origin.x - w / 2) * (1 - align);
  const dy = (origin.y - h / 2) * (1 - align) + h * rise;
  const pos = {x:cam.x + dx * depth / cam.f, y:cam.y + dy * depth / cam.f, z:cam.z + depth};
  const rear = mul3(rotX(JUMP_REAR_PITCH + .065 * recoil), rotY(Math.PI / 2));
  const rotation = mul3(blendRotation(berth.rotation, rear, align), rotX(-.31 * arc));
  return {pos, rotation, thrust:mix(berth.thrust, thrust, align), heat};
}

// Time in seconds from clicking Galáxia. The ship clears the lens before the dissolve.
const FLYBY_ORBIT = .88, FLYBY_BREAK = 3.24, FLYBY_PASS = 3.98;
const FLYBY_REVEAL = FLYBY_PASS + .39, FLYBY_SECONDS = FLYBY_REVEAL + .24;

class OrbitalFlyby {
  constructor(scene) {
    const body = scene.worlds[scene.current], berth = scene.restPoint(scene.current);
    const pin = scene.project(body, scene.camera);
    this.start = {x:pin.x/scene.w, y:pin.y/scene.h, depth:pin.depth, f:scene.camera.f/scene.h, map:scene.viewMix};
    this.fromPlanet = scene.mode === "home" && scene.viewMix < .001;
    // Keep the entire lap outside the destination's moons, rings and hangar.
    this.radius = Math.hypot(berth.x-body.x, berth.y-body.y, berth.z-body.z);
    const {x,y,z,map} = scene.camera;
    this.sky = {x,y,z:z<0?z*(1-map)*.45:z*.48};
    this.twist = scene.tween?.twist ?? scene.twistAt(scene.current, scene.orbitalTime);
  }

  lap(time) {
    const u = limit((time-FLYBY_ORBIT)/(FLYBY_BREAK-FLYBY_ORBIT), -.15, 1);
    // One revolution, easing up to speed without braking at the tangent.
    return .32 + TAU*u*(.32+u*(1.01-.33*u));
  }

  // Size the shot from the short edge. The same lens frames the orbit and
  // the close pass, so the ship keeps its physical size throughout.
  frame(w,h) {
    const span = Math.min(w,2*h), depth = 2.65*this.radius;
    const portrait = ease((1.55-w/h)/1.05);
    const orbitLens = 2.65*Math.min(.53*h,(.316+.046*portrait)*w);
    // Reframe a close planet without magnifying it. Use the same lens for the pass.
    const f = this.fromPlanet ? Math.min(orbitLens, depth*this.start.f*h/this.start.depth) : orbitLens;
    const centerScale = Math.min((.225+.04*portrait)*w,.41*h)/SHIP_SCALE;
    return {depth,f,portrait,centerScale,dx:.038*span,dy:-.038*Math.min(h,w*1.5)};
  }

  camera(scene, time) {
    const {w,h} = scene, body = scene.worlds[scene.current], start = this.start;
    const zoom = smootherstep(time/1.12), frame = this.frame(w,h);
    const follow = ease((time-FLYBY_ORBIT)/.40)*(1-ease((time-2.66)/.58));
    const angle = this.lap(time), size = frame.f/2.65;
    const dx = mix((start.x-.5)*w, frame.dx - .092*size*Math.cos(angle)*follow, zoom);
    const dy = mix((start.y-.5)*h, frame.dy + .055*size*Math.sin(angle)*follow, zoom);
    const depth = start.depth*(frame.depth/start.depth)**zoom;
    const f = start.f*h*(frame.f/(start.f*h))**zoom;
    // A small, delayed camera pan trails the fast pass and settles in its wake.
    const lag = Math.max(0, time-FLYBY_PASS);
    const track = ease((time-FLYBY_BREAK)/.51)*(1-ease((time-FLYBY_PASS+.19)/.19));
    const kick = .16*ease(lag/.17)*Math.exp(-lag*2.8);
    const shake = .014*Math.sin(lag*60)*Math.exp(-lag*12);
    return {x:body.x-dx*depth/f-.16*track+kick, y:body.y-dy*depth/f+.115*track-.42*kick+shake,
      z:body.z-depth, f, map:start.map*(1-ease(time/.48))};
  }

  pose(scene, berth, time) {
    const {w,h} = scene, body = scene.worlds[scene.current], r = this.radius;
    // In world coordinates positive y is down and positive z points away.
    const a = this.lap(time), c = Math.cos(a), s = Math.sin(a);
    const frame = this.frame(w,h);
    const tilt = .18, roll = .25+.39*frame.portrait, cr = Math.cos(roll), sr = Math.sin(roll);
    const across = [-cr,sr,0], toward = [tilt*sr,tilt*cr,-Math.sqrt(1-tilt*tilt)];
    let offset = across.map((v,i)=>r*(v*c+toward[i]*s));
    let tangent = across.map((v,i)=>toward[i]*c-v*s);
    const launch = this.fromPlanet ? 0 : .44;
    const join = smootherstep((time-launch)/(FLYBY_ORBIT-launch));
    if (join < 1) {
      const p = berth.pos, start = [p.x-body.x,p.y-body.y,p.z-body.z];
      const direction = unit(start.map((v,i)=>mix(v,offset[i],join)));
      const radius = mix(Math.hypot(...start),r,join);
      offset = direction.map(v=>v*radius);
    }
    if (time > FLYBY_BREAK) {
      // Match position and velocity at both ends. Cross the lens on a
      // straight line, with enough clearance even for the widest wing tips.
      const span = FLYBY_PASS-FLYBY_BREAK, dt = time-FLYBY_PASS;
      const k = frame.centerScale, near = frame.f/k;
      const center = [-frame.dx*frame.depth/frame.f, .035*h/k-frame.dy*frame.depth/frame.f, near-frame.depth];
      const exit = [4.05*w/k, -1.32-.94*frame.portrait, -.68];
      if (dt < 0) {
        const v = -dt/span, u = 1-v;
        const speed = r*TAU*1.35/(FLYBY_BREAK-FLYBY_ORBIT);
        const start = offset, velocity = tangent.map(n=>n*speed);
        offset = start.map((n,i)=>n*(1+2*u)*v*v + velocity[i]*span*u*v*v
          + center[i]*(1+2*v)*u*u - exit[i]*span*u*u*v);
        tangent = start.map((n,i)=>6*u*v*(center[i]-n)/span
          + velocity[i]*v*(1-3*u) + exit[i]*u*(3*u-2));
      } else {
        offset = center.map((n,i)=>n+dt*exit[i]);
        tangent = exit;
      }
    }
    const pos = {x:body.x+offset[0], y:body.y+offset[1], z:body.z+offset[2]};
    const nose = unit([tangent[0],-tangent[1],-tangent[2]]);
    const wing = unit(vcross(nose,[0,1,0])), up = vcross(wing,nose);
    const burn = ease((time-FLYBY_BREAK+.17)/.66);
    const bank = .52+.22*Math.sin(a-.6)-.60*ease((time-3.03)/.39)
      + 1.04*ease((time-3.47)/.43) - .42*ease((time-FLYBY_PASS+.06)/.22);
    const course = mul3([...nose,...up,...wing],rotX(bank));
    const rotation = blendRotation(berth.rotation,course,join);
    const thrust = mix(berth.thrust,.93+.12*Math.sin(a+.25),join)+1.19*burn*(1-ease((time-FLYBY_PASS-.11)/.21));
    return {pos,rotation,thrust,heat:.22*join+.78*burn};
  }
}

class HyperspaceStars {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext("2d");
    const random = generator(58071);
    this.stars = Array.from({length:660}, () => {
      const theta = TAU * random();
      return {x:Math.cos(theta), y:Math.sin(theta), orbit:.022 + random() ** 1.25 * .92,
        depth:random(), light:random(), blue:random(), speed:.92 + random() * .16};
    });
  }

  draw(width, height, density, time, reduced) {
    const {canvas, ctx} = this;
    const ratio = Math.min(density, 2, Math.sqrt(2800000 / (width * height)));
    const w = Math.max(1, Math.round(width * ratio)), h = Math.max(1, Math.round(height * ratio));
    if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
    ctx.setTransform(w / width, 0, 0, h / height, 0, 0);
    ctx.clearRect(0, 0, width, height);
    this.paint(ctx, width, height, time, reduced);
  }

  paint(ctx, width, height, time, reduced) {
    const after = Math.max(0, time - JUMP_SECONDS);
    if (after >= JUMP_EXIT) return;
    const launch = Math.max(0, time - JUMP_FIRE);
    const exit = ease(after / JUMP_EXIT);
    const cover = reduced ? ease(time / .22) : (.18 * ease((time - .53) / .98) + .82 * ease(launch / .19)) * (1 - ease(after / .65));
    const light = reduced ? 0 : (.31 * ease((time - .68) / .80) + .69 * ease(launch / .075)) * (1 - exit);
    ctx.save();
    if (cover > 0) {
      ctx.fillStyle = "rgba(2,4,10," + cover + ")";
      ctx.fillRect(0, 0, width, height);
    }
    if (light < .001) { ctx.restore(); return; }
    ctx.translate(width / 2, height / 2);
    const radius = Math.min(width, height) * .53, farEdge = Math.hypot(width, height);
    const ignition = Math.exp(-launch * 7) * ease(launch / .052);
    if (ignition > .004) {
      const glow = ctx.createRadialGradient(0, 0, 0, 0, 0, radius * .43);
      glow.addColorStop(0, "rgba(207,240,255," + .64 * ignition + ")");
      glow.addColorStop(.13, "rgba(91,181,255," + .42 * ignition + ")");
      glow.addColorStop(1, "rgba(64,109,224,0)");
      ctx.fillStyle = glow; ctx.fillRect(-radius, -radius, radius*2, radius*2);
    }
    const inTunnel = Math.min(launch, JUMP_SECONDS - JUMP_FIRE);
    const cruise = inTunnel + .065 * Math.expm1(-inTunnel / .065);
    const travel = .079 * time + 2.38 * (cruise - .20 * Math.expm1(-after / .20));
    const stretch = ease(launch / .14) * (1 - ease(after / .67));
    const count = Math.round(limit(width * height / 1600, 280, this.stars.length));
    ctx.lineCap = "round";
    for (let i = 0; i < count; i++) {
      const s = this.stars[i];
      const z = 1.07 - ((s.depth + travel * s.speed) % 1);
      const head = radius * s.orbit / z;
      const tail = radius * s.orbit / (z + .002 + .23 * stretch);
      if (tail > farEdge || head < radius * .066) continue;
      const nearby = limit(head / radius, 0, 1.6);
      const alpha = light * (.22 + .74 * s.light) * ease((1.07 - z) / .17) * ease((head / radius - .066) / .27);
      const middle = mix(tail, head, .49);
      ctx.globalAlpha = alpha * .48;
      const thick = (.62 + .90 * s.light + nearby * (.35 + 1.12 * s.light ** 3)) * limit(height / 850, .83, 1.25);
      ctx.lineWidth = thick * .55;
      ctx.strokeStyle = s.blue < .20 ? "#839dff" : s.blue < .52 ? "#bcdcff" : "#f2f7ff";
      ctx.beginPath();
      ctx.moveTo(tail * s.x, tail * s.y); ctx.lineTo(head * s.x, head * s.y); ctx.stroke();
      ctx.globalAlpha = alpha; ctx.lineWidth = thick;
      ctx.beginPath();
      ctx.moveTo(middle * s.x, middle * s.y); ctx.lineTo(head * s.x, head * s.y); ctx.stroke();
      if (stretch > .15 && s.light > .80) {
        ctx.globalAlpha = alpha * .17; ctx.lineWidth = thick * 3.3;
        ctx.strokeStyle = "#799bff"; ctx.stroke();
        const tip = mix(tail, head, .66);
        ctx.globalAlpha = alpha; ctx.lineWidth = thick * .74; ctx.strokeStyle = "#f7fbff";
        ctx.beginPath(); ctx.moveTo(tip * s.x, tip * s.y); ctx.lineTo(head * s.x, head * s.y); ctx.stroke();
      }
    }
    ctx.restore();
  }
}
