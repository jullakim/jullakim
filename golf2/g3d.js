// 나이스샷! 건백이 2 — 1편 게임(로직·조작·UI) 그대로 + 제주 원정기 3D 그래픽
import * as THREE from 'three';
import { S } from './js3d/course.js';
import { buildSplat, buildTerrainGeometry, bakeTreeAO, terrainMaterial } from './js3d/terrain.js';
import { noiseTexture, waterNormalTexture } from './js3d/textures.js';
import { makeTreeKit } from './js3d/trees.js';
import { makeSky } from './js3d/sky.js';
import { makeHeightTexture, waterMaterial } from './js3d/water.js';
import { Golfer } from './js3d/golfer.js?v=2.8.0';
import { GrassField } from './js3d/grass.js';
import { makeNoise, rng } from './js3d/util.js';
import { Puppet, atlasKey, getAtlas, drawPuppet2D } from './puppet3d.js?v=2.11.0';
import { makeRooms } from './rooms3d.js?v=2.11.0';

const G = { ok: false, active: false, aimLock: null };
let R, cam, pmrem, shared, sunDir, sunL;
let world = null;
let builtFor = null, HOref = null;
const tmpV = new THREE.Vector3();
const sstep = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

G.init = function (stage) {
  if (G.ok) return true;
  try {
    const cv = document.createElement('canvas');
    cv.id = 'g3d';
    cv.style.cssText = 'position:absolute;left:0;top:0;width:100%;height:100%;display:none';
    stage.insertBefore(cv, stage.firstChild);
    R = new THREE.WebGLRenderer({ canvas: cv, antialias: true, powerPreference: 'high-performance' });
    R.setPixelRatio(Math.min(window.devicePixelRatio || 1, 3));
    R.shadowMap.enabled = true; R.shadowMap.type = THREE.PCFSoftShadowMap;
    R.toneMapping = THREE.ACESFilmicToneMapping; R.toneMappingExposure = 0.92;
    R.outputColorSpace = THREE.SRGBColorSpace;
    pmrem = new THREE.PMREMGenerator(R);
    cam = new THREE.PerspectiveCamera(50, 16 / 9, 0.08, 40000);
    shared = { noise: noiseTexture(256, 3), wn: waterNormalTexture(256, 9), kit: makeTreeKit(2) };
    shared.noise.anisotropy = 8;
    const az = THREE.MathUtils.degToRad(215), el = THREE.MathUtils.degToRad(34);
    sunDir = new THREE.Vector3(Math.sin(az) * Math.cos(el), Math.sin(el), -Math.cos(az) * Math.cos(el)).normalize();
    G.rooms = makeRooms({ R, shared, sunDir, convLook, pmrem });
    G.ok = true;
  } catch (e) { console.warn('3D 초기화 실패', e); G.ok = false; }
  return G.ok;
};

