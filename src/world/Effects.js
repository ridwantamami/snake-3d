// Pooled visual effects: particle bursts (one InstancedMesh), floor shockwave
// rings, rising sparkles and floating score labels (DOM, projected to screen).
import * as THREE from 'three';
import { createGlowTexture } from '../snake/textures.js';

const MAX_PARTICLES = 260;

export class Effects {
  constructor(scene, camera, labelLayer) {
    this.scene = scene;
    this.camera = camera;
    this.labelLayer = labelLayer;

    const geo = new THREE.IcosahedronGeometry(0.07, 0);
    const mat = new THREE.MeshStandardMaterial({ roughness: 0.4, emissive: 0x222222 });
    this.mesh = new THREE.InstancedMesh(geo, mat, MAX_PARTICLES);
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.mesh.castShadow = true;
    this.mesh.frustumCulled = false;
    this.mesh.count = 0;
    // Make sure instanceColor exists.
    this.mesh.setColorAt(0, new THREE.Color(1, 1, 1));
    scene.add(this.mesh);

    this.particles = [];
    this.dummy = new THREE.Object3D();
    this.color = new THREE.Color();

    this.ringTex = createGlowTexture('rgba(255,255,255,1)');
    this.rings = [];
    for (let i = 0; i < 6; i++) {
      const m = new THREE.Mesh(
        new THREE.RingGeometry(0.7, 0.95, 48),
        new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0, depthWrite: false }),
      );
      m.rotation.x = -Math.PI / 2;
      m.visible = false;
      scene.add(m);
      this.rings.push({ mesh: m, t: 1, dur: 0.6, scale: 1 });
    }
    this.labels = [];
  }

  burst(pos, colors, count = 36, power = 1) {
    for (let i = 0; i < count; i++) {
      if (this.particles.length >= MAX_PARTICLES) this.particles.shift();
      const a = Math.random() * Math.PI * 2;
      const up = 2.5 + Math.random() * 3.5;
      const sp = (1.2 + Math.random() * 2.6) * power;
      this.particles.push({
        x: pos.x, y: pos.y, z: pos.z,
        vx: Math.cos(a) * sp, vy: up * power, vz: Math.sin(a) * sp,
        life: 0, max: 0.6 + Math.random() * 0.6,
        size: 0.6 + Math.random() * 1.1,
        rot: Math.random() * 6,
        color: colors[i % colors.length],
      });
    }
  }

  shockwave(pos, color = 0xffffff, scale = 1, dur = 0.55) {
    const r = this.rings.find((x) => x.t >= 1) || this.rings[0];
    r.t = 0;
    r.dur = dur;
    r.scale = scale;
    r.mesh.material.color.setHex(color);
    r.mesh.position.set(pos.x, 0.03, pos.z);
    r.mesh.visible = true;
  }

  floatText(worldPos, text, cls = '') {
    const el = document.createElement('div');
    el.className = 'float-text ' + cls;
    el.textContent = text;
    this.labelLayer.appendChild(el);
    this.labels.push({ el, pos: worldPos.clone(), t: 0 });
  }

  clear() {
    this.particles.length = 0;
    this.mesh.count = 0;
    for (const l of this.labels) l.el.remove();
    this.labels.length = 0;
    for (const r of this.rings) {
      r.t = 1;
      r.mesh.visible = false;
    }
  }

  update(dt) {
    // Particles.
    const d = this.dummy;
    let n = 0;
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.life += dt;
      if (p.life >= p.max) {
        this.particles.splice(i, 1);
        continue;
      }
      p.vy -= 12 * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.z += p.vz * dt;
      if (p.y < 0.05) {
        p.y = 0.05;
        p.vy *= -0.4;
        p.vx *= 0.7;
        p.vz *= 0.7;
      }
      p.rot += dt * 8;
      const k = 1 - p.life / p.max;
      d.position.set(p.x, p.y, p.z);
      d.rotation.set(p.rot, p.rot * 0.7, 0);
      d.scale.setScalar(p.size * Math.min(1, k * 2.5));
      d.updateMatrix();
      this.mesh.setMatrixAt(n, d.matrix);
      this.mesh.setColorAt(n, this.color.setHex(p.color));
      n++;
    }
    this.mesh.count = n;
    this.mesh.instanceMatrix.needsUpdate = true;
    if (this.mesh.instanceColor) this.mesh.instanceColor.needsUpdate = true;

    // Rings.
    for (const r of this.rings) {
      if (r.t >= 1) continue;
      r.t = Math.min(1, r.t + dt / r.dur);
      const e = 1 - Math.pow(1 - r.t, 3);
      r.mesh.scale.setScalar((0.3 + e * 1.6) * r.scale);
      r.mesh.material.opacity = (1 - r.t) * 0.85;
      if (r.t >= 1) r.mesh.visible = false;
    }

    // Floating labels.
    const v = new THREE.Vector3();
    const w = window.innerWidth, h = window.innerHeight;
    for (let i = this.labels.length - 1; i >= 0; i--) {
      const l = this.labels[i];
      l.t += dt;
      if (l.t > 1.1) {
        l.el.remove();
        this.labels.splice(i, 1);
        continue;
      }
      v.copy(l.pos);
      v.y += l.t * 1.4;
      v.project(this.camera);
      const x = (v.x * 0.5 + 0.5) * w;
      const y = (-v.y * 0.5 + 0.5) * h;
      const s = l.t < 0.15 ? 0.6 + (l.t / 0.15) * 0.6 : 1.2 - Math.min(0.2, (l.t - 0.15));
      l.el.style.transform = `translate(-50%,-50%) translate(${x}px,${y}px) scale(${s})`;
      l.el.style.opacity = String(l.t > 0.7 ? 1 - (l.t - 0.7) / 0.4 : 1);
    }
  }
}
