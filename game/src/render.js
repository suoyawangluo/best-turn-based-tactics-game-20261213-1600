// Emberline Tactics — drawing only. Board, terrain, unit silhouettes, range overlays,
// turn-order strip, damage preview, battle log and overlays, all in canvas vector art.
import { ABILITIES, BOARD_X, BOARD_Y, CLASSES, COLS, MAPS, ROWS, TILE, TERRAIN } from './data.js';
import { abilityReady, abilityTargets, activeUnit, attackRange, canAttack, enemiesAlive,
  heroesAlive, previewAttack, reachable, starsFor, terrainAt, tileAt, unitAt } from './engine.js';

export const W = 1280, H = 720;
const PANEL_X = 788, PANEL_W = 466;
const FONT = 'system-ui, "Segoe UI", Roboto, sans-serif';

const tilePx = (x) => BOARD_X + x * TILE;
const tilePy = (y) => BOARD_Y + y * TILE;
const hash = (x, y, n) => { let h = (x * 374761393 + y * 668265263 + n * 2246822519) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };

function rr(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
}
function text(ctx, s, x, y, size, color, align = 'left', weight = 600) {
  ctx.font = `${weight} ${size}px ${FONT}`;
  ctx.fillStyle = color;
  ctx.textAlign = align;
  ctx.textBaseline = 'middle';
  ctx.fillText(s, x, y);
}
function wrap(ctx, s, x, y, maxW, size, color, lineH = size + 5, weight = 500) {
  ctx.font = `${weight} ${size}px ${FONT}`;
  const words = String(s).split(' ');
  let line = '', yy = y;
  for (const w of words) {
    if (ctx.measureText(line + ' ' + w).width > maxW && line) {
      text(ctx, line, x, yy, size, color, 'left', weight);
      line = w; yy += lineH;
    } else line = line ? line + ' ' + w : w;
  }
  if (line) text(ctx, line, x, yy, size, color, 'left', weight);
  return yy + lineH;
}

/** Clickable rectangles, shared by drawing and input so they can never drift apart. */
export function getButtons(state) {
  const buttons = [];
  const u = activeUnit(state);
  const heroTurn = state.mode === 'battle' && u && u.side === 'hero' && u.ap > 0;
  if (state.mode === 'battle') {
    const defs = [
      ['move', '➤ Move', heroTurn], ['attack', '⚔ Attack', heroTurn],
      ...CLASSES[u ? u.cls : 'vanguard'].abilities.slice(0, 2).map((id, i) => [
        'ab' + i, `${ABILITIES[id].icon} ${ABILITIES[id].name}${u && u.cooldowns[id] > 0 ? ' (' + u.cooldowns[id] + ')' : ''}`,
        heroTurn && abilityReady(u, id), id]),
      ['defend', '⬢ Defend', heroTurn], ['overwatch', '◎ Overwatch', heroTurn],
      ['undo', '↩ Undo move', heroTurn && !!u.movedFrom], ['wait', '⏭ End turn', heroTurn],
    ];
    defs.forEach(([id, label, enabled, abilityId], i) => {
      buttons.push({ id, label, enabled: !!enabled, abilityId,
        x: PANEL_X + 14 + (i % 2) * 222, y: 300 + Math.floor(i / 2) * 46, w: 212, h: 40 });
    });
  }
  buttons.push({ id: 'help', label: '? Help', enabled: true, x: 1136, y: 14, w: 62, h: 34 });
  buttons.push({ id: 'mute', label: state.muted ? '🔇' : '🔊', enabled: true, x: 1206, y: 14, w: 48, h: 34 });
  if (state.mode === 'title') buttons.push({ id: 'start', label: '▶  BEGIN THE CAMPAIGN', enabled: true, x: 440, y: 566, w: 400, h: 56 });
  if (state.mode === 'victory') buttons.push({ id: 'next', label: state.mapIndex >= MAPS.length - 1 ? '↻  PLAY AGAIN' : '▶  NEXT BATTLE', enabled: true, x: 440, y: 540, w: 400, h: 56 });
  if (state.mode === 'defeat') buttons.push({ id: 'restart', label: '↻  RETRY THE BATTLE', enabled: true, x: 440, y: 540, w: 400, h: 56 });
  return buttons;
}

export function draw(ctx, state, t) {
  ctx.fillStyle = '#10131f';
  ctx.fillRect(0, 0, W, H);
  drawTopBar(ctx, state);
  drawBoard(ctx, state, t);
  drawPanel(ctx, state, t);
  drawFx(ctx, state);
  if (state.bannerT > 0 && state.mode === 'battle') drawBanner(ctx, state);
  if (state.mode === 'title') drawTitle(ctx, state, t);
  if (state.mode === 'victory') drawEnd(ctx, state, true);
  if (state.mode === 'defeat') drawEnd(ctx, state, false);
  if (state.help) drawHelp(ctx, state);
  for (const b of getButtons(state)) {
    if (['start', 'next', 'restart'].includes(b.id)) drawBigButton(ctx, b);
  }
}

function drawTopBar(ctx, state) {
  const g = ctx.createLinearGradient(0, 0, W, 0);
  g.addColorStop(0, '#1b2138'); g.addColorStop(0.6, '#232a47'); g.addColorStop(1, '#2c2340');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, 72);
  ctx.fillStyle = '#f2762e';
  ctx.fillRect(0, 70, W, 2);
  text(ctx, '🔥 EMBERLINE TACTICS', 26, 30, 25, '#ffd9a8', 'left', 800);
  text(ctx, MAPS[state.mapIndex].name, 26, 56, 14, '#aeb8d8');
  text(ctx, `ROUND ${state.round}`, 470, 30, 21, '#ffffff', 'center', 800);
  text(ctx, `Heroes ${heroesAlive(state).length}/5   ·   Ashen Company ${enemiesAlive(state).length} left`, 470, 56, 14, '#aeb8d8', 'center');
  wrap(ctx, '🎯 ' + MAPS[state.mapIndex].objective, 640, 24, 478, 13.5, '#e8ecfa', 18, 600);
  for (const b of getButtons(state)) {
    if (b.id !== 'help' && b.id !== 'mute') continue;
    rr(ctx, b.x, b.y, b.w, b.h, 8);
    ctx.fillStyle = '#333c63'; ctx.fill();
    ctx.strokeStyle = '#5a6aa8'; ctx.stroke();
    text(ctx, b.label, b.x + b.w / 2, b.y + b.h / 2 + 1, 14, '#e8ecfa', 'center', 700);
  }
}