// ---------- 1편 홀 → 3D 코스 어댑터 ----------
function makeHole(h, api) {
  const N = makeNoise(1000 + (h.seed % 9973)), N2 = makeNoise(77 + (h.seed % 3571));
  const M = 30;
  const seaX = x => h.seaSide < 0 ? 50 - x : h.seaSide > 0 ? x - (h.WW - 50) : -1e9; // >0 = 바다 안쪽
  const h0 = api.heightAt(h.pin.x, h.pin.y);
  return {
    def: { no: 1, trees: 1 }, fw: 72,
    bounds: { xmin: -M, xmax: h.WW + M, zmin: -M, zmax: h.WH + M },
    tee: [h.T.x, h.T.y], gc: [h.G.x, h.G.y], gr: [h.R, h.R * 1.12],
    tangentAt() { const dx = h.C.x - h.T.x, dz = h.C.y - h.T.y, l = Math.hypot(dx, dz) || 1; return [dx / l, dz / l]; },
    coastDist(x) { return seaX(x); },
    surface(x, z) {
      const wf = [0, 0, 0, 0], w2 = [0, 0, 0, 0];
      const sx = seaX(x);
      if (sx > 0) return { t: S.SEA, wf, w2 };
      if (sx > -10) { wf[2] = 1; return { t: S.SAND, wf, w2 }; }
      const t = api.terrainAt(x, z);
      let st;
      switch (t) {
        case api.T.FW: st = S.FAIRWAY; wf[0] = 1; break;
        case api.T.TEE: st = S.TEE; wf[0] = 1; break;
        case api.T.GR: st = S.GREEN; wf[1] = 1; break;
        case api.T.FR: st = S.FRINGE; wf[3] = 1; break;
        case api.T.BK: st = S.SAND; wf[2] = 1; break;
        case api.T.WA: st = S.WATER; wf[2] = .35; break;
        case api.T.CP: st = S.PATH; w2[0] = 1; break;
        case api.T.RO: st = S.ROUGH; break;
        default: st = S.DEEP; w2[1] = 1;
      }
      return { t: st, wf, w2 };
    },
    height(x, z) {
      let v = 0;
      const gd = Math.hypot(x - h.G.x, (z - h.G.y) / 1.12);
      if (gd < h.R + 7) {
        const w = 1 - sstep(h.R - 1, h.R + 7, gd);
        v += (Math.max(-.8, Math.min(.8, (api.heightAt(x, z) - h0) * .3)) + .3) * w;
      }
      if (h.tees) for (const k in h.tees) { const q = h.tees[k], d = Math.max(Math.abs(x - q.x) / 4.5, Math.abs(z - q.y) / 6); if (d < 1.6) v += .28 * (1 - sstep(.9, 1.6, d)); }
      for (const b of h.bunkers) { const d = Math.hypot(x - b.x, z - b.y) / b.r; if (d < 1.35) v += d < 1 ? -.55 * (1 - d * d) - .05 : .15 * Math.sin((d - 1) / .35 * Math.PI); }
      if (h.water) { const d = Math.hypot((x - h.water.x) * .85, z - h.water.y) / h.water.r; if (d < 1.25) v += d < 1 ? -.7 - 1.3 * (1 - d * d) : -.7 * (1 - sstep(1, 1.25, d)); }
      const p = api.poly(Math.min(h.WW, Math.max(0, x)), Math.min(h.WH, Math.max(0, z)));
      const out = Math.max(0, -x, x - h.WW, -z, z - h.WH);
      const lat = p.d + out;
      if (lat > 66) {
        const m = sstep(66, 110, lat), far = sstep(110, 600, lat);
        v += m * (1.2 + N.fbm(x * .012, z * .012, 4) * 5 + N2(x * .05, z * .05) * .8) + far * (10 + N.fbm(x * .003 + 7, z * .003, 4) * 38);
      }
      const sx = seaX(x);
      if (sx > -14) { const k = sstep(-14, 0, sx); v = v * (1 - k) + (-.4 - Math.max(0, sx) * .08) * k; }
      return v;
    },
  };
}

function disposeWorld() {
  if (!world) return;
  world.scene.traverse(o => { if (o.isMesh && o.geometry && !o.userData.keep) o.geometry.dispose(); });
  world = null;
}

function convLook(L) {
  L = L || {};
  const F = L.gender === 'F';
  return {
    gender: F ? 'F' : 'M', skin: L.skin || '#f1c6a4', hair: (F ? L.hairF : L.hairM) || '#2a1c16',
    hs: F ? (L.hs === 'twin' ? 'twin' : L.hs === 'short' ? 'bob' : L.hs === 'wave' ? 'wave' : 'long') : (L.hs || 'short'), eye: L.eye, sleeve: L.sleeve, ribbon: L.ribbon, shades: L.shades, shirt: L.shirt || '#2f6fd6',
    bottom: F && L.bottom === 'mini' ? 'mini' : 'pants', pants: L.pants || '#27324a',
    cap: L.capType === 'none' ? null : L.capType === 'visor' ? null : (L.cap || null), visor: L.capType === 'visor' ? (L.cap || '#ffffff') : null,
    shoes: L.shoes || '#f4f4f4', vneck: L.vneck ? 1 : 0,
  };
}

const CLUBK = { DR: ['wood', 1.12], W: ['wood', 1.06], UT: ['wood', 1.0], '4I': ['iron', .98], '5I': ['iron', .97], '6I': ['iron', .96], '7I': ['iron', .95], '8I': ['iron', .94], '9I': ['iron', .93], PW: ['iron', .91], AW: ['iron', .9], SW: ['iron', .89], PT: ['putter', .86] };

