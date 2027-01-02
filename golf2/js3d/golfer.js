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
// 얼굴 좌표계: 구 UV 기준 캔버스(1024×512). 정면 = x 256, v = theta/π
const FC = { cx: 256, ey: 266, es: 50, by: 238, ny: 318, my: 354, chy: 404 };
const gauss = (dx, dy, rx, ry) => Math.exp(-(dx * dx) / (rx * rx) - (dy * dy) / (ry * ry));
function sculptHead(geo, hr, F) {
  const p = geo.attributes.position, uv = geo.attributes.uv, n = new THREE.Vector3();
  const { cx, ey, es, by, ny, my, chy } = FC;
  for (let i = 0; i < p.count; i++) {
    let x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    const X = uv.getX(i) * 1024, Y = (1 - uv.getY(i)) * 512, dx = X - cx;
    let d = 0;
    if (Math.abs(dx) < 180) {
      // 이마·눈썹뼈
      d += 0.035 * gauss(dx, Y - by, 95, 14);
      // 눈두덩 (들어감) + 안구
      for (const s of [-1, 1]) { d -= 0.05 * gauss(dx - s * es, Y - ey, 30, 18); d += 0.022 * gauss(dx - s * es, Y - ey - 2, 17, 9); }
      // 광대
      for (const s of [-1, 1]) d += 0.035 * gauss(dx - s * 80, Y - 300, 34, 26);
      // 콧대 → 코끝
      if (Y > ey - 8 && Y < ny + 14) { const t = Math.max(0, (Y - (ey - 8)) / (ny - ey + 8)); const w = 7 + t * 9; d += (0.018 + 0.15 * Math.pow(Math.min(1, t), 1.6)) * Math.exp(-(dx * dx) / (w * w)) * (Y > ny ? Math.exp(-(((Y - ny) / 7) ** 2)) : 1); }
      for (const s of [-1, 1]) d += 0.05 * gauss(dx - s * 15, Y - (ny + 4), 9, 7);  // 콧방울
      d += 0.035 * gauss(dx, Y - (ny + 12), 6, 5);                                // 코 밑
      d += 0.012 * gauss(dx, Y - (my - 16), 6, 8);                                // 인중
      // 입술
      d += (F ? 0.032 : 0.026) * gauss(dx, Y - (my - 4), 24, 6.5);
      d += (F ? 0.036 : 0.03) * gauss(dx, Y - (my + 9), 20, 7.5);
      d -= 0.02 * gauss(dx, Y - (my + 2), 24, 2.5);
      for (const s of [-1, 1]) d -= 0.018 * gauss(dx - s * 26, Y - (my + 2), 6, 6);
      d -= 0.02 * gauss(dx, Y - (my + 24), 20, 6);                                 // 턱 위 오목
      d += (F ? 0.04 : 0.06) * gauss(dx, Y - chy, 26, 20);                         // 턱끝
    }
    n.set(x, y, z).normalize();
    x += n.x * d * hr; y += n.y * d * hr; z += n.z * d * hr;
    // 얼굴형 (턱 갸름하게, 뒤통수)
    const yn = y / hr;
    if (yn < 0) { const k = -yn; x *= 1 - k * (F ? 0.3 : 0.22); z *= 1 - k * 0.08; if (z > 0) z += k * k * hr * 0.05; y *= 1 + k * 0.16; }
    if (z < 0) z *= 1.1;
    p.setXYZ(i, x * 0.88, y * 1.08, z * 1.02);
  }
  geo.computeVertexNormals();
}
function faceTexture(L, F) {
  const W = 1024, H = 512, c = document.createElement('canvas'); c.width = W; c.height = H; const g = c.getContext('2d');
  const sk = new THREE.Color().setStyle(L.skin, THREE.SRGBColorSpace); sk.convertLinearToSRGB(); const rgb = (k, a = 1, dr = 0) => `rgba(${Math.min(255, sk.r * 255 * k + dr) | 0},${Math.min(255, sk.g * 255 * k) | 0},${Math.min(255, sk.b * 255 * k) | 0},${a})`;
  const { cx, ey, es, by, ny, my, chy } = FC;
  g.fillStyle = rgb(1); g.fillRect(0, 0, W, H);
  // 피부 결 (미세 노이즈)
  for (let i = 0; i < 6000; i++) { const x = Math.random() * W, y = Math.random() * H; g.fillStyle = Math.random() < .5 ? 'rgba(0,0,0,.012)' : 'rgba(255,255,255,.02)'; g.fillRect(x, y, 2, 2); }
  const rad = (x, y, r, c0, c1 = 'rgba(0,0,0,0)') => { const gr = g.createRadialGradient(x, y, 0, x, y, r); gr.addColorStop(0, c0); gr.addColorStop(1, c1); g.fillStyle = gr; g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fill(); };
  // 음영: 관자놀이·볼 아래·콧대 옆·눈 밑
  for (const s of [-1, 1]) { rad(cx + s * 130, 285, 60, 'rgba(120,60,40,.05)'); rad(cx + s * 16, 298, 12, 'rgba(120,60,40,.08)'); rad(cx + s * es, ey + 16, 18, 'rgba(110,60,70,.06)'); }
  rad(cx, 300, 10, 'rgba(255,240,230,.22)'); rad(cx, ny, 9, 'rgba(255,240,230,.18)'); rad(cx, by - 20, 60, 'rgba(255,245,235,.10)');
  // 혈색
  for (const s of [-1, 1]) rad(cx + s * 74, 318, F ? 36 : 30, F ? 'rgba(240,120,130,.22)' : 'rgba(215,110,100,.08)');
  rad(cx, ny + 2, 12, 'rgba(210,110,100,.12)');
  const hc = new THREE.Color(L.hair).convertLinearToSRGB();
  const smile = L.eye === 'smile', sharp = L.eye === 'sharp';
  for (const s of [-1, 1]) {
    const x = cx + s * es;
    // 눈썹: 털 결
    const bx0 = x - s * 24, bx1 = x + s * 26;
    for (let k = 0; k < 60; k++) { const t = k / 59, xx = bx0 + (bx1 - bx0) * t, yy = by + (F ? 2 : 0) - Math.sin(t * Math.PI * (t < .7 ? .9 : 1)) * (F ? 9 : 6) + (sharp ? t * 4 : 0), th = (F ? 4.5 : 7) * (1 - Math.abs(t - .35) * .9);
      g.strokeStyle = `rgba(${hc.r * 160 | 0},${hc.g * 140 | 0},${hc.b * 130 | 0},${.35 + .3 * Math.random()})`; g.lineWidth = 1.4; g.beginPath(); g.moveTo(xx, yy + th * .5); g.lineTo(xx + s * 4, yy - th * .5); g.stroke(); }
    if (smile) { g.strokeStyle = 'rgba(40,20,18,.9)'; g.lineWidth = 3; g.beginPath(); g.moveTo(x - 22, ey + 2); g.quadraticCurveTo(x, ey - 10, x + 22, ey + 2); g.stroke(); continue; }
    // 아몬드형 눈
    const w = F ? 24 : 22, h = sharp ? 8 : F ? 12 : 10, ix = x + s * 1.5;
    const eyePath = () => { g.beginPath(); g.moveTo(x - s * w, ey + 2); g.bezierCurveTo(x - s * w * .5, ey - h * 1.25, x + s * w * .45, ey - h * 1.2, x + s * w, ey - (F ? 2 : 0)); g.bezierCurveTo(x + s * w * .5, ey + h * .85, x - s * w * .4, ey + h * .9, x - s * w, ey + 2); g.closePath(); };
    g.save(); eyePath(); g.clip();
    const sc = g.createLinearGradient(0, ey - h, 0, ey + h); sc.addColorStop(0, '#d8d2cc'); sc.addColorStop(.5, '#f6f2ee'); sc.addColorStop(1, '#e8e0da'); g.fillStyle = sc; g.fillRect(x - w - 4, ey - h - 4, w * 2 + 8, h * 2 + 8);
    const ir = h * 1.0 + 1.5;
    const ig = g.createRadialGradient(ix, ey, 1, ix, ey, ir); ig.addColorStop(0, '#2a160c'); ig.addColorStop(.28, '#4a2a16'); ig.addColorStop(.7, '#6a4026'); ig.addColorStop(.92, '#2a1408'); ig.addColorStop(1, '#140a06');
    g.fillStyle = ig; g.beginPath(); g.arc(ix, ey, ir, 0, Math.PI * 2); g.fill();
    for (let k = 0; k < 24; k++) { const a = k / 24 * Math.PI * 2; g.strokeStyle = 'rgba(160,110,70,.25)'; g.lineWidth = 1; g.beginPath(); g.moveTo(ix + Math.cos(a) * ir * .4, ey + Math.sin(a) * ir * .4); g.lineTo(ix + Math.cos(a) * ir * .85, ey + Math.sin(a) * ir * .85); g.stroke(); }
    g.fillStyle = '#080404'; g.beginPath(); g.arc(ix, ey, ir * .38, 0, Math.PI * 2); g.fill();
    g.fillStyle = 'rgba(0,0,0,.35)'; g.fillRect(x - w - 4, ey - h - 4, w * 2 + 8, h * .7);   // 윗눈꺼풀 그림자
    g.fillStyle = 'rgba(255,255,255,.95)'; g.beginPath(); g.arc(ix - 3, ey - 3, ir * .22, 0, Math.PI * 2); g.fill();
    g.fillStyle = 'rgba(255,255,255,.5)'; g.beginPath(); g.arc(ix + 3, ey + 3, ir * .1, 0, Math.PI * 2); g.fill();
    g.restore();
    // 눈 라인·속눈썹
    g.strokeStyle = 'rgba(30,16,12,.95)'; g.lineWidth = F ? 3.2 : 2.2; g.beginPath(); g.moveTo(x - s * w, ey + 2); g.bezierCurveTo(x - s * w * .5, ey - h * 1.25, x + s * w * .45, ey - h * 1.2, x + s * (w + (F ? 4 : 0)), ey - (F ? 4 : 0)); g.stroke();
    if (F) { g.lineWidth = 1.3; for (let k = 0; k < 9; k++) { const t = .35 + k / 8 * .65, xx = x - s * w + s * w * 2 * t, yy = ey - h * Math.sin(t * Math.PI) * 1.0 + (t > .8 ? -2 : 0); g.beginPath(); g.moveTo(xx, yy); g.quadraticCurveTo(xx + s * 2, yy - 5, xx + s * 5, yy - 6); g.stroke(); } }
    g.strokeStyle = 'rgba(90,50,40,.35)'; g.lineWidth = 1.3; g.beginPath(); g.moveTo(x + s * w * .9, ey + 1); g.bezierCurveTo(x + s * w * .4, ey + h * .95, x - s * w * .4, ey + h, x - s * w * .9, ey + 3); g.stroke();
    // 쌍꺼풀 주름
    g.strokeStyle = 'rgba(110,60,45,.35)'; g.lineWidth = 1.6; g.beginPath(); g.moveTo(x - s * w * .7, ey - h * .9); g.bezierCurveTo(x - s * w * .3, ey - h * 1.75, x + s * w * .4, ey - h * 1.7, x + s * w * .95, ey - h * .8); g.stroke();
    rad(x - s * w * .9, ey + 1, 4, 'rgba(210,120,120,.5)');   // 눈물샘
  }
  // 코: 콧구멍·콧날 그림자
  for (const s of [-1, 1]) { g.fillStyle = 'rgba(70,30,25,.55)'; g.beginPath(); g.ellipse(cx + s * 8, ny + 9, 4.5, 2.6, s * .35, 0, Math.PI * 2); g.fill(); rad(cx + s * 17, ny + 4, 9, 'rgba(120,60,45,.18)'); }
  g.strokeStyle = 'rgba(120,60,45,.25)'; g.lineWidth = 1.5; g.beginPath(); g.moveTo(cx - 14, ny + 7); g.quadraticCurveTo(cx, ny + 14, cx + 14, ny + 7); g.stroke();
  // 입술
  const lipC = F ? [206, 86, 100] : [178, 104, 92];
  const lip = (a) => `rgba(${lipC[0]},${lipC[1]},${lipC[2]},${a})`;
  g.fillStyle = lip(F ? .95 : .55);
  g.beginPath(); g.moveTo(cx - 24, my + 1); g.bezierCurveTo(cx - 14, my - 9, cx - 5, my - 9, cx, my - 5); g.bezierCurveTo(cx + 5, my - 9, cx + 14, my - 9, cx + 24, my + 1); g.bezierCurveTo(cx + 10, my + 3, cx - 10, my + 3, cx - 24, my + 1); g.fill();
  g.fillStyle = lip(F ? .9 : .5);
  g.beginPath(); g.moveTo(cx - 22, my + 2); g.bezierCurveTo(cx - 10, my + 4, cx + 10, my + 4, cx + 22, my + 2); g.bezierCurveTo(cx + 14, my + 17, cx - 14, my + 17, cx - 22, my + 2); g.fill();
  g.strokeStyle = 'rgba(90,30,35,.7)'; g.lineWidth = 1.8; g.beginPath(); g.moveTo(cx - 24, my + 1); g.bezierCurveTo(cx - 10, my + 4, cx + 10, my + (L.eye === 'smile' ? 6 : 4), cx + 24, my + 1); g.stroke();
  g.fillStyle = 'rgba(255,255,255,.35)'; g.beginPath(); g.ellipse(cx + 3, my + 9, 8, 2.4, 0, 0, Math.PI * 2); g.fill();
  rad(cx, my + 24, 16, 'rgba(120,60,45,.12)');
  rad(cx, chy, 24, 'rgba(255,240,230,.10)');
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
    for (const sx of [-1, 1]) { const sh = add(this.chest, new THREE.SphereGeometry(0.05, 20, 14), shirt, sx * shoulderW * .84, 0.412, 0); sh.scale.set(1.05, .6, .8); }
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
    add(this.neck, new THREE.CylinderGeometry(0.044, 0.052, 0.09, 20), skin, 0, 0.025, 0);
    this.head = new THREE.Group(); this.head.position.y = 0.055; this.neck.add(this.head);
    const hr = F ? 0.108 : 0.114;
    const faceT = faceTexture(L, F);
    const skull = add(this.head, new THREE.SphereGeometry(hr, 128, 96), new THREE.MeshPhysicalMaterial({ map: faceT, roughness: 0.5, sheen: 0.5, sheenColor: new THREE.Color(0xffd0c0), sheenRoughness: 0.5, clearcoat: 0.06, clearcoatRoughness: 0.6, emissive: skinC.clone().multiplyScalar(0.04) }), 0, hr * 1.0, 0);
    sculptHead(skull.geometry, hr, F);
    for (const s of [-1, 1]) {
      const ear = add(this.head, new THREE.SphereGeometry(hr * 0.2, 12, 10), skin, s * hr * 0.9, hr * 0.92, -hr * 0.05); ear.scale.set(0.35, 1, 0.7); ear.rotation.y = s * 0.3;
    }
    // ---------- 머리카락 ----------
    const hsRaw = L.hs || (F ? 'long' : 'short');
    const cap = add(this.head, new THREE.SphereGeometry(hr * 1.07, 40, 24, 0, Math.PI * 2, 0, Math.PI * 0.55), hair, 0, hr * 1.04, -hr * 0.05); cap.rotation.x = -0.52; cap.scale.set(0.95, 1.02, 1.05);
    const back = add(this.head, new THREE.SphereGeometry(hr * 1.05, 40, 20, Math.PI * 0.92, Math.PI * 1.16, Math.PI * 0.3, Math.PI * 0.42), hair, 0, hr * 0.98, -hr * 0.04); back.scale.set(0.95, 1, 1.02);
    const lock = (x, y, z, len, w, rx, rz, ry = 0, curve = 0.5) => {
      const g = new THREE.ConeGeometry(w, len, 8, 4, true); g.translate(0, -len / 2, 0);
      const p = g.attributes.position; for (let i = 0; i < p.count; i++) { const yy = p.getY(i), t = -yy / len; p.setZ(i, p.getZ(i) * 0.45 + t * t * curve * len); } g.computeVertexNormals();
      const m = add(this.head, g, hair, x, y, z); m.rotation.set(-rx, ry, rz); return m;
    };
    if (!F) {
      if (hsRaw === 'perm') { for (let i = 0; i < 26; i++) { const a = i / 26 * Math.PI * 2, rr = i % 2 ? .8 : .55; add(this.head, new THREE.SphereGeometry(hr * 0.24, 10, 8), hair, Math.cos(a) * hr * rr * .9, hr * (1.62 - rr * .25), Math.sin(a) * hr * rr * .9 + hr * .05); } }
      // 앞머리 (이마 위로 흘러내리는 결)
      for (let i = 0; i < 14; i++) { const t = i / 13 - 0.5; lock(t * hr * 1.35, hr * 1.9 - Math.abs(t) * hr * .12, hr * 0.5 - Math.abs(t) * hr * 0.3, hr * (0.62 - Math.abs(t) * 0.25 + ((i * 5) % 3) * .05), hr * 0.14, 0.85 - Math.abs(t) * 0.25, -t * 0.8 + (hsRaw === 'two' ? 0.3 : 0), 0, -0.6); }
      for (const s of [-1, 1]) { lock(s * hr * 0.86, hr * 1.4, hr * 0.12, hr * 0.62, hr * 0.2, 0.05, s * 0.12, 0, 0.1); lock(s * hr * 0.8, hr * 1.5, -hr * 0.45, hr * 0.7, hr * 0.26, -0.15, s * 0.2, 0, -0.2); }
    } else {
      // 앞머리(뱅)
      for (let i = 0; i < 13; i++) { const t = i / 12 - 0.5; lock(t * hr * 1.5 + hr * .12, hr * 1.9 - Math.abs(t) * hr * .15, hr * 0.56 - Math.abs(t) * hr * 0.4, hr * (0.55 + ((i * 7) % 4) * 0.06 + (t > 0 ? t * .5 : 0)), hr * 0.1, 0.72 - Math.abs(t) * 0.25, -t * 0.7 - 0.3, 0, -0.55); }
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
    this.uArm.forEach(m => { if (!shortSleeve) return; const sl = new THREE.Mesh(new THREE.CylinderGeometry(0.05 * ar, 0.055 * ar, 0.11, 20, 1, true), new THREE.MeshStandardMaterial({ color: L.shirt, roughness: 0.82, map: clothT, side: THREE.DoubleSide })); sl.position.y = 0.055; m.add(sl);
      const cuff = new THREE.Mesh(new THREE.TorusGeometry(0.05 * ar, 0.006, 6, 20), mat(L.shirt, 0.7)); cuff.rotation.x = Math.PI / 2; cuff.position.y = -0.01; m.add(cuff); });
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
    this.shoulderJ = [joint(0.047 * ar, shirt), joint(0.047 * ar, shirt)];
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
