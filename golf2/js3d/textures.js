// procedural textures (canvas / data)
import * as THREE from 'three';
import { rng, makeNoise } from './util.js';

// tileable multi-octave gradient noise -> RGBA (4 independent channels). Seamless via 4-corner blending.
export function noiseTexture(size = 256, seed = 3) {
  const data = new Uint8Array(size * size * 4);
  for (let c = 0; c < 4; c++) {
    const N = makeNoise(seed * 31 + c * 7);
    const freq = [3, 5, 4, 6][c] / size; // base frequency (cells per tile)
    const f = (x, y) => N.fbm(x * freq, y * freq, 5, 2, 0.55);
    const vals = new Float32Array(size * size); let mn = 1e9, mx = -1e9;
    for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
      const u = x / size, v = y / size;
      const n = f(x, y) * (1 - u) * (1 - v) + f(x - size, y) * u * (1 - v) + f(x, y - size) * (1 - u) * v + f(x - size, y - size) * u * v;
      const k = n / Math.sqrt((1 - u) ** 2 + u * u) / Math.sqrt((1 - v) ** 2 + v * v);
      vals[y * size + x] = k; mn = Math.min(mn, k); mx = Math.max(mx, k);
    }
    for (let i = 0; i < size * size; i++) data[i * 4 + c] = (vals[i] - mn) / (mx - mn) * 255;
  }
  const t = new THREE.DataTexture(data, size, size, THREE.RGBAFormat);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.needsUpdate = true;
  return t;
}

// tileable normal map from height noise (for water)
export function waterNormalTexture(size = 256, seed = 9) {
  const r = rng(seed), H = new Float32Array(size * size);
  const waves = [];
  for (let i = 0; i < 48; i++) {
    const kx = Math.round((r() - 0.5) * 24), ky = Math.round((r() - 0.5) * 24);
    if (!kx && !ky) continue; const a = 1 / Math.pow(Math.hypot(kx, ky), 1.3);
    waves.push([kx, ky, a, r() * Math.PI * 2]);
  }
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    let h = 0; for (const [kx, ky, a, ph] of waves) h += a * Math.sin((kx * x + ky * y) / size * Math.PI * 2 + ph);
    H[y * size + x] = h;
  }
  const data = new Uint8Array(size * size * 4), s = 6;
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const hx = H[y * size + (x + 1) % size] - H[y * size + (x - 1 + size) % size];
    const hy = H[((y + 1) % size) * size + x] - H[((y - 1 + size) % size) * size + x];
    let nx = -hx * s, ny = -hy * s, nz = 1; const l = Math.hypot(nx, ny, nz); nx /= l; ny /= l; nz /= l;
    const i = (y * size + x) * 4; data[i] = (nx * .5 + .5) * 255; data[i + 1] = (ny * .5 + .5) * 255; data[i + 2] = (nz * .5 + .5) * 255; data[i + 3] = 255;
  }
  const t = new THREE.DataTexture(data, size, size, THREE.RGBAFormat);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.needsUpdate = true;
  return t;
}

function canvasTex(w, h, draw, srgb = true) {
  const c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d'); draw(g, w, h);
  const t = new THREE.CanvasTexture(c); if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
}

// pine needle tuft card (alpha): dense radiating needle bundles
export function pineTuftTexture(seed = 5) {
  return canvasTex(256, 256, (g, w, h) => {
    const r = rng(seed); g.clearRect(0, 0, w, h);
    for (let k = 0; k < 26; k++) {
      const a0 = r() * Math.PI * 2, d0 = Math.sqrt(r()) * w * 0.3;
      const cx = w / 2 + Math.cos(a0) * d0, cy = h / 2 + Math.sin(a0) * d0, rad = w * (0.1 + r() * 0.08);
      for (let i = 0; i < 70; i++) {
        const a = r() * Math.PI * 2, L = rad * (0.5 + r() * 0.6);
        const t = r();
        g.strokeStyle = `rgba(${28 + t * 40 | 0},${52 + t * 50 | 0},${24 + t * 22 | 0},${0.85 + r() * 0.15})`;
        g.lineWidth = 1.1 + r() * 1.1; g.beginPath(); g.moveTo(cx, cy);
        g.lineTo(cx + Math.cos(a) * L, cy + Math.sin(a) * L * 0.8); g.stroke();
      }
    }
  });
}

