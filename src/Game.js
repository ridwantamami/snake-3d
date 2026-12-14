// Game orchestrator: renderer + scene setup, state machine, fixed-step grid
// simulation with interpolated rendering, scoring, difficulty and feedback.
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { GRID, SPEED, SCORE, SNAKE, COLORS, STORAGE_KEYS, MODEL_URL } from './config.js';
import { SnakeLogic } from './snake/SnakeLogic.js';
import { SnakeModel, cellToWorld } from './snake/SnakeModel.js';
import { Arena } from './world/Arena.js';
import { FoodManager } from './world/Food.js';
import { Effects } from './world/Effects.js';
import { CameraRig } from './world/CameraRig.js';
import { AudioManager } from './core/AudioManager.js';
import { Input } from './core/Input.js';
import { CameraControls } from './core/CameraControls.js';
import { UI } from './ui/UI.js';
import * as storage from './utils/storage.js';
import { randInt } from './utils/math.js';

export class Game {
  constructor(container) {
    this.container = container;
    this.state = 'boot';
    this.time = 0;
    this.acc = 0;
    this.stateTime = 0;

    this.initRenderer();
    this.initScene();

    this.logic = new SnakeLogic(GRID);
    this.snake = new SnakeModel(this.scene);
    this.arena = new Arena(this.scene);
    this.food = new FoodManager(this.scene);
    this.effects = new Effects(this.scene, this.camera, document.getElementById('labels'));
    this.rig = new CameraRig(this.camera);
    this.audio = new AudioManager();

    const settings = storage.load(STORAGE_KEYS.settings, { music: true, sfx: true });
    this.audio.setMusic(settings.music !== false);
    this.audio.setSfx(settings.sfx !== false);
    this.highScore = Number(storage.load(STORAGE_KEYS.highScore, 0)) || 0;

    this.ui = new UI({
      onPlay: () => this.startGame(),
      onResume: () => this.resume(),
      onRestart: () => this.startGame(),
      onMenu: () => this.toMenu(),
      onPauseToggle: () => this.togglePause(),
      onMusic: () => this.toggleMusic(),
      onSfx: () => this.toggleSfx(),
    });
    this.ui.setHigh(this.highScore);
    this.ui.setMusic(this.audio.musicOn);
    this.ui.setSfx(this.audio.sfxOn);

    this.camControls = new CameraControls(this.renderer.domElement, this.rig, {
      onChange: () => this.onCameraChanged(),
    });
    this.input = new Input(
      {
        onDir: (d) => this.onDir(d),
        onPause: () => {
          if (this.state === 'menu') this.startGame();
          else if (this.state === 'over') this.startGame();
          else this.togglePause();
        },
        onConfirm: () => {
          if (this.state === 'menu' || this.state === 'over') this.startGame();
          else if (this.state === 'paused') this.resume();
        },
        onRestart: () => {
          if (this.state !== 'menu') this.startGame();
        },
        onMusic: () => this.toggleMusic(),
        onCamTurn: (dir) => {
          this.rig.turnQuarter(dir);
          this.onCameraChanged();
        },
        onCamReset: () => this.camControls.reset(),
        isMultiTouch: () => this.camControls.multiTouch,
      },
      this.renderer.domElement,
      document.getElementById('dpad'),
    );

    window.addEventListener('resize', () => this.onResize());
    document.addEventListener('visibilitychange', () => {
      if (document.hidden && this.state === 'playing') this.pause();
    });

    this.frameTimes = [];
    this.pixelRatio = Math.min(window.devicePixelRatio || 1, 2);
    this.tryLoadModel();
    this.toMenu();
    this.last = performance.now();
    this.renderer.setAnimationLoop((t) => this.frame(t));
    document.body.classList.add('ready');
  }

  // ------------------------------------------------------------------ setup
  initRenderer() {
    const r = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    r.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    r.setSize(window.innerWidth, window.innerHeight);
    r.shadowMap.enabled = true;
    r.shadowMap.type = THREE.PCFSoftShadowMap;
    r.toneMapping = THREE.ACESFilmicToneMapping;
    r.toneMappingExposure = 1.05;
    r.outputColorSpace = THREE.SRGBColorSpace;
    this.container.appendChild(r.domElement);
    this.renderer = r;
  }

