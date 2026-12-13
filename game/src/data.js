// Emberline Tactics — all tuning data: terrain, unit classes, abilities and the three maps.
// Original names, art direction and numbers; no library, no assets, everything drawn in code.

export const COLS = 12;
export const ROWS = 9;
export const TILE = 62;
export const BOARD_X = 26;
export const BOARD_Y = 86;

export const TERRAIN = {
  '.': { name: 'Meadow', cost: 1, cover: 0, hitMod: 0, desc: 'Open ground. No cover.' },
  F: { name: 'Pinewood', cost: 2, cover: 25, hitMod: 0, desc: 'Costs 2 to enter. +25% cover vs ranged, blocks sight.' },
  H: { name: 'High ground', cost: 2, cover: 0, hitMod: 12, desc: 'Costs 2 to enter. +12% to hit and +1 range from here.' },
  W: { name: 'River', cost: 99, cover: 0, hitMod: 0, desc: 'Impassable water. Bridges and fords cross it.' },
  R: { name: 'Ruin', cost: 1, cover: 35, hitMod: 0, desc: 'Broken walls. +35% cover vs ranged, blocks sight.' },
  S: { name: 'Ember shrine', cost: 1, cover: 10, hitMod: 0, desc: 'End a turn here: heal 4 and bless the whole party.' },
  '=': { name: 'Bridge', cost: 1, cover: 0, hitMod: 0, desc: 'A plank bridge over the river.' },
};

export const ABILITIES = {
  bash:    { name: 'Shield Bash', icon: '◈', range: 1, cd: 2, target: 'enemy', desc: 'Melee hit, knock back 1 tile, 65% stun (loses next turn).' },
  bulwark: { name: 'Bulwark', icon: '⬢', range: 0, cd: 3, target: 'self', desc: 'Shield self + adjacent allies for 7. Draws enemy fire.' },
  pierce:  { name: 'Piercing Shot', icon: '➶', range: 5, cd: 2, target: 'tile', desc: 'Arrow through a whole line: hits every enemy in it, ignores cover.' },
  volley:  { name: 'Arrow Volley', icon: '✦', range: 4, cd: 3, target: 'tile', desc: 'Rain arrows on a 3×3 area for 65% damage.' },
  fireball:{ name: 'Fireball', icon: '✹', range: 4, cd: 2, target: 'tile', desc: '3×3 blast, heavy damage, sets survivors Burning (3/turn).' },
  frost:   { name: 'Frost Lance', icon: '❄', range: 3, cd: 2, target: 'enemy', desc: 'Damage + Slow: −2 move, −15% to hit for 2 rounds.' },
  heal:    { name: 'Dawn Mend', icon: '✚', range: 3, cd: 1, target: 'ally', desc: 'Heal an ally 12 and cleanse poison, burn and hex.' },
  bless:   { name: 'Ember Blessing', icon: '☀', range: 3, cd: 3, target: 'ally', desc: '+15% to hit, +2 damage, shield 4, for 2 rounds.' },
  dash:    { name: 'Shadow Dash', icon: '☾', range: 3, cd: 2, target: 'tile', desc: 'Vanish to an empty tile. Next attack is an ambush: +35% crit.' },
  smoke:   { name: 'Smoke Veil', icon: '≈', range: 0, cd: 3, target: 'self', desc: 'Self + adjacent allies: enemies suffer −30% to hit them.' },
  cleave:  { name: 'Cleave', icon: '⚔', range: 1, cd: 2, target: 'enemy', desc: 'Hits the target and every hero beside the brute.' },
  venom:   { name: 'Venom Spit', icon: '☣', range: 3, cd: 2, target: 'enemy', desc: 'Damage and Poison (3/turn for 2 rounds).' },
  hex:     { name: 'Withering Hex', icon: '♆', range: 4, cd: 2, target: 'enemy', desc: 'Weakens: −25% to hit, −2 damage for 2 rounds.' },
  rally:   { name: 'Ashen Rally', icon: '♜', range: 0, cd: 3, target: 'self', desc: 'Heal and shield every ally of the Captain for 5.' },
  lunge:   { name: 'Lunge', icon: '➤', range: 2, cd: 2, target: 'enemy', desc: 'Strike from 2 tiles away with +15% to hit.' },
};

