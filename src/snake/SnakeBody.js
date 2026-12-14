// Continuous, smoothly bending body built as one dynamic tube mesh.
// All buffers are preallocated; each frame only rewrites the used range, so a
// 400-cell snake stays cheap. Alternatively (when a glTF body segment is
// provided) the segment mesh is instanced along the same path.
import * as THREE from 'three';
import { SNAKE } from '../config.js';
import { createBodyTextures } from './textures.js';

const UP = new THREE.Vector3(0, 1, 0);

export class SnakeBody {
  constructor() {
    this.radial = SNAKE.radialSegments;
    this.maxRings = SNAKE.maxRings;
    const vertsPerRing = this.radial + 1;
    const vCount = this.maxRings * vertsPerRing;

    this.positions = new Float32Array(vCount * 3);
    this.normals = new Float32Array(vCount * 3);
    this.uvs = new Float32Array(vCount * 2);

    const idx = new Uint32Array((this.maxRings - 1) * this.radial * 6);
    let k = 0;
    for (let i = 0; i < this.maxRings - 1; i++) {
      for (let j = 0; j < this.radial; j++) {
        const a = i * vertsPerRing + j;
        const b = (i + 1) * vertsPerRing + j;
        const c = b + 1;
        const d = a + 1;
        idx[k++] = a; idx[k++] = d; idx[k++] = b;
        idx[k++] = b; idx[k++] = d; idx[k++] = c;
      }
    }

    const geo = new THREE.BufferGeometry();
    this.posAttr = new THREE.BufferAttribute(this.positions, 3).setUsage(THREE.DynamicDrawUsage);
    this.nrmAttr = new THREE.BufferAttribute(this.normals, 3).setUsage(THREE.DynamicDrawUsage);
    this.uvAttr = new THREE.BufferAttribute(this.uvs, 2).setUsage(THREE.DynamicDrawUsage);
    geo.setAttribute('position', this.posAttr);
    geo.setAttribute('normal', this.nrmAttr);
    geo.setAttribute('uv', this.uvAttr);
    geo.setIndex(new THREE.BufferAttribute(idx, 1));
    geo.setDrawRange(0, 0);
    this.geometry = geo;

    const { map, bumpMap } = createBodyTextures();
    this.material = new THREE.MeshPhysicalMaterial({
      map,
      bumpMap,
      bumpScale: 1.4,
      roughness: 0.46,
      clearcoat: 0.4,
      clearcoatRoughness: 0.32,
      emissive: 0x000000,
    });
    this.mesh = new THREE.Mesh(geo, this.material);
    this.mesh.castShadow = true;
    this.mesh.receiveShadow = true;
    this.mesh.frustumCulled = false; // bounds change every frame
    this.mesh.name = 'SnakeBody';

    // Cos/sin tables for the cross-section.
    this.cos = new Float32Array(this.radial + 1);
    this.sin = new Float32Array(this.radial + 1);
    for (let j = 0; j <= this.radial; j++) {
      const a = (j / this.radial) * Math.PI * 2;
      this.cos[j] = Math.cos(a);
      this.sin[j] = Math.sin(a);
    }

    this.segmentMesh = null; // optional instanced glTF segments
    this._t = new THREE.Vector3();
    this._r = new THREE.Vector3();
    this._n = new THREE.Vector3();
  }

  /** Use a mesh from the user's glTF as a repeated body segment instead of the tube. */
  useSegment(sourceMesh, maxInstances = 900) {
    const geo = sourceMesh.geometry.clone();
    geo.computeBoundingBox();
    const bb = geo.boundingBox;
    const size = new THREE.Vector3();
    bb.getSize(size);
    const center = new THREE.Vector3();
    bb.getCenter(center);
    geo.translate(-center.x, -center.y, -center.z);
    const s = (SNAKE.radius * 2) / Math.max(size.x, size.y, 1e-3);
    geo.scale(s, s, s);
    this.segmentLength = Math.max(0.2, size.z * s * 0.8);
    this.segmentMesh = new THREE.InstancedMesh(geo, sourceMesh.material, maxInstances);
    this.segmentMesh.castShadow = true;
    this.segmentMesh.receiveShadow = true;
    this.segmentMesh.frustumCulled = false;
    this.segmentMesh.count = 0;
    this.mesh.visible = false;
  }

