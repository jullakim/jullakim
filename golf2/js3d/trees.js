// Procedural Korean red pines + broadleaf evergreens, instanced. Also basalt rocks.
import * as THREE from 'three';
import { rng, makeNoise } from './util.js';
import { pineTuftTexture, leafTexture, barkTexture, rockTexture, foliageSurfaceTexture } from './textures.js';
import { mergeGeometries } from '../vendor/BufferGeometryUtils.js';

function tube(curve, r0, r1, segs = 10, radial = 7, flare = 0) {
  const pos = [], nor = [], uv = [], idx = [], col = [];
  const frames = curve.computeFrenetFrames(segs, false);
  const len = curve.getLength();
  for (let i = 0; i <= segs; i++) {
    const t = i / segs, p = curve.getPointAt(t), N = frames.normals[i], B = frames.binormals[i];
    let r = r0 + (r1 - r0) * t; if (flare) r *= 1 + flare * Math.exp(-t * 18);
    for (let j = 0; j <= radial; j++) {
      const a = j / radial * Math.PI * 2, c = Math.cos(a), s = Math.sin(a);
      const nx = c * N.x + s * B.x, ny = c * N.y + s * B.y, nz = c * N.z + s * B.z;
      pos.push(p.x + r * nx, p.y + r * ny, p.z + r * nz); nor.push(nx, ny, nz); uv.push(j / radial, t * len / 1.6);
      const hy = p.y; const k = Math.min(1, Math.max(0, (hy - 1.5) / 5)); col.push(0.62 + k * 0.5, 0.58 + k * 0.12, 0.55 - k * 0.1);
    }
  }
  for (let i = 0; i < segs; i++) for (let j = 0; j < radial; j++) { const a = i * (radial + 1) + j, b = a + radial + 1; idx.push(a, b, a + 1, a + 1, b, b + 1); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setIndex(idx); return g;
}

// add a cloud of foliage cards inside an ellipsoid
function cardsInto(acc, r, c, rad, rot, count, size, flat, tint) {
  const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(0, rot, 0));
  for (let k = 0; k < count; k++) {
    // surface-biased point in unit sphere
    let u, v, w, l; do { u = r() * 2 - 1; v = r() * 2 - 1; w = r() * 2 - 1; l = u * u + v * v + w * w; } while (l > 1 || l < 0.05);
    const s = Math.pow(r(), 0.35) / Math.sqrt(l);
    const lp = new THREE.Vector3(u * s * rad.x, v * s * rad.y, w * s * rad.z).applyQuaternion(q);
    const p = lp.clone().add(c);
    const out = new THREE.Vector3(u * s / rad.x, v * s / rad.y, w * s / rad.z).applyQuaternion(q).normalize();
    // card plane normal: blend of up and outward (flat pads for pines)
    const cn = new THREE.Vector3(out.x * (1 - flat) + (r() - .5) * 0.6, out.y * (1 - flat) + flat + (r() - .5) * 0.3, out.z * (1 - flat) + (r() - .5) * 0.6).normalize();
    const t1 = new THREE.Vector3(r() - .5, r() - .5, r() - .5).cross(cn).normalize(), t2 = cn.clone().cross(t1).normalize();
    const sz = size * (0.75 + r() * 0.5);
    const shadeN = out.clone().multiplyScalar(0.75).add(new THREE.Vector3(0, 0.45, 0)).normalize();
    const depth = Math.min(1, s * Math.sqrt(l)); // 0 inside .. 1 surface
    const ao = (0.42 + 0.58 * depth) * (0.78 + 0.22 * (out.y * .5 + .5));
    const tv = tint * (0.86 + r() * 0.26);
    const hue = (r() - .5) * 0.08;
    const base = acc.pos.length / 3;
    const corners = [[-1, -1], [1, -1], [1, 1], [-1, 1]];
    const ru = r() < .5 ? 0 : 0.5, rv = r() < .5 ? 0 : 0.5; // use a quarter-atlas? (full texture used)
    for (const [a, b] of corners) {
      acc.pos.push(p.x + (t1.x * a + t2.x * b) * sz * .5, p.y + (t1.y * a + t2.y * b) * sz * .5, p.z + (t1.z * a + t2.z * b) * sz * .5);
      acc.nor.push(shadeN.x, shadeN.y, shadeN.z);
      acc.uv.push(a * .5 + .5, b * .5 + .5);
      acc.col.push(ao * tv * (1 + hue), ao * tv, ao * tv * (1 - hue * 1.5));
    }
    acc.idx.push(base, base + 1, base + 2, base, base + 2, base + 3);
  }
}
const accNew = () => ({ pos: [], nor: [], uv: [], col: [], idx: [] });
function accGeo(a) { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(a.pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(a.nor, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(a.uv, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(a.col, 3)); g.setIndex(a.idx); return g; }

// lumpy foliage hull (solid core so canopies read as dense masses)
const HN = makeNoise(777);
function hullInto(acc, c, rad, rot, seed, tint) {
  const g = new THREE.IcosahedronGeometry(1, 1), p = g.attributes.position;
  const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(0, rot, 0));
  const base = acc.pos.length / 3;
  for (let i = 0; i < p.count; i++) {
    const v = new THREE.Vector3(p.getX(i), p.getY(i), p.getZ(i));
    const n = v.clone().normalize();
    const d = 0.78 + 0.32 * (HN.fbm(n.x * 1.7 + seed, n.y * 1.7 + n.z * 1.3 - seed, 3) * 0.5 + 0.5);
    const lp = new THREE.Vector3(n.x * rad.x * d, n.y * rad.y * d * (n.y < 0 ? 0.6 : 1), n.z * rad.z * d).applyQuaternion(q).add(c);
    acc.pos.push(lp.x, lp.y, lp.z);
    const sn = new THREE.Vector3(n.x / rad.x, n.y / rad.y, n.z / rad.z).applyQuaternion(q).normalize();
    acc.nor.push(sn.x, sn.y * 0.8 + 0.2, sn.z);
    acc.uv.push(lp.x * 0.35 + lp.z * 0.2, lp.y * 0.35 + lp.z * 0.15);
    const ao = (0.5 + 0.5 * (n.y * 0.5 + 0.5)) * tint;
    acc.col.push(ao, ao, ao);
  }
  const idx = g.index ? g.index.array : [...Array(p.count).keys()];
  for (let k = 0; k < idx.length; k++) acc.idx.push(base + idx[k]);
}

export function buildPine(seed) {
  const r = rng(seed);
  const H = 11 + r() * 6, r0 = 0.24 + r() * 0.14;
  const la = r() * Math.PI * 2, lean = 0.12 + r() * 0.25;
  const pts = []; let x = 0, z = 0;
  for (let i = 0; i <= 6; i++) { const y = H * i / 6; pts.push(new THREE.Vector3(x, y, z)); const w = Math.sin(i * 1.3 + r() * 2) * 0.45; x += Math.cos(la) * lean * H / 6 + Math.cos(la + 1.6) * w; z += Math.sin(la) * lean * H / 6 + Math.sin(la + 1.6) * w; }
  const trunk = new THREE.CatmullRomCurve3(pts);
  const wood = [tube(trunk, r0, r0 * 0.22, 10, 7, 0.6)];
  const hull = accNew(), fol = accNew();
  const nb = 4 + (r() * 4 | 0);
  let maxR = 2;
  for (let b = 0; b < nb; b++) {
    const t = 0.56 + (b / nb) * 0.38 + (r() - .5) * 0.05;
    const base = trunk.getPointAt(Math.min(0.97, t));
    const az = b * 2.4 + r() * 1.2, el = 0.08 + r() * 0.35, L = (2.2 + r() * 3.2) * (1.3 - t * 0.7);
    const dir = new THREE.Vector3(Math.cos(az) * Math.cos(el), Math.sin(el), Math.sin(az) * Math.cos(el));
    const mid = base.clone().addScaledVector(dir, L * 0.55).add(new THREE.Vector3(0, -0.15, 0));
    const end = base.clone().addScaledVector(dir, L).add(new THREE.Vector3(0, L * 0.18, 0));
    wood.push(tube(new THREE.CatmullRomCurve3([base, mid, end]), r0 * 0.42 * (1.15 - t * 0.5), 0.04, 5, 5));
    const rad = new THREE.Vector3(1.6 + r() * 1.3, 0.62 + r() * 0.35, 1.3 + r() * 1.0);
    const c = end.clone().add(new THREE.Vector3(0, rad.y * 0.45, 0));
    hullInto(hull, c, rad.clone().multiplyScalar(0.74), az, seed + b, 1);
    cardsInto(fol, r, c, rad, az, 26 + (r() * 8 | 0), 1.2, 0.45, 1);
    maxR = Math.max(maxR, Math.hypot(end.x, end.z) + rad.x);
  }
  const top = trunk.getPointAt(1), tr = new THREE.Vector3(2.2 + r(), 0.95, 2.0 + r());
  hullInto(hull, top.clone().add(new THREE.Vector3(0, 0.35, 0)), tr.clone().multiplyScalar(0.74), r() * 6, seed + 50, 1.05);
  cardsInto(fol, r, top.clone().add(new THREE.Vector3(0, 0.35, 0)), tr, r() * 6, 40, 1.25, 0.4, 1.05);
  return { wood: mergeGeometries(wood), hull: accGeo(hull), fol: accGeo(fol), H: H + 1.2, R: maxR, kind: 'pine' };
}

export function buildBroadleaf(seed) {
  const r = rng(seed);
  const H = 7 + r() * 5, r0 = 0.2 + r() * 0.12;
  const pts = [new THREE.Vector3(0, 0, 0), new THREE.Vector3((r() - .5) * .4, H * 0.2, (r() - .5) * .4), new THREE.Vector3((r() - .5) * .7, H * 0.36, (r() - .5) * .7)];
  const trunk = new THREE.CatmullRomCurve3(pts);
  const wood = [tube(trunk, r0, r0 * 0.7, 6, 8, 0.5)];
  const fork = pts[2];
  const cc = new THREE.Vector3(fork.x, H * 0.62, fork.z);
  const rad = new THREE.Vector3(3 + r() * 1.8, 2.3 + r() * 1.2, 3 + r() * 1.8);
  for (let i = 0; i < 4; i++) {
    const a = i * 1.6 + r(), e = new THREE.Vector3(fork.x + Math.cos(a) * rad.x * .5, H * (0.58 + r() * .15), fork.z + Math.sin(a) * rad.z * .5);
    wood.push(tube(new THREE.CatmullRomCurve3([fork.clone(), fork.clone().lerp(e, .5).add(new THREE.Vector3(0, .4, 0)), e]), r0 * 0.55, 0.05, 5, 5));
  }
  const hull = accNew(), fol = accNew();
  const clumps = 6 + (r() * 3 | 0);
  for (let i = 0; i < clumps; i++) {
    const a = i * 2.2 + r(), d = 0.3 + r() * 0.35;
    const c = cc.clone().add(new THREE.Vector3(Math.cos(a) * rad.x * d, (r() - .35) * rad.y * 0.7, Math.sin(a) * rad.z * d));
    const rr = new THREE.Vector3(rad.x * (0.42 + r() * .2), rad.y * (0.45 + r() * .2), rad.z * (0.42 + r() * .2));
    hullInto(hull, c, rr.clone().multiplyScalar(0.74), r() * 6, seed + i, 1);
    cardsInto(fol, r, c, rr, r() * 6, 22, 1.2, 0.05, 1);
  }
  return { wood: mergeGeometries(wood), hull: accGeo(hull), fol: accGeo(fol), H: cc.y + rad.y, R: Math.max(rad.x, rad.z), kind: 'broad' };
}

function foliageMaterial(map, windAmp) {
  const m = new THREE.MeshStandardMaterial({ map, alphaTest: 0.5, side: THREE.DoubleSide, vertexColors: true, roughness: 0.82, metalness: 0 });
  m.userData.uniforms = { uTime: { value: 0 } };
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uTime = m.userData.uniforms.uTime;
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nuniform float uTime;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        #ifdef USE_INSTANCING
        vec3 ip = instanceMatrix[3].xyz;
        #else
        vec3 ip = vec3(0.0);
        #endif
        float ph = ip.x * 0.13 + ip.z * 0.17;
        float sway = sin(uTime * 1.4 + ph + position.y * 0.35) * 0.5 + sin(uTime * 2.3 + ph * 1.7 + position.x) * 0.25;
        transformed.x += sway * ${windAmp.toFixed(3)} * position.y * 0.08;
        transformed.z += sway * ${windAmp.toFixed(3)} * position.y * 0.05;`);
    sh.fragmentShader = sh.fragmentShader.replace('#include <normal_fragment_begin>', THREE.ShaderChunk.normal_fragment_begin.replace(/normal \*= faceDirection;/g, '').replace(/normal = normal \* faceDirection;/g, ''))
      // soft translucency: foliage lit from behind glows a bit
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += diffuseColor.rgb * 0.06;');
  };
  return m;
}

function hullMaterial(map) {
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  const m = new THREE.MeshStandardMaterial({ map, vertexColors: true, roughness: 0.9 });
  m.userData.uniforms = { uTime: { value: 0 } };
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uTime = m.userData.uniforms.uTime;
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nuniform float uTime;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        #ifdef USE_INSTANCING
        vec3 ip = instanceMatrix[3].xyz;
        #else
        vec3 ip = vec3(0.0);
        #endif
        float ph = ip.x * 0.13 + ip.z * 0.17;
        float sway = sin(uTime * 1.4 + ph + position.y * 0.35) * 0.5 + sin(uTime * 2.3 + ph * 1.7 + position.x) * 0.25;
        transformed.x += sway * position.y * 0.08; transformed.z += sway * position.y * 0.05;`);
  };
  return m;
}

