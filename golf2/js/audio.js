// Tiny WebAudio synth: swing, impact, landing, cup, ambience (wind, waves, birds), jingles.
let ctx = null, master = null, amb = null, on = true;
function noiseBuf(sec = 2) { const b = ctx.createBuffer(1, ctx.sampleRate * sec, ctx.sampleRate), d = b.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; return b; }
export const Sound = {
  init() {
    if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return; }
    try { ctx = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) { return; }
    master = ctx.createGain(); master.gain.value = on ? 0.8 : 0; master.connect(ctx.destination);
    this.nb = noiseBuf(2);
  },
  set enabled(v) { on = v; if (master) master.gain.value = v ? 0.8 : 0; }, get enabled() { return on; },
  noise(dur, f0, f1, q, vol, type = 'bandpass', t0 = 0) {
    if (!ctx) return; const t = ctx.currentTime + t0;
    const s = ctx.createBufferSource(); s.buffer = this.nb; const f = ctx.createBiquadFilter(); f.type = type; f.Q.value = q;
    f.frequency.setValueAtTime(f0, t); f.frequency.exponentialRampToValueAtTime(Math.max(40, f1), t + dur);
    const g = ctx.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + dur * 0.25); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    s.connect(f); f.connect(g); g.connect(master); s.start(t); s.stop(t + dur + 0.05);
  },
  tone(freq, dur, vol = 0.2, type = 'sine', t0 = 0, slide = 0) {
    if (!ctx) return; const t = ctx.currentTime + t0, o = ctx.createOscillator(), g = ctx.createGain();
    o.type = type; o.frequency.setValueAtTime(freq, t); if (slide) o.frequency.exponentialRampToValueAtTime(freq * slide, t + dur);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g); g.connect(master); o.start(t); o.stop(t + dur + 0.05);
  },
  swing() { this.noise(0.32, 500, 2600, 1.2, 0.35); },
  impact(power = 1, putt = false) {
    if (putt) { this.tone(1400, 0.06, 0.18, 'triangle'); this.noise(0.05, 3000, 2000, 2, 0.15); return; }
    this.tone(2100, 0.05, 0.35 * power, 'square'); this.tone(900, 0.09, 0.25 * power, 'triangle'); this.noise(0.08, 6000, 2500, 0.8, 0.5 * power, 'highpass');
  },
  land(surf) { this.noise(0.12, surf === 4 ? 500 : 900, 200, 0.7, 0.25); },
  splash() { this.noise(0.6, 1800, 300, 0.5, 0.5); this.noise(0.9, 600, 150, 0.6, 0.35, 'lowpass', 0.05); },
  tree() { this.noise(0.35, 2500, 900, 0.5, 0.35); this.tone(300, 0.08, 0.2, 'triangle', 0.02); },
  cup() { [0, 0.09, 0.17].forEach((d, i) => this.tone(1800 - i * 300, 0.08, 0.22, 'triangle', d)); this.jingle([660, 880, 1320], 0.35); },
  tick() { this.tone(1200, 0.03, 0.08, 'square'); },
  click() { this.tone(900, 0.04, 0.1, 'triangle'); },
  jingle(notes, t0 = 0, step = 0.11, vol = 0.16) { notes.forEach((f, i) => { this.tone(f, 0.25, vol, 'triangle', t0 + i * step); this.tone(f * 2, 0.18, vol * 0.3, 'sine', t0 + i * step); }); },
  cheer(big) { for (let i = 0; i < (big ? 26 : 12); i++) this.noise(0.5 + Math.random() * 0.6, 700 + Math.random() * 1800, 500, 2, 0.05, 'bandpass', Math.random() * 0.6); if (big) this.jingle([523, 659, 784, 1047, 1319], 0.1); },
  ambience(start) {
    if (!ctx) return;
    if (!start) { if (amb) { amb.forEach(n => { try { n.stop(); } catch (e) { } }); amb = null; } return; }
    if (amb) return; amb = [];
    // ocean / wind bed
    const s = ctx.createBufferSource(); s.buffer = noiseBuf(4); s.loop = true;
    const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 480;
    const g = ctx.createGain(); g.gain.value = 0.05;
    const lfo = ctx.createOscillator(), lg = ctx.createGain(); lfo.frequency.value = 0.09; lg.gain.value = 0.035; lfo.connect(lg); lg.connect(g.gain);
    s.connect(f); f.connect(g); g.connect(master); s.start(); lfo.start(); amb.push(s, lfo);
    // birds
    const bird = () => { if (!amb) return; const base = 2600 + Math.random() * 1600; for (let i = 0; i < 2 + (Math.random() * 3 | 0); i++) this.tone(base + Math.random() * 400, 0.07, 0.035, 'sine', i * 0.11, 1.25); setTimeout(bird, 2500 + Math.random() * 6000); };
    setTimeout(bird, 1500);
  },
};
