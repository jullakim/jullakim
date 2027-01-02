// Stylised 3D golfer with an IK-driven swing. Golfer space: faces +z, target is +x, y up.
import * as THREE from 'three';
import { clamp, lerp, ease } from './util.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z);

export const LOOKS = {
  me: { gender: 'M', skin: '#f1c6a4', hair: '#2a1c16', hs: 'short', shirt: '#2f6fd6', bottom: 'pants', pants: '#27324a', cap: '#ffffff', shoes: '#f4f4f4' },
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

export class Golfer {
  constructor(look) {
    this.look = { ...LOOKS.me, ...look };
    const L = this.look, F = L.gender === 'F';
    this.root = new THREE.Group();
    const skin = mat(L.skin, 0.5, { emissive: new THREE.Color(L.skin).multiplyScalar(0.16) }), shirt = mat(L.shirt, 0.7), pants = mat(L.pants, 0.75), shoe = mat(L.shoes, 0.45), hair = mat(L.hair, 0.45);
    this.mats = { skin, shirt, pants, shoe, hair };
    const S = F ? 0.93 : 1.0; this.S = S;
    // pelvis & torso
    this.pelvis = new THREE.Group(); this.root.add(this.pelvis);
    const hipW = F ? 0.17 : 0.16;
    const hips = new THREE.Mesh(lathe([[0.001, -0.1], [hipW, -0.08], [hipW * 1.05, 0.0], [hipW * 0.9, 0.09], [0.001, 0.1]]), L.bottom === 'mini' ? pants : pants);
    hips.scale.set(1, 1, 0.75); this.pelvis.add(hips);
    if (L.bottom === 'mini') { const sk = new THREE.Mesh(lathe([[0.15, 0.06], [0.2, -0.12], [0.235, -0.2]], 24), pants); sk.geometry = sk.geometry.toNonIndexed(); sk.material = mat(L.pants, 0.75, { side: THREE.DoubleSide }); sk.scale.set(1, 1, 0.82); this.pelvis.add(sk); this.skirt = sk; }
    this.chest = new THREE.Group(); this.chest.position.y = 0.08; this.pelvis.add(this.chest);
    const torsoProfile = F ? [[0.001, 0], [0.135, 0.01], [0.12, 0.12], [0.15, 0.27], [0.165, 0.36], [0.12, 0.43], [0.05, 0.47], [0.001, 0.48]]
      : [[0.001, 0], [0.145, 0.01], [0.14, 0.12], [0.17, 0.28], [0.19, 0.37], [0.15, 0.45], [0.06, 0.49], [0.001, 0.5]];
    const torso = new THREE.Mesh(lathe(torsoProfile, 24), shirt); torso.scale.set(1, 1, 0.66); this.chest.add(torso);
    if (L.vneck) { const vn = new THREE.Mesh(new THREE.CircleGeometry(0.06, 3), skin); vn.position.set(0, 0.39, 0.106); vn.rotation.z = Math.PI / 2 * 3; vn.scale.set(1.3, 0.8, 1); vn.rotation.x = -0.35; this.chest.add(vn); }
    // collar
    const col = new THREE.Mesh(new THREE.TorusGeometry(0.066, 0.02, 8, 16), F ? shirt : mat('#ffffff', 0.6)); col.rotation.x = Math.PI / 2; col.position.y = 0.47; this.chest.add(col);
    // neck & head
    this.neck = new THREE.Group(); this.neck.position.y = 0.47; this.chest.add(this.neck);
    const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.05, 0.08, 10), skin); neck.position.y = 0.03; this.neck.add(neck);
    this.head = new THREE.Group(); this.head.position.y = 0.09; this.neck.add(this.head);
    const hr = F ? 0.165 : 0.17;
    const skull = new THREE.Mesh(new THREE.SphereGeometry(hr, 28, 20), skin); skull.scale.set(0.93, 1.03, 0.98); skull.position.y = hr * 0.92; this.head.add(skull);
    const jaw = new THREE.Mesh(new THREE.SphereGeometry(hr * 0.7, 20, 14), skin); jaw.position.set(0, hr * 0.5, hr * 0.2); jaw.scale.set(0.95, 0.8, 0.9); this.head.add(jaw);
    // face
    const eyeW = mat('#1b1412', 0.3), eyeH = new THREE.MeshBasicMaterial({ color: 0xffffff });
    for (const s of [-1, 1]) {
      const sc = new THREE.Mesh(new THREE.SphereGeometry(hr * (F ? 0.2 : 0.17), 16, 12), new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.3, emissive: 0x333333 })); sc.scale.set(0.85, F ? 1.15 : 1.0, 0.3); sc.position.set(s * hr * 0.36, hr * 0.9, hr * 0.9); this.head.add(sc);
      const e = new THREE.Mesh(new THREE.SphereGeometry(hr * (F ? 0.15 : 0.12), 14, 10), eyeW); e.scale.set(0.8, F ? 1.2 : 1.05, 0.3); e.position.set(s * hr * 0.35, hr * 0.88, hr * 0.94); this.head.add(e);
      const hl = new THREE.Mesh(new THREE.SphereGeometry(hr * 0.045, 8, 6), eyeH); hl.position.set(s * hr * 0.33 + hr * 0.04, hr * 0.96, hr * 0.99); this.head.add(hl);
      if (F) { const lash = new THREE.Mesh(new THREE.TorusGeometry(hr * 0.17, hr * 0.025, 4, 10, Math.PI), eyeW); lash.position.set(s * hr * 0.36, hr * 0.93, hr * 0.92); lash.scale.set(1, 0.9, 0.5); this.head.add(lash); }
      const brow = new THREE.Mesh(new THREE.BoxGeometry(hr * 0.32, hr * 0.05, hr * 0.05), hair); brow.position.set(s * hr * 0.36, hr * 1.2, hr * 0.9); brow.rotation.z = s * -0.12; this.head.add(brow);
      const ear = new THREE.Mesh(new THREE.SphereGeometry(hr * 0.2, 10, 8), skin); ear.scale.set(0.5, 1, 0.8); ear.position.set(s * hr * 0.95, hr * 0.85, 0); this.head.add(ear);
      if (F) { const bl = new THREE.Mesh(new THREE.CircleGeometry(hr * 0.13, 12), new THREE.MeshBasicMaterial({ color: 0xff8a9a, transparent: true, opacity: 0.45 })); bl.position.set(s * hr * 0.52, hr * 0.66, hr * 0.86); bl.rotation.y = s * 0.5; this.head.add(bl); }
    }
    const mouth = new THREE.Mesh(new THREE.TorusGeometry(hr * 0.12, hr * 0.022, 6, 12, Math.PI), mat(F ? '#c8505a' : '#7a3a30', 0.5)); mouth.position.set(0, hr * 0.52, hr * 0.93); mouth.rotation.set(0.2, 0, Math.PI); this.head.add(mouth);
    const nose = new THREE.Mesh(new THREE.SphereGeometry(hr * 0.07, 8, 6), skin); nose.position.set(0, hr * 0.74, hr * 1.0); this.head.add(nose);
    // hair
    const hcap = new THREE.Mesh(new THREE.SphereGeometry(hr * 1.06, 26, 18, 0, Math.PI * 2, 0, Math.PI * (L.cap && !F ? 0.62 : 0.56)), hair); hcap.position.y = hr * 0.98; hcap.rotation.x = L.cap && !F ? 0.35 : -0.25; this.head.add(hcap);
    if (!F) { for (let i = 0; i < 7; i++) { const sp = new THREE.Mesh(new THREE.ConeGeometry(hr * 0.2, hr * 0.42, 6), hair); const a = -0.9 + i * 0.3; sp.position.set(Math.sin(a) * hr * 0.55, hr * 1.55, Math.cos(a) * hr * 0.55 + hr * 0.1); sp.rotation.set(0.9 * Math.cos(a), 0, -0.9 * Math.sin(a)); this.head.add(sp); } }
    if (F) {
      const fr = new THREE.Mesh(new THREE.SphereGeometry(hr * 1.08, 20, 12, -0.9, 1.8, 0.35, 0.55), hair); fr.position.y = hr * 0.98; this.head.add(fr); // bangs
      if (L.hs === 'long') { const bk = new THREE.Mesh(lathe([[hr * 1.0, 0], [hr * 1.05, -hr * 0.8], [hr * 0.95, -hr * 2.5], [hr * 0.5, -hr * 2.75]], 18), hair); bk.scale.set(1, 1, 0.55); bk.position.set(0, hr * 1.05, -hr * 0.42); this.head.add(bk); this.longHair = bk; }
      if (L.hs === 'bob') { const bk = new THREE.Mesh(lathe([[hr * 1.08, 0], [hr * 1.12, -hr * 0.7], [hr * 0.9, -hr * 1.0]], 18), hair); bk.position.set(0, hr * 0.95, -hr * 0.1); this.head.add(bk); }
      if (L.hs === 'twin') for (const s of [-1, 1]) { const tw = new THREE.Mesh(lathe([[0.001, 0], [hr * 0.28, -hr * 0.2], [hr * 0.3, -hr * 1.2], [0.001, -hr * 1.9]], 12), hair); tw.position.set(s * hr * 0.95, hr * 1.2, -hr * 0.2); tw.rotation.z = s * 0.25; this.head.add(tw); const rb = new THREE.Mesh(new THREE.SphereGeometry(hr * 0.13, 8, 6), mat('#ff5d8f', 0.4)); rb.position.set(s * hr * 0.98, hr * 1.22, -hr * 0.2); this.head.add(rb); }
    }
    if (L.cap) {
      const cm = mat(L.cap, 0.7);
      const cp = new THREE.Mesh(new THREE.SphereGeometry(hr * 1.1, 24, 12, 0, Math.PI * 2, 0, Math.PI * 0.42), cm); cp.scale.set(1.02, 0.95, 1.06); cp.position.set(0, hr * 1.1, -hr * 0.02); cp.rotation.x = -0.12; this.head.add(cp);
      const br = new THREE.Mesh(new THREE.CylinderGeometry(hr * 0.95, hr * 0.95, 0.012, 24, 1, false, -Math.PI * 0.36, Math.PI * 0.72), cm); br.position.set(0, hr * 1.24, hr * 0.62); br.rotation.x = 0.16; br.scale.set(0.95, 1, 0.75); this.head.add(br);
      const bt = new THREE.Mesh(new THREE.SphereGeometry(hr * 0.1, 8, 6), cm); bt.position.set(0, hr * 2.15, -hr * 0.05); this.head.add(bt);
      const lg = new THREE.Mesh(new THREE.CircleGeometry(hr * 0.22, 16), mat('#1e4fa8', 0.6)); lg.position.set(0, hr * 1.55, hr * 1.02); lg.rotation.x = -0.35; this.head.add(lg);
    }
    if (L.visor) { const vs = new THREE.Mesh(new THREE.TorusGeometry(hr * 1.04, 0.012, 6, 24), mat(L.visor, 0.5)); vs.rotation.x = Math.PI / 2 - 0.15; vs.position.y = hr * 1.28; this.head.add(vs); const br = new THREE.Mesh(new THREE.CylinderGeometry(hr * 0.9, hr * 0.9, 0.012, 20, 1, false, -Math.PI * 0.42, Math.PI * 0.84), mat(L.visor, 0.5)); br.position.set(0, hr * 1.27, hr * 0.5); br.rotation.x = 0.1; this.head.add(br); }
    // limbs (placed each frame in root space)
    const limb = (r0, r1, len, m) => { const g = new THREE.CapsuleGeometry((r0 + r1) / 2, len, 4, 10); g.translate(0, len / 2, 0); const mesh = new THREE.Mesh(g, m); mesh.userData.len = len; this.root.add(mesh); return mesh; };
    const armM = L.gender === 'F' || L.sleeve === 'short' ? skin : shirt;
    const ar = F ? 0.9 : 1;
    this.uArm = [limb(0.05 * ar, 0.045 * ar, 0.24, shirt), limb(0.05 * ar, 0.045 * ar, 0.24, shirt)];
    this.fArm = [limb(0.042 * ar, 0.034 * ar, 0.23, skin), limb(0.042 * ar, 0.034 * ar, 0.23, skin)];
    const sleeve = (m) => { const s = new THREE.Mesh(new THREE.CylinderGeometry(0.062, 0.055, 0.12, 12), shirt); s.position.y = 0.05; m.add(s); };
    this.uArm.forEach(sleeve);
    if (!F) this.uArm.forEach(m => { m.material = shirt; });
    else this.uArm.forEach(m => { m.material = skin; });
    this.hand = [0, 1].map(i => { const h = new THREE.Mesh(new THREE.SphereGeometry(0.046, 12, 10), i === 0 ? mat(0xf7f7f2, 0.5) : skin); h.scale.set(1, 1.15, 0.9); this.root.add(h); return h; });
    const legM = L.bottom === 'mini' ? skin : pants;
    const lr = F ? 0.92 : 1;
    this.thigh = [limb(0.088 * lr, 0.07 * lr, 0.34, legM), limb(0.088 * lr, 0.07 * lr, 0.34, legM)];
    this.shin = [limb(0.066 * lr, 0.05 * lr, 0.34, legM), limb(0.066 * lr, 0.05 * lr, 0.34, legM)];
    const joint = (r, m) => { const j = new THREE.Mesh(new THREE.SphereGeometry(r, 12, 10), m); this.root.add(j); return j; };
    this.knee = [joint(0.068 * lr, legM), joint(0.068 * lr, legM)];
    this.elbow = [joint(0.044 * ar, F ? skin : shirt), joint(0.044 * ar, F ? skin : shirt)];
    this.shoulderJ = [joint(0.062 * ar, shirt), joint(0.062 * ar, shirt)];
    if (L.bottom === 'mini') { this.sock = [0, 1].map(() => { const s = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.047, 0.08, 10), mat('#ffffff', 0.7)); this.root.add(s); return s; }); }
    this.foot = [0, 1].map(() => { const g = new THREE.CapsuleGeometry(0.055, 0.13, 4, 10); g.rotateX(Math.PI / 2); g.scale(1, 0.75, 1); g.translate(0, 0.04, 0.05); const f = new THREE.Mesh(g, shoe); this.root.add(f); return f; });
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