function drawBoard(ctx, state, t) {
  // Frame and tiles.
  rr(ctx, BOARD_X - 8, BOARD_Y - 8, COLS * TILE + 16, ROWS * TILE + 16, 14);
  ctx.fillStyle = '#0b0e18'; ctx.fill();
  ctx.strokeStyle = '#3d4a7a'; ctx.lineWidth = 2; ctx.stroke();
  for (let y = 0; y < ROWS; y++) for (let x = 0; x < COLS; x++) drawTile(ctx, state, x, y, t);
  drawOverlays(ctx, state, t);
  const units = [...state.units].filter((u) => u.alive).sort((a, b) => a.py - b.py);
  for (const u of units) drawUnit(ctx, state, u, t);
  // Bottom hint strip under the board.
  text(ctx, '🌲 Pine +25 cover   ⛰ Hill +12 hit/+1 range   🧱 Ruin +35 cover   ✨ Shrine: end turn to bless party',
    BOARD_X, BOARD_Y + ROWS * TILE + 34, 14.5, '#aeb8d8');
  text(ctx, state.message || '', BOARD_X, BOARD_Y + ROWS * TILE + 58, 15, '#ffd9a8', 'left', 700);
}

function drawTile(ctx, state, x, y, t) {
  const px = tilePx(x), py = tilePy(y), ch = tileAt(state, x, y);
  const checker = (x + y) % 2 === 0;
  let base = checker ? '#3f6b3a' : '#385f34';
  if (ch === 'W') base = checker ? '#2456a8' : '#1f4c96';
  if (ch === 'H') base = checker ? '#7a6a45' : '#6e5f3e';
  if (ch === 'R') base = checker ? '#5c5a63' : '#524f59';
  if (ch === 'S') base = checker ? '#6b5636' : '#5f4c30';
  if (ch === '=') base = '#8a6a42';
  ctx.fillStyle = base;
  ctx.fillRect(px, py, TILE, TILE);
  // Deterministic speckle so ground has texture without assets.
  for (let i = 0; i < 7; i++) {
    ctx.fillStyle = hash(x, y, i) > 0.5 ? 'rgba(255,255,255,0.06)' : 'rgba(0,0,0,0.10)';
    ctx.beginPath();
    ctx.arc(px + 6 + hash(x, y, i + 10) * (TILE - 12), py + 6 + hash(x, y, i + 20) * (TILE - 12), 1.6, 0, 7);
    ctx.fill();
  }
  ctx.strokeStyle = 'rgba(10,14,24,0.35)';
  ctx.lineWidth = 1;
  ctx.strokeRect(px + 0.5, py + 0.5, TILE - 1, TILE - 1);
  const cx = px + TILE / 2, cy = py + TILE / 2;
  if (ch === 'F') {
    for (const [ox, oy, s] of [[-14, 8, 1], [12, 10, 0.85], [0, -6, 1.15]]) {
      ctx.fillStyle = '#5a3d22';
      ctx.fillRect(cx + ox - 2.5, cy + oy + 8 * s, 5, 9 * s);
      for (let i = 0; i < 3; i++) {
        ctx.fillStyle = ['#1e4d2a', '#276337', '#2f7a42'][i];
        ctx.beginPath();
        const w = (17 - i * 4) * s, top = cy + oy - 22 * s + i * 10 * s;
        ctx.moveTo(cx + ox - w, top + 16 * s);
        ctx.lineTo(cx + ox, top);
        ctx.lineTo(cx + ox + w, top + 16 * s);
        ctx.closePath(); ctx.fill();
      }
    }
  } else if (ch === 'H') {
    ctx.strokeStyle = 'rgba(255,240,200,0.5)'; ctx.lineWidth = 2;
    for (const r of [24, 16, 8]) {
      ctx.beginPath(); ctx.arc(cx, cy + 12, r, Math.PI * 1.08, Math.PI * 1.92); ctx.stroke();
    }
    ctx.fillStyle = '#e8dcc0';
    ctx.beginPath(); ctx.moveTo(cx - 7, cy + 4); ctx.lineTo(cx, cy - 14); ctx.lineTo(cx + 7, cy + 4); ctx.closePath(); ctx.fill();
    text(ctx, '⛰', px + 12, py + 12, 13, 'rgba(255,255,255,0.85)');
  } else if (ch === 'W') {
    ctx.strokeStyle = 'rgba(180,220,255,0.65)'; ctx.lineWidth = 2;
    for (let i = 0; i < 3; i++) {
      const wy = py + 14 + i * 18 + Math.sin(t * 2 + x + i) * 2;
      ctx.beginPath();
      ctx.moveTo(px + 8, wy);
      ctx.quadraticCurveTo(px + TILE / 2, wy - 6, px + TILE - 8, wy);
      ctx.stroke();
    }
  } else if (ch === '=') {
    ctx.fillStyle = '#a37c4c';
    for (let i = 0; i < 4; i++) ctx.fillRect(px + 4, py + 6 + i * 14, TILE - 8, 10);
    ctx.fillStyle = '#6e4f2a';
    ctx.fillRect(px + 4, py, 6, TILE); ctx.fillRect(px + TILE - 10, py, 6, TILE);
  } else if (ch === 'R') {
    ctx.fillStyle = '#8d8a96';
    ctx.fillRect(px + 7, py + 30, 20, 24); ctx.fillRect(px + 34, py + 18, 18, 36);
    ctx.fillStyle = '#a5a2ae';
    ctx.fillRect(px + 7, py + 30, 20, 5); ctx.fillRect(px + 34, py + 18, 18, 5);
    ctx.fillStyle = 'rgba(0,0,0,0.25)';
    ctx.fillRect(px + 40, py + 30, 6, 10);
    text(ctx, '🧱', px + 12, py + 12, 12, 'rgba(255,255,255,0.8)');
  } else if (ch === 'S') {
    const pulse = 0.75 + Math.sin(t * 3) * 0.25;
    ctx.save();
    ctx.shadowColor = '#ffb347'; ctx.shadowBlur = 18 * pulse;
    ctx.fillStyle = '#ffb347';
    ctx.beginPath();
    ctx.moveTo(cx, cy - 22); ctx.lineTo(cx + 11, cy - 2); ctx.lineTo(cx, cy + 20); ctx.lineTo(cx - 11, cy - 2);
    ctx.closePath(); ctx.fill();
    ctx.restore();
    ctx.fillStyle = '#ffe3ae';
    ctx.beginPath(); ctx.moveTo(cx, cy - 22); ctx.lineTo(cx + 5, cy - 2); ctx.lineTo(cx, cy + 12); ctx.closePath(); ctx.fill();
    text(ctx, '✨', px + 12, py + 12, 12, '#ffd9a8');
  }
}