  initScene() {
    const scene = new THREE.Scene();
    scene.background = new THREE.Color(COLORS.sky);
    scene.fog = new THREE.Fog(COLORS.sky, 38, 90);
    this.scene = scene;
    this.camera = new THREE.PerspectiveCamera(42, window.innerWidth / window.innerHeight, 0.1, 200);

    scene.add(new THREE.HemisphereLight(0xe8f6ff, 0x8fae63, 1.25));
    scene.add(new THREE.AmbientLight(0xffffff, 0.18));
    const sun = new THREE.DirectionalLight(0xfff1d6, 2.6);
    sun.position.set(9, 18, 7);
    sun.castShadow = true;
    const small = Math.min(window.innerWidth, window.innerHeight) < 700;
    sun.shadow.mapSize.set(small ? 1024 : 2048, small ? 1024 : 2048);
    const ext = GRID / 2 + 4;
    Object.assign(sun.shadow.camera, { left: -ext, right: ext, top: ext, bottom: -ext, near: 1, far: 50 });
    sun.shadow.bias = -0.0004;
    sun.shadow.normalBias = 0.03;
    sun.shadow.radius = 3;
    scene.add(sun);
    scene.add(sun.target);
    this.sun = sun;

    // Warm point light that follows the apple for a little glow on the snake.
    this.foodLight = new THREE.PointLight(0xff7a5a, 2.2, 3.5, 2);
    scene.add(this.foodLight);
  }

  /** Optional user model: assets/snake.glb (head + optional body segment). */
  async tryLoadModel() {
    if (location.protocol === 'file:') return;
    try {
      const res = await fetch(MODEL_URL, { method: 'HEAD' });
      if (!res.ok) return;
      const gltf = await new GLTFLoader().loadAsync(MODEL_URL);
      this.snake.applyGLTF(gltf);
      console.info('[snake3d] custom model loaded from', MODEL_URL);
    } catch {
      /* procedural character stays in place */
    }
  }

  onResize() {
    this.renderer.setSize(window.innerWidth, window.innerHeight);
    this.rig.resize();
  }

  // ----------------------------------------------------------- game states
  resetRound() {
    this.logic.reset(SNAKE.startLength);
    this.snake.bulges.length = 0;
    this.snake.setDead(false);
    this.snake.yaw = Math.PI / 2;
    this.food.reset();
    this.effects.clear();
    this.score = 0;
    this.apples = 0;
    this.goldens = 0;
    this.level = 1;
    this.combo = 0;
    this.lastEat = -10;
    this.newRecord = false;
    this.acc = 0;
    this.interval = SPEED.startInterval;
    this.spawnApple();
  }

  toMenu() {
    this.state = 'menu';
    this.stateTime = 0;
    this.resetRound();
    this.interval = 0.11;
    this.rig.setMode('menu');
    this.ui.show('menu');
    this.ui.setHUDVisible(false);
    this.ui.hideCountdown();
    this.audio.stopMusic();
  }

  startGame() {
    this.audio.unlock();
    this.audio.playClick();
    this.resetRound();
    this.state = 'countdown';
    this.stateTime = 0;
    this.countStep = -1;
    this.rig.setMode('play');
    this.ui.show(null);
    this.ui.setHUDVisible(true);
    this.ui.setScore(0);
    this.ui.setHigh(this.highScore);
    this.ui.setPaused(false);
    this.updateLevelUI();
    this.audio.setTempo(108);
    this.audio.stopMusic();
    this.audio.startMusic();
  }

  togglePause() {
    if (this.state === 'playing') this.pause();
    else if (this.state === 'paused') this.resume();
  }

  pause() {
    if (this.state !== 'playing') return;
    this.state = 'paused';
    this.ui.show('pause');
    this.ui.setPaused(true);
    this.audio.duck(true);
    setTimeout(() => document.getElementById('btn-resume').focus({ preventScroll: true }), 30);
  }

