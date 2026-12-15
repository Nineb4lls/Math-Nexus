"use strict";

const PARK_SECONDS = 2.52;

function parkingManeuver(time, width) {
  const u = limit(time / PARK_SECONDS, 0, 1);
  const travel = u * (.56 + .44 * u), coast = (1 - travel) ** 3;
  // A single pass through the berth. The lateral speed crosses zero once;
  // height, roll and perspective keep settling through the reversal.
  return {
    x:width * coast * (3.12 * travel - 1),
    y:width * coast * (.18 - .87 * travel + .52 * travel * travel),
    depth:coast * (-.92 + 3.42 * travel),
    yaw:coast * (-.43 + 1.32 * travel),
    pitch:coast * (.10 - .81 * travel + .54 * travel * travel),
    bank:coast * (.23 - 1.75 * travel + .82 * travel * travel),
    thrust:coast * (.67 - 1.09 * travel), heat:.30 * coast
  };
}

class GalaxyExterior {
  constructor(root, placeSystems) {
    this.root = root;
    this.stars = root.querySelector("#estrelas-galacticas");
    this.berth = root.querySelector(".nave-galactica");
    this.track = root.querySelector(".trajeto-nave");
    this.parkingTime = null;
    this.ranking = null;
    this.warp = new HyperspaceStars(root.querySelector("#salto-estrelas"));
    const canvas = this.berth.querySelector("canvas");
    this.renderer = new OrbitRenderer(canvas, this.berth.querySelector("canvas[hidden]"), [], [], null, {modelsOnly:true});
    this.reduced = matchMedia("(prefers-reduced-motion: reduce)");
    this.render = this.render.bind(this);
    this.requestDraw = this.requestDraw.bind(this);
    this.volume = new GalacticVolume(root, () => this.queueFrame(), placeSystems);
    const observer = new ResizeObserver(this.requestDraw);
    observer.observe(root);
    observer.observe(this.berth);
    this.reduced.addEventListener("change", this.requestDraw);
    for (const event of ["webglcontextlost", "webglcontextrestored"]) canvas.addEventListener(event, this.requestDraw);
    window.addEventListener("resize", this.requestDraw);
    window.addEventListener("storage", event => {
      if (this.visible && (event.key === OUTFIT_KEY || event.key === null)) this.setOutfit(equippedOutfit());
    });
    document.addEventListener("visibilitychange", () => {
      if (document.hidden) this.stop();
      else this.requestDraw();
    });
  }

  setVisible(visible, outfit) {
    this.visible = visible;
    this.volume.setVisible(visible);
    if (visible) this.setOutfit(outfit ?? equippedOutfit());
    else {
      this.stop();
      this.ranking = null;
      this.parkingTime = null;
      this.onParkingProgress = null;
      this.track.style.transform = "";
    }
  }

  setOutfit(outfit) {
    this.renderer.setShuttle(outfit);
    this.berth.classList.toggle("usa-ovni",!!this.renderer.ship.belt);
    this.requestDraw();
  }

  beginParking(onProgress) {
    if (this.reduced.matches) return;
    this.parkingTime = 0;
    this.onParkingProgress = onProgress;
    onProgress?.(0, PARK_SECONDS);
    this.track.style.transform = "translateX(-100%)";
    this.lastDraw = 0;
    this.requestDraw();
  }

  beginJump(onEnd, onProgress) {
    if (this.jump) return;
    this.onParkingProgress = null;
    const reduced = this.reduced.matches;
    this.jump = {time:0, duration:reduced ? .24 : JUMP_SECONDS, reduced, onEnd, onProgress};
    this.warp.canvas.hidden = false;
    this.lastDraw = 0;
    this.requestDraw();
  }

  finishJump(skipped = false) {
    const jump = this.jump;
    if (!jump) return;
    this.jump = null;
    this.parkingTime = null;
    this.track.style.transform = "";
    this.warp.canvas.hidden = true;
    this.dirty = true;
    jump.onEnd(skipped);
  }

  setSystemStates(states) {
    this.volume.states = states;
    this.requestDraw();
  }

  // The ranking moves the live shuttle. Its canvas and equipped parts stay in place.
  setRanking(amount) {
    if ((this.ranking?.amount ?? 0) === amount) return;
    if (amount) {
      this.ranking ??= {};
      this.ranking.amount = amount;
    } else {
      this.ranking = null;
      if (this.parkingTime === null && !this.jump) this.track.style.transform = "";
    }
    this.requestDraw();
  }

  requestDraw() {
    this.dirty = true;
    this.queueFrame();
  }

  queueFrame() {
    if (this.visible && !this.paused && !document.hidden && !this.frame) this.frame = requestAnimationFrame(this.render);
  }

  setPaused(paused) {
    this.paused = paused;
    // Keep the existing frame and parking position. Drop pending worker draws.
    this.volume.setVisible(this.visible && !paused);
    if (paused) this.stop();
    else this.requestDraw();
  }

  stop() {
    cancelAnimationFrame(this.frame);
    this.frame = 0;
    this.lastDraw = 0;
  }

