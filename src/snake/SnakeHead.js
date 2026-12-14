// The character's head, modelled to match the reference art: rounded green
// cranium with scales, broad yellow muzzle and cheeks, huge glossy green eyes
// with thick dark brows, a friendly smile and a flicking forked red tongue.
// Local space: +Z forward, +Y up, origin at the head's centre.
import * as THREE from 'three';
import { COLORS } from '../config.js';
import { clamp, smoothstep } from '../utils/math.js';
import { createHeadTextures } from './textures.js';

const SX = 0.4, SY = 0.29, SZ = 0.5;
const LID_OPEN = -1.45, LID_CLOSED = 0.55;
export const HEAD_SCALE = 1.28;

/** Maps a unit direction onto the head surface (shared by mesh + details). */
function deform(nx, ny, nz, out = new THREE.Vector3()) {
  const f = clamp(nz, 0, 1);
  let x = nx * SX * (1 - 0.26 * f);
  let y = ny * SY * (1 - 0.1 * f);
  const z = nz * SZ;
  if (y < 0) y *= 0.78;
  // Gentle forehead dome behind the eyes.
  y += 0.05 * Math.max(ny, 0) * (1 - Math.abs(nz));
  // Cheeks puff out slightly at the back half.
  x *= 1 + 0.08 * Math.max(-nz, 0);
  return out.set(x, y, z);
}

function surface(dx, dy, dz, push = 1.0) {
  const v = new THREE.Vector3(dx, dy, dz).normalize();
  return deform(v.x, v.y, v.z).multiplyScalar(push);
}

export class SnakeHead {
  constructor() {
    this.group = new THREE.Group();
    this.group.name = 'SnakeHead';
    this.inner = new THREE.Group(); // animated (squash, tilt) under the placed group
    this.scaler = new THREE.Group();
    this.scaler.scale.setScalar(HEAD_SCALE);
    this.group.add(this.scaler);
    this.scaler.add(this.inner);

    this.time = 0;
    this.nextBlink = 2 + Math.random() * 2;
    this.blinkT = -1;
    this.nextTongue = 1.2;
    this.tongueT = -1;
    this.chompT = -1;
    this.dead = false;
    this.deadT = 0;

    this.buildSkull();
    this.buildEyes();
    this.buildFace();
  }

  buildSkull() {
    const geo = new THREE.SphereGeometry(1, 72, 48);
    geo.rotateX(Math.PI / 2); // poles to the front/back so UV pinch hides in nose and neck
    const pos = geo.attributes.position;
    const colors = new Float32Array(pos.count * 3);
    const green = new THREE.Color(0x5fbd3f);
    const greenTop = new THREE.Color(0x3d9a35);
    const yellow = new THREE.Color(COLORS.yellow);
    const lime = new THREE.Color(0xd7ea6a);
    const c = new THREE.Color();
    const v = new THREE.Vector3();
    for (let i = 0; i < pos.count; i++) {
      const nx = pos.getX(i), ny = pos.getY(i), nz = pos.getZ(i);
      deform(nx, ny, nz, v);
      pos.setXYZ(i, v.x, v.y, v.z);
      // Yellow muzzle/cheeks below a line that rises towards the nose.
      const boundary = -0.1 + 0.8 * Math.pow(Math.max(nz, 0), 2.2) - 0.25 * Math.max(-nz, 0);
      const yel = smoothstep(-0.05, 0.05, boundary - ny);
      c.copy(green).lerp(greenTop, smoothstep(0.35, 0.95, ny));
      const rim = 1 - Math.min(1, Math.abs(boundary - ny) / 0.09);
      c.lerp(lime, rim * 0.5);
      c.lerp(yellow, yel);
      colors[i * 3] = c.r;
      colors[i * 3 + 1] = c.g;
      colors[i * 3 + 2] = c.b;
    }
    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    geo.computeVertexNormals();

    const { map, bumpMap } = createHeadTextures();
    map.repeat.set(1, 1);
    this.skinMaterial = new THREE.MeshPhysicalMaterial({
      vertexColors: true,
      map,
      bumpMap,
      bumpScale: 0.7,
      roughness: 0.48,
      clearcoat: 0.45,
      clearcoatRoughness: 0.35,
      emissive: 0x000000,
    });
    this.skull = new THREE.Mesh(geo, this.skinMaterial);
    this.skull.castShadow = true;
    this.skull.receiveShadow = true;
    this.inner.add(this.skull);
  }

