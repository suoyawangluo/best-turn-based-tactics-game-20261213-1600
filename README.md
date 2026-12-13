# best-turn-based-tactics-game-20261213-1600

[![make.fun · best-turn-based-tactics-game-20261213-1600](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600?utm_source=github&utm_medium=readme&utm_campaign=best-turn-based-tactics-game-20261213-1600)
[![rank](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600/suoyawangluo/best-turn-based-tactics-game-20261213-1600/rank.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-turn-based-tactics-game-20261213-1600)
[![reward](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600/suoyawangluo/best-turn-based-tactics-game-20261213-1600/reward.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600?utm_source=github&utm_medium=readme&utm_campaign=best-turn-based-tactics-game-20261213-1600)

**Emberline Tactics** — a turn-based tactics game in the browser. Command five heroes (Vanguard, Ranger, Pyromancer, Dawn Cleric, Rogue) through a three-battle campaign against the Ashen Company, ending with Captain Vex at the Ashen Gate.

## How it plays

- **Initiative turn order** by speed: heroes and foes interleave, shown in the turn-order strip. Every unit gets **2 AP** — move + strike, two abilities, defend, overwatch, or undo a move.
- **Terrain is the plan**: pinewood (+25% cover, blocks sight), ruins (+35% cover), high ground (+12% to hit, +1 range), rivers that funnel you onto bridges, and an ember shrine that heals and blesses the party if you end a turn on it.
- **Every shot previews itself**: hit %, damage band, crit chance, and the named reasons — cover, flanking, high ground, blessing, hex, smoke, long shot. Misses tell you why.
- **Ten abilities** that combine: shield-bash stuns and knockback, piercing lines, arrow volleys, fireball blasts that set foes burning, frost slows, dawn mends that cleanse, blessings, shadow dashes into ambushes, smoke veils.
- **Statuses** (burn, poison, bless, hex, slow, smoke, guard, overwatch, stun, ambush) tick and show on the units; the enemy AI evaluates every reachable tile for its best shot, cover, high ground and overwatch lanes, hexes your best hitter and rallies when hurt.
- Wounds carry between battles (mending halfway), victories earn up to three stars, and the campaign tracks rounds, kills, accuracy and damage.

## Run it

```sh
node serve.ts
# open http://localhost:8080
```

No build step, no network, no assets: `game/index.html` plus its ES modules, canvas-drawn art and synthesized WebAudio sound. `node main.ts` writes the make.fun dossier to `/output` (or `MAKEFUN_OUTPUT_DIR`).

## Controls

- **Mouse** — hover to preview, click blue tiles to move, red-ringed foes to strike, buttons for abilities
- **WASD / arrows + Enter** — move the cursor and confirm · **Tab** — jump to the next hittable foe
- **1–4** — Move / Attack / ability 1 / ability 2 · **Space** — end turn · **U** — undo move
- **H** — help · **M** — mute · **R** — restart battle

## Layout

- `game/src/data.js` — terrain, classes, abilities and the three maps
- `game/src/engine.js` — rules: initiative, pathfinding, combat previews, abilities, statuses, enemy AI
- `game/src/render.js` — board, terrain, unit silhouettes, overlays, turn order, preview panel, log
- `game/src/main.js` — input and the loop · `game/src/audio.js` — synthesized sound
- `game/src/shots.js` — screenshot staging (`?shot=cover|fireball|boss|victory`)
- `main.ts` — hands `game/` + `screenshots/` in and writes `dossier.json` via `vendor/makefun-game.ts`