  resume() {
    if (this.state !== 'paused') return;
    this.audio.unlock();
    this.state = 'playing';
    this.ui.show(null);
    this.ui.setPaused(false);
    this.audio.duck(false);
  }

  toggleMusic() {
    this.audio.unlock();
    this.audio.setMusic(!this.audio.musicOn);
    if (this.audio.musicOn && (this.state === 'playing' || this.state === 'countdown')) this.audio.startMusic();
    this.ui.setMusic(this.audio.musicOn);
    this.saveSettings();
  }

  toggleSfx() {
    this.audio.unlock();
    this.audio.setSfx(!this.audio.sfxOn);
    this.ui.setSfx(this.audio.sfxOn);
    this.audio.playClick();
    this.saveSettings();
  }

  saveSettings() {
    storage.save(STORAGE_KEYS.settings, { music: this.audio.musicOn, sfx: this.audio.sfxOn });
  }

  /**
   * Controls follow the camera: "up" always moves away from the viewer, even
   * after the player has orbited the view. Snaps to the nearest quarter turn.
   */
  screenToWorldDir(d) {
    const order = ['up', 'right', 'down', 'left'];
    const i = order.indexOf(d);
    if (i < 0) return d;
    return order[(i - this.rig.quarter + 4) % 4];
  }

  onCameraChanged() {
    const q = this.rig.quarter;
    if (q !== this.lastQuarter) {
      this.lastQuarter = q;
      const byUser = this.rig.clock - this.rig.lastInteract < 1.5;
      if (byUser && (this.state === 'playing' || this.state === 'paused' || this.state === 'countdown')) {
        this.ui.toast(q === 0 ? 'Kamera: arah normal' : 'Kontrol mengikuti arah kamera', 'cam');
      }
    }
  }

  onDir(screenDir) {
    const d = this.screenToWorldDir(screenDir);
    if (this.state === 'playing' || this.state === 'countdown') {
      if (this.logic.turn(d)) this.audio.playTurn();
    } else if (this.state === 'paused') {
      this.resume();
      this.logic.turn(d);
    }
  }

  // ------------------------------------------------------------- gameplay
  freeCells() {
    const taken = new Set(this.logic.cells.map((c) => c.x + ',' + c.z));
    for (const p of [this.food.apple, this.food.golden]) if (p.active) taken.add(p.cell.x + ',' + p.cell.z);
    const free = [];
    const h = this.logic.head;
    for (let z = 0; z < GRID; z++) {
      for (let x = 0; x < GRID; x++) {
        if (!taken.has(x + ',' + z)) free.push({ x, z, far: Math.abs(x - h.x) + Math.abs(z - h.z) >= 3 });
      }
    }
    return free;
  }

  pickCell() {
    const free = this.freeCells();
    if (!free.length) return null;
    const far = free.filter((c) => c.far);
    const list = far.length ? far : free;
    return list[randInt(list.length)];
  }

  spawnApple() {
    const c = this.pickCell();
    if (!c) {
      this.food.apple.hide();
      return false;
    }
    this.food.apple.place(c);
    return true;
  }

  updateLevelUI() {
    const lvl = 1 + Math.floor(this.apples / SPEED.foodsPerLevel);
    const frac = (SPEED.startInterval - this.interval) / (SPEED.startInterval - SPEED.minInterval);
    this.ui.setLevel(lvl, Math.max(0.04, frac), this.logic.cells.length + this.logic.pendingGrowth);
  }

  recomputeSpeed() {
    this.interval = Math.max(SPEED.minInterval, SPEED.startInterval - this.apples * SPEED.perFood);
    const lvl = 1 + Math.floor(this.apples / SPEED.foodsPerLevel);
    if (lvl > this.level) {
      this.level = lvl;
      if (this.state === 'playing') {
        this.ui.toast(`SPEED UP! Lv ${lvl}`, 'speed');
        this.audio.playLevelUp();
      }
    }
    this.audio.setTempo(Math.min(150, 108 + (this.level - 1) * 5));
  }

