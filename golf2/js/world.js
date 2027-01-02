// Builds the 3D scene for one hole.
import * as THREE from 'three';
import { makeSky } from './sky.js';
import { Hole, S } from './course.js';
import { buildSplat, buildTerrainGeometry, terrainMaterial, bakeTreeAO } from './terrain.js';
import { waterMaterial, makeHeightTexture } from './water.js';
import { noiseTexture, waterNormalTexture } from './textures.js';
import { makeTreeKit, plantTrees, makeRocks } from './trees.js';
import { rng, rad, makeNoise } from './util.js';

let shared = null;
function getShared() {
  if (shared) return shared;
  shared = { noise: noiseTexture(256, 3), wn: waterNormalTexture(256, 9), kit: makeTreeKit(2) };
  shared.noise.anisotropy = 8;
  return shared;
}

// world (compass) vector -> hole-local vector
export function toLocal(hole, wx, wy, wz) {
  const th = rad(hole.def.heading), fx = Math.sin(th), fz = -Math.cos(th);
  const lx = wx * fz + wz * -fx, lz = wx * fx + wz * fz; // left_w = (fz,-fx)
  return new THREE.Vector3(lx, wy, lz);
}

export class World {
  constructor(renderer) {
    this.renderer = renderer;
    this.pmrem = new THREE.PMREMGenerator(renderer);
    this.scene = null; this.hole = null;
  }
  build(def, onProgress = () => {}, opt = {}) {
    const sh = getShared();
    const hole = new Hole(def); this.hole = hole;
    const scene = new THREE.Scene(); this.scene = scene;
    // --- sun & sky ---
    const az = rad(218), el = rad(30);
    const sunW = [Math.sin(az) * Math.cos(el), Math.sin(el), -Math.cos(az) * Math.cos(el)];
    const sun = toLocal(hole, ...sunW).normalize(); this.sunDir = sun;
    const sky = makeSky(sun, { zenith: 0x2a68bd, horizon: 0xc0d8ea }); scene.add(sky); this.sky = sky;
    const envScene = new THREE.Scene(); envScene.add(makeSky(sun, { zenith: 0x2a68bd, horizon: 0xc0d8ea, radius: 500, clouds: 0.6 }));
    const envRT = this.pmrem.fromScene(envScene, 0, 0.1, 2000);
    scene.environment = envRT.texture; scene.environmentIntensity = 0.55;
    scene.fog = new THREE.FogExp2(0xb8d0e4, 0.0008);
    this.fogBase = 0.0008;
    const hemi = new THREE.HemisphereLight(0xcfe3ff, 0x55603a, 0.55); scene.add(hemi);
    const dl = new THREE.DirectionalLight(0xfff1dc, 3.1);
    dl.castShadow = true; dl.shadow.mapSize.set(2048, 2048);
    const sc = dl.shadow.camera; sc.left = -70; sc.right = 70; sc.top = 70; sc.bottom = -70; sc.near = 1; sc.far = 600;
    dl.shadow.bias = -0.0004; dl.shadow.normalBias = 0.6;
    scene.add(dl, dl.target); this.sunLight = dl;
    onProgress(0.15);
    // --- terrain ---
    const splat = buildSplat(hole); onProgress(0.45);
    const geo = buildTerrainGeometry(hole); onProgress(0.6);
    const trees = plantTrees(hole, sh.kit, S, opt.trees || {}); this.trees = trees.list;
    bakeTreeAO(geo, trees.list);
    const tmat = terrainMaterial(hole, splat, sh.noise);
    const ground = new THREE.Mesh(geo, tmat); ground.receiveShadow = true; scene.add(ground); this.ground = ground;
    scene.add(trees.group); this.treeMats = sh.kit.mats;
    scene.add(makeRocks(hole, S));
    onProgress(0.75);
    // --- water ---
    const ht = makeHeightTexture(hole, 0.5);
    this.waters = [];
    const sea = new THREE.Mesh(new THREE.CircleGeometry(9000, 96), waterMaterial({ normalTex: sh.wn, heightTex: ht.tex, heightRect: ht.rect, sunDir: sun, level: 0, deep: 0x0b3a57, shallow: 0x2f8f93, foam: 1 }));
    sea.rotation.x = -Math.PI / 2; sea.position.y = 0; scene.add(sea); this.waters.push(sea);
    for (const p of hole.ponds) {
      const g = new THREE.CircleGeometry(1, 64); g.rotateX(-Math.PI / 2);
      const m = new THREE.Mesh(g, waterMaterial({ normalTex: sh.wn, heightTex: ht.tex, heightRect: ht.rect, sunDir: sun, level: p.level, deep: 0x16332c, shallow: 0x4a7a5c, foam: 0.25, scale: 1.6 }));
      // ellipse aligned with the pond, slightly larger than the bowl (banks hide the rim)
      const ang = Math.atan2(p.sa, p.ca);
      m.scale.set(p.rx * 1.2, 1, p.rz * 1.2); m.rotation.y = ang; m.position.set(p.x, p.level, p.z); scene.add(m); this.waters.push(m);
    }
    const skyZen = new THREE.Color(0x2a68bd), skyHor = new THREE.Color(0xc0d8ea);
    for (const w of this.waters) { w.material.uniforms.uSkyZen.value.copy(skyZen); w.material.uniforms.uSkyHor.value.copy(skyHor); }
    // --- 한라산 on the northern horizon ---
    scene.add(this.makeHallasan(hole));
    // --- course furniture ---
    this.addFurniture(hole, scene);
    if (def.clubhouse) scene.add(this.makeClubhouse(hole));
    onProgress(1);
    return this;
  }
  makeHallasan(hole) {
    const N = makeNoise(99), R = 17000, H = 1950, rings = 60, segs = 160;
    const pos = [], col = [], idx = [];
    for (let i = 0; i <= rings; i++) {
      const rr = (i / rings) ** 1.4 * R;
      for (let j = 0; j <= segs; j++) {
        const a = j / segs * Math.PI * 2;
        const x = Math.cos(a) * rr, z = Math.sin(a) * rr * 0.62;
        const t = rr / R;
        let h = H * (1 - Math.pow(Math.min(1, t), 1.25)) * (0.45 + 0.55 * (1 - t)) + N.fbm(x * 0.0006, z * 0.0006, 5) * 120 * (0.3 + t);
        h += Math.exp(-(((t - 0.025) / 0.02) ** 2)) * 45; // crater rim (백록담)
        for (const [ox, oz, oh, orr] of [[5200, 1800, 160, 900], [-6400, 2600, 130, 800], [8800, -900, 110, 700], [-3000, 4200, 120, 850]]) h += oh * Math.exp(-((x - ox) ** 2 + (z / 0.62 - oz) ** 2) / (orr * orr));
        pos.push(x, h - 60, z);
        const snow = THREE.MathUtils.smoothstep(h + N(x * 0.002, z * 0.002) * 200, 1380, 1620);
        const c = new THREE.Color(0x36543f).lerp(new THREE.Color(0x607074), THREE.MathUtils.smoothstep(h, 700, 1200)).lerp(new THREE.Color(0xffffff), snow);
        col.push(c.r, c.g, c.b);
      }
    }
    for (let i = 0; i < rings; i++) for (let j = 0; j < segs; j++) { const a = i * (segs + 1) + j, b = a + segs + 1; idx.push(a, a + 1, b, a + 1, b + 1, b); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setIndex(idx); g.computeVertexNormals();
    const m = new THREE.Mesh(g, new THREE.MeshLambertMaterial({ vertexColors: true, fog: false }));
    // own aerial perspective: blend toward the horizon haze
    m.material.onBeforeCompile = sh => { sh.fragmentShader = sh.fragmentShader.replace('#include <dithering_fragment>', '#include <dithering_fragment>\n gl_FragColor.rgb = mix(gl_FragColor.rgb * 1.1, vec3(0.64,0.75,0.87), 0.56);'); };
    const n = hole.north, d = 19000;
    m.position.set(hole.tee[0] + n[0] * d, 0, hole.tee[1] + n[1] * d);
    m.rotation.y = Math.atan2(n[0], n[1]) + Math.PI / 2;
    return m;
  }
  addFurniture(hole, scene) {
    // flag & cup
    const [px, pz] = hole.pin, py = hole.height(px, pz);
    const flag = new THREE.Group(); flag.position.set(px, py, pz);
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 2.3, 8), new THREE.MeshStandardMaterial({ color: 0xf4f4f0, roughness: 0.4 }));
    pole.position.y = 1.15; pole.castShadow = true; flag.add(pole);
    const fg = new THREE.PlaneGeometry(0.62, 0.42, 10, 4); fg.translate(0.31, 0, 0);
    const cloth = new THREE.Mesh(fg, new THREE.MeshStandardMaterial({ color: 0xe8262b, side: THREE.DoubleSide, roughness: 0.7 }));
    cloth.position.y = 2.05; cloth.castShadow = true; flag.add(cloth);
    const cup = new THREE.Mesh(new THREE.CircleGeometry(0.054, 24), new THREE.MeshBasicMaterial({ color: 0x0b0d0b }));
    cup.rotation.x = -Math.PI / 2; cup.position.y = 0.012; flag.add(cup);
    const rim = new THREE.Mesh(new THREE.RingGeometry(0.054, 0.07, 24), new THREE.MeshStandardMaterial({ color: 0xf0f0f0 }));
    rim.rotation.x = -Math.PI / 2; rim.position.y = 0.011; flag.add(rim);
    scene.add(flag); this.flag = flag; this.cloth = cloth; this.clothBase = fg.attributes.position.array.slice();
    // tee markers
    const tg = hole.tangentAt(0);
    for (const sgn of [-1, 1]) {
      const [x, z] = [hole.tee[0] + -tg[1] * sgn * 3.6 + tg[0] * 1.5, hole.tee[1] + tg[0] * sgn * 3.6 + tg[1] * 1.5];
      const m = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.07, 0.11, 16), new THREE.MeshStandardMaterial({ color: 0x2f6fe0, roughness: 0.35 }));
      m.position.set(x, hole.height(x, z) + 0.05, z); m.castShadow = true; scene.add(m);
      const cap = new THREE.Mesh(new THREE.SphereGeometry(0.035, 12, 8), new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.3 })); cap.position.set(x, hole.height(x, z) + 0.12, z); scene.add(cap);
    }
    // OB stakes (white) and coastal hazard stakes (red)
    const stakeG = new THREE.CylinderGeometry(0.05, 0.05, 1.0, 6); stakeG.translate(0, 0.5, 0);
    const white = [], red = [];
    for (let d = 20; d < hole.L + 30; d += 24) for (const side of [-1, 1]) {
      const [x, z] = hole.posAt(d, side * hole.ob); const s = hole.surface(x, z);
      if (s.t === S.SEA || s.t === S.WATER) continue;
      if (hole.coastDist(x, z) > -14) continue;
      white.push([x, hole.height(x, z), z]);
    }
    const b = hole.bounds;
    for (let i = 0; i < 4000 && red.length < 60; i++) {
      const x = b.xmin + Math.random() * (b.xmax - b.xmin), z = b.zmin + Math.random() * (b.zmax - b.zmin);
      const c = hole.coastDist(x, z); if (c < -7 || c > -5) continue; const p = hole.project(x, z); if (Math.abs(p.s) > 110) continue;
      if (red.some(q => Math.hypot(q[0] - x, q[2] - z) < 18)) continue; red.push([x, hole.height(x, z), z]);
    }
    const inst = (list, color) => { if (!list.length) return; const m = new THREE.InstancedMesh(stakeG, new THREE.MeshStandardMaterial({ color, roughness: 0.5 }), list.length); const m4 = new THREE.Matrix4(); list.forEach((p, i) => { m4.makeTranslation(p[0], p[1], p[2]); m.setMatrixAt(i, m4); }); m.castShadow = true; scene.add(m); };
    inst(white, 0xf2f2f2); inst(red, 0xd8342b);
  }
  makeClubhouse(hole) {
    const g = new THREE.Group();
    const t = hole.tangentAt(hole.L), [x, z] = [hole.gc[0] + t[0] * 75, hole.gc[1] + t[1] * 75];
    const y = hole.height(x, z);
    const stone = new THREE.MeshStandardMaterial({ color: 0x3a3836, roughness: 0.9, map: null });
    const wall = new THREE.MeshStandardMaterial({ color: 0xe9e4da, roughness: 0.8 });
    const glass = new THREE.MeshStandardMaterial({ color: 0x24323c, roughness: 0.05, metalness: 0.9, envMapIntensity: 1.4 });
    const roof = new THREE.MeshStandardMaterial({ color: 0x2b2b2d, roughness: 0.6 });
    const base = new THREE.Mesh(new THREE.BoxGeometry(56, 4, 18), stone); base.position.y = 2; g.add(base);
    const gl = new THREE.Mesh(new THREE.BoxGeometry(52, 5, 15), glass); gl.position.y = 6.5; g.add(gl);
    for (let i = -25; i <= 25; i += 5) { const m = new THREE.Mesh(new THREE.BoxGeometry(0.4, 5, 15.2), wall); m.position.set(i, 6.5, 0); g.add(m); }
    const rf = new THREE.Mesh(new THREE.BoxGeometry(62, 0.8, 23), roof); rf.position.y = 9.4; g.add(rf);
    const up = new THREE.Mesh(new THREE.BoxGeometry(20, 4, 12), wall); up.position.set(-10, 11.8, 0); g.add(up);
    g.children.forEach(m => { m.castShadow = true; m.receiveShadow = true; });
    g.position.set(x, y - 0.5, z); g.rotation.y = Math.atan2(t[0], t[1]);
    return g;
  }
  // hide trees that would block the view between the camera and a target
  clearView(cam, tgt) {
    const Z = new THREE.Matrix4().makeScale(0, 0, 0), touched = new Set();
    for (const t of this.hidden || []) for (const [im, i, m] of t.inst) { im.setMatrixAt(i, m); touched.add(im); }
    this.hidden = [];
    const ax = cam.x, az = cam.z, bx = tgt.x, bz = tgt.z, dx = bx - ax, dz = bz - az, L2 = dx * dx + dz * dz || 1;
    for (const t of this.trees) {
      const u = Math.max(0, Math.min(1, ((t.x - ax) * dx + (t.z - az) * dz) / L2));
      const px = ax + dx * u, pz = az + dz * u, d = Math.hypot(t.x - px, t.z - pz);
      const near = Math.hypot(t.x - ax, t.z - az);
      if ((d < t.r * 0.55 + 0.6 && u < 0.98) || near < t.r + 1.5) { this.hidden.push(t); for (const [im, i] of t.inst) { im.setMatrixAt(i, Z); touched.add(im); } }
    }
    for (const im of touched) im.instanceMatrix.needsUpdate = true;
  }
  update(t, focus) {
    if (this.sky) this.sky.material.uniforms.uTime.value = t;
    for (const m of this.treeMats) m.userData.uniforms.uTime.value = t;
    for (const w of this.waters) w.material.uniforms.uTime.value = t;
    // flag wave
    if (this.cloth) {
      const p = this.cloth.geometry.attributes.position, a = p.array, base = this.clothBase;
      for (let i = 0; i < p.count; i++) { const x = base[i * 3], y = base[i * 3 + 1]; a[i * 3 + 2] = Math.sin(x * 7 - t * 6) * 0.06 * x + Math.sin(y * 5 + t * 4) * 0.01; a[i * 3 + 1] = y - x * x * 0.08; }
      p.needsUpdate = true; this.cloth.geometry.computeVertexNormals();
      if (this.windDir != null) this.cloth.rotation.y = this.windDir;
    }
    if (focus) {
      const L = this.sunLight; L.target.position.copy(focus); L.position.copy(focus).addScaledVector(this.sunDir, 300); L.target.updateMatrixWorld();
    }
  }
}
