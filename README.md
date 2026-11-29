[![make.fun · best-two-player-fighting-game-20261129-1200](https://make.fun/badge/best-two-player-fighting-game-20261129-1200.svg)](https://make.fun/bounty/best-two-player-fighting-game-20261129-1200?utm_source=github&utm_medium=readme&utm_campaign=best-two-player-fighting-game-20261129-1200)
[![rank](https://make.fun/badge/best-two-player-fighting-game-20261129-1200/Vallneedmoney/pusaka-fighting-entry/rank.svg)](https://make.fun/bounty/best-two-player-fighting-game-20261129-1200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-two-player-fighting-game-20261129-1200)
[![reward](https://make.fun/badge/best-two-player-fighting-game-20261129-1200/Vallneedmoney/pusaka-fighting-entry/reward.svg)](https://make.fun/bounty/best-two-player-fighting-game-20261129-1200?utm_source=github&utm_medium=readme&utm_campaign=best-two-player-fighting-game-20261129-1200)

# PUSAKA — Duel Pendekar Nusantara

**4 fighters, 48 moves, 3 stages, 3 modes, best-of-3 rounds** — a complete two-player fighting game in the browser, built for the make.fun bounty "Make the best two-player fighting game".

Four Indonesian martial-arts masters duel in a complete 2P fighter: distinct reach and recovery on every move, a Semangat super meter, counter-hits and punish windows, hitstop and KO slow-mo — all drawn and sounded from scratch, no external files.

## How to play

Serve the `game/` folder with any static server and open `index.html` in desktop Chrome:

```
node serve.ts
```

or `python3 -m http.server 8080 --directory game`. No network requests, no build step.

Pick a mode on the title screen (mouse click or Enter), pick your fighter, and fight. First to 2 rounds wins the match; a 60-second timer ends a round on health.

## Controls

| | Player 1 | Player 2 |
|---|---|---|
| Move | A / D | ← / → |
| Jump | W | ↑ |
| Block (hold) | S | ↓ |
| Light / Medium / Heavy | F / G / H | J / K / L |
| Special | T | U |
| Super (needs full Semangat) | Y | I |
| Throw (light+medium) | F+G | J+K |
| Dash | double-tap A / D | double-tap ← / → |

Menus: mouse click, Enter to confirm, Esc pause / back. `P` pause, `M` mute, `R` rematch on the end screen. Inputs are buffered 6 frames so they come out when you mean them.

## Systems

- **Fighters:** Raka (Silat striker, fast), Sinta (Keris duelist, longest reach, projectile), Bima (Kujang grappler, command grab, hardest hits), Dewi (Barong guardian, counter stance, armoured rush) — 12 moves each, 48 total.
- **Semangat meter (0–100):** +8 on a hit dealt, +5 on a hit taken, +3 on a blocked hit. A full meter fires your fighter's super.
- **Hitstop:** 3f light / 5f medium / 7f heavy / 10f super — the action freezes on connect.
- **Blockstun + chip:** 8–14f by move weight, 10% chip damage, a visible guard pose and blue flash.
- **Counter-hit:** hitting during the opponent's startup deals ×1.25 damage with extra hitstop and a COUNTER popup.
- **Rounds:** best-of-3, 60s timer, timeout goes to higher health, KO slow-mo with a winner pose and round pips.
- **Modes:** Versus (local 2P, one keyboard), Arcade vs CPU (ladder of all 4 fighters, 3 difficulties), Training (free dummy, live move list + frame data, meter refill, reset key).
- **Stages:** Borobudur Dawn, Jakarta Rooftop Rain, Bali Temple Dusk — two parallax layers each, fighters always read clearly.
- **Sound:** WebAudio-synthesized only — gamelan-style pentatonic plucks, hit thumps, block clinks, super sweeps. Zero audio files.

## Layout

```
main.ts            hands the entry in (Node 22, stdlib only)
serve.ts           tiny static server for local play (:8080)
vendor/            makefun-game.ts (kit copy, unchanged)
game/index.html    canvas 1280x720, loads ./src/main.js
game/src/          config, random, fighters, moves, combat, input,
                   ai, stages, audio, render, world, shots, main
screenshots/       1-clash.jpg (cover), 2-ko.jpg, 3-select.jpg, 4-training.jpg
```

Every fighter, stage, sound and move is original work drawn and synthesized in code — no copied characters, art, music or levels.
