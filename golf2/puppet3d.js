// 건백이 2 — 일러스트 그림을 그대로 오려 만든 종이인형(컷아웃) 캐릭터
import * as THREE from 'three';

const AW = 984, AH = 566;
const SL = { body: [80, 0, 212, 345], back: [80, 0, 212, 345], legL: [108, 240, 80, 337], legR: [184, 240, 80, 337], top: [80, 0, 212, 215], blink: [80, 0, 212, 215], btop: [80, 0, 212, 215], armL: [0, 100, 165, 185], armR: [207, 100, 165, 185] };
const AT = { body: [0, 0], back: [216, 0], legL: [432, 0], legR: [516, 0], top: [0, 349], blink: [216, 349], btop: [432, 349], armL: [648, 349], armR: [817, 349] };
const FEM = new Set(['seoa', 'harin', 'mimi', 'sujin', 'hana', 'player_f']);
const BASE = new URL('./chars/', import.meta.url).href;
const VER = '?v=4';
// 고화질(2배) 그림: 화면이 충분히 크고 메모리가 넉넉한 기기에서만 사용. 오래된 폰은 기본 그림.
const HD = (() => { try { const q = new URLSearchParams(location.search).get('hd'); if (q != null) return q !== '0'; return (navigator.deviceMemory || 8) >= 4 && Math.max(screen.width, screen.height) * (window.devicePixelRatio || 1) >= 1500; } catch (e) { return false; } })();
const TS = HD ? 2 : 1, TW = AW * TS, TH = AH * TS, ADIR = HD ? 'hd/' : '';
// 관절 위치(그림 좌표 px): 어깨·팔꿈치·손, 골반·무릎
const RIG = {
  F: { h: 1.62, sh: [[146, 138], [226, 138]], el: [[78, 203], [294, 203]], tip: [[10, 268], [362, 268]], hip: [[165, 268], [207, 268]], knee: 418, ankle: 534, neck: [186, 104], rest: 0.60 },
  M: { h: 1.76, sh: [[140, 140], [232, 140]], el: [[72, 205], [300, 205]], tip: [[5, 269], [367, 269]], hip: [[162, 284], [210, 284]], knee: 424, ankle: 532, neck: [186, 106], rest: 0.68 },
};
const CLUBLEN = { DR: 1.12, W: 1.06, UT: 1.0, PT: 0.86 };

