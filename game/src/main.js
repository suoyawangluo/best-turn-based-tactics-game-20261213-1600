// Emberline Tactics — boot, input and the loop.
// Mouse: hover previews, click tiles/foes/buttons. Keyboard: WASD/arrows + Enter,
// 1–4 pick actions, Space ends the turn, U undo, H help, M mute, R restart.
// ?shot=cover|fireball|boss|victory stages a frozen battle for screenshots.
import { BOARD_X, BOARD_Y, CLASSES, COLS, MAPS, ROWS, TILE } from './data.js';
import { abilityReady, activeUnit, aiStep, canAttack, createGame, doAbility, doAttack,
  doDefend, doMove, doOverwatch, endTurn, loadMap, reachable, undoMove, unitAt } from './engine.js';
import { H, W, draw, getButtons } from './render.js';
import { playSound } from './audio.js';
import { stageShot } from './shots.js';

const canvas = document.getElementById('game');
const statusEl = document.getElementById('status');
const ctx = canvas.getContext('2d');

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

let state = createGame(seed);
if (shot) stageShot(state, shot);

let view = { scale: 1, ox: 0, oy: 0 };
function resize() {
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  canvas.width = Math.round(window.innerWidth * dpr);
  canvas.height = Math.round(window.innerHeight * dpr);
  const scale = Math.min(canvas.width / W, canvas.height / H);
  view = { scale, ox: (canvas.width - W * scale) / 2, oy: (canvas.height - H * scale) / 2 };
}
window.addEventListener('resize', resize);
resize();

function toGame(event) {
  const rect = canvas.getBoundingClientRect();
  const px = (event.clientX - rect.left) * (canvas.width / rect.width);
  const py = (event.clientY - rect.top) * (canvas.height / rect.height);
  return { x: (px - view.ox) / view.scale, y: (py - view.oy) / view.scale };
}
function tileFromPoint(p) {
  const x = Math.floor((p.x - BOARD_X) / TILE);
  const y = Math.floor((p.y - BOARD_Y) / TILE);
  return x >= 0 && y >= 0 && x < COLS && y < ROWS ? { x, y } : null;
}

function announce() {
  statusEl.textContent = state.message || '';
}

function soundForLog(before) {
  const fresh = state.log.slice(before).join(' ');
  if (/falls!/.test(fresh)) playSound('death', state.muted);
  else if (/Fireball|scorches/.test(fresh)) playSound('fire', state.muted);
  else if (/mends|blesses|kindles/.test(fresh)) playSound('heal', state.muted);
  else if (/stunned/.test(fresh)) playSound('stun', state.muted);
  else if (/misses/.test(fresh)) playSound('miss', state.muted);
  else if (/hits|crits|overwatch fires/.test(fresh)) playSound('hit', state.muted);
  else if (/moves|shadow-dashes/.test(fresh)) playSound('move', state.muted);
  if (state.mode === 'victory') playSound('victory', state.muted);
  if (state.mode === 'defeat') playSound('defeat', state.muted);
}

function act(fn) {
  const before = state.log.length;
  const ok = fn();
  if (ok !== false) soundForLog(before);
  announce();
  return ok;
}

function heroTurn() {
  const u = activeUnit(state);
  return state.mode === 'battle' && u && u.side === 'hero' && u.ap > 0 ? u : null;
}

function pressButton(id) {
  const u = activeUnit(state);
  if (id === 'help') { state.help = !state.help; playSound('click', state.muted); return; }
  if (id === 'mute') { state.muted = !state.muted; return; }
  if (id === 'start') {
    act(() => { state.mode = 'battle'; state.bannerT = 2.2; playSound('turn', state.muted); });
    return;
  }
  if (id === 'next') {
    act(() => {
      if (state.mapIndex >= MAPS.length - 1) { const muted = state.muted; state = createGame(seed + 7); state.muted = muted; state.mode = 'battle'; }
      else loadMap(state, state.mapIndex + 1);
      playSound('turn', state.muted);
    });
    return;
  }
  if (id === 'restart') {
    act(() => { loadMap(state, state.mapIndex, true); });
    return;
  }
  const hero = heroTurn();
  if (!hero) return;
  if (id === 'move' || id === 'attack' || id === 'ab0' || id === 'ab1') {
    if (id.startsWith('ab')) {
      const abilityId = CLASSES[hero.cls].abilities[Number(id.slice(2))];
      if (!abilityReady(hero, abilityId)) return;
    }
    state.action = id;
    playSound('click', state.muted);
    announce();
  } else if (id === 'defend') act(() => doDefend(state, hero));
  else if (id === 'overwatch') act(() => doOverwatch(state, hero));
  else if (id === 'undo') act(() => undoMove(state, hero));
  else if (id === 'wait') act(() => { endTurn(state); });
  void u;
}

function clickTile(tile) {
  const hero = heroTurn();
  if (!hero || !tile) return;
  state.cursor = { ...tile };
  const target = unitAt(state, tile.x, tile.y);
  // Clicking a hittable foe always strikes, whatever action is selected.
  if (target && target.side === 'enemy' && state.action !== 'ab0' && state.action !== 'ab1'
      && canAttack(state, hero, target)) {
    act(() => doAttack(state, hero, target));
    return;
  }
  if (state.action === 'move') {
    if (reachable(state, hero).has(tile.x + ',' + tile.y) && !(tile.x === hero.x && tile.y === hero.y)) {
      act(() => doMove(state, hero, tile.x, tile.y));
    }
  } else if (state.action === 'attack') {
    if (target && target.side === 'enemy') act(() => doAttack(state, hero, target));
  } else if (state.action.startsWith('ab')) {
    const abilityId = CLASSES[hero.cls].abilities[Number(state.action.slice(2))];
    if (abilityId) act(() => doAbility(state, hero, abilityId, tile.x, tile.y));
  }
  // After spending AP, fall back to Move so the next click is predictable.
  const u = activeUnit(state);
  if (u && u.side === 'hero' && u.ap > 0 && state.action !== 'move') {
    const stillUsable = state.action === 'attack'
      || abilityReady(u, CLASSES[u.cls].abilities[Number(state.action.slice(2))] || '');
    if (!stillUsable) state.action = 'move';
  }
}