  addScore(n) {
    this.score += n;
    this.ui.setScore(this.score, true);
    if (this.score > this.highScore) {
      if (!this.newRecord && this.highScore > 0) this.ui.toast('NEW HIGH SCORE!', 'record');
      this.newRecord = true;
      this.highScore = this.score;
      storage.save(STORAGE_KEYS.highScore, this.highScore);
      this.ui.setHigh(this.highScore, true);
    }
  }

  eat(kind) {
    const live = this.state === 'playing';
    const p = kind === 'apple' ? this.food.apple : this.food.golden;
    const pos = p.worldPos();
    p.hide();
    this.snake.head.chomp();
    this.snake.addBulge(kind === 'golden' ? 1.4 : 1);

    if (kind === 'apple') {
      this.logic.grow(SCORE.appleGrowth);
      this.apples++;
      this.combo = this.time - this.lastEat < 2.5 ? this.combo + 1 : 0;
      this.lastEat = this.time;
      this.effects.burst(pos, [COLORS.apple, 0xffd84d, COLORS.lime, 0xffffff], 34);
      this.effects.shockwave(pos, 0xffe27a, 1);
      if (live) {
        this.addScore(SCORE.apple);
        this.effects.floatText(pos, `+${SCORE.apple}`);
        this.audio.playEat(this.combo);
        this.rig.punch(0.8);
      }
      if (this.apples % SCORE.goldenEvery === 0 && !this.food.golden.active) {
        const c = this.pickCell();
        if (c) {
          this.food.spawnGolden(c, SCORE.goldenLifetime);
          if (live) {
            this.audio.playBonusSpawn();
            this.ui.toast('GOLDEN FRUIT!', 'gold');
          }
        }
      }
      if (!this.spawnApple() && live && !this.food.golden.active) this.win();
    } else {
      this.logic.grow(SCORE.goldenGrowth);
      this.goldens++;
      this.effects.burst(pos, [COLORS.gold, 0xfff4b8, 0xffffff, 0xffa82e], 60, 1.25);
      this.effects.shockwave(pos, 0xffd34a, 1.6, 0.8);
      if (live) {
        this.addScore(SCORE.golden);
        this.effects.floatText(pos, `+${SCORE.golden}`, 'gold');
        this.audio.playGolden();
        this.rig.punch(1.3);
        this.rig.shake(0.35);
      }
    }
    this.recomputeSpeed();
    if (live) this.updateLevelUI();
  }

  tick() {
    if (this.state === 'menu') this.logic.autopilot(this.food.golden.active ? this.food.golden.cell : this.food.apple.cell);
    const res = this.logic.step();
    if (res.dead) {
      if (this.state === 'menu') {
        this.resetRound();
        this.interval = 0.11;
      } else {
        this.die(res);
      }
      return false;
    }
    const h = this.logic.head;
    if (this.food.apple.active && h.x === this.food.apple.cell.x && h.z === this.food.apple.cell.z) this.eat('apple');
    if (this.food.golden.active && h.x === this.food.golden.cell.x && h.z === this.food.golden.cell.z) this.eat('golden');
    if (this.state === 'playing') this.updateLevelUI();
    return true;
  }

  die(res) {
    this.state = 'dying';
    this.stateTime = 0;
    this.acc = this.interval; // freeze visuals exactly on the last cell
    this.snake.setDead(true);
    this.audio.playGameOver();
    this.audio.stopMusic();
    this.rig.shake(1);
    this.rig.setMode('dead');
    const hp = this.snake.headWorld.clone();
    this.effects.burst(hp, [COLORS.green, COLORS.yellow, 0xffffff, COLORS.lime], 40, 0.9);
    this.effects.shockwave(hp, 0xff5a4a, 1.4, 0.7);
    this.ui.toast(res.reason === 'wall' ? 'BONK! Kena dinding' : 'Ouch! Menabrak tubuh sendiri', 'danger');
    this.ui.setHUDVisible(false);
    this.saveHigh();
  }

  win() {
    this.state = 'dying';
    this.stateTime = 0;
    this.won = true;
    this.audio.playGolden();
    this.saveHigh();
  }

