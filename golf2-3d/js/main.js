import * as THREE from 'three';
import { Game } from './game.js';

const canvas = document.getElementById('c');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance', preserveDrawingBuffer: /[?&]shot/.test(location.search) });
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 0.92;
renderer.outputColorSpace = THREE.SRGBColorSpace;

const game = new Game(renderer);
window.__game = game;
game.resize();
let last = performance.now();
function frame(now) {
  const dt = (window.__fixedDt || Math.min(0.05, (now - last) / 1000)); last = now;
  const n = window.__steps || 1;
  try { for (let i = 0; i < n; i++) game.update(dt, i === n - 1 && !window.__noRender); } catch (e) { console.error(e); }
  requestAnimationFrame(frame);
}
game.boot().then(() => { requestAnimationFrame(frame); window.__ready = 1; }).catch(e => { console.error(e); window.__err = String(e && e.stack || e); });
