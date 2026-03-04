/**
 * main.js — wires up WaveSimulation + WaveRenderer, handles input, drives the loop.
 */
import { WaveSimulation } from './WaveSimulation.js';
import { WaveRenderer }   from './WaveRenderer.js';

// ── Grid & display config ────────────────────────────────────────────────────
const COLS  = 256;
const ROWS  = 256;
const SCALE = 2;   // screen pixels per grid cell → 512×512 canvas

// ── Bootstrap ────────────────────────────────────────────────────────────────
const canvas  = document.getElementById('canvas');
const statsEl = document.getElementById('stats');
const sim     = new WaveSimulation(COLS, ROWS);
const renderer = new WaveRenderer(canvas, sim, { scale: SCALE });

// ── Mutable runtime state ────────────────────────────────────────────────────
let autoRain   = false;
let rainTimer  = 0;
let mouseDown  = false;
let lastPos    = { row: 0, col: 0 };

// ── FPS tracking ─────────────────────────────────────────────────────────────
let frameCount  = 0;
let lastStatMs  = performance.now();

function updateStats() {
  const now = performance.now();
  if (now - lastStatMs >= 1000) {
    const fps = (frameCount / (now - lastStatMs) * 1000).toFixed(1);
    statsEl.textContent =
      `${fps} fps · tension=${sim.tension.toFixed(2)} · ` +
      `damping=${sim.damping} · auto-rain=${autoRain ? 'ON' : 'OFF'}`;
    frameCount  = 0;
    lastStatMs  = now;
  }
  frameCount++;
}

// ── Input helpers ─────────────────────────────────────────────────────────────
function canvasToGrid(clientX, clientY) {
  const rect = canvas.getBoundingClientRect();
  return {
    row: (clientY - rect.top)  / SCALE,
    col: (clientX - rect.left) / SCALE,
  };
}

function pointerDrop(clientX, clientY, isStart) {
  const { row, col } = canvasToGrid(clientX, clientY);
  sim.addDroplet(row, col, isStart ? 6 : 4, isStart ? 80 : 50);
  lastPos = { row, col };
}

function pointerMove(clientX, clientY) {
  if (!mouseDown) return;
  const { row, col } = canvasToGrid(clientX, clientY);
  const dr = row - lastPos.row, dc = col - lastPos.col;
  if (dr * dr + dc * dc > 4) {   // throttle: only emit when moved ≥ 2 cells
    sim.addDroplet(row, col, 4, 50);
    lastPos = { row, col };
  }
}

// ── Mouse ─────────────────────────────────────────────────────────────────────
canvas.addEventListener('mousedown', e => {
  mouseDown = true;
  pointerDrop(e.clientX, e.clientY, true);
});
canvas.addEventListener('mousemove', e => pointerMove(e.clientX, e.clientY));
canvas.addEventListener('mouseup',   () => { mouseDown = false; });
canvas.addEventListener('mouseleave',() => { mouseDown = false; });

// ── Touch ─────────────────────────────────────────────────────────────────────
canvas.addEventListener('touchstart', e => {
  e.preventDefault();
  mouseDown = true;
  const t = e.touches[0];
  pointerDrop(t.clientX, t.clientY, true);
}, { passive: false });

canvas.addEventListener('touchmove', e => {
  e.preventDefault();
  const t = e.touches[0];
  pointerMove(t.clientX, t.clientY);
}, { passive: false });

canvas.addEventListener('touchend', () => { mouseDown = false; });

// ── Keyboard ──────────────────────────────────────────────────────────────────
document.addEventListener('keydown', e => {
  switch (e.code) {
    case 'Space':
      e.preventDefault();
      sim.addDroplet(
        Math.random() * (ROWS - 30) + 15,
        Math.random() * (COLS - 30) + 15,
        Math.random() * 6 + 3,
        Math.random() * 60 + 40,
      );
      break;
    case 'KeyR':
      sim.reset();
      break;
    case 'ArrowUp':
      sim.tension = Math.min(0.49, sim.tension + 0.01);
      break;
    case 'ArrowDown':
      sim.tension = Math.max(0.02, sim.tension - 0.01);
      break;
    case 'KeyA':
      autoRain = !autoRain;
      rainTimer = 0;
      break;
  }
});

// ── Main loop ─────────────────────────────────────────────────────────────────
function loop() {
  if (autoRain) {
    rainTimer++;
    if (rainTimer >= 28) {
      rainTimer = 0;
      sim.addDroplet(
        Math.random() * (ROWS - 30) + 15,
        Math.random() * (COLS - 30) + 15,
        Math.random() * 6 + 3,
        Math.random() * 60 + 30,
      );
    }
  }

  sim.step();
  renderer.render();
  updateStats();
  requestAnimationFrame(loop);
}

// ── Seed a few opening droplets ───────────────────────────────────────────────
sim.addDroplet(ROWS * 0.35, COLS * 0.35, 8, 80);
setTimeout(() => sim.addDroplet(ROWS * 0.65, COLS * 0.60, 6, 70), 350);
setTimeout(() => sim.addDroplet(ROWS * 0.20, COLS * 0.72, 9, 85), 750);

requestAnimationFrame(loop);
