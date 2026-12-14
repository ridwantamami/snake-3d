// Turns the grid state of SnakeLogic into a living character:
//  - interpolates head and tail between grid steps (gradual growth),
//  - smooths the path with a centripetal Catmull-Rom spline (rounded turns),
//  - adds a ground-locked slither wave, neck lift, tapering tail and
//    swallow bulges that travel down the body after eating.
import * as THREE from 'three';
import { GRID, CELL, SNAKE } from '../config.js';
import { smoothstep, lerpAngle, damp } from '../utils/math.js';
import { SnakeHead } from './SnakeHead.js';
import { SnakeBody } from './SnakeBody.js';

export const cellToWorld = (c) => (c - (GRID - 1) / 2) * CELL;

const MAX_SAMPLES = SNAKE.maxRings;

function cr(p0, p1, p2, p3, t) {
  // Centripetal Catmull-Rom (alpha = 0.5), 2D.
  const d01 = Math.pow(Math.hypot(p1[0] - p0[0], p1[1] - p0[1]), 0.5) + 1e-4;
  const d12 = Math.pow(Math.hypot(p2[0] - p1[0], p2[1] - p1[1]), 0.5) + 1e-4;
  const d23 = Math.pow(Math.hypot(p3[0] - p2[0], p3[1] - p2[1]), 0.5) + 1e-4;
  const t0 = 0, t1 = d01, t2 = t1 + d12, t3 = t2 + d23;
  const tt = t1 + (t2 - t1) * t;
  const out = [0, 0];
  for (let k = 0; k < 2; k++) {
    const A1 = ((t1 - tt) / (t1 - t0)) * p0[k] + ((tt - t0) / (t1 - t0)) * p1[k];
    const A2 = ((t2 - tt) / (t2 - t1)) * p1[k] + ((tt - t1) / (t2 - t1)) * p2[k];
    const A3 = ((t3 - tt) / (t3 - t2)) * p2[k] + ((tt - t2) / (t3 - t2)) * p3[k];
    const B1 = ((t2 - tt) / (t2 - t0)) * A1 + ((tt - t0) / (t2 - t0)) * A2;
    const B2 = ((t3 - tt) / (t3 - t1)) * A2 + ((tt - t1) / (t3 - t1)) * A3;
    out[k] = ((t2 - tt) / (t2 - t1)) * B1 + ((tt - t1) / (t2 - t1)) * B2;
  }
  return out;
}

export class SnakeModel {
  constructor(scene) {
    this.scene = scene;
    this.root = new THREE.Group();
    this.root.name = 'Snake';
    scene.add(this.root);

    this.head = new SnakeHead();
    this.body = new SnakeBody();
    this.root.add(this.body.mesh);
    this.root.add(this.head.group);

    // Scratch buffers (no allocation per frame).
    this.sx = new Float32Array(MAX_SAMPLES);
    this.sz = new Float32Array(MAX_SAMPLES);
    this.cx = new Float32Array(MAX_SAMPLES);
    this.cy = new Float32Array(MAX_SAMPLES);
    this.cz = new Float32Array(MAX_SAMPLES);
    this.rad = new Float32Array(MAX_SAMPLES);
    this.dist = new Float32Array(MAX_SAMPLES);
    this.count = 0;

    this.bulges = [];
    this.yaw = 0;
    this.flash = 0;
    this.headWorld = new THREE.Vector3();
    this.headForward = new THREE.Vector3(1, 0, 0);
    this.mixer = null;
  }

