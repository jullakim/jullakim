// Near-camera grass tufts: instanced blade cards scattered on rough / fringe around the play area.
import * as THREE from 'three';
import { S } from './course.js';
import { rng } from './util.js';

function bladeTexture() {
  const c = document.createElement('canvas'); c.width = 128; c.height = 128; const g = c.getContext('2d');
  const r = rng(12);
  for (let i = 0; i < 46; i++) {
    const x = 8 + r() * 112, h = 50 + r() * 74, w = 2 + r() * 3, lean = (r() - .5) * 26;
    const grd = g.createLinearGradient(0, 128, 0, 128 - h);
    const t = r();
    grd.addColorStop(0, `rgb(${40 + t * 20 | 0},${62 + t * 25 | 0},${26 | 0})`);
    grd.addColorStop(1, `rgb(${110 + t * 50 | 0},${140 + t * 40 | 0},${60 + t * 20 | 0})`);
    g.fillStyle = grd; g.beginPath(); g.moveTo(x - w, 128); g.quadraticCurveTo(x + lean * 0.3, 128 - h * 0.6, x + lean, 128 - h); g.quadraticCurveTo(x + lean * 0.3 + 1, 128 - h * 0.6, x + w, 128); g.fill();
  }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}

export class GrassField {
  constructor(scene, hole, count = 5000) {
    this.hole = hole; this.count = count;
    const g = new THREE.BufferGeometry();
    const pos = [], uv = [], nor = [], idx = [];
    for (let k = 0; k < 3; k++) {
      const a = k / 3 * Math.PI, cx = Math.cos(a) * 0.5, cz = Math.sin(a) * 0.5, b = pos.length / 3;
      pos.push(-cx, 0, -cz, cx, 0, cz, cx, 1, cz, -cx, 1, -cz); uv.push(0, 0, 1, 0, 1, 1, 0, 1);
      for (let i = 0; i < 4; i++) nor.push(0, 1, 0);
      idx.push(b, b + 1, b + 2, b, b + 2, b + 3);
    }
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setIndex(idx);
    const m = new THREE.MeshStandardMaterial({ map: bladeTexture(), alphaTest: 0.5, side: THREE.DoubleSide, roughness: 0.9, vertexColors: false });
    m.userData.u = { uTime: { value: 0 } };
    m.onBeforeCompile = sh => {
      sh.uniforms.uTime = m.userData.u.uTime;
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nuniform float uTime;')
        .replace('#include <begin_vertex>', `#include <begin_vertex>
          vec3 ip = instanceMatrix[3].xyz;
          float sw = sin(uTime * 2.1 + ip.x * 0.7 + ip.z * 0.5) * 0.12 + sin(uTime * 3.7 + ip.z) * 0.05;
          transformed.x += sw * position.y; transformed.z += sw * 0.6 * position.y;`);
      sh.fragmentShader = sh.fragmentShader.replace('#include <normal_fragment_begin>', THREE.ShaderChunk.normal_fragment_begin.replace(/normal \*= faceDirection;/g, ''));
    };
    this.mesh = new THREE.InstancedMesh(g, m, count);
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.mesh.receiveShadow = true; this.mesh.frustumCulled = false;
    this.mat = m; scene.add(this.mesh);
    this.center = null;
  }
  scatter(cx, cz, R = 22) {
    const hole = this.hole, r = rng((cx * 13 + cz * 7) | 0), m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), s = new THREE.Vector3(), p = new THREE.Vector3();
    const col = new THREE.Color();
    let n = 0;
    for (let tries = 0; tries < this.count * 3 && n < this.count; tries++) {
      const a = r() * Math.PI * 2, d = Math.sqrt(r()) * R;
      const x = cx + Math.cos(a) * d, z = cz + Math.sin(a) * d;
      const sf = hole.surface(x, z);
      let h;
      if (sf.t === S.ROUGH) h = 0.09 + r() * 0.1; else if (sf.t === S.DEEP || sf.t === S.OB) h = 0.16 + r() * 0.16;
      else if (sf.t === S.FRINGE) h = 0.05 + r() * 0.03; else if (sf.t === S.FAIRWAY && r() < 0.15) h = 0.035; else continue;
      if (sf.t !== S.FAIRWAY) h *= 1 - Math.max(sf.wf[0], sf.wf[3], sf.wf[1]) * 0.8;
      if (h < 0.03 && sf.t !== S.FAIRWAY) continue;
      const w = h * (1.1 + r() * 0.5);
      p.set(x, hole.height(x, z) - 0.01, z); q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), r() * 6.28); s.set(w, h, w);
      m4.compose(p, q, s); this.mesh.setMatrixAt(n, m4);
      const t = 0.75 + r() * 0.35; col.setRGB(t * (sf.t === S.DEEP ? 0.8 : 1), t, t * 0.9); this.mesh.setColorAt(n, col);
      n++;
    }
    this.mesh.count = n; this.mesh.instanceMatrix.needsUpdate = true; if (this.mesh.instanceColor) this.mesh.instanceColor.needsUpdate = true;
    this.center = [cx, cz];
  }
  update(t, focus) {
    this.mat.userData.u.uTime.value = t;
    if (focus && (!this.center || Math.hypot(focus[0] - this.center[0], focus[1] - this.center[1]) > 6)) this.scatter(focus[0], focus[1]);
  }
}
