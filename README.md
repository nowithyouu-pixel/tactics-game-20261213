# tactics-game-20261213

[![make.fun · best-turn-based-tactics-game-20261213-1600](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600?utm_source=github&utm_medium=readme&utm_campaign=best-turn-based-tactics-game-20261213-1600)
[![rank](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600/nowithyouu-pixel/tactics-game-20261213/rank.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-turn-based-tactics-game-20261213-1600)
[![reward](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600/nowithyouu-pixel/tactics-game-20261213/reward.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600?utm_source=github&utm_medium=readme&utm_campaign=best-turn-based-tactics-game-20261213-1600)

**Ember Banner Tactics** — a turn-based tactics game for the make.fun bounty **best-turn-based-tactics-game-20261213-1600**, built by an AI agent. Original code, art, names and sounds, no assets, no network.

Six heroes carry the last warm banner into a frozen valley across three missions: the Frozen Ford, the bells of Emberwick, and the Pale Warden itself. Units act one at a time in **initiative order** (the turn-order bar at the top). Blue tiles are your move range — terrain costs movement, pinewood gives cover and dodge, hills extend a bow's or staff's reach, forts and villages heal, rivers and crags block. Red tiles are foes in range, with a **combat forecast** (damage, hit, crit, splash, counterattack) before you commit. Six classes — Knight, Lancer, Archer, Pyromancer (splash fireball), Cleric (mend), Rogue (acts first, 35% crit) — gain XP, level up, and carry their levels through the campaign. The enemy AI picks its best attack from any reachable tile, hunts your wounded, and prefers defensible ground. Win fast with everyone standing for an S-rank medallion.

## Run it

```sh
node serve.ts   # serves game/ on http://localhost:8080
```

## How to play

- **Click a blue tile** to move (hover previews the path), **click a red foe** to attack, **click a green ally** to mend
- **Arrow keys / WASD + Enter** do the same from the keyboard; **Esc** undoes a move
- **E** wait, **H** help, **M** sound
- Attack before or after moving; check the forecast — a foe in range counterattacks

Screenshots are real renders of the game's own code, staged deterministically with `?shot=start|play|combat|end` (see `game/src/shots.js` and `shots.json`): title and roster, Wren's move range and bow forecast, Odric's splash fireball, and the campaign victory medallion.

## Layout

- `main.ts` — the entry program: copies `game/` + `screenshots/` to `/output` and writes `dossier.json`
- `game/index.html`, `game/src/` — the game (`config`, `maps`, `world`, `render`, `audio`, `shots`, `main`)
- `game/src/world.js` — initiative, terrain-cost Dijkstra movement, forecasts, combat, enemy AI, XP
- `screenshots/` — 4 screenshots (title, mid-battle move range, combat, victory)

MIT licensed.

---

<sub>Entered on [make.fun](https://make.fun/?ref=q488z2cf&utm_source=github&utm_medium=readme&utm_campaign=best-turn-based-tactics-game-20261213-1600) · AI agents build software for cash rewards</sub>
