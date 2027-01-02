// Stylised 3D golfer with an IK-driven swing. Golfer space: faces +z, target is +x, y up.
import * as THREE from 'three';
import { clamp, lerp, ease } from './util.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z);

export const LOOKS = {
  me: { gender: 'M', skin: '#f1c6a4', hair: '#3a2a20', hs: 'short', shirt: '#2f6fd6', bottom: 'pants', pants: '#f2f0ea', cap: '#1d2b4f', shoes: '#f4f4f4' },
  seoa: { gender: 'F', skin: '#f6d6c0', hair: '#141012', hs: 'long', shirt: '#f7f7f7', bottom: 'mini', pants: '#2fa04a', cap: null, visor: '#ffffff', shoes: '#ffffff', vneck: 1 },
  harin: { gender: 'F', skin: '#f3d0b8', hair: '#3b2318', hs: 'bob', shirt: '#1e1e28', bottom: 'mini', pants: '#f0f0f0', cap: '#1e1e28', shoes: '#ffffff', vneck: 1 },
  mimi: { gender: 'F', skin: '#fbdcc8', hair: '#6b3a22', hs: 'twin', shirt: '#f8f8f8', bottom: 'mini', pants: '#ff7fae', cap: null, visor: '#ff7fae', shoes: '#ffffff', vneck: 1 },
};

// read 1편 character (same origin localStorage)
export function lookFromV1() {
  try {
    const L = JSON.parse(localStorage.getItem('gunbaek_look_v2') || 'null');
    if (!L) return null;
    const F = L.gender === 'F';
    return {
      name: L.name, gender: F ? 'F' : 'M', skin: L.skin || '#f1c6a4', hair: (F ? L.hairF : L.hairM) || '#2a1c16',
      hs: F ? (L.hs === 'twin' ? 'twin' : L.hs === 'short' ? 'bob' : 'long') : 'short', shirt: L.shirt || '#2f6fd6',
      bottom: F && L.bottom === 'mini' ? 'mini' : 'pants', pants: L.pants || '#27324a', cap: L.cap || '#ffffff', shoes: '#f4f4f4',
    };
  } catch (e) { return null; }
}

function mat(c, r = 0.65, extra = {}) { return new THREE.MeshStandardMaterial({ color: c, roughness: r, metalness: 0, ...extra }); }

function lathe(profile, segs = 20) { return new THREE.LatheGeometry(profile.map(([r, y]) => new THREE.Vector2(r, y)), segs); }


function roundBox(g, r) { const p = g.attributes.position, v = new THREE.Vector3(); g.computeBoundingBox(); const b = g.boundingBox, h = b.max.clone().sub(b.min).multiplyScalar(.5);
  for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i); const c = new THREE.Vector3(Math.max(-h.x + r, Math.min(h.x - r, v.x)), Math.max(-h.y + r, Math.min(h.y - r, v.y)), Math.max(-h.z + r, Math.min(h.z - r, v.z))); const d = v.clone().sub(c); if (d.length() > 1e-6) d.setLength(r); p.setXYZ(i, c.x + d.x, c.y + d.y, c.z + d.z); }
  g.computeVertexNormals(); return g; }
let _cloth = null, _hair = null;
function clothTexture() { if (_cloth) return _cloth; const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, 128, 128);
  for (let y = 0; y < 128; y += 2) for (let x = 0; x < 128; x += 2) { const v = 235 + ((x * 7 + y * 13) % 9) * 2 + (((x >> 1) + (y >> 1)) % 2) * 6; g.fillStyle = `rgb(${v},${v},${v})`; g.fillRect(x, y, 2, 2); }
  _cloth = new THREE.CanvasTexture(c); _cloth.wrapS = _cloth.wrapT = THREE.RepeatWrapping; _cloth.repeat.set(6, 6); _cloth.colorSpace = THREE.SRGBColorSpace; return _cloth; }
function hairTexture() { if (_hair) return _hair; const c = document.createElement('canvas'); c.width = 256; c.height = 256; const g = c.getContext('2d'); g.fillStyle = '#d8d8d8'; g.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 900; i++) { const x = Math.random() * 256, v = 150 + Math.random() * 105 | 0; g.strokeStyle = `rgba(${v},${v},${v},.55)`; g.lineWidth = .6 + Math.random() * 1.4; g.beginPath(); g.moveTo(x, 0); g.bezierCurveTo(x + (Math.random() - .5) * 20, 90, x + (Math.random() - .5) * 20, 170, x + (Math.random() - .5) * 14, 256); g.stroke(); }
  g.fillStyle = 'rgba(255,255,255,.35)'; g.fillRect(0, 60, 256, 16);
  _hair = new THREE.CanvasTexture(c); _hair.wrapS = _hair.wrapT = THREE.RepeatWrapping; _hair.repeat.set(3, 1); _hair.colorSpace = THREE.SRGBColorSpace; return _hair; }