function drawOverlays(ctx, state, t) {
  const u = activeUnit(state);
  if (state.mode !== 'battle' || !u) return;
  const heroTurn = u.side === 'hero' && u.ap > 0;
  if (heroTurn && state.action === 'move') {
    for (const node of reachable(state, u).values()) {
      if (node.x === u.x && node.y === u.y) continue;
      ctx.fillStyle = 'rgba(84,160,255,0.34)';
      ctx.fillRect(tilePx(node.x) + 2, tilePy(node.y) + 2, TILE - 4, TILE - 4);
      ctx.strokeStyle = 'rgba(140,195,255,0.9)'; ctx.lineWidth = 1.5;
      ctx.strokeRect(tilePx(node.x) + 2.5, tilePy(node.y) + 2.5, TILE - 5, TILE - 5);
      if (node.cost > 1) text(ctx, String(node.cost), tilePx(node.x) + TILE - 10, tilePy(node.y) + 11, 12, '#dbeafe', 'center', 800);
    }
    // Path preview to the hovered tile.
    const node = reachable(state, u).get(state.hover.x + ',' + state.hover.y);
    if (node && node.path.length) {
      ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 3; ctx.setLineDash([6, 5]);
      ctx.beginPath();
      ctx.moveTo(tilePx(u.x) + TILE / 2, tilePy(u.y) + TILE / 2);
      for (const p of node.path) ctx.lineTo(tilePx(p.x) + TILE / 2, tilePy(p.y) + TILE / 2);
      ctx.stroke(); ctx.setLineDash([]);
    }
  }
  if (heroTurn && state.action === 'attack') {
    const [lo, hi] = attackRange(state, u);
    for (let y = 0; y < ROWS; y++) for (let x = 0; x < COLS; x++) {
      const d = Math.abs(x - u.x) + Math.abs(y - u.y);
      if (d >= lo && d <= hi) {
        ctx.fillStyle = 'rgba(255,90,70,0.09)';
        ctx.fillRect(tilePx(x) + 2, tilePy(y) + 2, TILE - 4, TILE - 4);
      }
    }
    for (const v of enemiesAlive(state)) {
      if (!canAttack(state, u, v)) continue;
      ctx.strokeStyle = '#ff5040'; ctx.lineWidth = 3;
      const r = 24 + Math.sin(t * 6) * 2.5;
      ctx.beginPath(); ctx.arc(tilePx(v.x) + TILE / 2, tilePy(v.y) + TILE / 2, r, 0, 7); ctx.stroke();
      text(ctx, previewAttack(state, u, v).hit + '%', tilePx(v.x) + TILE / 2, tilePy(v.y) - 4, 14, '#ffb3a8', 'center', 800);
    }
  }
  if (heroTurn && state.action.startsWith('ab')) {
    const id = CLASSES[u.cls].abilities[Number(state.action.slice(2))];
    if (id) {
      for (const tile of abilityTargets(state, u, id)) {
        ctx.fillStyle = 'rgba(255,170,60,0.15)';
        ctx.fillRect(tilePx(tile.x) + 3, tilePy(tile.y) + 3, TILE - 6, TILE - 6);
        ctx.strokeStyle = 'rgba(255,190,90,0.95)'; ctx.lineWidth = 1.5;
        ctx.strokeRect(tilePx(tile.x) + 3.5, tilePy(tile.y) + 3.5, TILE - 7, TILE - 7);
      }
      if (['fireball', 'volley'].includes(id)) {
        for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
          if (Math.abs(dx) + Math.abs(dy) > 1) continue;
          ctx.fillStyle = 'rgba(255,110,40,0.38)';
          ctx.fillRect(tilePx(state.hover.x + dx) + 2, tilePy(state.hover.y + dy) + 2, TILE - 4, TILE - 4);
        }
      }
    }
  }
  // Hover + keyboard cursor + active marker.
  ctx.strokeStyle = 'rgba(255,255,255,0.95)'; ctx.lineWidth = 2.5;
  ctx.strokeRect(tilePx(state.hover.x) + 1.5, tilePy(state.hover.y) + 1.5, TILE - 3, TILE - 3);
  ctx.strokeStyle = '#ffd166'; ctx.setLineDash([7, 5]); ctx.lineWidth = 2;
  ctx.strokeRect(tilePx(state.cursor.x) + 5.5, tilePy(state.cursor.y) + 5.5, TILE - 11, TILE - 11);
  ctx.setLineDash([]);
  const bob = Math.sin(t * 5) * 3;
  ctx.fillStyle = u.side === 'hero' ? '#ffd166' : '#ff5040';
  ctx.beginPath();
  const ax = tilePx(u.x) + TILE / 2, ay = tilePy(u.y) - 10 + bob;
  ctx.moveTo(ax - 9, ay - 10); ctx.lineTo(ax + 9, ay - 10); ctx.lineTo(ax, ay + 2);
  ctx.closePath(); ctx.fill();
}