function makeRange(h, TH) {
  const N = makeNoise(99 + (h.seed % 777)), rings = 26, segs = 180, R0 = 1500, R1 = 7000;
  const cx = h.WW / 2, cz = h.WH / 2, pos = [], col = [], idx = [];
  const hz = new THREE.Color(0xb9cfe2), lo = new THREE.Color(0x3b5a3c), mid = new THREE.Color(0x5f7468), snowC = new THREE.Color(0xffffff);
  const Hm = TH.halla ? 700 : TH.sea ? 260 : 560;
  for (let i = 0; i <= rings; i++) {
    const t = i / rings, rr = R0 + (R1 - R0) * t;
    for (let j = 0; j <= segs; j++) {
      const a = j / segs * Math.PI * 2, x = Math.cos(a) * rr, z = Math.sin(a) * rr;
      let y = (N.fbm(x * .0009, z * .0009, 5) * .5 + .5) * Hm * sstep(0, .25, t) * (1.2 - t * .4);
      if (h.seaSide && Math.sign(x) === h.seaSide) y = -60;
      if (TH.halla) { const ha = h.halla || 0, d = Math.hypot(x - Math.cos(ha) * 5200, z - Math.sin(ha) * 5200); y += 1750 * Math.exp(-((d / 2800) ** 2)); }
      pos.push(cx + x, y - 30, cz + z);
      const c = lo.clone().lerp(mid, sstep(150, 600, y));
      if (TH.snow || TH.halla) c.lerp(snowC, sstep(TH.halla ? 1350 : 420, TH.halla ? 1650 : 650, y));
      c.lerp(hz, .3 + .5 * t);
      col.push(c.r, c.g, c.b);
    }
  }
  for (let i = 0; i < rings; i++) for (let j = 0; j < segs; j++) { const a = i * (segs + 1) + j, b = a + segs + 1; idx.push(a, b, a + 1, a + 1, b, b + 1); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setIndex(idx); g.computeVertexNormals();
  return new THREE.Mesh(g, new THREE.MeshLambertMaterial({ vertexColors: true, fog: false, side: THREE.DoubleSide }));
}

G.build = function (h, api) {
  disposeWorld();
  HOref = h; builtFor = api.OFF;
  const hole = makeHole(h, api);
  const sc = new THREE.Scene();
  const TH = api.theme();
  const sky = makeSky(sunDir, { zenith: 0x2a68bd, horizon: 0xc0d8ea }); sc.add(sky);
  const env = new THREE.Scene(); env.add(makeSky(sunDir, { zenith: 0x2a68bd, horizon: 0xc0d8ea, radius: 500, clouds: .6 }));
  const envRT = pmrem.fromScene(env, 0, .1, 2000);
  sc.environment = envRT.texture; sc.environmentIntensity = .55;
  sc.fog = new THREE.FogExp2(0xb8d0e4, .0011);
  sc.add(new THREE.HemisphereLight(0xcfe3ff, 0x55603a, .55));
  sunL = new THREE.DirectionalLight(0xfff1dc, 3.1);
  sunL.castShadow = true; sunL.shadow.mapSize.set(2048, 2048);
  const scm = sunL.shadow.camera; scm.left = -45; scm.right = 45; scm.top = 45; scm.bottom = -45; scm.near = 1; scm.far = 600;
  sunL.shadow.bias = -0.0004; sunL.shadow.normalBias = .6;
  sc.add(sunL, sunL.target);
  // 지형
  const splat = buildSplat(hole, 1.7);
  const geo = buildTerrainGeometry(hole, 2);
  // 나무: 1편 나무 자리 그대로 + 코스 밖 숲
  const kit = shared.kit, r = rng(h.seed ^ 0x2545f), list = [];
  const addTree = (x, z, lod, big) => {
    const vi = r() < .6 ? (r() * 6 | 0) : 6 + (r() * 4 | 0), v = kit.variants[vi], s = (big ? .85 : .75) + r() * .45;
    list.push({ x, z, y: hole.height(x, z) - .1, r: v.R * s, h: v.H * s, v: vi, sc: s, rot: r() * 6.283, lod });
  };
  for (const t of (h.treeL || [])) {
    if (t.reed) continue;
    const s = hole.surface(t.x, t.y); if (s.t === S.SEA || s.t === S.SAND) continue;
    addTree(t.x, t.y, api.poly(t.x, t.y).d < 130 ? 0 : 1);
  }
  for (let n = 0; n < 9000 && list.length < 1500; n++) {
    const x = -450 + r() * (h.WW + 900), z = -450 + r() * (h.WH + 900);
    const out = Math.max(-x, x - h.WW, -z, z - h.WH); if (out < 8) continue;
    if (hole.coastDist(x) > -25) continue;
    if (r() > .75 * (1 - Math.min(1, out / 480))) continue;
    addTree(x, z, 1, true);
  }
  bakeTreeAO(geo, list);
  const ground = new THREE.Mesh(geo, terrainMaterial(hole, splat, shared.noise)); ground.receiveShadow = true; sc.add(ground);
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), sv = new THREE.Vector3(), pv = new THREE.Vector3();
  kit.variants.forEach((v, vi) => {
    for (const lod of [0, 1]) {
      const L = list.filter(t => t.v === vi && t.lod === lod); if (!L.length) continue;
      const parts = lod === 0 ? [[v.wood, v.wmat], [v.hull, v.hmat], [v.fol, v.fmat]] : [[v.wood, v.wmat], [v.hull, v.hmat]];
      for (const [g2, mt] of parts) {
        const im = new THREE.InstancedMesh(g2, mt, L.length); im.userData.keep = 1;
        L.forEach((t, i) => { q.setFromEuler(new THREE.Euler(0, t.rot, 0)); const k = lod ? 1.06 : 1; sv.set(t.sc * k, t.sc * (.92 + (i % 5) * .04), t.sc * k); pv.set(t.x, t.y, t.z); m4.compose(pv, q, sv); im.setMatrixAt(i, m4); });
        im.castShadow = lod === 0; im.receiveShadow = true; im.frustumCulled = false;
        if (g2 === v.fol) im.customDepthMaterial = v.dmat;
        sc.add(im);
      }
    }
  });
  // 물
  const ht = makeHeightTexture(hole, .5), waters = [];
  const zen = new THREE.Color(0x2a68bd), hor = new THREE.Color(0xc0d8ea);
  if (h.water) {
    const g2 = new THREE.CircleGeometry(1, 64); g2.rotateX(-Math.PI / 2);
    const w = new THREE.Mesh(g2, waterMaterial({ normalTex: shared.wn, heightTex: ht.tex, heightRect: ht.rect, sunDir, level: -.42, deep: 0x16332c, shallow: 0x4a7a5c, foam: .25, scale: 1.6 }));
    w.scale.set(h.water.r / .85 * 1.1, 1, h.water.r * 1.1); w.position.set(h.water.x, -.42, h.water.y); sc.add(w); waters.push(w);
  }
  if (h.seaSide) {
    const w = new THREE.Mesh(new THREE.CircleGeometry(9000, 96), waterMaterial({ normalTex: shared.wn, heightTex: ht.tex, heightRect: ht.rect, sunDir, level: -.6, deep: 0x0b3a57, shallow: 0x2f8f93, foam: 1 }));
    w.rotation.x = -Math.PI / 2; w.position.y = -.6; sc.add(w); waters.push(w);
  }
  for (const w of waters) { w.material.uniforms.uSkyZen.value.copy(zen); w.material.uniforms.uSkyHor.value.copy(hor); }
  sc.add(makeRange(h, TH));
  // 깃발·컵
  const px = h.pin.x, pz = h.pin.y, py = hole.height(px, pz);
  const flag = new THREE.Group(); flag.position.set(px, py, pz);
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(.022, .022, 2.4, 8), new THREE.MeshStandardMaterial({ color: 0xf4f4f0, roughness: .4 }));
  pole.position.y = 1.2; pole.castShadow = true; flag.add(pole);
  const fg = new THREE.PlaneGeometry(.7, .46, 10, 4); fg.translate(.35, 0, 0);
  const cloth = new THREE.Mesh(fg, new THREE.MeshStandardMaterial({ color: 0xe8262b, side: THREE.DoubleSide, roughness: .7 }));
  cloth.position.y = 2.15; cloth.castShadow = true; flag.add(cloth);
  const cup = new THREE.Mesh(new THREE.CircleGeometry(.09, 24), new THREE.MeshBasicMaterial({ color: 0x0b0d0b })); cup.rotation.x = -Math.PI / 2; cup.position.y = .015; flag.add(cup);
  const rim = new THREE.Mesh(new THREE.RingGeometry(.09, .11, 24), new THREE.MeshStandardMaterial({ color: 0xf0f0f0 })); rim.rotation.x = -Math.PI / 2; rim.position.y = .014; flag.add(rim);
  sc.add(flag);
  // 티마커 · OB 말뚝
  for (const [k, q2] of Object.entries(h.tees || {})) for (const sd of [-1, 1]) {
    const x = q2.x + sd * 3, z = q2.y - 3, y = hole.height(x, z);
    const mk = new THREE.Mesh(new THREE.SphereGeometry(.09, 14, 10), new THREE.MeshStandardMaterial({ color: api.TEES[k].c, roughness: .35 }));
    mk.position.set(x, y + .1, z); mk.castShadow = true; sc.add(mk);
  }
  const posts = [];
  for (let s2 = 0; s2 < h.total - 1; s2 += 11) { const a = api.polyAt(s2), b2 = api.polyAt(s2 + 1); const dx = b2.x - a.x, dy = b2.y - a.y, l = Math.hypot(dx, dy) || 1;
    for (const sd of [-1, 1]) { const x = a.x - dy / l * 99.5 * sd, y = a.y + dx / l * 99.5 * sd; if (x < 1 || y < 1 || x > h.WW - 1 || y > h.WH - 1) continue; if (Math.hypot(x - h.G.x, y - h.G.y) < h.R + 30 && s2 < h.total - 10) continue; if (hole.coastDist(x) > -12) continue; posts.push([x, y]); } }
  if (posts.length) {
    const sg = new THREE.CylinderGeometry(.05, .05, 1, 6); sg.translate(0, .5, 0);
    const pm = new THREE.InstancedMesh(sg, new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: .5 }), posts.length);
    posts.forEach(([x, y], i) => { m4.compose(pv.set(x, hole.height(x, y), y), q.identity(), sv.set(1, 1, 1)); pm.setMatrixAt(i, m4); }); pm.castShadow = true; sc.add(pm);
  }
  // 공
  const ball = new THREE.Mesh(new THREE.SphereGeometry(1, 20, 14), new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: .35, emissive: 0x222222 }));
  ball.castShadow = true; sc.add(ball);
  const bshadow = new THREE.Mesh(new THREE.CircleGeometry(1, 20), new THREE.MeshBasicMaterial({ color: 0, transparent: true, opacity: .3, depthWrite: false }));
  bshadow.rotation.x = -Math.PI / 2; sc.add(bshadow);
  const grass = new GrassField(sc, hole, 5000);
  world = { scene: sc, hole, sky, flag, cloth, clothBase: fg.attributes.position.array.slice(), waters, ball, bshadow, grass, golfers: new Map(), ground };
  G.gh = (x, z) => hole.height(x, z);
  G.cam = null;
};

