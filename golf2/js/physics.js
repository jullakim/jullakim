// Ball flight (drag + Magnus lift), bounce & roll on the course surfaces.
import { S } from './course.js';
import { clamp } from './util.js';

const G = 9.81, KD = 0.0046, R_BALL = 0.0214;

// 1편 distances (metres, total incl. roll) — M / F
export const CLUBS = [
  { id: 'DR', n: '드라이버', m: 250, f: 180, loft: 11, cl: 0.62, spin: 0.05, kind: 'wood', len: 1.12, tee: true },
  { id: 'W', n: '3번 우드', m: 200, f: 160, loft: 13, cl: 0.68, spin: 0.1, kind: 'wood', len: 1.06 },
  { id: 'UT', n: '유틸리티', m: 180, f: 140, loft: 15, cl: 0.72, spin: 0.16, kind: 'wood', len: 1.0 },
  { id: '4I', n: '4번 아이언', m: 170, f: 0, loft: 16, cl: 0.78, spin: 0.24, kind: 'iron', len: 0.98 },
  { id: '5I', n: '5번 아이언', m: 160, f: 0, loft: 17, cl: 0.82, spin: 0.3, kind: 'iron', len: 0.97 },
  { id: '6I', n: '6번 아이언', m: 150, f: 120, loft: 18, cl: 0.86, spin: 0.36, kind: 'iron', len: 0.96 },
  { id: '7I', n: '7번 아이언', m: 140, f: 110, loft: 20, cl: 0.9, spin: 0.44, kind: 'iron', len: 0.95 },
  { id: '8I', n: '8번 아이언', m: 130, f: 100, loft: 22, cl: 0.94, spin: 0.5, kind: 'iron', len: 0.94 },
  { id: '9I', n: '9번 아이언', m: 120, f: 90, loft: 25, cl: 0.98, spin: 0.57, kind: 'iron', len: 0.93 },
  { id: 'PW', n: '피칭 웨지', m: 100, f: 70, loft: 28, cl: 1.02, spin: 0.64, kind: 'iron', len: 0.91 },
  { id: 'AW', n: '어프로치 웨지', m: 80, f: 60, loft: 32, cl: 1.06, spin: 0.7, kind: 'iron', len: 0.9 },
  { id: 'SW', n: '샌드 웨지', m: 60, f: 50, loft: 38, cl: 1.1, spin: 0.76, kind: 'iron', len: 0.89 },
  { id: 'PT', n: '퍼터', m: 0, f: 0, loft: 2, cl: 0, spin: 0, kind: 'putter', len: 0.86, putt: true },
];
const CARRY = { DR: .9, W: .92, UT: .94, '4I': .94, '5I': .93, '6I': .94, '7I': .95, '8I': .955, '9I': .96, PW: .965, AW: .97, SW: .975 };

export const SURF = {
  [S.FAIRWAY]: { e: 0.32, k: 0.7, roll: 4.4 }, [S.TEE]: { e: 0.32, k: 0.7, roll: 4.4 },
  [S.ROUGH]: { e: 0.22, k: 0.5, roll: 5.5 }, [S.DEEP]: { e: 0.14, k: 0.32, roll: 9 }, [S.OB]: { e: 0.14, k: 0.32, roll: 9 },
  [S.GREEN]: { e: 0.2, k: 0.68, roll: 0.62 }, [S.FRINGE]: { e: 0.22, k: 0.64, roll: 1.6 },
  [S.SAND]: { e: 0.06, k: 0.18, roll: 14 }, [S.PATH]: { e: 0.55, k: 0.86, roll: 1.4 },
};
export const LIE = { [S.FAIRWAY]: 1, [S.TEE]: 1, [S.FRINGE]: 0.98, [S.GREEN]: 1, [S.ROUGH]: 0.9, [S.DEEP]: 0.75, [S.OB]: 0.75, [S.SAND]: 0.72, [S.PATH]: 0.95 };

