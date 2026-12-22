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

## Developer panel and arena page
- F5 panel (`apps/web/src/tv/dev/`): speed, phones, picture, driving, computers, race. Checked in a browser during a real race: changed top speed takes hold at once, a quarter speed moves the race 0.52 s in 2 s, F5 closes it again. Races it touched send no records (tested).
- Arena prototype playable at `/arena`; what it showed and what only people can answer is in `ARENA.md`.
- All four browser tests pass. Run together while five other jobs used the computer, two ran out of time; one at a time they took 26 and 29 s. Run them together again on a quiet computer.
- `PLAYTEST.md` lists what needs real devices and people.

## Effects and items merged
- Drift, boost, hits, shield, Sugar Rush, item boxes and all items redone from Blender models and flat paint shapes; nothing glows by adding light. Reduced motion reaches them all, and the blink after a hit is 2.5 a second (was 7; above 3 is unsafe for some people).
- Four views on Breakfast Bend at 12 s: 704 draws, 1.13 million triangles (busier moments reached 950 to 1,070 draws in the agent's runs). Shader programs 104 to 49, all built on the first frame there.
- 192 tests pass. Old shield mesh in `kartModel.ts`, `tex.glow` and `tex.puddle` go once the kart work is in.

## Balance merged
- Bodies won 21.7 / 8.2 / 7.6% of starts (Racer / Buggy / Monster) before, 12.6 / 12.2 / 12.7% after, over 3,888 races each. Checked again after merging on a seed not used before, 486 races: 12.8 / 12.4 / 12.3%, each within 1.6. Details in `HANDLING.md`.
- Easy computers could never finish Garage at 50cc; fixed, with a test.
- Comebacks measured and left alone: a 3 s mistake on lap 1 costs about one place among people.
- Not even yet: Mochi and Ember win about 15 to 16%, Duckie 9%; the front grid slot 17%, the back 9%.

## Karts and drivers merged
- All three karts and all eight drivers are Blender models now.
- Detail follows size on screen, so a quarter-screen view uses lighter models: the heaviest four-view capture went from 1.76 to 1.00 million triangles, another from 1.46 to 1.34. Draws 462 and 665. (Races differ from run to run, so these are not the same moment.)
- Podium: the camera now shows the winners' faces (it was behind them), second and third stand on the side their labels are, and the blocks match the art bible.
- Still to do: models are 14 MB, all loaded before the first race (the bible allows 12).
