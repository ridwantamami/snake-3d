// DOM overlay: HUD, menu, pause, game over, countdown, toasts and toggles.

const $ = (sel) => document.querySelector(sel);

export class UI {
  constructor(handlers) {
    this.h = handlers;
    this.screens = {
      menu: $('#screen-menu'),
      pause: $('#screen-pause'),
      over: $('#screen-over'),
    };
    this.hud = $('#hud');
    this.scoreEl = $('#score');
    this.highEl = $('#high');
    this.levelEl = $('#level');
    this.speedBar = $('#speed-bar');
    this.lengthEl = $('#length');
    this.countEl = $('#countdown');
    this.toastEl = $('#toast');
    this.dpad = $('#dpad');

    const bind = (id, fn) => $(id).addEventListener('click', (e) => {
      e.currentTarget.blur();
      fn();
    });
    bind('#btn-play', () => this.h.onPlay());
    bind('#btn-resume', () => this.h.onResume());
    bind('#btn-restart-pause', () => this.h.onRestart());
    bind('#btn-menu-pause', () => this.h.onMenu());
    bind('#btn-restart', () => this.h.onRestart());
    bind('#btn-menu-over', () => this.h.onMenu());
    bind('#btn-pause', () => this.h.onPauseToggle());
    bind('#btn-music', () => this.h.onMusic());
    bind('#btn-sfx', () => this.h.onSfx());
    bind('#btn-restart-hud', () => this.h.onRestart());
    bind('#btn-camera', () => this.h.onCamReset());
    this.needle = $('#compass-needle');
    this.camBtn = $('#btn-camera');
    this.lastHeading = null;
  }

  show(name) {
    for (const [k, el] of Object.entries(this.screens)) el.classList.toggle('visible', k === name);
    document.body.dataset.screen = name || 'game';
  }

  setHUDVisible(v) {
    this.hud.classList.toggle('visible', v);
    this.dpad.classList.toggle('visible', v);
  }

  setScore(score, bump = false) {
    this.scoreEl.textContent = String(score);
    if (bump) {
      this.scoreEl.parentElement.classList.remove('bump');
      void this.scoreEl.offsetWidth;
      this.scoreEl.parentElement.classList.add('bump');
    }
  }

  setHigh(high, isNew = false) {
    this.highEl.textContent = String(high);
    this.highEl.parentElement.classList.toggle('record', isNew);
    for (const el of document.querySelectorAll('[data-high]')) el.textContent = String(high);
  }

  setLevel(level, frac, length) {
    this.levelEl.textContent = String(level);
    this.speedBar.style.width = `${Math.round(frac * 100)}%`;
    this.lengthEl.textContent = String(length);
  }

  /** Rotate the compass so its arrow shows where the arena's "north" is on screen. */
  setCompass(heading, custom) {
    const deg = Math.round((heading * 180) / Math.PI);
    if (deg !== this.lastHeading) {
      this.lastHeading = deg;
      this.needle.style.transform = `rotate(${deg}deg)`;
    }
    this.camBtn.classList.toggle('custom', custom);
  }

  setPaused(paused) {
    $('#btn-pause').classList.toggle('is-paused', paused);
    $('#btn-pause').setAttribute('aria-label', paused ? 'Resume' : 'Pause');
  }

  setMusic(on) {
    $('#btn-music').classList.toggle('off', !on);
    $('#btn-music').setAttribute('aria-pressed', String(on));
  }

  setSfx(on) {
    $('#btn-sfx').classList.toggle('off', !on);
    $('#btn-sfx').setAttribute('aria-pressed', String(on));
  }

  countdown(text) {
    const el = this.countEl;
    el.textContent = text;
    el.classList.remove('go');
    void el.offsetWidth;
    el.classList.add('go');
  }

  hideCountdown() {
    this.countEl.classList.remove('go');
    this.countEl.textContent = '';
  }

  toast(text, kind = '') {
    const el = this.toastEl;
    el.textContent = text;
    el.className = 'toast ' + kind;
    void el.offsetWidth;
    el.classList.add('show');
  }

  gameOver({ score, best, record, length, apples, golden, won }) {
    $('#over-title').textContent = won ? 'YOU WIN!' : 'GAME OVER';
    $('#over-score').textContent = String(score);
    $('#over-best').textContent = String(best);
    $('#over-length').textContent = String(length);
    $('#over-apples').textContent = String(apples);
    $('#over-golden').textContent = String(golden);
    $('#over-record').classList.toggle('visible', record);
    this.show('over');
    setTimeout(() => $('#btn-restart').focus({ preventScroll: true }), 50);
  }
}