export const CLASSES = {
  vanguard: { title: 'Vanguard', hp: 34, move: 4, range: [1, 1], dmg: [7, 10], hit: 88, armor: 3, speed: 6, crit: 10,
    color: '#4f8ff7', dark: '#274b8f', weapon: 'sword & tower shield', abilities: ['bash', 'bulwark'],
    blurb: 'Front line. Bash stuns, Bulwark shields the party.' },
  ranger: { title: 'Ranger', hp: 23, move: 5, range: [2, 4], dmg: [7, 10], hit: 85, armor: 1, speed: 9, crit: 20,
    color: '#58c472', dark: '#2c6b3e', weapon: 'longbow', abilities: ['pierce', 'volley'],
    blurb: 'Long range. Pierces lines, volleys clusters. Dead zone up close.' },
  pyre: { title: 'Pyromancer', hp: 21, move: 4, range: [1, 3], dmg: [7, 10], hit: 82, armor: 0, speed: 7, crit: 15,
    color: '#f2762e', dark: '#8f3d14', weapon: 'ember staff', abilities: ['fireball', 'frost'],
    blurb: 'Area fire and frost control. Fragile — keep her covered.' },
  cleric: { title: 'Dawn Cleric', hp: 25, move: 4, range: [1, 2], dmg: [4, 7], hit: 84, armor: 1, speed: 8, crit: 10,
    color: '#f2c94c', dark: '#8f6f14', weapon: 'dawn mace', abilities: ['heal', 'bless'],
    blurb: 'Heals, cleanses and blesses. A blessed hero rarely misses.' },
  rogue: { title: 'Rogue', hp: 24, move: 6, range: [1, 1], dmg: [7, 10], hit: 90, armor: 1, speed: 11, crit: 25,
    color: '#b07fe8', dark: '#5d3a8f', weapon: 'twin daggers', abilities: ['dash', 'smoke'],
    blurb: 'Fastest on the field. Flanking hits crit hard; dash behind lines.' },
  brute: { title: 'Ash Brute', hp: 30, move: 3, range: [1, 1], dmg: [7, 10], hit: 80, armor: 2, speed: 4, crit: 10,
    color: '#c0392b', dark: '#6e1f16', weapon: 'maul', abilities: ['cleave'],
    blurb: 'Slow wall of muscle. Do not stand beside it in a group.' },
  skirmisher: { title: 'Skirmisher', hp: 18, move: 6, range: [1, 1], dmg: [5, 8], hit: 86, armor: 1, speed: 10, crit: 20,
    color: '#d35450', dark: '#7a2a28', weapon: 'curved blade', abilities: ['lunge'],
    blurb: 'Fast flanker. Hunts your back line.' },
  spitter: { title: 'Venom Spitter', hp: 16, move: 4, range: [2, 3], dmg: [4, 7], hit: 82, armor: 0, speed: 7, crit: 10,
    color: '#9ab84a', dark: '#55682a', weapon: 'venom sac', abilities: ['venom'],
    blurb: 'Poisons from range. Cleanse it or kill it fast.' },
  hexer: { title: 'Hexer', hp: 17, move: 4, range: [2, 4], dmg: [5, 8], hit: 84, armor: 0, speed: 8, crit: 12,
    color: '#8e5bb5', dark: '#4c2f66', weapon: 'hex rod', abilities: ['hex'],
    blurb: 'Withers your best hitter. Priority target.' },
  captain: { title: 'Captain Vex', hp: 40, move: 4, range: [1, 2], dmg: [7, 10], hit: 88, armor: 3, speed: 9, crit: 20,
    color: '#e8e3d8', dark: '#5a5348', weapon: 'ashen greatsword', abilities: ['rally', 'cleave'],
    blurb: 'Boss of the Ashen Company. Rallies his troops — burst him down.' },
};

export const HEROES = [
  { cls: 'vanguard', name: 'Bram' },
  { cls: 'ranger', name: 'Wren' },
  { cls: 'pyre', name: 'Ilya' },
  { cls: 'cleric', name: 'Noor' },
  { cls: 'rogue', name: 'Sable' },
];

// Terrain rows are 12 wide, 9 tall. Heroes enter from the west, the Ashen Company holds the east.
export const MAPS = [
  {
    name: 'I · The Pinewood Ford',
    objective: 'Defeat the Ashen patrol. Use the pines for cover, the hill for range.',
    grid: [
      '....FF....H.',
      '..F....R....',
      '....WW...F..',
      '.H..WW..FF..',
      '....==....R.',
      '..F.WW..S...',
      '....WW...F..',
      '.R..WW.H....',
      '....FF....H.',
    ],
    heroes: [[1, 4], [0, 2], [0, 6], [1, 6], [1, 2]],
    enemies: [
      ['brute', 9, 4], ['skirmisher', 10, 2], ['spitter', 10, 6],
      ['hexer', 11, 4], ['skirmisher', 9, 7],
    ],
  },
  {
    name: 'II · Ruins of the Ember Shrine',
    objective: 'Break the shrine guard. End a turn on the shrine to bless the party.',
    grid: [
      '.FF..R...FF.',
      '....R..H....',
      '..H....RR.F.',
      '.R..FF......',
      '....F.SS.R..',
      '......FF....',
      '.F.RR....H..',
      '....H..R....',
      '.FF....R..F.',
    ],
    heroes: [[1, 4], [0, 3], [0, 5], [1, 6], [1, 2]],
    enemies: [
      ['brute', 9, 4], ['brute', 10, 6], ['hexer', 11, 3], ['spitter', 11, 5],
      ['skirmisher', 10, 1], ['skirmisher', 10, 7],
    ],
  },
  {
    name: 'III · Captain Vex at Ashen Gate',
    objective: 'Slay Captain Vex and his company. He rallies — focus fire, flank, stun.',
    grid: [
      '..F...W..R..',
      '.H....W.F...',
      '....F.W...H.',
      '.R....=..R..',
      '......=S....',
      '.F....=..F..',
      '....F.W.R...',
      '.H....W...H.',
      '..F...W..F..',
    ],
    heroes: [[1, 4], [0, 2], [0, 6], [1, 7], [1, 1]],
    enemies: [
      ['captain', 9, 4], ['brute', 8, 3], ['brute', 8, 5], ['hexer', 11, 2],
      ['spitter', 11, 6], ['skirmisher', 10, 1],
    ],
  },
];
