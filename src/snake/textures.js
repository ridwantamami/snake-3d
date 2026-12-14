// Procedural canvas textures that reproduce the character's skin: two-tone green
// back scales in a blocky checker, a pale lime transition and a soft yellow belly
// with plates, exactly like the provided reference art.
import * as THREE from 'three';

function canvas(w, h) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return c;
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

// Deterministic pseudo random so textures look the same every run.
function rng(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

const mix = (a, b, t) => {
  const ca = new THREE.Color(a), cb = new THREE.Color(b);
  return '#' + ca.lerp(cb, t).getHexString();
};

/**
 * Body skin. u runs around the body (0.75 = belly, 0.25 = spine), v along it.
 * Returns { map, bumpMap }.
 */
export function createBodyTextures() {
  const W = 512, H = 512;
  const cols = 14, rows = 12;
  const cw = W / cols, ch = H / rows;
  const color = canvas(W, H);
  const bump = canvas(W, H);
  const c = color.getContext('2d');
  const b = bump.getContext('2d');
  const rand = rng(7);

  c.fillStyle = '#2c7230';
  c.fillRect(0, 0, W, H);
  b.fillStyle = '#202020';
  b.fillRect(0, 0, W, H);

  const bellyCenter = 0.75, bellyHalf = 0.19;

  for (let row = 0; row < rows; row++) {
    for (let col = -1; col <= cols; col++) {
      const offset = row % 2 ? cw * 0.5 : 0;
      const x = col * cw + offset;
      const y = row * ch;
      const u = (x + cw / 2) / W;
      const du = Math.min(Math.abs(u - bellyCenter), Math.abs(u + 1 - bellyCenter));
      if (du < bellyHalf + 0.02) continue; // belly drawn separately
      // Macro checker of dark and light green blocks along the back.
      const bu = Math.floor(((col + cols) % cols) / 3);
      const bv = Math.floor(row / 3);
      const dark = (bu + bv) % 2 === 0;
      let base = dark ? '#2f8a33' : '#93d645';
      const jitter = (rand() - 0.5) * 0.12;
      base = jitter > 0 ? mix(base, '#c8ef6a', jitter) : mix(base, '#1f5d24', -jitter);
      // Lighten towards the belly edge to blend into the yellow.
      const edge = 1 - Math.min(1, (du - bellyHalf) / 0.08);
      if (edge > 0) base = mix(base, '#c9e35a', edge * 0.6);

      const pad = 2.2;
      const grad = c.createLinearGradient(x, y, x, y + ch);
      grad.addColorStop(0, mix(base, '#ffffff', 0.18));
      grad.addColorStop(1, mix(base, '#000000', 0.12));
      c.fillStyle = grad;
      roundRect(c, x + pad, y + pad, cw - pad * 2, ch - pad * 2, 9);
      c.fill();

      const g2 = b.createRadialGradient(x + cw / 2, y + ch * 0.4, 2, x + cw / 2, y + ch / 2, cw * 0.6);
      g2.addColorStop(0, '#ffffff');
      g2.addColorStop(1, '#777777');
      b.fillStyle = g2;
      roundRect(b, x + pad, y + pad, cw - pad * 2, ch - pad * 2, 9);
      b.fill();
    }
  }

  // Belly plates (yellow, wide horizontal segments).
  const bx0 = (bellyCenter - bellyHalf) * W;
  const bx1 = (bellyCenter + bellyHalf) * W;
  const plateH = H / 8;
  for (let i = 0; i < 8; i++) {
    const y = i * plateH;
    const grad = c.createLinearGradient(0, y, 0, y + plateH);
    grad.addColorStop(0, '#fbef8c');
    grad.addColorStop(0.75, '#f3df64');
    grad.addColorStop(1, '#d9c046');
    c.fillStyle = grad;
    roundRect(c, bx0, y + 1.5, bx1 - bx0, plateH - 3, 14);
    c.fill();
    const g2 = b.createLinearGradient(0, y, 0, y + plateH);
    g2.addColorStop(0, '#f0f0f0');
    g2.addColorStop(1, '#808080');
    b.fillStyle = g2;
    roundRect(b, bx0, y + 1.5, bx1 - bx0, plateH - 3, 14);
    b.fill();
  }

  const map = new THREE.CanvasTexture(color);
  map.colorSpace = THREE.SRGBColorSpace;
  const bumpMap = new THREE.CanvasTexture(bump);
  for (const t of [map, bumpMap]) {
    t.wrapS = THREE.RepeatWrapping;
    t.wrapT = THREE.RepeatWrapping;
    t.anisotropy = 8;
  }
  return { map, bumpMap };
}

/** Neutral scale mask for the head (multiplied by vertex colours). */
export function createHeadTextures() {
  const W = 512, H = 256;
  const cols = 22, rows = 10;
  const cw = W / cols, ch = H / rows;
  const color = canvas(W, H);
  const bump = canvas(W, H);
  const c = color.getContext('2d');
  const b = bump.getContext('2d');
  const rand = rng(21);
  c.fillStyle = '#ccd6c4';
  c.fillRect(0, 0, W, H);
  b.fillStyle = '#303030';
  b.fillRect(0, 0, W, H);
  for (let row = 0; row < rows; row++) {
    for (let col = -1; col <= cols; col++) {
      const x = col * cw + (row % 2 ? cw / 2 : 0);
      const y = row * ch;
      const v = 0.9 + rand() * 0.1;
      const g = Math.round(v * 255);
      c.fillStyle = `rgb(${g},${g},${g})`;
      roundRect(c, x + 1.5, y + 1.5, cw - 3, ch - 3, 7);
      c.fill();
      b.fillStyle = '#d8d8d8';
      roundRect(b, x + 1.5, y + 1.5, cw - 3, ch - 3, 7);
      b.fill();
    }
  }
  // Smooth muzzle: fade the scales out towards the nose (top rows = front pole).
  for (const [ctx, col] of [[c, '255,255,255'], [b, '200,200,200']]) {
    const g = ctx.createLinearGradient(0, 0, 0, H * 0.42);
    g.addColorStop(0, `rgba(${col},1)`);
    g.addColorStop(0.55, `rgba(${col},0.9)`);
    g.addColorStop(1, `rgba(${col},0)`);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H * 0.42);
  }
  const map = new THREE.CanvasTexture(color);
  map.colorSpace = THREE.SRGBColorSpace;
  const bumpMap = new THREE.CanvasTexture(bump);
  for (const t of [map, bumpMap]) {
    t.wrapS = THREE.RepeatWrapping;
    t.anisotropy = 8;
  }
  return { map, bumpMap };
}