  /**
   * @param {Float32Array} cx,cy,cz centre line samples (head first)
   * @param {Float32Array} rad radius per sample
   * @param {Float32Array} dist distance from head per sample
   * @param {number} count number of samples
   */
  update(cx, cy, cz, rad, dist, count) {
    count = Math.min(count, this.maxRings);
    if (this.segmentMesh) {
      this.updateSegments(cx, cy, cz, rad, dist, count);
      return;
    }
    const R = this.radial;
    const flat = SNAKE.flatten;
    const texLen = SNAKE.textureLength;
    const P = this.positions, N = this.normals, U = this.uvs;
    const T = this._t, Rt = this._r, Nm = this._n;

    for (let i = 0; i < count; i++) {
      const i0 = Math.max(0, i - 1), i1 = Math.min(count - 1, i + 1);
      // Tangent points from the tail towards the head (local "forward").
      T.set(cx[i0] - cx[i1], cy[i0] - cy[i1], cz[i0] - cz[i1]);
      if (T.lengthSq() < 1e-10) T.set(0, 0, 1);
      T.normalize();
      Rt.crossVectors(T, UP);
      if (Rt.lengthSq() < 1e-8) Rt.set(1, 0, 0);
      Rt.normalize();
      Nm.crossVectors(Rt, T).normalize();

      const r = rad[i];
      const v = dist[i] / texLen;
      const base = i * (R + 1);
      for (let j = 0; j <= R; j++) {
        const c = this.cos[j], s = this.sin[j];
        const o = (base + j) * 3;
        P[o] = cx[i] + (Rt.x * c + Nm.x * s * flat) * r;
        P[o + 1] = cy[i] + (Rt.y * c + Nm.y * s * flat) * r;
        P[o + 2] = cz[i] + (Rt.z * c + Nm.z * s * flat) * r;
        let nx = Rt.x * c * flat + Nm.x * s;
        let ny = Rt.y * c * flat + Nm.y * s;
        let nz = Rt.z * c * flat + Nm.z * s;
        const l = 1 / Math.hypot(nx, ny, nz);
        N[o] = nx * l;
        N[o + 1] = ny * l;
        N[o + 2] = nz * l;
        const u = (base + j) * 2;
        U[u] = j / R;
        U[u + 1] = v;
      }
    }
    const used = count * (R + 1);
    for (const a of [this.posAttr, this.nrmAttr]) {
      a.clearUpdateRanges();
      a.addUpdateRange(0, used * 3);
      a.needsUpdate = true;
    }
    this.uvAttr.clearUpdateRanges();
    this.uvAttr.addUpdateRange(0, used * 2);
    this.uvAttr.needsUpdate = true;
    this.geometry.setDrawRange(0, Math.max(0, count - 1) * R * 6);
  }

  updateSegments(cx, cy, cz, rad, dist, count) {
    const m = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    const s = new THREE.Vector3();
    const p = new THREE.Vector3();
    const fwd = new THREE.Vector3(0, 0, 1);
    let n = 0;
    let next = 0.25;
    for (let i = 1; i < count && n < this.segmentMesh.instanceMatrix.count; i++) {
      if (dist[i] < next) continue;
      next += this.segmentLength;
      const i0 = i - 1;
      this._t.set(cx[i0] - cx[i], cy[i0] - cy[i], cz[i0] - cz[i]).normalize();
      q.setFromUnitVectors(fwd, this._t);
      const k = rad[i] / SNAKE.radius;
      s.set(k, k, 1);
      p.set(cx[i], cy[i], cz[i]);
      m.compose(p, q, s);
      this.segmentMesh.setMatrixAt(n++, m);
    }
    this.segmentMesh.count = n;
    this.segmentMesh.instanceMatrix.needsUpdate = true;
  }

  setFlash(amount) {
    this.material.emissive.setRGB(amount, amount * 0.12, amount * 0.18);
  }
}