  buildEyes() {
    const white = new THREE.MeshPhysicalMaterial({ color: 0xffffff, roughness: 0.15, clearcoat: 1, clearcoatRoughness: 0.05 });
    const iris = new THREE.MeshPhysicalMaterial({ color: 0x5fc43a, roughness: 0.2, clearcoat: 1, emissive: 0x1d4d10, emissiveIntensity: 0.4 });
    const irisRing = new THREE.MeshStandardMaterial({ color: 0x24691d, roughness: 0.4 });
    const pupil = new THREE.MeshPhysicalMaterial({ color: 0x050805, roughness: 0.05, clearcoat: 1 });
    const shine = new THREE.MeshBasicMaterial({ color: 0xffffff });
    this.lidMaterial = new THREE.MeshPhysicalMaterial({ color: 0x55b53c, roughness: 0.5, clearcoat: 0.4 });
    const brow = new THREE.MeshStandardMaterial({ color: 0x1b1410, roughness: 0.6 });

    const R = 0.165;
    this.eyes = [];
    for (const side of [-1, 1]) {
      const eye = new THREE.Group();
      eye.position.set(side * 0.19, 0.19, 0.1);
      const gaze = new THREE.Vector3(side * 0.14, 0.32, 1).normalize();

      const sclera = new THREE.Mesh(new THREE.SphereGeometry(R, 32, 24), white);
      sclera.castShadow = true;
      eye.add(sclera);

      const ring = new THREE.Mesh(new THREE.SphereGeometry(0.118, 28, 20), irisRing);
      ring.position.copy(gaze).multiplyScalar(0.07);
      eye.add(ring);
      const ir = new THREE.Mesh(new THREE.SphereGeometry(0.104, 28, 20), iris);
      ir.position.copy(gaze).multiplyScalar(0.092);
      eye.add(ir);
      const pu = new THREE.Mesh(new THREE.SphereGeometry(0.066, 24, 16), pupil);
      pu.position.copy(gaze).multiplyScalar(0.146);
      eye.add(pu);
      const sh = new THREE.Mesh(new THREE.SphereGeometry(0.026, 12, 8), shine);
      const shDir = gaze.clone().add(new THREE.Vector3(side * 0.25, 0.45, 0)).normalize();
      sh.position.copy(shDir).multiplyScalar(0.188);
      eye.add(sh);
      const sh2 = new THREE.Mesh(new THREE.SphereGeometry(0.012, 8, 6), shine);
      sh2.position.copy(gaze.clone().add(new THREE.Vector3(-side * 0.2, -0.25, 0)).normalize()).multiplyScalar(0.19);
      eye.add(sh2);

      // Eyelid: a green cap hinged at the eye centre, rotates down to blink.
      const lidPivot = new THREE.Group();
      const lid = new THREE.Mesh(
        new THREE.SphereGeometry(R * 1.06, 32, 16, 0, Math.PI * 2, 0, Math.PI * 0.4),
        this.lidMaterial,
      );
      lid.castShadow = true;
      lidPivot.add(lid);
      lidPivot.rotation.x = LID_OPEN; // open: cap tucked to the top-back
      eye.add(lidPivot);

      // Thick cartoon eyebrow.
      const browMesh = new THREE.Mesh(new THREE.TorusGeometry(0.16, 0.03, 10, 28, 1.7), brow);
      browMesh.rotation.z = Math.PI / 2 - 0.85 + side * 0.12;
      browMesh.position.set(0, 0.035, 0.02);
      const browGroup = new THREE.Group();
      browGroup.add(browMesh);
      browGroup.rotation.x = -0.55;
      browGroup.rotation.y = side * 0.25;
      eye.add(browGroup);

      this.inner.add(eye);
      this.eyes.push({ eye, lidPivot, pupil: pu, iris: ir, ring, side, browGroup });
    }
  }

  buildFace() {
    const dark = new THREE.MeshStandardMaterial({ color: 0x3a2a12, roughness: 0.7 });
    for (const side of [-1, 1]) {
      const n = new THREE.Mesh(new THREE.SphereGeometry(0.022, 10, 8), dark);
      n.scale.set(1.4, 0.7, 1);
      n.position.copy(surface(side * 0.16, 0.3, 1, 0.995));
      this.inner.add(n);
    }

    // Smile: a curve hugging the muzzle.
    const pts = [];
    for (let i = 0; i <= 12; i++) {
      const a = ((i / 12) * 2 - 1) * 0.88; // across the face
      const dir = new THREE.Vector3(a * 1.0, -0.42 + 0.3 * a * a, Math.cos(a * 1.0) + 0.15);
      pts.push(surface(dir.x, dir.y, dir.z, 1.003));
    }
    const smile = new THREE.Mesh(
      new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 40, 0.02, 8, false),
      new THREE.MeshStandardMaterial({ color: COLORS.mouth, roughness: 0.5 }),
    );
    this.inner.add(smile);