G.gh = () => 0;
G.show = function (on) { if (!G.ok) return; if (on !== G.active) { G.active = on; R.domElement.style.display = on ? 'block' : 'none'; } };
// 느린 기기에서는 해상도를 자동으로 낮춰 부드럽게 유지
let _pr = Math.min(window.devicePixelRatio || 1, 3), _acc = 0, _n = 0;
G.perf = function (dt) { _acc += dt; if (++_n < 40) return; const avg = _acc / _n; _acc = 0; _n = 0; if (avg > .026 && _pr > 1) { _pr = Math.max(1, _pr - .25); R.setPixelRatio(_pr); if (G._w) R.setSize(G._w, G._h, false); } };
G.resize = function (w, h) { if (!G.ok) return; G._w = w; G._h = h; R.setSize(w, h, false); cam.aspect = w / h; cam.updateProjectionMatrix(); };
G.proj = function (x, y, z, W, H) {
  tmpV.set(x, G.gh(x, y) + (z || 0), y).project(cam);
  return { x: (tmpV.x * .5 + .5) * W, y: (-tmpV.y * .5 + .5) * H, vis: tmpV.z < 1 && tmpV.z > -1 };
};
const ray = new THREE.Raycaster(), ndc = new THREE.Vector2();
G.pick = function (sx, sy, W, H) {
  if (!world) return null;
  ndc.set(sx / W * 2 - 1, -(sy / H) * 2 + 1); ray.setFromCamera(ndc, cam);
  const hit = ray.intersectObject(world.ground, false)[0];
  if (hit) return { x: hit.point.x, y: hit.point.z };
  const d = ray.ray.direction; if (d.y >= -1e-4) return null;
  const t = -ray.ray.origin.y / d.y; return { x: ray.ray.origin.x + d.x * t, y: ray.ray.origin.z + d.z * t };
};

