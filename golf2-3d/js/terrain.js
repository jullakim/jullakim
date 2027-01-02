// Terrain mesh + splat-mapped ground shader
import * as THREE from 'three';
import { S } from './course.js';

function axis(min, max, step, farMin, farMax, grow = 1.32) {
  const a = [];
  let v = min, s = step;
  const out = []; let x = min - step; s = step;
  while (x > farMin) { out.push(x); s *= grow; x -= s; }
  out.reverse();
  for (v = min; v <= max + 1e-6; v += step) out.push(v);
  x = out[out.length - 1]; s = step;
  while (x < farMax) { s *= grow; x += s; out.push(x); }
  return out;
}

export function buildSplat(hole, ppm = 2.2) {
  const b = hole.bounds;
  const W = Math.ceil((b.xmax - b.xmin) * ppm), H = Math.ceil((b.zmax - b.zmin) * ppm);
  const d1 = new Uint8Array(W * H * 4), d2 = new Uint8Array(W * H * 4);
  for (let j = 0; j < H; j++) {
    const z = b.zmin + (j + 0.5) / ppm;
    for (let i = 0; i < W; i++) {
      const x = b.xmin + (i + 0.5) / ppm;
      const s = hole.surface(x, z), k = (j * W + i) * 4;
      d1[k] = s.wf[0] * 255; d1[k + 1] = s.wf[1] * 255; d1[k + 2] = s.wf[2] * 255; d1[k + 3] = s.wf[3] * 255;
      d2[k] = s.w2[0] * 255; d2[k + 1] = s.w2[1] * 255; d2[k + 2] = s.w2[2] * 255; d2[k + 3] = s.t === S.TEE ? 255 : 0;
    }
  }
  const mk = d => { const t = new THREE.DataTexture(d, W, H, THREE.RGBAFormat); t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping; t.anisotropy = 8; t.needsUpdate = true; return t; };
  return { t1: mk(d1), t2: mk(d2), W, H, d1, d2 };
}

export function buildTerrainGeometry(hole, step = 2) {
  const b = hole.bounds;
  const xs = axis(b.xmin, b.xmax, step, b.xmin - 4200, b.xmax + 4200);
  const zs = axis(b.zmin, b.zmax, step, b.zmin - 4200, b.zmax + 4200);
  const nx = xs.length, nz = zs.length;
  const pos = new Float32Array(nx * nz * 3), uv = new Float32Array(nx * nz * 2);
  const hgt = new Float32Array(nx * nz);
  for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
    const x = xs[i], z = zs[j], k = j * nx + i;
    const h = hole.height(x, z); hgt[k] = h;
    pos[k * 3] = x; pos[k * 3 + 1] = h; pos[k * 3 + 2] = z;
    uv[k * 2] = (x - b.xmin) / (b.xmax - b.xmin); uv[k * 2 + 1] = (z - b.zmin) / (b.zmax - b.zmin);
  }
  const idx = new Uint32Array((nx - 1) * (nz - 1) * 6); let n = 0;
  for (let j = 0; j < nz - 1; j++) for (let i = 0; i < nx - 1; i++) {
    const a = j * nx + i, bq = a + 1, c = a + nx, d = c + 1;
    // split along the shorter diagonal for smoother shading
    if (Math.abs(hgt[a] - hgt[d]) < Math.abs(hgt[bq] - hgt[c])) { idx[n++] = a; idx[n++] = c; idx[n++] = d; idx[n++] = a; idx[n++] = d; idx[n++] = bq; }
    else { idx[n++] = a; idx[n++] = c; idx[n++] = bq; idx[n++] = bq; idx[n++] = c; idx[n++] = d; }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  g.setIndex(new THREE.BufferAttribute(idx, 1));
  g.computeVertexNormals();
  const ao = new Float32Array(nx * nz).fill(1);
  g.setAttribute('ao', new THREE.BufferAttribute(ao, 1));
  g.userData = { xs, zs, nx, nz };
  return g;
}

// darken ground under trees (soft baked AO)
export function bakeTreeAO(geo, trees) {
  const { xs, zs, nx } = geo.userData, ao = geo.attributes.ao.array;
  const findIdx = (arr, v) => { let lo = 0, hi = arr.length - 1; while (hi - lo > 1) { const m = (lo + hi) >> 1; if (arr[m] < v) lo = m; else hi = m; } return lo; };
  for (const t of trees) {
    const R = t.r * 1.35;
    const i0 = findIdx(xs, t.x - R), i1 = findIdx(xs, t.x + R) + 1, j0 = findIdx(zs, t.z - R), j1 = findIdx(zs, t.z + R) + 1;
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
      const d = Math.hypot(xs[i] - t.x, zs[j] - t.z) / R; if (d >= 1) continue;
      const k = j * nx + i; ao[k] *= 1 - 0.42 * (1 - d * d);
    }
  }
  geo.attributes.ao.needsUpdate = true;
}

