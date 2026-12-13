// Emberline Tactics — the rules engine. Pure game logic: no canvas, no DOM.
// Initiative turn order, 2 action points per unit, terrain costs and cover,
// hit/damage previews with named reasons, abilities, statuses and enemy AI.
import { ABILITIES, CLASSES, COLS, HEROES, MAPS, ROWS, TERRAIN } from './data.js';

export const key = (x, y) => x + ',' + y;
export const dist = (a, b) => Math.abs(a.x - b.x) + Math.abs(a.y - b.y);
export const inBoard = (x, y) => x >= 0 && y >= 0 && x < COLS && y < ROWS;

export function createRandom(seed) {
  let a = seed | 0;
  return function random() {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

let nextId = 1;
function makeUnit(side, cls, name, x, y) {
  const c = CLASSES[cls];
  return {
    id: nextId++, side, cls, name, title: c.title, x, y,
    hp: c.hp, maxHp: c.hp, ap: 0, alive: true, facing: side === 'hero' ? 1 : -1,
    cooldowns: {}, shield: 0,
    status: { burn: 0, poison: 0, bless: 0, weaken: 0, slow: 0, smoke: 0, guard: 0, overwatch: 0, stun: 0, ambush: 0 },
    px: x, py: y, flash: 0, movedFrom: null,
  };
}

export function createGame(seed = 1) {
  nextId = 1;
  const state = {
    seed, rng: createRandom(seed), mode: 'title', mapIndex: 0, round: 1,
    units: [], queue: [], turnPos: -1, activeId: null, action: 'move',
    hover: { x: 1, y: 4 }, cursor: { x: 1, y: 4 }, log: [], fx: [], floaters: [],
    banner: '', bannerT: 0, aiT: 0, help: false, muted: false, shrineUsedRound: 0,
    stats: { kills: 0, shots: 0, hits: 0, damage: 0, turns: 0 },
    message: 'Click a blue tile to move, a red-ringed foe to strike.',
  };
  loadMap(state, 0, true);
  state.mode = 'title';
  state.bannerT = 0;
  return state;
}

export function loadMap(state, index, fresh = false) {
  const map = MAPS[index];
  state.mapIndex = index;
  state.grid = map.grid;
  state.round = 1;
  state.shrineUsedRound = 0;
  const kept = fresh ? null : state.units.filter((u) => u.side === 'hero');
  state.units = [];
  HEROES.forEach((h, i) => {
    const [x, y] = map.heroes[i];
    const u = makeUnit('hero', h.cls, h.name, x, y);
    if (kept && kept[i]) { // carry wounds between battles, mend half of them
      const old = kept[i];
      u.hp = Math.min(u.maxHp, Math.max(8, old.hp) + Math.ceil((u.maxHp - Math.max(8, old.hp)) / 2));
    }
    state.units.push(u);
  });
  const seen = {};
  for (const [cls, x, y] of map.enemies) {
    seen[cls] = (seen[cls] || 0) + 1;
    const total = map.enemies.filter(([c]) => c === cls).length;
    const name = total > 1 ? `${CLASSES[cls].title} ${['I', 'II', 'III'][seen[cls] - 1]}` : CLASSES[cls].title;
    state.units.push(makeUnit('enemy', cls, name, x, y));
  }
  state.log = [`${map.name} — ${map.objective}`];
  state.mode = 'battle';
  startRound(state);
  state.banner = map.name;
  state.bannerT = 2.2;
}

export const tileAt = (state, x, y) => (inBoard(x, y) ? state.grid[y][x] : 'W');
export const terrainAt = (state, x, y) => TERRAIN[tileAt(state, x, y)];
export const unitAt = (state, x, y) => state.units.find((u) => u.alive && u.x === x && u.y === y) || null;
export const byId = (state, id) => state.units.find((u) => u.id === id) || null;
export const activeUnit = (state) => byId(state, state.activeId);
export const heroesAlive = (state) => state.units.filter((u) => u.alive && u.side === 'hero');
export const enemiesAlive = (state) => state.units.filter((u) => u.alive && u.side === 'enemy');

function log(state, text, kind = '') {
  state.log.push(text);
  if (state.log.length > 40) state.log.shift();
  state.lastLogKind = kind;
}

export function startRound(state) {
  state.queue = state.units.filter((u) => u.alive)
    .sort((a, b) => (CLASSES[b.cls].speed - CLASSES[a.cls].speed) || (a.side === b.side ? a.id - b.id : a.side === 'hero' ? -1 : 1))
    .map((u) => u.id);
  state.turnPos = -1;
  advanceTurn(state);
}

export function advanceTurn(state) {
  if (checkEnd(state)) return;
  for (;;) {
    state.turnPos++;
    if (state.turnPos >= state.queue.length) {
      state.round++;
      log(state, `— Round ${state.round} —`);
      startRound(state);
      return;
    }
    const u = byId(state, state.queue[state.turnPos]);
    if (!u || !u.alive) continue;
    beginTurn(state, u);
    return;
  }
}

function beginTurn(state, u) {
  state.activeId = u.id;
  state.action = 'move';
  state.stats.turns++;
  u.movedFrom = null;
  u.status.guard = 0;
  u.status.overwatch = 0;
  for (const k of Object.keys(u.cooldowns)) if (u.cooldowns[k] > 0) u.cooldowns[k]--;
  // Damage over time ticks at the start of the victim's own turn.
  for (const [kind, label] of [['burn', 'burning'], ['poison', 'poison']]) {
    if (u.status[kind] > 0) {
      u.status[kind]--;
      hurt(state, u, 3, label, null, true);
      if (!u.alive) { log(state, `${u.name} succumbs to ${label}.`, 'bad'); advanceTurn(state); return; }
    }
  }
  for (const k of ['bless', 'weaken', 'slow', 'smoke']) if (u.status[k] > 0) u.status[k]--;
  if (u.status.stun > 0) {
    u.status.stun = 0;
    u.ap = 0;
    log(state, `${u.name} is stunned and loses the turn!`, 'bad');
    state.aiT = 0.7;
    state.message = `${u.name} is stunned.`;
    return;
  }
  u.ap = 2;
  state.cursor = { x: u.x, y: u.y };
  state.hover = { x: u.x, y: u.y };
  state.aiT = u.side === 'enemy' ? 0.65 : 0;
  state.message = u.side === 'hero'
    ? `${u.name}'s turn — 2 AP. Move, strike, use an ability, or hold.`
    : `${u.name} acts…`;
}

export function endTurn(state) {
  const u = activeUnit(state);
  if (!u) return;
  if (u.alive && tileAt(state, u.x, u.y) === 'S' && state.shrineUsedRound !== state.round) {
    state.shrineUsedRound = state.round;
    u.hp = Math.min(u.maxHp, u.hp + 4);
    for (const a of state.units) if (a.alive && a.side === u.side) a.status.bless = Math.max(a.status.bless, 2);
    addFx(state, 'ring', u.x, u.y, '#f2c94c');
    log(state, `${u.name} kindles the ember shrine: +4 HP, party blessed!`, 'good');
  }
  u.ap = 0;
  advanceTurn(state);
}

function checkEnd(state) {
  if (state.mode !== 'battle') return true;
  if (enemiesAlive(state).length === 0) {
    state.mode = 'victory';
    state.banner = state.mapIndex >= MAPS.length - 1 ? 'THE ASHEN COMPANY FALLS' : 'VICTORY';
    state.bannerT = 99;
    state.message = 'Victory — the field is yours.';
    log(state, 'All enemies defeated!', 'good');
    return true;
  }
  if (heroesAlive(state).length === 0) {
    state.mode = 'defeat';
    state.banner = 'THE EMBERLINE BREAKS';
    state.message = 'Defeat — retry the battle with a new plan.';
    state.bannerT = 99;
    return true;
  }
  return false;
}

export function starsFor(state) {
  const heroes = state.units.filter((u) => u.side === 'hero');
  const alive = heroes.filter((u) => u.alive).length;
  const hpFrac = heroes.reduce((s, u) => s + Math.max(0, u.hp), 0) / heroes.reduce((s, u) => s + u.maxHp, 0);
  return 1 + (alive === heroes.length ? 1 : 0) + (hpFrac > 0.55 && state.round <= 7 ? 1 : 0);
}

// ---- movement -------------------------------------------------------------
export function movePoints(u) {
  return Math.max(1, CLASSES[u.cls].move - (u.status.slow > 0 ? 2 : 0));
}

/** Dijkstra over terrain costs. Allies can be passed through, enemies block. */
export function reachable(state, u) {
  const budget = movePoints(u);
  const best = new Map([[key(u.x, u.y), { x: u.x, y: u.y, cost: 0, path: [] }]]);
  const frontier = [{ x: u.x, y: u.y, cost: 0, path: [] }];
  while (frontier.length) {
    frontier.sort((a, b) => a.cost - b.cost);
    const cur = frontier.shift();
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const x = cur.x + dx, y = cur.y + dy;
      if (!inBoard(x, y)) continue;
      const t = terrainAt(state, x, y);
      if (t.cost > 90) continue;
      const occ = unitAt(state, x, y);
      if (occ && occ.side !== u.side) continue;
      const cost = cur.cost + t.cost;
      if (cost > budget) continue;
      const k = key(x, y);
      if (best.has(k) && best.get(k).cost <= cost) continue;
      const node = { x, y, cost, path: [...cur.path, { x, y }] };
      best.set(k, node);
      frontier.push(node);
    }
  }
  for (const [k, node] of [...best]) {
    const occ = unitAt(state, node.x, node.y);
    if (occ && occ.id !== u.id) best.delete(k); // may pass through allies, never stop on them
  }
  return best;
}

export function doMove(state, u, x, y) {
  const reach = reachable(state, u);
  const node = reach.get(key(x, y));
  if (!node || u.ap < 1) return false;
  u.movedFrom = { x: u.x, y: u.y, ap: u.ap };
  u.facing = x >= u.x ? 1 : -1;
  u.x = x; u.y = y;
  u.ap--;
  addFx(state, 'trail', x, y, CLASSES[u.cls].color);
  log(state, `${u.name} moves to ${terrainAt(state, x, y).name.toLowerCase()} (${node.cost} move).`);
  triggerOverwatch(state, u);
  afterAction(state, u);
  return true;
}

export function undoMove(state, u) {
  if (!u.movedFrom || unitAt(state, u.movedFrom.x, u.movedFrom.y)) return false;
  u.x = u.movedFrom.x; u.y = u.movedFrom.y; u.ap = u.movedFrom.ap; u.movedFrom = null;
  log(state, `${u.name} takes the move back.`);
  return true;
}

// ---- combat ---------------------------------------------------------------
export function hasLineOfSight(state, a, b) {
  // Bresenham between tile centres; pinewood and ruins block sight (endpoints do not).
  let x = a.x, y = a.y;
  const dx = Math.abs(b.x - a.x), dy = Math.abs(b.y - a.y);
  const sx = a.x < b.x ? 1 : -1, sy = a.y < b.y ? 1 : -1;
  let err = dx - dy;
  for (let guard = 0; guard < 40; guard++) {
    if (x === b.x && y === b.y) return true;
    const e2 = 2 * err;
    if (e2 > -dy) { err -= dy; x += sx; }
    if (e2 < dx) { err += dx; y += sy; }
    if ((x !== b.x || y !== b.y) && (tileAt(state, x, y) === 'F' || tileAt(state, x, y) === 'R')) return false;
  }
  return true;
}

export function isFlanked(state, attacker, target) {
  // An ally of the attacker standing on the far side of the target pins it.
  return state.units.some((u) => u.alive && u.side === attacker.side && u.id !== attacker.id
    && dist(u, target) === 1
    && Math.sign(u.x - target.x) === -Math.sign(attacker.x - target.x)
    && Math.sign(u.y - target.y) === -Math.sign(attacker.y - target.y)
    && (u.x !== target.x || attacker.x !== target.x || u.y !== target.y || attacker.y !== target.y));
}

export function attackRange(state, u) {
  const [lo, hi] = CLASSES[u.cls].range;
  return [lo, hi + (tileAt(state, u.x, u.y) === 'H' && hi > 1 ? 1 : 0)];
}

export function canAttack(state, u, target, from = u) {
  if (!target || !target.alive || target.side === u.side) return false;
  const [lo, hi] = attackRange(state, { ...u, x: from.x, y: from.y });
  const d = Math.abs(from.x - target.x) + Math.abs(from.y - target.y);
  if (d < lo || d > hi) return false;
  if (d > 1 && !hasLineOfSight(state, from, target)) return false;
  return true;
}

/** The preview the player reads before committing: hit %, damage band, crit, and why. */
export function previewAttack(state, u, target, opts = {}) {
  const c = CLASSES[u.cls];
  const d = dist(u, target);
  const reasons = [];
  let hit = c.hit + (opts.hitMod || 0);
  if (u.status.bless > 0) { hit += 15; reasons.push('+15 blessed'); }
  if (u.status.weaken > 0) { hit -= 25; reasons.push('−25 hexed'); }
  if (u.status.slow > 0) { hit -= 15; reasons.push('−15 slowed'); }
  if (tileAt(state, u.x, u.y) === 'H' && d > 1) { hit += 12; reasons.push('+12 high ground'); }
  const cover = d > 1 && !opts.ignoreCover ? terrainAt(state, target.x, target.y).cover : 0;
  if (cover) { hit -= cover; reasons.push(`−${cover} ${terrainAt(state, target.x, target.y).name.toLowerCase()} cover`); }
  if (target.status.smoke > 0) { hit -= 30; reasons.push('−30 smoke veil'); }
  if (target.status.guard > 0) { hit -= 10; reasons.push('−10 guarding'); }
  const flank = d === 1 && isFlanked(state, u, target);
  if (flank) { hit += 15; reasons.push('+15 flanking'); }
  if (d >= 4) { hit -= (d - 3) * 5; reasons.push(`−${(d - 3) * 5} long shot`); }
  hit = Math.max(5, Math.min(98, hit));
  let crit = c.crit + (flank ? 25 : 0) + (u.status.ambush > 0 ? 35 : 0);
  const armor = CLASSES[target.cls].armor + (target.status.guard > 0 ? 2 : 0);
  const bonus = (u.status.bless > 0 ? 2 : 0) + (flank ? 2 : 0) - (u.status.weaken > 0 ? 2 : 0) + (opts.dmgMod || 0);
  const dmgLo = Math.max(1, c.dmg[0] + bonus - armor);
  const dmgHi = Math.max(1, c.dmg[1] + bonus - armor);
  return { hit, crit: Math.min(90, crit), dmgLo, dmgHi, flank, cover, reasons,
    expected: (hit / 100) * (dmgLo + dmgHi) / 2, lethal: dmgLo >= target.hp + target.shield };
}

function addFx(state, kind, x, y, color, extra = {}) {
  state.fx.push({ kind, x, y, color, t: 0, life: kind === 'shot' ? 0.32 : 0.7, ...extra });
}
function floater(state, x, y, text, color) {
  state.floaters.push({ x, y, text, color, t: 0 });
}

export function hurt(state, target, amount, label, source, silent = false) {
  let left = amount;
  if (target.shield > 0) {
    const absorbed = Math.min(target.shield, left);
    target.shield -= absorbed;
    left -= absorbed;
    if (absorbed > 0 && !silent) floater(state, target.x, target.y, `shield −${absorbed}`, '#9fd0ff');
  }
  target.hp -= left;
  target.flash = 0.35;
  if (left > 0) floater(state, target.x, target.y, `−${left}`, '#ff6b5e');
  if (source && source.side === 'hero') state.stats.damage += left;
  if (target.hp <= 0 && target.alive) {
    target.hp = 0;
    target.alive = false;
    target.ap = 0;
    addFx(state, 'burst', target.x, target.y, CLASSES[target.cls].color);
    floater(state, target.x, target.y, 'FALLEN', '#ffd166');
    if (target.side === 'enemy') state.stats.kills++;
    log(state, `${target.name} falls!`, target.side === 'enemy' ? 'good' : 'bad');
  }
  return left;
}

function resolveHit(state, u, target, opts = {}) {
  const p = previewAttack(state, u, target, opts);
  state.stats.shots += u.side === 'hero' ? 1 : 0;
  addFx(state, 'shot', u.x, u.y, CLASSES[u.cls].color, { x2: target.x, y2: target.y });
  const roll = state.rng() * 100;
  if (roll > p.hit) {
    floater(state, target.x, target.y, 'MISS', '#cfd6e4');
    log(state, `${u.name} misses ${target.name} (${p.hit}% to hit${p.reasons.length ? ', ' + p.reasons.join(', ') : ''}).`);
    return { hit: false, preview: p };
  }
  state.stats.hits += u.side === 'hero' ? 1 : 0;
  const crit = state.rng() * 100 < p.crit;
  let dmg = p.dmgLo + Math.floor(state.rng() * (p.dmgHi - p.dmgLo + 1));
  if (crit) { dmg = Math.round(dmg * 1.6); floater(state, target.x, target.y - 0.4, 'CRIT!', '#ffd166'); }
  const dealt = hurt(state, target, dmg, 'attack', u);
  log(state, `${u.name} ${crit ? 'crits' : 'hits'} ${target.name} for ${dealt}${p.flank ? ' (flanking)' : ''}.`,
    u.side === 'hero' ? 'good' : 'bad');
  return { hit: true, crit, dmg: dealt, preview: p };
}

export function doAttack(state, u, target) {
  if (u.ap < 1 || !canAttack(state, u, target)) return false;
  u.ap--;
  u.facing = target.x >= u.x ? 1 : -1;
  u.movedFrom = null;
  resolveHit(state, u, target);
  u.status.ambush = 0;
  afterAction(state, u);
  return true;
}

function triggerOverwatch(state, mover) {
  for (const w of state.units) {
    if (!mover.alive) return;
    if (!w.alive || w.side === mover.side || w.status.overwatch <= 0) continue;
    if (canAttack(state, w, mover)) {
      w.status.overwatch = 0;
      log(state, `${w.name}'s overwatch fires!`, w.side === 'hero' ? 'good' : 'bad');
      resolveHit(state, w, mover, { hitMod: -10 });
    }
  }
}

export function doDefend(state, u) {
  if (u.ap < 1) return false;
  u.status.guard = 1;
  u.shield += 3;
  log(state, `${u.name} guards: +3 shield, harder to hit.`);
  endTurn(state);
  return true;
}

export function doOverwatch(state, u) {
  if (u.ap < 1) return false;
  u.status.overwatch = 1;
  log(state, `${u.name} watches the field — will fire on the first foe who moves in range.`);
  endTurn(state);
  return true;
}

// ---- abilities --------------------------------------------------------------
export function abilityReady(u, id) {
  return (u.cooldowns[id] || 0) <= 0 && u.ap >= 1;
}

export function abilityTargets(state, u, id) {
  const a = ABILITIES[id];
  const tiles = [];
  if (a.target === 'self') return [{ x: u.x, y: u.y }];
  for (let y = 0; y < ROWS; y++) for (let x = 0; x < COLS; x++) {
    const d = Math.abs(x - u.x) + Math.abs(y - u.y);
    if (d > a.range) continue;
    const t = unitAt(state, x, y);
    if (a.target === 'enemy' && (!t || t.side === u.side)) continue;
    if (a.target === 'ally' && (!t || t.side !== u.side)) continue;
    if (a.target === 'tile' && id === 'dash' && (t || terrainAt(state, x, y).cost > 90)) continue;
    if (d > 1 && a.target !== 'tile' && !hasLineOfSight(state, u, { x, y })) continue;
    tiles.push({ x, y });
  }
  return tiles;
}

export function doAbility(state, u, id, tx, ty) {
  if (!abilityReady(u, id)) return false;
  const valid = abilityTargets(state, u, id).some((t) => t.x === tx && t.y === ty);
  if (!valid) return false;
  const a = ABILITIES[id];
  u.ap--;
  u.cooldowns[id] = a.cd + 1;
  u.movedFrom = null;
  u.facing = tx >= u.x ? 1 : -1;
  const target = unitAt(state, tx, ty);
  const foesIn = (cx, cy, r) => state.units.filter((v) => v.alive && v.side !== u.side && Math.abs(v.x - cx) + Math.abs(v.y - cy) <= r);
  switch (id) {
    case 'bash': {
      const r = resolveHit(state, u, target, { hitMod: 5, dmgMod: -1 });
      if (r.hit && target.alive) {
        const dx = Math.sign(target.x - u.x), dy = Math.sign(target.y - u.y);
        const nx = target.x + dx, ny = target.y + dy;
        if (inBoard(nx, ny) && !unitAt(state, nx, ny) && terrainAt(state, nx, ny).cost < 90) { target.x = nx; target.y = ny; }
        if (state.rng() < 0.65) { target.status.stun = 1; floater(state, target.x, target.y, 'STUNNED', '#ffd166'); }
      }
      break;
    }
    case 'bulwark': case 'smoke': case 'rally': {
      const allies = state.units.filter((v) => v.alive && v.side === u.side && (id === 'rally' ? true : dist(v, u) <= 1));
      for (const v of allies) {
        if (id === 'bulwark') v.shield += 7;
        if (id === 'smoke') v.status.smoke = 2;
        if (id === 'rally') { v.hp = Math.min(v.maxHp, v.hp + 5); v.shield += 5; }
        addFx(state, 'ring', v.x, v.y, CLASSES[u.cls].color);
      }
      log(state, `${u.name} uses ${a.name} on ${allies.length} ${allies.length === 1 ? 'ally' : 'allies'}.`);
      break;
    }
    case 'pierce': {
      const dx = Math.sign(tx - u.x), dy = Math.sign(ty - u.y);
      const stepX = Math.abs(tx - u.x) >= Math.abs(ty - u.y) ? dx : 0;
      const stepY = stepX === 0 ? dy : 0;
      addFx(state, 'shot', u.x, u.y, '#b7f0c0', { x2: u.x + stepX * 5, y2: u.y + stepY * 5 });
      let hits = 0;
      for (let i = 1; i <= 5; i++) {
        const v = unitAt(state, u.x + stepX * i, u.y + stepY * i);
        if (v && v.side !== u.side) { resolveHit(state, u, v, { ignoreCover: true }); hits++; }
      }
      log(state, `${u.name}'s Piercing Shot threads ${hits} ${hits === 1 ? 'foe' : 'foes'}.`);
      break;
    }
    case 'volley': case 'fireball': {
      addFx(state, 'blast', tx, ty, id === 'fireball' ? '#f2762e' : '#b7f0c0');
      const victims = foesIn(tx, ty, 1);
      for (const v of victims) {
        const r = resolveHit(state, u, v, id === 'volley' ? { dmgMod: -3 } : { dmgMod: 1 });
        if (id === 'fireball' && r.hit && v.alive) { v.status.burn = 2; floater(state, v.x, v.y, 'BURNING', '#f2762e'); }
      }
      if (!victims.length) log(state, `${u.name}'s ${a.name} scorches empty ground.`);
      break;
    }
    case 'frost': {
      const r = resolveHit(state, u, target, { dmgMod: -1 });
      if (r.hit && target.alive) { target.status.slow = 2; floater(state, target.x, target.y, 'SLOWED', '#9fd0ff'); }
      break;
    }
    case 'venom': {
      const r = resolveHit(state, u, target, { dmgMod: -1 });
      if (r.hit && target.alive) { target.status.poison = 2; floater(state, target.x, target.y, 'POISONED', '#9ab84a'); }
      break;
    }
    case 'hex': {
      target.status.weaken = 2;
      addFx(state, 'ring', target.x, target.y, '#b07fe8');
      floater(state, target.x, target.y, 'HEXED', '#b07fe8');
      log(state, `${u.name} hexes ${target.name}: −25% to hit, −2 damage.`);
      break;
    }
    case 'lunge': resolveHit(state, u, target, { hitMod: 15 }); break;
    case 'cleave': {
      resolveHit(state, u, target);
      for (const v of foesIn(u.x, u.y, 1)) if (v.id !== target.id) hurt(state, v, 5, 'cleave', u);
      log(state, `${u.name}'s cleave splashes everyone beside it.`);
      break;
    }
    case 'heal': {
      target.hp = Math.min(target.maxHp, target.hp + 12);
      target.status.poison = 0; target.status.burn = 0; target.status.weaken = 0;
      addFx(state, 'ring', target.x, target.y, '#f2c94c');
      floater(state, target.x, target.y, '+12', '#8be28b');
      log(state, `${u.name} mends ${target.name} for 12 and cleanses them.`, 'good');
      break;
    }
    case 'bless': {
      target.status.bless = 2; target.shield += 4;
      addFx(state, 'ring', target.x, target.y, '#f2c94c');
      floater(state, target.x, target.y, 'BLESSED', '#f2c94c');
      log(state, `${u.name} blesses ${target.name}.`, 'good');
      break;
    }
    case 'dash': {
      addFx(state, 'burst', u.x, u.y, '#b07fe8');
      u.x = tx; u.y = ty;
      u.status.ambush = 1;
      addFx(state, 'burst', tx, ty, '#b07fe8');
      log(state, `${u.name} shadow-dashes behind the line. Next strike ambushes.`);
      triggerOverwatch(state, u);
      break;
    }
    default: return false;
  }
  afterAction(state, u);
  return true;
}

function afterAction(state, u) {
  if (checkEnd(state)) return;
  if (u.alive && u.ap <= 0 && state.activeId === u.id) {
    state.aiT = Math.max(state.aiT, 0.45);
    state.pendingEnd = u.id;
  }
}

// ---- enemy AI -----------------------------------------------------------------
function positionScore(state, u, x, y) {
  let s = 0;
  const t = terrainAt(state, x, y);
  s += t.cover * 0.08;
  if (tileAt(state, x, y) === 'H') s += 1.2;
  if (tileAt(state, x, y) === 'S') s += 2;
  const foes = state.units.filter((v) => v.alive && v.side !== u.side);
  const nearest = Math.min(...foes.map((v) => Math.abs(v.x - x) + Math.abs(v.y - y)));
  const ranged = CLASSES[u.cls].range[1] > 1;
  s += ranged ? -Math.abs(nearest - 3) * 0.7 : -nearest * 0.55;
  // Standing in a hero's overwatch lane or next to Bram is a bad day.
  for (const v of foes) if (v.status.overwatch > 0 && canAttack(state, v, { ...u, x, y })) s -= 3;
  return s;
}

/** One AI step: move, attack, use an ability, or end. Called on a timer by main. */
export function aiStep(state) {
  const u = activeUnit(state);
  if (!u || u.side !== 'enemy' || state.mode !== 'battle') return;
  if (u.ap <= 0) { endTurn(state); return; }
  const foes = heroesAlive(state);
  if (!foes.length) { endTurn(state); return; }

  // Captain rallies a hurt company; hexer hexes the most dangerous unhexed hero.
  for (const id of CLASSES[u.cls].abilities) {
    if (!abilityReady(u, id)) continue;
    if (id === 'rally') {
      const hurtAllies = state.units.filter((v) => v.alive && v.side === 'enemy' && v.hp < v.maxHp - 4);
      if (hurtAllies.length >= 2) { doAbility(state, u, id, u.x, u.y); return; }
    }
    if (id === 'hex') {
      const targets = abilityTargets(state, u, id)
        .map((t) => unitAt(state, t.x, t.y)).filter((v) => v && v.status.weaken === 0)
        .sort((a, b) => CLASSES[b.cls].dmg[1] - CLASSES[a.cls].dmg[1]);
      if (targets.length && state.rng() < 0.8) { doAbility(state, u, id, targets[0].x, targets[0].y); return; }
    }
  }

  // Best attack from here, right now?
  const attacksHere = foes.filter((v) => canAttack(state, u, v))
    .map((v) => ({ v, p: previewAttack(state, u, v) }))
    .sort((a, b) => (b.p.expected + (b.p.lethal ? 20 : 0)) - (a.p.expected + (a.p.lethal ? 20 : 0)));
  const bestHere = attacksHere[0];

  if (u.ap >= 2) {
    // Consider every reachable tile: score = best shot from there + position.
    let best = null;
    for (const node of reachable(state, u).values()) {
      const ghost = { ...u, x: node.x, y: node.y };
      let shot = 0;
      for (const v of foes) {
        if (canAttack(state, u, v, ghost)) {
          const p = previewAttack(state, ghost, v);
          shot = Math.max(shot, p.expected + (p.lethal ? 20 : 0) + (v.hp <= 8 ? 3 : 0));
        }
      }
      const total = shot * 1.6 + positionScore(state, u, node.x, node.y) - node.cost * 0.05;
      if (!best || total > best.total) best = { ...node, total, shot };
    }
    const stayTotal = (bestHere ? bestHere.p.expected * 1.6 : 0) + positionScore(state, u, u.x, u.y);
    if (best && (best.x !== u.x || best.y !== u.y) && best.total > stayTotal + 0.4) {
      doMove(state, u, best.x, best.y);
      return;
    }
  }
  if (bestHere) {
    // Spend a ready damage ability when it clearly beats a plain hit.
    for (const id of CLASSES[u.cls].abilities) {
      if (!abilityReady(u, id) || id === 'rally' || id === 'hex') continue;
      const targets = abilityTargets(state, u, id);
      const t = targets.find((tt) => tt.x === bestHere.v.x && tt.y === bestHere.v.y);
      if (t && state.rng() < 0.75) { doAbility(state, u, id, t.x, t.y); return; }
    }
    doAttack(state, u, bestHere.v);
    return;
  }
  if (u.ap >= 1) {
    // No shot: advance to the best reachable tile, else guard.
    let best = null;
    for (const node of reachable(state, u).values()) {
      const total = positionScore(state, u, node.x, node.y);
      if (!best || total > best.total) best = { ...node, total };
    }
    if (best && (best.x !== u.x || best.y !== u.y) && best.total > positionScore(state, u, u.x, u.y) + 0.3) {
      doMove(state, u, best.x, best.y);
      return;
    }
    if (CLASSES[u.cls].range[1] > 1 && u.ap === 2) { doOverwatch(state, u); return; }
    doDefend(state, u);
  }
}
