"use strict";

// Only completed planets and their final unlock the next system.
// A preview has destinations but no progress, even for an administrator.
function galaxyStageStates(stages, getProgress, admin=false) {
  let unlocked = true;
  return stages.map(stage => {
    const progress = stage.preview ? [] : getProgress(stage);
    const total = stage.worlds.length;
    const completed = stage.preview ? 0 : stage.training
      ? stage.worlds.filter(world => stage.training.connected && stage.training.status(world.id) === "complete").length
      : stage.worlds.filter((world, i) => progress[i] >= world.perguntas.length).length;
    const done = unlocked && total > 0 && completed === total;
    const state = {unlocked:admin||unlocked, done, total, completed, started: progress.some(n => n > 0)};
    unlocked = done;
    return state;
  });
}

class GalaxyMenu {
  constructor(stages, getProgress, admin=false) {
    this.admin=admin;
    this.stages = stages;
    this.getProgress = getProgress;
    this.selected = 0;
    this.root = document.getElementById("galaxia");
    this.chart = document.getElementById("sistemas-galacticos");
    this.buttons = stages.map((stage, i) => {
      const button = document.createElement("button");
      button.type = "button";
      button.className = "sistema-galactico";
      button.dataset.etapa = String(i + 1);
      button.innerHTML = `<span class="etiqueta-sistema"><strong>Etapa ${i + 1}</strong><span class="estado-sistema"></span></span>`;
      button.addEventListener("click", () => this.choose(i));
      this.chart.append(button);
      return button;
    });
    this.exterior = new GalaxyExterior(this.root, (positions,width) => this.placeSystems(positions,width));
  }

  placeSystems(positions, width) {
    positions.forEach(({x,y,radius}, i) => {
      const button = this.buttons[i];
      const labelCenter = Math.max(45,Math.min(width-45,x));
      button.style.transform = `translate3d(${x.toFixed(2)}px,${y.toFixed(2)}px,0) translate(-50%,-50%)`;
      button.style.setProperty("--alvo", Math.max(44,radius*2+5).toFixed(1)+"px");
      button.style.setProperty("--legenda-y", (radius*.72+4).toFixed(1)+"px");
      button.style.setProperty("--legenda-x", (labelCenter-x).toFixed(1)+"px");
    });
    this.chart.dataset.pronto = "true";
  }
  refresh(selected = this.selected) {
    this.states = galaxyStageStates(this.stages, this.getProgress,this.admin);
    const lock = '<rect x="4" y="7" width="9" height="7" rx="1.5"/><path d="M6 7V5a2.5 2.5 0 0 1 5 0v2"/>';
    const arrow = '<path d="M2.5 8h10m-4-4 4 4-4 4"/>';
    const check = '<path d="m3 8 3 3 7-7"/>';
    this.states.forEach((state, i) => {
      const button = this.buttons[i];
      const label = !state.unlocked ? "Bloqueada" : state.done ? "Concluída" : !state.total ? "Liberada" : state.started ? "Continuar" : "Explorar";
      const icon = !state.unlocked ? lock : state.done ? check : arrow;
      button.dataset.estado = !state.unlocked ? "bloqueada" : state.done ? "concluida" : "liberada";
      button.querySelector(".estado-sistema").innerHTML = `<svg aria-hidden="true" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round">${icon}</svg>${label}`;
      button.setAttribute("aria-label", `Etapa ${i+1}, ${label.toLowerCase()}`);
    });
    this.exterior.setSystemStates(this.buttons.map(button => button.dataset.estado));
    const next = this.states.findIndex(state => state.unlocked && !state.done);
    this.describe(selected ?? Math.max(0, next));
  }
  describe(index) {
    this.selected = index;
    const state = this.states[index];
    this.buttons.forEach((b, i) => { b.dataset.selecionado = String(i === index); });
    let title = "Progresso da Etapa " + (index + 1);
    let detail = state.completed + " de " + state.total + " planetas concluídos";
    if (!state.unlocked && state.total) {
      title = "Etapa " + (index + 1) + " bloqueada";
      detail = "Conclua a Etapa " + index + " para liberar.";
    } else if (this.stages[index].preview || (this.stages[index].training && !this.stages[index].training.connected)) {
      const {worlds,preview} = this.stages[index];
      const planets = worlds.filter(w => !w.final).length;
      const moons = worlds.reduce((count,w) => count + w.moons.length,0);
      title = "Etapa " + (index + 1) + (preview ? " · Atividades em preparação" : " · Treino");
      detail = planets + " planetas · " + moons + " luas · 1 desafio final";
    } else if (!state.total) {
      title = "Etapa " + (index + 1);
      detail = "As missões deste sistema estão em preparação.";
    }
    document.getElementById("leitura-titulo").textContent = title;
    document.getElementById("leitura-detalhe").textContent = detail;
    const meter = document.getElementById("leitura-progresso");
    meter.replaceChildren();
    meter.hidden = !state.unlocked || !state.total || Boolean(this.stages[index].preview) || Boolean(this.stages[index].training && !this.stages[index].training.connected);
    if (!meter.hidden) {
      for (let i = 0; i < state.total; i++) {
        const tick = document.createElement("i");
        tick.classList.toggle("terminado", i < state.completed);
        meter.append(tick);
      }
    }
  }
  choose(index) {
    this.describe(index);
    if (this.states[index].unlocked && this.states[index].total) this.stages[index].enter();
  }
}
