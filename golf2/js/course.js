// Hole model: geometry of the layout, height field, surface classification.
import { clamp, lerp, smooth, rad, makeNoise, rng } from './util.js';

export const S = { ROUGH: 0, FAIRWAY: 1, GREEN: 2, FRINGE: 3, SAND: 4, TEE: 5, WATER: 6, SEA: 7, PATH: 8, DEEP: 9, OB: 10 };
export const SURF_NAME = ['러프', '페어웨이', '그린', '프린지', '벙커', '티', '해저드', '바다', '카트길', '깊은 러프', 'OB'];

export class Hole {
  constructor(def) {
    this.def = def;
    this.N = makeNoise(1000 + def.no * 17);
    this.N2 = makeNoise(77 + def.no * 5);
    this.pts = def.path.map(([r, f]) => [-r, f]);
    this.seg = []; let L = 0;
    for (let i = 0; i < this.pts.length - 1; i++) {
      const [ax, az] = this.pts[i], [bx, bz] = this.pts[i + 1];
      const len = Math.hypot(bx - ax, bz - az);
      this.seg.push({ ax, az, dx: (bx - ax) / len, dz: (bz - az) / len, len, d0: L }); L += len;
    }
    this.L = L;
    this.tee = this.pts[0];
    this.gc = this.pts[this.pts.length - 1];
    const th = rad(def.heading);
    this.south = [-Math.sin(th), -Math.cos(th)];
    this.north = [Math.sin(th), Math.cos(th)];
    this.fw = def.fw;
    // elliptical features placed along the path
    const place = (o) => {
      const [x, z] = this.posAt(o.d, o.s), t = this.tangentAt(o.d);
      const a = Math.atan2(t[0], t[1]) + rad(o.a || 0);
      return { ...o, x, z, ca: Math.cos(a), sa: Math.sin(a), rx: o.r[0], rz: o.r[1] };
    };
    this.bunkers = (def.bunkers || []).map(place);
    this.ponds = (def.ponds || []).map(place);
    this.inlets = (def.inlets || []).map(place);
    this.oreums = (def.oreum || []).map(([r, f, H, R]) => ({ x: -r, z: f, H, R }));
    // green
    const g = def.green; this.gr = g.r;
    const gt = this.tangentAt(this.L);
    this.gA = Math.atan2(gt[0], gt[1]);
    this.gca = Math.cos(this.gA); this.gsa = Math.sin(this.gA);
    // reference heights (computed without features)
    this.teeH = this.baseH(this.tee[0], this.tee[1]) + 0.55;
    this.greenH = this.baseH(this.gc[0], this.gc[1]) + 0.35;
    for (const p of this.ponds) p.level = this.baseH(p.x, p.z) - 0.9;
    this.pin = this.pinPos();
    this.ob = Math.max(52, this.fw / 2 + 40);
    // bounds of the detailed play area
    let xmin = 1e9, xmax = -1e9, zmin = 1e9, zmax = -1e9;
    for (const [x, z] of this.pts) { xmin = Math.min(xmin, x); xmax = Math.max(xmax, x); zmin = Math.min(zmin, z); zmax = Math.max(zmax, z); }
    const m = 150;
    this.bounds = { xmin: xmin - m, xmax: xmax + m, zmin: zmin - 90, zmax: zmax + 120 };
  }
  // --- path helpers ---
  project(x, z) {
    let best = 1e18, bd = 0, bs = 0, over = 0;
    const n = this.seg.length;
    for (let i = 0; i < n; i++) {
      const g = this.seg[i];
      const t = (x - g.ax) * g.dx + (z - g.az) * g.dz;
      const tc = clamp(t, 0, g.len);
      const px = g.ax + g.dx * tc, pz = g.az + g.dz * tc;
      const dist2 = (x - px) ** 2 + (z - pz) ** 2;
      if (dist2 < best) {
        best = dist2;
        // extend the line past the path ends so lateral offset stays meaningful
        const te = (i === 0 && t < 0) || (i === n - 1 && t > g.len) ? t : tc;
        const qx = g.ax + g.dx * te, qz = g.az + g.dz * te;
        bd = g.d0 + te;
        bs = (x - qx) * -g.dz + (z - qz) * g.dx; // + = right of play line
        over = te === t && (t < 0 || t > g.len) ? (t < 0 ? -t : t - g.len) : 0;
      }
    }
    return { d: bd, s: bs, over, dist: Math.sqrt(best) };
  }
  posAt(d, s = 0) {
    let g = this.seg[this.seg.length - 1];
    if (d < 0) g = this.seg[0]; else for (const q of this.seg) if (d <= q.d0 + q.len) { g = q; break; }
    const t = d - g.d0;
    return [g.ax + g.dx * t - g.dz * s, g.az + g.dz * t + g.dx * s];
  }
  tangentAt(d) {
    let g = this.seg[this.seg.length - 1];
    for (const q of this.seg) if (d <= q.d0 + q.len) { g = q; break; }
    return [g.dx, g.dz];
  }
  elevAt(d) {
    const e = this.def.elev; if (!e || !e.length) return 0;
    if (d <= e[0][0]) return e[0][1];
    for (let i = 0; i < e.length - 1; i++) if (d <= e[i + 1][0]) { const t = (d - e[i][0]) / (e[i + 1][0] - e[i][0]); const u = t * t * (3 - 2 * t); return lerp(e[i][1], e[i + 1][1], u); }
    return e[e.length - 1][1];
  }
  coastDist(x, z) { // >0 = seaward
    const c = x * this.south[0] + z * this.south[1] - this.def.coast;
    return c + this.N2(x * 0.004, z * 0.004) * 16 + this.N2(x * 0.02, z * 0.02) * 4;
  }
  ell(f, x, z) { // elliptical metric: 0 centre, 1 edge
    const dx = x - f.x, dz = z - f.z;
    const u = dx * f.ca - dz * f.sa, v = dx * f.sa + dz * f.ca;
    return Math.sqrt((u / f.rx) ** 2 + (v / f.rz) ** 2);
  }
  shapeNoise(f, x, z, k = 0.22) { const a = Math.atan2(z - f.z, x - f.x); return 1 + k * (this.N(Math.cos(a) * 1.3 + f.x * 0.1, Math.sin(a) * 1.3 + f.z * 0.1)); }
  greenMetric(x, z) {
    const dx = x - this.gc[0], dz = z - this.gc[1];
    const u = dx * this.gca - dz * this.gsa, v = dx * this.gsa + dz * this.gca;
    const a = Math.atan2(v, u);
    const n = 1 + 0.09 * this.N(Math.cos(a) * 1.1 + 5, Math.sin(a) * 1.1 + 9) + 0.04 * this.N(Math.cos(a) * 3, Math.sin(a) * 3);
    return Math.sqrt((u / this.gr[0]) ** 2 + (v / this.gr[1]) ** 2) / n;
  }
  greenUnd(x, z) {
    const g = this.def.green, dx = x - this.gc[0], dz = z - this.gc[1];
    let h = g.slope[0] * -dx + g.slope[1] * dz; // slope given as [right, forward]
    for (const [r, f, a, w] of g.und || []) { const bx = this.gc[0] - r, bz = this.gc[1] + f; h += a * Math.exp(-((x - bx) ** 2 + (z - bz) ** 2) / (w * w)); }
    return h;
  }
  // --- height without local features ---
  baseH(x, z) {
    const p = this.project(x, z);
    const half = this.fw > 0 ? this.fw / 2 : 14;
    const lat = Math.sqrt(p.s * p.s + p.over * p.over);
    const k = smooth(half + 4, half + 48, lat);
    let h = 7 + this.elevAt(clamp(p.d, 0, this.L));
    h += this.N.fbm(x * 0.0055, z * 0.0055, 4) * 7.5 * lerp(0.16, 1, k);
    h += this.N(x * 0.028, z * 0.028) * 1.3 * lerp(0.25, 1, k);
    // distant hills
    const far = smooth(170, 700, lat);
    if (far > 0) h += far * (this.N.fbm(x * 0.0016 + 9, z * 0.0016 - 3, 3) * 0.5 + 0.55) * 55;
    for (const o of this.oreums) {
      const r = Math.hypot(x - o.x, z - o.z) / o.R;
      if (r < 3) { h += o.H * Math.exp(-r * r * 1.6) * (1 - 0.35 * Math.exp(-r * r * 30)); }
    }
    // inland never dips below the sea (no accidental lakes)
    const c = this.coastDist(x, z);
    if (c < -20) h = Math.max(h, lerp(1.6, 3.5, smooth(-20, -120, c)));
    return h;
  }
  height(x, z) {
    let h = this.baseH(x, z);
    // tee box
    {
      const t = this.tee, dx = x - t[0], dz = z - t[1];
      const tg = this.tangentAt(0), u = dx * tg[1] - dz * tg[0], v = dx * tg[0] + dz * tg[1];
      const m = 1 - smooth(0, 3.5, Math.max(Math.abs(u) - 6, Math.abs(v + 3) - 10, 0));
      if (m > 0) h = lerp(h, this.teeH, m);
    }
    // green complex
    {
      const e = this.greenMetric(x, z);
      if (e < 2.2) {
        const m = 1 - smooth(1.05, 2.0, e);
        h = lerp(h, this.greenH + this.greenUnd(x, z), m);
      }
    }
    for (const b of this.bunkers) {
      const e = this.ell(b, x, z) / this.shapeNoise(b, x, z);
      if (e < 1.5) h += -1.0 * smooth(1.0, 0.5, e) + 0.32 * Math.exp(-(((e - 1.1) / 0.13) ** 2));
    }
    for (const p of this.ponds) {
      const e = this.ell(p, x, z) / this.shapeNoise(p, x, z, 0.15);
      if (e < 2.2) {
        // raised banks keep the water contained, then the bowl drops below the water line
        const bank = p.level + 0.25 + Math.max(0, e - 0.95) * 1.4;
        if (e > 0.9) h = Math.max(h, lerp(bank, h, smooth(1.3, 2.2, e)));
        h = Math.min(h, lerp(p.level - 1.7, h, smooth(0.72, 1.02, e)));
      }
    }
    for (const q of this.inlets) {
      const e = this.ell(q, x, z) / this.shapeNoise(q, x, z, 0.28);
      if (e < 1.6) h = lerp(-6, h, smooth(0.9, 1.06, e));
    }
    const c = this.coastDist(x, z);
    if (c > -30) h = lerp(h, -7, smooth(-3, 7, c));
    return h;
  }
  pathOffset(d) { return (this.fw > 0 ? this.fw / 2 : 16) + 12 + this.N(d * 0.006, 3.3) * 5; }
  // --- surface classification; returns {t, w:[fw,green,sand,fringe], w2:[path,deep,rock]} ---
  surface(x, z, full = false) {
    const p = this.project(x, z);
    const wf = [0, 0, 0, 0], w2 = [0, 0, 0];
    const h = full ? this.height(x, z) : 0;
    // water
    for (const q of this.ponds) { const e = this.ell(q, x, z) / this.shapeNoise(q, x, z, 0.15); if (e < 0.93) return { t: S.WATER, p, wf, w2, level: q.level }; }
    for (const q of this.inlets) { const e = this.ell(q, x, z) / this.shapeNoise(q, x, z, 0.28); if (e < 0.95) return { t: S.SEA, p, wf, w2, level: 0 }; }
    const c = this.coastDist(x, z);
    if (c > 2) return { t: S.SEA, p, wf, w2, level: 0 };
    let t = S.ROUGH;
    const lat = Math.sqrt(p.s * p.s + p.over * p.over);
    // green
    const ge = this.greenMetric(x, z);
    if (ge < 1) { wf[1] = 1 - smooth(0.93, 1.0, ge); t = S.GREEN; }
    if (ge < 1.18) { wf[3] = Math.max(wf[3], smooth(0.9, 1.0, ge) * (1 - smooth(1.12, 1.18, ge))); if (ge >= 1) t = S.FRINGE; }
    // fairway
    if (this.fw > 0 && t === S.ROUGH) {
      const half = this.fw / 2 * (1 + 0.13 * this.N(p.d * 0.012, 1.7)) + 2.2 * this.N(p.d * 0.05, 7.1);
      const d0 = this.def.fwStart, d1 = this.L - 4;
      let m = (1 - smooth(half - 1.2, half + 0.6, Math.abs(p.s)));
      m *= smooth(d0 - 1, d0 + 1, p.d + Math.max(0, half - Math.abs(p.s)) * 0.3 - Math.abs(p.s) * 0.35);
      m *= 1 - smooth(d1, d1 + 2, p.d);
      if (m > 0.5) t = S.FAIRWAY;
      wf[0] = m;
      // first cut
      wf[3] = Math.max(wf[3], (1 - smooth(half + 1.5, half + 3, Math.abs(p.s))) * (1 - m) * smooth(d0 - 6, d0, p.d) * (1 - smooth(d1, d1 + 4, p.d)));
    }
    if (this.def.apron && t === S.ROUGH) {
      const m = (1 - smooth(8, 9.5, Math.abs(p.s))) * smooth(this.L - this.def.apron - 1, this.L - this.def.apron + 1, p.d);
      if (m > 0.5) t = S.FAIRWAY; wf[0] = Math.max(wf[0], m);
    }
    // tee box
    {
      const tt = this.tee, dx = x - tt[0], dz = z - tt[1], tg = this.tangentAt(0);
      const u = dx * tg[1] - dz * tg[0], v = dx * tg[0] + dz * tg[1];
      const e = Math.max(Math.abs(u) - 5.5, Math.abs(v + 3) - 9.5);
      if (e < 0) { t = S.TEE; wf[0] = 1; }
      else wf[3] = Math.max(wf[3], 1 - smooth(0, 1.2, e));
    }
    // bunkers (override)
    for (const bk of this.bunkers) {
      const e = this.ell(bk, x, z) / this.shapeNoise(bk, x, z);
      if (e < 1.05) { const m = 1 - smooth(0.94, 1.02, e); wf[2] = Math.max(wf[2], m); if (m > 0.5) t = S.SAND; }
    }
    // cart path
    if (p.d > -25 && p.d < this.L + 25) {
      const po = this.pathOffset(p.d);
      const m = 1 - smooth(1.15, 1.6, Math.abs(p.s - po));
      if (m > 0 && t === S.ROUGH) { w2[0] = m; if (m > 0.5) t = S.PATH; }
    }
    // deep rough / forest floor
    const half = this.fw > 0 ? this.fw / 2 : 12;
    const deep = smooth(half + 16, half + 34, lat);
    if (t === S.ROUGH) { w2[1] = deep; if (deep > 0.6) t = S.DEEP; }
    if (lat > this.ob && t !== S.GREEN) t = S.OB;
    // coastal rock
    if (c > -9) w2[2] = smooth(-9, 0, c);
    return { t, p, wf, w2, h };
  }
  pinPos() {
    const r = rng(this.def.no * 31 + 7);
    const a = r() * Math.PI * 2, k = 0.25 + r() * 0.35;
    const x = this.gc[0] + Math.cos(a) * this.gr[0] * k, z = this.gc[1] + Math.sin(a) * this.gr[1] * k;
    return [x, z];
  }
  slope(x, z) { const e = 0.35; return [(this.height(x + e, z) - this.height(x - e, z)) / (2 * e), (this.height(x, z + e) - this.height(x, z - e)) / (2 * e)]; }
  normal(x, z) { const [gx, gz] = this.slope(x, z); const l = Math.hypot(gx, 1, gz); return [-gx / l, 1 / l, -gz / l]; }
}