  /** Replace the procedural head/segments with a user supplied glTF scene. */
  applyGLTF(gltf) {
    const sceneRoot = gltf.scene;
    let headNode = null;
    let segNode = null;
    sceneRoot.traverse((o) => {
      if (!headNode && /head/i.test(o.name)) headNode = o;
      if (!segNode && o.isMesh && /(body|segment|spine)/i.test(o.name)) segNode = o;
    });
    const head = headNode || sceneRoot;
    head.parent?.remove(head);
    const box = new THREE.Box3().setFromObject(head);
    const size = box.getSize(new THREE.Vector3());
    const center = box.getCenter(new THREE.Vector3());
    const holder = new THREE.Group();
    head.position.sub(center);
    holder.add(head);
    holder.scale.setScalar(1.0 / Math.max(size.x, size.y, size.z, 1e-3));
    head.traverse((o) => {
      if (o.isMesh) {
        o.castShadow = true;
        o.receiveShadow = true;
      }
    });
    this.head.inner.clear();
    this.head.inner.add(holder);
    this.head.eyes = [];
    this.head.tongue = new THREE.Group();
    if (segNode) {
      this.body.useSegment(segNode);
      this.root.add(this.body.segmentMesh);
    }
    if (gltf.animations?.length) {
      this.mixer = new THREE.AnimationMixer(head);
      this.mixer.clipAction(gltf.animations[0]).play();
    }
  }

  addBulge(strength = 1) {
    this.bulges.push({ pos: 0.1, amp: 0.13 * strength });
  }

  setDead(dead) {
    this.head.setDead(dead);
    this.flash = dead ? 1 : 0;
  }