/** Soft radial glow used for food halos and sparkles. */
export function createGlowTexture(inner = 'rgba(255,255,255,1)', outer = 'rgba(255,255,255,0)') {
  const cv = canvas(128, 128);
  const ctx = cv.getContext('2d');
  const g = ctx.createRadialGradient(64, 64, 0, 64, 64, 64);
  g.addColorStop(0, inner);
  g.addColorStop(0.35, inner.replace(/[\d.]+\)$/, '0.55)'));
  g.addColorStop(1, outer);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 128, 128);
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

/** Sandy checker floor with soft tiles and a faint grid. */
export function createFloorTexture(grid) {
  const px = 64;
  const S = grid * px;
  const cv = canvas(S, S);
  const ctx = cv.getContext('2d');
  const rand = rng(3);
  for (let z = 0; z < grid; z++) {
    for (let x = 0; x < grid; x++) {
      const odd = (x + z) % 2 === 1;
      ctx.fillStyle = odd ? '#ead597' : '#f3e4b5';
      ctx.fillRect(x * px, z * px, px, px);
      const g = ctx.createLinearGradient(x * px, z * px, x * px, z * px + px);
      g.addColorStop(0, odd ? '#f0dea6' : '#f8ecc6');
      g.addColorStop(1, odd ? '#e3cd8c' : '#eedca8');
      ctx.fillStyle = g;
      roundRect(ctx, x * px + 4, z * px + 4, px - 8, px - 8, 10);
      ctx.fill();
      for (let i = 0; i < 5; i++) {
        ctx.fillStyle = `rgba(150,110,50,${0.05 + rand() * 0.08})`;
        ctx.beginPath();
        ctx.arc(x * px + 8 + rand() * (px - 16), z * px + 8 + rand() * (px - 16), 0.8 + rand() * 1.6, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }
  ctx.strokeStyle = 'rgba(160,120,60,0.25)';
  ctx.lineWidth = 2;
  for (let i = 0; i <= grid; i++) {
    ctx.beginPath();
    ctx.moveTo(i * px, 0);
    ctx.lineTo(i * px, S);
    ctx.moveTo(0, i * px);
    ctx.lineTo(S, i * px);
    ctx.stroke();
  }
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}
