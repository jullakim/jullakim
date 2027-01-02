// 건백이 2 — game controller: holes, shots, camera, HUD, story.
import * as THREE from 'three';
import { World } from './world.js';
import { HOLES, COURSE, PROLOGUE, COMPANIONS, CAST, endingFor } from './holes.js';
import { S, SURF_NAME } from './course.js';
import { CLUBS, clubTotal, availableClubs, carryOf, simulateShot, makeTreeGrid, predictCarry, LIE, SURF } from './physics.js';
import { Golfer, LOOKS, lookFromV1 } from './golfer.js';
import { Sound } from './audio.js';
import { GrassField } from './grass.js';
import { clamp, lerp, rng, ease } from './util.js';

const $ = s => document.querySelector(s);
const ZONE = 7.5;          // accuracy sweet-spot half width (gauge units)
const GSPEED = 104;        // gauge speed units/s
const V3 = (x, y, z) => new THREE.Vector3(x, y, z);

const GRADES = [['골생아', 5], ['골린이', 5], ['백돌이', 5], ['구십돌이', 10], ['팔십돌이', 15], ['싱글', 20], ['프로', 30], ['신', 50]];
function gradeFromGP(gp) { let acc = 0; for (let i = 0; i < GRADES.length; i++) { if (gp < acc + GRADES[i][1] || i === GRADES.length - 1) return { i, n: GRADES[i][0] }; acc += GRADES[i][1]; } return { i: 2, n: '백돌이' }; }