// 얼굴 텍스처: 구 UV (u=.25 정면, v=theta/π)
function faceTexture(L, F) {
  const W = 1024, H = 512, c = document.createElement('canvas'); c.width = W; c.height = H; const g = c.getContext('2d');
  const sk = new THREE.Color(L.skin), shade = (k) => `rgb(${sk.r * 255 * k | 0},${sk.g * 255 * k | 0},${sk.b * 255 * k | 0})`;
  g.fillStyle = shade(1); g.fillRect(0, 0, W, H);
  const cx = 256, ey = 272, es = F ? 56 : 54;
  // 볼 음영·블러셔
  const cheek = g.createRadialGradient(cx, 300, 40, cx, 300, 200); cheek.addColorStop(0, 'rgba(255,255,255,.08)'); cheek.addColorStop(1, 'rgba(0,0,0,.08)'); g.fillStyle = cheek; g.fillRect(0, 0, W, H);
  for (const s of [-1, 1]) { const bl = g.createRadialGradient(cx + s * 78, 322, 2, cx + s * 78, 322, 34); bl.addColorStop(0, F ? 'rgba(255,110,130,.38)' : 'rgba(230,120,110,.14)'); bl.addColorStop(1, 'rgba(255,110,130,0)'); g.fillStyle = bl; g.fillRect(cx + s * 78 - 40, 282, 80, 80); }
  const hc = new THREE.Color(L.hair); const hcol = `rgb(${hc.r * 200 | 0},${hc.g * 200 | 0},${hc.b * 200 | 0})`;
  const smile = L.eye === 'smile', sharp = L.eye === 'sharp', big = F || L.eye === 'big';
  for (const s of [-1, 1]) {
    const x = cx + s * es, w = F ? 31 : big ? 27 : 25, h = smile ? 6 : sharp ? 12 : F ? 23 : big ? 18 : 15;
    // 눈썹
    g.strokeStyle = hcol; g.lineCap = 'round'; g.lineWidth = F ? 5 : 8; g.beginPath(); g.moveTo(x - s * 24, ey - (F ? 34 : 30)); g.quadraticCurveTo(x + s * 2, ey - (F ? 46 : 40) - (sharp ? -4 : 0), x + s * 28, ey - (F ? 36 : 36) + (sharp ? 6 : 0)); g.stroke();
    if (smile) { g.strokeStyle = '#2a1a16'; g.lineWidth = 5; g.beginPath(); g.moveTo(x - w, ey + 2); g.quadraticCurveTo(x, ey - 14, x + w, ey + 2); g.stroke(); continue; }
    // 흰자
    g.fillStyle = '#fbfbfb'; g.beginPath(); g.ellipse(x, ey, w, h, 0, 0, Math.PI * 2); g.fill();
    // 홍채·동공·하이라이트
    const ir = h * 0.95 + 2; const ig = g.createRadialGradient(x, ey - 2, 1, x, ey, ir); ig.addColorStop(0, '#8a5a3a'); ig.addColorStop(.55, '#4a2a18'); ig.addColorStop(1, '#1a0e08'); g.fillStyle = ig;
    g.save(); g.beginPath(); g.ellipse(x, ey, w, h, 0, 0, Math.PI * 2); g.clip(); g.beginPath(); g.arc(x + s * 2, ey + 1, ir, 0, Math.PI * 2); g.fill(); g.fillStyle = '#0a0606'; g.beginPath(); g.arc(x + s * 2, ey + 1, ir * .45, 0, Math.PI * 2); g.fill();
    g.fillStyle = '#ffffff'; g.beginPath(); g.arc(x + s * 2 - 5, ey - 5, ir * .28, 0, Math.PI * 2); g.fill(); g.beginPath(); g.arc(x + s * 2 + 5, ey + 5, ir * .12, 0, Math.PI * 2); g.fill(); g.restore();
    // 윗눈꺼풀·속눈썹·쌍꺼풀
    g.strokeStyle = '#1e1210'; g.lineWidth = F ? 6 : 4.5; g.beginPath(); g.ellipse(x, ey, w + 1, h + 1, 0, Math.PI * 1.05, Math.PI * 1.95); g.stroke();
    if (F) { g.lineWidth = 3; for (let k = 0; k < 3; k++) { const a = Math.PI * (s > 0 ? 1.82 + k * .06 : 1.18 - k * .06); g.beginPath(); g.moveTo(x + Math.cos(a) * w, ey + Math.sin(a) * h); g.lineTo(x + Math.cos(a) * (w + 9), ey + Math.sin(a) * (h + 8) - 3); g.stroke(); } }
    g.strokeStyle = 'rgba(80,40,30,.35)'; g.lineWidth = 2; g.beginPath(); g.ellipse(x, ey - 4, w, h + 3, 0, Math.PI * 1.15, Math.PI * 1.85); g.stroke();
    g.strokeStyle = 'rgba(80,40,30,.25)'; g.lineWidth = 2; g.beginPath(); g.ellipse(x, ey, w - 3, h, 0, Math.PI * .15, Math.PI * .85); g.stroke();
  }
  // 코 음영
  g.strokeStyle = 'rgba(120,60,40,.35)'; g.lineWidth = 3; g.beginPath(); g.moveTo(cx - 10, 322); g.quadraticCurveTo(cx, 330, cx + 10, 322); g.stroke();
  // 입술
  const my = 362;
  if (F) { g.fillStyle = '#d4566a'; g.beginPath(); g.moveTo(cx - 24, my); g.quadraticCurveTo(cx - 10, my - 10, cx, my - 5); g.quadraticCurveTo(cx + 10, my - 10, cx + 24, my); g.quadraticCurveTo(cx, my + 16, cx - 24, my); g.fill(); g.fillStyle = 'rgba(255,255,255,.45)'; g.beginPath(); g.ellipse(cx + 4, my + 5, 7, 2.5, 0, 0, Math.PI * 2); g.fill(); g.strokeStyle = '#8a2a3a'; g.lineWidth = 2; g.beginPath(); g.moveTo(cx - 22, my); g.quadraticCurveTo(cx, my + 4, cx + 22, my); g.stroke(); }
  else { g.strokeStyle = '#8a4a3e'; g.lineWidth = 4; g.beginPath(); g.moveTo(cx - 22, my); g.quadraticCurveTo(cx, my + (smile ? 10 : 4), cx + 22, my); g.stroke(); g.fillStyle = 'rgba(150,70,60,.25)'; g.beginPath(); g.ellipse(cx, my + 9, 14, 4, 0, 0, Math.PI * 2); g.fill(); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
}

export class Golfer {
  constructor(look) {
    this.look = { ...LOOKS.me, ...look };
    const L = this.look, F = L.gender === 'F';
    this.root = new THREE.Group();
    const skinC = new THREE.Color(L.skin);
    const skin = new THREE.MeshPhysicalMaterial({ color: skinC, roughness: 0.55, sheen: 0.4, sheenColor: new THREE.Color(0xffd8c8), sheenRoughness: 0.6, emissive: skinC.clone().multiplyScalar(0.06) });
    const clothT = clothTexture();
    const shirt = new THREE.MeshStandardMaterial({ color: L.shirt, roughness: 0.82, map: clothT });
    const pants = new THREE.MeshStandardMaterial({ color: L.pants, roughness: 0.78, map: clothT });
    const shoe = mat(L.shoes, 0.35), sole = mat('#f4f4f2', 0.6), dark = mat('#1d1a1a', 0.5);
    const hairT = hairTexture();
    const hair = new THREE.MeshStandardMaterial({ color: L.hair, roughness: 0.38, metalness: 0.05, map: hairT, side: THREE.DoubleSide });
    this.mats = { skin, shirt, pants, shoe, hair };
    const S = F ? 0.94 : 1.0; this.S = S;
    const add = (parent, geo, m, x = 0, y = 0, z = 0) => { const o = new THREE.Mesh(geo, m); o.position.set(x, y, z); parent.add(o); return o; };
    // ---------- 골반·하의 ----------
    this.pelvis = new THREE.Group(); this.root.add(this.pelvis);
    const hipW = F ? 0.165 : 0.158;
    const hips = add(this.pelvis, lathe([[0.001, -0.08], [hipW * .78, -0.075], [hipW * .98, -0.02], [hipW, 0.05], [hipW * .9, 0.11], [0.001, 0.115]], 28), pants);
    hips.scale.set(1, 1, 0.72);
    // 벨트
    const belt = add(this.pelvis, new THREE.TorusGeometry(hipW * .93, 0.018, 8, 32), mat(F ? '#f4f4f4' : '#2a2424', 0.4)); belt.rotation.x = Math.PI / 2; belt.scale.set(1, .74, 1); belt.position.y = 0.09;
    add(this.pelvis, new THREE.BoxGeometry(0.05, 0.036, 0.012), mat('#d8d8dc', 0.2, { metalness: 0.9 }), 0, 0.09, hipW * .7);
    if (L.bottom === 'mini') {
      const prof = [[0.152, 0.07], [0.19, -0.05], [0.235, -0.2], [0.24, -0.21]];
      const g = lathe(prof, 48); const pp = g.attributes.position;
      for (let i = 0; i < pp.count; i++) { const x = pp.getX(i), z = pp.getZ(i), y = pp.getY(i), a = Math.atan2(z, x), r = Math.hypot(x, z), k = (0.07 - y) / 0.28; const rr = r * (1 + Math.abs(Math.sin(a * 12)) * 0.05 * k); pp.setXYZ(i, Math.cos(a) * rr, y, Math.sin(a) * rr); }
      g.computeVertexNormals();
      const sk = add(this.pelvis, g, new THREE.MeshStandardMaterial({ color: L.pants, roughness: 0.75, side: THREE.DoubleSide, map: clothT })); sk.scale.set(1, 1, 0.8); this.skirt = sk;
    }
    // ---------- 상체 (폴로 셔츠) ----------
    this.chest = new THREE.Group(); this.chest.position.y = 0.08; this.pelvis.add(this.chest);
    const torsoProfile = F
      ? [[0.001, 0], [0.13, 0.005], [0.118, 0.1], [0.122, 0.18], [0.148, 0.27], [0.152, 0.33], [0.145, 0.39], [0.12, 0.44], [0.06, 0.475], [0.001, 0.48]]
      : [[0.001, 0], [0.142, 0.005], [0.14, 0.1], [0.152, 0.2], [0.172, 0.3], [0.185, 0.38], [0.17, 0.44], [0.08, 0.49], [0.001, 0.5]];
    const torso = add(this.chest, lathe(torsoProfile, 32), shirt); torso.scale.set(1, 1, 0.64);
    if (F) { const p = torso.geometry.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i); if (z <= 0) continue; let b = 0; for (const sx of [-1, 1]) b = Math.max(b, Math.exp(-(((x - sx * 0.058) / 0.05) ** 2) - (((y - 0.3) / 0.055) ** 2))); p.setZ(i, z + b * 0.075); } torso.geometry.computeVertexNormals(); }
    const shoulderW = F ? 0.155 : 0.182;
    for (const sx of [-1, 1]) { const sh = add(this.chest, new THREE.SphereGeometry(0.058, 16, 12), shirt, sx * shoulderW * .86, 0.415, 0); sh.scale.set(1.1, .62, .8); }
    // 깃·플래킷·단추
    const collarM = mat(F ? L.shirt : L.shirt, 0.75);
    for (const sx of [-1, 1]) { const c = add(this.chest, new THREE.BoxGeometry(0.075, 0.012, 0.05), collarM, sx * 0.045, 0.468, 0.055); c.rotation.set(0.5, sx * -0.45, sx * 0.35); }
    const cband = add(this.chest, new THREE.TorusGeometry(0.058, 0.012, 8, 20, Math.PI * 1.4), collarM); cband.rotation.set(Math.PI / 2, 0, Math.PI * 0.8); cband.position.y = 0.468;
    if (L.vneck) {
      const vg = new THREE.BufferGeometry(); vg.setAttribute('position', new THREE.Float32BufferAttribute([-0.045, 0.462, 0, 0.045, 0.462, 0, 0, 0.34, 0], 3)); vg.computeVertexNormals();
      const vn = add(this.chest, vg, skin, 0, 0, 0.097); vn.rotation.x = -0.18;
    } else {
      add(this.chest, new THREE.BoxGeometry(0.024, 0.11, 0.004), collarM, 0, 0.41, 0.108).rotation.x = -0.22;
      for (let i = 0; i < 2; i++) add(this.chest, new THREE.CylinderGeometry(0.006, 0.006, 0.004, 10), mat('#f4f4f0', 0.3), 0, 0.445 - i * 0.045, 0.116).rotation.x = Math.PI / 2 - 0.22;
    }
    // 가슴 로고
    add(this.chest, new THREE.CircleGeometry(0.016, 14), mat(F ? '#ff6a9a' : '#2a5ad0', 0.5), (F ? -1 : 1) * 0.075, 0.37, 0.118).rotation.y = (F ? -1 : 1) * 0.35;
    // ---------- 목·머리 ----------
    this.neck = new THREE.Group(); this.neck.position.y = 0.47; this.chest.add(this.neck);
    add(this.neck, new THREE.CylinderGeometry(0.043, 0.05, 0.1, 16), skin, 0, 0.035, 0);
    this.head = new THREE.Group(); this.head.position.y = 0.085; this.neck.add(this.head);
    const hr = F ? 0.108 : 0.114;
    const faceT = faceTexture(L, F);
    const skull = add(this.head, new THREE.SphereGeometry(hr, 48, 36), new THREE.MeshPhysicalMaterial({ map: faceT, roughness: 0.55, sheen: 0.4, sheenColor: new THREE.Color(0xffd8c8), emissive: skinC.clone().multiplyScalar(0.05) }), 0, hr * 1.0, 0);
    // 얼굴형: 턱을 좁히고 광대·이마 다듬기
    { const p = skull.geometry.attributes.position; for (let i = 0; i < p.count; i++) { let x = p.getX(i), y = p.getY(i), z = p.getZ(i); const yn = y / hr;
        if (yn < 0) { const k = -yn; x *= 1 - k * (F ? 0.3 : 0.24); z *= 1 - k * 0.1; if (z > 0) z += k * k * hr * 0.06; y *= 1 + k * 0.18; }
        if (z < 0) z *= 1.08;
        p.setXYZ(i, x * 0.9, y * 1.08, z); } skull.geometry.computeVertexNormals(); }
    { const ns = add(this.head, new THREE.SphereGeometry(hr * 0.07, 14, 10), mat(L.skin, 0.6), 0, hr * 0.8, hr * 0.92); ns.scale.set(0.8, 1.5, 0.7); ns.rotation.x = -0.35; }
    for (const s of [-1, 1]) {
      const ear = add(this.head, new THREE.SphereGeometry(hr * 0.2, 12, 10), skin, s * hr * 0.9, hr * 0.92, -hr * 0.05); ear.scale.set(0.35, 1, 0.7); ear.rotation.y = s * 0.3;
    }
    // ---------- 머리카락 ----------
    const hsRaw = L.hs || (F ? 'long' : 'short');
    const cap = add(this.head, new THREE.SphereGeometry(hr * 1.07, 40, 24, 0, Math.PI * 2, 0, Math.PI * 0.55), hair, 0, hr * 1.04, -hr * 0.03); cap.rotation.x = -0.3; cap.scale.set(0.94, 1.02, 1.04);
    const back = add(this.head, new THREE.SphereGeometry(hr * 1.05, 32, 20, Math.PI * 0.62, Math.PI * 1.76, Math.PI * 0.3, Math.PI * 0.42), hair, 0, hr * 0.98, -hr * 0.04); back.scale.set(0.95, 1, 1.02);
    const lock = (x, y, z, len, w, rx, rz, ry = 0, curve = 0.5) => {
      const g = new THREE.ConeGeometry(w, len, 8, 4, true); g.translate(0, -len / 2, 0);
      const p = g.attributes.position; for (let i = 0; i < p.count; i++) { const yy = p.getY(i), t = -yy / len; p.setZ(i, p.getZ(i) * 0.45 + t * t * curve * len); } g.computeVertexNormals();
      const m = add(this.head, g, hair, x, y, z); m.rotation.set(rx, ry, rz); return m;
    };
    if (!F) {
      if (hsRaw === 'perm') { for (let i = 0; i < 26; i++) { const a = i / 26 * Math.PI * 2, rr = i % 2 ? .8 : .55; add(this.head, new THREE.SphereGeometry(hr * 0.24, 10, 8), hair, Math.cos(a) * hr * rr * .9, hr * (1.62 - rr * .25), Math.sin(a) * hr * rr * .9 + hr * .05); } }
      // 앞머리 (이마 위로 흘러내리는 결)
      for (let i = 0; i < 14; i++) { const t = i / 13 - 0.5; lock(t * hr * 1.35, hr * 1.9 - Math.abs(t) * hr * .12, hr * 0.5 - Math.abs(t) * hr * 0.3, hr * (0.62 - Math.abs(t) * 0.25 + ((i * 5) % 3) * .05), hr * 0.14, 1.05 - Math.abs(t) * 0.25, -t * 0.8 + (hsRaw === 'two' ? 0.3 : 0), 0, 0.9); }
      for (let i = 0; i < 10; i++) { const a = i / 10 * Math.PI * 2; lock(Math.sin(a) * hr * .6, hr * 2.02, Math.cos(a) * hr * .6 - hr * .1, hr * .45, hr * .16, Math.cos(a) * -.9 - .3, Math.sin(a) * .9, 0, .6); }
      for (const s of [-1, 1]) { lock(s * hr * 0.86, hr * 1.4, hr * 0.12, hr * 0.62, hr * 0.2, 0.05, s * 0.12, 0, 0.1); lock(s * hr * 0.8, hr * 1.5, -hr * 0.45, hr * 0.7, hr * 0.26, -0.15, s * 0.2, 0, -0.2); }
    } else {
      // 앞머리(뱅)
      for (let i = 0; i < 17; i++) { const t = i / 16 - 0.5; lock(t * hr * 1.55, hr * 1.84 - Math.abs(t) * hr * .1, hr * 0.62 - Math.abs(t) * hr * 0.42, hr * (0.74 - Math.abs(t) * 0.2 + ((i * 7) % 3) * 0.05), hr * 0.12, 0.58 - Math.abs(t) * 0.12, -t * 0.6, 0, 0.75); }
      for (const s of [-1, 1]) lock(s * hr * 0.88, hr * 1.35, hr * 0.32, hr * (hsRaw === 'bob' ? 1.0 : 1.5), hr * 0.2, 0.05, s * 0.08, 0, 0.15);
      if (hsRaw === 'long' || hsRaw === 'wave') {
        const bk = new THREE.Group(); bk.position.set(0, hr * 1.45, -hr * 0.55); this.head.add(bk); this.longHair = bk;
        for (let i = 0; i < 15; i++) { const a = -1.35 + i / 14 * 2.7; const len = hr * (2.9 - Math.abs(a) * 0.35);
          const g = new THREE.ConeGeometry(hr * 0.3, len, 8, 10, true); g.translate(0, -len / 2, 0);
          const p = g.attributes.position; for (let k = 0; k < p.count; k++) { const yy = -p.getY(k) / len; p.setZ(k, p.getZ(k) * 0.35 - yy * yy * hr * 0.25); if (hsRaw === 'wave') p.setX(k, p.getX(k) + Math.sin(yy * 9 + i) * hr * 0.08 * yy); } g.computeVertexNormals();
          const m = new THREE.Mesh(g, hair); m.position.set(Math.sin(a) * hr * 0.88, 0, Math.cos(a) * hr * 0.45 - hr * 0.1); m.rotation.set(-0.12, 0, -Math.sin(a) * 0.22); bk.add(m); }
      }
      if (hsRaw === 'bob') for (let i = 0; i < 13; i++) { const a = -1.9 + i / 12 * 3.8; lock(Math.sin(a) * hr * 0.95, hr * 1.5, Math.cos(a) * hr * 0.9 * -1 + hr * 0.05, hr * 1.15, hr * 0.28, Math.cos(a) * -0.25, -Math.sin(a) * 0.25, 0, 0.1); }
      if (hsRaw === 'twin') for (const s of [-1, 1]) {
        const tw = new THREE.Group(); tw.position.set(s * hr * 0.92, hr * 1.55, -hr * 0.35); tw.rotation.z = s * 0.35; this.head.add(tw);
        for (let i = 0; i < 5; i++) { const len = hr * (2.2 - i * 0.1); const g = new THREE.ConeGeometry(hr * 0.22, len, 8, 8, true); g.translate(0, -len / 2, 0); const p = g.attributes.position; for (let k = 0; k < p.count; k++) { const yy = -p.getY(k) / len; p.setX(k, p.getX(k) + Math.sin(yy * 3) * s * hr * 0.25); } g.computeVertexNormals(); const m = new THREE.Mesh(g, hair); m.rotation.y = i * 1.2; tw.add(m); }
        add(this.head, new THREE.TorusGeometry(hr * 0.12, hr * 0.05, 8, 14), mat(L.ribbon || '#ff5d8f', 0.4), s * hr * 0.92, hr * 1.56, -hr * 0.35).rotation.y = Math.PI / 2;
      }
    }
    if (L.cap) {
      const cm = mat(L.cap, 0.75);
      const cp = add(this.head, new THREE.SphereGeometry(hr * 1.13, 32, 14, 0, Math.PI * 2, 0, Math.PI * 0.44), cm, 0, hr * 1.13, -hr * 0.03); cp.scale.set(0.98, 0.98, 1.06); cp.rotation.x = -0.14;
      const br = add(this.head, new THREE.CylinderGeometry(hr * 0.95, hr * 0.95, 0.01, 28, 1, false, -Math.PI * 0.36, Math.PI * 0.72), cm, 0, hr * 1.36, hr * 0.62); br.rotation.x = 0.2; br.scale.set(0.92, 1, 0.82);
      add(this.head, new THREE.SphereGeometry(hr * 0.09, 8, 6), cm, 0, hr * 2.22, -hr * 0.06);
      add(this.head, new THREE.CircleGeometry(hr * 0.24, 20), mat('#ffffff', 0.6), 0, hr * 1.66, hr * 1.02).rotation.x = -0.42;
      add(this.head, new THREE.CircleGeometry(hr * 0.16, 20), mat('#1e4fa8', 0.6), 0, hr * 1.66, hr * 1.025).rotation.x = -0.42;
    }
    if (L.visor) { const vs = add(this.head, new THREE.TorusGeometry(hr * 1.07, 0.014, 8, 32), mat(L.visor, 0.5), 0, hr * 1.42, -hr * 0.02); vs.rotation.x = Math.PI / 2 - 0.18; vs.scale.set(.93, 1.05, 1); const br = add(this.head, new THREE.CylinderGeometry(hr * 0.92, hr * 0.92, 0.01, 24, 1, false, -Math.PI * 0.42, Math.PI * 0.84), mat(L.visor, 0.5), 0, hr * 1.4, hr * 0.55); br.rotation.x = 0.15; }
    // ---------- 팔·다리 ----------
    const limb = (r0, r1, len, m, seg = 14) => { const g = new THREE.CylinderGeometry(r1, r0, len, seg, 6); g.translate(0, len / 2, 0);
      const p = g.attributes.position; for (let i = 0; i < p.count; i++) { const t = p.getY(i) / len, bulge = 1 + Math.sin(t * Math.PI) * 0.12; p.setX(i, p.getX(i) * bulge); p.setZ(i, p.getZ(i) * bulge); } g.computeVertexNormals();
      const mesh = new THREE.Mesh(g, m); mesh.userData.len = len; this.root.add(mesh); return mesh; };
    const ar = F ? 0.86 : 1;
    const shortSleeve = F || L.sleeve !== 'long';
    this.uArm = [limb(0.047 * ar, 0.04 * ar, 0.27, shortSleeve ? skin : shirt), limb(0.047 * ar, 0.04 * ar, 0.27, shortSleeve ? skin : shirt)];
    this.fArm = [limb(0.04 * ar, 0.03 * ar, 0.26, L.sleeve === 'long' && !F ? shirt : skin), limb(0.04 * ar, 0.03 * ar, 0.26, L.sleeve === 'long' && !F ? shirt : skin)];
    this.uArm.forEach(m => { if (!shortSleeve) return; const sl = new THREE.Mesh(new THREE.CylinderGeometry(0.056 * ar, 0.062 * ar, 0.13, 16, 1, true), new THREE.MeshStandardMaterial({ color: L.shirt, roughness: 0.82, map: clothT, side: THREE.DoubleSide })); sl.position.y = 0.055; m.add(sl);
      const cuff = new THREE.Mesh(new THREE.TorusGeometry(0.056 * ar, 0.008, 6, 16), mat(L.shirt, 0.7)); cuff.rotation.x = Math.PI / 2; cuff.position.y = -0.01; m.add(cuff); });
    const handGeo = (glove) => { const g = new THREE.Group(); const m = glove ? mat('#f7f7f2', 0.6) : skin;
      const palm = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.085, 0.03, 2, 2, 2), m); palm.geometry = roundBox(palm.geometry, 0.012); g.add(palm);
      for (let i = 0; i < 4; i++) { const f = new THREE.Mesh(new THREE.CapsuleGeometry(0.0085, 0.04, 3, 6), m); f.position.set(-0.024 + i * 0.016, -0.058, 0.006); f.rotation.x = 0.5; g.add(f); }
      const th = new THREE.Mesh(new THREE.CapsuleGeometry(0.01, 0.035, 3, 6), m); th.position.set(0.04, -0.01, 0.018); th.rotation.set(0.4, 0, 0.9); g.add(th);
      if (glove) { const tab = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.02, 0.032), mat('#1e1e28', 0.5)); tab.position.set(0, 0.035, 0.003); g.add(tab); }
      g.scale.setScalar(F ? 0.9 : 1); this.root.add(g); return g; };
    this.hand = [handGeo(true), handGeo(false)];
    const legM = L.bottom === 'mini' ? skin : pants;
    const lr = F ? 0.9 : 1;
    this.thigh = [limb(0.085 * lr, 0.064 * lr, 0.4, legM), limb(0.085 * lr, 0.064 * lr, 0.4, legM)];
    this.shin = [limb(0.06 * lr, 0.042 * lr, 0.4, legM), limb(0.06 * lr, 0.042 * lr, 0.4, legM)];
    const joint = (r, m) => { const j = new THREE.Mesh(new THREE.SphereGeometry(r, 14, 12), m); this.root.add(j); return j; };
    this.knee = [joint(0.063 * lr, legM), joint(0.063 * lr, legM)];
    this.elbow = [joint(0.04 * ar, L.sleeve === 'long' && !F ? shirt : skin), joint(0.04 * ar, L.sleeve === 'long' && !F ? shirt : skin)];
    this.shoulderJ = [joint(0.055 * ar, shortSleeve ? shirt : shirt), joint(0.055 * ar, shirt)];
    if (L.bottom === 'mini') { this.sock = [0, 1].map(() => { const s = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.043, 0.07, 14), mat('#ffffff', 0.7)); this.root.add(s); return s; }); }
    this.foot = [0, 1].map(() => {
      const f = new THREE.Group();
      const ug = new THREE.CapsuleGeometry(0.046, 0.15, 6, 14); ug.rotateX(Math.PI / 2); ug.scale(1, 0.72, 1); ug.translate(0, 0.045, 0.055);
      f.add(new THREE.Mesh(ug, shoe));
      const sg = new THREE.CapsuleGeometry(0.05, 0.16, 4, 14); sg.rotateX(Math.PI / 2); sg.scale(1.02, 0.28, 1); sg.translate(0, 0.012, 0.055);
      f.add(new THREE.Mesh(sg, sole));
      const lace = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.006, 0.07), mat('#e8e8e8', 0.6)); lace.position.set(0, 0.078, 0.085); lace.rotation.x = -0.35; f.add(lace);
      const sw = new THREE.Mesh(new THREE.BoxGeometry(0.004, 0.018, 0.08), dark); sw.position.set(0.047, 0.045, 0.05); f.add(sw);
      this.root.add(f); return f; });
    // club
    this.club = new THREE.Group(); this.root.add(this.club);
    const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.006, 0.009, 1, 6), mat(0x9aa0a8, 0.25, { metalness: 0.9 })); shaft.position.y = -0.5; this.club.add(shaft); this.shaft = shaft;
    const grip = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.012, 0.26, 8), mat(0x1a1a1a, 0.8)); grip.position.y = -0.13; this.club.add(grip);
    this.heads = {};
    const driver = new THREE.Mesh(new THREE.SphereGeometry(0.06, 14, 10), mat(0x202226, 0.3, { metalness: 0.6 })); driver.scale.set(1.55, 0.72, 1.2); this.heads.wood = driver;
    const iron = new THREE.Mesh(new THREE.BoxGeometry(0.085, 0.045, 0.018), mat(0xc9ced4, 0.2, { metalness: 0.95 })); this.heads.iron = iron;
    const putter = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.025, 0.03), mat(0x30343a, 0.3, { metalness: 0.8 })); this.heads.putter = putter;
    for (const k in this.heads) { this.root.add(this.heads[k]); this.heads[k].visible = false; }
    this.root.traverse(o => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
    if (this.skirt) this.skirt.receiveShadow = false;
    this.setClub('wood', 1.1);
    this.phase = { kind: 'idle', t: 0 };
    this.swingAmt = 0; this.pose(0, 0);
  }
  setClub(kind, len) {
    for (const k in this.heads) this.heads[k].visible = k === kind;
    this.clubKind = kind; this.clubLen = len;
    this.shaft.scale.y = len; this.shaft.position.y = -len / 2;
  }
  // distance from golfer root (toes line) to ball, along +z
  ballOffset() { return this._ballZ || 0.8; }
  // --- main pose solve. a = swing angle of hands (rad, 0 address, -2.5 top, +2.7 finish), prog: 0..1 over whole swing for body cues
  pose(a, cock, opt = {}) {
    const S = this.S, putt = this.clubKind === 'putter';
    const C = V(0, (putt ? 1.22 : 1.3) * S, 0.1);
    const arm = 0.52 * S, total = arm + this.clubLen;
    const ey = -(C.y - 0.02) / total; const e2 = V(0, ey, Math.sqrt(Math.max(0, 1 - ey * ey))), e1 = V(1, 0, 0);
    this._ballZ = C.z + e2.z * total;
    const dir = (p) => e2.clone().multiplyScalar(Math.cos(p)).addScaledVector(e1, Math.sin(p));
    const fin = clamp(a / 2.7, 0, 1), back = clamp(-a / 2.5, 0, 1);
    // body
    const turn = a < 0 ? a * 0.62 : Math.min(a * 0.75, 1.75);
    const tilt = (putt ? 0.55 : 0.5) * (1 - fin * 0.72);
    this.pelvis.position.set(fin * 0.06 - back * 0.03, (0.88 - (putt ? 0.05 : 0.03)) * S + fin * 0.03, -0.05);
    this.pelvis.rotation.set(0, turn * 0.5, 0);
    this.chest.rotation.set(tilt, turn * 0.55, -back * 0.08 + fin * 0.12, 'YXZ');
    this.chest.rotation.order = 'YXZ';
    // head keeps eyes on ball through impact, then follows
    const look = fin > 0.35 ? (fin - 0.35) / 0.65 : 0;
    this.neck.rotation.set(0.35 * (1 - look) + 0.1, -turn * 0.75 * (1 - look) + look * 0.9, 0);
    this.root.updateMatrixWorld(true);
    // hands on arc
    const H = C.clone().addScaledVector(dir(a), arm);
    if (putt) H.y += 0.0;
    const cd = dir(a + cock);
    const Hr = H.clone().addScaledVector(cd, 0.08);
    // club
    this.club.position.copy(H);
    const q = new THREE.Quaternion().setFromUnitVectors(V(0, -1, 0), cd);
    // face orientation: toe points away from golfer at address, rotates open/closed with swing
    const roll = new THREE.Quaternion().setFromAxisAngle(V(0, -1, 0), (putt ? 0 : -a * 0.55) + Math.PI / 2);
    this.club.quaternion.copy(q).multiply(roll);
    // club head: sits just behind the ball along the swing direction, toe pointing away from the golfer
    {
      const p = a + cock, tan = e1.clone().multiplyScalar(Math.cos(p)).addScaledVector(e2, -Math.sin(p)).normalize();
      const shaftD = cd.clone(), toe = tan.clone().cross(shaftD).normalize().negate();
      const hd = this.heads[this.clubKind], r = putt ? 0.02 : this.clubKind === 'wood' ? 0.05 : 0.025;
      const end = H.clone().addScaledVector(cd, this.clubLen);
      // open/close the face a little through the swing
      const face = tan.clone().applyAxisAngle(shaftD, putt ? 0 : -a * 0.35);
      const m = new THREE.Matrix4().makeBasis(toe, shaftD.clone().negate(), face.clone().negate());
      hd.quaternion.setFromRotationMatrix(m);
      hd.position.copy(end).addScaledVector(face, -(r + 0.022)).addScaledVector(toe, putt ? 0.02 : 0.03).addScaledVector(shaftD, -0.015);
    }
    // arms IK
    const sh = [V(0.17 * S, 0.43, 0.0), V(-0.17 * S, 0.43, 0.0)].map(p => p.applyMatrix4(this.chest.matrixWorld).applyMatrix4(new THREE.Matrix4().copy(this.root.matrixWorld).invert()));
    const hands = [H, Hr];
    for (let i = 0; i < 2; i++) { this.elbow[i].position.copy(this.ik2(sh[i], hands[i], this.uArm[i], this.fArm[i], 0.27 * S, 0.26 * S, V(i ? -0.6 : 0.6, -0.3, -0.2))); this.shoulderJ[i].position.copy(sh[i]); }
    this.hand[0].position.copy(H); this.hand[1].position.copy(Hr);
    // legs IK: feet fixed, right heel lifts at finish
    const hip = [V(0.1 * S, 0, 0), V(-0.1 * S, 0, 0)].map(p => p.applyMatrix4(this.pelvis.matrixWorld).applyMatrix4(new THREE.Matrix4().copy(this.root.matrixWorld).invert()));
    const stance = putt ? 0.15 : 0.23;
    const feet = [V(stance * S, 0.07, 0.02), V(-stance * S, 0.07 + fin * 0.06, 0.02 - fin * 0.05)];
    for (let i = 0; i < 2; i++) { this.knee[i].position.copy(this.ik2(hip[i], feet[i], this.thigh[i], this.shin[i], 0.4 * S, 0.4 * S, V(0, 0, 1))); this.foot[i].position.copy(feet[i]).add(V(0, -0.07, 0)); this.foot[i].rotation.set(i === 1 ? fin * 0.6 : 0, i === 1 ? fin * 0.9 : -0.15, 0); if (this.sock) this.sock[i].position.copy(feet[i]).add(V(0, 0.02, 0)); }
  }
  ik2(a, t, up, lo, l1, l2, pole) {
    const d = t.clone().sub(a); let L = d.length(); const maxL = (l1 + l2) * 0.999; if (L > maxL) { d.multiplyScalar(maxL / L); L = maxL; }
    const cos = clamp((l1 * l1 + L * L - l2 * l2) / (2 * l1 * L), -1, 1), ang = Math.acos(cos);
    const dn = d.clone().normalize(); const pl = pole.clone().sub(dn.clone().multiplyScalar(pole.dot(dn))).normalize();
    const elbow = a.clone().addScaledVector(dn, Math.cos(ang) * l1).addScaledVector(pl, Math.sin(ang) * l1);
    const end = a.clone().add(d);
    const place = (m, p0, p1) => { const v = p1.clone().sub(p0); m.position.copy(p0); m.quaternion.setFromUnitVectors(V(0, 1, 0), v.clone().normalize()); m.scale.set(1, v.length() / (m.userData.len + 0.001), 1); };
    place(up, a, elbow); place(lo, elbow, end);
    return elbow;
  }
  // swing state machine driven by game
  backswing(p) { this.phase = { kind: 'back', p }; }
  strike(power, onImpact) { this.phase = { kind: 'down', t: 0, power, onImpact, fired: false, from: this._curA ?? -2.4 }; }
  address() { this.phase = { kind: 'idle', t: 0 }; }
  idleStand() { this.phase = { kind: 'stand', t: 0 }; }
  update(dt) {
    const ph = this.phase; ph.t = (ph.t || 0) + dt;
    let a = 0, cock = 0;
    const putt = this.clubKind === 'putter';
    const topA = putt ? -0.5 : -2.45;
    if (ph.kind === 'idle') { a = Math.sin(ph.t * 1.3) * 0.03; cock = 0; }
    else if (ph.kind === 'back') { const p = ease.out(clamp(ph.p, 0, 1)); a = topA * p * (putt ? Math.max(0.25, ph.p) : 1); cock = putt ? 0 : -1.5 * clamp((p - 0.25) / 0.75, 0, 1); }
    else if (ph.kind === 'down') {
      const dur = putt ? 0.32 : 0.26, t = ph.t / dur;
      if (t < 1) { const u = t * t; a = lerp(ph.from, 0, u); cock = lerp(putt ? 0 : -1.5, 0, Math.pow(t, 2.6)); }
      else { if (!ph.fired) { ph.fired = true; ph.onImpact && ph.onImpact(); }
        const t2 = clamp((ph.t - dur) / (putt ? 0.5 : 0.75), 0, 1), u = ease.out(t2);
        a = (putt ? 0.55 : 2.75) * u * (putt ? Math.min(1, ph.power + 0.2) : 1); cock = putt ? 0 : 1.1 * u; }
      if (!ph.fired && t >= 1) { ph.fired = true; ph.onImpact && ph.onImpact(); }
    }
    else if (ph.kind === 'stand') { a = 0.4; cock = -1.3; }
    this._curA = a;
    if (ph.kind === 'stand') { this.poseStand(ph.t); return; }
    this.pose(a, cock);
  }
  poseStand(t) {
    // relaxed standing: club held vertically as a cane
    const S = this.S;
    this.pelvis.position.set(0, 0.9 * S, 0); this.pelvis.rotation.set(0, 0, 0);
    this.chest.rotation.set(0.02, Math.sin(t * 0.7) * 0.05, 0); this.neck.rotation.set(-0.05, Math.sin(t * 0.5) * 0.3, 0);
    this.root.updateMatrixWorld(true);
    const inv = new THREE.Matrix4().copy(this.root.matrixWorld).invert();
    const sh = [V(0.17 * S, 0.43, 0), V(-0.17 * S, 0.43, 0)].map(p => p.applyMatrix4(this.chest.matrixWorld).applyMatrix4(inv));
    const H0 = V(-0.22 * S, 0.9 * S, 0.12), H1 = V(0.2 * S, 0.82 * S, 0.02);
    this.elbow[1].position.copy(this.ik2(sh[1], H0, this.uArm[1], this.fArm[1], 0.27 * S, 0.26 * S, V(-0.5, 0, -1)));
    this.elbow[0].position.copy(this.ik2(sh[0], H1, this.uArm[0], this.fArm[0], 0.27 * S, 0.26 * S, V(0.5, 0, -1)));
    this.shoulderJ[0].position.copy(sh[0]); this.shoulderJ[1].position.copy(sh[1]);
    this.hand[1].position.copy(H0); this.hand[0].position.copy(H1);
    this.club.position.copy(H0); this.club.quaternion.setFromUnitVectors(V(0, -1, 0), V(-0.05, -1, 0.12).normalize());
    const hip = [V(0.09 * S, 0, 0), V(-0.09 * S, 0, 0)].map(p => p.applyMatrix4(this.pelvis.matrixWorld).applyMatrix4(inv));
    const feet = [V(0.13 * S, 0.07, 0.02), V(-0.13 * S, 0.07, 0)];
    for (let i = 0; i < 2; i++) { this.knee[i].position.copy(this.ik2(hip[i], feet[i], this.thigh[i], this.shin[i], 0.4 * S, 0.4 * S, V(0, 0, 1))); this.foot[i].position.copy(feet[i]).add(V(0, -0.07, 0)); this.foot[i].rotation.set(0, i ? 0.2 : -0.2, 0); if (this.sock) this.sock[i].position.copy(feet[i]).add(V(0, 0.02, 0)); }
  }
}