/** One distinct silhouette per class, drawn facing `facing` (+1 east, −1 west). */
export function drawFigure(ctx, cls, cx, cy, s, facing, flash) {
  const c = CLASSES[cls];
  const body = flash > 0 ? '#ffffff' : c.color;
  const dark = flash > 0 ? '#dddddd' : c.dark;
  ctx.save();
  ctx.translate(cx, cy);
  ctx.scale(facing * s, s);
  ctx.lineCap = 'round';
  // Legs and torso.
  ctx.strokeStyle = dark; ctx.lineWidth = 6;
  ctx.beginPath(); ctx.moveTo(-4, 12); ctx.lineTo(-7, 24); ctx.moveTo(4, 12); ctx.lineTo(8, 24); ctx.stroke();
  ctx.fillStyle = body;
  ctx.beginPath();
  ctx.moveTo(-10, 14); ctx.lineTo(-8, -8); ctx.quadraticCurveTo(0, -13, 8, -8); ctx.lineTo(10, 14);
  ctx.quadraticCurveTo(0, 18, -10, 14);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = 'rgba(0,0,0,0.22)';
  ctx.fillRect(-9, 6, 18, 4);
  // Head.
  ctx.fillStyle = '#f2c9a0';
  ctx.beginPath(); ctx.arc(0, -17, 8, 0, 7); ctx.fill();
  const ink = '#23202a';
  if (cls === 'vanguard') {
    ctx.fillStyle = '#c8d2e0'; ctx.beginPath(); ctx.arc(0, -18, 9, Math.PI, 0); ctx.fill();
    ctx.fillRect(-9, -19, 18, 4);
    ctx.fillStyle = '#4f8ff7'; ctx.fillRect(-2, -30, 4, 8); // plume
    ctx.fillStyle = '#dbe4f2'; rr(ctx, 8, -10, 15, 26, 4); ctx.fill();
    ctx.strokeStyle = '#274b8f'; ctx.lineWidth = 2.5; ctx.stroke();
    ctx.fillStyle = '#4f8ff7'; ctx.beginPath(); ctx.arc(15.5, 3, 4.5, 0, 7); ctx.fill();
    ctx.strokeStyle = '#e8ecfa'; ctx.lineWidth = 3.5;
    ctx.beginPath(); ctx.moveTo(-10, 2); ctx.lineTo(-20, -14); ctx.stroke();
  } else if (cls === 'ranger') {
    ctx.fillStyle = dark;
    ctx.beginPath(); ctx.moveTo(-10, -12); ctx.quadraticCurveTo(0, -30, 10, -12); ctx.quadraticCurveTo(0, -18, -10, -12); ctx.fill();
    ctx.strokeStyle = '#8a5a2e'; ctx.lineWidth = 3.5;
    ctx.beginPath(); ctx.arc(13, -2, 17, -1.25, 1.25); ctx.stroke();
    ctx.strokeStyle = '#e8ecfa'; ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(13 + Math.cos(-1.25) * 17, -2 + Math.sin(-1.25) * 17);
    ctx.lineTo(13 + Math.cos(1.25) * 17, -2 + Math.sin(1.25) * 17);
    ctx.stroke();
    ctx.strokeStyle = '#f2c9a0'; ctx.lineWidth = 4;
    ctx.beginPath(); ctx.moveTo(6, -2); ctx.lineTo(16, -2); ctx.stroke();
  } else if (cls === 'pyre') {
    ctx.fillStyle = dark;
    ctx.beginPath(); ctx.moveTo(-12, -20); ctx.lineTo(3, -38); ctx.lineTo(12, -20); ctx.closePath(); ctx.fill();
    ctx.fillRect(-13, -21, 26, 4);
    ctx.strokeStyle = '#6e4f2a'; ctx.lineWidth = 3.5;
    ctx.beginPath(); ctx.moveTo(14, 20); ctx.lineTo(14, -22); ctx.stroke();
    ctx.save(); ctx.shadowColor = '#ff8c42'; ctx.shadowBlur = 10;
    ctx.fillStyle = '#ffb347'; ctx.beginPath(); ctx.arc(14, -26, 6, 0, 7); ctx.fill(); ctx.restore();
  } else if (cls === 'cleric') {
    ctx.strokeStyle = '#f2c94c'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.arc(0, -20, 9, Math.PI * 1.05, Math.PI * 1.95); ctx.stroke();
    ctx.strokeStyle = '#8a6a2e'; ctx.lineWidth = 3.5;
    ctx.beginPath(); ctx.moveTo(12, 14); ctx.lineTo(17, -12); ctx.stroke();
    ctx.fillStyle = '#ffe9a8'; ctx.beginPath(); ctx.arc(17, -16, 6, 0, 7); ctx.fill();
    ctx.fillStyle = '#fff7dd'; ctx.fillRect(-2, -4, 4, 13); ctx.fillRect(-6, 0, 12, 4);
  } else if (cls === 'rogue') {
    ctx.fillStyle = dark;
    ctx.beginPath(); ctx.moveTo(-10, -10); ctx.quadraticCurveTo(-2, -30, 11, -14); ctx.quadraticCurveTo(2, -20, -10, -10); ctx.fill();
    ctx.fillStyle = ink; ctx.fillRect(-7, -18, 14, 5); // mask
    ctx.strokeStyle = '#e8ecfa'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(9, 4); ctx.lineTo(20, -6); ctx.moveTo(-9, 6); ctx.lineTo(-19, 12); ctx.stroke();
  } else if (cls === 'brute') {
    ctx.fillStyle = '#e8dcc0';
    ctx.beginPath(); ctx.moveTo(-8, -22); ctx.lineTo(-17, -32); ctx.lineTo(-5, -16); ctx.closePath(); ctx.fill();
    ctx.beginPath(); ctx.moveTo(8, -22); ctx.lineTo(17, -32); ctx.lineTo(5, -16); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = '#5a3d22'; ctx.lineWidth = 5;
    ctx.beginPath(); ctx.moveTo(12, 12); ctx.lineTo(20, -14); ctx.stroke();
    ctx.fillStyle = '#7a7f8c'; rr(ctx, 13, -26, 16, 14, 3); ctx.fill();
    ctx.fillStyle = ink; ctx.fillRect(-6, -19, 4, 3); ctx.fillRect(2, -19, 4, 3);
  } else if (cls === 'skirmisher') {
    ctx.fillStyle = '#ffd166';
    ctx.beginPath(); ctx.moveTo(-8, -22); ctx.lineTo(0, -34); ctx.lineTo(3, -23); ctx.lineTo(9, -31); ctx.lineTo(8, -20); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = '#e8ecfa'; ctx.lineWidth = 3.5;
    ctx.beginPath(); ctx.arc(14, -2, 13, -0.4, 1.7); ctx.stroke();
  } else if (cls === 'spitter') {
    ctx.fillStyle = '#c6dd7a';
    ctx.beginPath(); ctx.arc(-11, -8, 8, 0, 7); ctx.arc(11, -6, 7, 0, 7); ctx.fill();
    ctx.fillStyle = '#9ab84a'; ctx.beginPath(); ctx.arc(0, -17, 9, 0, 7); ctx.fill();
    ctx.fillStyle = '#dff0a8'; ctx.beginPath(); ctx.arc(6, -13, 3.5, 0, 7); ctx.fill();
  } else if (cls === 'hexer') {
    ctx.strokeStyle = '#e8dcc0'; ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(-6, -23); ctx.lineTo(-13, -34); ctx.moveTo(-10, -29); ctx.lineTo(-16, -30);
    ctx.moveTo(6, -23); ctx.lineTo(13, -34); ctx.moveTo(10, -29); ctx.lineTo(16, -30);
    ctx.stroke();
    ctx.strokeStyle = '#4c2f66'; ctx.lineWidth = 3.5;
    ctx.beginPath(); ctx.moveTo(14, 18); ctx.lineTo(14, -20); ctx.stroke();
    ctx.save(); ctx.shadowColor = '#b07fe8'; ctx.shadowBlur = 10;
    ctx.fillStyle = '#d3aef5'; ctx.beginPath(); ctx.arc(14, -24, 5.5, 0, 7); ctx.fill(); ctx.restore();
  } else if (cls === 'captain') {
    ctx.fillStyle = '#8e2432';
    ctx.beginPath(); ctx.moveTo(-9, -10); ctx.lineTo(-20, 22); ctx.lineTo(-4, 16); ctx.closePath(); ctx.fill(); // cape
    ctx.fillStyle = '#f2c94c';
    ctx.beginPath();
    ctx.moveTo(-9, -22); ctx.lineTo(-9, -30); ctx.lineTo(-4, -25); ctx.lineTo(0, -32); ctx.lineTo(4, -25); ctx.lineTo(9, -30); ctx.lineTo(9, -22);
    ctx.closePath(); ctx.fill();
    ctx.strokeStyle = '#f4f6fb'; ctx.lineWidth = 4.5;
    ctx.beginPath(); ctx.moveTo(10, 10); ctx.lineTo(24, -20); ctx.stroke();
    ctx.strokeStyle = '#f2c94c'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(6, 2); ctx.lineTo(14, 8); ctx.stroke();
  }
  ctx.restore();
}

