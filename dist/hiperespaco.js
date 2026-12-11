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

function mapDeparturePose(scene, cam, berth, time) {
  const {w, h} = scene, origin = scene.project(berth.pos, cam);
  const hullRadius = SHIP_SCALE * origin.k;
  const world = scene.worlds[scene.current], planet = scene.project(world, cam);
  const dx = origin.x - planet.x, dy = origin.y - planet.y, gap = Math.hypot(dx, dy);
  const ux = gap > .1 ? dx / gap : 0, uy = gap > .1 ? dy / gap : -1;
  // Clear the visible limb, including a ring or a dock seen edge-on after a map rotation.
  const rim = world.r * planet.k * (DESTINATIONS[scene.current].rings ? 1.75 : 1.1);
  const berthRadius = Math.max(gap, rim + 2 * hullRadius + 2);
  const stageX = planet.x + ux * berthRadius, stageY = planet.y + uy * berthRadius;
  const reach = limit(7 * hullRadius + 12, 19, 46);
  const aimX = stageX + ux * reach, aimY = stageY + uy * reach;
  const wakeRadius = limit(11 + 4.4 * hullRadius, 15, 36);
  const maneuver = jumpManeuver(time), arc = maneuver.arc;
  const x = mix(origin.x, stageX, maneuver.align);
  const y = mix(origin.y, stageY, maneuver.align) - arc * hullRadius * .45;
  const rayX = (aimX - w / 2) / cam.f, rayY = (aimY - h / 2) / cam.f;
  // Moving on one world-space ray keeps recoil and launch exactly collinear in perspective.
  const travel = .15 * maneuver.distance - .066 * maneuver.pull;
  const dz = origin.depth * travel;
  const pos = {x:cam.x + (x - w / 2) / origin.k + rayX * dz,
    y:cam.y + (y - h / 2) / origin.k + rayY * dz, z:berth.pos.z + dz};
  const nose = unit([rayX, -rayY, -1]), wing = unit(vcross(nose, [0,1,0]));
  const attitude = mul3([...nose, ...vcross(wing, nose), ...wing], rotX(-.19 * arc + .045 * maneuver.recoil));
  const labelArea = {x:Math.min(stageX, aimX) - wakeRadius, y:Math.min(stageY, aimY) - wakeRadius,
    w:Math.abs(aimX - stageX) + 2 * wakeRadius, h:Math.abs(aimY - stageY) + 2 * wakeRadius};
  return {pos, rotation:blendRotation(berth.rotation, attitude, maneuver.align),
    thrust:mix(berth.thrust, maneuver.thrust, maneuver.align), heat:maneuver.heat,
    wakeAnchor:{x:stageX, y:stageY, radius:wakeRadius}, labelArea};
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

  // The streaks expand from the launch point left behind by the ship.
  paintLocal(ctx, spot, radius, time) {
    const fired = Math.max(0, time - JUMP_FIRE);
    const charge = ease((time - JUMP_ALIGN) / (JUMP_FIRE - JUMP_ALIGN));
    const burst = ease(fired / .065), fade = 1 - ease((fired - .15) / .65);
    const light = (.31 * charge + .69 * burst) * fade;
    if (!spot || light < .001) return;
    ctx.save(); ctx.translate(spot.x, spot.y);
    const glow = ctx.createRadialGradient(0, 0, 0, 0, 0, radius * .57);
    const flash = light * (.28 + .72 * Math.exp(-fired * 5));
    glow.addColorStop(0, "rgba(211,245,255," + .77 * flash + ")");
    glow.addColorStop(.22, "rgba(107,193,255," + .42 * flash + ")");
    glow.addColorStop(1, "rgba(71,113,230,0)");
    ctx.fillStyle = glow; ctx.fillRect(-radius, -radius, radius * 2, radius * 2);
    const drift = .10 * time + 2.25 * (fired + .045 * Math.expm1(-fired / .045));
    const count = Math.round(limit(44 + radius * .72, 50, 145));
    ctx.lineCap = "round";
    for (let i = 0; i < count; i++) {
      const s = this.stars[i], depth = 1.26 - ((s.depth + drift * s.speed) % 1);
      const head = s.orbit / depth;
      if (head >= 1 || head < .075) continue;
      const tail = s.orbit / (depth + .013 + .32 * burst);
      const alpha = light * (.32 + .68 * s.light) * ease((1 - head) / .27) * ease((head - .075) / .13);
      ctx.strokeStyle = s.blue < .25 ? "#99b6ff" : s.blue < .60 ? "#c6e7ff" : "#f1faff";
      ctx.globalAlpha = alpha;
      ctx.lineWidth = limit(radius / 108, .67, 1.25) * (.70 + .95 * s.light);
      ctx.beginPath();
      ctx.moveTo(tail * radius * s.x, tail * radius * s.y);
      ctx.lineTo(head * radius * s.x, head * radius * s.y);
      ctx.stroke();
    }
    ctx.restore();
  }

  // The final frames use this same star volume on top of the live solar camera.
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