export function terrainMaterial(hole, splat, noiseTex) {
  const b = hole.bounds;
  const dir = new THREE.Vector2(hole.gc[0] - hole.tee[0], hole.gc[1] - hole.tee[1]).normalize();
  const mat = new THREE.MeshStandardMaterial({ roughness: 0.95, metalness: 0, color: 0xffffff });
  const U = {
    tS1: { value: splat.t1 }, tS2: { value: splat.t2 }, tNoise: { value: noiseTex },
    uBounds: { value: new THREE.Vector4(b.xmin, b.zmin, b.xmax - b.xmin, b.zmax - b.zmin) },
    uDir: { value: dir }, uTeeDir: { value: new THREE.Vector2(...hole.tangentAt(0)) },
  };
  mat.userData.uniforms = U;
  mat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, U);
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nattribute float ao;\nvarying vec3 vWP;\nvarying float vAO;\nvarying vec3 vWN;')
      .replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\nvWP = (modelMatrix * vec4(transformed,1.0)).xyz;\nvAO = ao;\nvWN = normalize(mat3(modelMatrix) * objectNormal);');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>
uniform sampler2D tS1; uniform sampler2D tS2; uniform sampler2D tNoise; uniform vec4 uBounds; uniform vec2 uDir; uniform vec2 uTeeDir;
varying vec3 vWP; varying float vAO; varying vec3 vWN;
vec3 srgb(vec3 c){ return pow(c, vec3(2.2)); }
`)
      .replace('#include <map_fragment>', `