function drawUnit(ctx, state, u, t) {
  const cx = tilePx(u.px) + TILE / 2;
  const cy = tilePy(u.py) + TILE / 2 + 4 + Math.sin(t * 2.4 + u.id * 1.7) * 1.6;
  const isActive = state.activeId === u.id && state.mode === 'battle';
  // Side ring + shadow.
  ctx.fillStyle = 'rgba(0,0,0,0.35)';
  ctx.beginPath(); ctx.ellipse(cx, tilePy(u.py) + TILE - 7, 21, 6, 0, 0, 7); ctx.fill();
  ctx.strokeStyle = u.side === 'hero' ? '#57b6ff' : '#ff5040';
  ctx.lineWidth = isActive ? 3.5 : 2;
  ctx.beginPath(); ctx.ellipse(cx, tilePy(u.py) + TILE - 7, 22, 7, 0, 0, 7); ctx.stroke();
  if (u.status.overwatch > 0) text(ctx, '◎', cx + 20, tilePy(u.py) + 12, 15, '#ffd166', 'center', 800);
  if (u.status.guard > 0) text(ctx, '⬢', cx - 20, tilePy(u.py) + 12, 14, '#9fd0ff', 'center', 800);
  drawFigure(ctx, u.cls, cx, cy, u.cls === 'captain' ? 1.28 : u.cls === 'brute' ? 1.14 : 0.98, u.facing, u.flash);
  // HP bar.
  const bw = 46, bx = cx - bw / 2, by = tilePy(u.py) + 3;
  ctx.fillStyle = 'rgba(8,10,18,0.82)'; rr(ctx, bx - 1, by - 1, bw + 2, 9, 3); ctx.fill();
  const frac = Math.max(0, u.hp / u.maxHp);
  ctx.fillStyle = frac > 0.5 ? '#58c472' : frac > 0.25 ? '#f2c94c' : '#ff5040';
  if (frac > 0) { rr(ctx, bx, by, bw * frac, 7, 3); ctx.fill(); }
  if (u.shield > 0) text(ctx, '🛡' + u.shield, cx + bw / 2 + 13, by + 4, 11, '#9fd0ff', 'center', 800);
  // Status letters.
  const marks = [];
  if (u.status.burn > 0) marks.push(['🔥', '#f2762e']);
  if (u.status.poison > 0) marks.push(['☣', '#9ab84a']);
  if (u.status.bless > 0) marks.push(['☀', '#f2c94c']);
  if (u.status.weaken > 0) marks.push(['♆', '#b07fe8']);
  if (u.status.slow > 0) marks.push(['❄', '#9fd0ff']);
  if (u.status.stun > 0) marks.push(['💫', '#ffd166']);
  marks.forEach(([m], i) => text(ctx, m, cx - (marks.length - 1) * 8 + i * 16, tilePy(u.py) + TILE - 20, 12, '#fff', 'center'));
  if (isActive) {
    for (let i = 0; i < 2; i++) {
      ctx.fillStyle = i < u.ap ? '#ffd166' : 'rgba(255,255,255,0.25)';
      ctx.beginPath(); ctx.arc(cx - 8 + i * 16, tilePy(u.py) + TILE - 8, 4.5, 0, 7); ctx.fill();
    }
  }
}

function drawPanel(ctx, state, t) {
  rr(ctx, PANEL_X, BOARD_Y - 8, PANEL_W, 560, 14);
  ctx.fillStyle = '#171c30'; ctx.fill();
  ctx.strokeStyle = '#3d4a7a'; ctx.lineWidth = 2; ctx.stroke();
  drawTurnOrder(ctx, state);
  drawActiveCard(ctx, state, t);
  drawActions(ctx, state);
  drawPreview(ctx, state);
  drawLog(ctx, state);
}

function drawTurnOrder(ctx, state) {
  text(ctx, 'TURN ORDER →', PANEL_X + 14, BOARD_Y + 6, 13, '#8fa0cc', 'left', 800);
  text(ctx, 'by speed', PANEL_X + PANEL_W - 14, BOARD_Y + 6, 12, '#67739c', 'right');
  const ids = state.queue;
  const chipW = Math.min(38, (PANEL_W - 28) / Math.max(1, ids.length));
  ids.forEach((id, i) => {
    const u = state.units.find((v) => v.id === id);
    if (!u) return;
    const x = PANEL_X + 14 + i * chipW, y = BOARD_Y + 18;
    const isActive = state.activeId === id;
    rr(ctx, x + 1, y, chipW - 3, 44, 8);
    ctx.fillStyle = !u.alive ? '#23263a' : isActive ? '#4a3a14' : u.side === 'hero' ? '#1d2c4d' : '#45202a';
    ctx.fill();
    ctx.strokeStyle = isActive ? '#ffd166' : u.side === 'hero' ? '#3f6fb5' : '#a03a3a';
    ctx.lineWidth = isActive ? 2.5 : 1.2; ctx.stroke();
    if (u.alive) drawFigure(ctx, u.cls, x + chipW / 2, y + 21, 0.52, u.side === 'hero' ? 1 : -1, 0);
    else text(ctx, '✕', x + chipW / 2, y + 21, 17, '#6b7394', 'center', 800);
    ctx.fillStyle = 'rgba(0,0,0,0.6)';
    ctx.fillRect(x + 4, y + 37, chipW - 9, 4);
    ctx.fillStyle = u.side === 'hero' ? '#57b6ff' : '#ff5040';
    if (u.alive) ctx.fillRect(x + 4, y + 37, (chipW - 9) * Math.max(0, u.hp / u.maxHp), 4);
  });
}

