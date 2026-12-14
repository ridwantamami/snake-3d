// Collectibles: a glossy red apple (regular food) and a golden gem fruit
// (timed bonus). Both float, spin, pop in with an elastic scale and cast a
// glowing halo + a countdown ring for the bonus.
import * as THREE from 'three';
import { COLORS } from '../config.js';
import { cellToWorld } from '../snake/SnakeModel.js';
import { createGlowTexture } from '../snake/textures.js';
import { easeOutElastic } from '../utils/math.js';

const glowTex = createGlowTexture();

function makeApple() {
  const g = new THREE.Group();
  const geo = new THREE.SphereGeometry(0.3, 40, 28);
  const p = geo.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    const r = Math.hypot(x, z);
    // Classic apple: dimple on top and bottom, slightly wider shoulders.
    const dimple = Math.exp(-(r * r) / 0.006) * 0.07;
    const ny = y > 0 ? y - dimple : y + dimple * 0.6;
    const shoulder = 1 + 0.08 * Math.max(0, y / 0.3);
    p.setXYZ(i, x * shoulder, ny * 0.92, z * shoulder);
  }
  geo.computeVertexNormals();
  const body = new THREE.Mesh(
    geo,
    new THREE.MeshPhysicalMaterial({ color: COLORS.apple, roughness: 0.28, clearcoat: 1, clearcoatRoughness: 0.12, emissive: 0x3a0005 }),
  );
  body.castShadow = true;
  g.add(body);
  const stem = new THREE.Mesh(
    new THREE.CylinderGeometry(0.022, 0.03, 0.18, 8),
    new THREE.MeshStandardMaterial({ color: 0x6b4423, roughness: 0.8 }),
  );
  stem.position.y = 0.3;
  stem.rotation.z = 0.2;
  g.add(stem);
  const leafShape = new THREE.Shape();
  leafShape.moveTo(0, 0);
  leafShape.quadraticCurveTo(0.12, 0.08, 0.24, 0);
  leafShape.quadraticCurveTo(0.12, -0.08, 0, 0);
  const leaf = new THREE.Mesh(
    new THREE.ShapeGeometry(leafShape, 8),
    new THREE.MeshStandardMaterial({ color: 0x5cbf3a, roughness: 0.6, side: THREE.DoubleSide }),
  );
  leaf.position.set(0.02, 0.33, 0);
  leaf.rotation.set(-0.6, 0.4, 0.5);
  g.add(leaf);
  return g;
}

function makeGolden() {
  const g = new THREE.Group();
  const gem = new THREE.Mesh(
    new THREE.OctahedronGeometry(0.3, 0),
    new THREE.MeshPhysicalMaterial({
      color: COLORS.gold,
      metalness: 0.6,
      roughness: 0.18,
      clearcoat: 1,
      emissive: 0xb36b00,
      emissiveIntensity: 0.6,
      flatShading: true,
    }),
  );
  gem.scale.set(1, 1.35, 1);
  gem.castShadow = true;
  g.add(gem);
  const ringMesh = new THREE.Mesh(
    new THREE.TorusGeometry(0.42, 0.03, 8, 40),
    new THREE.MeshStandardMaterial({ color: 0xfff2b0, emissive: 0xffc93c, emissiveIntensity: 1 }),
  );
  ringMesh.rotation.x = Math.PI / 2;
  g.add(ringMesh);
  g.userData.ring = ringMesh;
  return g;
}

