// All sound is synthesised with the Web Audio API (no files to load):
// SFX for eating, bonus, level-up, countdown, turning and game over, plus a
// looping procedural background track (bass, chords, pluck melody, drums)
// whose tempo rises gently with the game speed.

const NOTE = (n) => 440 * Math.pow(2, (n - 69) / 12);

// C major / A minor feel: C  Am  F  G (MIDI roots)
const PROGRESSION = [
  { root: 48, chord: [60, 64, 67] },
  { root: 45, chord: [57, 60, 64] },
  { root: 41, chord: [57, 60, 65] },
  { root: 43, chord: [55, 59, 62] },
];
const PENTA = [72, 74, 76, 79, 81, 84];
// Melody pattern per bar (index into PENTA or -1 rest), 16 steps.
const MELODY = [
  [0, -1, 2, -1, 3, -1, 2, 1, -1, 0, -1, 2, 4, -1, 3, -1],
  [2, -1, 1, -1, 0, -1, -1, 1, 2, -1, 4, -1, 3, 2, -1, -1],
  [3, -1, 4, -1, 5, -1, 4, 3, -1, 2, -1, 3, 1, -1, 0, -1],
  [1, -1, 2, 3, -1, 4, -1, 3, 2, -1, 1, -1, 2, -1, -1, -1],
];

export class AudioManager {
  constructor() {
    this.ctx = null;
    this.musicOn = true;
    this.sfxOn = true;
    this.playing = false;
    this.tempo = 108;
    this.step = 0;
    this.nextTime = 0;
    this.timer = null;
  }

  /** Must be called from a user gesture (browser autoplay policy). */
  unlock() {
    if (!this.ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      this.ctx = new AC();
      this.master = this.ctx.createGain();
      this.master.gain.value = 0.8;
      const comp = this.ctx.createDynamicsCompressor();
      comp.threshold.value = -14;
      comp.ratio.value = 4;
      this.master.connect(comp).connect(this.ctx.destination);
      this.sfx = this.ctx.createGain();
      this.sfx.gain.value = 0.7;
      this.sfx.connect(this.master);
      this.music = this.ctx.createGain();
      this.music.gain.value = 0.0;
      this.music.connect(this.master);
      // Shared noise buffer for drums and crunch sounds.
      const len = this.ctx.sampleRate;
      this.noise = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
      const d = this.noise.getChannelData(0);
      for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    }
    if (this.ctx.state === 'suspended') this.ctx.resume().catch(() => {});
  }

  get now() {
    return this.ctx ? this.ctx.currentTime : 0;
  }

