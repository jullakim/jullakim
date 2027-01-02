// 건백이 2 — 일러스트 그림을 그대로 오려 만든 종이인형(컷아웃) 캐릭터
import * as THREE from 'three';

const AW = 984, AH = 566;
const SL = { body: [80, 0, 212, 345], back: [80, 0, 212, 345], legL: [108, 240, 80, 337], legR: [184, 240, 80, 337], top: [80, 0, 212, 215], blink: [80, 0, 212, 215], btop: [80, 0, 212, 215], armL: [0, 100, 165, 185], armR: [207, 100, 165, 185] };
const AT = { body: [0, 0], back: [216, 0], legL: [432, 0], legR: [516, 0], top: [0, 349], blink: [216, 349], btop: [432, 349], armL: [648, 349], armR: [817, 349] };
const FEM = new Set(['seoa', 'harin', 'mimi', 'sujin', 'hana', 'player_f']);
const BASE = new URL('./chars/', import.meta.url).href;
const VER = '?v=3';
const RIG = {
  F: { h: 1.62, sh: [[146, 138], [226, 138]], hip: [[150, 266], [222, 266]], neck: [186, 104], rest: 0.70 },
  M: { h: 1.76, sh: [[140, 140], [232, 140]], hip: [[160, 282], [212, 282]], neck: [186, 106], rest: 0.72 },
};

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
function partGeo(name, pivot) {
  const [x, y, w, h] = SL[name], [ox, oy] = AT[name];
  const g = new THREE.PlaneGeometry(w, h);
  g.translate(x + w / 2 - pivot[0], -(y + h / 2 - pivot[1]), 0);
  const uv = g.attributes.uv; // 순서: 좌상, 우상, 좌하, 우하
  const u0 = ox / AW, u1 = (ox + w) / AW, v1 = 1 - oy / AH, v0 = 1 - (oy + h) / AH;
  uv.setXY(0, u0, v1); uv.setXY(1, u1, v1); uv.setXY(2, u0, v0); uv.setXY(3, u1, v0);
  return g;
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
    const FY = 572, mk = (name, pivot, z) => {
      const grp = new THREE.Group(); grp.position.set(pivot[0] - 186, FY - pivot[1], z / k);
      const m = new THREE.Mesh(partGeo(name, pivot), this.mat); m.castShadow = true; m.customDepthMaterial = this.dmat; grp.add(m); grp.userData.m = m; grp.userData.base = grp.position.clone();
      return grp;
    };
    this.body = new THREE.Group(); this.fig.add(this.body);
    this.legL = mk('legL', rig.hip[0], 0); this.legR = mk('legR', rig.hip[1], 0.001); this.fig.add(this.legL, this.legR);
    this.torso = mk('body', [186, 345], 0.004); this.torsoB = mk('back', [186, 345], 0.004); this.body.add(this.torso, this.torsoB);
    this.armL = mk('armL', rig.sh[0], 0.008); this.armR = mk('armR', rig.sh[1], 0.009); this.body.add(this.armL, this.armR);
    this.head = mk('top', rig.neck, 0.012); this.headBl = mk('blink', rig.neck, 0.012); this.headB = mk('btop', rig.neck, 0.013); this.body.add(this.head, this.headBl, this.headB);
    // 골프채 (라운드에서만)
    this.club = new THREE.Group(); this.club.visible = false;
    const shaft = new THREE.Mesh(new THREE.BoxGeometry(3.2, 300, 1), new THREE.MeshBasicMaterial({ color: 0x8e96a0, toneMapped: false })); shaft.position.y = -150; this.club.add(shaft);
    const grip = new THREE.Mesh(new THREE.BoxGeometry(5.5, 70, 1.2), new THREE.MeshBasicMaterial({ color: 0x24242a, toneMapped: false })); grip.position.y = -35; this.club.add(grip);
    this.clubHead = new THREE.Mesh(new THREE.BoxGeometry(26, 15, 1.4), new THREE.MeshBasicMaterial({ color: 0x30343c, toneMapped: false })); this.clubHead.position.set(9, -304, 0); this.club.add(this.clubHead);
    this.club.position.z = 0.016 / k; this.body.add(this.club);
    this.ph = Math.random() * 6; this.amt = 0; this.bt = 2 + Math.random() * 3; this.sw = 0; this.swT = null; this.sitK = 0; this.t = Math.random() * 10;
  }
  // 스윙 제어 (라운드)
  address() { this.swT = null; this.swMode = 'addr'; }
  backswing(p) { this.swT = null; this.swMode = 'back'; this.swP = Math.max(0, Math.min(1, p)); }
  strike() { this.swMode = 'down'; this.swT = 0; this.swFrom = this.sw; }
  finish() { if (this.swMode !== 'down') { this.swMode = 'down'; this.swT = 9; this.swFrom = 0; } }
  update(dt, st, cam) {
    st = st || {}; this.t += dt;
    const back = !!st.back, golf = !!st.golf, rig = this.rig;
    // 카메라를 바라보는 빌보드
    if (cam) { const p = this.root.position; this.root.rotation.y = Math.atan2(cam.position.x - p.x, cam.position.z - p.z); }
    // 걷기
    this.amt += ((st.mv ? 1 : 0) - this.amt) * Math.min(1, dt * 9); if (st.mv) this.ph += dt * 10.5;
    const a = this.amt, s = Math.sin(this.ph), c = Math.cos(this.ph);
    const breathe = Math.sin(this.t * 1.7) * 1.2;
    this.sitK += ((st.sit ? 1 : 0) - this.sitK) * Math.min(1, dt * 8);
    const sit = this.sitK, drop = sit * (this.fem ? 112 : 126);
    const bob = Math.abs(c) * 7 * a;
    this.body.position.set(s * 2.2 * a, bob - drop + breathe * .4 * (1 - a), 0);
    this.body.rotation.z = (st.dir ? -st.dir : 0) * 0.045 * a + s * 0.012 * a;
    const lift = (v) => Math.max(0, v) * a;
    for (const [leg, ph] of [[this.legL, s], [this.legR, -s]]) {
      const b = leg.userData.base, hipY = b.y;
      leg.position.set(b.x + s * 2.2 * a * .5, b.y + bob * .35 - drop, b.z);
      const sy = (hipY - drop + bob * .35) / hipY - lift(ph) * 0.11;
      leg.scale.set(1 + sit * .06, Math.max(.3, sy), 1);
      leg.rotation.z = (st.dir ? -st.dir : 0) * 0.05 * a * (ph > 0 ? 1 : .3);
    }
    // 머리
    const tilt = Math.sin(this.t * .9) * .018 + s * .02 * a;
    for (const h of [this.head, this.headBl, this.headB]) { h.rotation.z = tilt; h.position.y = h.userData.base.y + breathe * .5; }
    this.bt -= dt; if (this.bt < -0.13) this.bt = 2.2 + Math.random() * 3.5;
    const blink = this.bt < 0;
    this.head.visible = !back && !blink; this.headBl.visible = !back && blink; this.headB.visible = back;
    this.torso.visible = !back; this.torsoB.visible = back;
    // 팔
    let aL = rig.rest, aR = -rig.rest;
    if (golf) {
      // 스윙 각도: 어드레스 0, 백스윙 +, 피니시 -
      let tgt = 0;
      if (this.swMode === 'back') tgt = 2.25 * (1 - (1 - this.swP) * (1 - this.swP));
      if (this.swMode === 'down') { this.swT += dt; const u = Math.min(1, this.swT / 0.42), e = 1 - Math.pow(1 - u, 2.2); this.sw = this.swFrom + (-2.45 - this.swFrom) * e; }
      else this.sw += (tgt - this.sw) * Math.min(1, dt * 16);
      const w = this.sw;
      aL = 1.02 + w; aR = -1.02 + w * .92;
      this.body.rotation.z += -w * 0.05; this.body.position.x += -w * 3;
      // 채: 두 손 가운데에서 뻗음
      const hand = (sh, base, ang, len) => { const d = Math.atan2(base[1], base[0]) + ang; return [sh[0] - 186 + Math.cos(d) * len, (572 - sh[1]) + Math.sin(d) * len]; };
      const fem = this.fem, L0 = fem ? [-136, -130] : [-135, -129], R0 = [-L0[0], L0[1]], len = fem ? 180 : 182;
      const hl = hand(rig.sh[0], L0, aL, len), hr2 = hand(rig.sh[1], R0, aR, len);
      this.club.visible = true; this.club.position.x = (hl[0] + hr2[0]) / 2; this.club.position.y = (hl[1] + hr2[1]) / 2;
      this.club.rotation.z = 0.2 + w * 1.45; this.club.scale.y = st.putt ? .82 : 1;
      this.clubHead.scale.set(st.putt ? .8 : st.wood ? 1.25 : 1, st.wood ? 1.5 : 1, 1);
    } else {
      this.club.visible = false;
      const swing = s * 0.16 * a;
      aL += swing - sit * .12; aR += swing + sit * .12;
      if (st.wave) { aR = 1.5 + Math.sin(this.t * 9) * .25; }
      if (st.cup) aR = -rig.rest - 0.75;
    }
    this.armL.rotation.z = aL; this.armR.rotation.z = aR;
    const az = back ? -0.002 : 0.008;
    this.armL.position.z = az / this.k; this.armR.position.z = (az + .001) / this.k;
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