export function clubTotal(ci, gender, grade = 2) {
  const c = CLUBS[ci]; if (c.putt) return 0;
  const base = gender === 'F' ? c.f : c.m; if (!base) return 0;
  return base + (grade - 2) * 5;
}
export function availableClubs(gender) { return CLUBS.map((c, i) => i).filter(i => CLUBS[i].putt || (gender === 'F' ? CLUBS[i].f : CLUBS[i].m) > 0); }

// pure flight step (no ground)
function flightStep(p, v, spinAxis, cl, wind, dt) {
  const rx = v[0] - wind[0], ry = v[1], rz = v[2] - wind[1];
  const sp = Math.hypot(rx, ry, rz);
  // lift = cl * sp * (spinAxis x vrel)
  const lx = spinAxis[1] * rz - spinAxis[2] * ry, ly = spinAxis[2] * rx - spinAxis[0] * rz, lz = spinAxis[0] * ry - spinAxis[1] * rx;
  const ax = -KD * sp * rx + cl * KD * sp * lx, ay = -G - KD * sp * ry + cl * KD * sp * ly, az = -KD * sp * rz + cl * KD * sp * lz;
  v[0] += ax * dt; v[1] += ay * dt; v[2] += az * dt;
  p[0] += v[0] * dt; p[1] += v[1] * dt; p[2] += v[2] * dt;
}
// spin axis for a shot travelling along horizontal dir (dx,dz); tilt>0 curves right (slice)
function spinAxisFor(dx, dz, curve) {
  // backspin axis = right of travel (x=-dz, z=dx) so lift is upward; curve>0 tilts it to slice (curve right)
  const c = Math.cos(curve), s = Math.sin(curve);
  return [-dz * c, -s, dx * c];
}

const cache = {};
// find launch speed that gives the wanted carry on flat ground, no wind
export function launchSpeed(ci, carry) {
  const c = CLUBS[ci], key = ci + ':' + Math.round(carry * 2);
  if (cache[key]) return cache[key];
  let lo = 5, hi = 95;
  for (let it = 0; it < 30; it++) {
    const v0 = (lo + hi) / 2, d = simulateCarry(ci, v0);
    if (d < carry) lo = v0; else hi = v0;
  }
  return (cache[key] = (lo + hi) / 2);
}
function simulateCarry(ci, v0) {
  const c = CLUBS[ci], la = c.loft * Math.PI / 180;
  const p = [0, 0, 0], v = [0, Math.sin(la) * v0, Math.cos(la) * v0], ax = spinAxisFor(0, 1, 0);
  for (let i = 0; i < 4000; i++) { flightStep(p, v, ax, c.cl, [0, 0], 0.01); if (p[1] < 0 && v[1] < 0) break; }
  return p[2];
}
export function carryOf(ci, total) { return total * (CARRY[CLUBS[ci].id] || 1); }