// ---------- 텍스처(아틀라스) ----------
const imgCache = new Map();
function loadImg(url) {
  if (!imgCache.has(url)) imgCache.set(url, new Promise((res, rej) => { const im = new Image(); im.onload = () => res(im); im.onerror = rej; im.src = url; }));
  return imgCache.get(url);
}
const hex = (c) => { const m = /^#?([0-9a-f]{6})$/i.exec(String(c || '')); const n = m ? parseInt(m[1], 16) : 0xffffff; return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; };
const atlasCache = new Map(); // key -> Promise<canvas|image>
export function atlasKey(spec) {
  if (spec.who !== 'player') return spec.who;
  const L = spec.look || {}, F = L.gender === 'F';
  const hat = L.capType === 'cap' ? '_cap' : L.capType === 'visor' ? '_visor' : '';
  return ['player', F ? 'f' : 'm', hat, L.shirt, L.pants, F ? L.hairF : L.hairM, L.skin, L.cap].join('|');
}
export function getAtlas(spec) {
  const key = atlasKey(spec);
  if (atlasCache.has(key)) return atlasCache.get(key);
  let p;
  if (spec.who !== 'player') p = loadImg(BASE + ADIR + 'at_' + spec.who + '.webp' + VER);
  else {
    const L = spec.look || {}, F = L.gender === 'F';
    const nm = 'player_' + (F ? 'f' : 'm') + (L.capType === 'cap' ? '_cap' : L.capType === 'visor' ? '_visor' : '');
    p = Promise.all([loadImg(BASE + ADIR + 'at_' + nm + '.webp' + VER), loadImg(BASE + 'lab_' + nm + '.png' + VER)]).then(([a, lb]) => {
      const c = document.createElement('canvas'); c.width = TW; c.height = TH; const g = c.getContext('2d', { willReadFrequently: true });
      g.imageSmoothingEnabled = false; g.drawImage(lb, 0, 0, TW, TH); const LB = g.getImageData(0, 0, TW, TH).data;
      g.clearRect(0, 0, TW, TH); g.imageSmoothingEnabled = true; g.drawImage(a, 0, 0, TW, TH); const id = g.getImageData(0, 0, TW, TH), D = id.data;
      const sh = hex(L.shirt || '#ffffff'), pt = hex(L.pants || '#ffffff'), hr = hex((F ? L.hairF : L.hairM) || (F ? '#7a5a4a' : '#2a2424')), cp = hex(L.cap || '#ffffff'), sk = hex(L.skin || '#fde2d2');
      let hs = 0, hn = 0;
      for (let i = 0; i < LB.length; i += 4) if (LB[i] > 100 && LB[i] < 140) { hs += D[i] * .3 + D[i + 1] * .59 + D[i + 2] * .11; hn++; }
      const hb = hn ? hs / hn : 90, hl = Math.max(38, hr[0] * .3 + hr[1] * .59 + hr[2] * .11);
      const hk = [hr[0] / hl, hr[1] / hl, hr[2] / hl];
      const mul = (i, c, lift) => { D[i] = Math.min(255, D[i] * c[0] / 255 + lift); D[i + 1] = Math.min(255, D[i + 1] * c[1] / 255 + lift); D[i + 2] = Math.min(255, D[i + 2] * c[2] / 255 + lift); };
      const dark = (c) => (c[0] + c[1] + c[2]) / 3 < 60 ? 14 : 0;
      for (let i = 0; i < LB.length; i += 4) {
        const l = Math.round(LB[i] / 40); if (!l || D[i + 3] < 8) continue;
        if (l === 1) mul(i, sh, dark(sh)); else if (l === 2) mul(i, pt, dark(pt)); else if (l === 5) mul(i, cp, dark(cp));
        else if (l === 3) { const lum = (D[i] * .3 + D[i + 1] * .59 + D[i + 2] * .11) / hb, v = Math.min(2.6, lum) * hl, hi = lum > 1.5 ? (lum - 1.5) * 50 : 0; D[i] = Math.min(255, hk[0] * v + hi); D[i + 1] = Math.min(255, hk[1] * v + hi); D[i + 2] = Math.min(255, hk[2] * v + hi); }
        else if (l === 4) { D[i] = Math.min(255, D[i] * sk[0] / 253); D[i + 1] = Math.min(255, D[i + 1] * sk[1] / 226); D[i + 2] = Math.min(255, D[i + 2] * sk[2] / 210); }
      }
      g.putImageData(id, 0, 0); return c;
    });
  }
  atlasCache.set(key, p); return p;
}
export function specInfo(spec) {
  const fem = spec.who === 'player' ? (spec.look || {}).gender === 'F' : FEM.has(spec.who);
  return { fem, rig: fem ? RIG.F : RIG.M };
}

// ---------- 그림에 두께를 입힌 입체 인형 ----------
// 정면 그림을 풍선처럼 부풀려 앞면을 만들고, 뒷모습 그림으로 뒷면을 덮는다 → 360도 어느 쪽에서 봐도 입체.
const FW = 372, FH = 577;
const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
const smooth = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const wrapPi = (a) => Math.atan2(Math.sin(a), Math.cos(a));
function atlasName(spec) { if (spec.who !== 'player') return 'at_' + spec.who; const L = spec.look || {}; return 'at_player_' + (L.gender === 'F' ? 'f' : 'm') + (L.capType === 'cap' ? '_cap' : L.capType === 'visor' ? '_visor' : ''); }
const depthCache = new Map();
function getDepth(spec) {
  const nm = atlasName(spec);
  if (!depthCache.has(nm)) depthCache.set(nm, loadImg(BASE + ADIR + nm + '.webp' + VER).then(im => {
    const c = document.createElement('canvas'); c.width = AW; c.height = AH; const g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(im, 0, 0, AW, AH);
    const A = g.getImageData(0, 0, AW, AH).data;
    const al = (n, px, py) => { const [x, y, w, h] = SL[n], [ox, oy] = AT[n]; px = Math.round(px - x); py = Math.round(py - y); return px < 0 || py < 0 || px >= w || py >= h ? 0 : A[((oy + py) * AW + ox + px) * 4 + 3]; };
    const comp = (names) => { const m = new Uint8Array(FW * FH); for (const n of names) { const [x, y, w, h] = SL[n], mir = n === 'back' || n === 'btop'; for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) if (al(n, x + i, y + j) > 110) m[(y + j) * FW + (mir ? FW - 1 - (x + i) : x + i)] = 1; } return m; };
    const dt = (m, FW = 372, FH = 577) => { // 윤곽선까지의 거리
      const d = new Float32Array(FW * FH), g2 = (x, y) => x < 0 || y < 0 || x >= FW || y >= FH ? 0 : d[y * FW + x];
      for (let i = 0; i < d.length; i++) d[i] = m[i] ? 1e4 : 0;
      for (let y = 0; y < FH; y++) for (let x = 0; x < FW; x++) { const k = y * FW + x; if (d[k]) d[k] = Math.min(d[k], g2(x - 1, y) + 1, g2(x, y - 1) + 1, g2(x - 1, y - 1) + 1.414, g2(x + 1, y - 1) + 1.414); }
      for (let y = FH - 1; y >= 0; y--) for (let x = FW - 1; x >= 0; x--) { const k = y * FW + x; if (d[k]) d[k] = Math.min(d[k], g2(x + 1, y) + 1, g2(x, y + 1) + 1, g2(x + 1, y + 1) + 1.414, g2(x - 1, y + 1) + 1.414); }
      return d;
    };
    const limbs = ['legL', 'legR', 'armL', 'armR'], nc = {};
    const near = (n) => { // 그림 밖의 점 → 가장 가까운 윤곽선 안쪽 점
      if (nc[n]) return nc[n]; const [x, y, w, h] = SL[n], px = new Int16Array(w * h).fill(-1), py = new Int16Array(w * h).fill(-1);
      for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) if (al(n, x + i, y + j) > 110) { px[j * w + i] = i; py[j * w + i] = j; }
      const t = (k, i, j, k2) => { const qx = px[k2]; if (qx < 0) return; const qy = py[k2]; if (px[k] >= 0 && (px[k] - i) ** 2 + (py[k] - j) ** 2 <= (qx - i) ** 2 + (qy - j) ** 2) return; px[k] = qx; py[k] = qy; };
      for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) { const k = j * w + i; if (i) t(k, i, j, k - 1); if (j) { t(k, i, j, k - w); if (i) t(k, i, j, k - w - 1); if (i < w - 1) t(k, i, j, k - w + 1); } }
      for (let j = h - 1; j >= 0; j--) for (let i = w - 1; i >= 0; i--) { const k = j * w + i; if (i < w - 1) t(k, i, j, k + 1); if (j < h - 1) { t(k, i, j, k + w); if (i < w - 1) t(k, i, j, k + w + 1); if (i) t(k, i, j, k + w - 1); } }
      return nc[n] = { px, py };
    };
    const oc = {}, own = (n) => { if (oc[n]) return oc[n]; const [x, y, w, h] = SL[n], m = new Uint8Array(w * h); for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) if (al(n, x + i, y + j) > 110) m[j * w + i] = 1; return oc[n] = dt(m, w, h); };
    // 옷자락(치마·셔츠 밑단)은 아래가 열린 통이 되도록, 몸통 두께를 잴 때만 밑단 아래를 이어 붙임
    const ext = (m, n) => { const [x, y, w, h] = SL[n], mir = n === 'back'; for (let i = 0; i < w; i++) { let j = h - 1; while (j > h * .55 && al(n, x + i, y + j) <= 110) j--; if (j <= h * .55) continue; const fx = mir ? FW - 1 - (x + i) : x + i; for (let q = 1; q <= 46 && y + j + q < FH; q++) m[(y + j + q) * FW + fx] = 1; } return m; };
    return { nm, al, near, own, TF: dt(ext(comp(['body', 'top', ...limbs]), 'body')), TB: dt(ext(comp(['back', ...limbs]), 'back')), F: dt(comp(['body', 'top', ...limbs])), B: dt(comp(['back', ...limbs])), top: dt(comp(['top'])), btop: dt(comp(['btop'])) };
  }));
  return depthCache.get(nm);
}
function zDepth(D, part, ix, iy, fem, front, cap = 1e3) { // cap: 가는 부분(손가락·머리카락 가닥)은 얇게
  const at = (m) => Math.max(0, m[clamp(iy | 0, 0, FH - 1) * FW + clamp(ix | 0, 0, FW - 1)] - 1);
  const prof = (d, R, Dm) => { const t = 1 - Math.min(d, R) / R; return Dm * Math.sqrt(1 - t * t); };
  const torso = () => prof(at(front ? D.TF : D.TB), 38, fem ? 24 + 22 * clamp((iy - 215) / 115, 0, 1) : 25);
  if (part === 'body') return Math.min(torso(), iy > 225 ? 1e3 : cap); // 밑단은 열린 통
  if (part === 'head') { const m = front ? D.top : D.btop, hd = Math.min(prof(at(m), 54, 48), cap); if (iy <= 98) return hd; const k = Math.min(1, (iy - 98) / 12); return hd * (1 - k) + (torso() + Math.min(prof(at(m), 14, front ? 6 : 9), cap)) * k; }
  if (part === 'arm') return Math.min(prof(at(D.F), 15, 14), cap);
  return Math.min(prof(at(D.F), 21, fem ? 17 : 19), cap);
}
const geoCache = new Map();
// part 조각의 앞면(texF)·뒷면(texB) 껍질. pred로 관절 구간만 골라냄.
// · 가장자리 점은 윤곽선에 딱 붙여서 앞·뒤 껍질이 빈틈없이 닫힘
// · 그림에 그려진 테두리 선은 옆면에 늘어나 보이지 않게 건너뛰고, 대신 어느 각도에서든 외곽에 먹선이 생기도록 법선(nrm)·먹선 세기(ink)를 넣음
function shell(D, fem, key, part, slice, texF, texB, pivot, pred, twf, inkf) {
  const ck = D.nm + '|' + key; if (geoCache.has(ck)) return geoCache.get(ck);
  const [x, y, w, h] = SL[slice], step = part === 'head' ? 5 : 6, nx = Math.ceil(w / step), ny = Math.ceil(h / step), NX = nx + 1;
  const pos = [], uv = [], sw = [], tw = [], nr = [], ik = [], idx = [];
  const add = (tex, front) => {
    if (!tex) return; const [ox, oy] = AT[tex], mir = tex === 'back' || tex === 'btop', base = pos.length / 3, NR = D.near(tex), OD = D.own(tex), lim = step * step * 2.6, sg = front ? 1 : -1;
    const od = (px, py) => OD[clamp(py | 0, 0, h - 1) * w + clamp(px | 0, 0, w - 1)], val = new Uint8Array(NX * (ny + 1)), edge = new Uint8Array(NX * (ny + 1)), eo = new Float32Array(NX * (ny + 1) * 2);
    for (let j = 0; j <= ny; j++) for (let i = 0; i <= nx; i++) {
      let ix = x + clamp(i * step, 1.5, w - 1.5), iy = y + clamp(j * step, 1.5, h - 1.5), lx = mir ? w - (ix - x) : ix - x, ly = iy - y, v = 1;
      if (D.al(tex, x + lx, y + ly) <= 110) { v = 0; const k = clamp(ly | 0, 0, h - 1) * w + clamp(lx | 0, 0, w - 1), qx = NR.px[k], qy = NR.py[k];
        if (qx >= 0) { lx = qx + .5; ly = qy + .5; ix = mir ? x + w - lx : x + lx; iy = y + ly; v = 2; } }
      // 안쪽으로 타고 올라가 이 부분의 굵기(dR)와, 테두리 선을 벗어난 지점(ux,uy)을 찾음
      let ax = lx, ay = ly, d0 = od(lx, ly), dR = d0, ux = lx, uy = ly, got = d0 >= 3, ex = 0, ey = 0;
      for (let it = 0; it < 9; it++) { const gx = od(ax + 1.5, ay) - od(ax - 1.5, ay), gy = od(ax, ay + 1.5) - od(ax, ay - 1.5), gl = Math.hypot(gx, gy); if (gl < .05) break; if (!it) { ex = (mir ? gx : -gx) / gl; ey = gy / gl; } ax += gx / gl * 1.4; ay += gy / gl * 1.4; const dd = od(ax, ay); if (dd > dR) dR = dd; if (!got && dd >= 3) { ux = ax; uy = ay; got = true; } }
      const th = v ? smooth(3, 7, dR) : 0, q = j * NX + i; val[q] = v; edge[q] = v && d0 < 2.2 && (ex || ey) ? 1 : 0; eo[q * 2] = ex; eo[q * 2 + 1] = ey;
      pos.push(ix - pivot[0], -(iy - pivot[1]), zDepth(D, part, ix, iy, fem, front, 1.25 * dR + .5) * sg);
      uv.push((ox + lx + (got ? (ux - lx) * th : 0)) / AW, 1 - (oy + ly + (got ? (uy - ly) * th : 0)) / AH);
      sw.push(part === 'head' ? clamp((iy - 104) / 90, 0, 1) : part === 'body' && fem ? -clamp((iy - 236) / 96, 0, 1) * .8 : 0); // 음수 = 치마
      tw.push(twf ? twf(iy) : 0); ik.push(th * (inkf ? inkf(ix, iy) : 1)); nr.push(0, 0, sg);
    }
    for (let j = 0; j <= ny; j++) for (let i = 0; i <= nx; i++) { // 법선: 이웃 점과의 기울기. 윤곽선 위의 점은 옆을 보게 눕힘
      const q = j * NX + i; if (!val[q]) continue; const k = base + q, P = (kk, c) => pos[kk * 3 + c];
      const L = i > 0 && val[q - 1] ? k - 1 : k, Rr = i < nx && val[q + 1] ? k + 1 : k, U = j > 0 && val[q - NX] ? k - NX : k, Dn = j < ny && val[q + NX] ? k + NX : k;
      const ux = P(Rr, 0) - P(L, 0), uy = P(Rr, 1) - P(L, 1), uz = P(Rr, 2) - P(L, 2), vx = P(Dn, 0) - P(U, 0), vy = P(Dn, 1) - P(U, 1), vz = P(Dn, 2) - P(U, 2);
      let nx2 = -(uy * vz - uz * vy), ny2 = -(uz * vx - ux * vz), nz2 = -(ux * vy - uy * vx); if (nz2 * sg < 0) { nx2 = -nx2; ny2 = -ny2; nz2 = -nz2; }
      if (edge[q]) { nx2 = eo[q * 2]; ny2 = eo[q * 2 + 1]; nz2 = .1 * sg; } const l = Math.hypot(nx2, ny2, nz2); if (l > 1e-4) { nr[k * 3] = nx2 / l; nr[k * 3 + 1] = ny2 / l; nr[k * 3 + 2] = nz2 / l; }
    }
    for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
      const cx = x + (i + .5) * step, cy = y + (j + .5) * step; if (pred && !pred(cx, cy)) continue;
      let any = 0; for (let q = 0; q < 9 && !any; q++) { const px = x + (i + (q % 3) / 2) * step, py = y + (j + ((q / 3) | 0) / 2) * step; if (D.al(tex, mir ? x + w - (px - x) : px, py) > 20) any = 1; }
      if (!any) continue;
      const a = base + j * NX + i, b2 = a + 1, c = a + NX, d = c + 1; if (front) idx.push(a, c, b2, b2, c, d); else idx.push(a, b2, c, b2, d, c); // 바깥에서 보면 항상 앞면
    }
  };
  add(texF, true); add(texB, false);
  // 쓰인 점만 남김 (폰 부담 줄이기)
  const map = new Int32Array(pos.length / 3).fill(-1), P = [], U = [], S = [], T = [], N = [], I = [];
  for (let q = 0; q < idx.length; q++) { const v = idx[q]; if (map[v] < 0) { map[v] = P.length / 3; P.push(pos[v * 3], pos[v * 3 + 1], pos[v * 3 + 2]); N.push(nr[v * 3], nr[v * 3 + 1], nr[v * 3 + 2]); U.push(uv[v * 2], uv[v * 2 + 1]); S.push(sw[v]); T.push(tw[v]); I.push(ik[v]); } idx[q] = map[v]; }
  const g = new THREE.BufferGeometry(), A = (n, arr, k) => g.setAttribute(n, new THREE.Float32BufferAttribute(arr, k));
  A('position', P, 3); A('uv', U, 2); A('sway', S, 1); A('tw', T, 1); A('nrm', N, 3); A('ink', I, 1); g.setIndex(idx);
  geoCache.set(ck, g); return g;
}
// 그림 조각 텍스처: 투명한 곳에 주변 색을 번지게 채워 가장자리에 흰 테가 끼지 않게 함
const texCache = new Map();
function getTex(spec) {
  const key = atlasKey(spec);
  if (!texCache.has(key)) texCache.set(key, getAtlas(spec).then(src => {
    const W = TW, H = TH, c = document.createElement('canvas'); c.width = W; c.height = H; const g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(src, 0, 0, W, H);
    const d = g.getImageData(0, 0, W, H).data, n = W * H, ok = new Uint8Array(n);
    for (let k = 0; k < n; k++) ok[k] = d[k * 4 + 3] > 40 ? 1 : 0;
    { // 윤곽 바깥쪽에 남은 밝은 배경색(흰 테)을 안쪽 선 색으로 덮음
      const RG = 2 * TS, dep = new Uint8Array(n), NB = [-1, 1, -W, W, -W - 1, -W + 1, W - 1, W + 1], lum = (k) => d[k * 4] * .3 + d[k * 4 + 1] * .59 + d[k * 4 + 2] * .11;
      for (let k = 0; k < n; k++) dep[k] = ok[k] ? RG + 1 : 0;
      for (let r = 1; r <= RG; r++) { const mk = []; for (let j = 1; j < H - 1; j++) for (let i = 1; i < W - 1; i++) { const k = j * W + i; if (dep[k] !== RG + 1) continue; for (let q = 0; q < 8; q++) if (dep[k + NB[q]] === r - 1) { mk.push(k); break; } } for (const k of mk) dep[k] = r; }
      for (let r = RG; r >= 1; r--) for (let j = 1; j < H - 1; j++) for (let i = 1; i < W - 1; i++) { const k = j * W + i; if (dep[k] !== r) continue; let b = -1, bl = 1e9; for (let q = 0; q < 8; q++) { const k2 = k + NB[q]; if (dep[k2] > r) { const l = lum(k2); if (l < bl) { bl = l; b = k2; } } } if (b >= 0 && lum(k) > bl + 10) { d[k * 4] = d[b * 4]; d[k * 4 + 1] = d[b * 4 + 1]; d[k * 4 + 2] = d[b * 4 + 2]; } }
    }
    { // 가장 가까운 그림 색을 바깥으로 번지게 함 (축소돼 보일 때 가장자리 색이 섞이지 않게)
      let fr = []; for (let j = 1; j < H - 1; j++) for (let i = 1; i < W - 1; i++) { const k = j * W + i; if (ok[k] && !(ok[k - 1] && ok[k + 1] && ok[k - W] && ok[k + W])) fr.push(k); }
      for (let r = 0; r < 10 * TS; r++) { const nx = []; for (const k of fr) { const i = k % W; for (const k2 of [i ? k - 1 : -1, i < W - 1 ? k + 1 : -1, k - W, k + W]) { if (k2 < 0 || k2 >= n || ok[k2]) continue; d[k2 * 4] = d[k * 4]; d[k2 * 4 + 1] = d[k * 4 + 1]; d[k2 * 4 + 2] = d[k * 4 + 2]; ok[k2] = 2; nx.push(k2); } } fr = nx; }
    }
    const out = new Uint8Array(n * 4); for (let j = 0; j < H; j++) out.set(d.subarray(j * W * 4, (j + 1) * W * 4), (H - 1 - j) * W * 4);
    const t = new THREE.DataTexture(out, W, H, THREE.RGBAFormat); t.colorSpace = THREE.SRGBColorSpace; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 8; t.needsUpdate = true; return t;
  }));
  return texCache.get(key);
}
// 두 마디 관절(어깨–팔꿈치–손) 풀이: 팔꿈치가 아래로 가는 해를 고름
function ik2(sx, sy, tx, ty, L1, L2) {
  let dx = tx - sx, dy = ty - sy; const dd = Math.hypot(dx, dy) || 1, d = clamp(dd, Math.abs(L1 - L2) + 1, L1 + L2 - .5);
  const base = Math.atan2(dy, dx), a = Math.acos(clamp((L1 * L1 + d * d - L2 * L2) / (2 * L1 * d), -1, 1));
  const A1 = Math.sin(base + a) < Math.sin(base - a) ? base + a : base - a;
  const ex = sx + Math.cos(A1) * L1, ey = sy + Math.sin(A1) * L1, px = sx + dx / dd * d, py = sy + dy / dd * d;
  return [A1, Math.atan2(py - ey, px - ex)];
}
const V3 = new THREE.Vector3(), DOWN = new THREE.Vector3(0, -1, 0);
export class Puppet {
  constructor(spec) {
    this.spec = spec; this.sig = atlasKey(spec);
    const { fem, rig } = specInfo(spec); this.fem = fem; this.rig = rig;
    const k = rig.h / 560; this.k = k;
    this.root = new THREE.Group(); this.fig = new THREE.Group(); this.fig.scale.setScalar(k); this.root.add(this.fig);
    this.uni = { uT: { value: 0 }, uSway: { value: 0 }, uTwist: { value: 0 }, uSit: { value: 0 } };
    // 공통 셰이더: 몸통 비틀림 + 머리카락·치마 흔들림. outline=true면 바깥으로 살짝 부풀린 뒤집힌 껍질 → 어느 각도에서든 고른 굵기의 먹선
    const sway = (m, outline) => { m.onBeforeCompile = (sh) => { sh.uniforms.uT = this.uni.uT; sh.uniforms.uSway = this.uni.uSway; sh.uniforms.uTwist = this.uni.uTwist; sh.uniforms.uSit = this.uni.uSit;
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute float sway; attribute float tw; attribute vec3 nrm; attribute float ink; uniform float uT; uniform float uSway; uniform float uTwist; uniform float uSit;')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\n float ta = tw * uTwist, tc = cos(ta), ts = sin(ta); transformed.xz = vec2(transformed.x * tc + transformed.z * ts, transformed.z * tc - transformed.x * ts);\n' + (outline ? ' transformed += vec3(nrm.x * tc + nrm.z * ts, nrm.y, nrm.z * tc - nrm.x * ts) * (2.1 * ink);\n' : '') + ' float sv = abs(sway); transformed.x += sv * (sin(uT * 2.6 + position.y * .03) * 2.2 + uSway * 9.0) * (1.0 - uSit);\n transformed.z += sv * sin(uT * 2.1 + position.x * .04) * 1.6 * (1.0 - uSit);\n { float sa = -1.22 * uSit * smoothstep(.06, .3, -sway); if (sa < 0.0) { float py = transformed.y - ' + (345 - rig.hip[0][1]).toFixed(1) + ', pz = transformed.z * (1.0 + .33 * sa), cs = cos(sa), sn = sin(sa); transformed.y = ' + (345 - rig.hip[0][1]).toFixed(1) + ' + py * cs - pz * sn; transformed.z = py * sn + pz * cs; } }');
      sh.fragmentShader = sh.fragmentShader.replace('#include <map_fragment>', '#include <map_fragment>\n' + (outline ? ' diffuseColor.rgb = vec3(.20, .14, .17);' : ' if (!gl_FrontFacing) diffuseColor.rgb *= .5;')); }; return m; };
    this.mat = sway(new THREE.MeshBasicMaterial({ transparent: false, alphaTest: 0.5, alphaToCoverage: true, side: THREE.DoubleSide, toneMapped: false }));
    this.omat = sway(new THREE.MeshBasicMaterial({ transparent: false, alphaTest: 0.5, alphaToCoverage: true, side: THREE.BackSide, toneMapped: false }), true);
    this.dmat = sway(new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, alphaTest: 0.5, side: THREE.DoubleSide }));
    this.ready = false; this.fig.visible = false;
    const FY = 572;
    const grp = (pivot, parentPivot, z = 0) => { const g = new THREE.Group(), pp = parentPivot || [186, FY]; g.position.set(pivot[0] - pp[0], pp[1] - pivot[1], z); g.userData.base = g.position.clone(); g.userData.pv = pivot; return g; };
    this.body = new THREE.Group(); this.fig.add(this.body);
    const kn = rig.knee, an = rig.ankle;
    // 다리: 허벅지(골반) → 정강이(무릎) → 발(발목)
    this.legs = [0, 1].map(i => { const hip = rig.hip[i], th = grp(hip), sh = grp([hip[0], kn], hip), ft = grp([hip[0], an], [hip[0], kn]); th.add(sh); sh.add(ft); this.fig.add(th); return { th, sh, ft, len1: kn - hip[1], len: FY - hip[1] }; });
    this.torso = grp([186, 345]); this.body.add(this.torso);
    this.chest = new THREE.Group(); this.body.add(this.chest); // 가슴: 골반과 따로 돌아감(몸통 비틀림)
    // 팔: 위팔(어깨) → 아래팔(팔꿈치) → 손(손목)
    this.arms = [0, 1].map(i => {
      const S = rig.sh[i], E = rig.el[i], T = rig.tip[i], ax = T[0] - S[0], ay = T[1] - S[1], al = Math.hypot(ax, ay), nx = ax / al, ny = ay / al;
      const Wp = [S[0] + ax * .84, S[1] + ay * .84], G = [S[0] + ax * .94, S[1] + ay * .94], tE = Math.hypot(E[0] - S[0], E[1] - S[1]);
      const up = grp(S, null, 9), fo = grp(E, S), hd = grp(Wp, E); up.add(fo); fo.add(hd); this.chest.add(up);
      return { up, fo, hd, S, nx, ny, tE, tW: al * .84, a0: Math.atan2(-ay, ax), bx: new THREE.Vector3(-ny, -nx, 0), L1: tE, L2: Math.hypot(G[0] - E[0], G[1] - E[1]), sx: S[0] - 186, sy: FY - S[1] };
    });
    this.head = grp(rig.neck); this.chest.add(this.head);
    // 골프채: 손에서 공까지 실제 길이·기울기로 뻗는 입체 막대
    this.club = new THREE.Group(); this.club.visible = false;
    const cm = (c) => new THREE.MeshBasicMaterial({ color: c, toneMapped: false });
    const shaft = new THREE.Mesh(new THREE.CylinderGeometry(1.5, 2.2, 300, 6), cm(0x9aa2ac)); shaft.position.y = -150; this.club.add(shaft);
    const grip = new THREE.Mesh(new THREE.CylinderGeometry(3.2, 2.8, 72, 6), cm(0x24242a)); grip.position.y = -30; this.club.add(grip);
    this.clubHead = new THREE.Mesh(new THREE.BoxGeometry(26, 13, 10), cm(0x30343c)); this.clubHead.position.set(9, -302, 0); this.club.add(this.clubHead);
    this.chest.add(this.club);
    this.yaw = 0; this.ph = Math.random() * 6; this.amt = 0; this.bt = 2 + Math.random() * 3; this.sw = 0; this.swT = null; this.swMode = 'addr'; this.sitK = 0; this.t = Math.random() * 10; this.lastX = null; this.vx = 0; this.hs = 0; this.hv = 0; this.lastTurn = 0;
    this.joints = [this.body, this.chest, this.head, this.club, ...this.arms.flatMap(A => [A.up, A.fo, A.hd]), ...this.legs.flatMap(L => [L.th, L.sh, L.ft])];
    this.setClub('7I');
    Promise.all([getTex(spec), getDepth(spec)]).then(([t, D]) => {
      this.mat.map = t; this.dmat.map = t; this.omat.map = t; this.mat.needsUpdate = true; this.dmat.needsUpdate = true; this.omat.needsUpdate = true;
      const put = (g, key, part, slice, tF, tB, pred, twf, inkf) => { const m = new THREE.Mesh(shell(D, fem, key, part, slice, tF, tB, g.userData.pv, pred, twf, inkf), this.mat); m.castShadow = true; m.customDepthMaterial = this.dmat; m.frustumCulled = false; g.add(m); if (key !== 'blink') { const o = new THREE.Mesh(m.geometry, this.omat); o.frustumCulled = false; g.add(o); } return m; };
      const hy = rig.hip[0][1]; put(this.torso, 'torso', 'body', 'body', 'body', 'back', null, (iy) => smooth(hy - 4, hy - 92, iy));
      put(this.head, 'head', 'head', 'top', 'top', 'btop');
      this.blinkM = put(this.head, 'blink', 'head', 'top', 'blink', null, (cx, cy) => cy > 40 && cy < 100 && Math.abs(cx - 186) < 44); this.blinkM.position.z = .7; this.blinkM.visible = false;
      // 관절 조각: 서로 겹치는 끝에서는 먹선을 가늘게 줄여 이음새가 검게 비치지 않게 함
      this.arms.forEach((A, i) => { const nm = i ? 'armR' : 'armL', tt = (cx, cy) => (cx - A.S[0]) * A.nx + (cy - A.S[1]) * A.ny;
        put(A.up, nm + 'u', 'arm', nm, nm, nm, (cx, cy) => { const t2 = tt(cx, cy); return t2 > -14 && t2 < A.tE + 8; }, null, (cx, cy) => { const t2 = tt(cx, cy); return smooth(4, 20, t2) * smooth(A.tE + 8, A.tE + 1, t2); });
        put(A.fo, nm + 'f', 'arm', nm, nm, nm, (cx, cy) => { const t2 = tt(cx, cy); return t2 >= A.tE - 8 && t2 < A.tW + 6; }, null, (cx, cy) => { const t2 = tt(cx, cy); return smooth(A.tE - 8, A.tE - 1, t2) * smooth(A.tW + 6, A.tW + 1, t2); });
        put(A.hd, nm + 'h', 'arm', nm, nm, nm, (cx, cy) => tt(cx, cy) >= A.tW - 6, null, (cx, cy) => smooth(A.tW - 6, A.tW - 1, tt(cx, cy))); });
      this.legs.forEach((Lg, i) => { const nm = i ? 'legR' : 'legL';
        put(Lg.th, nm + 't', 'leg', nm, nm, nm, (cx, cy) => cy < kn + 9, null, (cx, cy) => smooth(248, 262, cy) * smooth(kn + 9, kn + 1, cy));
        put(Lg.sh, nm + 's', 'leg', nm, nm, nm, (cx, cy) => cy >= kn - 9 && cy < an + 6, null, (cx, cy) => smooth(kn - 9, kn - 1, cy) * smooth(an + 6, an + 1, cy));
        put(Lg.ft, nm + 'f', 'leg', nm, nm, nm, (cx, cy) => cy >= an - 6, null, (cx, cy) => smooth(an - 6, an - 1, cy)); });
      this.ready = true; this.fig.visible = true;
    }).catch((e) => console.warn('puppet', e));
  }
  // 채 길이에 따라 공과의 거리(몸 앞쪽)를 정함
  setClub(id) {
    if (this.clubId === id) return; this.clubId = id;
    const Lm = CLUBLEN[id] || 0.95, L = Lm / this.k, hy = 258; this.clubL = L;
    const f = Math.sqrt(Math.max(L * L - hy * hy, 60 * 60)); this.reach = f * this.k;
    this.c0 = new THREE.Vector3(0, -hy, f).normalize();
    this.club.scale.setScalar(L / 302);
  }
  // 스윙 제어. sw: -1 백스윙 톱 … 0 어드레스·임팩트 … +1 피니시
  address() { this.swT = null; this.swMode = 'addr'; }
  backswing(p) { this.swT = null; this.swMode = 'back'; this.swP = clamp(p, 0, 1); }
  strike() { this.swMode = 'down'; this.swT = 0; this.swFrom = this.sw; }
  finish() { if (this.swMode !== 'down') { this.swMode = 'down'; this.swT = 9; this.swFrom = 0; } }
  update(dt, st, cam) {
    st = st || {}; this.t += dt; this.uni.uT.value = this.t;
    const golf = !!st.golf, rig = this.rig, K = (r) => Math.min(1, dt * r);
    if (st.faceYaw != null) this.root.rotation.y = st.faceYaw;
    else if (cam) { const p = this.root.position; this.root.rotation.y = Math.atan2(cam.position.x - p.x, cam.position.z - p.z); }
    // 몸 방향: 옆으로 걸으면 옆모습, 멀어지면 뒷모습까지 실제로 돌아섬
    const yawT = st.yaw != null ? st.yaw : golf ? 0 : st.back ? Math.PI * (this.yaw < -.05 ? -1 : 1) : (st.dir || 0) * (st.mv ? 1.18 : 0.32);
    this.yaw += (yawT - this.yaw) * K(6); this.fig.rotation.y = this.yaw;
    // 머리카락·치마 흔들림: 옆으로 움직이는 속도를 따라감
    const px = this.root.position.x, v = this.lastX == null || dt <= 0 ? 0 : clamp((px - this.lastX) / dt, -3, 3); this.lastX = px;
    this.vx += (v - this.vx) * K(5);
    this.amt += ((st.mv ? 1 : 0) - this.amt) * K(8); if (st.mv) this.ph += dt * 9.5;
    const a = this.amt, s = Math.sin(this.ph), c = Math.cos(this.ph);
    const breathe = Math.sin(this.t * 1.7) * 1.2;
    this.sitK += ((st.sit ? 1 : 0) - this.sitK) * K(7);
    this.uni.uSit.value = this.sitK;
    const sit = this.sitK, SA = 1.38 * sit, drop = this.legs[0].len1 * (1 - Math.cos(SA));
    const bob = Math.abs(c) * 6 * a;
    this.bt -= dt; if (this.bt < -0.13) this.bt = 2.2 + Math.random() * 3.5;
    if (this.blinkM) this.blinkM.visible = this.bt < 0;
    let spin = this.yaw, headYaw = -this.yaw * (Math.abs(this.yaw) < 1.6 ? .22 : 0), headTilt = Math.sin(this.t * .9) * .02 + s * .015 * a, headNod = 0;
    if (golf) {
      // ===== 골프 스윙 (목표는 인형의 왼쪽) =====
      const putt = !!st.putt;
      if (this.swMode === 'down') {
        this.swT += dt; const T = putt ? .7 : .85, u = Math.min(1, this.swT / T), e = u * u * (3 - 2 * u);
        this.sw = this.swFrom + (1 - this.swFrom) * e + (u >= 1 ? Math.sin((this.swT - T) * 5) * .018 * Math.exp(-(this.swT - T) * 2.5) : 0);
      } else { const tgt = this.swMode === 'back' ? -(1 - Math.pow(1 - this.swP, 1.6)) : 0; this.sw += (tgt - this.sw) * K(9); }
      const w = putt ? clamp(this.sw, -.45, .45) : this.sw, ub = Math.max(0, -w), uf = Math.max(0, w), D = Math.PI / 180;
      let th, r, phi, turn;
      if (putt) { th = (-90 + w * 42) * D; r = 152; phi = -w * 1.15; turn = w * .12; }
      else if (w < 0) { th = (-90 - 133.5 * ub) * D; r = 152 * (1 - .14 * ub); phi = 265 * D * Math.pow(ub, .8); turn = -.95 * smooth(0, 1, ub); }
      else { th = (-90 + 137 * uf) * D; r = 152 * (1 - .18 * uf); phi = -250 * D * Math.pow(uf, .85); turn = 1.0 * smooth(0, .85, uf); }
      const gx = Math.cos(th) * r + 6 * (1 - ub) * (1 - uf), gy = 410 + Math.sin(th) * r;
      const shift = putt ? 0 : -10 * ub + 24 * smooth(0, .7, uf), lift = putt ? -2 : -4 + 8 * uf;
      const hipT = turn * (putt ? .3 : .45); spin = turn; // 골반은 절반쯤, 어깨는 끝까지 → 몸통이 꼬임
      this.body.position.set(shift, lift + breathe * .3, 0); this.body.rotation.set(0, hipT, putt ? 0 : .03 * ub - .03 * uf);
      this.chest.rotation.y = turn - hipT; this.uni.uTwist.value = turn - hipT;
      headYaw = -turn * .85 * (1 - smooth(.3, .75, uf)); headTilt = putt ? 0 : .05 * ub; headNod = .16 * (1 - smooth(.35, .8, uf));
      const c0 = this.c0, dir = V3.set(-Math.sin(phi), c0.y * Math.cos(phi), c0.z * Math.cos(phi)).normalize(), ac = Math.atan2(dir.y, dir.x);
      for (const A of this.arms) { const [A1, A2] = ik2(A.sx, A.sy, gx, gy, A.L1, A.L2); A.up.position.z = 22; A.up.rotation.set(0, 0, A1 - A.a0); A.fo.rotation.set(0, 0, A2 - A1); A.hd.rotation.set(0, 0, clamp(wrapPi(ac - A2), -.7, .7) * .7); }
      this.club.visible = true; this.club.position.set(gx, gy, 26);
      this.club.quaternion.setFromUnitVectors(DOWN, dir);
      this.clubHead.scale.set(putt ? .8 : st.wood ? 1.3 : 1, st.wood ? 1.5 : 1, st.wood ? 2 : 1);
      const kF = putt ? 0 : smooth(.3, .9, uf), hs = shift * .85;
      this.legs.forEach((Lg, i) => {
        const b = Lg.th.userData.base; Lg.th.position.set(b.x + hs, b.y + lift * .6, b.z);
        const lean = -Math.asin(clamp(hs / Lg.len, -.5, .5));
        if (i === 0) { Lg.th.rotation.set(0, hipT * .5, lean + .30 * kF); Lg.sh.rotation.set(.5 * kF, 0, -.5 * kF); Lg.ft.rotation.set(.75 * kF, 0, -(lean - .2 * kF)); }
        else { Lg.th.rotation.set(0, hipT * .35, lean - .10 * ub); Lg.sh.rotation.set(0, 0, .16 * ub); Lg.ft.rotation.set(0, 0, -(lean + .06 * ub)); }
      });
    } else {
      // ===== 걷기·서기·앉기 =====
      this.club.visible = false;
      const idle = 1 - a, swayB = Math.sin(this.t * .8) * 1.5 * idle * (1 - sit);
      this.body.position.set(swayB, bob - drop + breathe * .4 * idle, 0);
      const tws = s * a * (1 - sit); // 걸을 때 어깨와 골반이 반대로 살짝 돌아감
      this.body.rotation.set(.04 * a, tws * .07, -swayB * .004 + c * .012 * a); this.chest.rotation.y = -tws * .2; this.uni.uTwist.value = -tws * .2;
      this.legs.forEach((Lg, i) => {
        const ph = i ? -s : s, bend = Math.max(0, i ? -c : c) * .8 * a, b = Lg.th.userData.base;
        Lg.th.position.set(b.x, b.y + bob * .35 - drop, b.z);
        const tx = -ph * (this.fem ? .3 : .36) * a * (1 - sit) - SA, sx = bend * (1 - sit) + SA;
        Lg.th.rotation.set(tx, 0, 0); Lg.sh.rotation.set(sx, 0, 0); Lg.ft.rotation.set(-(tx + sx) * .7, 0, 0);
      });
      let aL = rig.rest, aR = -rig.rest;
      const ax = s * (this.fem ? .36 : .44) * a * (1 - sit);
      aL -= sit * .10; aR += sit * .10;
      const fb = [.18 + Math.max(0, -s) * .4 * a + .8 * sit, .18 + Math.max(0, s) * .4 * a + .8 * sit];
      const A0 = this.arms[0], A1 = this.arms[1];
      A0.up.position.z = A1.up.position.z = 9;
      if (st.wave) aR = 1.5 + Math.sin(this.t * 9) * .25;
      A0.up.rotation.set(ax - .3 * sit, 0, aL); A0.fo.quaternion.setFromAxisAngle(A0.bx, fb[0]); A0.hd.quaternion.setFromAxisAngle(A0.bx, .12);
      if (st.cup) { A1.up.rotation.set(-.55, 0, -rig.rest + .1); A1.fo.quaternion.setFromAxisAngle(A1.bx, 1.25); A1.hd.rotation.set(0, 0, 0); }
      else { A1.up.rotation.set(-ax - .3 * sit, 0, aR); A1.fo.quaternion.setFromAxisAngle(A1.bx, st.wave ? 0 : fb[1]); A1.hd.quaternion.setFromAxisAngle(A1.bx, .12); }
    }
    this.head.rotation.set(headNod, headYaw, headTilt); this.head.position.y = this.head.userData.base.y + breathe * .5;
    // 모든 관절을 목표 자세로 부드럽게 따라가게 함 → 서기·걷기·앉기·스윙 사이가 끊기지 않고 이어짐
    const kf = 1 - Math.exp(-dt * (golf && this.swMode === 'down' ? 70 : 20));
    for (const j of this.joints) { const u = j.userData; if (!u.q) { u.q = j.quaternion.clone(); u.p = j.position.clone(); continue; } u.q.slerp(j.quaternion, kf); j.quaternion.copy(u.q); u.p.lerp(j.position, kf); j.position.copy(u.p); }
    // 머리카락·치마: 몸이 움직이거나 돌면 한 박자 늦게 따라오다 출렁이며 멈춤
    const sv = dt > 0 ? clamp(wrapPi(spin - this.lastTurn) / dt, -8, 8) : 0; this.lastTurn = spin;
    const tg = clamp(-this.vx * Math.cos(this.yaw) * .5 - sv * .16, -1.3, 1.3), h = Math.min(dt, .033);
    this.hv += ((tg - this.hs) * 70 - this.hv * 9) * h; this.hs += this.hv * h; this.uni.uSway.value = this.hs;
    this.fig.visible = this.ready;
  }
}