  /**
   * @param {import('./SnakeLogic.js').SnakeLogic} logic
   * @param {number} t step progress 0..1
   * @param {number} dt frame delta
   * @param {number} speedUnits world units per second (for bulge travel)
   */
  update(logic, t, dt, speedUnits, lookTarget) {
    const cells = logic.cells;
    const n = cells.length;
    // ---- 1. control points (head interpolated, tail retracting) ----
    const pts = [];
    const hx = cellToWorld(logic.prevHead.x + (cells[0].x - logic.prevHead.x) * t);
    const hz = cellToWorld(logic.prevHead.z + (cells[0].z - logic.prevHead.z) * t);
    pts.push([hx, hz]);
    for (let i = 1; i < n; i++) pts.push([cellToWorld(cells[i].x), cellToWorld(cells[i].z)]);
    const last = cells[n - 1];
    const tf = logic.tailFrom;
    if (tf.x !== last.x || tf.z !== last.z) {
      // Tail end still sliding from its old cell towards the new last cell.
      pts.push([cellToWorld(tf.x + (last.x - tf.x) * t), cellToWorld(tf.z + (last.z - tf.z) * t)]);
    }
    // Remove degenerate points.
    const P = [pts[0]];
    for (let i = 1; i < pts.length; i++) {
      const q = P[P.length - 1];
      if (Math.hypot(pts[i][0] - q[0], pts[i][1] - q[1]) > 1e-3) P.push(pts[i]);
    }
    if (P.length < 2) P.push([P[0][0] - this.headForward.x * 0.5, P[0][1] - this.headForward.z * 0.5]);

    // ---- 2. sample the smoothed centre line ----
    let cnt = 0;
    const spu = SNAKE.samplesPerUnit;
    for (let i = 0; i < P.length - 1 && cnt < MAX_SAMPLES - 2; i++) {
      const p1 = P[i], p2 = P[i + 1];
      const p0 = i > 0 ? P[i - 1] : [2 * p1[0] - p2[0], 2 * p1[1] - p2[1]];
      const p3 = i + 2 < P.length ? P[i + 2] : [2 * p2[0] - p1[0], 2 * p2[1] - p1[1]];
      const len = Math.hypot(p2[0] - p1[0], p2[1] - p1[1]);
      const steps = Math.max(1, Math.ceil(len * spu));
      for (let s = 0; s < steps && cnt < MAX_SAMPLES - 2; s++) {
        const q = cr(p0, p1, p2, p3, s / steps);
        this.sx[cnt] = q[0];
        this.sz[cnt] = q[1];
        cnt++;
      }
    }
    const pe = P[P.length - 1];
    this.sx[cnt] = pe[0];
    this.sz[cnt] = pe[1];
    cnt++;

    // Arc length.
    this.dist[0] = 0;
    for (let i = 1; i < cnt; i++) {
      this.dist[i] = this.dist[i - 1] + Math.hypot(this.sx[i] - this.sx[i - 1], this.sz[i] - this.sz[i - 1]);
    }
    const L = this.dist[cnt - 1];

    // ---- 3. radius, height and slither ----
    for (const b of this.bulges) b.pos += dt * Math.max(5, speedUnits * 1.3);
    this.bulges = this.bulges.filter((b) => b.pos < L + 0.5);
    const travelled = logic.steps + t;
    const R = SNAKE.radius;
    const taperLen = Math.min(2.8, L * 0.6);
    for (let i = 0; i < cnt; i++) {
      const d = this.dist[i];
      let r = R * (0.86 + 0.14 * smoothstep(0, 0.7, d));
      if (d > L - taperLen) {
        const f = (L - d) / taperLen;
        r *= 0.1 + 0.9 * Math.pow(Math.max(f, 0), 0.75);
      }
      for (const b of this.bulges) {
        const x = (d - b.pos) / 0.42;
        r += b.amp * Math.exp(-x * x);
      }
      if (i === cnt - 1) r = 0.001;
      this.rad[i] = r;

      // Lateral slither: a wave fixed to the ground so the body follows one track.
      const i0 = Math.max(0, i - 1), i1 = Math.min(cnt - 1, i + 1);
      let tx = this.sx[i0] - this.sx[i1];
      let tz = this.sz[i0] - this.sz[i1];
      const tl = Math.hypot(tx, tz) || 1;
      tx /= tl;
      tz /= tl;
      const env = smoothstep(0.35, 1.8, d) * (1 - 0.6 * smoothstep(L - 1.2, L, d));
      const w = SNAKE.wiggle * env * Math.sin(SNAKE.wiggleFreq * (d - travelled));
      this.cx[i] = this.sx[i] - tz * w;
      this.cz[i] = this.sz[i] + tx * w;
      const lift = SNAKE.neckLift * (1 - smoothstep(0, 1.25, d));
      const tailLift = 0.12 * smoothstep(L - 0.7, L, d) * smoothstep(1.5, 3, L);
      this.cy[i] = r * SNAKE.flatten + lift + tailLift + 0.005;
    }
    this.count = cnt;
    this.body.update(this.cx, this.cy, this.cz, this.rad, this.dist, cnt);

    // ---- 4. head placement ----
    let k = 1;
    while (k < cnt - 1 && this.dist[k] < 0.3) k++;
    const fx = this.sx[0] - this.sx[k];
    const fz = this.sz[0] - this.sz[k];
    if (Math.hypot(fx, fz) > 1e-4) {
      const targetYaw = Math.atan2(fx, fz);
      this.yaw = lerpAngle(this.yaw, targetYaw, damp(22, dt));
    }
    this.headForward.set(Math.sin(this.yaw), 0, Math.cos(this.yaw));
    const bob = Math.sin(travelled * Math.PI) * 0.018;
    this.headWorld.set(
      this.cx[0] + this.headForward.x * 0.2,
      this.cy[0] + 0.09 + bob,
      this.cz[0] + this.headForward.z * 0.2,
    );
    this.head.group.position.copy(this.headWorld);
    this.head.group.rotation.set(0, this.yaw, 0);

    if (lookTarget) {
      const local = this.head.group.worldToLocal(lookTarget.clone());
      this.head.lookAt(local);
    }
    this.head.update(dt);
    if (this.mixer) this.mixer.update(dt);

    // ---- 5. damage flash ----
    if (this.flash > 0) {
      const f = this.head.dead ? 0.35 + 0.35 * Math.sin(performance.now() / 60) : 0;
      this.body.setFlash(Math.max(0, f));
      this.head.setFlash(Math.max(0, f));
    } else {
      this.body.setFlash(0);
      this.head.setFlash(0);
    }
  }
}
