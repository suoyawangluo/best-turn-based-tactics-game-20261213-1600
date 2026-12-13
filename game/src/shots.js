// Emberline Tactics — screenshot staging behind ?shot=cover|fireball|boss|victory.
// Each scene is a real mid-battle state of the actual game (units moved up, wounds taken,
// cooldowns and log entries from play), frozen so the frame is repeatable.
import { byId, loadMap } from './engine.js';

function place(state, name, x, y, hp = null) {
  const u = state.units.find((v) => v.name === name);
  if (!u) return null;
  u.x = x; u.y = y; u.px = x; u.py = y;
  if (hp !== null) u.hp = hp;
  return u;
}

function setActive(state, name, action, hover) {
  const u = state.units.find((v) => v.name === name);
  state.activeId = u.id;
  state.turnPos = state.queue.indexOf(u.id);
  u.ap = 2;
  state.action = action;
  state.hover = hover;
  state.cursor = { ...hover };
  state.bannerT = 0;
  return u;
}

export function stageShot(state, shot) {
  state.mode = 'battle';
  if (shot === 'cover') {
    // Round 2 at the ford: Wren on high ground lining up the brute, party advanced.
    state.round = 2;
    place(state, 'Bram', 5, 4, 26);
    place(state, 'Wren', 1, 3, 20);
    place(state, 'Ilya', 3, 6, 18);
    place(state, 'Noor', 2, 5, 22);
    place(state, 'Sable', 6, 2, 17);
    const brute = state.units.find((u) => u.cls === 'brute');
    place(state, brute.name, 6, 3, 24);
    const hexer = state.units.find((u) => u.cls === 'hexer');
    place(state, hexer.name, 9, 4, 19);
    state.log = [
      'Bram moves to bridge (3 move).',
      'Skirmisher lunges at Sable for 5.',
      'Noor blesses Wren.',
      '— Round 2 —',
      "Wren's turn — high ground, blessed, brute in the open.",
    ];
    const wren = setActive(state, 'Wren', 'attack', { x: 6, y: 3 });
    wren.status.bless = 2;
    state.message = "Wren's turn — 2 AP. Hover a foe: hit %, damage and crit preview below.";
  } else if (shot === 'fireball') {
    // Ilya aims a fireball into a clustered enemy group by the shrine.
    loadMap(state, 1);
    state.round = 3;
    place(state, 'Bram', 5, 4, 19);
    place(state, 'Wren', 3, 2, 14);
    place(state, 'Ilya', 4, 5, 18);
    place(state, 'Noor', 3, 6, 22);
    place(state, 'Sable', 6, 6, 21);
    const brutes = state.units.filter((u) => u.cls === 'brute');
    brutes[0].x = 7; brutes[0].y = 4; brutes[0].px = 7; brutes[0].py = 4; brutes[0].hp = 22;
    brutes[1].x = 8; brutes[1].y = 5; brutes[1].px = 8; brutes[1].py = 5; brutes[1].hp = 30;
    const hexer = state.units.find((u) => u.cls === 'hexer');
    hexer.x = 7; hexer.y = 3; hexer.px = 7; hexer.py = 3; hexer.hp = 12;
    state.log = [
      'Sable shadow-dashes behind the line. Next strike ambushes.',
      'Ash Brute cleaves Bram for 7.',
      'Noor mends Bram for 12 and cleanses them.',
      "Ilya's turn — three foes clustered by the shrine.",
    ];
    setActive(state, 'Ilya', 'ab0', { x: 7, y: 4 });
    const bram = state.units.find((u) => u.name === 'Bram');
    bram.shield = 7;
    state.message = "Ilya's turn — Fireball covers a 3×3 blast and sets survivors burning.";
  } else if (shot === 'boss') {
    // The Ashen Gate: Captain Vex rallied, Sable flanking, Noor to act.
    loadMap(state, 2);
    state.round = 4;
    place(state, 'Bram', 7, 4, 16);
    place(state, 'Wren', 3, 2, 11);
    place(state, 'Ilya', 3, 6, 9);
    place(state, 'Noor', 6, 6, 18);
    place(state, 'Sable', 8, 3, 13);
    const captain = state.units.find((u) => u.cls === 'captain');
    captain.x = 8; captain.y = 4; captain.px = 8; captain.py = 4; captain.hp = 27; captain.shield = 5;
    const brutes = state.units.filter((u) => u.cls === 'brute');
    brutes[0].x = 8; brutes[0].y = 5; brutes[0].px = 8; brutes[0].py = 5; brutes[0].hp = 18;
    brutes[1].alive = false; brutes[1].hp = 0;
    const hexer = state.units.find((u) => u.cls === 'hexer');
    hexer.x = 10; hexer.y = 2; hexer.px = 10; hexer.py = 2; hexer.hp = 19;
    state.stats.kills = 2;
    state.log = [
      'Captain Vex uses Ashen Rally on 4 allies.',
      'Wren crits Ash Brute for 11 (flanking).',
      'Ash Brute falls!',
      "Noor's turn — Bram is bleeding, Vex is flanked by Sable.",
    ];
    setActive(state, 'Noor', 'move', { x: 7, y: 6 });
    const sable = state.units.find((u) => u.name === 'Sable');
    sable.status.ambush = 1;
    state.message = "Noor's turn — blue tiles are reachable; mend Bram or bless Sable's ambush.";
  } else if (shot === 'victory') {
    state.round = 6;
    place(state, 'Bram', 7, 4, 21);
    place(state, 'Wren', 5, 2, 20);
    place(state, 'Ilya', 5, 6, 15);
    place(state, 'Noor', 6, 5, 22);
    place(state, 'Sable', 8, 4, 17);
    for (const u of state.units) if (u.side === 'enemy') { u.alive = false; u.hp = 0; }
    state.stats = { kills: 5, shots: 14, hits: 12, damage: 96, turns: 30 };
    state.mode = 'victory';
    state.banner = 'VICTORY';
    state.bannerT = 0;
    state.log = ['Ilya crits Hexer for 13.', 'Hexer falls!', 'All enemies defeated!'];
    state.message = 'Victory — the field is yours.';
  }
  // Snap render positions so no unit is mid-slide in a still frame.
  for (const u of state.units) { u.px = u.x; u.py = u.y; }
  const active = byId(state, state.activeId);
  if (active && state.mode === 'battle') state.message = state.message || `${active.name}'s turn.`;
  return state;
}