  drawStars(width, height, density) {
    const sky = this.stars;
    const ratio = Math.min(density, 2, Math.sqrt(2500000 / (width * height)));
    const w = Math.max(1, Math.round(width * ratio)), h = Math.max(1, Math.round(height * ratio));
    if (sky.width === w && sky.height === h && this.starWidth === width && this.starHeight === height) return;
    this.starWidth = width;
    this.starHeight = height;
    sky.width = w;
    sky.height = h;
    const context = sky.getContext("2d");
    context.setTransform(w / width, 0, 0, h / height, 0, 0);
    const random = generator(28471);
    const count = Math.round(limit(width * height / 1900, 145, 1050));
    const colors = ["#ddddf7", "#a2c8ec", "#ffdfa8", "#eeeaff"];
    for (let i = 0; i < count; i++) {
      const x = random() * width, y = random() * height, light = random() ** 4;
      const radius = .4 + light * 1.05;
      context.fillStyle = colors[i % colors.length];
      if (light > .95) {
        context.globalAlpha = .09;
        context.beginPath();
        context.arc(x, y, radius * 2.8, 0, TAU);
        context.fill();
      }
      context.globalAlpha = .29 + light * .64;
      context.beginPath();
      context.arc(x, y, radius, 0, TAU);
      context.fill();
    }
    context.globalAlpha = 1;
  }

  orientation(pitch, yaw, bank) {
    // The shuttle's local +X is its nose. A positive yaw points it away from the viewer.
    return mul3(rotZ(bank), mul3(rotX(pitch), rotY(yaw)));
  }

  fitShip(mesh, rotation, width, height) {
    // Fit the equipped wings and engines together in perspective. Avoid allocating
    // per vertex when the ranking turns the shuttle through intermediate angles.
    const distance = JUMP_CAMERA_DISTANCE, vertices = mesh.vertices;
    const bounds = (cx, cy) => {
      let left = Infinity, right = -Infinity, bottom = Infinity, top = -Infinity;
      for (let i = 0; i < vertices.length; i += VERTEX_SIZE) {
        const x = vertices[i], y = vertices[i+1], z = vertices[i+2];
        const depth = distance - (rotation[2]*x + rotation[5]*y + rotation[8]*z);
        const px = (rotation[0]*x + rotation[3]*y + rotation[6]*z + cx) / depth;
        const py = (rotation[1]*x + rotation[4]*y + rotation[7]*z + cy) / depth;
        left = Math.min(left, px); right = Math.max(right, px);
        bottom = Math.min(bottom, py); top = Math.max(top, py);
      }
      return {left, right, bottom, top};
    };
    let cx = 0, cy = 0, frame = bounds(cx, cy);
    for (let i = 0; i < 2; i++) {
      cx -= (frame.left + frame.right) * distance / 2;
      cy -= (frame.bottom + frame.top) * distance / 2;
      frame = bounds(cx, cy);
    }
    return {
      center: [cx, cy, -distance],
      focal: Math.min(width * .455 / Math.max(-frame.left, frame.right), height * .435 / Math.max(-frame.bottom, frame.top))
    };
  }