function drawActiveCard(ctx, state, t) {
  const u = activeUnit(state);
  const y = BOARD_Y + 74;
  rr(ctx, PANEL_X + 14, y, PANEL_W - 28, 112, 10);
  ctx.fillStyle = '#1f2745'; ctx.fill();
  ctx.strokeStyle = '#46548c'; ctx.stroke();
  if (!u) { text(ctx, '—', PANEL_X + 30, y + 40, 16, '#aeb8d8'); return; }
  const c = CLASSES[u.cls];
  ctx.fillStyle = u.side === 'hero' ? '#24406e' : '#5c2733';
  ctx.beginPath(); ctx.arc(PANEL_X + 58, y + 52, 40, 0, 7); ctx.fill();
  ctx.strokeStyle = c.color; ctx.lineWidth = 2.5; ctx.stroke();
  drawFigure(ctx, u.cls, PANEL_X + 58, y + 56 + Math.sin(t * 2.4) * 1.5, 1.25, u.facing, 0);
  text(ctx, `${u.name} · ${c.title}`, PANEL_X + 112, y + 24, 20, '#ffffff', 'left', 800);
  text(ctx, u.side === 'hero' ? 'EMBERLINE' : 'ASHEN COMPANY', PANEL_X + 112, y + 44, 11.5, u.side === 'hero' ? '#7fc4ff' : '#ff9d94', 'left', 800);
  // HP + AP.
  const bx = PANEL_X + 112, bw = 210;
  ctx.fillStyle = '#0d1120'; rr(ctx, bx, y + 56, bw, 14, 5); ctx.fill();
  ctx.fillStyle = u.hp / u.maxHp > 0.5 ? '#58c472' : u.hp / u.maxHp > 0.25 ? '#f2c94c' : '#ff5040';
  rr(ctx, bx, y + 56, bw * Math.max(0, u.hp / u.maxHp), 14, 5); ctx.fill();
  text(ctx, `${u.hp}/${u.maxHp} HP${u.shield ? '  🛡' + u.shield : ''}`, bx + bw / 2, y + 63, 12.5, '#0d1120', 'center', 800);
  for (let i = 0; i < 2; i++) {
    ctx.fillStyle = i < u.ap ? '#ffd166' : '#39415f';
    ctx.beginPath(); ctx.arc(bx + bw + 24 + i * 24, y + 63, 9, 0, 7); ctx.fill();
  }
  text(ctx, 'AP', bx + bw + 36, y + 82, 11, '#8fa0cc', 'center', 800);
  const [lo, hi] = attackRange(state, u);
  text(ctx, `Move ${c.move} · Range ${lo}–${hi} · Dmg ${c.dmg[0]}–${c.dmg[1]} · Armor ${c.armor} · Crit ${c.crit}%`,
    PANEL_X + 112, y + 84, 13.5, '#dbe2f7', 'left', 700);
  const statuses = Object.entries(u.status).filter(([, v]) => v > 0).map(([k]) => k).join(', ');
  const blurb = statuses ? `${c.blurb}  [${statuses}]` : c.blurb;
  text(ctx, blurb.length > 58 ? blurb.slice(0, 57) + '…' : blurb, PANEL_X + 112, y + 100, 12, '#93a2c9');
}

function drawActions(ctx, state) {
  const u = activeUnit(state);
  text(ctx, u && u.side === 'hero' ? 'ACTIONS — 1 AP each' : 'ENEMY TURN', PANEL_X + 14, 290, 13, '#8fa0cc', 'left', 800);
  for (const b of getButtons(state)) {
    if (!['move', 'attack', 'ab0', 'ab1', 'defend', 'overwatch', 'undo', 'wait'].includes(b.id)) continue;
    const selected = state.action === b.id;
    rr(ctx, b.x, b.y, b.w, b.h, 9);
    ctx.fillStyle = !b.enabled ? '#20263f' : selected ? '#8a5a1e' : '#2c3763';
    ctx.fill();
    ctx.strokeStyle = selected ? '#ffd166' : '#4d5d99';
    ctx.lineWidth = selected ? 2.5 : 1.2; ctx.stroke();
    text(ctx, b.label, b.x + b.w / 2, b.y + b.h / 2 + 1, 15.5, b.enabled ? '#ffffff' : '#69739a', 'center', 750);
  }
  const id = state.action.startsWith('ab') && u ? CLASSES[u.cls].abilities[Number(state.action.slice(2))] : null;
  const hint = id ? ABILITIES[id].desc
    : state.action === 'attack' ? 'Red rings show who you can hit, with the chance. Hover a foe for the full preview.'
    : state.action === 'move' ? 'Blue tiles are reachable. Forest and hills cost 2. You may still act after moving.'
    : '';
  if (hint) wrap(ctx, hint, PANEL_X + 14, 492, PANEL_W - 28, 12.5, '#93a2c9', 16);
}