// ---------- 2D(캔버스)로 같은 인형 그리기: 미리보기용 ----------
export function drawPuppet2D(g, src, spec, x, y, height, t, opt = {}) {
  const { fem, rig } = specInfo(spec), k = height / 560;
  const part = (name, pivot, rot = 0, sy = 1) => {
    const [sx, sy0, w, h] = SL[name], [ox, oy] = AT[name];
    g.save(); g.translate(x + (pivot[0] - 186) * k, y + (pivot[1] - 572) * k); g.rotate(-rot); g.scale(k, k * sy);
    g.drawImage(src, ox * TS, oy * TS, w * TS, h * TS, sx - pivot[0], sy0 - pivot[1], w, h); g.restore();
  };
  const br = Math.sin(t * 1.7) * 1.2 * k, blink = (t % 3.7) < 0.13;
  part('legL', rig.hip[0]); part('legR', rig.hip[1]);
  g.save(); g.translate(0, -br * .4);
  part(opt.back ? 'back' : 'body', [186, 345]);
  part('armL', rig.sh[0], rig.rest + (opt.wave ? 0 : Math.sin(t * 1.3) * .02)); part('armR', rig.sh[1], opt.wave ? 1.5 + Math.sin(t * 9) * .25 : -rig.rest);
  g.translate(0, -br * .5);
  part(opt.back ? 'btop' : blink ? 'blink' : 'top', rig.neck, Math.sin(t * .9) * .02);
  g.restore();
}