// ---------- 카메라 ----------
const cp = new THREE.Vector3(), ct = new THREE.Vector3(), camPos = new THREE.Vector3(), camTgt = new THREE.Vector3();
G.frame = function (Sx, api, dt) {
  const h = Sx.HO; if (!G.ok || !h) return;
  if (builtFor !== api.OFF || HOref !== h || !world) G.build(h, api);
  const b = Sx.ball, mode = Sx.mode, gb = G.gh(b.x, b.y), por = cam.aspect < 1;
  let fov = por ? 62 : 50;
  if (Sx.overview) {
    cp.set(h.WW / 2 + 40, Math.max(h.WW, h.WH) * .95, h.WH + 80); ct.set(h.WW / 2, 0, h.WH / 2 - 20); fov = 45;
  } else if (mode === 'holed' && Sx.spec != null && Sx.spec >= 0 && Sx.group && Sx.group[Sx.spec]) {
    const a = Sx.group[Sx.spec].ball, ga = G.gh(a.x, a.y), dx = h.pin.x - a.x, dy = h.pin.y - a.y, L = Math.hypot(dx, dy) || 1;
    cp.set(a.x - dx / L * 10, ga + 5 + a.z, a.y - dy / L * 10); ct.set(a.x + dx / L * 6, ga + a.z * .6, a.y + dy / L * 6);
  } else if ((mode === 'aim' || mode === 'gauge') && api.puttView()) {
    const dx = h.pin.x - b.x, dy = h.pin.y - b.y, L = Math.max(1, Math.hypot(dx, dy));
    const A = G.aimLock != null ? G.aimLock : Sx.aim, ax = Math.cos(A), ay = Math.sin(A);
    const back = 3.6 + L * .32, up = 1.8 + L * .2;
    cp.set(b.x - ax * back, gb + up, b.y - ay * back); ct.set(b.x + ax * L * .55, gb, b.y + ay * L * .55); fov = por ? 58 : 48;
  } else if (mode === 'aim' || mode === 'gauge') {
    const A = G.aimLock != null ? G.aimLock : Sx.aim, ax = Math.cos(A), ay = Math.sin(A);
    const bk = por ? 7.2 : 6.5, up = por ? 2.6 : 2.2, la = por ? 24 : 32;
    cp.set(b.x - ax * bk, gb + up, b.y - ay * bk); ct.set(b.x + ax * la, gb + .4, b.y + ay * la);
  } else if (mode === 'flight' || mode === 'settle') {
    const v = Sx.flightDir || { x: Math.cos(Sx.aim), y: Math.sin(Sx.aim) };
    const dist = 11 + Math.min(14, b.z * .6);
    cp.set(b.x - v.x * dist, gb + b.z * .75 + 4, b.y - v.y * dist); ct.set(b.x + v.x * 4, gb + b.z * .9, b.y + v.y * 4);
  } else {
    const dx = h.pin.x - b.x, dy = h.pin.y - b.y, L = Math.hypot(dx, dy) || 1;
    cp.set(b.x - dx / L * 8, gb + 3.6, b.y - dy / L * 8); ct.set(b.x, gb + .5, b.y);
  }
  const gc = G.gh(cp.x, cp.z); if (cp.y < gc + 1.2) cp.y = gc + 1.2;
  if (!G.cam) { camPos.copy(cp); camTgt.copy(ct); G.cam = 1; }
  const k = 1 - Math.pow(mode === 'flight' ? .02 : .004, dt);
  camPos.lerp(cp, k); camTgt.lerp(ct, k);
  if (Sx.shake) { camPos.x += (Math.random() - .5) * Sx.shake * .08; camPos.y += (Math.random() - .5) * Sx.shake * .08; }
  cam.position.copy(camPos); cam.lookAt(camTgt);
  if (Math.abs(cam.fov - fov) > .1) { cam.fov += (fov - cam.fov) * k; cam.updateProjectionMatrix(); }
  cam.updateMatrixWorld();
};