export function makeTreeKit(seed = 1) {
  const pineTex = pineTuftTexture(seed), leafTex = leafTexture(seed + 3), leafTex2 = leafTexture(seed + 7, 1);
  const bark = new THREE.MeshStandardMaterial({ map: barkTexture(seed, true), roughness: 0.95, vertexColors: true });
  const bark2 = new THREE.MeshStandardMaterial({ map: barkTexture(seed + 1, false), roughness: 0.95 });
  const fPine = foliageMaterial(pineTex, 1), fLeaf = foliageMaterial(leafTex, 0.6), fLeaf2 = foliageMaterial(leafTex2, 0.6);
  const depth = (map) => new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, map, alphaTest: 0.42, side: THREE.DoubleSide });
  const hPine = hullMaterial(foliageSurfaceTexture(seed + 5, true)), hLeaf = hullMaterial(foliageSurfaceTexture(seed + 9, false));
  const variants = [];
  for (let i = 0; i < 6; i++) variants.push({ ...buildPine(seed * 100 + i), wmat: bark, fmat: fPine, hmat: hPine, dmat: depth(pineTex) });
  for (let i = 0; i < 4; i++) variants.push({ ...buildBroadleaf(seed * 200 + i), wmat: bark2, fmat: i % 2 ? fLeaf2 : fLeaf, hmat: hLeaf, dmat: depth(i % 2 ? leafTex2 : leafTex) });
  return { variants, mats: [fPine, fLeaf, fLeaf2, hPine, hLeaf] };
}

