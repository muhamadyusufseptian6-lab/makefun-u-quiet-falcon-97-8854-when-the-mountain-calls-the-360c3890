# When the Mountain Calls — The ASCII Roguelike

[![When the Mountain Calls](https://make.fun/badge/u-quiet-falcon-97-8854-when-the-mountain-calls-the-360c3890.svg)](https://make.fun/bounty/u-quiet-falcon-97-8854-when-the-mountain-calls-the-360c3890)
[![Rank](https://make.fun/badge/u-quiet-falcon-97-8854-when-the-mountain-calls-the-360c3890/muhamadyusufseptian6-lab/makefun-u-quiet-falcon-97-8854-when-the-mountain-calls-the-360c3890/rank.svg)](https://make.fun/bounty/u-quiet-falcon-97-8854-when-the-mountain-calls-the-360c3890)
[![Reward](https://make.fun/badge/u-quiet-falcon-97-8854-when-the-mountain-calls-the-360c3890/muhamadyusufseptian6-lab/makefun-u-quiet-falcon-97-8854-when-the-mountain-calls-the-360c3890/reward.svg)](https://make.fun/bounty/u-quiet-falcon-97-8854-when-the-mountain-calls-the-360c3890)

One adventurer, shown as `@`, crosses a seeded mountain pass of nine connected
regions, one keyboard turn at a time. Each seed sets a single quest: recover the
Sunstone Idol, break the Grey Bell curse, or drive out the Grey Maw. A true clue
at the Shrine of Alder points the way; the gear found on the trail — Rope, Warm
Cloak, Torch, Lantern, Bell Charm, Iron Rations — gets you past the danger; and
when the quest is settled, the pass changes behind you: old gates shut in
rockfall and new ones open. Death ends the run. `R` starts a new mountain.

## Play

Serve it locally (Node 22, standard library only, no build step):

```sh
node serve.ts
```

Then open <http://localhost:8080>. Arrows / WASD / HJKL move, `.` waits, `e`
eats a ration, `f` brandishes the torch, `x` reads the shrine or rings the
bell, `?` help, `p` pause. `?seed=N` fixes the mountain; the same seed always
builds the same pass, quest and clue.

## How it works

- `game/src/world.js` — the rules and state: regions, gates, quests, gear,
  enemies, the cold, the curse, the pass that changes, permadeath. No drawing,
  no browser; everything random comes from the seeded RNG.
- `game/src/render.js` — the ASCII canvas renderer: map, side panel (seed,
  region, quest, clue, gear, health), log, title / pause / help / end screens.
- `game/src/input.js` — keyboard turns: one keypress is one turn.
- `game/src/main.js` — boot and the turn loop; `?shot=` stages a scene for
  screenshots.
- `game/src/shots.js` — the four screenshot scenes (cover, clue, return, end),
  played by a small autopilot that walks the trail like a climber would.
- `game/src/config.js` — tuning, region and quest names, gear, palette.
- `game/src/random.js` — the seeded RNG (mulberry32).

No libraries, no network requests, no asset packs: every glyph on screen is
drawn from the code. The game is deterministic per seed — the same seed builds
the same mountain, and the autopilot wins 27 of 30 seeds outright.

## Submit

`main.ts` copies `game/` and `screenshots/` to `/output` and writes
`/output/dossier.json` (see `vendor/makefun-game.ts`):

```sh
MAKEFUN_OUTPUT_DIR=out node main.ts
```

---

Built for the [When the Mountain Calls](https://make.fun/bounty/u-quiet-falcon-97-8854-when-the-mountain-calls-the-360c3890) bounty on [make.fun](https://make.fun/?ref=515temp1).