// ---------- 골퍼 (일러스트 종이인형) ----------
const NPCWHO = { '서아': 'seoa', '하린': 'harin', '미미': 'mimi' };
function golferFor(key, spec) {
  const sig = atlasKey(spec);
  let g = world.golfers.get(key);
  if (g && g.sig !== sig) { world.scene.remove(g.root); g = null; }
  if (!g) { g = new Puppet(spec); g.lastSwing = null; g.lastMode = ''; g.address(); world.scene.add(g.root); world.golfers.set(key, g); }
  g.seen = true;
  return g;
}
// 골퍼를 세우는 자리: 공 왼쪽에서 공을 보고 서되, 얼굴과 스윙이 보이도록 카메라 쪽으로 조금 돌려 세움
function place(g, bx, bz, aim, cid) {
  g.setClub(cid);
  const ax = Math.cos(aim), az = Math.sin(aim), c = .5, rx = -az, rz = ax;
  const fx = rx * Math.cos(c) - ax * Math.sin(c), fz = rz * Math.cos(c) - az * Math.sin(c);
  const gx = bx - fx * g.reach - fz * .018, gz = bz - fz * g.reach + fx * .018;
  g.root.position.set(gx, G.gh(gx, gz), gz); g.faceYaw = Math.atan2(fx, fz);
}
G.draw = function (Sx, api, W, H, dt) {
  const h = Sx.HO; if (!G.ok || !h || !world) return;
  const t = Sx.time, b = Sx.ball; G.perf(dt);
  { const p = world.cloth.geometry.attributes.position, B = world.clothBase, ws = .5 + Math.min(1, (h.wind ? h.wind.s : 2) / 6);
    for (let i = 0; i < p.count; i++) { const x = B[i * 3]; p.array[i * 3 + 2] = Math.sin(x * 9 - t * 8 * ws) * .07 * x * ws; } p.needsUpdate = true; }
  world.flag.rotation.y = -(h.wind ? h.wind.a : 0);
  for (const w of world.waters) w.material.uniforms.uTime.value = t;
  world.sky.material.uniforms.uTime.value = t;
  // 공
  const by = G.gh(b.x, b.y) + b.z;
  const d = cam.position.distanceTo(tmpV.set(b.x, by, b.y)), r = Math.max(.045, d * .0045);
  const hide = Sx.mode === 'holed' && Math.hypot(b.x - h.pin.x, b.y - h.pin.y) <= .3;
  world.ball.visible = world.bshadow.visible = !hide;
  world.ball.scale.setScalar(r); world.ball.position.set(b.x, by + r, b.y);
  world.ball.material.color.set(Sx.ballCol || '#ffffff');
  world.bshadow.scale.setScalar(r * 1.15); world.bshadow.position.set(b.x, G.gh(b.x, b.y) + .03, b.y);
  world.bshadow.material.opacity = .3 * Math.max(.2, 1 - b.z / 30);
  // 내 골퍼
  for (const g of world.golfers.values()) g.seen = false;
  const me = golferFor('me', { who: 'player', look: Sx.look });
  const cid = Sx.clubId, putt = cid === 'PT', wood = cid === 'DR' || cid === 'W' || cid === 'UT';
  place(me, Sx.golfer.x, Sx.golfer.y, Sx.aim, cid);
  const gg = Sx.gauge;
  if (Sx.swing && Sx.swing !== me.lastSwing && Sx.time - Sx.swing.t < .5) { me.lastSwing = Sx.swing; me.strike(); }
  else if (Sx.mode === 'gauge' && gg) me.backswing((gg.ph === 1 ? Math.max(0, gg.v) / 100 : (gg.pow || 100) / 100) * (putt ? .3 : 1));
  else if (Sx.mode === 'aim' && me.lastMode !== 'aim') me.address();
  me.lastMode = Sx.mode;
  me.update(dt, { golf: true, putt, wood, faceYaw: me.faceYaw }, cam);
  // 동반자 (AI·온라인)
  if (Sx.group) Sx.group.forEach((a, i) => {
    if (a.done || a.hidden) return;
    const who = a.kind !== 'net' && NPCWHO[a.name];
    const g = golferFor('g' + i + ':' + a.name, who ? { who } : { who: 'player', look: a.look });
    const onG = api.terrainAt(a.origin.x, a.origin.y) === api.T.GR;
    place(g, a.origin.x, a.origin.y, a.aim, onG ? 'PT' : '7I');
    if (a.st === 'flight' || a.pose === 'finish') g.finish();
    else if (a.pose === 'back') g.backswing(onG ? .3 : 1);
    else if (g.swMode !== 'addr') g.address();
    g.update(dt, { golf: true, putt: onG, faceYaw: g.faceYaw }, cam);
  });
  for (const g of world.golfers.values()) g.root.visible = g.seen;
  // 그림자·잔디
  const fx = b.x, fz = b.y, fy = G.gh(fx, fz);
  sunL.position.set(fx + sunDir.x * 200, fy + sunDir.y * 200, fz + sunDir.z * 200); sunL.target.position.set(fx, fy, fz); sunL.target.updateMatrixWorld();
  if (Sx.mode !== 'flight') world.grass.update(t, [cam.position.x * .35 + fx * .65, cam.position.z * .35 + fz * .65]); else world.grass.mat.userData.u.uTime.value = t;
  R.render(world.scene, cam);
};

