// 건백이 2 — 일러스트 그림을 그대로 오려 만든 종이인형(컷아웃) 캐릭터
import * as THREE from 'three';

const AW = 984, AH = 566;
const SL = { body: [80, 0, 212, 345], back: [80, 0, 212, 345], legL: [108, 240, 80, 337], legR: [184, 240, 80, 337], top: [80, 0, 212, 215], blink: [80, 0, 212, 215], btop: [80, 0, 212, 215], armL: [0, 100, 165, 185], armR: [207, 100, 165, 185] };
const AT = { body: [0, 0], back: [216, 0], legL: [432, 0], legR: [516, 0], top: [0, 349], blink: [216, 349], btop: [432, 349], armL: [648, 349], armR: [817, 349] };
const FEM = new Set(['seoa', 'harin', 'mimi', 'sujin', 'hana', 'player_f']);
const BASE = new URL('./chars/', import.meta.url).href;
const VER = '?v=3';
// 관절 위치(그림 좌표 px): 어깨·팔꿈치·손, 골반·무릎
const RIG = {
  F: { h: 1.62, sh: [[146, 138], [226, 138]], el: [[78, 203], [294, 203]], hand: [[18, 260], [354, 260]], hip: [[165, 268], [207, 268]], knee: 418, neck: [186, 104], rest: 0.70 },
  M: { h: 1.76, sh: [[140, 140], [232, 140]], el: [[72, 205], [300, 205]], hand: [[13, 261], [359, 261]], hip: [[162, 284], [210, 284]], knee: 424, neck: [186, 106], rest: 0.72 },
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
  if (spec.who !== 'player') p = loadImg(BASE + 'at_' + spec.who + '.webp' + VER);
  else {
    const L = spec.look || {}, F = L.gender === 'F';
    const nm = 'player_' + (F ? 'f' : 'm') + (L.capType === 'cap' ? '_cap' : L.capType === 'visor' ? '_visor' : '');
    p = Promise.all([loadImg(BASE + 'at_' + nm + '.webp' + VER), loadImg(BASE + 'lab_' + nm + '.png' + VER)]).then(([a, lb]) => {
      const c = document.createElement('canvas'); c.width = AW; c.height = AH; const g = c.getContext('2d', { willReadFrequently: true });
      g.drawImage(lb, 0, 0); const LB = g.getImageData(0, 0, AW, AH).data;
      g.clearRect(0, 0, AW, AH); g.drawImage(a, 0, 0); const id = g.getImageData(0, 0, AW, AH), D = id.data;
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

// ---------- 3D 종이인형 ----------
// 앞모습 그림 한 장에 두께(깊이)를 입혀서, 몸을 돌리면 얼굴·몸이 입체처럼 돌아가 보이게 한다
function bulge(name, ix, iy, fem) {
  const tor = (y) => { const D = fem ? 16 + 14 * Math.min(1, Math.max(0, (y - 215) / 115)) : 16, u = (ix - 186) / 80; return Math.max(0, D * (1 - u * u)); };
  if (name === 'body' || name === 'back') return tor(iy);
  if (name === 'top' || name === 'blink' || name === 'btop') {
    const dx = (ix - 186) / 64, dy = (iy - 62) / 78, r = dx * dx + dy * dy, dome = r < 1 ? 30 * (1 - r) : 0;
    const drape = iy > 96 ? (tor(iy) + 2) * Math.min(1, (iy - 96) / 14) : 0; // 어깨 위로 내려온 머리카락은 몸 표면을 따라감
    return Math.max(dome, drape);
  }
  if (name === 'legL' || name === 'legR') { const cx = name === 'legL' ? (fem ? 164 : 160) : (fem ? 208 : 212), u = (ix - cx) / 26; return Math.max(0, 7 * (1 - u * u)); }
  return 0;
}
function partGeo(name, pivot, fem) {
  const [x, y, w, h] = SL[name], [ox, oy] = AT[name];
  const g = new THREE.PlaneGeometry(w, h, 14, 18);
  g.translate(x + w / 2 - pivot[0], -(y + h / 2 - pivot[1]), 0);
  const uv = g.attributes.uv, pos = g.attributes.position;
  const u0 = ox / AW, u1 = (ox + w) / AW, v1 = 1 - oy / AH, v0 = 1 - (oy + h) / AH;
  for (let i = 0; i < uv.count; i++) {
    uv.setXY(i, u0 + uv.getX(i) * (u1 - u0), v0 + uv.getY(i) * (v1 - v0));
    pos.setZ(i, bulge(name, pos.getX(i) + pivot[0], pivot[1] - pos.getY(i), fem));
  }
  return g;
}
// 관절 조각: 그림 조각(직사각형)을 관절선에서 잘라낸 다각형. n·p <= c 쪽만 남김.
function cutGeo(name, pivot, ...cuts) {
  const [x, y, w, h] = SL[name], [ox, oy] = AT[name];
  const I = 2.5; let poly = [[x + I, y + I], [x + w - I, y + I], [x + w - I, y + h - I], [x + I, y + h - I]];
  for (let q = 0; q < cuts.length; q += 3) {
    const nx = cuts[q], ny = cuts[q + 1], c = cuts[q + 2], o = [], f = (p) => nx * p[0] + ny * p[1] - c;
    for (let i = 0; i < poly.length; i++) {
      const a = poly[i], b = poly[(i + 1) % poly.length], fa = f(a), fb = f(b);
      if (fa <= 0) o.push(a);
      if ((fa < 0 && fb > 0) || (fa > 0 && fb < 0)) { const t = fa / (fa - fb); o.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]); }
    }
    poly = o;
  }
  const out = poly;
  const pos = [], uv = [], idx = [];
  out.forEach(([ix, iy]) => { pos.push(ix - pivot[0], -(iy - pivot[1]), 0); uv.push((ox + ix - x) / AW, 1 - (oy + iy - y) / AH); });
  for (let i = 1; i < out.length - 1; i++) idx.push(0, i + 1, i);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx);
  return g;
}
const QY = new THREE.Quaternion(), YA = new THREE.Vector3(0, 1, 0);
const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
const smooth = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
// 두 마디 관절(어깨–팔꿈치–손) 풀이: 팔꿈치가 아래로 가는 해를 고름
function ik2(sx, sy, tx, ty, L1, L2) {
  let dx = tx - sx, dy = ty - sy; const dd = Math.hypot(dx, dy) || 1, d = clamp(dd, Math.abs(L1 - L2) + 1, L1 + L2 - .5);
  const base = Math.atan2(dy, dx), a = Math.acos(clamp((L1 * L1 + d * d - L2 * L2) / (2 * L1 * d), -1, 1));
  const A1 = Math.sin(base + a) < Math.sin(base - a) ? base + a : base - a;
  const ex = sx + Math.cos(A1) * L1, ey = sy + Math.sin(A1) * L1, px = sx + dx / dd * d, py = sy + dy / dd * d;
  return [A1, Math.atan2(py - ey, px - ex)];
}
export class Puppet {
  constructor(spec) {
    this.spec = spec; this.sig = atlasKey(spec);
    const { fem, rig } = specInfo(spec); this.fem = fem; this.rig = rig;
    const k = rig.h / 560; this.k = k;
    this.root = new THREE.Group(); this.fig = new THREE.Group(); this.fig.scale.setScalar(k); this.root.add(this.fig);
    this.mat = new THREE.MeshBasicMaterial({ transparent: false, alphaTest: 0.5, side: THREE.DoubleSide, toneMapped: false });
    this.mat.alphaToCoverage = true;
    this.dmat = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, alphaTest: 0.5, side: THREE.DoubleSide });
    this.ready = false; this.fig.visible = false;
    getAtlas(spec).then(src => {
      const t = src instanceof HTMLCanvasElement ? new THREE.CanvasTexture(src) : new THREE.Texture(src);
      t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; t.needsUpdate = true; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter;
      this.mat.map = t; this.dmat.map = t; this.mat.needsUpdate = true; this.dmat.needsUpdate = true; this.ready = true; this.fig.visible = true;
    }).catch(() => {});
    const FY = 572;
    const grp = (pivot, z, geo, parentPivot) => {
      const g = new THREE.Group(); const pp = parentPivot || [186, FY];
      g.position.set(pivot[0] - pp[0], pp[1] - pivot[1], z);
      if (geo) { const m = new THREE.Mesh(geo, this.mat); m.castShadow = true; m.customDepthMaterial = this.dmat; g.add(m); }
      g.userData.base = g.position.clone(); return g;
    };
    const mk = (name, pivot, z) => grp(pivot, z, partGeo(name, pivot, fem));
    this.body = new THREE.Group(); this.fig.add(this.body);
    // 다리: 허벅지(골반 관절) → 정강이·발(무릎 관절)
    const kn = rig.knee;
    this.legs = [0, 1].map(i => {
      const nm = i ? 'legR' : 'legL', hip = rig.hip[i], knee = [hip[0], kn];
      const th = grp(hip, i * .3, cutGeo(nm, hip, 0, 1, kn + 9));
      const sh = grp(knee, .15, cutGeo(nm, knee, 0, -1, -(kn - 9)), hip); th.add(sh);
      this.fig.add(th); return { th, sh, len1: kn - hip[1], len: FY - hip[1] };
    });
    this.torso = mk('body', [186, 345], 1.4); this.torsoB = mk('back', [186, 345], 1.4); this.body.add(this.torso, this.torsoB);
    // 팔: 위팔(어깨 관절) → 아래팔·손(팔꿈치 관절)
    this.arms = [0, 1].map(i => {
      const nm = i ? 'armR' : 'armL', S = rig.sh[i], E = rig.el[i], Hd = rig.hand[i];
      const ax = E[0] - S[0], ay = E[1] - S[1], al = Math.hypot(ax, ay), nx = ax / al, ny = ay / al, cE = nx * E[0] + ny * E[1];
      const up = grp(S, 18 + i * .3, cutGeo(nm, S, nx, ny, cE + 9, -nx, -ny, -(nx * S[0] + ny * S[1] - 13)));
      const fo = grp(E, .15, cutGeo(nm, E, -nx, -ny, -(cE - 9)), S); up.add(fo);
      this.body.add(up);
      return { up, fo, a0: Math.atan2(-ay, ax), bx: new THREE.Vector3(-ny, -nx, 0), L1: al, L2: Math.hypot(Hd[0] - E[0], Hd[1] - E[1]), sx: S[0] - 186, sy: FY - S[1] };
    });
    this.head = mk('top', rig.neck, 4.1); this.headBl = mk('blink', rig.neck, 4.1); this.headB = mk('btop', rig.neck, 4.5); this.body.add(this.head, this.headBl, this.headB);
    // 골프채 (라운드에서만): 손에서 공까지 실제 길이·기울기로 뻗는 입체 막대
    this.club = new THREE.Group(); this.club.visible = false;
    const cm = (c) => new THREE.MeshBasicMaterial({ color: c, toneMapped: false });
    const shaft = new THREE.Mesh(new THREE.CylinderGeometry(1.5, 2.2, 300, 6), cm(0x9aa2ac)); shaft.position.y = -150; this.club.add(shaft);
    const grip = new THREE.Mesh(new THREE.CylinderGeometry(3.2, 2.8, 72, 6), cm(0x24242a)); grip.position.y = -30; this.club.add(grip);
    this.clubHead = new THREE.Mesh(new THREE.BoxGeometry(26, 13, 10), cm(0x30343c)); this.clubHead.position.set(9, -302, 0); this.club.add(this.clubHead);
    this.body.add(this.club);
    this.yaw = 0; this.ph = Math.random() * 6; this.amt = 0; this.bt = 2 + Math.random() * 3; this.sw = 0; this.swT = null; this.swMode = 'addr'; this.sitK = 0; this.t = Math.random() * 10;
    this.setClub('7I');
  }
  // 채 길이에 따라 공과의 거리(몸 앞쪽)를 정함
  setClub(id) {
    if (this.clubId === id) return; this.clubId = id;
    const Lm = CLUBLEN[id] || 0.95, L = Lm / this.k, hy = 258; this.clubL = L;
    const f = Math.sqrt(Math.max(L * L - hy * hy, 60 * 60)); this.reach = f * this.k;
    this.c0 = new THREE.Vector3(0, -hy, f).normalize();
    this.club.scale.setScalar(L / 302);
  }
  // 스윙 제어 (라운드). sw: -1 백스윙 톱 … 0 어드레스·임팩트 … +1 피니시
  address() { this.swT = null; this.swMode = 'addr'; }
  backswing(p) { this.swT = null; this.swMode = 'back'; this.swP = clamp(p, 0, 1); }
  strike() { this.swMode = 'down'; this.swT = 0; this.swFrom = this.sw; }
  finish() { if (this.swMode !== 'down') { this.swMode = 'down'; this.swT = 9; this.swFrom = 0; } }
  update(dt, st, cam) {
    st = st || {}; this.t += dt;
    const golf = !!st.golf, back = !!st.back && !golf, rig = this.rig;
    if (st.faceYaw != null) this.root.rotation.y = st.faceYaw;
    else if (cam) { const p = this.root.position; this.root.rotation.y = Math.atan2(cam.position.x - p.x, cam.position.z - p.z); }
    // 몸 돌리기: 옆으로 걸으면 가는 쪽으로 비스듬히(3/4) 돌아섬
    const yawT = st.yaw != null ? st.yaw : (golf || back) ? 0 : (st.dir || 0) * (st.mv ? 0.66 : 0.22);
    this.yaw += (yawT - this.yaw) * Math.min(1, dt * 7); this.fig.rotation.y = this.yaw;
    this.amt += ((st.mv ? 1 : 0) - this.amt) * Math.min(1, dt * 9); if (st.mv) this.ph += dt * 10.5;
    const a = this.amt, s = Math.sin(this.ph), c = Math.cos(this.ph), bs = back ? -1 : 1;
    const breathe = Math.sin(this.t * 1.7) * 1.2;
    this.sitK += ((st.sit ? 1 : 0) - this.sitK) * Math.min(1, dt * 8);
    const sit = this.sitK, SA = 1.32 * sit, drop = this.legs[0].len1 * (1 - Math.cos(SA));
    const bob = Math.abs(c) * 7 * a;
    this.head.visible = !back && this.bt >= 0; this.headBl.visible = !back && this.bt < 0; this.headB.visible = back;
    this.bt -= dt; if (this.bt < -0.13) this.bt = 2.2 + Math.random() * 3.5;
    this.torso.visible = !back; this.torsoB.visible = back;
    const az = back ? -2.2 : 18; this.arms[0].up.position.z = az; this.arms[1].up.position.z = az + .3;
    let headYaw = this.yaw * 0.28, headTilt = Math.sin(this.t * .9) * .018 + s * .02 * a;
    if (golf) {
      // ===== 골프 스윙 (정면 그림 기준, 목표는 인형의 왼쪽 = 화면 오른쪽) =====
      const putt = !!st.putt;
      if (this.swMode === 'down') { this.swT += dt; const u = Math.min(1, this.swT / 0.62), e = 1 - Math.pow(1 - u, 2.4); this.sw = this.swFrom + (1 - this.swFrom) * e; }
      else { const tgt = this.swMode === 'back' ? -(1 - Math.pow(1 - this.swP, 1.6)) : 0; this.sw += (tgt - this.sw) * Math.min(1, dt * 14); }
      const w = putt ? clamp(this.sw, -.45, .45) : this.sw, ub = Math.max(0, -w), uf = Math.max(0, w), D = Math.PI / 180;
      // 손이 그리는 원호와 채의 회전(코킹 포함)
      let th, r, phi, turn;
      if (putt) { th = (-90 + w * 42) * D; r = 152; phi = -w * 1.15; turn = w * .12; }
      else if (w < 0) { th = (-90 - 133.5 * ub) * D; r = 152 * (1 - .14 * ub); phi = 265 * D * Math.pow(ub, .8); turn = -.7 * ub; }
      else { th = (-90 + 137 * uf) * D; r = 152 * (1 - .18 * uf); phi = -250 * D * Math.pow(uf, .85); turn = .18 * smooth(0, .8, uf); }
      const gx = Math.cos(th) * r + 6 * (1 - ub) * (1 - uf), gy = 410 + Math.sin(th) * r;
      // 몸통: 어깨 회전(입체), 체중 이동, 척추 기울기
      const shift = putt ? 0 : -10 * ub + 24 * smooth(0, .7, uf), lift = putt ? -2 : -4 + 8 * uf;
      this.body.position.set(shift, lift + breathe * .3, 0); this.body.rotation.set(0, turn, putt ? 0 : .03 * ub - .03 * uf);
      headYaw = -turn * .85 * (1 - smooth(.3, .75, uf)); headTilt = putt ? 0 : .05 * ub;
      // 팔: 두 손이 그립에 모이도록 어깨–팔꿈치–손 관절을 풂
      for (const A of this.arms) { const [A1, A2] = ik2(A.sx, A.sy, gx, gy, A.L1, A.L2); A.up.rotation.set(0, 0, A1 - A.a0); A.fo.rotation.set(0, 0, A2 - A1); }
      // 채: 공을 지나는 기울어진 스윙 평면 위에서 회전
      const c0 = this.c0, dir = new THREE.Vector3(-Math.sin(phi), c0.y * Math.cos(phi), c0.z * Math.cos(phi)).normalize();
      this.club.visible = true; this.club.position.set(gx, gy, 24);
      this.club.quaternion.setFromUnitVectors(new THREE.Vector3(0, -1, 0), dir);
      this.clubHead.scale.set(putt ? .8 : st.wood ? 1.3 : 1, st.wood ? 1.5 : 1, st.wood ? 2 : 1);
      // 다리: 발은 땅에 두고 골반 이동을 따라감, 피니시에서 오른 무릎이 들어오고 뒤꿈치가 들림
      const kF = putt ? 0 : smooth(.3, .9, uf), hs = shift * .85;
      this.legs.forEach((Lg, i) => {
        const b = Lg.th.userData.base; Lg.th.position.set(b.x + hs, b.y + lift * .6, b.z);
        const lean = -Math.asin(clamp(hs / Lg.len, -.5, .5));
        if (i === 0) { Lg.th.rotation.set(0, 0, lean + .30 * kF); Lg.sh.rotation.set(.5 * kF, 0, -.5 * kF); }
        else { Lg.th.rotation.set(0, 0, lean - .10 * ub); Lg.sh.rotation.set(0, 0, .16 * ub); }
      });
    } else {
      // ===== 걷기·서기·앉기 =====
      this.club.visible = false;
      this.body.position.set(s * 2.2 * a, bob - drop + breathe * .4 * (1 - a), 0);
      this.body.rotation.set(0, 0, s * 0.012 * a);
      this.legs.forEach((Lg, i) => {
        const ph = i ? -s : s, bend = Math.max(0, i ? -c : c) * .75 * a, b = Lg.th.userData.base;
        Lg.th.position.set(b.x + s * 1.1 * a, b.y + bob * .35 - drop, b.z);
        Lg.th.rotation.set((-ph * 0.40 * a * (1 - sit) - SA) * bs, -this.yaw * 1.5 * sit, 0);
        const tw = -this.yaw * 1.5 * sit; Lg.sh.rotation.set((bend * (1 - sit) + SA) * bs, 0, 0);
        if (sit > .01) Lg.sh.quaternion.premultiply(QY.setFromAxisAngle(YA, -tw)).multiply(QY.setFromAxisAngle(YA, tw));
      });
      let aL = rig.rest, aR = -rig.rest;
      const ax = s * 0.42 * a * (1 - sit) * bs, swing = s * 0.03 * a;
      aL += swing - sit * .10; aR += swing + sit * .10;
      const fb = [-(.16 + Math.max(0, -s) * .35 * a + .85 * sit) * bs, -(.16 + Math.max(0, s) * .35 * a + .85 * sit) * bs];
      let fz = 0;
      if (st.wave) { aR = 1.5 + Math.sin(this.t * 9) * .25; }
      if (st.cup) { aR = -rig.rest - 0.35; fz = -1.1; }
      this.arms[0].up.rotation.set(ax - .25 * sit * bs, 0, aL); this.arms[0].fo.quaternion.setFromAxisAngle(this.arms[0].bx, -fb[0]);
      this.arms[1].up.rotation.set(-ax - .25 * sit * bs, 0, aR); if (st.cup) this.arms[1].fo.rotation.set(0, 0, fz); else this.arms[1].fo.quaternion.setFromAxisAngle(this.arms[1].bx, -fb[1]);
    }
    for (const h of [this.head, this.headBl, this.headB]) { h.rotation.set(0, headYaw, headTilt); h.position.y = h.userData.base.y + breathe * .5; }
    this.fig.visible = this.ready;
  }
}

// ---------- 2D(캔버스)로 같은 인형 그리기: 미리보기용 ----------
export function drawPuppet2D(g, src, spec, x, y, height, t, opt = {}) {
  const { fem, rig } = specInfo(spec), k = height / 560;
  const part = (name, pivot, rot = 0, sy = 1) => {
    const [sx, sy0, w, h] = SL[name], [ox, oy] = AT[name];
    g.save(); g.translate(x + (pivot[0] - 186) * k, y + (pivot[1] - 572) * k); g.rotate(-rot); g.scale(k, k * sy);
    g.drawImage(src, ox, oy, w, h, sx - pivot[0], sy0 - pivot[1], w, h); g.restore();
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