// place trees for a hole; returns {group, list}
export function plantTrees(hole, kit, S, opt = {}) {
  const maxTrees = opt.max || 1100;
  const r = rng(hole.def.no * 991 + 5);
  const b = hole.bounds, list = [];
  const half = hole.fw > 0 ? hole.fw / 2 : 12;
  const cell = 5.5, occ = new Map();
  const key = (x, z) => ((x / cell) | 0) + ',' + ((z / cell) | 0);
  const okSpace = (x, z, rr) => {
    const cx = Math.floor(x / cell), cz = Math.floor(z / cell), n = Math.ceil(rr / cell) + 1;
    for (let i = -n; i <= n; i++) for (let j = -n; j <= n; j++) { const a = occ.get((cx + i) + ',' + (cz + j)); if (a) for (const t of a) if (Math.hypot(t.x - x, t.z - z) < (t.r + rr) * 0.62) return false; }
    return true;
  };
  const add = (t) => { const k = Math.floor(t.x / cell) + ',' + Math.floor(t.z / cell); if (!occ.has(k)) occ.set(k, []); occ.get(k).push(t); list.push(t); };
  const M = 520, dens = hole.def.trees ?? 1;
  const tries = 26000;
  for (let n = 0; n < tries; n++) {
    const x = b.xmin - M + r() * (b.xmax - b.xmin + 2 * M), z = b.zmin - M * 0.8 + r() * (b.zmax - b.zmin + 1.6 * M);
    const s = hole.surface(x, z);
    if (s.t === S.WATER || s.t === S.SEA || s.t === S.SAND || s.t === S.GREEN || s.t === S.FRINGE || s.t === S.TEE || s.t === S.PATH || s.t === S.FAIRWAY) continue;
    if (s.w2[0] > 0.02 || s.w2[2] > 0.3) continue;
    const lat = Math.sqrt(s.p.s ** 2 + s.p.over ** 2);
    if (lat < half + 7) continue;
    // keep the tee shot corridor and green surrounds open
    if (s.p.d < 70 && s.p.d > -8 && Math.abs(s.p.s) < half + 14) continue;
    if (Math.hypot(x - hole.gc[0], z - hole.gc[1]) < Math.max(hole.gr[0], hole.gr[1]) + 14) continue;
    if (Math.hypot(x - hole.tee[0], z - hole.tee[1]) < 14) continue;
    let p;
    if (lat < half + 20) p = 0.05; else if (lat < half + 30) p = 0.35; else if (lat < 170) p = 0.85; else p = 0.35 * (1 - Math.min(1, (lat - 170) / 500));
    const h = hole.height(x, z);
    if (h < 1.5) continue;
    if (r() > p * dens * (opt.density || 1)) continue;
    const cd = hole.coastDist(x, z), coastal = cd > -90;
    if (cd > -45 && r() > 0.35) continue;
    const vi = (coastal || r() < 0.62) ? (r() * 6 | 0) : 6 + (r() * 4 | 0);
    const v = kit.variants[vi], sc = 0.8 + r() * 0.45;
    const R = v.R * sc;
    if (!okSpace(x, z, R)) continue;
    add({ x, z, y: h - 0.1, r: R, h: v.H * sc, v: vi, sc, rot: r() * Math.PI * 2, trunk: 0.3 * sc, lod: lat < 95 ? 0 : 1 });
    if (list.length > maxTrees) break;
  }
  const group = new THREE.Group();
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), sv = new THREE.Vector3(), pv = new THREE.Vector3();
  kit.variants.forEach((v, vi) => {
    for (const lod of [0, 1]) {
      const L = list.filter(t => t.v === vi && t.lod === lod); if (!L.length) continue;
      const parts = lod === 0 && !opt.noCards ? [[v.wood, v.wmat], [v.hull, v.hmat], [v.fol, v.fmat]] : [[v.wood, v.wmat], [v.hull, v.hmat]];
      for (const [geo, mat] of parts) {
        const im = new THREE.InstancedMesh(geo, mat, L.length);
        L.forEach((t, i) => { q.setFromEuler(new THREE.Euler(0, t.rot, 0)); const k = lod ? 1.06 : 1; sv.set(t.sc * k, t.sc * (0.92 + (i % 5) * 0.04), t.sc * k); pv.set(t.x, t.y, t.z); m4.compose(pv, q, sv); im.setMatrixAt(i, m4); (t.inst = t.inst || []).push([im, i, m4.clone()]); });
        im.castShadow = lod === 0; im.receiveShadow = true; im.frustumCulled = false;
        if (geo === v.fol) im.customDepthMaterial = v.dmat;
        group.add(im);
      }
    }
  });
  return { group, list };
}