// broadleaf cluster card: overlapping small glossy leaves
export function leafTexture(seed = 8, hue = 0) {
  return canvasTex(256, 256, (g, w, h) => {
    const r = rng(seed); g.clearRect(0, 0, w, h);
    for (let i = 0; i < 420; i++) {
      const a = r() * Math.PI * 2, d = Math.pow(r(), 0.7) * w * 0.44;
      const x = w / 2 + Math.cos(a) * d, y = h / 2 + Math.sin(a) * d;
      const L = 7 + r() * 6, W = L * (0.45 + r() * 0.15), rot = r() * Math.PI;
      const sh = 0.6 + r() * 0.6;
      g.save(); g.translate(x, y); g.rotate(rot);
      g.fillStyle = `rgb(${(38 + hue * 18) * sh | 0},${(70 + hue * 8) * sh | 0},${(28 + hue * 4) * sh | 0})`;
      g.beginPath(); g.ellipse(0, 0, L, W, 0, 0, Math.PI * 2); g.fill();
      g.fillStyle = `rgba(255,255,240,${0.08 * sh})`; g.beginPath(); g.ellipse(-L * 0.2, -W * 0.3, L * 0.5, W * 0.3, 0, 0, Math.PI * 2); g.fill();
      g.restore();
    }
  });
}

// opaque foliage surface for hull cores
export function foliageSurfaceTexture(seed = 11, pine = true) {
  return canvasTex(256, 256, (g, w, h) => {
    const r = rng(seed);
    g.fillStyle = pine ? '#263d1e' : '#2c4a1f'; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 2600; i++) {
      const x = r() * w, y = r() * h, t = r();
      if (pine) { g.strokeStyle = `rgba(${40 + t * 50 | 0},${64 + t * 60 | 0},${30 + t * 25 | 0},0.7)`; g.lineWidth = 1.2; const a = r() * 6.28, L = 3 + r() * 6; g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(a) * L, y + Math.sin(a) * L); g.stroke(); }
      else { g.fillStyle = `rgba(${40 + t * 45 | 0},${70 + t * 50 | 0},${26 + t * 18 | 0},0.75)`; g.beginPath(); g.ellipse(x, y, 4, 2.2, r() * 3, 0, 6.28); g.fill(); }
    }
  }, true);
}

export function barkTexture(seed = 2, red = true) {
  return canvasTex(128, 256, (g, w, h) => {
    const r = rng(seed);
    g.fillStyle = red ? '#8a5a40' : '#5a4a3c'; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 260; i++) {
      const x = r() * w, y = r() * h, ww = 6 + r() * 18, hh = 3 + r() * 9;
      const k = r();
      g.fillStyle = red ? (k < .5 ? `rgba(150,80,50,${0.3 + r() * .4})` : `rgba(50,30,22,${0.3 + r() * .4})`) : (k < .5 ? `rgba(120,105,90,.4)` : `rgba(40,32,26,.5)`);
      g.fillRect(x, y, ww, hh);
    }
    for (let i = 0; i < 40; i++) { g.strokeStyle = 'rgba(30,18,12,0.5)'; g.lineWidth = 1; g.beginPath(); const x = r() * w; g.moveTo(x, 0); g.lineTo(x + (r() - .5) * 10, h); g.stroke(); }
  });
}

export function rockTexture(seed = 4) {
  return canvasTex(256, 256, (g, w, h) => {
    const r = rng(seed);
    g.fillStyle = '#3c3936'; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 3200; i++) { const x = r() * w, y = r() * h, s = r() * 2.2 + .4, k = r(); g.fillStyle = k < .55 ? `rgba(12,11,11,${.45 + r() * .5})` : k < .9 ? `rgba(95,90,84,${.25 + r() * .3})` : `rgba(140,132,120,.35)`; g.beginPath(); g.arc(x, y, s, 0, Math.PI * 2); g.fill(); }
  });
}
