// Garden arena: a sandy checker board with a soft grid, mossy rounded stone
// walls, a grassy meadow around it and low-poly decorations (instanced).
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { GRID, CELL, COLORS } from '../config.js';
import { createFloorTexture } from '../snake/textures.js';

export class Arena {
  constructor(scene) {
    this.group = new THREE.Group();
    this.group.name = 'Arena';
    scene.add(this.group);
    this.size = GRID * CELL;
    this.buildFloor();
    this.buildWalls();
    this.buildMeadow();
    this.buildDecor();
    this.buildFireflies();
  }

  buildFloor() {
    const S = this.size;
    const tex = createFloorTexture(GRID);
    const top = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.92 });
    const side = new THREE.MeshStandardMaterial({ color: 0xc9a86a, roughness: 0.95 });
    const slab = new THREE.Mesh(new THREE.BoxGeometry(S, 0.4, S), [side, side, top, side, side, side]);
    slab.position.y = -0.2;
    slab.receiveShadow = true;
    this.group.add(slab);
  }

  buildWalls() {
    const S = this.size;
    const T = 0.7; // wall thickness
    const H = 0.62;
    const stone = new THREE.MeshStandardMaterial({ color: 0xb8ab93, roughness: 0.85 });
    const moss = new THREE.MeshStandardMaterial({ color: 0x6fb446, roughness: 0.75 });
    const len = S + T * 2;
    const specs = [
      [0, -(S / 2 + T / 2), len, T],
      [0, S / 2 + T / 2, len, T],
      [-(S / 2 + T / 2), 0, T, S],
      [S / 2 + T / 2, 0, T, S],
    ];
    for (const [x, z, w, d] of specs) {
      const wall = new THREE.Mesh(new RoundedBoxGeometry(w, H, d, 3, 0.16), stone);
      wall.position.set(x, H / 2 - 0.25, z);
      wall.castShadow = true;
      wall.receiveShadow = true;
      this.group.add(wall);
      const cap = new THREE.Mesh(new RoundedBoxGeometry(w + 0.04, 0.14, d + 0.04, 2, 0.06), moss);
      cap.position.set(x, H - 0.24, z);
      cap.castShadow = true;
      cap.receiveShadow = true;
      this.group.add(cap);
    }
    // Corner posts with glowing lantern tops.
    const postGeo = new RoundedBoxGeometry(1.0, 1.0, 1.0, 3, 0.2);
    const lampGeo = new THREE.SphereGeometry(0.2, 20, 14);
    const lampMat = new THREE.MeshStandardMaterial({ color: 0xfff1a8, emissive: 0xffd35c, emissiveIntensity: 1.4 });
    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) {
        const p = new THREE.Mesh(postGeo, stone);
        p.position.set(sx * (S / 2 + T / 2), 0.25, sz * (S / 2 + T / 2));
        p.castShadow = true;
        p.receiveShadow = true;
        this.group.add(p);
        const lamp = new THREE.Mesh(lampGeo, lampMat);
        lamp.position.set(p.position.x, 0.95, p.position.z);
        this.group.add(lamp);
      }
    }
  }

  buildMeadow() {
    const g = new THREE.Mesh(
      new THREE.CircleGeometry(90, 64),
      new THREE.MeshStandardMaterial({ color: COLORS.grass, roughness: 1 }),
    );
    g.rotation.x = -Math.PI / 2;
    g.position.y = -0.42;
    g.receiveShadow = true;
    this.group.add(g);
  }

  buildDecor() {
    const S = this.size;
    const rand = (() => {
      let s = 1234;
      return () => ((s = (s * 16807) % 2147483647) / 2147483647);
    })();
    const ring = (min, max) => {
      // A random point outside the arena walls.
      for (;;) {
        const x = (rand() * 2 - 1) * max;
        const z = (rand() * 2 - 1) * max;
        if (Math.max(Math.abs(x), Math.abs(z)) > min) return [x, z];
      }
    };
    const dummy = new THREE.Object3D();

    // Bushes.
    const bushGeo = new THREE.IcosahedronGeometry(0.8, 1);
    const bushMat = new THREE.MeshStandardMaterial({ color: 0x4f9e3a, roughness: 0.9, flatShading: true });
    const bushes = new THREE.InstancedMesh(bushGeo, bushMat, 70);
    const bushColor = new THREE.Color();
    for (let i = 0; i < bushes.count; i++) {
      const [x, z] = ring(S / 2 + 1.8, S / 2 + 14);
      const s = 0.6 + rand() * 1.1;
      dummy.position.set(x, -0.35 + s * 0.45, z);
      dummy.scale.set(s, s * 0.8, s);
      dummy.rotation.set(0, rand() * 6, 0);
      dummy.updateMatrix();
      bushes.setMatrixAt(i, dummy.matrix);
      bushes.setColorAt(i, bushColor.setHSL(0.27 + rand() * 0.06, 0.5, 0.35 + rand() * 0.12));
    }
    bushes.castShadow = true;
    bushes.receiveShadow = true;
    this.group.add(bushes);

    // Rocks.
    const rockGeo = new THREE.DodecahedronGeometry(0.5, 0);
    const rockMat = new THREE.MeshStandardMaterial({ color: 0xa99f8e, roughness: 0.95, flatShading: true });
    const rocks = new THREE.InstancedMesh(rockGeo, rockMat, 40);
    for (let i = 0; i < rocks.count; i++) {
      const [x, z] = ring(S / 2 + 1.4, S / 2 + 12);
      const s = 0.4 + rand() * 0.9;
      dummy.position.set(x, -0.4 + s * 0.2, z);
      dummy.scale.set(s, s * 0.6, s * (0.8 + rand() * 0.4));
      dummy.rotation.set(rand(), rand() * 6, rand());
      dummy.updateMatrix();
      rocks.setMatrixAt(i, dummy.matrix);
    }
    rocks.castShadow = true;
    rocks.receiveShadow = true;
    this.group.add(rocks);

    // Flowers (stem + head), consistent yellow/red accents of the game.
    const flowerHead = new THREE.InstancedMesh(
      new THREE.SphereGeometry(0.14, 10, 8),
      new THREE.MeshStandardMaterial({ roughness: 0.6 }),
      120,
    );
    const col = new THREE.Color();
    const palette = [0xffd84d, 0xff6b6b, 0xffffff, 0xffa24d];
    for (let i = 0; i < flowerHead.count; i++) {
      const [x, z] = ring(S / 2 + 1.2, S / 2 + 10);
      dummy.position.set(x, -0.1 + rand() * 0.15, z);
      dummy.scale.setScalar(0.7 + rand() * 0.6);
      dummy.rotation.set(0, 0, 0);
      dummy.updateMatrix();
      flowerHead.setMatrixAt(i, dummy.matrix);
      flowerHead.setColorAt(i, col.setHex(palette[i % palette.length]));
    }
    this.group.add(flowerHead);

    // Trees in the far ring.
    const trunkGeo = new THREE.CylinderGeometry(0.18, 0.28, 1.6, 8);
    const trunkMat = new THREE.MeshStandardMaterial({ color: 0x8a5a35, roughness: 0.9 });
    const crownGeo = new THREE.IcosahedronGeometry(1.4, 1);
    const crownMat = new THREE.MeshStandardMaterial({ color: 0x3f8f3a, roughness: 0.85, flatShading: true });
    const trunks = new THREE.InstancedMesh(trunkGeo, trunkMat, 26);
    const crowns = new THREE.InstancedMesh(crownGeo, crownMat, 26);
    for (let i = 0; i < trunks.count; i++) {
      const [x, z] = ring(S / 2 + 5, S / 2 + 18);
      const s = 0.8 + rand() * 0.8;
      dummy.position.set(x, -0.4 + 0.8 * s, z);
      dummy.scale.setScalar(s);
      dummy.rotation.set(0, rand() * 6, 0);
      dummy.updateMatrix();
      trunks.setMatrixAt(i, dummy.matrix);
      dummy.position.set(x, -0.4 + 2.2 * s, z);
      dummy.scale.set(s, s * 1.15, s);
      dummy.updateMatrix();
      crowns.setMatrixAt(i, dummy.matrix);
      crowns.setColorAt(i, col.setHSL(0.28 + rand() * 0.05, 0.45, 0.32 + rand() * 0.1));
    }
    for (const m of [trunks, crowns]) {
      m.castShadow = true;
      m.receiveShadow = true;
      this.group.add(m);
    }
  }

  buildFireflies() {
    const count = 60;
    const geo = new THREE.BufferGeometry();
    const pos = new Float32Array(count * 3);
    this.fireflySeed = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      this.fireflySeed[i * 3] = (Math.random() * 2 - 1) * (this.size / 2 + 6);
      this.fireflySeed[i * 3 + 1] = 0.6 + Math.random() * 3;
      this.fireflySeed[i * 3 + 2] = (Math.random() * 2 - 1) * (this.size / 2 + 6);
    }
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    const mat = new THREE.PointsMaterial({
      color: 0xfff3a0,
      size: 0.16,
      transparent: true,
      opacity: 0.85,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    this.fireflies = new THREE.Points(geo, mat);
    this.fireflies.frustumCulled = false;
    this.group.add(this.fireflies);
  }

  update(time) {
    const a = this.fireflies.geometry.attributes.position;
    const s = this.fireflySeed;
    for (let i = 0; i < a.count; i++) {
      const k = i * 1.7;
      a.setXYZ(
        i,
        s[i * 3] + Math.sin(time * 0.4 + k) * 0.8,
        s[i * 3 + 1] + Math.sin(time * 0.9 + k * 2) * 0.3,
        s[i * 3 + 2] + Math.cos(time * 0.35 + k) * 0.8,
      );
    }
    a.needsUpdate = true;
  }
}