// --- full shot simulation. returns {path:[[x,y,z,t]], events, rest, landing, hazard}
export function simulateShot(world, o) {
  const hole = world.hole;
  const c = CLUBS[o.ci];
  const pts = [], events = [];
  const p = [o.x, o.y + R_BALL, o.z];
  let t = 0;
  const trees = world.treeGrid;
  let v;
  if (c.putt) {
    v = [o.dir[0] * o.speed, 0, o.dir[1] * o.speed];
  } else {
    const v0 = launchSpeed(o.ci, o.carry);
    const la = (c.loft + (o.loftAdj || 0)) * Math.PI / 180;
    v = [o.dir[0] * Math.cos(la) * v0, Math.sin(la) * v0, o.dir[1] * Math.cos(la) * v0];
  }
  const axis = spinAxisFor(o.dir[0], o.dir[1], o.curve || 0);
  let air = !c.putt, bounces = 0, lastLand = [o.x, o.z], landing = null, result = null;
  let spinK = c.spin, spinLeft = 0;
  const dt = 1 / 120;
  const wind = c.putt ? [0, 0] : (o.wind || [0, 0]);
  let lastDry = [o.x, o.z];
  pts.push([p[0], p[1], p[2], 0]);
  for (let step = 0; step < 120 * 40; step++) {
    t += dt;
    if (air) {
      flightStep(p, v, axis, bounces ? 0 : c.cl, wind, dt);
      // tree collision
      if (trees) {
        const hit = trees.hit(p);
        if (hit && !o.noTrees) {
          if (hit.type === 'canopy') { const k = 0.25 + Math.random() * 0.25; v[0] *= k * (Math.random() < .5 ? -0.4 : 1); v[2] *= k; v[1] = Math.min(v[1], 0) * 0.3 - 1; events.push({ t, type: 'tree' }); }
          else { v[0] *= -0.35; v[2] *= -0.35; events.push({ t, type: 'trunk' }); }
        }
      }
      const sf = hole.surface(p[0], p[2]);
      const gh = hole.height(p[0], p[2]);
      if (sf.t !== S.WATER && sf.t !== S.SEA) lastDry = [p[0], p[2]];
      // water surface contact
      if ((sf.t === S.WATER || sf.t === S.SEA) && p[1] <= (sf.level ?? 0) + R_BALL && v[1] < 0) {
        pts.push([p[0], sf.level ?? 0, p[2], t]); events.push({ t, type: 'splash', x: p[0], z: p[2] });
        result = { type: 'water', at: [p[0], p[2]], dry: lastDry, sea: sf.t === S.SEA }; break;
      }
      if (p[1] <= gh + R_BALL && v[1] < 0) {
        p[1] = gh + R_BALL;
        const n = hole.normal(p[0], p[2]);
        const sp = SURF[sf.t] || SURF[S.ROUGH];
        if (!landing) { landing = [p[0], p[1], p[2], t]; events.push({ t, type: 'land', surf: sf.t }); spinLeft = spinK * (o.carry ? Math.min(1, o.carry / 60) : 1); }
        else events.push({ t, type: 'bounce', surf: sf.t });
        // reflect
        const vn = v[0] * n[0] + v[1] * n[1] + v[2] * n[2];
        let tx = v[0] - vn * n[0], ty = v[1] - vn * n[1], tz = v[2] - vn * n[2];
        const soft = sf.t === S.GREEN || sf.t === S.FRINGE ? 1.35 : 1.05;
        const keep = sp.k * (bounces === 0 ? (1 - spinK * soft) : 0.92 * (1 - spinLeft * 0.5));
        tx *= keep; ty *= keep; tz *= keep;
        const e = sp.e * (bounces === 0 ? 1 : 0.8);
        v = [tx - vn * e * n[0], ty - vn * e * n[1], tz - vn * e * n[2]];
        bounces++;
        if (-vn * e < 1.2 || sf.t === S.SAND) { air = false; v[1] = 0; }
      }
    } else {
      // rolling
      const sf = hole.surface(p[0], p[2]);
      if (sf.t === S.WATER || sf.t === S.SEA) { events.push({ t, type: 'splash', x: p[0], z: p[2] }); result = { type: 'water', at: [p[0], p[2]], dry: lastDry, sea: sf.t === S.SEA }; break; }
      lastDry = [p[0], p[2]];
      const sp = SURF[sf.t] || SURF[S.ROUGH];
      const [gx, gz] = hole.slope(p[0], p[2]);
      let ax = -G * gx * 0.82, az = -G * gz * 0.82;
      const spd = Math.hypot(v[0], v[2]);
      let fr = sp.roll * (sf.t === S.GREEN ? (world.greenSpeed || 1) : 1);
      if (spinLeft > 0.01) { fr += spinLeft * (sf.t === S.GREEN || sf.t === S.FRINGE ? 9 : 4); spinLeft *= Math.exp(-dt * 1.6); }
      if (spd > 1e-4) { ax -= fr * v[0] / spd; az -= fr * v[2] / spd; }
      const nvx = v[0] + ax * dt, nvz = v[2] + az * dt;
      // stop when friction would reverse velocity and slope can't move it
      if (spd < 0.03 && Math.hypot(G * gx, G * gz) * 0.82 < fr * 1.05) { v = [0, 0, 0]; result = { type: 'rest' }; break; }
      if (spd > 1e-4 && (nvx * v[0] + nvz * v[2]) < 0 && Math.hypot(G * gx, G * gz) * 0.82 < fr) { v = [0, 0, 0]; result = { type: 'rest' }; break; }
      v[0] = nvx; v[2] = nvz;
      p[0] += v[0] * dt; p[2] += v[2] * dt; p[1] = hole.height(p[0], p[2]) + R_BALL;
      // cup
      const [hx, hz] = hole.pin, dcup = Math.hypot(p[0] - hx, p[2] - hz);
      if (dcup < 0.055) {
        const s2 = Math.hypot(v[0], v[2]);
        if (s2 < 1.35) { pts.push([hx, p[1] - 0.05, hz, t]); events.push({ t, type: 'cup' }); result = { type: 'holed' }; break; }
        else if (!events.some(e => e.type === 'lip')) { events.push({ t, type: 'lip' }); const k = 0.6; v[0] *= k; v[2] *= k; const a = (Math.random() - .5) * 0.9, c2 = Math.cos(a), s3 = Math.sin(a); v = [v[0] * c2 - v[2] * s3, 0, v[0] * s3 + v[2] * c2]; }
      }
    }
    if (step % 2 === 0) pts.push([p[0], p[1], p[2], t]);
    if (Math.hypot(p[0] - o.x, p[2] - o.z) > 900) { result = { type: 'ob' }; break; }
  }
  pts.push([p[0], p[1], p[2], t]);
  if (!result) result = { type: 'rest' };
  const restSurf = hole.surface(p[0], p[2]);
  if (result.type === 'rest' && restSurf.t === S.OB) result = { type: 'ob' };
  return { pts, events, result, rest: [p[0], p[2]], landing, restSurf, dur: t };
}