  // ---------- primitives ----------
  tone({ freq, type = 'sine', start = this.now, dur = 0.15, vol = 0.3, slideTo = null, dest = this.sfx, attack = 0.005, filter = null }) {
    if (!this.ctx) return;
    const o = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    o.type = type;
    o.frequency.setValueAtTime(freq, start);
    if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, start + dur);
    g.gain.setValueAtTime(0.0001, start);
    g.gain.exponentialRampToValueAtTime(vol, start + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, start + dur);
    let node = o;
    if (filter) {
      const f = this.ctx.createBiquadFilter();
      f.type = filter.type || 'lowpass';
      f.frequency.setValueAtTime(filter.freq, start);
      if (filter.to) f.frequency.exponentialRampToValueAtTime(filter.to, start + dur);
      f.Q.value = filter.q || 1;
      node.connect(f);
      node = f;
    }
    node.connect(g).connect(dest);
    o.start(start);
    o.stop(start + dur + 0.05);
  }

  noiseHit({ start = this.now, dur = 0.08, vol = 0.2, type = 'highpass', freq = 6000, dest = this.sfx }) {
    if (!this.ctx) return;
    const s = this.ctx.createBufferSource();
    s.buffer = this.noise;
    const f = this.ctx.createBiquadFilter();
    f.type = type;
    f.frequency.value = freq;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(vol, start);
    g.gain.exponentialRampToValueAtTime(0.0001, start + dur);
    s.connect(f).connect(g).connect(dest);
    s.start(start, Math.random() * 0.5);
    s.stop(start + dur + 0.02);
  }

  // ---------- sound effects ----------
  playEat(combo = 0) {
    if (!this.sfxOn || !this.ctx) return;
    const t = this.now;
    const base = 72 + Math.min(combo, 7);
    this.noiseHit({ start: t, dur: 0.06, vol: 0.25, type: 'bandpass', freq: 2500 });
    [0, 4, 7, 12].forEach((iv, i) =>
      this.tone({ freq: NOTE(base + iv), type: 'triangle', start: t + i * 0.045, dur: 0.16, vol: 0.22 }),
    );
    this.tone({ freq: 180, slideTo: 90, type: 'sine', start: t, dur: 0.12, vol: 0.35 });
  }

  playGolden() {
    if (!this.sfxOn || !this.ctx) return;
    const t = this.now;
    [84, 88, 91, 96, 100, 103].forEach((n, i) => {
      this.tone({ freq: NOTE(n), type: 'sine', start: t + i * 0.05, dur: 0.35, vol: 0.16 });
      this.tone({ freq: NOTE(n + 12), type: 'triangle', start: t + i * 0.05 + 0.02, dur: 0.2, vol: 0.05 });
    });
  }

  playBonusSpawn() {
    if (!this.sfxOn || !this.ctx) return;
    const t = this.now;
    [79, 84, 91].forEach((n, i) => this.tone({ freq: NOTE(n), type: 'sine', start: t + i * 0.07, dur: 0.25, vol: 0.12 }));
  }

  playLevelUp() {
    if (!this.sfxOn || !this.ctx) return;
    const t = this.now;
    [67, 72, 76, 79].forEach((n, i) =>
      this.tone({ freq: NOTE(n), type: 'square', start: t + i * 0.08, dur: 0.18, vol: 0.08, filter: { freq: 3000 } }),
    );
  }

  playTurn() {
    if (!this.sfxOn || !this.ctx) return;
    this.tone({ freq: 520, slideTo: 640, type: 'sine', dur: 0.05, vol: 0.05 });
  }

  playCount(final = false) {
    if (!this.sfxOn || !this.ctx) return;
    this.tone({ freq: final ? 1046 : 660, type: 'triangle', dur: final ? 0.4 : 0.18, vol: 0.25 });
  }

  playClick() {
    if (!this.sfxOn || !this.ctx) return;
    this.tone({ freq: 880, slideTo: 1200, type: 'sine', dur: 0.06, vol: 0.12 });
  }

  playGameOver() {
    if (!this.sfxOn || !this.ctx) return;
    const t = this.now;
    this.noiseHit({ start: t, dur: 0.35, vol: 0.45, type: 'lowpass', freq: 900 });
    this.tone({ freq: 220, slideTo: 55, type: 'sawtooth', start: t, dur: 0.6, vol: 0.25, filter: { freq: 1800, to: 200 } });
    [67, 63, 60, 55].forEach((n, i) =>
      this.tone({ freq: NOTE(n), type: 'triangle', start: t + 0.35 + i * 0.18, dur: i === 3 ? 0.8 : 0.22, vol: 0.2 }),
    );
  }

  // ---------- music ----------
  setTempo(bpm) {
    this.tempo = bpm;
  }

  startMusic() {
    if (!this.ctx || this.playing) return;
    this.playing = true;
    this.step = 0;
    this.nextTime = this.now + 0.08;
    this.music.gain.cancelScheduledValues(this.now);
    this.music.gain.setTargetAtTime(this.musicOn ? 0.42 : 0, this.now, 0.3);
    this.timer = setInterval(() => this.schedule(), 25);
  }

  stopMusic() {
    if (!this.playing) return;
    this.playing = false;
    clearInterval(this.timer);
    if (this.ctx) this.music.gain.setTargetAtTime(0, this.now, 0.1);
  }

  duck(on) {
    if (!this.ctx) return;
    const v = this.musicOn ? (on ? 0.12 : 0.42) : 0;
    this.music.gain.setTargetAtTime(v, this.now, 0.15);
  }

  setMusic(on) {
    this.musicOn = on;
    if (this.ctx) this.music.gain.setTargetAtTime(on ? 0.42 : 0, this.now, 0.2);
  }

  setSfx(on) {
    this.sfxOn = on;
  }

  schedule() {
    const stepDur = 60 / this.tempo / 4;
    while (this.nextTime < this.now + 0.12) {
      this.playStep(this.step, this.nextTime, stepDur);
      this.nextTime += stepDur;
      this.step = (this.step + 1) % 64;
    }
  }

  playStep(step, t, sd) {
    const bar = Math.floor(step / 16);
    const s = step % 16;
    const { root, chord } = PROGRESSION[bar];
    const m = this.music;

    // Kick on 1 and 3, soft snare-ish clap on 2 and 4, hats on off-beats.
    if (s % 8 === 0) this.tone({ freq: 140, slideTo: 45, type: 'sine', start: t, dur: 0.18, vol: 0.55, dest: m });
    if (s % 8 === 4) this.noiseHit({ start: t, dur: 0.12, vol: 0.16, type: 'bandpass', freq: 1800, dest: m });
    if (s % 2 === 1) this.noiseHit({ start: t, dur: 0.035, vol: s % 4 === 3 ? 0.07 : 0.04, freq: 8000, dest: m });

    // Bouncy bass.
    if (s % 4 === 0 || s === 10 || s === 14) {
      const n = s === 10 ? root + 7 : s === 14 ? root + 12 : root;
      this.tone({ freq: NOTE(n), type: 'triangle', start: t, dur: sd * 1.8, vol: 0.34, dest: m });
    }

    // Soft chord stabs.
    if (s === 0 || s === 6 || s === 12) {
      for (const n of chord) {
        this.tone({ freq: NOTE(n), type: 'sawtooth', start: t, dur: sd * 3, vol: 0.035, attack: 0.02, dest: m, filter: { freq: 1400, to: 500 } });
      }
    }

    // Pluck melody.
    const mi = MELODY[bar][s];
    if (mi >= 0) {
      this.tone({ freq: NOTE(PENTA[mi]), type: 'square', start: t, dur: sd * 1.6, vol: 0.06, dest: m, filter: { freq: 2600, to: 700, q: 2 } });
      this.tone({ freq: NOTE(PENTA[mi] + 12), type: 'sine', start: t, dur: sd, vol: 0.03, dest: m });
    }
  }
}