vec2 suv = (vWP.xz - uBounds.xy) / uBounds.zw;
float inside = step(0.0, suv.x) * step(suv.x, 1.0) * step(0.0, suv.y) * step(suv.y, 1.0);
vec4 s1 = texture2D(tS1, suv) * inside; vec4 s2 = texture2D(tS2, suv);
if (inside < 0.5) s2 = vec4(0.0, 1.0, 0.0, 0.0);
// sharpen the splat transitions (texture is ~0.45m/px)
float wFair = smoothstep(0.38, 0.62, s1.r), wGreen = smoothstep(0.4, 0.6, s1.g), wSand = smoothstep(0.42, 0.58, s1.b), wFringe = smoothstep(0.3, 0.7, s1.a);
float wPath = smoothstep(0.4, 0.6, s2.r), wDeep = s2.g, wTee = s2.a;
vec4 n0 = texture2D(tNoise, vWP.xz * 0.0031);
vec4 n1 = texture2D(tNoise, vWP.xz * 0.013);
vec4 n2 = texture2D(tNoise, vWP.xz * 0.061);
vec4 n3 = texture2D(tNoise, vWP.xz * 0.43);
vec4 n4 = texture2D(tNoise, vWP.xz * 2.1);
float fine = (n3.r - 0.5) * 0.7 + (n4.g - 0.5) * 0.6;
float dist = length(cameraPosition - vWP);
float nearK = 1.0 - smoothstep(8.0, 60.0, dist);
// rough: lush with dry patches and clover-dark clumps
vec3 rough = mix(srgb(vec3(0.30,0.45,0.18)), srgb(vec3(0.41,0.49,0.22)), smoothstep(0.35,0.72,n1.g));
rough = mix(rough, srgb(vec3(0.25,0.38,0.15)), smoothstep(0.45,0.8,n2.b) * 0.55);
rough = mix(rough, srgb(vec3(0.46,0.47,0.25)), smoothstep(0.6,0.9,n0.a) * 0.35);
rough *= 0.9 + fine * 0.32 * (0.4 + nearK * 0.6);
// forest floor under trees
vec3 deep = mix(srgb(vec3(0.20,0.31,0.13)), srgb(vec3(0.30,0.29,0.17)), smoothstep(0.45,0.8,n2.r) * 0.6);
deep *= 0.88 + fine * 0.3;
// distant forested hills: canopy lumps
float canopy = smoothstep(0.35, 0.75, n2.g) * 0.6 + smoothstep(0.4, 0.8, n3.b) * 0.4;
vec3 forest = mix(srgb(vec3(0.10,0.19,0.09)), srgb(vec3(0.20,0.32,0.13)), canopy);
forest = mix(forest, srgb(vec3(0.34,0.42,0.20)), smoothstep(0.62, 0.85, n0.r) * 0.6);
float farK = (1.0 - inside) + inside * smoothstep(0.55, 1.0, s2.g) * smoothstep(120.0, 260.0, dist) ;
deep = mix(deep, forest, clamp(farK, 0.0, 1.0));
// fairway: lengthwise mowing bands + faint cross-cut
float along = dot(vWP.xz, uDir);
float across = dot(vWP.xz, vec2(-uDir.y, uDir.x));
float band = smoothstep(0.35, 0.65, abs(fract(across / 12.0) - 0.5) * 2.0);
float cross = smoothstep(0.3, 0.7, abs(fract(along / 24.0) - 0.5) * 2.0);
vec3 fair = mix(srgb(vec3(0.34,0.56,0.19)), srgb(vec3(0.42,0.63,0.23)), band * 0.75 + cross * 0.25);
fair *= 0.97 + (n2.g - 0.5) * 0.1 + fine * (0.07 + nearK * 0.12);
// green: fine checker
float gs = smoothstep(0.35, 0.65, abs(fract(along / 4.4) - 0.5) * 2.0), gs2 = smoothstep(0.35, 0.65, abs(fract(across / 4.4) - 0.5) * 2.0);
vec3 grn = mix(srgb(vec3(0.33,0.58,0.22)), srgb(vec3(0.38,0.64,0.26)), gs * 0.6 + gs2 * 0.4);
grn *= 0.985 + (n1.b - 0.5) * 0.05 + fine * (0.025 + nearK * 0.06);
vec3 fringe = srgb(vec3(0.31,0.51,0.18)) * (0.95 + fine * 0.14);
float ts = smoothstep(0.35, 0.65, abs(fract(dot(vWP.xz, vec2(-uTeeDir.y, uTeeDir.x)) / 2.2) - 0.5) * 2.0);
vec3 tee = mix(srgb(vec3(0.37,0.58,0.22)), srgb(vec3(0.40,0.61,0.235)), ts) * (0.96 + fine * (0.08 + nearK * 0.14) + (n2.b - 0.5) * 0.08);
// bunker sand: warm, raked grain, darker shaded lip
vec3 sand = mix(srgb(vec3(0.80,0.73,0.57)), srgb(vec3(0.88,0.82,0.67)), n2.a);
sand *= 0.92 + (n4.r - 0.5) * 0.14 + (n3.g - 0.5) * 0.1;
float lip = 1.0 - smoothstep(0.5, 0.85, s1.b);
sand *= 1.0 - lip * 0.35;
vec3 path = srgb(vec3(0.58,0.57,0.54)) * (0.9 + (n3.b - 0.5) * 0.18 + (n4.a - 0.5) * 0.12);
path *= 1.0 - (1.0 - smoothstep(0.55, 0.9, s2.r)) * 0.25;
// basalt: porous, banded on cliff faces
float strata = 0.5 + 0.5 * sin(vWP.y * 2.3 + n2.r * 4.0);
vec3 rock = mix(srgb(vec3(0.15,0.14,0.13)), srgb(vec3(0.33,0.31,0.285)), clamp(n3.a * 0.7 + strata * 0.3, 0.0, 1.0));
rock *= 0.85 + (n4.b - 0.5) * 0.35;
vec3 col = mix(rough, deep, wDeep);
col = mix(col, fringe, wFringe);
col = mix(col, fair, wFair);
col = mix(col, tee, wTee * wFair);
col = mix(col, grn, wGreen);
col = mix(col, sand, wSand);
col = mix(col, path, wPath);
float slope = 1.0 - clamp(vWN.y, 0.0, 1.0);
float rk = max(smoothstep(0.22, 0.42, slope + (n2.r - 0.5) * 0.14) * (1.0 - wGreen) * (1.0 - wSand), s2.b * smoothstep(0.55, 0.8, s2.b + (n2.g - .5) * .7));
rk = clamp(rk, 0.0, 1.0);
col = mix(col, rock, rk);
// wet shoreline & underwater darkening
col *= mix(0.5, 1.0, smoothstep(-0.8, 0.5, vWP.y));
col *= vAO;
diffuseColor.rgb *= col;
`)
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
roughnessFactor = mix(0.98, 0.8, wGreen * 0.6 + wFair * 0.25);
roughnessFactor = mix(roughnessFactor, 0.88, rk);`);
  };
  return mat;
}