canvas.addEventListener('pointermove', (event) => {
  const tile = tileFromPoint(toGame(event));
  if (tile) state.hover = tile;
});
canvas.addEventListener('pointerdown', (event) => {
  const p = toGame(event);
  for (const b of getButtons(state)) {
    if (b.enabled && p.x >= b.x && p.x <= b.x + b.w && p.y >= b.y && p.y <= b.y + b.h) {
      pressButton(b.id);
      return;
    }
  }
  if (state.help) { state.help = false; return; }
  clickTile(tileFromPoint(p));
});

window.addEventListener('keydown', (event) => {
  const code = event.code;
  const dirs = { ArrowLeft: [-1, 0], KeyA: [-1, 0], ArrowRight: [1, 0], KeyD: [1, 0],
    ArrowUp: [0, -1], KeyW: [0, -1], ArrowDown: [0, 1], KeyS: [0, 1] };
  if (dirs[code]) {
    const [dx, dy] = dirs[code];
    state.cursor = {
      x: Math.max(0, Math.min(COLS - 1, state.cursor.x + dx)),
      y: Math.max(0, Math.min(ROWS - 1, state.cursor.y + dy)),
    };
    state.hover = { ...state.cursor };
    event.preventDefault();
  } else if (code === 'Enter' || code === 'NumpadEnter') {
    if (state.mode === 'title') pressButton('start');
    else if (state.mode === 'victory') pressButton('next');
    else if (state.mode === 'defeat') pressButton('restart');
    else clickTile(state.cursor);
  } else if (code === 'Digit1') pressButton('move');
  else if (code === 'Digit2') pressButton('attack');
  else if (code === 'Digit3') pressButton('ab0');
  else if (code === 'Digit4') pressButton('ab1');
  else if (code === 'Space') { pressButton('wait'); event.preventDefault(); }
  else if (code === 'KeyU') pressButton('undo');
  else if (code === 'KeyH' || code === 'Escape') pressButton('help');
  else if (code === 'KeyM') pressButton('mute');
  else if (code === 'KeyR' && state.mode !== 'title') pressButton('restart');
  else if (code === 'Tab') {
    // Tab jumps the cursor to the next hittable foe, or back to the active hero.
    const hero = heroTurn();
    if (hero) {
      const foes = state.units.filter((v) => v.alive && v.side === 'enemy' && canAttack(state, hero, v));
      if (foes.length) {
        const idx = foes.findIndex((v) => v.x === state.cursor.x && v.y === state.cursor.y);
        const next = foes[(idx + 1) % foes.length];
        state.cursor = { x: next.x, y: next.y };
        state.hover = { ...state.cursor };
        state.action = 'attack';
      }
    }
    event.preventDefault();
  }
});

let last = performance.now();
let elapsed = 0;
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  elapsed += dt;
  if (!shot) {
    if (state.bannerT > 0 && state.bannerT < 90) state.bannerT -= dt;
    // Slide units toward their tiles; flash and effects decay.
    for (const u of state.units) {
      const k = Math.min(1, dt * 7);
      u.px += (u.x - u.px) * k;
      u.py += (u.y - u.py) * k;
      if (Math.abs(u.x - u.px) < 0.01) u.px = u.x;
      if (Math.abs(u.y - u.py) < 0.01) u.py = u.y;
      if (u.flash > 0) u.flash -= dt;
    }
    for (const f of state.fx) f.t += dt;
    state.fx = state.fx.filter((f) => f.t < f.life);
    for (const f of state.floaters) f.t += dt;
    state.floaters = state.floaters.filter((f) => f.t < 1.25);
    // Pending end-of-turn after AP hits zero, then enemy AI steps on a readable timer.
    if (state.mode === 'battle' && state.pendingEnd) {
      state.aiT -= dt;
      if (state.aiT <= 0) {
        const id = state.pendingEnd;
        state.pendingEnd = null;
        if (state.activeId === id) act(() => endTurn(state));
      }
    } else if (state.mode === 'battle') {
      const u = activeUnit(state);
      if (u && u.ap <= 0) {
        // A stunned unit (or one drained by overwatch) passes after a readable beat.
        state.aiT -= dt;
        if (state.aiT <= 0) act(() => endTurn(state));
      } else if (u && u.side === 'enemy') {
        state.aiT -= dt;
        if (state.aiT <= 0) {
          state.aiT = 0.85;
          act(() => aiStep(state));
        }
      }
    }
  }
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.fillStyle = '#0b0e18';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.setTransform(view.scale, 0, 0, view.scale, view.ox, view.oy);
  draw(ctx, state, shot ? 1.25 : elapsed);
  if (shot && !window.__shotReady) {
    // Paint twice so fonts/shadows settle, then tell the screenshot harness.
    requestAnimationFrame(() => {
      draw(ctx, state, 1.25);
      window.__shotReady = true;
    });
  }
  requestAnimationFrame(frame);
}
announce();
requestAnimationFrame(frame);