export class Game {
  constructor(renderer) {
    this.renderer = renderer;
    this.world = new World(renderer);
    this.camera = new THREE.PerspectiveCamera(50, 1, 0.08, 45000);
    this.clock = 0;
    this.mode = 'title';
    this.quality = localStorage.getItem('gb2_q') || (matchMedia('(pointer:coarse)').matches ? 'mid' : 'high');
    // player identity from 1편
    const v1 = lookFromV1();
    this.name = (v1 && v1.name) || '건백이';
    this.look = v1 || LOOKS.me;
    let gp = 0; try { gp = +(localStorage.getItem('gunbaek_gp') || 0); } catch (e) { }
    this.grade = gradeFromGP(gp);
    this.gender = this.look.gender || 'M';
    this.isDev = this.name === '주니핑';
    this.clubs = availableClubs(this.gender);
    this.camPos = V3(0, 10, -10); this.camLook = V3(0, 0, 0); this.camTargetPos = V3(); this.camTargetLook = V3(); this.camLerp = 4;
    this.ui();
    this.portraits = {};
  }
  // ---------- setup ----------
  async boot() {
    this.makePortraits();
    const save = this.loadSave();
    if (save && save.hole < HOLES.length) $('#btnContinue').classList.remove('hidden');
    $('#ttHello').textContent = `${this.name} · ${this.grade.n}${this.look !== LOOKS.me ? ' (1편 캐릭터 연동)' : ''}`;
    await this.loadHole(4, true); // title backdrop: 바다 건너
    this.mode = 'title'; this.titleT = 0;
  }
  makePortraits() {
    const rt = new THREE.WebGLRenderTarget(160, 160, { colorSpace: THREE.SRGBColorSpace });
    const sc = new THREE.Scene(); sc.background = new THREE.Color(0x8ec5ea);
    sc.add(new THREE.HemisphereLight(0xffffff, 0x88aa88, 1.6)); const dl = new THREE.DirectionalLight(0xffffff, 2.2); dl.position.set(1, 2, 3); sc.add(dl);
    const cam = new THREE.PerspectiveCamera(26, 1, 0.05, 20);
    const who = { '건백이': this.look, '서아': LOOKS.seoa, '하린': LOOKS.harin, '미미': LOOKS.mimi };
    const px = new Uint8Array(160 * 160 * 4);
    for (const k in who) {
      const g = new Golfer(who[k]); g.poseStand(0); g.neck.rotation.set(0, 0, 0); sc.add(g.root); g.root.updateMatrixWorld(true);
      const hp = new THREE.Vector3(); g.head.getWorldPosition(hp); hp.y += 0.13;
      cam.position.set(0.18, hp.y + 0.03, 0.95); cam.lookAt(hp.x, hp.y - 0.02, hp.z);
      this.renderer.setRenderTarget(rt); this.renderer.render(sc, cam); this.renderer.readRenderTargetPixels(rt, 0, 0, 160, 160, px); this.renderer.setRenderTarget(null);
      const c = document.createElement('canvas'); c.width = c.height = 160; const cx = c.getContext('2d'); const id = cx.createImageData(160, 160);
      for (let y = 0; y < 160; y++) id.data.set(px.subarray((159 - y) * 640, (160 - y) * 640), y * 640);
      cx.putImageData(id, 0, 0); this.portraits[k] = c.toDataURL();
      sc.remove(g.root);
    }
    rt.dispose();
  }
  loadSave() { try { return JSON.parse(localStorage.getItem('gb2_save') || 'null'); } catch (e) { return null; } }
  writeSave() { try { localStorage.setItem('gb2_save', JSON.stringify({ hole: this.round.hole, scores: this.round.scores, comp: this.round.comp, mull: this.round.mull, missions: this.round.missions })); } catch (e) { } }
  // ---------- hole loading ----------
  async loadHole(idx, quiet = false) {
    const def = HOLES[idx];
    if (!quiet) { $('#loading').classList.remove('hidden'); $('#ldHole').textContent = `HOLE ${def.no}`; $('#ldName').textContent = def.name; $('#ldPar').textContent = `PAR ${def.par}`; $('#ldFill').style.width = '5%'; }
    await new Promise(r => setTimeout(r, 30));
    const prog = p => { $('#ldFill').style.width = (p * 100 | 0) + '%'; };
    const q = this.quality;
    this.world.build(def, prog, { trees: q === 'high' ? { max: 1100 } : q === 'mid' ? { max: 800, density: 0.8 } : { max: 500, density: 0.6, noCards: true } });
    const w = this.world, hole = w.hole; this.hole = hole;
    w.treeGrid = makeTreeGrid(w.trees);
    w.greenSpeed = 1;
    this.applyQuality();
    // wind
    const r = rng(def.no * 53 + (Date.now() / 86400000 | 0));
    const coastal = def.coast < 120;
    const ws = (coastal ? 2.6 : 0.6) + r() * (coastal ? 3.2 : 2.6), wa = r() * Math.PI * 2;
    this.wind = [Math.cos(wa) * ws, Math.sin(wa) * ws]; this.windSpeed = ws;
    w.windDir = Math.atan2(this.wind[0], this.wind[1]) - Math.PI / 2;
    // actors
    const sc = w.scene;
    this.golfer = new Golfer(this.look); sc.add(this.golfer.root);
    this.comps = [new Golfer(LOOKS.seoa), new Golfer(LOOKS.harin), new Golfer(LOOKS.mimi)];
    this.comps.forEach((g, i) => { g.idleStand(); g.phase.t = i * 1.7; sc.add(g.root); });
    const bm = new THREE.Mesh(new THREE.SphereGeometry(0.0214, 20, 14), new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.35 }));
    bm.castShadow = true; sc.add(bm); this.ballMesh = bm;
    const bs = new THREE.Mesh(new THREE.CircleGeometry(0.03, 16), new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.4, depthWrite: false })); bs.rotation.x = -Math.PI / 2; bs.renderOrder = 3; sc.add(bs); this.ballShadow = bs;
    const tg = new THREE.BufferGeometry(); tg.setAttribute('position', new THREE.BufferAttribute(new Float32Array(600 * 3), 3)); tg.setDrawRange(0, 0);
    this.trail = new THREE.Line(tg, new THREE.LineBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.85 })); this.trail.frustumCulled = false; sc.add(this.trail);
    // aim reticle
    const ring = new THREE.Mesh(new THREE.RingGeometry(0.78, 1.0, 48), new THREE.MeshBasicMaterial({ color: 0xffd54a, transparent: true, opacity: 0.9, depthWrite: false, depthTest: false, side: THREE.DoubleSide, fog: false }));
    ring.rotation.x = -Math.PI / 2; ring.renderOrder = 5; sc.add(ring); this.reticle = ring;
    const dot = new THREE.Mesh(new THREE.CircleGeometry(0.22, 20), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.9, depthWrite: false, depthTest: false, fog: false })); dot.renderOrder = 6;
    dot.rotation.x = -Math.PI / 2; sc.add(dot); this.reticleDot = dot;
    this.buildSlopeGrid();
    this.drawMinimapBase();
    this.grass = this.quality === 'low' ? null : new GrassField(sc, hole, this.quality === 'high' ? 7000 : 4000);
    if (!quiet) { $('#ldFill').style.width = '100%'; await new Promise(r => setTimeout(r, 120)); $('#loading').classList.add('hidden'); }
    // hole state
    this.hs = { strokes: 0, putts: 0, sand: 0, teeFW: null, gir: false, ball: [...hole.tee], surf: S.TEE, y: hole.teeH, prev: null, mullUsed: false, done: false, over: false };
    this.placeBall();
  }
  applyQuality() {
    const q = this.quality, L = this.world.sunLight;
    const size = q === 'high' ? 2048 : q === 'mid' ? 1536 : 1024;
    if (L.shadow.mapSize.x !== size) { L.shadow.mapSize.set(size, size); if (L.shadow.map) { L.shadow.map.dispose(); L.shadow.map = null; } }
    this.renderer.shadowMap.enabled = q !== 'low';
    this.renderer.setPixelRatio(Math.min(devicePixelRatio, q === 'high' ? 2 : q === 'mid' ? 1.5 : 1));
    this.resize();
  }
  // ---------- flow ----------
  startStory(cont) {
    Sound.init(); Sound.click();
    const save = cont ? this.loadSave() : null;
    this.round = save ? { kind: 'story', hole: save.hole, scores: save.scores, comp: save.comp, mull: save.mull ?? 3, missions: save.missions || 0 } : { kind: 'story', hole: 0, scores: [], comp: [[], [], []], mull: 3, missions: 0 };
    $('#title').classList.add('hidden');
    if (!save) { this.mode = 'story'; this.say(PROLOGUE, () => this.playHole(0)); this.titleT = 0; }
    else this.playHole(save.hole);
  }
  startPractice(i) {
    Sound.init(); Sound.click();
    this.round = { kind: 'practice', hole: i, scores: [], comp: [[], [], []], mull: 99, missions: 0 };
    $('#pick').classList.add('hidden'); $('#title').classList.add('hidden');
    this.playHole(i);
  }
  async playHole(i) {
    this.round.hole = i;
    $('#hud').classList.add('hidden');
    await this.loadHole(i);
    Sound.ambience(true);
    this.mode = 'preview'; this.prevT = 0;
    const def = HOLES[i];
    $('#hiNo').textContent = def.no; $('#hiName').textContent = def.name; $('#hiMeta').textContent = `PAR ${def.par} · ${Math.round(this.hole.L)}m · 바람 ${this.windSpeed.toFixed(1)}m/s`; $('#holeIntro').classList.remove('hidden');
    $('#shotTap').style.display = 'block';
    this.updateHoleCard();
    const lines = this.round.kind === 'story' ? def.intro : [];
    this.previewDone = false;
    this.say(lines, () => { this.previewDone = true; });
  }
  endPreview() {
    if (this.mode !== 'preview') return;
    $('#dlg').classList.add('hidden'); $('#holeIntro').classList.add('hidden'); this.dlgActive = false;
    const def = this.hole.def;
    if (this.round.kind === 'story') { const m = $('#mission'); m.textContent = `🎯 미션: ${def.mission.text}`; m.classList.remove('hidden'); setTimeout(() => m.classList.add('hidden'), 4200); }
    $('#hud').classList.remove('hidden');
    this.beginShot(true);
  }
  // ---------- shots ----------
  placeBall() {
    const [x, z] = this.hs.ball; const y = this.hole.height(x, z);
    this.hs.y = y; this.ballMesh.position.set(x, y + 0.0214 + (this.hs.surf === S.TEE ? 0.03 : 0), z);
  }
  pinDist() { const [x, z] = this.hs.ball, [px, pz] = this.hole.pin; return Math.hypot(px - x, pz - z); }
  beginShot(first) {
    const hs = this.hs, hole = this.hole;
    hs.surf = first ? S.TEE : hole.surface(hs.ball[0], hs.ball[1]).t;
    this.placeBall();
    const onGreen = hs.surf === S.GREEN;
    // club choice
    this.ci = this.autoClub();
    this.aimAuto();
    this.mode = 'aim';
    this.gauge = { ph: 0, v: 0, dir: 1, pow: 0 };
    this.setGolferClub();
    this.golfer.address();
    this.positionActors();
    if (this.grass) { const [dx, dz] = this.aimDir(); this.grass.scatter(hs.ball[0] + dx * 7, hs.ball[1] + dz * 7); }
    this.updateHud();
    this.trail.geometry.setDrawRange(0, 0);
    this.camLerp = first ? 100 : 3;
    $('#shotTap').style.display = 'block'; $('#hud').classList.remove('flying'); $('#flyInfo').classList.add('hidden');
    this.aimCamera(true);
  }
  autoClub() {
    const hs = this.hs, d = this.pinDist(), lie = LIE[hs.surf] ?? 1;
    if (hs.surf === S.GREEN || (hs.surf === S.FRINGE && d < 18)) return CLUBS.length - 1;
    const par = this.hole.def.par;
    const list = this.clubs.filter(ci => !CLUBS[ci].putt && (CLUBS[ci].id !== 'DR' || hs.surf === S.TEE));
    if (hs.surf === S.TEE && par >= 4) return list.find(ci => CLUBS[ci].id === 'DR') ?? list[0];
    // shortest club that reaches; otherwise the longest available
    for (let k = list.length - 1; k >= 0; k--) { const t = clubTotal(list[k], this.gender, this.grade.i) * lie; if (t >= d * 0.98) return list[k]; }
    return list[0];
  }
  clubAllowed(ci) {
    const c = CLUBS[ci], s = this.hs.surf;
    if (c.id === 'DR' && s !== S.TEE) return false;
    if (s === S.GREEN && !c.putt) return false;
    if (c.putt && !(s === S.GREEN || s === S.FRINGE || (s === S.FAIRWAY && this.pinDist() < 40))) return false;
    return true;
  }
  changeClub(d) {
    if (this.mode !== 'aim') return;
    const L = this.clubs; let k = L.indexOf(this.ci);
    for (let n = 0; n < L.length; n++) { k = (k + d + L.length) % L.length; if (this.clubAllowed(L[k])) break; }
    this.ci = L[k]; Sound.click(); this.setGolferClub(); this.aimAuto(true); this.updateHud(); this.aimCamera(false);
  }
  setGolferClub() { const c = CLUBS[this.ci]; this.golfer.setClub(c.kind, c.len); }
  shotTotal() { return clubTotal(this.ci, this.gender, this.grade.i) * (LIE[this.hs.surf] ?? 1); }
  aimAuto(keepDir) {
    const hole = this.hole, [x, z] = this.hs.ball, c = CLUBS[this.ci];
    const [px, pz] = hole.pin;
    if (c.putt) { this.aim = Math.atan2(px - x, pz - z); this.aimOffset = 0; this.puttMax = [5, 10, 20, 30, 45].find(m => m >= this.pinDist() * 1.3) || 45; return; }
    const reach = this.shotTotal(), d = this.pinDist();
    let tx = px, tz = pz;
    if (reach < d * 0.97) {
      const p = hole.project(x, z); const dd = Math.min(hole.L, p.d + reach * 0.96);
      [tx, tz] = hole.posAt(dd, 0);
      // stay roughly the reach distance from the ball
      const k = reach * 0.96 / Math.max(1, Math.hypot(tx - x, tz - z)); tx = x + (tx - x) * Math.min(1, k); tz = z + (tz - z) * Math.min(1, k);
    }
    if (!keepDir || this.aim == null) this.aim = Math.atan2(tx - x, tz - z);
  }
  aimDir() { return [Math.sin(this.aim), Math.cos(this.aim)]; }
  positionActors() {
    const hs = this.hs, hole = this.hole, [bx, bz] = hs.ball, [dx, dz] = this.aimDir();
    const right = [-dz, dx];
    // golfer stands left of the ball facing "right" vector
    const g = this.golfer, off = g.ballOffset();
    const gx = bx - right[0] * off, gz = bz - right[1] * off;
    g.root.position.set(gx, hole.height(gx, gz), gz);
    g.root.rotation.y = Math.atan2(right[0], right[1]);
    // companions stand behind / beside
    const onGreen = hs.surf === S.GREEN || CLUBS[this.ci].putt;
    const spots = onGreen ? [[-4.5, 3.5], [3.8, 5.5], [5, -1.5]] : hs.surf === S.TEE ? [[-6.5, -4], [5.5, -6.5], [8.5, -2.8]] : [[-7, -6], [5.5, -8], [8.5, -4]];
    this.comps.forEach((c, i) => {
      const [r, f] = spots[i];
      let x = bx + right[0] * r + dx * f, z = bz + right[1] * r + dz * f;
      if (onGreen) { const [gx, gz] = hole.gc; const a = Math.atan2(bx - gx, bz - gz) + [1.6, 2.5, -1.9][i]; const rr = Math.max(hole.gr[0], hole.gr[1]) + 2.5 + i * 0.7; x = gx + Math.sin(a) * rr; z = gz + Math.cos(a) * rr; }
      const sf = hole.surface(x, z);
      if (sf.t === S.WATER || sf.t === S.SEA) { c.root.visible = false; return; }
      c.root.visible = true;
      c.root.position.set(x, hole.height(x, z), z);
      c.root.rotation.y = Math.atan2(bx - x, bz - z);
      c.setClub('iron', 0.93);
    });
  }
  // ---------- input ----------
  ui() {
    $('#btnStory').onclick = () => this.startStory(false);
    $('#btnContinue').onclick = () => this.startStory(true);
    $('#btnPractice').onclick = () => { Sound.init(); this.showPick(); };
    $('#pickClose').onclick = () => $('#pick').classList.add('hidden');
    $('#clubPrev').onclick = e => { e.stopPropagation(); this.changeClub(-1); };
    $('#clubNext').onclick = e => { e.stopPropagation(); this.changeClub(1); };
    $('#btnCard').onclick = e => { e.stopPropagation(); this.showCard(false); };
    $('#cardClose').onclick = () => { $('#card').classList.add('hidden'); if (this.cardCb) { const f = this.cardCb; this.cardCb = null; f(); } };
    $('#btnMull').onclick = e => { e.stopPropagation(); this.mulligan(); };
    $('#btnMenu').onclick = e => { e.stopPropagation(); this.openMenu(); };
    $('#mResume').onclick = () => $('#menu').classList.add('hidden');
    $('#mTitle').onclick = () => { location.reload(); };
    $('#mQuality').onclick = () => { this.quality = { high: 'mid', mid: 'low', low: 'high' }[this.quality]; localStorage.setItem('gb2_q', this.quality); this.applyQuality(); this.openMenu(); };
    $('#mSound').onclick = () => { Sound.enabled = !Sound.enabled; this.openMenu(); };
    const hold = (el, d) => {
      let iv = null; const go = e => { e.preventDefault(); e.stopPropagation(); this.nudgeAim(d); let n = 0; iv = setInterval(() => { n++; this.nudgeAim(d * (n > 8 ? 3 : 1)); }, 70); };
      const stop = () => { clearInterval(iv); iv = null; };
      el.addEventListener('pointerdown', go); el.addEventListener('pointerup', stop); el.addEventListener('pointerleave', stop); el.addEventListener('pointercancel', stop);
    };
    hold($('#aimL'), 1); hold($('#aimR'), -1);
    // tap / drag surface
    const tap = $('#shotTap');
    let sx = 0, sy = 0, moved = false, down = false, a0 = 0;
    tap.addEventListener('pointerdown', e => { down = true; moved = false; sx = e.clientX; sy = e.clientY; a0 = this.aim; });
    tap.addEventListener('pointermove', e => { if (!down || this.mode !== 'aim' || this.gauge.ph) return; const dx = e.clientX - sx; if (Math.abs(dx) > 8) moved = true; if (moved) { this.aim = a0 - dx * 0.0022 * (CLUBS[this.ci].putt ? 0.5 : 1); this.aimCamera(false); this.updateHud(); } });
    tap.addEventListener('pointerup', e => { if (down && !moved) this.tapShot(); down = false; });
    $('#dlg').addEventListener('pointerdown', e => { e.stopPropagation(); this.advanceDialog(); });
    window.addEventListener('keydown', e => {
      if (e.code === 'Space') { e.preventDefault(); if (this.dlgActive) this.advanceDialog(); else this.tapShot(); }
      if (e.code === 'ArrowLeft') this.nudgeAim(1); if (e.code === 'ArrowRight') this.nudgeAim(-1);
      if (e.code === 'ArrowUp') this.changeClub(-1); if (e.code === 'ArrowDown') this.changeClub(1);
    });
    addEventListener('resize', () => this.resize());
  }
  nudgeAim(d) { if (this.mode !== 'aim' || this.gauge.ph) return; this.aim += d * (CLUBS[this.ci].putt ? 0.0035 : 0.006); this.aimCamera(false); this.updateHud(); }
  showPick() {
    const el = $('#pickList'); el.innerHTML = '';
    HOLES.forEach((h, i) => { const b = document.createElement('button'); b.className = 'pk'; b.innerHTML = `<b>${h.no}H</b><span>${h.name}<br>PAR ${h.par}</span>`; b.onclick = () => this.startPractice(i); el.appendChild(b); });
    $('#pick').classList.remove('hidden');
  }
  openMenu() { $('#mQuality').textContent = '그래픽: ' + { high: '높음', mid: '보통', low: '낮음' }[this.quality]; $('#mSound').textContent = '소리: ' + (Sound.enabled ? '켜짐' : '꺼짐'); $('#menu').classList.remove('hidden'); }
  // ---------- gauge ----------
  tapShot() {
    if (this.mode === 'preview') { if (this.dlgActive) this.advanceDialog(); else this.endPreview(); return; }
    if (this.mode !== 'aim') return;
    Sound.init();
    const g = this.gauge;
    if (g.ph === 0) { g.ph = 1; g.v = 0; g.dir = 1; Sound.tick(); $('#gauge').classList.add('ph1'); }
    else if (g.ph === 1) { g.pow = this.lockPow(g.v); g.ph = 2; g.dir = -1; Sound.tick(); $('#gauge').classList.remove('ph1'); $('#gauge').classList.add('ph2'); }
    else if (g.ph === 2) { this.strike(g.pow, g.v); }
    this.updateGauge();
  }
  lockPow(v) { const el = $('#gauge'), w = (el && el.clientWidth) || 300, half = 12 / w * 130; if (Math.abs(v - 100) <= half) return 100; return clamp(v, 2, 115); }
  updateGauge() {
    const g = this.gauge, pct = v => ((v + 15) / 130 * 100) + '%';
    $('#gMark').style.left = pct(g.ph ? g.v : 0);
    $('#gPow').style.display = g.ph === 2 ? 'block' : 'none'; $('#gPow').style.left = pct(g.pow);
    const zw = ZONE * 2 / 130 * 100; $('#gZoneL').style.left = `calc(${pct(0)} - ${zw / 2}%)`; $('#gZoneL').style.width = zw + '%';
    $('#gZoneR').style.left = 'calc(' + pct(100) + ' - 12px)'; $('#gZoneR').style.width = '24px';
    const c = CLUBS[this.ci];
    if (c.putt && this.puttRec != null) { $('#gTarget').style.display = 'block'; $('#gTarget').style.left = pct(this.puttRec); } else $('#gTarget').style.display = 'none';
    $('#gLbl').textContent = g.ph === 0 ? '탭 ① 스윙 시작' : g.ph === 1 ? '탭 ② 파워' : '탭 ③ 초록 구간에서 임팩트!';
    $('#gLbl').style.opacity = g.ph === 0 ? 1 : 0.55;
    if (!g.ph) $('#gauge').classList.remove('ph1', 'ph2');
  }
  tickGauge(dt) {
    const g = this.gauge; if (!g || !g.ph) return;
    const sp = GSPEED * (CLUBS[this.ci].putt ? 0.8 : 1);
    if (g.ph === 1) { g.v += g.dir * sp * dt; if (g.v >= 115) { g.v = 115; g.dir = -1; } if (g.v <= 0 && g.dir < 0) { g.v = 0; g.dir = 1; } this.golfer.backswing(clamp(g.v / 100, 0, 1.12)); }
    else if (g.ph === 2) { g.v -= sp * 1.05 * dt; if (g.v < -15) { this.strike(g.pow, -15); return; } }
    this.updateGauge();
  }
  // ---------- strike ----------
  strike(pow, acc) {
    const g = this.gauge; g.ph = 3; $('#shotTap').style.display = 'none'; $('#hud').classList.add('flying');
    this.mode = 'swing';
    const c = CLUBS[this.ci], hs = this.hs;
    hs.prev = { ball: [...hs.ball], surf: hs.surf, strokes: hs.strokes, putts: hs.putts, sand: hs.sand };
    let e = acc; // 0 = perfect
    let outcome = 'ok';
    let distK = pow / 100, curve = 0, dirErr = 0, extra = 0;
    if (!c.putt && pow > 100.5) {
      const r = Math.random();
      if (r < 0.05) outcome = 'shank'; else if (r < 0.14) outcome = 'whiff'; else { extra = (Math.random() < 0.5 ? -1 : 1) * (10 + Math.random() * 40); outcome = 'over'; }
    }
    const ae = Math.abs(e);
    if (!c.putt) {
      if (ae > ZONE) { curve = Math.sign(-e) * clamp((ae - ZONE) * 0.028 + 0.05, 0, 0.55); dirErr = Math.sign(-e) * (ae - ZONE) * 0.004; }
      else curve = -e * 0.006;
    } else dirErr = -e * 0.0022;
    this.golfer.strike(pow / 100, () => this.launch({ pow, distK, curve, dirErr, extra, outcome, acc: ae }));
    Sound.swing();
  }
  launch(o) {
    const c = CLUBS[this.ci], hs = this.hs, hole = this.hole;
    if (o.outcome === 'whiff') { this.pop('헛스윙!', 'bad'); this.pop('벌타 없이 다시', 'small'); setTimeout(() => this.beginShot(false), 1400); return; }
    hs.strokes++;
    const [x, z] = hs.ball;
    let aim = this.aim + o.dirErr;
    if (o.outcome === 'shank') aim -= 0.75;
    const dir = [Math.sin(aim), Math.cos(aim)];
    let sim;
    if (c.putt) {
      const D = this.puttMax * o.pow / 100;
      const a = SURF[S.GREEN].roll * (this.world.greenSpeed || 1);
      sim = simulateShot(this.world, { ci: this.ci, x, y: hs.y, z, dir, speed: Math.sqrt(2 * a * D) });
      Sound.impact(0.5, true);
    } else {
      const total = this.shotTotal() * o.distK + o.extra * (LIE[hs.surf] ?? 1);
      const carry = Math.max(3, carryOf(this.ci, Math.max(5, total))) * (o.outcome === 'shank' ? 0.45 : 1);
      sim = simulateShot(this.world, { ci: this.ci, x, y: hs.y + (hs.surf === S.TEE ? 0.03 : 0), z, dir, carry, curve: o.curve, wind: this.wind });
      Sound.impact(Math.min(1, o.pow / 100));
      if (o.outcome === 'shank') this.pop('생크!', 'bad');
      else if (o.outcome === 'over') this.pop('오버스윙!', 'bad');
      else if (o.acc <= ZONE * 0.35) this.pop('NICE SHOT!', 'good');
      else if (o.acc <= ZONE) this.pop('GOOD', 'small');
      else this.pop(o.curve > 0 ? '슬라이스…' : '훅…', 'bad');
    }
    this.flight = { sim, t: 0, idx: 0, ev: 0, putt: !!c.putt, start: [x, hs.y, z], dir };
    this.mode = 'flight';
    this.camLerp = 2.2;
    this.reticle.visible = this.reticleDot.visible = false;
  }
  tickFlight(dt) {
    const f = this.flight, sim = f.sim, pts = sim.pts;
    f.t += dt * (f.putt ? 1 : 1.0);
    while (f.idx < pts.length - 2 && pts[f.idx + 1][3] <= f.t) f.idx++;
    const a = pts[f.idx], b = pts[Math.min(f.idx + 1, pts.length - 1)];
    const k = b[3] > a[3] ? clamp((f.t - a[3]) / (b[3] - a[3]), 0, 1) : 1;
    const p = V3(lerp(a[0], b[0], k), lerp(a[1], b[1], k), lerp(a[2], b[2], k));
    this.ballMesh.position.copy(p);
    // events
    while (f.ev < sim.events.length && sim.events[f.ev].t <= f.t) {
      const e = sim.events[f.ev++];
      if (e.type === 'land' || e.type === 'bounce') Sound.land(e.surf);
      if (e.type === 'tree' || e.type === 'trunk') { Sound.tree(); this.pop('나무 맞음!', 'bad'); }
      if (e.type === 'splash') { Sound.splash(); this.splashAt(e.x, e.z); }
      if (e.type === 'cup') { Sound.cup(); }
      if (e.type === 'lip') this.pop('아깝다!', 'small');
    }
    // trail
    if (!f.putt) {
      const arr = this.trail.geometry.attributes.position.array; const n = Math.min(599, f.idx + 1);
      for (let i = 0; i <= n; i++) { const q = pts[Math.floor(i * (f.idx + 1) / (n + 1))] || a; arr[i * 3] = q[0]; arr[i * 3 + 1] = q[1]; arr[i * 3 + 2] = q[2]; }
      arr[(n + 1) * 3] = p.x; arr[(n + 1) * 3 + 1] = p.y; arr[(n + 1) * 3 + 2] = p.z;
      this.trail.geometry.setDrawRange(0, n + 2); this.trail.geometry.attributes.position.needsUpdate = true;
    }
    this.flightCamera(p, dt);
    { const d = Math.hypot(p.x - f.start[0], p.z - f.start[2]), hgt = Math.max(0, p.y - this.hole.height(p.x, p.z)); const fi = $('#flyInfo'); fi.classList.remove('hidden');
      fi.innerHTML = f.putt ? `<b>${d.toFixed(1)}</b>m` : `비거리 <b>${d.toFixed(0)}</b>m${hgt > 1 ? ` · 높이 ${hgt.toFixed(0)}m` : ''}`; }
    if (f.t >= sim.dur + (f.putt ? 0.3 : 0.6)) this.shotEnd();
  }
  splashAt(x, z) {
    const g = new THREE.Group(); const m = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.85 });
    for (let i = 0; i < 24; i++) { const d = new THREE.Mesh(new THREE.SphereGeometry(0.08 + Math.random() * 0.1, 6, 4), m); const a = Math.random() * 6.28, s = 1 + Math.random() * 3; d.userData.v = V3(Math.cos(a) * s * 0.5, 3 + Math.random() * 4, Math.sin(a) * s * 0.5); g.add(d); }
    const y = this.hole.surface(x, z).level ?? 0; g.position.set(x, y, z); this.world.scene.add(g);
    this.splash = { g, t: 0 };
  }
  shotEnd() {
    if (this.mode !== 'flight') return;
    this.mode = 'rest';
    const sim = this.flight.sim, hs = this.hs, hole = this.hole, c = CLUBS[this.ci];
    const res = sim.result;
    const wasTee = hs.prev.surf === S.TEE;
    if (c.putt) hs.putts++;
    if (res.type === 'holed') return this.holeOut();
    if (res.type === 'water') {
      hs.strokes++;
      this.pop(res.sea ? '바다에 퐁당!' : '해저드!', 'bad'); this.pop('1벌타 · 드롭', 'small');
      // drop: last dry point, moved back to safe land
      let [dx, dz] = res.dry; const [bx, bz] = hs.prev.ball;
      for (let i = 0; i < 40; i++) { const s = hole.surface(dx, dz); if (s.t !== S.WATER && s.t !== S.SEA && s.t !== S.OB && hole.height(dx, dz) > 0.5) break; dx += (bx - dx) * 0.08; dz += (bz - dz) * 0.08; }
      hs.ball = [dx, dz];
      this.comment('bad');
      if (hs.strokes >= hole.def.par * 2) { hs.strokes = hole.def.par * 2; this.pop('더블파… 볼 집어요', 'bad'); return setTimeout(() => this.holeOut(true), 1500); }
      return setTimeout(() => this.beginShot(false), 1700);
    }
    if (res.type === 'ob') {
      hs.strokes++; this.pop('OB!', 'bad'); this.pop('1벌타 · 제자리에서 다시', 'small');
      hs.ball = [...hs.prev.ball]; this.comment('bad');
      if (hs.strokes >= hole.def.par * 2) { hs.strokes = hole.def.par * 2; this.pop('더블파… 볼 집어요', 'bad'); return setTimeout(() => this.holeOut(true), 1500); }
      return setTimeout(() => this.beginShot(wasTee), 1700);
    }
    hs.ball = [...sim.rest];
    const surf = sim.restSurf.t;
    if (surf === S.SAND) { hs.sand++; this.pop('벙커…', 'bad'); }
    if (wasTee && hole.def.par >= 4) hs.teeFW = surf === S.FAIRWAY;
    if (surf === S.GREEN && hs.strokes <= hole.def.par - 2) hs.gir = true;
    if (surf === S.GREEN && !c.putt) { this.pop(hs.strokes === 1 && hole.def.par === 3 ? '원 온!' : '온 그린!', 'good'); this.comment('good'); }
    else if (surf === S.FAIRWAY && !c.putt && this.flight.sim.landing) { const d = Math.hypot(sim.rest[0] - hs.prev.ball[0], sim.rest[1] - hs.prev.ball[1]); this.pop(`${d.toFixed(0)}m`, 'small'); }
    // concede within 1.5m on the green
    if (surf === S.GREEN && this.pinDist() <= 1.5) {
      hs.strokes++; hs.putts++; this.pop('OK! 컨시드', 'good');
      return setTimeout(() => this.holeOut(true), 900);
    }
    if (hs.strokes >= hole.def.par * 2 + 1) { this.pop('더블파… 볼 집어요', 'bad'); hs.strokes = hole.def.par * 2; return setTimeout(() => this.holeOut(true), 1200); }
    setTimeout(() => this.beginShot(false), c.putt ? 500 : 900);
  }
  holeOut(conceded) {
    const hs = this.hs, par = this.hole.def.par, d = hs.strokes - par;
    hs.done = true; this.mode = 'holed';
    const names = { '-3': '알바트로스!!', '-2': d === -2 && hs.strokes === 1 ? '홀인원!!!' : '이글!!', '-1': '버디!', '0': '파', '1': '보기', '2': '더블 보기', '3': '트리플 보기' };
    const nm = hs.strokes === 1 ? '홀인원!!!' : names[d] || `+${d}`;
    if (!conceded) this.pop('컵인!', 'good');
    setTimeout(() => { this.pop(nm, d < 0 ? 'huge' : d === 0 ? 'good' : 'bad'); if (d < 0) Sound.cheer(true); else if (d === 0) Sound.cheer(false); }, 500);
    this.golfer.idleStand();
    // companions' scores for this hole
    const r = rng(this.hole.def.no * 97 + this.round.scores.length * 13 + (this.round.kind === 'story' ? 1 : 2));
    const comp = COMPANIONS.map(c => { const x = r(); const over = c.over; let s = par + (x < 0.14 ? -1 : x < 0.14 + (1 - over) * 0.5 ? 0 : x < 0.9 ? 1 : 2); if (r() < 0.12) s++; if (r() < 0.05 && s > par) s--; return s; });
    this.round.scores[this.round.hole] = hs.strokes;
    comp.forEach((s, i) => { this.round.comp[i][this.round.hole] = s; });
    // mission
    const mis = this.hole.def.mission; let ok = false;
    if (mis.type === 'fairway') ok = hs.teeFW === true;
    else if (mis.type === 'green') ok = hs.gir || (hs.strokes <= 1);
    else if (mis.type === 'gir') ok = hs.gir;
    else if (mis.type === 'par') ok = d <= 0;
    else if (mis.type === 'birdie') ok = d <= -1;
    else if (mis.type === 'nosand') ok = hs.sand === 0;
    if (this.round.kind === 'story') { if (ok) this.round.missions++; setTimeout(() => this.pop(ok ? '🎯 미션 성공!' : '미션 실패', ok ? 'good' : 'small'), 1700); }
    this.updateBoard();
    setTimeout(() => {
      const lines = this.reactLines(d, ok);
      this.say(lines, () => this.afterHole());
    }, 2600);
  }
  reactLines(d, ok) {
    const n = this.name;
    const pick = a => a[Math.floor(Math.random() * a.length)];
    if (this.hs.strokes === 1) return [['미미', '홀인원!!! 꺄아아악!!!'], ['서아', `${n} 씨… 진짜 대단해요.`], ['하린', '…오늘 술은 제가 살게요.']];
    if (d <= -1) return [[pick(['서아', '미미', '하린']), pick(['버디! 방금 진짜 멋있었어요♥', '와, 버디다! 오늘 컨디션 최고네요!', '버디요? 인정. 완전 인정.'])]];
    if (d === 0) return [[pick(['서아', '미미', '하린']), pick(['깔끔한 파! 이대로만 가요.', '파 세이브~ 든든하다!', '좋아요, 안정적이에요.'])]];
    if (d === 1) return [[pick(['미미', '서아']), pick(['보기도 괜찮아요! 다음 홀에서 만회해요.', '아깝다~ 퍼트 한 번만 들어갔으면!'])]];
    return [[pick(['하린', '미미']), pick(['괜찮아요, 제주 바람 탓이에요 ㅎㅎ', '힘내요! 다음 홀은 잘 칠 거예요.'])]];
  }
  afterHole() {
    const R = this.round;
    if (R.kind === 'story') R.hole++;
    if (R.kind === 'story') this.writeSave();
    this.showCard(true, () => {
      if (R.kind === 'practice') { this.toTitle(); return; }
      if (R.hole >= HOLES.length) this.ending(); else this.playHole(R.hole);
    });
  }
  ending() {
    const R = this.round, tot = R.scores.reduce((a, b) => a + (b || 0), 0), par = HOLES.reduce((a, h) => a + h.par, 0);
    const e = endingFor(tot, par);
    try { localStorage.removeItem('gb2_save'); const best = +(localStorage.getItem('gb2_best') || 999); if (tot < best) localStorage.setItem('gb2_best', tot); } catch (x) { }
    $('#hud').classList.add('hidden');
    this.mode = 'ending'; this.endT = 0;
    this.say([['', `— 엔딩: ${e.title} —`], ...e.lines, ['', `최종 ${tot}타 (${tot - par >= 0 ? '+' : ''}${tot - par}) · 미션 ${R.missions}/9`]], () => this.toTitle());
  }
  toTitle() { location.reload(); }
  mulligan() {
    const hs = this.hs; if (!hs || !hs.prev || this.mode !== 'aim' || hs.done) { this.pop('샷을 친 다음에 쓸 수 있어요', 'small'); return; }
    if (!this.isDev && this.round.mull <= 0) { this.pop('멀리건을 다 썼어요', 'small'); return; }
    if (!this.isDev && hs.mullUsed) { this.pop('한 홀에 한 번만!', 'small'); return; }
    hs.ball = [...hs.prev.ball]; hs.strokes = hs.prev.strokes; hs.putts = hs.prev.putts; hs.sand = hs.prev.sand; hs.mullUsed = true;
    if (!this.isDev) this.round.mull--;
    this.pop('멀리건!', 'good'); this.bubble('미미', '멀리건 봐줄게요~ 이번엔 잘 쳐요♥');
    this.beginShot(hs.prev.surf === S.TEE); hs.prev = null;
  }
  comment(kind) {
    const L = kind === 'good' ? [['서아', '나이스 온!'], ['미미', '꺄~ 붙었다!'], ['하린', '오, 제법인데요?']] : [['하린', '어머, 아깝다~'], ['미미', '괜찮아요, 힘내요!'], ['서아', '침착하게, 다음 샷!']];
    const [n, t] = L[Math.floor(Math.random() * L.length)]; this.bubble(n, t);
  }
  bubble(name, text) { this.pop(`${name}: ${text}`, 'small'); }
  // ---------- dialogue ----------
  say(lines, done) {
    if (!lines || !lines.length) { done && done(); return; }
    this.dlgQ = lines.slice(); this.dlgDone = done; this.dlgActive = true;
    $('#dlg').classList.remove('hidden'); this.showLine();
  }
  showLine() {
    const [who, txt] = this.dlgQ.shift();
    const name = who === '건백이' ? this.name : who;
    $('#dlgName').textContent = name; $('#dlgName').style.color = (CAST[who] || {}).color || '#fff';
    const face = $('#dlgFace'); if (this.portraits[who]) { face.classList.remove('none'); face.style.backgroundImage = `url(${this.portraits[who]})`; } else face.classList.add('none');
    const full = txt.replace(/건백이 씨/g, `${this.name} 씨`); let i = 0; $('#dlgText').textContent = '';
    clearInterval(this.typeIv); this.typing = true;
    this.typeIv = setInterval(() => { i += 2; $('#dlgText').textContent = full.slice(0, i); if (i >= full.length) { clearInterval(this.typeIv); this.typing = false; } }, 30);
    this.curLine = full;
  }
  advanceDialog() {
    if (!this.dlgActive) return;
    Sound.click();
    if (this.typing) { clearInterval(this.typeIv); this.typing = false; $('#dlgText').textContent = this.curLine; return; }
    if (this.dlgQ.length) { this.showLine(); return; }
    this.dlgActive = false; $('#dlg').classList.add('hidden');
    const f = this.dlgDone; this.dlgDone = null; f && f();
  }
  pop(text, cls = '') {
    const el = document.createElement('div'); el.className = 'pop ' + cls; el.textContent = text;
    $('#pops').appendChild(el); setTimeout(() => el.remove(), 2300);
  }
  // ---------- HUD ----------
  updateHoleCard() {
    const d = this.hole.def; $('#hNo').textContent = d.no; $('#hName').textContent = d.name; $('#hPar').textContent = `PAR ${d.par} · ${Math.round(this.hole.L)}m`;
  }
  updateHud() {
    const hs = this.hs, c = CLUBS[this.ci], hole = this.hole;
    $('#hStroke').textContent = `${hs.strokes + 1}타째`;
    const d = this.pinDist(), dh = hole.height(...hole.pin) - hs.y;
    $('#hDist').textContent = `핀까지 ${d < 20 ? d.toFixed(1) : d.toFixed(0)}m`;
    $('#clubName').textContent = c.n;
    if (c.putt) { $('#clubDist').innerHTML = `최대 ${this.puttMax}m`; }
    else { const t = this.shotTotal(); $('#clubDist').innerHTML = `${t.toFixed(0)}m <small>캐리 ${carryOf(this.ci, t).toFixed(0)}</small>`; }
    $('#lieName').textContent = SURF_NAME[hs.surf]; $('#liePct').textContent = Math.round((LIE[hs.surf] ?? 1) * 100) + '%';
    $('#elev').textContent = Math.abs(dh) >= 0.5 ? (dh > 0 ? `▲${dh.toFixed(1)}m` : `▼${(-dh).toFixed(1)}m`) : '평지';
    const ml = this.isDev ? '∞' : Math.max(0, this.round.mull);
    $('#btnMull').textContent = `멀리건 ${ml}`; $('#btnMull').classList.toggle('dim', !hs.prev || hs.mullUsed && !this.isDev);
    // wind relative to view
    const rel = Math.atan2(this.wind[0], this.wind[1]) - this.aim;
    $('#windArrow').style.transform = `rotate(${(-rel * 180 / Math.PI) - 90}deg)`; $('#windTxt').textContent = `${this.windSpeed.toFixed(1)}m/s`;
    // putting assist
    if (c.putt) {
      const a = SURF[S.GREEN].roll; const eff = d + dh * 4.2; this.puttRec = clamp(eff / this.puttMax * 100, 2, 112);
      $('#puttInfo').classList.remove('hidden'); $('#puttInfo').textContent = `거리 ${d.toFixed(1)}m · ${Math.abs(dh) < 0.05 ? '평지' : dh > 0 ? `오르막 ${(dh * 100).toFixed(0)}cm` : `내리막 ${(-dh * 100).toFixed(0)}cm`} · 노란 점선 = 추천 파워`;
    } else { this.puttRec = null; $('#puttInfo').classList.add('hidden'); }
    this.updateGauge(); this.updateBoard(); this.updateReticle(); this.drawMinimap();
  }
  updateBoard() {
    const R = this.round; if (!R) return;
    const par = h => HOLES[h].par;
    const toPar = arr => arr.reduce((a, s, h) => s ? a + s - par(h) : a, 0);
    const fmt = v => v === 0 ? 'E' : v > 0 ? '+' + v : '' + v;
    const rows = [[this.name, toPar(R.scores), 'me'], ...COMPANIONS.map((c, i) => [c.name, toPar(R.comp[i]), ''])];
    $('#board').innerHTML = rows.map(([n, v, cl]) => `<div class="r ${cl}"><span>${n}</span><b>${fmt(v)}</b></div>`).join('');
  }
  updateReticle() {
    const c = CLUBS[this.ci], hs = this.hs;
    if (c.putt || this.mode !== 'aim') { this.reticle.visible = this.reticleDot.visible = false; return; }
    const total = this.shotTotal(), carry = carryOf(this.ci, total);
    const pr = predictCarry({ ci: this.ci, carry, dir: this.aimDir(), wind: this.wind });
    const x = hs.ball[0] + pr.x, z = hs.ball[1] + pr.z, y = this.hole.height(x, z);
    this.reticle.position.set(x, y + 0.3, z); this.reticle.visible = true;
    const sc = clamp(Math.hypot(pr.x, pr.z) * 0.022, 0.6, 5); this.reticle.scale.setScalar(sc);
    const [dx, dz] = this.aimDir(), tx = hs.ball[0] + dx * total, tz = hs.ball[1] + dz * total;
    this.reticleDot.position.set(tx, this.hole.height(tx, tz) + 0.15, tz); this.reticleDot.visible = true; this.reticleDot.scale.setScalar(sc * 0.8);
    this.aimPoint = [x, z];
  }
  // minimap: top-down render of the splat colours
  drawMinimapBase() {
    const hole = this.hole, b = hole.bounds, cv = document.createElement('canvas');
    const W = 180, H = 300; cv.width = W; cv.height = H;
    const g = cv.getContext('2d');
    // fit hole vertical: rotate so tee is at bottom
    const a = Math.atan2(hole.gc[0] - hole.tee[0], hole.gc[1] - hole.tee[1]);
    const len = Math.hypot(hole.gc[0] - hole.tee[0], hole.gc[1] - hole.tee[1]) + 90;
    const sc = Math.min(H / len, W / 150);
    const cx = (hole.tee[0] + hole.gc[0]) / 2, cz = (hole.tee[1] + hole.gc[1]) / 2;
    this.mm = { a, sc, cx, cz, W, H };
    const img = g.createImageData(W, H);
    const col = { [S.ROUGH]: [70, 112, 45], [S.DEEP]: [40, 74, 34], [S.OB]: [32, 60, 30], [S.FAIRWAY]: [112, 178, 70], [S.GREEN]: [130, 210, 95], [S.FRINGE]: [100, 160, 66], [S.SAND]: [232, 220, 178], [S.TEE]: [120, 185, 80], [S.WATER]: [48, 110, 150], [S.SEA]: [30, 80, 130], [S.PATH]: [150, 150, 145] };
    for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
      const [x, z] = this.mmInv(i, j); const s = hole.surface(x, z); const c = col[s.t] || [60, 100, 40];
      const k = (j * W + i) * 4; img.data[k] = c[0]; img.data[k + 1] = c[1]; img.data[k + 2] = c[2]; img.data[k + 3] = 255;
    }
    g.putImageData(img, 0, 0);
    // trees as dots
    g.fillStyle = 'rgba(20,45,20,.75)';
    for (const t of this.world.trees) { const [u, v] = this.mmFwd(t.x, t.z); if (u < 0 || v < 0 || u > W || v > H) continue; g.beginPath(); g.arc(u, v, Math.max(1, t.r * sc * 0.6), 0, 6.28); g.fill(); }
    this.mmBase = cv;
  }
  mmFwd(x, z) { const m = this.mm, dx = x - m.cx, dz = z - m.cz; const c = Math.cos(m.a), s = Math.sin(m.a); const u = dx * c - dz * s, v = dx * s + dz * c; return [m.W / 2 - u * m.sc, m.H / 2 - v * m.sc]; }
  mmInv(i, j) { const m = this.mm, u = (m.W / 2 - i) / m.sc, v = (m.H / 2 - j) / m.sc; const c = Math.cos(m.a), s = Math.sin(m.a); return [m.cx + u * c + v * s, m.cz - u * s + v * c]; }
  drawMinimap() {
    const cv = $('#mini'), g = cv.getContext('2d'); if (!this.mmBase) return;
    g.drawImage(this.mmBase, 0, 0);
    const [bx, bz] = this.hs.ball, [u, v] = this.mmFwd(bx, bz), [pu, pv] = this.mmFwd(...this.hole.pin);
    if (this.aimPoint && !CLUBS[this.ci].putt) { const [au, av] = this.mmFwd(...this.aimPoint); g.strokeStyle = 'rgba(255,213,74,.95)'; g.lineWidth = 2; g.setLineDash([4, 3]); g.beginPath(); g.moveTo(u, v); g.lineTo(au, av); g.stroke(); g.setLineDash([]); g.beginPath(); g.arc(au, av, 5, 0, 6.28); g.stroke(); }
    g.fillStyle = '#e8262b'; g.fillRect(pu - 1, pv - 9, 2, 9); g.beginPath(); g.moveTo(pu + 1, pv - 9); g.lineTo(pu + 7, pv - 7); g.lineTo(pu + 1, pv - 5); g.fill();
    g.fillStyle = '#fff'; g.strokeStyle = '#000'; g.lineWidth = 1.5; g.beginPath(); g.arc(u, v, 3.5, 0, 6.28); g.fill(); g.stroke();
  }
  showCard(fromHole, cb) {
    const R = this.round; if (!R) return;
    const hs = HOLES.map((h, i) => i);
    const sv = (s, par) => { if (!s) return '<span class="sv">·</span>'; const d = s - par; const c = d <= -2 ? 's-eg' : d === -1 ? 's-b' : d === 1 ? 's-bo' : d >= 2 ? 's-db' : ''; return `<span class="sv ${c}">${s}</span>`; };
    const sum = a => a.reduce((x, y) => x + (y || 0), 0);
    let h = `<table class="sc"><tr><th>홀</th>${hs.map(i => `<th>${i + 1}</th>`).join('')}<th>합</th></tr><tr><th>PAR</th>${HOLES.map(x => `<td>${x.par}</td>`).join('')}<td>${sum(HOLES.map(x => x.par))}</td></tr>`;
    h += `<tr><td class="nm" style="color:#ffd54a">${this.name}</td>${hs.map(i => `<td>${sv(R.scores[i], HOLES[i].par)}</td>`).join('')}<td><b>${sum(R.scores) || '·'}</b></td></tr>`;
    COMPANIONS.forEach((c, k) => { h += `<tr><td class="nm" style="color:${CAST[c.name].color}">${c.name}</td>${hs.map(i => `<td>${sv(R.comp[k][i], HOLES[i].par)}</td>`).join('')}<td>${sum(R.comp[k]) || '·'}</td></tr>`; });
    h += '</table>';
    if (R.kind === 'story') h += `<div style="font-size:12px;opacity:.85">미션 성공 ${R.missions} · 목표 9홀 45타 이하</div>`;
    $('#cardTable').innerHTML = h; $('#cardTitle').textContent = fromHole ? `${HOLES[Math.min(R.hole, HOLES.length) - (R.kind === 'story' ? 1 : 0)]?.no ?? ''}번 홀 결과` : '스코어카드';
    $('#cardClose').textContent = fromHole ? (R.kind === 'practice' ? '타이틀로' : R.hole >= HOLES.length ? '엔딩 보기' : '다음 홀로') : '닫기';
    this.cardCb = cb || null;
    $('#card').classList.remove('hidden');
  }
  // ---------- slope grid on the green ----------
  buildSlopeGrid() {
    const hole = this.hole, [px, pz] = hole.pin;
    const g = new THREE.PlaneGeometry(0.22, 0.34); g.rotateX(-Math.PI / 2);
    // chevron shape via vertex alpha in a canvas texture
    const c = document.createElement('canvas'); c.width = 32; c.height = 48; const x = c.getContext('2d');
    x.strokeStyle = '#fff'; x.lineWidth = 6; x.lineCap = 'round'; x.beginPath(); x.moveTo(5, 36); x.lineTo(16, 14); x.lineTo(27, 36); x.stroke();
    const tex = new THREE.CanvasTexture(c);
    const m = new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false, vertexColors: false, color: 0xffffff, opacity: 0.85 });
    const pts = [];
    for (let i = -14; i <= 14; i++) for (let j = -14; j <= 14; j++) {
      const x0 = px + i * 1.6, z0 = pz + j * 1.6; const s = hole.surface(x0, z0).t; if (s !== S.GREEN && s !== S.FRINGE) continue; pts.push([x0, z0]);
    }
    const im = new THREE.InstancedMesh(g, m, pts.length); im.renderOrder = 4;
    const col = new THREE.Color();
    this.slopePts = pts.map(([x0, z0], k) => { const [gx, gz] = hole.slope(x0, z0); const mag = Math.hypot(gx, gz); col.setRGB(1, 1, clamp(1 - mag * 12, 0.55, 1)); im.setColorAt(k, col); return { x: x0, z: z0, a: Math.atan2(-gx, -gz), mag }; });
    if (im.instanceColor) im.instanceColor.needsUpdate = true;
    im.visible = false; im.frustumCulled = false; this.world.scene.add(im); this.slopeGrid = im;
  }
  tickSlopeGrid(t) {
    const im = this.slopeGrid; if (!im) return;
    const vis = this.mode === 'aim' && CLUBS[this.ci].putt; im.visible = vis; if (!vis) return;
    const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), s = V3(1, 1, 1);
    this.slopePts.forEach((p, k) => {
      const ph = ((t * (0.35 + p.mag * 14) + (p.x + p.z) * 0.15) % 1) - 0.5;
      const x = p.x + Math.sin(p.a) * ph * 0.9, z = p.z + Math.cos(p.a) * ph * 0.9;
      q.setFromAxisAngle(V3(0, 1, 0), p.a + Math.PI); const sc = p.mag < 0.004 ? 0.0001 : 0.55 + clamp(p.mag / 0.03, 0, 1.2) * 0.8; s.set(sc * 0.9, 1, sc * (0.8 + clamp(p.mag / 0.03, 0, 1) * 0.8));
      m4.compose(V3(x, this.hole.height(x, z) + 0.03, z), q, s); im.setMatrixAt(k, m4);
    });
    im.instanceMatrix.needsUpdate = true;
  }
  // ---------- cameras ----------
  aimCamera(snap) {
    const hs = this.hs, [bx, bz] = hs.ball, y = this.hs.y, [dx, dz] = this.aimDir(), c = CLUBS[this.ci];
    const portrait = this.camera.aspect < 0.9;
    if (c.putt) {
      const back = portrait ? 4.6 : 3.9, right = [-dz, dx];
      this.camTargetPos.set(bx - dx * back + right[0] * 0.9, y + (portrait ? 2.1 : 1.8), bz - dz * back + right[1] * 0.9);
      const d = Math.min(this.pinDist(), 14);
      this.camTargetLook.set(bx + dx * d * 0.7, y + 0.1, bz + dz * d * 0.7);
    } else {
      const back = portrait ? 7.4 : 6.2, right = [-dz, dx], ro = portrait ? 0.2 : 0.7;
      this.camTargetPos.set(bx - dx * back + right[0] * ro, y + (portrait ? 2.3 : 2.05), bz - dz * back + right[1] * ro);
      const ap = this.aimPoint || [bx + dx * 150, bz + dz * 150];
      const ly = this.hole.height(ap[0], ap[1]);
      const fwd = Math.min(60, Math.hypot(ap[0] - bx, ap[1] - bz));
      this.camTargetLook.set(bx + dx * fwd, lerp(y, ly, 0.35) + (portrait ? 0.2 : 2.2), bz + dz * fwd);
    }
    if (snap) { this.camPos.copy(this.camTargetPos); this.camLook.copy(this.camTargetLook); }
    if (snap || !this._cvT || this.clock - this._cvT > 0.5) { this._cvT = this.clock; this.world.clearView(this.camTargetPos, V3(bx, y, bz)); }
  }
  flightCamera(p, dt) {
    const f = this.flight, sim = f.sim;
    if (f.putt) {
      const [dx, dz] = f.dir; this.camTargetPos.set(f.start[0] - dx * 2.6, f.start[1] + 1.3, f.start[2] - dz * 2.6); this.camTargetLook.copy(p); this.camLerp = 3; return;
    }
    const L = sim.landing, rest = sim.rest;
    const tLand = L ? L[3] : sim.dur;
    if (f.t < 0.45) { this.camLerp = 0.5; return; } // hold on the follow-through
    if (f.t < Math.min(1.5, tLand * 0.4)) {
      // behind the ball, rising
      const [dx, dz] = f.dir;
      this.camTargetPos.set(f.start[0] - dx * 5, f.start[1] + 2.2 + f.t * 2, f.start[2] - dz * 5);
      this.camTargetLook.copy(p); this.camLerp = 6;
    } else {
      // landing camera near the landing spot, looking back at the incoming ball
      if (!f.landCam) {
        const tgt = L ? [L[0], L[2]] : rest;
        const [dx, dz] = f.dir, side = (Math.random() < .5 ? -1 : 1);
        let cx = tgt[0] + dx * 22 + -dz * side * 14, cz = tgt[1] + dz * 22 + dx * side * 14;
        const gy = this.hole.height(cx, cz);
        f.landCam = V3(cx, Math.max(gy, 0) + 5.5, cz);
        this.camLerp = 1.6;
      }
      this.camTargetPos.copy(f.landCam);
      this.camTargetLook.copy(p);
    }
  }
  previewCamera(t) {
    const hole = this.hole, T = 9;
    const u = clamp(t / T, 0, 1), e = ease.inOut(u);
    const d = lerp(-40, hole.L + 10, e);
    const [x, z] = hole.posAt(d, 0), [lx, lz] = hole.posAt(Math.min(hole.L + 30, d + 90), 0);
    const h = 45 - 20 * Math.sin(u * Math.PI);
    this.camTargetPos.set(x + Math.sin(u * 3) * 10, hole.height(x, z) + h, z);
    this.camTargetLook.set(lx, hole.height(lx, lz), lz);
    this.camLerp = t < 0.05 ? 100 : 5;
    if (u >= 1 && this.previewDone) this.endPreview();
  }
  titleCamera(t) {
    const hole = this.hole, [gx, gz] = hole.gc;
    const a = t * 0.035 + 1.2, r = 150;
    const cx = gx + Math.sin(a) * r, cz = gz + Math.cos(a) * r;
    this.camTargetPos.set(cx, Math.max(0, hole.height(cx, cz)) + 38, cz);
    this.camTargetLook.set(gx, hole.greenH + 6, gz); this.camLerp = t < 0.05 ? 100 : 2;
  }
  resize() {
    const w = innerWidth, h = innerHeight; this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h; this.camera.fov = w / h < 0.9 ? 62 : 48; this.camera.updateProjectionMatrix();
  }
  // ---------- frame ----------
  update(dt, render = true) {
    this.clock += dt;
    const t = this.clock;
    if (this.mode === 'title') { this.titleT += dt; this.titleCamera(this.titleT); }
    else if (this.mode === 'preview' || (this.mode === 'story' && this.hole)) { this.prevT = (this.prevT || 0) + dt; if (this.mode === 'preview') this.previewCamera(this.prevT); else this.titleCamera(this.prevT + 50); }
    else if (this.mode === 'aim') { this.tickGauge(dt); this.aimCamera(false); }
    else if (this.mode === 'flight') this.tickFlight(dt);
    else if (this.mode === 'holed' || this.mode === 'swing') { }
    else if (this.mode === 'ending') { this.endT += dt; this.titleCamera(this.endT + 20); }
    if (this.golfer) this.golfer.update(dt);
    if (this.comps) this.comps.forEach(c => c.update(dt));
    if (this.splash) { const s = this.splash; s.t += dt; s.g.children.forEach(d => { d.userData.v.y -= 9.8 * dt; d.position.addScaledVector(d.userData.v, dt); }); s.g.children[0].material.opacity = Math.max(0, 0.85 - s.t); if (s.t > 1.2) { this.world.scene.remove(s.g); this.splash = null; } }
    if (this.reticle && this.reticle.visible) { const k = 1 + Math.sin(t * 5) * 0.06; this.reticle.scale.multiplyScalar(1); this.reticle.material.opacity = 0.7 + Math.sin(t * 5) * 0.2; }
    if (this.hole) this.tickSlopeGrid(t);
    if (this.hole && (this.mode === 'aim' || this.mode === 'flight' || this.mode === 'swing')) {
      const [px, pz] = this.hole.pin, v = V3(px, this.hole.height(px, pz) + 2.4, pz).project(this.camera), el = $('#pinMark');
      const d = this.mode === 'aim' ? this.pinDist() : null;
      if (v.z < 1 && Math.abs(v.x) < 1.05 && Math.abs(v.y) < 1.05 && (d == null || d > 12)) { el.classList.remove('hidden'); el.style.left = ((v.x * .5 + .5) * innerWidth) + 'px'; el.style.top = ((-v.y * .5 + .5) * innerHeight) + 'px'; $('#pinTxt').textContent = d != null ? `${d.toFixed(0)}m` : ''; }
      else el.classList.add('hidden');
    } else if (this.hole) $('#pinMark').classList.add('hidden');
    // camera smoothing
    const k = 1 - Math.exp(-this.camLerp * dt);
    this.camPos.lerp(this.camTargetPos, k); this.camLook.lerp(this.camTargetLook, k);
    // keep camera above ground & water
    if (this.hole) { const gy = Math.max(this.hole.height(this.camPos.x, this.camPos.z), 0) + 0.6; if (this.camPos.y < gy) this.camPos.y = gy; }
    this.camera.position.copy(this.camPos); this.camera.lookAt(this.camLook);
    // ball size: keep visible at distance
    if (this.ballMesh) { const d = this.camera.position.distanceTo(this.ballMesh.position); this.ballMesh.scale.setScalar(clamp(d * 0.032, 1, 28));
      if (this.ballShadow) { const bp = this.ballMesh.position, gy = this.hole.height(bp.x, bp.z); this.ballShadow.position.set(bp.x, gy + 0.04, bp.z); const hgt = bp.y - gy; this.ballShadow.visible = this.mode === 'flight' && hgt > 0.3; this.ballShadow.scale.setScalar(clamp(d * 0.03, 1, 20) * (1 + hgt * 0.02)); this.ballShadow.material.opacity = clamp(0.5 - hgt * 0.008, 0.12, 0.5); } }
    if (this.world.scene) {
      const focus = this.mode === 'flight' ? this.ballMesh.position : this.mode === 'aim' ? V3(this.hs.ball[0] + this.aimDir()[0] * 30, this.hs.y, this.hs.ball[1] + this.aimDir()[1] * 30) : this.camLook;
      this.world.update(t, focus);
      if (this.grass) this.grass.update(t, null);
      if (render) this.renderer.render(this.world.scene, this.camera);
    }
  }
}
