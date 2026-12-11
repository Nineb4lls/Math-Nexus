"use strict";

class GalacticVolume {
  constructor(root, requestDraw, placeSystems) {
    this.field = root.querySelector(".galaxia-espiral");
    this.requestDraw = requestDraw;
    this.placeSystems = placeSystems;
    this.states = [];
    this.elapsed = 0;
  }

  setVisible(visible) {
    this.visible = visible;
    if (!visible) this.pending = null;
  }

  start(software = false) {
    const canvas = document.createElement("canvas");
    this.field.replaceChildren(canvas);
    if (typeof Worker === "function" && canvas.transferControlToOffscreen) {
      try {
        const worker = new Worker("galaxia-render.js");
        this.worker = worker;
        const surface = canvas.transferControlToOffscreen();
        worker.onmessage = ({data}) => {
          if (worker !== this.worker) return;
          if (data === "lost") { this.recover(software); return; }
          this.present(this.inFlight);
          this.inFlight = null;
          this.busy = false;
          if (this.visible && !document.hidden && this.pending) this.send();
        };
        worker.onerror = event => {
          event.preventDefault();
          if (worker === this.worker) this.recover(software);
        };
        worker.postMessage({canvas:surface, software}, [surface]);
        return;
      } catch {
        this.worker?.terminate();
        this.worker = null;
      }
    }
    this.startLocal(software);
  }

  startLocal(software) {
    const canvas = document.createElement("canvas");
    this.field.replaceChildren(canvas);
    try {
      this.renderer = new SpiralRenderer(canvas, software, () => this.recover(false));
    } catch (error) {
      if (software) throw error;
      this.startLocal(true);
    }
  }

  recover(wasSoftware) {
    const hadWorker = !!this.worker;
    this.worker?.terminate();
    this.worker = null;
    this.renderer = null;
    this.busy = false;
    this.pending = null;
    this.inFlight = null;
    if (hadWorker && !wasSoftware) this.start(true);
    else this.startLocal(true);
    if (this.visible) this.requestDraw();
  }

  send() {
    this.busy = true;
    this.inFlight = this.pending;
    this.worker.postMessage(this.inFlight);
    this.pending = null;
  }

  // Hit areas follow the frame actually painted, even if the worker skips frames.
  // During a resize the old canvas is letterboxed by object-fit: contain.
  present(frame) {
    this.displayed = frame;
    if (!this.visible || !frame) return;
    const {width,height,time} = frame;
    const camera = galacticCamera(width,height,width,height,time);
    const fit = Math.min(this.width/width,this.height/height);
    const left = (this.width-width*fit)/2, top = (this.height-height*fit)/2;
    const positions = GALACTIC_SITES.map(site => {
      const p = projectGalacticSite(camera,site);
      return {x:left+p.x*fit, y:top+p.y*fit, radius:p.radius*fit};
    });
    this.placeSystems(positions,this.width,this.height);
  }

  draw(width, height, density, delta, moving) {
    if (!this.worker && !this.renderer) this.start();
    if (moving) this.elapsed += delta;
    const frame = {width, height, density, time:this.elapsed, states:this.states};
    if (width!==this.width || height!==this.height) {
      this.width = width;
      this.height = height;
      this.present(this.displayed ?? frame);
    }
    if (this.renderer) {
      this.renderer.draw(frame);
      this.present(frame);
    }
    else {
      this.pending = frame;
      if (!this.busy) this.send();
    }
  }
}