export function makeRocks(hole, S) {
  const N = makeNoise(51), r = rng(hole.def.no * 71 + 3);
  const geos = [];
  for (let v = 0; v < 4; v++) {
    const g = new THREE.IcosahedronGeometry(1, 2), p = g.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
      const d = 1 + N.fbm(x * 1.3 + v * 7, z * 1.3 + y * 1.1, 3) * 0.35 + N(x * 4 + v, y * 4 - z * 3) * 0.06;
      p.setXYZ(i, x * d * 1.2, y * d * 0.7, z * d);
    }
    g.computeVertexNormals(); geos.push(g);
  }
  const mat = new THREE.MeshStandardMaterial({ map: rockTexture(7), roughness: 0.92, color: 0xc8c2bb });
  const list = [];
  const b = hole.bounds;
  for (let n = 0; n < 30000 && list.length < 900; n++) {
    const x = b.xmin - 200 + r() * (b.xmax - b.xmin + 400), z = b.zmin - 150 + r() * (b.zmax - b.zmin + 300);
    const c = hole.coastDist(x, z);
    let near = c > -5 && c < 5;
    for (const q of hole.inlets) { const e = hole.ell(q, x, z) / hole.shapeNoise(q, x, z, 0.28); if (e > 0.85 && e < 1.2) near = true; }
    if (!near) continue;
    const h = hole.height(x, z);
    if (h > 4 || h < -2.5) continue;
    const s = 0.35 + Math.pow(r(), 3) * 1.6;
    list.push({ x, z, y: h - s * 0.3, s, v: r() * 4 | 0, rot: r() * 6.28 });
  }
  const group = new THREE.Group(); const m4 = new THREE.Matrix4(), q = new THREE.Quaternion();
  geos.forEach((g, vi) => {
    const L = list.filter(t => t.v === vi); if (!L.length) return;
    const im = new THREE.InstancedMesh(g, mat, L.length);
    L.forEach((t, i) => { q.setFromEuler(new THREE.Euler(r() * .4, t.rot, r() * .4)); m4.compose(new THREE.Vector3(t.x, t.y, t.z), q, new THREE.Vector3(t.s, t.s, t.s)); im.setMatrixAt(i, m4); });
    im.castShadow = true; im.receiveShadow = true; group.add(im);
  });
  return group;
}