// ---------- 클럽하우스 ----------
G.drawScene = function (name, Sx, W, H, dt) { if (!G.ok) return; G.perf(dt); G.rooms.draw(name, Sx, W, H, dt); };
G.projS = (name, x, y, h, W, H) => G.rooms.proj(name, x, y, h, W, H);
G.projRaw = (X, Y, Z, W, H) => { tmpV.set(X, Y, Z).project(G.rooms.cam); return { x: (tmpV.x * .5 + .5) * W, y: (-tmpV.y * .5 + .5) * H, vis: tmpV.z < 1 }; };
G.pickS = (name, sx, sy, W, H) => G.rooms.pick(name, sx, sy, W, H);

// ---------- 캐릭터 미리보기 (일러스트 그대로) ----------
const atlasReady = new Map();
function paintCourse(g, W, H) {
  const sky = g.createLinearGradient(0, 0, 0, H * .62); sky.addColorStop(0, '#5fb0f2'); sky.addColorStop(1, '#d8f0ff'); g.fillStyle = sky; g.fillRect(0, 0, W, H);
  g.fillStyle = 'rgba(255,255,255,.95)'; for (const [x, y, r] of [[.16, .2, .07], [.24, .17, .09], [.32, .21, .06], [.72, .14, .08], [.81, .17, .06], [.9, .3, .05]]) { g.beginPath(); g.ellipse(x * W, y * H, r * W, r * W * .42, 0, 0, 7); g.fill(); }
  g.fillStyle = '#8fc0a8'; g.beginPath(); g.moveTo(0, H * .6); g.quadraticCurveTo(W * .2, H * .44, W * .42, H * .58); g.quadraticCurveTo(W * .6, H * .46, W * .8, H * .57); g.lineTo(W, H * .52); g.lineTo(W, H * .7); g.lineTo(0, H * .7); g.fill();
  g.fillStyle = '#3f8a4a'; for (let i = 0; i < 9; i++) { const x = (i * .123 + .03) % 1 * W, r = W * (.045 + (i % 3) * .012); if (x > W * .38 && x < W * .62) continue; g.beginPath(); g.arc(x, H * .6, r, 0, 7); g.fill(); g.beginPath(); g.arc(x + r * .7, H * .62, r * .8, 0, 7); g.fill(); }
  // 클럽하우스
  const hx = W * .76, hy = H * .5; g.fillStyle = '#f4e8d6'; g.fillRect(hx, hy, W * .2, H * .13); g.fillStyle = '#c8703e'; g.beginPath(); g.moveTo(hx - W * .015, hy); g.lineTo(hx + W * .1, hy - H * .07); g.lineTo(hx + W * .215, hy); g.fill();
  g.fillStyle = '#7fb4dc'; for (let i = 0; i < 4; i++) g.fillRect(hx + W * (.02 + i * .046), hy + H * .035, W * .026, H * .05);
  const gr = g.createLinearGradient(0, H * .6, 0, H); gr.addColorStop(0, '#8fd46a'); gr.addColorStop(1, '#5fb548'); g.fillStyle = gr; g.fillRect(0, H * .62, W, H * .4);
  g.fillStyle = 'rgba(255,255,255,.13)'; for (let i = 0; i < 6; i++) { g.beginPath(); g.moveTo(W * (.1 + i * .17), H * .62); g.lineTo(W * (.16 + i * .17), H * .62); g.lineTo(W * (-.1 + i * .3), H); g.lineTo(W * (-.25 + i * .3), H); g.fill(); }
  g.fillStyle = '#f2e3bf'; g.beginPath(); g.ellipse(W * .2, H * .72, W * .09, H * .025, -.1, 0, 7); g.fill(); g.beginPath(); g.ellipse(W * .8, H * .7, W * .07, H * .02, .1, 0, 7); g.fill();
}
G.preview = function (cv, look, mode, t) {
  try {
    if (!cv.dataset.w0) { cv.dataset.w0 = cv.width; cv.dataset.h0 = cv.height; }
    const Wc = cv.dataset.w0 * 6, Hc = cv.dataset.h0 * 6;
    if (cv.width !== Wc) { cv.width = Wc; cv.height = Hc; cv.style.imageRendering = 'auto'; }
    const g = cv.getContext('2d'); g.setTransform(1, 0, 0, 1, 0, 0); g.imageSmoothingQuality = 'high';
    paintCourse(g, Wc, Hc);
    const spec = { who: 'player', look }, key = atlasKey(spec);
    if (!atlasReady.has(key)) { atlasReady.set(key, null); getAtlas(spec).then(a => atlasReady.set(key, a)).catch(() => {}); }
    const src = atlasReady.get(key) || [...atlasReady.values()].reverse().find(Boolean); if (!src) return true;
    const h = Hc * .86, fy = Hc * .95;
    g.fillStyle = 'rgba(0,0,0,.22)'; g.beginPath(); g.ellipse(Wc / 2, fy, h * .16, h * .03, 0, 0, 7); g.fill();
    drawPuppet2D(g, src, spec, Wc / 2, fy, h, t, { wave: mode === 'walk' && (t % 6) < 1.6 });
    return true;
  } catch (e) { console.warn(e); return false; }
};

window.G3 = G;
window.dispatchEvent(new Event('g3ready'));
