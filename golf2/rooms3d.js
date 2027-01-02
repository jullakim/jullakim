// 건백이 2 — 클럽하우스(정문·로비·락커·엘도라도·탕·화장실) 3D
import * as THREE from 'three';
import { Golfer } from './js3d/golfer.js?v=2.8.0';
import { makeSky } from './js3d/sky.js';
import { Puppet, atlasKey } from './puppet3d.js?v=2.11.0';

const K = 0.05;            // 도트 1px = 5cm (가로)
const KZ = 0.085, Z0 = 0.6; // 깊이
const V = (x, y, z) => new THREE.Vector3(x, y, z);
const sstep = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

export function makeRooms(ctx) {
  const { R, shared, sunDir, convLook, pmrem } = ctx;
  const cam = new THREE.PerspectiveCamera(40, 16 / 9, 0.1, 30000);
  const scenes = {};
  let cur = null, curName = '';
  const pool = new Map();
  const tmp = new THREE.Vector3();
  let camX = null;

  const SC = {
    front: { w: 480, y0: 162 }, lobby: { w: 700, y0: 140 }, locker: { w: 480, y0: 146 }, lockerF: { w: 480, y0: 146 },
    rest: { w: 480, y0: 120 }, bathM: { w: 400, y0: 150 }, bathF: { w: 400, y0: 150 }, wc: { w: 400, y0: 150 },
  };
  const zOf = (name, y) => { const y0 = SC[name].y0; return y < y0 ? Math.max(.3, Z0 + (y - y0) * .02) : Z0 + (y - y0) * KZ; };

  // ---------- 재료 도우미 ----------
  const matCache = {};
  const RG = (() => { const d = new Uint8Array([150, 150, 150, 255, 212, 212, 212, 255, 255, 255, 255, 255]); const t = new THREE.DataTexture(d, 3, 1, THREE.RGBAFormat); t.minFilter = t.magFilter = THREE.NearestFilter; t.needsUpdate = true; return t; })();
  const M = (c, r = .7, extra) => { const k = c + '|' + r + (extra ? JSON.stringify(extra) : ''); if (matCache[k]) return matCache[k]; const e = { ...(extra || {}) }; const mirror = e.metalness > .5 && r < .3; delete e.metalness; delete e.roughness;
    return (matCache[k] = mirror ? new THREE.MeshStandardMaterial({ color: c, roughness: r, metalness: .8 }) : new THREE.MeshToonMaterial({ color: c, gradientMap: RG, ...e })); };
  const T = (opt) => new THREE.MeshToonMaterial({ gradientMap: RG, ...opt });
  function box(g, w, h, d, col, x, y, z, opt = {}) {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), typeof col === 'object' ? col : M(col, opt.r ?? .7, opt.e ? { emissive: new THREE.Color(opt.e), emissiveIntensity: opt.ei ?? 1 } : opt.metal ? { metalness: opt.metal } : undefined));
    m.position.set(x, y + h / 2, z); m.castShadow = opt.cast !== false; m.receiveShadow = true; g.add(m); return m;
  }
  function cyl(g, r1, r2, h, col, x, y, z, seg = 20, opt = {}) {
    const m = new THREE.Mesh(new THREE.CylinderGeometry(r1, r2, h, seg), typeof col === 'object' ? col : M(col, opt.r ?? .6, opt.metal ? { metalness: opt.metal } : undefined));
    m.position.set(x, y + h / 2, z); m.castShadow = true; m.receiveShadow = true; g.add(m); return m;
  }
  function ball(g, r, col, x, y, z, opt = {}) {
    const m = new THREE.Mesh(new THREE.SphereGeometry(r, 18, 12), typeof col === 'object' ? col : M(col, opt.r ?? .6, opt.e ? { emissive: new THREE.Color(opt.e), emissiveIntensity: opt.ei ?? 1 } : undefined));
    m.position.set(x, y, z); m.castShadow = opt.cast !== false; g.add(m); return m;
  }
  function canvasTex(w, h, draw, rep) {
    const c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d'); draw(g, w, h);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
    if (rep) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(rep[0], rep[1]); }
    t.userData = { c, g, draw }; return t;
  }
  function sign(g, text, sub, w, h, bg, fg, x, y, z, opt = {}) {
    const t = canvasTex(Math.round(w * 160), Math.round(h * 160), (c, W, H) => {
      c.fillStyle = bg; c.fillRect(0, 0, W, H);
      if (opt.border) { c.strokeStyle = opt.border; c.lineWidth = H * .08; c.strokeRect(H * .04, H * .04, W - H * .08, H * .08 < 1 ? H : H - H * .08); }
      c.fillStyle = fg; c.textAlign = 'center'; c.textBaseline = 'middle';
      const fs = sub ? H * .42 : H * .58; c.font = `900 ${fs}px "Noto Sans KR", "Apple SD Gothic Neo", sans-serif`;
      c.fillText(text, W / 2, sub ? H * .36 : H * .54, W * .92);
      if (sub) { c.fillStyle = opt.subc || fg; c.font = `700 ${H * .26}px "Noto Sans KR", sans-serif`; c.fillText(sub, W / 2, H * .76, W * .92); }
    });
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshStandardMaterial({ map: t, roughness: .5, emissive: opt.glow ? new THREE.Color(0xffffff) : 0x000000, emissiveMap: opt.glow ? t : null, emissiveIntensity: opt.glow ? .35 : 0 }));
    m.position.set(x, y, z); if (opt.ry) m.rotation.y = opt.ry; if (opt.rx) m.rotation.x = opt.rx; g.add(m); return m;
  }
  const tileTex = (c1, c2, n = 8, line = '#00000022') => canvasTex(256, 256, (c, W, H) => { c.fillStyle = c1; c.fillRect(0, 0, W, H); const s = W / n; for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) { if ((i + j) % 2 && c2) { c.fillStyle = c2; c.fillRect(i * s, j * s, s, s); } } c.strokeStyle = line; c.lineWidth = 2; for (let i = 0; i <= n; i++) { c.beginPath(); c.moveTo(i * s, 0); c.lineTo(i * s, H); c.stroke(); c.beginPath(); c.moveTo(0, i * s); c.lineTo(W, i * s); c.stroke(); } });
  const woodTex = (c1, c2) => canvasTex(512, 256, (c, W, H) => { const rh = H / 8; for (let j = 0; j < 8; j++) { const off = (j % 2) * W / 4; for (let i = -1; i < 3; i++) { const v = ((i * 7 + j * 13) % 5) / 5; c.fillStyle = v > .5 ? c1 : c2; c.fillRect(off + i * W / 2, j * rh, W / 2, rh); c.fillStyle = 'rgba(0,0,0,.18)'; c.fillRect(off + i * W / 2, j * rh, 2, rh); for (let k = 0; k < 6; k++) { c.fillStyle = 'rgba(0,0,0,.05)'; c.fillRect(off + i * W / 2, j * rh + Math.random() * rh, W / 2, 1); } } c.fillStyle = 'rgba(0,0,0,.25)'; c.fillRect(0, j * rh, W, 2); } });

  function baseScene(opt) {
    const sc = new THREE.Scene();
    const env = new THREE.Scene(); env.add(makeSky(sunDir, { zenith: 0x2a68bd, horizon: 0xc0d8ea, radius: 500, clouds: .6 }));
    sc.environment = pmrem.fromScene(env, 0, .1, 2000).texture; sc.environmentIntensity = opt.envI ?? .6;
    sc.add(new THREE.HemisphereLight(opt.sky || 0xfff4e6, opt.gnd || 0x6a5040, opt.hemi ?? .7));
    const dl = new THREE.DirectionalLight(opt.sunC || 0xfff0dc, opt.sun ?? 1.6);
    dl.position.set(-6, 14, 18); dl.castShadow = true; dl.shadow.mapSize.set(2048, 2048);
    const s = dl.shadow.camera; s.left = -22; s.right = 22; s.top = 14; s.bottom = -14; s.near = 1; s.far = 80; dl.shadow.bias = -.0005; dl.shadow.normalBias = .04;
    sc.add(dl, dl.target); sc.userData.sunL = dl;
    return sc;
  }
  // 실내 방: 바닥·벽·천장·몰딩
  function room(sc, w, opt) {
    const W = w * K, D = 9, H = opt.h || 4.2;
    const fm = T({ map: opt.floorTex, color: 0xffffff });
    if (opt.floorTex) { opt.floorTex.repeat.set(W / (opt.floorRep || 3), (D + 12) / (opt.floorRep || 3)); }
    const fl = new THREE.Mesh(new THREE.PlaneGeometry(W + 30, D + 12), fm); fl.rotation.x = -Math.PI / 2; fl.position.set(W / 2, 0, (D + 12) / 2 - .01); fl.receiveShadow = true; sc.add(fl);
    if (opt.floorTex) opt.floorTex.repeat.set((W + 30) / (opt.floorRep || 3), (D + 12) / (opt.floorRep || 3));
    const wm = T({ map: opt.wallTex || null, color: opt.wallTex ? 0xffffff : opt.wall });
    if (opt.wallTex) opt.wallTex.repeat.set((W + 30) / (opt.wallRep || 2), H / (opt.wallRep || 2));
    const wl = new THREE.Mesh(new THREE.PlaneGeometry(W + 30, H), wm); wl.position.set(W / 2, H / 2, 0); wl.receiveShadow = true; sc.add(wl);
    if (!opt.noWainscot) { box(sc, W + 30, opt.wsH || 1.1, .06, opt.wainscot || '#6a4228', W / 2, 0, .03, { cast: false }); box(sc, W + 30, .06, .1, opt.trim || '#c8a040', W / 2, opt.wsH || 1.1, .05, { cast: false, r: .35, metal: .6 }); }
    box(sc, W + 30, .3, .25, opt.cornice || '#3a2418', W / 2, H - .3, .12, { cast: false });
    const ce = new THREE.Mesh(new THREE.PlaneGeometry(W + 30, 14), M(opt.ceil || '#2a1a12', .9)); ce.rotation.x = Math.PI / 2; ce.position.set(W / 2, H, 7); sc.add(ce);
    return { W, H };
  }
  function door(g, cx, label, sub, c1, c2, opt = {}) {
    const X = cx * K, w = opt.w || 1.9, h = opt.h || 2.6;
    box(g, w + .3, h + .15, .16, '#2a1a14', X, 0, .08);
    const p = box(g, w, h, .08, c2, X, 0, .17, { r: opt.glass ? .05 : .6 });
    if (opt.glass) { p.material = new THREE.MeshPhysicalMaterial({ color: c2, roughness: .05, metalness: 0, transmission: 0, transparent: true, opacity: .55, envMapIntensity: 1.4 }); }
    if (!opt.glass) { box(g, w * .8, h * .38, .02, c1, X, h * .52, .22, { cast: false }); box(g, w * .8, h * .3, .02, c1, X, h * .1, .22, { cast: false }); }
    cyl(g, .03, .03, .35, '#d8b040', X + w * .36, 1.0, .25, 10, { metal: .8, r: .3 });
    sign(g, label, sub, w + .3, .5, '#2a1a14', '#ffe040', X, h + .45, .1, { glow: 1, subc: '#fff' });
    return p;
  }
  function plant(g, x, z, s = 1) { cyl(g, .28 * s, .22 * s, .55 * s, '#a0602c', x, 0, z, 16); ball(g, .5 * s, '#2e7a2a', x, .95 * s, z); ball(g, .36 * s, '#3c9a34', x + .18 * s, 1.3 * s, z + .05); ball(g, .3 * s, '#2a6a26', x - .2 * s, 1.2 * s, z - .05); }
  function chandelier(g, x, z, y = 3.7) { cyl(g, .012, .012, .5, '#c8a040', x, y, z, 6); const m = M('#fff4b0', .3, { emissive: new THREE.Color('#ffe9a8'), emissiveIntensity: 1.6 }); cyl(g, .45, .2, .22, '#c8a040', x, y - .2, z, 16, { metal: .7, r: .3 }); for (let i = 0; i < 6; i++) { const a = i / 6 * 6.283; ball(g, .07, m, x + Math.cos(a) * .4, y - .05, z + Math.sin(a) * .4, { cast: false }); } }
  function toonTree(g, x, z, s = 1, pal = 0) {
    const cs = [['#4fae56', '#68c66a', '#3f9648'], ['#58b860', '#7ad07a', '#46a050'], ['#6abf5c', '#8ad878', '#4fa84e']][Math.abs(pal | 0) % 3];
    cyl(g, .16 * s, .24 * s, 1.6 * s, '#9a6a44', x, 0, z, 8);
    ball(g, 1.25 * s, cs[0], x, 2.5 * s, z); ball(g, .95 * s, cs[1], x - .7 * s, 3.1 * s, z + .2 * s); ball(g, .9 * s, cs[2], x + .8 * s, 2.2 * s, z + .1 * s); ball(g, .8 * s, cs[1], x + .3 * s, 3.5 * s, z - .1 * s);
  }
  function outdoorView(sc, X0, X1, yb, yt, zBack = -2) {
    // 창밖 코스 풍경: 잔디·페어웨이·깃발·나무·하늘
    const gr = new THREE.Mesh(new THREE.PlaneGeometry(400, 300), M('#5c9c48', .9)); gr.rotation.x = -Math.PI / 2; gr.position.set((X0 + X1) / 2, -.2, zBack - 150); sc.add(gr);
    const fw = new THREE.Mesh(new THREE.PlaneGeometry(26, 140), M('#7cc45e', .85)); fw.rotation.x = -Math.PI / 2; fw.rotation.z = .25; fw.position.set((X0 + X1) / 2 + 4, -.15, zBack - 80); sc.add(fw);
    const gn = new THREE.Mesh(new THREE.CircleGeometry(9, 32), M('#8ad868', .8)); gn.rotation.x = -Math.PI / 2; gn.position.set((X0 + X1) / 2 + 12, -.12, zBack - 40); sc.add(gn);
    cyl(sc, .04, .04, 2.4, '#ffffff', (X0 + X1) / 2 + 12, -.12, zBack - 40, 6); box(sc, .7, .45, .02, '#e02818', (X0 + X1) / 2 + 12.35, 1.8, zBack - 40);
    for (let i = 0; i < 26; i++) { const x = X0 - 30 + ((i * 53.7) % (X1 - X0 + 60)), z = zBack - 22 - ((i * 37.3) % 120); if (Math.abs(x - ((X0 + X1) / 2 + 4 - (z - zBack + 80) * .25)) < 16) continue; toonTree(sc, x, z, 1.6 + (i % 4) * .35, i); }
    const hills = new THREE.Mesh(new THREE.CylinderGeometry(600, 600, 60, 48, 1, true), M('#9cc4b4', 1)); hills.material.side = THREE.BackSide; hills.position.set((X0 + X1) / 2, 10, zBack - 200); sc.add(hills);
    sc.add(makeSky(sunDir, { zenith: 0x2a68bd, horizon: 0xc0d8ea, radius: 5000 }));
  }
  // 창 뚫린 벽 (창 영역만 비움)
  function wallWithWindow(sc, W, H, x0, x1, yb, yt, wallMat) {
    const mk = (w, h, x, y) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), wallMat); m.position.set(x, y, 0); m.receiveShadow = true; sc.add(m); };
    mk(x0 + 15, H, (x0 - 15) / 2, H / 2); mk(W + 15 - x1, H, (x1 + W + 15) / 2, H / 2);
    mk(x1 - x0, yb, (x0 + x1) / 2, yb / 2); mk(x1 - x0, H - yt, (x0 + x1) / 2, (yt + H) / 2);
    for (let x = x0; x <= x1 + .01; x += (x1 - x0) / 6) box(sc, .08, yt - yb, .12, '#2a2a30', x, yb, 0, { metal: .6, r: .4 });
    box(sc, x1 - x0 + .2, .1, .14, '#2a2a30', (x0 + x1) / 2, yt, 0); box(sc, x1 - x0 + .2, .12, .3, '#5a3a20', (x0 + x1) / 2, yb - .12, .1);
    const gl = new THREE.Mesh(new THREE.PlaneGeometry(x1 - x0, yt - yb), new THREE.MeshPhysicalMaterial({ color: 0xdfefff, transparent: true, opacity: .12, roughness: 0, metalness: 0 })); gl.position.set((x0 + x1) / 2, (yb + yt) / 2, .01); sc.add(gl);
  }

  // ---------- 씬 만들기 ----------
  const dyn = {}; // 씬별 움직이는 소품
  function buildFront() {
    const sc = baseScene({ sun: 2.2, hemi: 1.0, sky: 0xeaf6ff, gnd: 0x9ac88a });
    sc.add(makeSky(sunDir, { zenith: 0x4a98ea, horizon: 0xd8f0ff, radius: 8000 }));
    sc.fog = new THREE.FogExp2(0xd4ecfa, .004);
    const W = 480 * K;
    const grass = new THREE.Mesh(new THREE.PlaneGeometry(400, 400), M('#7ccb62', .95)); grass.rotation.x = -Math.PI / 2; grass.position.set(W / 2, -.02, 0); grass.receiveShadow = true; sc.add(grass);
    const paveT = tileTex('#d2c8ae', '#c6bca2', 6, '#00000018'); paveT.repeat.set(12, 6);
    const pave = new THREE.Mesh(new THREE.PlaneGeometry(W - 7, 9), T({ map: paveT })); pave.rotation.x = -Math.PI / 2; pave.position.set(7 + (W - 7) / 2, 0, 4.5); pave.receiveShadow = true; sc.add(pave);
    const asp = new THREE.Mesh(new THREE.PlaneGeometry(7, 12), M('#55555e', .9)); asp.rotation.x = -Math.PI / 2; asp.position.set(3.5, .005, 5); asp.receiveShadow = true; sc.add(asp);
    for (const x of [1.5, 4, 6.5]) { const l = new THREE.Mesh(new THREE.PlaneGeometry(.1, 4), M('#e8e8e8')); l.rotation.x = -Math.PI / 2; l.position.set(x, .01, 3.5); sc.add(l); }
    // 클럽하우스 건물
    const bx0 = 140 * K, bx1 = 430 * K, bw = bx1 - bx0, bh = 6.2;
    const facT = canvasTex(1024, 256, (c, w, h) => { c.fillStyle = '#e8dcc0'; c.fillRect(0, 0, w, h); for (let i = 0; i < 12; i++) { const x = i * w / 12 + w / 48; c.fillStyle = '#f8f0dc'; c.fillRect(x, 0, w / 60, h); c.fillStyle = '#c8b898'; c.fillRect(x + w / 60, 0, 3, h); } for (let i = 0; i < 12; i++) { const x = i * w / 12 + w / 18; if (i >= 5 && i <= 6) continue; for (const y of [.2, .58]) { c.fillStyle = '#4a78a8'; c.fillRect(x, y * h, w / 22, h * .22); c.fillStyle = 'rgba(200,232,255,.6)'; c.fillRect(x + 3, y * h + 3, w / 80, h * .08); } } });
    const bm = [M('#d8ccb0'), M('#d8ccb0'), M('#6a3a28'), M('#d8ccb0'), new THREE.MeshStandardMaterial({ map: facT, roughness: .8 }), M('#d8ccb0')];
    const bld = new THREE.Mesh(new THREE.BoxGeometry(bw, bh, 7), bm); bld.position.set(bx0 + bw / 2, bh / 2, -3.5); bld.castShadow = bld.receiveShadow = true; sc.add(bld);
    box(sc, bw + 1.6, .5, 8.4, '#6a3a28', bx0 + bw / 2, bh, -3.5); box(sc, bw + .8, .9, 7.6, '#7a4430', bx0 + bw / 2, bh + .5, -3.6);
    const dX = 285 * K;
    box(sc, 4.2, .25, 2.2, '#6a3a28', dX, 3.1, .9); cyl(sc, .12, .12, 3.1, '#f8f0dc', dX - 1.9, 0, 1.8); cyl(sc, .12, .12, 3.1, '#f8f0dc', dX + 1.9, 0, 1.8);
    door(sc, 285, '', null, '#3a2418', '#88c0e8', { glass: 1, w: 2.2, h: 2.8 });
    sign(sc, '나이스샷! 건백이 2', 'CLUB HOUSE', 7, 1.3, '#2a1a14', '#ffe040', dX, 4.3, .02, { glow: 1, subc: '#f0f0f0', border: '#c8a040' });
    // 화단
    for (const [x0, x1] of [[bx0, 250 * K], [320 * K, W + 2]]) { box(sc, x1 - x0, .55, .7, '#2f7a2a', (x0 + x1) / 2, 0, .5, { r: .9 }); box(sc, x1 - x0, .15, .8, '#8a7a64', (x0 + x1) / 2, 0, .5); }
    // 분수
    const fX = 198 * K, fZ = zOf('front', 182);
    cyl(sc, 1.2, 1.3, .45, '#9aa4b0', fX, 0, fZ, 32, { r: .5 }); const wt = cyl(sc, 1.08, 1.08, .02, new THREE.MeshStandardMaterial({ color: 0x5ab0e8, roughness: .1, metalness: .2, emissive: 0x103050 }), fX, .4, fZ, 32);
    cyl(sc, .12, .16, 1.3, '#c8ccd4', fX, .4, fZ, 12); cyl(sc, .5, .4, .12, '#b8c0ca', fX, 1.3, fZ, 20);
    const drops = []; for (let i = 0; i < 24; i++) { const d = ball(sc, .035, new THREE.MeshBasicMaterial({ color: 0xe0f4ff }), fX, 1.5, fZ, { cast: false }); drops.push(d); }
    dyn.front = { drops, fX, fZ };
    // 골프백 거치대
    const bags = ['#d03030', '#2858d0', '#202020', '#f0c020', '#30a050'];
    box(sc, 2.6, .12, .5, '#5a3a24', 390 * K, 0, zOf('front', 166)); bags.forEach((c, i) => { const x = 374 * K + i * .45, z = zOf('front', 166); cyl(sc, .14, .16, .95, c, x, .1, z, 14); for (let k = 0; k < 3; k++) cyl(sc, .012, .012, .35, '#c0c0c8', x - .05 + k * .05, 1.05, z, 6, { metal: .8 }); });
    // 주변 나무 (둥근 애니메이션풍)
    for (let i = 0; i < 22; i++) { const t = (i * 0.618) % 1; const x = -26 + t * (W + 52), z = -7 - ((i * 37) % 34); if (x > bx0 - 3 && x < bx1 + 3 && z > -11) continue; toonTree(sc, x, z, 1.5 + (i % 3) * .4, i); }
    for (const [x, z, s2] of [[-3, 1.5, 1.2], [-7, 6, 1.5], [W + 3, 2, 1.3], [W + 7, 7, 1.6]]) toonTree(sc, x, z, s2, x | 0);
    // 자동차: 직접 그린 각진 SUV (옆모습)
    const car = new THREE.Group();
    const ct = new THREE.TextureLoader().load(new URL('./chars/car.webp?v=5', import.meta.url).href); ct.colorSpace = THREE.SRGBColorSpace; ct.anisotropy = 8;
    const cm = new THREE.MeshBasicMaterial({ map: ct, alphaTest: .5, side: THREE.DoubleSide, toneMapped: false }); cm.alphaToCoverage = true;
    const CW = 4.9, CH = CW * 560 / 1140; const body = new THREE.Mesh(new THREE.PlaneGeometry(CW, CH), cm); body.position.y = CH / 2 - CH * 20 / 560; car.add(body);
    const shd = new THREE.Mesh(new THREE.CircleGeometry(1, 32), new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: .28, depthWrite: false })); shd.rotation.x = -Math.PI / 2; shd.scale.set(2.4, .75, 1); shd.position.set(0, .02, .1); car.add(shd);
    sc.add(car); dyn.car = car; dyn.carBody = body; dyn.carX = null;
    return sc;
  }
  function armchair(g, x, z, ry = 0, sofa = 1) {
    const c = new THREE.Group(); c.position.set(x, 0, z); c.rotation.y = ry; g.add(c);
    const w = .78 * sofa, wood = '#a0683c', cush = '#2f8a5a', cush2 = '#3a9c68';
    for (const s of [-1, 1]) { box(c, .07, .62, .72, wood, s * (w / 2 + .03), 0, 0); box(c, .1, .05, .76, wood, s * (w / 2 + .03), .62, 0); }
    for (const dz of [-.33, .33]) for (const s of [-1, 1]) box(c, .06, .22, .06, wood, s * (w / 2 - .05), 0, dz);
    box(c, w, .16, .7, cush, 0, .24, .02); box(c, w, .62, .14, cush2, 0, .4, -.3);
    for (let i = 0; i < 5 * sofa; i++) box(c, .04, .5, .03, wood, -w / 2 + .1 + i * (w - .2) / Math.max(1, 5 * sofa - 1), .35, -.38);
    if (sofa > 1) box(c, .4, .34, .12, '#f4ead8', -w / 2 + .35, .4, -.2);
  }
  function coffeeTable(g, x, z, r = .5, round = 0) {
    if (round) { cyl(g, r, r, .05, '#b07848', x, .55, z, 28); cyl(g, .09, .22, .55, '#8a5a34', x, 0, z, 16); }
    else { box(g, r * 2, .06, r * 1.1, '#b07848', x, .4, z); for (const [a, b] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) box(g, .06, .4, .06, '#8a5a34', x + a * (r - .08), 0, z + b * (r * .55 - .06)); }
    cyl(g, .07, .06, .1, '#f4f0ea', x, round ? .6 : .46, z, 12); ball(g, .09, '#3c9a44', x, round ? .76 : .62, z);
  }
  function palm(g, x, z, s = 1, pot = '#e89aa8') {
    cyl(g, .3 * s, .22 * s, .55 * s, pot, x, 0, z, 18);
    const lm = M('#3a9a48'), lm2 = M('#2c7a38');
    for (let i = 0; i < 9; i++) { const a = i / 9 * 6.283, leaf = new THREE.Mesh(new THREE.PlaneGeometry(.22 * s, 1.0 * s), i % 2 ? lm : lm2); leaf.material.side = THREE.DoubleSide; leaf.geometry.translate(0, .5 * s, 0); leaf.position.set(x, .5 * s, z); leaf.rotation.set(0, a, 0); leaf.rotateX(.5 + (i % 3) * .2); leaf.castShadow = true; g.add(leaf); }
  }
  function golfBag(g, x, z, col) { cyl(g, .16, .17, .9, col, x, 0, z, 16); cyl(g, .17, .17, .12, '#f4f4f4', x, .68, z, 16); for (let k = 0; k < 4; k++) { cyl(g, .012, .012, .42, '#c8ccd2', x - .06 + k * .04, .9, z - .02 + (k % 2) * .05, 6); box(g, .07, .04, .04, '#3a3e44', x - .06 + k * .04, 1.32, z - .02 + (k % 2) * .05); } }
  function buildLobby() {
    const sc = baseScene({ sun: 1.5, hemi: 1.1, sky: 0xffffff, gnd: 0xd8c8b0 });
    const wallT = canvasTex(256, 256, (c, w, h) => { c.fillStyle = '#f4ece0'; c.fillRect(0, 0, w, h); c.fillStyle = '#e8dccb'; for (let x = 0; x < w; x += 128) c.fillRect(x, 0, 2, h); }, [1, 1]);
    const fT = tileTex('#efe6d8', null, 2, '#d8ccb8'); fT.wrapS = fT.wrapT = THREE.RepeatWrapping;
    const { W } = room(sc, 700, { floorTex: fT, floorRep: 2.2, wallTex: wallT, wallRep: 4, h: 4.8, noWainscot: true, cornice: '#b07848', ceil: '#fbf8f2' });
    box(sc, W + 30, .12, .06, '#b07848', W / 2, 0, .03, { cast: false });
    // 천장: 우물천장 테두리 + 매입등
    for (let x = 2; x < W; x += 7) { box(sc, 5.4, .08, 4.6, '#fffdf8', x + 2.7, 4.62, 3.2, { cast: false }); box(sc, 5.6, .14, .12, '#c8a070', x + 2.7, 4.52, .9, { cast: false }); box(sc, 5.6, .14, .12, '#c8a070', x + 2.7, 4.52, 5.5, { cast: false });
      for (const dz of [1.8, 4.2]) for (const dx of [1.3, 4.1]) { const l = new THREE.Mesh(new THREE.CircleGeometry(.09, 16), new THREE.MeshBasicMaterial({ color: 0xfff6d8 })); l.rotation.x = Math.PI / 2; l.position.set(x + dx, 4.58, dz); sc.add(l); } }
    for (const x of [150, 420, 640]) { const pl = new THREE.PointLight(0xfff0d8, 14, 20, 1.5); pl.position.set(x * K, 4.1, 3.5); sc.add(pl); }
    // 벽 위쪽 통창 (하늘이 보이는 고창)
    const skyM = new THREE.MeshBasicMaterial({ map: canvasTex(64, 128, (c, w, h) => { const g2 = c.createLinearGradient(0, 0, 0, h); g2.addColorStop(0, '#6fb2ee'); g2.addColorStop(1, '#cfe8fb'); c.fillStyle = g2; c.fillRect(0, 0, w, h); c.fillStyle = 'rgba(255,255,255,.9)'; c.beginPath(); c.ellipse(20, 70, 18, 8, 0, 0, 7); c.ellipse(36, 66, 14, 9, 0, 0, 7); c.fill(); }) });
    for (let x = 1; x < W - 1; x += 2.2) { const p2 = new THREE.Mesh(new THREE.PlaneGeometry(2.0, .9), skyM); p2.position.set(x + 1.1, 3.75, .02); sc.add(p2); box(sc, .08, 1.0, .06, '#4a4e56', x, 3.3, .04, { cast: false }); }
    box(sc, W + 30, .08, .08, '#4a4e56', W / 2, 3.28, .05, { cast: false }); box(sc, W + 30, .08, .08, '#4a4e56', W / 2, 4.2, .05, { cast: false });
    // 인포 데스크 (밝은 원목)
    const iX = 115 * K;
    box(sc, 4.4, 2.4, .12, '#a0683c', iX, .8, .07); // 뒤 원목 패널
    box(sc, 5.2, 1.08, .9, '#b87e4c', iX, 0, 1.1); box(sc, 5.4, .08, 1.05, '#f6efe4', iX, 1.08, 1.1); box(sc, 5.2, .06, .02, '#e0c090', iX, .55, 1.56, { cast: false });
    cyl(sc, .012, .012, 1.0, '#8a8a8a', iX, 3.2, 1.0, 6); box(sc, 2.6, .08, .22, '#fff4d8', iX, 3.15, 1.0, { e: '#fff0c8', ei: .8 });
    box(sc, .4, .3, .05, '#2a2a30', iX - 1.5, 1.16, .95); box(sc, .25, .02, .35, '#f8f8f8', iX + .6, 1.16, 1.0, { cast: false });
    sign(sc, 'INFO 인포', null, 3.0, .5, '#f6efe4', '#8a5230', iX, 2.6, .14, { border: '#b07848' });
    golfBag(sc, iX + 3.1, 1.2, '#f4f4f4'); golfBag(sc, iX + 3.5, .9, '#2a4a8a');
    // 미션 보드
    const mT = canvasTex(256, 256, () => {}); dyn.missionTex = mT;
    const mb = new THREE.Mesh(new THREE.PlaneGeometry(1.3, 1.3), T({ map: mT })); mb.position.set(184 * K, 1.9, .06); sc.add(mb);
    box(sc, 1.45, 1.45, .05, '#a0683c', 184 * K, 1.18, .02, { cast: false });
    sign(sc, '미션', null, .9, .32, '#f6efe4', '#8a5230', 184 * K, 2.8, .04);
    // 문들 (밝은 톤)
    door(sc, 240, 'PRO SHOP', '소품샵', '#8a5a34', '#b07848');
    ['#e03030', '#f8f8f8', '#2860d0'].forEach((c, i) => { box(sc, .4, .6, .12, c, 240 * K - .5 + i * .5, 1.3, .3); });
    dyn.lamps = [];
    for (const [x, l, s, c1, c2] of [[310, 'LOCKER 남', '남자', '#2e5a98', '#4a78b8'], [380, 'LOCKER 여', '여자', '#b04a78', '#d06a98']]) { door(sc, x, l, s, c1, c2); dyn.lamps.push(ball(sc, .09, new THREE.MeshBasicMaterial({ color: 0xe04040 }), x * K, 3.0, .2, { cast: false })); }
    door(sc, 455, 'RESTROOM', '화장실', '#8a96a2', '#b8c4cc');
    box(sc, .35, .5, .03, '#2e5ea8', 455 * K - .35, 1.6, .24, { cast: false }); box(sc, .35, .5, .03, '#c83a6a', 455 * K + .35, 1.6, .24, { cast: false });
    door(sc, 530, '엘도라도', 'RESTAURANT', '#8a5a34', '#cfe6f4', { glass: 1 });
    door(sc, 615, 'START HOUSE', '테라스 · 스타트', '#4a4e56', '#cfe6f4', { glass: 1, w: 2.4, h: 2.9 });
    // 스타트하우스 문 너머: 테라스 파라솔·야자수·코스
    const tz = -3;
    const ter = new THREE.Mesh(new THREE.PlaneGeometry(14, 8), M('#e8dcc8')); ter.rotation.x = -Math.PI / 2; ter.position.set(615 * K, -.01, tz); sc.add(ter);
    const lawn = new THREE.Mesh(new THREE.PlaneGeometry(120, 80), M('#7ac45e')); lawn.rotation.x = -Math.PI / 2; lawn.position.set(615 * K, -.05, tz - 44); sc.add(lawn);
    for (const [dx, dz, c] of [[-2.2, -1.5, '#f4b8c4'], [2.5, -2.5, '#f8f0e8']]) { cyl(sc, .03, .03, 2.3, '#ddd', 615 * K + dx, 0, tz + dz, 8); const u = cyl(sc, 1.5, .05, .55, c, 615 * K + dx, 2.1, tz + dz, 16); cyl(sc, .5, .5, .04, '#c8a070', 615 * K + dx, .72, tz + dz, 16); }
    for (const [dx, dz] of [[-5, -6], [4, -8], [-1, -12]]) { const X = 615 * K + dx, Z = tz + dz; cyl(sc, .12, .18, 5, '#9a7a52', X, 0, Z, 8); for (let i = 0; i < 8; i++) { const lf = new THREE.Mesh(new THREE.PlaneGeometry(.5, 2.4), M('#3a9a48')); lf.material.side = THREE.DoubleSide; lf.geometry.translate(0, 1.2, 0); lf.position.set(X, 5, Z); lf.rotation.y = i / 8 * 6.283; lf.rotateX(1.2); sc.add(lf); } }
    sc.add(makeSky(sunDir, { zenith: 0x4a90e0, horizon: 0xcfe6f8, radius: 6000 }));
    // 기록실 장식장 (밝은 원목)
    const rX = 30 * K;
    box(sc, 1.9, 2.5, .6, '#a0683c', rX, 0, .35);
    const glass = new THREE.Mesh(new THREE.BoxGeometry(1.6, 2.1, .02), new THREE.MeshPhysicalMaterial({ color: 0xcfe6f0, transparent: true, opacity: .3, roughness: .05 })); glass.position.set(rX, 1.3, .66); sc.add(glass);
    const gold = new THREE.MeshStandardMaterial({ color: 0xf0c040, roughness: .25, metalness: .9 });
    for (const [dx, y, s2] of [[-.4, 1.45, 1], [.35, 1.45, .8], [0, .6, 1.2], [-.45, .6, .7], [.45, .6, .8]]) { cyl(sc, .1 * s2, .16 * s2, .08, gold, rX + dx, y, .4); cyl(sc, .03 * s2, .03 * s2, .22 * s2, gold, rX + dx, y + .08, .4, 8); cyl(sc, .16 * s2, .05 * s2, .22 * s2, gold, rX + dx, y + .3 * s2, .4, 16); }
    box(sc, 1.9, .05, .5, '#c89a68', rX, 1.4, .4);
    sign(sc, '기록실', 'RECORD', 2.0, .55, '#f6efe4', '#8a5230', rX, 2.9, .03, { subc: '#b07848', border: '#b07848' });
    // 화분·야자 화분
    for (const x of [345, 492, 572, 668]) palm(sc, x * K, .6, 1, x % 2 ? '#e89aa8' : '#f4f0ea');
    // 라운지 가구 (앞쪽 전경, 초록 쿠션 원목 의자)
    const fz = 7.4;
    armchair(sc, 3.0, fz, Math.PI - .3, 2); coffeeTable(sc, 5.0, fz - .1, .55); armchair(sc, 6.9, fz, Math.PI + .25);
    armchair(sc, 14.5, fz, Math.PI - .2); coffeeTable(sc, 16.2, fz, .45, 1); armchair(sc, 17.9, fz, Math.PI + .2);
    armchair(sc, 25.5, fz, Math.PI - .25, 2); coffeeTable(sc, 27.6, fz - .1, .5);
    golfBag(sc, 21.0, 1.0, '#1a1a1e'); golfBag(sc, 33.6, 1.1, '#c8283a');
    return sc;
  }
  function buildLocker(fem) {
    const sc = baseScene({ sun: 1.0, hemi: .95, sky: 0xf0f4ff });
    const wall = fem ? '#e8d4dc' : '#c8d0d8';
    const fT = tileTex('#8a96a2', null, 4, '#00000030');
    room(sc, 480, { floorTex: fT, floorRep: 1.6, wall, h: 4.0, wainscot: '#9aa4ae', trim: '#b8c0c8', wsH: .3, cornice: fem ? '#d8a8bc' : '#9ab0c8', ceil: '#fbfbfd' });
    for (const x of [100, 260, 420]) { const l = new THREE.PointLight(0xffffff, 12, 14, 1.6); l.position.set(x * K, 3.6, 3); sc.add(l); box(sc, 1.6, .06, .5, '#f4f4f4', x * K, 3.92, 2.5, { e: '#ffffff', ei: 1.2, cast: false }); }
    sign(sc, fem ? '여자 락커룸' : '남자 락커룸', null, 3.6, .5, fem ? '#7a2e50' : '#2e4a78', '#ffffff', 130 * K, 3.35, .03, { glow: 1 });
    const LX = i => (i < 4 ? 70 + i * 31 : 270 + (i - 4) * 31) * K;
    const lockers = [];
    const numT = [];
    for (let i = 0; i < 8; i++) {
      const x = LX(i) + .75;
      box(sc, 1.5, 2.3, .55, '#2a3440', x, 0, .3);
      const dp = new THREE.Group(); dp.position.set(x - .72, 0, .58); sc.add(dp);
      const t = canvasTex(128, 256, () => {});
      const dm = new THREE.Mesh(new THREE.BoxGeometry(1.42, 2.22, .04), [M('#4a6886'), M('#4a6886'), M('#4a6886'), M('#4a6886'), new THREE.MeshStandardMaterial({ map: t, roughness: .45, metalness: .35 }), M('#4a6886')]);
      dm.position.set(.71, 1.15, 0); dm.castShadow = true; dp.add(dm);
      const inner = box(sc, 1.3, 2.1, .02, '#1a2028', x, .05, .04, { cast: false });
      const clothes = new THREE.Group(); sc.add(clothes); clothes.position.set(x, 0, .3);
      const hi = new THREE.Mesh(new THREE.BoxGeometry(1.56, 2.36, .02), new THREE.MeshBasicMaterial({ color: 0xffe040, transparent: true, opacity: .0 })); hi.position.set(x, 1.15, .6); sc.add(hi);
      lockers.push({ dp, t, clothes, hi, x }); numT.push(t);
    }
    // 파우더룸
    const pX = 230 * K;
    box(sc, 3, 3.2, .2, fem ? '#f4d8e4' : '#dfe8f0', pX, 0, .12);
    sign(sc, '파우더룸', null, 2.4, .45, '#2a3440', fem ? '#ffb0d0' : '#a8d0ff', pX, 3.5, .04, { glow: 1 });
    box(sc, 2.0, 1.4, .06, '#c8a860', pX, 1.5, .25, { metal: .6, r: .3 }); const mir = box(sc, 1.8, 1.2, .02, new THREE.MeshStandardMaterial({ color: 0xe8f6ff, roughness: .12, metalness: .6, emissive: 0x3a4a55 }), pX, 1.6, .3, { cast: false });
    for (let k = 0; k < 5; k++) { ball(sc, .06, '#fff4c0', pX - 1.08, 1.6 + k * .28, .3, { e: '#fff4c0', ei: 2, cast: false }); ball(sc, .06, '#fff4c0', pX + 1.08, 1.6 + k * .28, .3, { e: '#fff4c0', ei: 2, cast: false }); }
    box(sc, 2.4, .08, .6, '#8a6a48', pX, .82, .55); box(sc, 2.3, .8, .55, '#7a5a38', pX, 0, .55);
    cyl(sc, .05, .05, .16, '#f070a0', pX - .6, .9, .5, 10); cyl(sc, .04, .04, .2, '#40a0e0', pX - .3, .9, .5, 10); cyl(sc, .07, .07, .1, '#f0c040', pX + .6, .9, .5, 12);
    cyl(sc, .25, .25, .08, '#c83a6a', pX, .5, 1.3, 20); cyl(sc, .03, .03, .5, '#8a6a48', pX, 0, 1.3, 8);
    // 벤치
    for (const [a, b] of [[76, 188], [272, 384]]) { const z = zOf('locker', 184); box(sc, (b - a) * K, .08, .45, '#a8784a', (a + b) / 2 * K, .42, z); box(sc, .12, .42, .4, '#6a4a30', (a + 8) * K, 0, z); box(sc, .12, .42, .4, '#6a4a30', (b - 8) * K, 0, z); }
    // 로비 문 / 탕 문
    door(sc, 21, 'LOBBY', '로비', '#6a4a30', '#7a5a3c', { w: 1.5 });
    door(sc, 450, fem ? '♨ 여탕' : '♨ 남탕', 'SPA', fem ? '#7a2e50' : '#3e5e94', fem ? '#9a3e66' : '#3e5e94', { w: 1.5 });
    dyn[fem ? 'lockerF' : 'locker'] = { lockers };
    return sc;
  }
  function buildRest() {
    const sc = baseScene({ sun: 1.5, hemi: .85 });
    const W = 480 * K, H = 4.4;
    const fT = woodTex('#b8824e', '#a87444');
    const fl = new THREE.Mesh(new THREE.PlaneGeometry(W + 30, 21), T({ map: fT })); fT.wrapS = fT.wrapT = THREE.RepeatWrapping; fT.repeat.set((W + 30) / 4, 21 / 2); fl.rotation.x = -Math.PI / 2; fl.position.set(W / 2, 0, 10.5); fl.receiveShadow = true; sc.add(fl);
    const wm = M('#f1e6d6', .8);
    const gx0 = 102 * K, gx1 = 474 * K;
    wallWithWindow(sc, W, H, gx0, gx1, .9, 3.9, wm);
    const ce = new THREE.Mesh(new THREE.PlaneGeometry(W + 30, 14), M('#fbf6ee', .9)); ce.rotation.x = Math.PI / 2; ce.position.set(W / 2, H, 7); sc.add(ce);
    outdoorView(sc, gx0, gx1, .9, 3.9);
    // 주방 카운터
    box(sc, gx0 - .1, 3.9, .1, '#e8d8bc', (gx0 - .1) / 2, 0, .06);
    sign(sc, 'EL DORADO', '엘도라도', 3.4, .8, '#2a1a14', '#ffe040', 2.5, 3.2, .12, { glow: 1, subc: '#fff4c0' });
    box(sc, 4.6, 1.05, .8, '#7a4a24', 2.4, 0, 1.0); box(sc, 4.8, .08, .95, '#8a5a30', 2.4, 1.05, 1.0, { r: .4 });
    for (let i = 0; i < 4; i++) cyl(sc, .16, .12, .04, '#f8f8f8', 1.0 + i * .9, 1.13, 1.0, 20);
    box(sc, 3.6, 1.2, .35, '#c8b090', 2.4, 1.6, .25); for (let i = 0; i < 3; i++) cyl(sc, .12, .12, .3, '#a8a8b0', 1.4 + i * 1, 1.8, .3, 14, { metal: .8, r: .3 });
    // 테이블
    const RT = [[150, 140], [270, 140], [390, 140], [150, 190], [270, 190], [390, 190]];
    const foodSlots = [];
    RT.forEach(([tx, ty], ti) => {
      const X = tx * K, Z = zOf('rest', ty - 4);
      box(sc, 1.5, .06, 1.0, '#f6f2e8', X, .74, Z, { r: .8 }); box(sc, 1.52, .22, 1.02, '#e2dac8', X, .52, Z, { r: .9 });
      for (const [dx, dz] of [[-.6, -.38], [.6, -.38], [-.6, .38], [.6, .38]]) box(sc, .06, .52, .06, '#5a3418', X + dx, 0, Z + dz);
      cyl(sc, .04, .05, .16, '#b8d8f0', X, .8, Z, 10); ball(sc, .06, '#e04060', X - .03, 1.0, Z); ball(sc, .05, '#f08030', X + .05, .98, Z + .02);
      const seats = [[-1.05, 0, Math.PI / 2], [1.05, 0, -Math.PI / 2], [0, -.75, 0], [0, .75, Math.PI]];
      seats.forEach(([dx, dz, ry], s) => {
        const c = new THREE.Group(); c.position.set(X + dx, 0, Z + dz); c.rotation.y = ry; sc.add(c);
        box(c, .46, .06, .44, '#8a5a30', 0, .45, 0); box(c, .46, .55, .06, '#7a4a24', 0, .5, -.21); for (const [a, b] of [[-.2, -.18], [.2, -.18], [-.2, .18], [.2, .18]]) box(c, .04, .45, .04, '#5a3418', a, 0, b);
        foodSlots.push({ x: X + dx * .45, z: Z + dz * .5, ti, s });
      });
    });
    const foodG = new THREE.Group(); sc.add(foodG);
    for (const [x] of RT.slice(0, 3)) { cyl(sc, .01, .01, 1.2, '#2a2a2a', x * K, 3.2, zOf('rest', 136), 6); const sh = cyl(sc, .35, .12, .3, '#e8c060', x * K, 2.9, zOf('rest', 136), 16, { r: .4 }); ball(sc, .08, '#fff4c0', x * K, 2.92, zOf('rest', 136), { e: '#fff4c0', ei: 3, cast: false }); const pl = new THREE.PointLight(0xffe0a0, 6, 6, 1.8); pl.position.set(x * K, 2.8, zOf('rest', 136)); sc.add(pl); }
    dyn.rest = { foodG, foodSlots };
    return sc;
  }
  function buildBath(fem) {
    const sc = baseScene({ sun: 1.2, hemi: 1.0, sky: 0xf4fbff });
    const W = 400 * K, H = 4.2;
    const wT = tileTex(fem ? '#f4e8ee' : '#e8f2f6', null, 6, fem ? '#e0c8d4' : '#c8dae4');
    const fT = tileTex(fem ? '#e0d0d8' : '#c8d8e0', null, 5, fem ? '#c8b0bc' : '#a8bcc8'); fT.wrapS = fT.wrapT = THREE.RepeatWrapping;
    const fl = new THREE.Mesh(new THREE.PlaneGeometry(W + 30, 21), T({ map: fT })); fT.repeat.set((W + 30) / 1.6, 21 / 1.6); fl.rotation.x = -Math.PI / 2; fl.position.set(W / 2, 0, 10.5); fl.receiveShadow = true; sc.add(fl);
    wT.wrapS = wT.wrapT = THREE.RepeatWrapping; wT.repeat.set((W + 30) / 1.8, H / 1.8);
    const wm = T({ map: wT });
    const vx0 = 150 * K, vx1 = 386 * K;
    wallWithWindow(sc, W, H, vx0, vx1, 1.8, 3.9, wm);
    outdoorView(sc, vx0, vx1, 1.8, 3.9);
    const ce = new THREE.Mesh(new THREE.PlaneGeometry(W + 30, 14), M('#fbfcff', .9)); ce.rotation.x = Math.PI / 2; ce.position.set(W / 2, H, 7); sc.add(ce);
    sign(sc, fem ? '♨ 여 탕 ♨' : '♨ 남 탕 ♨', null, 3.4, .5, fem ? '#c86890' : '#4878b0', '#ffffff', 96 * K, 3.55, .04, { glow: 1 });
    sign(sc, 'SPA VIEW', null, 2, .3, '#2a2a30', '#ffe8a0', (vx0 + vx1) / 2, 4.0, .05, { glow: 1 });
    // 샤워부스
    const booths = [];
    for (let i = 0; i < 3; i++) {
      const X = (58 + i * 30) * K;
      box(sc, 1.4, 2.5, .08, '#8a7a64', X, 0, .05);
      for (const s of [-1, 1]) box(sc, .06, 2.4, 1.2, '#8a7a64', X + s * .7, 0, .65);
      const gl = new THREE.Mesh(new THREE.PlaneGeometry(1.34, 2.3), new THREE.MeshPhysicalMaterial({ color: 0xe8f4fa, transparent: true, opacity: .35, roughness: .2 })); gl.position.set(X, 1.2, 1.25); sc.add(gl);
      cyl(sc, .12, .12, .04, '#c8a860', X, 2.1, .3, 14, { metal: .8 });
      sign(sc, String(i + 1), null, .3, .3, '#8a7a64', '#ffffff', X, 2.55, .1);
      const water = []; for (let k = 0; k < 10; k++) water.push(ball(sc, .02, new THREE.MeshBasicMaterial({ color: 0xa8d8f0 }), X, 2, .4, { cast: false }));
      booths.push({ X, water });
    }
    door(sc, 35, '락커룸', 'LOCKER', '#9aa4ae', fem ? '#c890a8' : '#7898b6', { w: 1.3 });
    // 탕
    const tx0 = 178 * K, tx1 = 352 * K, tz0 = zOf('bathM', 168), tz1 = zOf('bathM', 202);
    const tw = tx1 - tx0, td = tz1 - tz0;
    const rim = M('#8a96a2', .3);
    box(sc, tw + .4, .5, .2, rim, (tx0 + tx1) / 2, 0, tz0 - .1); box(sc, tw + .4, .5, .2, rim, (tx0 + tx1) / 2, 0, tz1 + .1);
    box(sc, .2, .5, td + .4, rim, tx0 - .1, 0, (tz0 + tz1) / 2); box(sc, .2, .5, td + .4, rim, tx1 + .1, 0, (tz0 + tz1) / 2);
    const wtr = new THREE.Mesh(new THREE.PlaneGeometry(tw, td, 24, 8), new THREE.MeshPhysicalMaterial({ color: 0x6ab8e0, roughness: .05, transparent: true, opacity: .78, metalness: .1 }));
    wtr.rotation.x = -Math.PI / 2; wtr.position.set((tx0 + tx1) / 2, .42, (tz0 + tz1) / 2); sc.add(wtr);
    box(sc, .7, 1.2, .5, '#7a868e', tx1 - 1.2, .4, tz0 + .1, { r: .4 });
    const steam = []; const stM = new THREE.SpriteMaterial({ map: canvasTex(64, 64, (c) => { const g = c.createRadialGradient(32, 32, 2, 32, 32, 30); g.addColorStop(0, 'rgba(255,255,255,.6)'); g.addColorStop(1, 'rgba(255,255,255,0)'); c.fillStyle = g; c.fillRect(0, 0, 64, 64); }), transparent: true, depthWrite: false });
    for (let i = 0; i < 14; i++) { const s = new THREE.Sprite(stM); s.scale.set(1.2, 1.2, 1); sc.add(s); steam.push(s); }
    // 조각상 (3D 인체 석상)
    const sX = 388 * K, sZ = zOf('bathM', 150) + .2;
    box(sc, 1.2, .3, 1.0, '#8a867e', sX, 0, sZ); box(sc, 1.0, .25, .8, '#b8b4ac', sX, .3, sZ);
    const stone = new Golfer({ gender: fem ? 'M' : 'F', skin: '#c8c4bc', hair: '#b8b4ac', hs: fem ? 'short' : 'long', shirt: '#c8c4bc', bottom: 'pants', pants: '#c8c4bc', cap: null, shoes: '#c8c4bc' });
    stone.root.traverse(o => { if (o.isMesh) { o.material = M('#cfcbc3', .55); o.castShadow = true; } });
    stone.club.visible = false; for (const k in stone.heads) stone.heads[k].visible = false;
    stone.poseStand(0); stone.root.position.set(sX, .55, sZ); stone.root.rotation.y = -.3; sc.add(stone.root);
    dyn[fem ? 'bathF' : 'bathM'] = { booths, wtr, steam, tub: { tx0, tx1, tz0, tz1 } };
    return sc;
  }
  function buildWC() {
    const sc = baseScene({ sun: 1.0, hemi: 1.0, sky: 0xf4f8ff });
    const fT = tileTex('#c8ccd0', '#bcc0c6', 2, '#00000025');
    room(sc, 400, { floorTex: fT, floorRep: 2, wall: '#eef2f4', h: 4.0, wainscot: '#d6dde2', trim: '#c8d0d8', wsH: 1.6, cornice: '#aab4c0', ceil: '#fbfcff' });
    sign(sc, 'RESTROOM 화장실', null, 4, .5, '#2a3440', '#ffffff', 200 * K, 3.5, .04, { glow: 1 });
    door(sc, 92, '男 남자', null, '#2e5ea8', '#3e6eb8'); door(sc, 318, '女 여자', null, '#c83a6a', '#d84a7a');
    box(sc, 5.8, 2.1, .04, '#9aa4ae', 200 * K, 1.75, .03, { cast: false });
    box(sc, 5.5, 1.85, .02, new THREE.MeshStandardMaterial({ color: 0xdff0fa, roughness: .12, metalness: .6, emissive: 0x3a4a55 }), 200 * K, 1.87, .06, { cast: false });
    box(sc, 5.8, .9, .6, '#d8dee4', 200 * K, 0, .35); box(sc, 6, .08, .65, '#f4f4f4', 200 * K, .9, .35, { r: .2 });
    dyn.wc = { sinks: [] };
    for (const x of [170, 232]) { const X = x * K; cyl(sc, .3, .22, .12, '#c8dce8', X, .88, .4, 20, { r: .1 }); cyl(sc, .025, .025, .3, '#b8c0c8', X, .95, .15, 8, { metal: .9, r: .2 }); box(sc, .04, .04, .18, '#b8c0c8', X, 1.22, .22, { metal: .9 });
      const drops = []; for (let k = 0; k < 6; k++) drops.push(ball(sc, .015, new THREE.MeshBasicMaterial({ color: 0x7ac0f0 }), X, 1.1, .3, { cast: false })); dyn.wc.sinks.push({ X, drops }); }
    cyl(sc, .05, .05, .2, '#f0f0f0', 196 * K, .95, .3, 10); cyl(sc, .03, .03, .16, '#e04060', 250 * K, .95, .3, 8); cyl(sc, .03, .03, .14, '#40a0e0', 256 * K, .95, .3, 8);
    return sc;
  }
  function get(name) {
    if (scenes[name]) return scenes[name];
    const sc = name === 'front' ? buildFront() : name === 'lobby' ? buildLobby() : name === 'locker' ? buildLocker(false) : name === 'lockerF' ? buildLocker(true) : name === 'rest' ? buildRest() : name === 'bathM' ? buildBath(false) : name === 'bathF' ? buildBath(true) : buildWC();
    sc.userData.people = new Map();
    return (scenes[name] = sc);
  }

  // ---------- 사람 포즈 ----------
  function person(sc, key, spec) {
    const sig = atlasKey(spec);
    const P = sc.userData.people;
    let g = P.get(key);
    if (g && g.sig !== sig) { sc.remove(g.root); g = null; }
    if (!g) { g = new Puppet(spec); sc.add(g.root); P.set(key, g); }
    g.seen = true; return g;
  }
  function limbs(g, hands, feet, armPole, legPole) {
    const S = g.S;
    g.root.updateMatrixWorld(true);
    const inv = new THREE.Matrix4().copy(g.root.matrixWorld).invert();
    const sh = [V(.17 * S, .43, 0), V(-.17 * S, .43, 0)].map(p => p.applyMatrix4(g.chest.matrixWorld).applyMatrix4(inv));
    for (let i = 0; i < 2; i++) { g.elbow[i].position.copy(g.ik2(sh[i], hands[i], g.uArm[i], g.fArm[i], .27 * S, .26 * S, armPole[i])); g.shoulderJ[i].position.copy(sh[i]); g.hand[i].position.copy(hands[i]); }
    const hip = [V(.09 * S, 0, 0), V(-.09 * S, 0, 0)].map(p => p.applyMatrix4(g.pelvis.matrixWorld).applyMatrix4(inv));
    for (let i = 0; i < 2; i++) { g.knee[i].position.copy(g.ik2(hip[i], feet[i], g.thigh[i], g.shin[i], .4 * S, .4 * S, legPole)); g.foot[i].position.copy(feet[i]).add(V(0, -.07, 0)); g.foot[i].rotation.set(0, i ? .12 : -.12, 0); }
  }
  function poseWalk(g, moving, dt, cupOn) {
    const S = g.S; g.amt = (g.amt || 0) + ((moving ? 1 : 0) - (g.amt || 0)) * Math.min(1, dt * 8);
    const a = g.amt; if (moving) g.ph += dt * 9.5;
    const sw = Math.sin(g.ph) * a, bob = Math.abs(Math.cos(g.ph)) * .035 * a;
    g.pelvis.position.set(0, .9 * S + bob - .02 * a, 0); g.pelvis.rotation.set(0, sw * .15, 0);
    g.chest.rotation.set(.03 + .05 * a, -sw * .22, 0); g.neck.rotation.set(-.04, sw * .1, 0);
    g.root.updateMatrixWorld(true);
    const hands = [V(.21 * S, .82 * S, -sw * .26), V(-.21 * S, .82 * S, sw * .26)];
    if (cupOn) hands[0].set(.18 * S, 1.02 * S, .22);
    const lift = i => Math.max(0, (i ? -1 : 1) * Math.cos(g.ph)) * .09 * a;
    const feet = [V(.1 * S, .07 + lift(0), sw * .3), V(-.1 * S, .07 + lift(1), -sw * .3)];
    limbs(g, hands, feet, [V(.5, 0, -1), V(-.5, 0, -1)], V(0, 0, 1));
    if (cupOn) { g.cup.visible = true; g.cup.position.copy(hands[0]).add(V(0, -.02, .04)); } else g.cup.visible = false;
  }
  function poseSit(g) {
    const S = g.S;
    g.pelvis.position.set(0, .52, -.05); g.pelvis.rotation.set(0, 0, 0); g.chest.rotation.set(.08, 0, 0); g.neck.rotation.set(.12, 0, 0);
    g.root.updateMatrixWorld(true);
    limbs(g, [V(.2 * S, .8, .38), V(-.2 * S, .8, .38)], [V(.12 * S, .07, .42), V(-.12 * S, .07, .42)], [V(.8, -.5, -.3), V(-.8, -.5, -.3)], V(0, 1, 1));
    g.cup.visible = false;
  }

  // ---------- 그리기 ----------
  function setCamera(name, Sx, Wl, Hl, dt) {
    const w = SC[name].w * K, por = Wl < Hl * 1.1;
    const visH = por ? 9 : 6.2, fov = 40;
    const D = visH / 2 / Math.tan(THREE.MathUtils.degToRad(fov / 2));
    const halfW = visH / 2 * cam.aspect;
    let tx = Sx.camX != null ? Sx.camX : (Sx.P ? Sx.P.x * K : w / 2);
    tx = w <= halfW * 2 ? w / 2 : Math.max(halfW, Math.min(w - halfW, tx));
    if (camX == null || curName !== name) camX = tx;
    camX += (tx - camX) * Math.min(1, dt * 5);
    const lookZ = por ? 3.2 : 2.8;
    cam.fov = fov; cam.updateProjectionMatrix();
    if (name === 'front' && Sx.orbit != null) {
      const a = Sx.orbit; cam.position.set(w / 2 + Math.sin(a) * 14, 4 + Math.sin(a * .7) * 1.2, 16 + Math.cos(a) * 4); cam.lookAt(w / 2 - 1, 3, -1);
    } else {
      cam.position.set(camX, por ? 3.2 : 3.1, lookZ + D * .98); cam.lookAt(camX, por ? 1.65 : 1.75, lookZ * .4);
    }
    cam.updateMatrixWorld();
  }

  const api = {};
  api.cam = cam;
  api.K = K;
  api.zOf = zOf;
  api.proj = (name, x, y, h, Wl, Hl) => { tmp.set(x * K, h, zOf(name, y)).project(cam); return { x: (tmp.x * .5 + .5) * Wl, y: (-tmp.y * .5 + .5) * Hl, vis: tmp.z < 1 }; };
  const ray = new THREE.Raycaster(), ndc = new THREE.Vector2();
  api.pick = (name, sx, sy, Wl, Hl) => {
    ndc.set(sx / Wl * 2 - 1, -(sy / Hl) * 2 + 1); ray.setFromCamera(ndc, cam);
    const o = ray.ray.origin, d = ray.ray.direction;
    // 벽(z=0) 먼저, 아니면 바닥(y=0)
    if (d.z < 0) { const t = -o.z / d.z, y = o.y + d.y * t; if (y > 0 && t > 0) { const X = o.x + d.x * t; return { x: X / K, y: SC[name].y0 + 2, wall: 1, h: y }; } }
    if (d.y >= 0) return null;
    const t = -o.y / d.y, X = o.x + d.x * t, Z = o.z + d.z * t;
    return { x: X / K, y: SC[name].y0 + (Z - Z0) / KZ };
  };

  api.draw = function (name, Sx, Wl, Hl, dt) {
    const sc = get(name);
    if (curName !== name) { curName = name; }
    cur = sc;
    cam.aspect = Wl / Hl;
    setCamera(name, Sx, Wl, Hl, dt);
    const t = Sx.time;
    for (const g of sc.userData.people.values()) g.seen = false;
    // 사람들
    for (const e of Sx.ents) {
      const g = person(sc, e.key, e.pup || { who: 'player', look: e.look });
      const X = e.x * K, Z = e.z != null ? e.z : zOf(name, e.y);
      { const rp = g.root.position, ly = e.lift || 0; if (!g.placed || Math.abs(rp.x - X) + Math.abs(rp.z - Z) > .9) { rp.set(X, ly, Z); g.placed = 1; } else { const kk = 1 - Math.exp(-dt * 22); rp.x += (X - rp.x) * kk; rp.z += (Z - rp.z) * kk; rp.y += (ly - rp.y) * kk; } }
      g.update(dt, { mv: !!e.mv, back: !!e.up || e.face === Math.PI, sit: !!e.sit, dir: e.up ? 0 : (e.dir || 0), yaw: e.sit ? (e.face === Math.PI / 2 ? 1.2 : e.face === -Math.PI / 2 ? -1.2 : e.face === Math.PI ? Math.PI : 0) : e.face === 0 ? 0 : undefined, cup: !!e.cup }, cam);
      g.root.visible = true;
    }
    for (const g of sc.userData.people.values()) if (!g.seen) g.root.visible = false;
    // 씬별 움직임
    if (name === 'front') {
      const f = dyn.front; f.drops.forEach((d, i) => { const ph = (t * .9 + i / f.drops.length) % 1, a = i / f.drops.length * 6.283; d.position.set(f.fX + Math.cos(a) * ph * .9, 1.5 + ph * .6 - ph * ph * 1.6, f.fZ + Math.sin(a) * ph * .9); });
      const c = dyn.car; if (Sx.car) { c.visible = true; const nx = Sx.car.x * K; if (dyn.carX != null && Math.abs(nx - dyn.carX) > 1e-4) dyn.carFace = nx > dyn.carX ? -1 : 1; dyn.carX = nx; dyn.carBody.scale.x = dyn.carFace || -1; const mv = dyn.carPrev != null && Math.abs(nx - dyn.carPrev) > 1e-4; dyn.carPrev = nx; c.position.set(Math.max(nx, -6), mv ? Math.abs(Math.sin(t * 22)) * .012 : 0, .35); } else c.visible = false;
    }
    if (name === 'lobby') {
      dyn.lamps.forEach(l => { const on = Sx.checked; l.material.color.set(on ? 0x40e040 : 0xe04040); if (l.material.emissive) l.material.emissive.set(on ? 0x40e040 : 0xe04040); });
      const mk = JSON.stringify(Sx.missions || []);
      if (dyn.missionTex.userData.k !== mk) { dyn.missionTex.userData.k = mk; const c = dyn.missionTex.userData.g; c.fillStyle = '#e8dcb0'; c.fillRect(0, 0, 256, 256); (Sx.missions || []).slice(0, 3).forEach((m, i) => { c.fillStyle = m.done ? '#30a050' : '#c83020'; c.fillRect(24, 40 + i * 70, 36, 36); c.fillStyle = '#5a4a30'; c.font = '700 26px sans-serif'; c.fillText((m.n || '').slice(0, 7), 74, 68 + i * 70); }); dyn.missionTex.needsUpdate = true; }
    }
    if (name === 'locker' || name === 'lockerF') {
      const L = dyn[name].lockers;
      L.forEach((l, i) => {
        const num = String(Sx.lockerBase + i), me = i === Sx.lockerIdx;
        const k = num + me;
        if (l.t.userData.k !== k) { l.t.userData.k = k; const c = l.t.userData.g; c.fillStyle = '#5a7896'; c.fillRect(0, 0, 128, 256); c.fillStyle = '#3a5876'; for (let v = 0; v < 6; v++) c.fillRect(20, 24 + v * 10, 88, 4); c.fillStyle = me ? '#ffe040' : '#e8f0f8'; c.font = '900 34px sans-serif'; c.textAlign = 'center'; c.fillText(num, 64, 120); c.fillStyle = '#c8d0d8'; c.fillRect(100, 140, 8, 30); l.t.needsUpdate = true; }
        const open = me && Sx.lockerOpen;
        l.dp.rotation.y += ((open ? -1.9 : 0) - l.dp.rotation.y) * Math.min(1, dt * 8);
        l.hi.material.opacity = me && !Sx.lockerOpen ? (Math.floor(t * 4) % 2 ? .55 : .15) : 0;
        if (me && l.clothes.userData.k !== String(Sx.changed)) { l.clothes.userData.k = String(Sx.changed); l.clothes.clear(); if (!Sx.changed) { box(l.clothes, .3, 1.2, .1, '#e03030', -.25, .8, 0); box(l.clothes, .3, 1.2, .1, '#f4f4f4', .15, .8, 0); } else { box(l.clothes, .35, 1.2, .1, '#6a7a90', -.1, .8, 0); box(l.clothes, .5, .35, .3, '#a0602c', 0, .1, 0); } }
        l.clothes.visible = me && Sx.lockerOpen;
      });
    }
    if (name === 'rest') {
      const r = dyn.rest, k = JSON.stringify(Sx.foods || []);
      if (r.foodG.userData.k !== k) { r.foodG.userData.k = k; r.foodG.clear();
        for (const f of (Sx.foods || [])) { const sl = r.foodSlots.find(o => o.ti === f.t && o.s === f.s); if (!sl) continue; const m = f.m;
          if (m.dr) { cyl(r.foodG, .04, .035, m.cup === 'bottle' ? .26 : .13, m.cc || m.c, sl.x, .77, sl.z, 12); }
          else { cyl(r.foodG, .16, .12, .05, m.cup === 'plate' ? '#f8f8f8' : '#f0ece4', sl.x, .77, sl.z, 20); cyl(r.foodG, .12, .12, .05, m.c, sl.x, .8, sl.z, 18); } } }
    }
    if (name === 'bathM' || name === 'bathF') {
      const b = dyn[name];
      b.booths.forEach((bo, i) => { const busy = Sx.booth && Sx.booth[i]; bo.water.forEach((d, k) => { d.visible = !!busy; const ph = (t * 1.6 + k / 10) % 1; d.position.set(bo.X - .2 + (k % 5) * .1, 2.05 - ph * 2, .35 + (k % 3) * .05); }); });
      const p = b.wtr.geometry.attributes.position; for (let i = 0; i < p.count; i++) p.setZ(i, Math.sin(p.getX(i) * 3 + t * 2) * .012 + Math.cos(p.getY(i) * 4 - t * 1.5) * .01); p.needsUpdate = true;
      b.steam.forEach((s, i) => { const ph = (t * .2 + i / b.steam.length) % 1; s.position.set(b.tub.tx0 + ((i * 1.37) % (b.tub.tx1 - b.tub.tx0)), .6 + ph * 2.2, b.tub.tz0 + ((i * .71) % (b.tub.tz1 - b.tub.tz0))); s.material.opacity = .5 * (1 - ph); s.scale.setScalar(.8 + ph * 1.6); });
    }
    if (name === 'wc') {
      dyn.wc.sinks.forEach(s => { const on = Sx.wcfx && Math.abs(Sx.wcfx.x * K - s.X) < .5; s.drops.forEach((d, k) => { d.visible = !!on; const ph = (t * 2 + k / 6) % 1; d.position.set(s.X + (k % 2) * .02, 1.2 - ph * .3, .28); }); });
    }
    const sl = sc.userData.sunL; if (sl) { const fx = camX; sl.position.set(fx - 6, 14, 18); sl.target.position.set(fx, 0, 2); sl.target.updateMatrixWorld(); }
    R.render(sc, cam);
  };
  return api;
}