class Pickup {
  constructor(scene, kind) {
    this.kind = kind;
    this.cell = null;
    this.active = false;
    this.age = 0;
    this.root = new THREE.Group();
    this.model = kind === 'apple' ? makeApple() : makeGolden();
    this.root.add(this.model);

    const halo = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: glowTex,
        color: kind === 'apple' ? 0xff6a5a : 0xffd54a,
        transparent: true,
        opacity: 0.55,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      }),
    );
    halo.scale.setScalar(1.6);
    this.halo = halo;
    this.root.add(halo);

    const spot = new THREE.Mesh(
      new THREE.CircleGeometry(0.46, 32),
      new THREE.MeshBasicMaterial({
        map: glowTex,
        color: kind === 'apple' ? 0xff8a5c : 0xffdd55,
        transparent: true,
        opacity: 0.7,
        depthWrite: false,
      }),
    );
    spot.rotation.x = -Math.PI / 2;
    spot.position.y = 0.012;
    this.spot = spot;
    this.root.add(spot);

    if (kind === 'golden') {
      this.timerMat = new THREE.MeshBasicMaterial({ color: 0xffc93c, transparent: true, opacity: 0.95, depthWrite: false });
      this.timer = new THREE.Mesh(new THREE.RingGeometry(0.5, 0.6, 48, 1, 0, Math.PI * 2), this.timerMat);
      this.timer.rotation.x = -Math.PI / 2;
      this.timer.position.y = 0.02;
      this.root.add(this.timer);
      this.lastFrac = 1;
    }

    this.root.visible = false;
    scene.add(this.root);
  }

  place(cell) {
    this.cell = { ...cell };
    this.active = true;
    this.age = 0;
    this.root.visible = true;
    this.root.position.set(cellToWorld(cell.x), 0, cellToWorld(cell.z));
  }

  hide() {
    this.active = false;
    this.root.visible = false;
  }

  worldPos(out = new THREE.Vector3()) {
    return out.set(this.root.position.x, 0.45, this.root.position.z);
  }

  update(dt, time, timeFrac = 1) {
    if (!this.active) return;
    this.age += dt;
    const pop = easeOutElastic(Math.min(1, this.age / 0.7));
    const s = Math.max(0.001, pop);
    this.model.scale.setScalar(s);
    this.model.position.y = 0.45 + Math.sin(time * 2.6 + this.cell.x) * 0.09;
    this.model.rotation.y += dt * (this.kind === 'apple' ? 1.4 : 2.6);
    if (this.kind === 'golden') {
      this.model.userData.ring.rotation.z += dt * 3;
      this.model.userData.ring.rotation.x = Math.PI / 2 + Math.sin(time * 3) * 0.3;
    }
    this.halo.position.y = this.model.position.y;
    this.halo.material.opacity = (0.4 + Math.sin(time * 4) * 0.12) * s;
    this.spot.scale.setScalar(0.85 + Math.sin(time * 2.6 + this.cell.x) * 0.1);

    if (this.timer) {
      const frac = Math.max(0, timeFrac);
      if (Math.abs(frac - this.lastFrac) > 0.01 || frac === 0) {
        this.timer.geometry.dispose();
        this.timer.geometry = new THREE.RingGeometry(0.5, 0.6, 48, 1, Math.PI / 2, Math.PI * 2 * Math.max(frac, 0.001));
        this.lastFrac = frac;
      }
      // Blink when about to vanish.
      this.root.visible = frac > 0.25 || Math.sin(time * 22) > -0.2;
      this.timerMat.color.setHex(frac > 0.3 ? 0xffc93c : 0xff5a3c);
    }
  }
}

export class FoodManager {
  constructor(scene) {
    this.apple = new Pickup(scene, 'apple');
    this.golden = new Pickup(scene, 'golden');
    this.goldenTime = 0;
    this.goldenLife = 1;
  }

  reset() {
    this.apple.hide();
    this.golden.hide();
  }

  spawnGolden(cell, life) {
    this.golden.place(cell);
    this.goldenTime = life;
    this.goldenLife = life;
  }

  update(dt, time, paused) {
    if (this.golden.active && !paused) {
      this.goldenTime -= dt;
      if (this.goldenTime <= 0) this.golden.hide();
    }
    this.apple.update(dt, time);
    this.golden.update(dt, time, this.goldenTime / this.goldenLife);
  }
}