  saveHigh() {
    if (this.score >= this.highScore) {
      this.highScore = this.score;
      storage.save(STORAGE_KEYS.highScore, this.highScore);
    }
  }

  // ------------------------------------------------------------ main loop
  frame(now) {
    const rawDt = (now - this.last) / 1000;
    this.last = now;
    const dt = Math.min(0.05, Math.max(0, rawDt));
    this.time += dt;
    this.stateTime += dt;
    this.adaptQuality(rawDt);

    switch (this.state) {
      case 'menu':
      case 'playing':
        this.acc += dt;
        // Cap catch-up so a long frame never teleports the snake several cells.
        if (this.acc > this.interval * 3) this.acc = this.interval * 3;
        while (this.acc >= this.interval) {
          this.acc -= this.interval;
          if (!this.tick()) break;
          if (this.state !== 'playing' && this.state !== 'menu') break;
        }
        break;
      case 'countdown': {
        const step = Math.floor(this.stateTime / 0.6);
        if (step !== this.countStep) {
          this.countStep = step;
          if (step < 3) {
            this.ui.countdown(String(3 - step));
            this.audio.playCount(false);
          } else if (step === 3) {
            this.ui.countdown('GO!');
            this.audio.playCount(true);
            this.state = 'playing';
            this.acc = 0;
          }
        }
        break;
      }
      case 'dying':
        if (this.stateTime > 1.5) {
          this.state = 'over';
          this.ui.gameOver({
            score: this.score,
            best: this.highScore,
            record: this.newRecord,
            length: this.logic.cells.length,
            apples: this.apples,
            golden: this.goldens,
            won: !!this.won,
          });
          this.won = false;
        }
        break;
      default:
    }

    const moving = this.state === 'playing' || this.state === 'menu';
    const t = this.state === 'countdown' ? 0 : Math.min(1, this.acc / this.interval);
    const lookTarget = this.food.golden.active ? this.food.golden.worldPos() : this.food.apple.active ? this.food.apple.worldPos() : null;
    this.snake.update(this.logic, t, this.state === 'paused' ? 0 : dt, 1 / this.interval, lookTarget);
    if (this.state === 'dying') this.snake.flash = 1;

    this.food.update(dt, this.time, !moving);
    if (this.food.apple.active) {
      this.foodLight.visible = true;
      this.foodLight.position.copy(this.food.apple.worldPos()).setY(0.9);
      this.foodLight.intensity = 1.6 + Math.sin(this.time * 4) * 0.4;
    } else this.foodLight.visible = false;

    this.effects.update(this.state === 'paused' ? 0 : dt);
    this.arena.update(this.time);
    this.rig.update(dt, this.snake.headWorld, this.time);
    this.ui.setCompass(this.rig.heading, this.rig.isCustom);
    if (this.rig.quarter !== this.lastQuarter) this.onCameraChanged();
    this.renderer.render(this.scene, this.camera);
  }

  /** Lower the pixel ratio if the device cannot hold ~50 fps. */
  adaptQuality(rawDt) {
    this.frameTimes.push(rawDt);
    if (this.frameTimes.length < 90) return;
    const avg = this.frameTimes.reduce((a, b) => a + b, 0) / this.frameTimes.length;
    this.frameTimes.length = 0;
    if (avg > 1 / 48 && this.pixelRatio > 1) {
      this.pixelRatio = Math.max(1, this.pixelRatio - 0.25);
      this.renderer.setPixelRatio(this.pixelRatio);
      this.renderer.setSize(window.innerWidth, window.innerHeight);
    }
  }

  /** Small debug/test surface (used by automated play tests). */
  debugState() {
    return {
      state: this.state,
      score: this.score,
      high: this.highScore,
      length: this.logic.cells.length,
      head: { ...this.logic.head },
      dir: { ...this.logic.dir },
      apple: this.food.apple.active ? { ...this.food.apple.cell } : null,
      golden: this.food.golden.active ? { ...this.food.golden.cell } : null,
      interval: this.interval,
      level: this.level,
      world: cellToWorld(this.logic.head.x),
    };
  }
}