function drawPreview(ctx, state) {
  const y = 516;
  rr(ctx, PANEL_X + 14, y, PANEL_W - 28, 74, 10);
  ctx.fillStyle = '#141a2e'; ctx.fill();
  ctx.strokeStyle = '#39466f'; ctx.stroke();
  const u = activeUnit(state);
  const hoverUnit = unitAt(state, state.hover.x, state.hover.y);
  if (u && u.side === 'hero' && hoverUnit && hoverUnit.side === 'enemy' && state.mode === 'battle') {
    const abilityId = state.action.startsWith('ab') ? CLASSES[u.cls].abilities[Number(state.action.slice(2))] : null;
    const p = previewAttack(state, u, hoverUnit, abilityId === 'fireball' ? { dmgMod: 1 } : abilityId === 'volley' ? { dmgMod: -3 } : {});
    const inRange = abilityId
      ? abilityTargets(state, u, abilityId).some((t) => Math.abs(t.x - hoverUnit.x) + Math.abs(t.y - hoverUnit.y) <= (['fireball', 'volley'].includes(abilityId) ? 1 : 0))
      : canAttack(state, u, hoverUnit);
    text(ctx, abilityId ? `${ABILITIES[abilityId].icon} ${ABILITIES[abilityId].name} → ${hoverUnit.name}` : `⚔ ${u.name} → ${hoverUnit.name}`,
      PANEL_X + 28, y + 17, 15, '#ffffff', 'left', 800);
    text(ctx, inRange ? `${p.hit}% HIT` : 'OUT OF RANGE', PANEL_X + PANEL_W - 28, y + 17, 19,
      inRange ? (p.hit >= 75 ? '#8be28b' : p.hit >= 50 ? '#ffd166' : '#ff9d94') : '#69739a', 'right', 800);
    text(ctx, `Damage ${p.dmgLo}–${p.dmgHi}   Crit ${p.crit}%   Target ${hoverUnit.hp} HP${hoverUnit.shield ? ' +🛡' + hoverUnit.shield : ''}${p.lethal ? '   ☠ LETHAL' : ''}`,
      PANEL_X + 28, y + 40, 14, '#dbe2f7', 'left', 700);
    wrap(ctx, p.reasons.length ? 'Why: ' + p.reasons.join(' · ') : 'Clean shot — no cover, no modifiers.',
      PANEL_X + 28, y + 59, PANEL_W - 56, 12.5, '#93a2c9', 15);
    return;
  }
  if (hoverUnit) {
    const c = CLASSES[hoverUnit.cls];
    text(ctx, `${hoverUnit.name} · ${c.title}  ${hoverUnit.hp}/${hoverUnit.maxHp} HP`, PANEL_X + 28, y + 17, 15, '#ffffff', 'left', 800);
    wrap(ctx, c.blurb, PANEL_X + 28, y + 40, PANEL_W - 56, 13, '#b9c4e4', 17);
    return;
  }
  const terr = terrainAt(state, state.hover.x, state.hover.y);
  text(ctx, terr.name, PANEL_X + 28, y + 17, 15, '#ffffff', 'left', 800);
  wrap(ctx, terr.desc, PANEL_X + 28, y + 40, PANEL_W - 56, 13, '#b9c4e4', 17);
}

function drawLog(ctx, state) {
  text(ctx, 'BATTLE LOG', PANEL_X + 14, 606, 12, '#8fa0cc', 'left', 800);
  const lines = state.log.slice(-4);
  lines.forEach((line, i) => {
    const s = line.length > 62 ? line.slice(0, 61) + '…' : line;
    text(ctx, (i === lines.length - 1 ? '▸ ' : '  ') + s, PANEL_X + 14, 626 + i * 19, 13,
      i === lines.length - 1 ? '#e8ecfa' : '#7e8bb5', 'left', i === lines.length - 1 ? 650 : 500);
  });
}

function drawFx(ctx, state) {
  for (const f of state.fx) {
    const k = f.t / f.life;
    const cx = tilePx(f.x) + TILE / 2, cy = tilePy(f.y) + TILE / 2;
    if (f.kind === 'shot') {
      const x2 = tilePx(f.x2) + TILE / 2, y2 = tilePy(f.y2) + TILE / 2;
      ctx.strokeStyle = f.color; ctx.globalAlpha = 1 - k; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.moveTo(cx, cy - 8); ctx.lineTo(x2, y2 - 8); ctx.stroke();
      ctx.fillStyle = '#ffffff';
      ctx.beginPath(); ctx.arc(cx + (x2 - cx) * Math.min(1, k * 1.6), cy - 8 + (y2 - cy) * Math.min(1, k * 1.6) - Math.sin(Math.min(1, k * 1.6) * Math.PI) * 16, 4, 0, 7); ctx.fill();
      ctx.globalAlpha = 1;
    } else if (f.kind === 'blast') {
      ctx.globalAlpha = 0.75 * (1 - k);
      ctx.fillStyle = f.color;
      ctx.beginPath(); ctx.arc(cx, cy, 14 + k * 62, 0, 7); ctx.fill();
      ctx.globalAlpha = 1;
    } else if (f.kind === 'ring') {
      ctx.globalAlpha = 1 - k;
      ctx.strokeStyle = f.color; ctx.lineWidth = 3.5;
      ctx.beginPath(); ctx.arc(cx, cy, 10 + k * 30, 0, 7); ctx.stroke();
      ctx.globalAlpha = 1;
    } else if (f.kind === 'burst') {
      ctx.globalAlpha = 1 - k;
      ctx.fillStyle = f.color;
      for (let i = 0; i < 10; i++) {
        const a = (i / 10) * Math.PI * 2 + f.x;
        ctx.beginPath();
        ctx.arc(cx + Math.cos(a) * k * 34, cy + Math.sin(a) * k * 34 - k * 12, 3.5, 0, 7);
        ctx.fill();
      }
      ctx.globalAlpha = 1;
    } else if (f.kind === 'trail') {
      ctx.globalAlpha = 0.5 * (1 - k);
      ctx.fillStyle = f.color;
      ctx.beginPath(); ctx.ellipse(cx, tilePy(f.y) + TILE - 8, 20, 6, 0, 0, 7); ctx.fill();
      ctx.globalAlpha = 1;
    }
  }
  for (const f of state.floaters) {
    const cx = tilePx(f.x) + TILE / 2, cy = tilePy(f.y) - 6 - f.t * 34;
    ctx.globalAlpha = Math.max(0, 1 - f.t / 1.25);
    ctx.font = `800 17px ${FONT}`;
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.lineWidth = 4; ctx.strokeStyle = 'rgba(8,10,18,0.9)';
    ctx.strokeText(f.text, cx, cy);
    ctx.fillStyle = f.color;
    ctx.fillText(f.text, cx, cy);
    ctx.globalAlpha = 1;
  }
}

function drawBanner(ctx, state) {
  const a = Math.min(1, state.bannerT);
  ctx.globalAlpha = a * 0.92;
  rr(ctx, 190, 300, 600, 84, 16);
  ctx.fillStyle = 'rgba(13,16,30,0.92)'; ctx.fill();
  ctx.strokeStyle = '#f2762e'; ctx.lineWidth = 2.5; ctx.stroke();
  text(ctx, state.banner, 490, 342, 34, '#ffd9a8', 'center', 800);
  ctx.globalAlpha = 1;
}

