# Progress journal

Newest last. One line per verified step; what is left is at the end.

## Baseline (dabbeb0)
- 103 tests pass, types clean, build succeeds.
- One 1080p view on an RTX 5090: 300-400 draw calls, 630-890 thousand triangles.

## Visual slice
- Art bible written (`ART_BIBLE.md`).
- Asset forge written (`art/blender/forge.py`): sculpt, reduce, bake and export in about 20 s per asset.
- Racer body, two wheels and Zip modelled and checked in Blender renders. Not in the game yet.
- Slice in the game: Racer, Zip and sugar barriers from Blender, one draw per driver, three detail levels. Light, road and camera reworked on Breakfast Bend.
- Captures at 1080p, same track, before and after: one view 608 thousand triangles to about 400-530 thousand; four views 1.35 million triangles, 981 draws (budget 700, so still over).

## First four work streams merged
- Rendering and sound: quality adapts in 8 levels, lost graphics context recovers, reduced motion, volume controls.
- Multiplayer: a computer takes over a silent phone after 3 s, seats and bench for 8 people, start countdown, stale taps ignored, round-trip readout, first-time help.
- Packages: 6 known problems to 0. Browser tests (`npm run e2e`), screenshots (`npm run shoot`), load test, GitHub workflow (never run on GitHub yet).
- Fixed while combining them: pages answered 500 under a dotted folder; the pause before a screen takes taps ran slow on a slow TV; the rate-limit test could fail on a busy computer.
- Reference boards in `docs/art/`.
- Arena prototype rules (`packages/game/src/arena.ts`), measured with `scripts/arena-stats.ts`.