  render(now) {
    this.frame = 0;
    if (!this.visible || this.paused || document.hidden) return;
    const rootWidth = this.root.clientWidth, rootHeight = this.root.clientHeight;
    const width = this.berth.clientWidth, height = this.berth.clientHeight, density = devicePixelRatio || 1;
    if (!width || !height) return;
    const renderer = this.renderer;
    const portrait = rootWidth / rootHeight < .9 || (rootWidth <= 600 && rootWidth / rootHeight <= 1.25);
    const disc = !!renderer.ship.belt;
    const pitch = disc ? .20 : portrait ? .51 : .44, yaw = portrait ? .60 : .55, bank = portrait ? .17 : .18;
    const mesh = renderer.ship.hull;
    const resized = width !== this.width || height !== this.height || density !== this.density;
    const reframe = resized || this.mesh !== mesh || this.portrait !== portrait;
    const jump = this.jump, ranking = this.ranking, parking = this.parkingTime !== null, moving = !this.reduced.matches;
    const interval = (jump || parking || (ranking && ranking.amount < 1)) && renderer.ready ? 14 : 32;
    if (moving && !this.dirty && !reframe && this.lastDraw && now - this.lastDraw < interval) {
      this.queueFrame();
      return;
    }
    if (resized) {
      renderer.resize(width, height, density);
      this.width = width;
      this.height = height;
      this.density = density;
    }
    this.drawStars(rootWidth, rootHeight, density);
    const elapsed = this.lastDraw ? (now - this.lastDraw) / 1000 : 0;
    const delta = Math.min(.12, elapsed);
    if (!jump || jump.time < JUMP_FIRE + .21) this.volume.draw(rootWidth, rootHeight, density, delta, moving);
    if (reframe) {
      this.camera = this.fitShip(mesh, this.orientation(pitch, yaw, bank), width, height);
      if (disc) this.camera.focal *= .76;
      this.mesh = mesh;
      this.portrait = portrait;
      this.rearCamera = null;
    }
    if (jump || parking || this.dirty || reframe || ((renderer.ready || disc) && moving)) {
      const t = renderer.ready && moving ? this.volume.elapsed : 0;
      let p = pitch + (disc ? .079 : .016) * Math.sin(t * .68), y = yaw + .025 * Math.sin(t * .45), b = bank + .018 * Math.sin(t * .53);
      let thrust = .28 + .025 * Math.sin(t * 1.2), heat = 0, {center, focal} = this.camera;
      let offsetX = 0, offsetY = 0;
      if (parking) {
        // Keep the approach moving underneath the blend if a student picks a system early.
        this.parkingTime += delta;
        const progress = moving ? Math.min(1, this.parkingTime / PARK_SECONDS) : 1;
        this.onParkingProgress?.(progress, PARK_SECONDS);
        if (progress === 1) {
          this.parkingTime = null;
          this.onParkingProgress = null;
        } else {
          const pose = parkingManeuver(this.parkingTime, width);
          offsetX = pose.x; offsetY = pose.y;
          p += pose.pitch; y += pose.yaw; b += pose.bank;
          center = [center[0], center[1], center[2] + pose.depth];
          thrust += pose.thrust; heat = pose.heat;
        }
      }
      if (jump) {
        jump.time += elapsed;
        if (jump.time >= jump.duration) { this.finishJump(); return; }
        const time = jump.time;
        this.warp.draw(rootWidth, rootHeight, density, time, jump.reduced);
        jump.onProgress(time, jump.duration);
        if (!jump.reduced) {
          if (!this.rearCamera) this.rearCamera = this.fitShip(mesh, this.orientation(JUMP_REAR_PITCH, Math.PI / 2, 0), width, height);
          if (jump.width !== rootWidth || jump.height !== rootHeight || reframe) {
            const bounds = this.berth.getBoundingClientRect(), track = this.track.getBoundingClientRect();
            jump.dx = rootWidth / 2 - (bounds.left - track.left + bounds.width / 2);
            jump.dy = rootHeight / 2 - (bounds.top - track.top + bounds.height / 2);
            jump.width = rootWidth; jump.height = rootHeight;
          }
          const maneuver = jumpManeuver(time), {align, arc, recoil, z} = maneuver;
          offsetX = mix(offsetX, jump.dx, align);
          offsetY = mix(offsetY, jump.dy, align) + rootHeight * maneuver.rise;
          p = mix(p, JUMP_REAR_PITCH, align) + .095 * arc + .065 * recoil;
          y = mix(y, Math.PI / 2, align); b = mix(b, 0, align) - .31 * arc;
          center = center.map((v, i) => mix(v, this.rearCamera.center[i], align));
          center[2] += z;
          focal = mix(focal, this.rearCamera.focal * .55, align);
          thrust = mix(thrust, maneuver.thrust, align); heat = mix(heat, maneuver.heat, align);
        }
      }
      if (ranking && !jump) {
        const u = ranking.amount, arc = Math.sin(Math.PI * u);
        const stacked = rootWidth <= 720 || rootWidth <= rootHeight;
        if (reframe || ranking.width !== rootWidth || ranking.height !== rootHeight) {
          const box = this.berth.getBoundingClientRect(), track = this.track.getBoundingClientRect();
          ranking.width = rootWidth;
          ranking.height = rootHeight;
          ranking.dx = rootWidth * (stacked ? .5 : .265) - (box.left - track.left + box.width / 2);
          ranking.dy = rootHeight * (stacked ? .13 : .51) - (box.top - track.top + box.height / 2);
          ranking.camera = this.fitShip(mesh, this.orientation(.34, -.91, -.08),
            width, stacked ? Math.min(height, rootHeight * .225) : height);
        }
        offsetX = mix(offsetX, ranking.dx, u) + rootWidth * .022 * arc;
        offsetY = mix(offsetY, ranking.dy, u) - rootHeight * .048 * arc;
        p = mix(p, .34 + .021 * Math.sin(t * .78), u) + .10 * arc;
        y = mix(y, -.91 + .028 * Math.sin(t * .58), u);
        b = mix(b, -.08 + .022 * Math.cos(t * .85), u) - .18 * arc;
        // The widest silhouette can occur halfway through the turn.
        const fit = u === 1 ? ranking.camera : this.fitShip(mesh, this.orientation(p, y, b), width, height);
        const follow = ease(u / .18), settle = ease((u - .80) / .20);
        center = center.map((v,i) => mix(mix(v, fit.center[i], follow), ranking.camera.center[i], settle));
        focal = Math.min(mix(focal, ranking.camera.focal * .94, u), mix(focal, fit.focal, follow));
        thrust = mix(thrust, .065, u) + .17 * arc;
        heat = mix(heat, .16, u) + .18 * arc;
      }
      if (parking || jump || ranking) {
        this.track.style.transform = offsetX || offsetY ? "translate3d(" + offsetX + "px," + offsetY + "px,0)" : "";
      }
      renderer.begin(width, height, focal, 0);
      renderer.shuttle(center, 1, this.orientation(p, y, b), thrust, unit([.40, .74, .56]), true, heat);
      renderer.finish(true);
    }
    this.dirty = false;
    this.lastDraw = now;
    if (moving || jump) this.queueFrame();
  }
}