    // Forked tongue.
    const tongueMat = new THREE.MeshPhysicalMaterial({ color: COLORS.tongue, roughness: 0.3, clearcoat: 0.8 });
    this.tongue = new THREE.Group();
    this.tongue.position.copy(surface(0, -0.4, 1, 0.97));
    const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.028, 0.28, 10), tongueMat);
    stem.rotation.x = Math.PI / 2;
    stem.position.z = 0.14;
    stem.scale.set(1.5, 1, 0.6);
    this.tongue.add(stem);
    for (const side of [-1, 1]) {
      const fork = new THREE.Mesh(new THREE.ConeGeometry(0.02, 0.16, 8), tongueMat);
      fork.rotation.x = Math.PI / 2;
      fork.rotation.y = side * 0.45;
      fork.position.set(side * 0.035, 0, 0.33);
      fork.scale.set(1.2, 1, 0.6);
      this.tongue.add(fork);
    }
    this.tongue.scale.set(1, 1, 0.001);
    this.tongue.visible = false;
    this.inner.add(this.tongue);
  }

  chomp() {
    this.chompT = 0;
  }

  setDead(dead) {
    this.dead = dead;
    this.deadT = 0;
  }

  /** Point the pupils toward a target expressed in the head's local space. */
  lookAt(localTarget) {
    for (const e of this.eyes) {
      const dir = localTarget.clone().sub(e.eye.position);
      dir.y *= 0.3;
      const len = dir.length();
      if (len < 1e-3) continue;
      dir.normalize();
      const gaze = new THREE.Vector3(e.side * 0.14, 0.32, 1).normalize().lerp(dir, 0.35).normalize();
      e.target = gaze;
    }
  }

  update(dt) {
    this.time += dt;

    // Blinking.
    this.nextBlink -= dt;
    if (this.nextBlink <= 0 && this.blinkT < 0) {
      this.blinkT = 0;
      this.nextBlink = 2.2 + Math.random() * 3.5;
    }
    let lid = LID_OPEN;
    if (this.blinkT >= 0) {
      this.blinkT += dt;
      const k = this.blinkT / 0.16;
      lid = LID_OPEN + (LID_CLOSED - LID_OPEN) * Math.sin(Math.min(k, 1) * Math.PI);
      if (k >= 1) this.blinkT = -1;
    }
    if (this.dead) lid = LID_OPEN + (LID_CLOSED - LID_OPEN) * 0.6 * Math.min(1, this.deadT * 4);
    for (const e of this.eyes) {
      e.lidPivot.rotation.x = lid;
      if (e.target) {
        const g = e.target;
        e.ring.position.lerp(g.clone().multiplyScalar(0.07), Math.min(1, dt * 10));
        e.iris.position.lerp(g.clone().multiplyScalar(0.092), Math.min(1, dt * 10));
        e.pupil.position.lerp(g.clone().multiplyScalar(0.146), Math.min(1, dt * 10));
      }
    }

    // Tongue flicks.
    this.nextTongue -= dt;
    if (this.nextTongue <= 0 && this.tongueT < 0 && !this.dead) {
      this.tongueT = 0;
      this.nextTongue = 1.6 + Math.random() * 2.4;
    }
    if (this.tongueT >= 0) {
      this.tongueT += dt;
      const k = this.tongueT / 0.55;
      const out = Math.sin(Math.min(k, 1) * Math.PI);
      this.tongue.visible = out > 0.02;
      this.tongue.scale.z = Math.max(0.001, out);
      this.tongue.rotation.y = Math.sin(this.tongueT * 55) * 0.18 * out;
      this.tongue.rotation.x = 0.25 + Math.sin(this.tongueT * 40) * 0.12;
      if (k >= 1) {
        this.tongueT = -1;
        this.tongue.visible = false;
      }
    }

    // Chomp squash-and-stretch when eating.
    let sx = 1, sy = 1, sz = 1;
    if (this.chompT >= 0) {
      this.chompT += dt;
      const k = this.chompT / 0.32;
      const w = Math.sin(Math.min(k, 1) * Math.PI) * (1 - k * 0.3);
      sx = 1 + 0.18 * w;
      sy = 1 - 0.14 * w;
      sz = 1 + 0.1 * w;
      if (k >= 1) this.chompT = -1;
    }
    this.inner.scale.set(sx, sy, sz);

    // Idle bob + dazed tilt on death.
    if (this.dead) {
      this.deadT += dt;
      this.inner.rotation.z = Math.sin(this.deadT * 9) * 0.25 * Math.exp(-this.deadT * 1.5) + 0.3 * Math.min(1, this.deadT * 3);
      this.inner.rotation.x = -0.15 * Math.min(1, this.deadT * 3);
    } else {
      this.inner.rotation.z *= 0.85;
      this.inner.rotation.x = Math.sin(this.time * 3.1) * 0.035;
    }
  }

  setFlash(amount) {
    const col = new THREE.Color(0xff2030).multiplyScalar(amount);
    this.skinMaterial.emissive.copy(col);
    this.lidMaterial.emissive.copy(col);
  }
}