// spatial hash of trees for collision
export function makeTreeGrid(list) {
  const cell = 12, map = new Map();
  for (const t of list) {
    const x0 = Math.floor((t.x - t.r) / cell), x1 = Math.floor((t.x + t.r) / cell), z0 = Math.floor((t.z - t.r) / cell), z1 = Math.floor((t.z + t.r) / cell);
    for (let i = x0; i <= x1; i++) for (let j = z0; j <= z1; j++) { const k = i + ',' + j; if (!map.has(k)) map.set(k, []); map.get(k).push(t); }
  }
  return {
    hit(p) {
      const a = map.get(Math.floor(p[0] / cell) + ',' + Math.floor(p[2] / cell)); if (!a) return null;
      for (const t of a) {
        const d = Math.hypot(p[0] - t.x, p[2] - t.z), hy = p[1] - t.y;
        if (hy < 0 || hy > t.h) continue;
        if (hy > t.h * 0.5 && d < t.r * 0.72) return { type: 'canopy', t };
        if (d < t.trunk + 0.05 && hy < t.h * 0.7) return { type: 'trunk', t };
      }
      return null;
    },
  };
}

// predicted carry point ignoring terrain (for aim marker)
export function predictCarry(o) {
  const c = CLUBS[o.ci];
  const v0 = launchSpeed(o.ci, o.carry), la = c.loft * Math.PI / 180;
  const p = [0, 0, 0], v = [o.dir[0] * Math.cos(la) * v0, Math.sin(la) * v0, o.dir[1] * Math.cos(la) * v0];
  const ax = spinAxisFor(o.dir[0], o.dir[1], 0);
  let apex = 0;
  for (let i = 0; i < 4000; i++) { flightStep(p, v, ax, c.cl, o.wind || [0, 0], 0.01); apex = Math.max(apex, p[1]); if (p[1] < (o.dh || 0) && v[1] < 0) break; }
  return { x: p[0], z: p[2], apex };
}