function drawBigButton(ctx, b) {
  const g = ctx.createLinearGradient(b.x, b.y, b.x, b.y + b.h);
  g.addColorStop(0, '#f2762e'); g.addColorStop(1, '#c24e14');
  rr(ctx, b.x, b.y, b.w, b.h, 14);
  ctx.fillStyle = g; ctx.fill();
  ctx.strokeStyle = '#ffd9a8'; ctx.lineWidth = 2.5; ctx.stroke();
  text(ctx, b.label, b.x + b.w / 2, b.y + b.h / 2 + 1, 21, '#ffffff', 'center', 800);
}

function overlay(ctx) {
  ctx.fillStyle = 'rgba(8,10,20,0.87)';
  ctx.fillRect(0, 72, W, H - 72);
}

function drawTitle(ctx, state, t) {
  overlay(ctx);
  text(ctx, '🔥 EMBERLINE TACTICS', W / 2, 150, 58, '#ffd9a8', 'center', 800);
  text(ctx, 'Five heroes. Three battles. One ember shrine to keep lit.', W / 2, 196, 21, '#dbe2f7', 'center', 600);
  // Hero roster cards.
  const heroes = state.units.filter((u) => u.side === 'hero');
  heroes.forEach((u, i) => {
    const x = 190 + i * 184, y = 238;
    rr(ctx, x, y, 168, 196, 14);
    ctx.fillStyle = '#1d2547'; ctx.fill();
    ctx.strokeStyle = CLASSES[u.cls].color; ctx.lineWidth = 2.5; ctx.stroke();
    drawFigure(ctx, u.cls, x + 84, y + 78 + Math.sin(t * 2.4 + i) * 2, 1.7, 1, 0);
    text(ctx, u.name, x + 84, y + 138, 20, '#ffffff', 'center', 800);
    text(ctx, CLASSES[u.cls].title, x + 84, y + 160, 14, CLASSES[u.cls].color, 'center', 750);
    text(ctx, CLASSES[u.cls].abilities.map((id) => ABILITIES[id].name).join(' · '), x + 84, y + 181, 11.5, '#93a2c9', 'center', 600);
  });
  const how = [
    '⚔  Turn order runs by speed — heroes and foes interleave. Each unit gets 2 AP: move + strike, two abilities, defend, overwatch.',
    '🌲  Terrain is the plan: pines and ruins give cover, hills extend range, rivers funnel you onto bridges, the shrine blesses.',
    '🎯  Every shot previews hit %, damage and crit — and tells you why. Flank for +15%, stun the brute, hex-proof your cleric.',
  ];
  how.forEach((line, i) => text(ctx, line, W / 2, 462 + i * 28, 16, '#e8ecfa', 'center', 600));
  text(ctx, 'Mouse or WASD/arrows + Enter · 1–4 actions · Space end turn · H help · M mute', W / 2, 544, 14, '#8fa0cc', 'center');
}

function drawEnd(ctx, state, won) {
  overlay(ctx);
  text(ctx, won ? '🏆 ' + state.banner : '💀 ' + state.banner, W / 2, 210, 46, won ? '#ffd166' : '#ff9d94', 'center', 800);
  if (won) {
    const stars = starsFor(state);
    text(ctx, '★'.repeat(stars) + '☆'.repeat(3 - stars), W / 2, 272, 54, '#ffd166', 'center', 800);
    text(ctx, state.mapIndex >= MAPS.length - 1
      ? 'Captain Vex is fallen and the ember shrine burns on. The campaign is won!'
      : `${MAPS[state.mapIndex].name} is yours. Wounds mend halfway before the next battle.`,
      W / 2, 322, 19, '#e8ecfa', 'center', 600);
  } else {
    text(ctx, 'The party has fallen. Reposition, use cover, and try the battle again.', W / 2, 290, 19, '#e8ecfa', 'center', 600);
  }
  const s = state.stats;
  const acc = s.shots ? Math.round((s.hits / s.shots) * 100) : 0;
  text(ctx, `Rounds ${state.round}   ·   Foes felled ${s.kills}   ·   Hero accuracy ${acc}% (${s.hits}/${s.shots})   ·   Damage dealt ${s.damage}`,
    W / 2, 392, 19, '#dbe2f7', 'center', 700);
  const survivors = heroesAlive(state);
  survivors.forEach((u, i) => {
    const x = W / 2 - (survivors.length - 1) * 55 + i * 110;
    drawFigure(ctx, u.cls, x, 468, 1.5, 1, 0);
    text(ctx, `${u.name} ${u.hp}hp`, x, 512, 14, '#b9c4e4', 'center', 700);
  });
}

function drawHelp(ctx, state) {
  overlay(ctx);
  rr(ctx, 290, 110, 700, 520, 16);
  ctx.fillStyle = '#171c30'; ctx.fill();
  ctx.strokeStyle = '#f2762e'; ctx.lineWidth = 2.5; ctx.stroke();
  text(ctx, 'HOW TO PLAY', W / 2, 152, 32, '#ffd9a8', 'center', 800);
  const lines = [
    'Goal: defeat the Ashen Company on each of three maps. Win all three to finish the campaign.',
    'Turn order (top right) runs by speed. The active unit has 2 AP; every action costs 1.',
    'Move: blue tiles, path previewed. Forest/hill cost 2, rivers block, bridges cross.',
    'Attack: red rings + hit %. Hover any foe to see damage, crit and the reasons (cover, flank…).',
    'Abilities: two per hero — stuns, fireballs, heals, dashes. Watch cooldowns on the buttons.',
    'Defend: +3 shield and harder to hit. Overwatch: fire on the first foe who moves in range.',
    'Flanking: an ally on the far side of your target gives +15% hit, +2 damage, +25% crit.',
    'Statuses: burn/poison tick on the victim’s turn; bless, hex, slow, smoke, stun all show on units.',
    'Shrine: end a turn on it to heal 4 and bless the whole party (once per round).',
    'Keys: WASD/arrows move cursor, Enter confirm, 1–4 actions, Space end turn, U undo, H help, M mute, R restart.',
    'Press H or click Help to close.',
  ];
  lines.forEach((line, i) => wrap(ctx, '•  ' + line, 340, 196 + i * 40, 600, 16, '#e8ecfa', 21, 550));
}
