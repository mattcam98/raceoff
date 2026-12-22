# Last Crumb: the one-screen arena, a prototype

Open `/arena` on the TV's address. Nothing links to it, and the main game does not know it exists.

## The idea
Up to eight karts on a round biscuit that breaks away from the edge inwards. The last kart on it wins. If several
are left after 60 seconds, the one nearest the jam in the middle wins. One camera sees the whole table and never
moves, so nobody is ever off the screen, which is the weakness of the race's shared camera.

## Playing it
- Player 1: W A S D and Space to drift. Player 2: arrow keys and Right Shift. Gamepads 1 to 4 work the same way.
- **T** swaps between two kinds of steering: *push where you want to go*, and the race's left and right.
- **Enter** starts a new round. Karts and players are set at the bottom.

## What is built
- Rules: `packages/game/src/arena.ts`, tested in `arena.test.ts`. The karts drive with the race's own physics.
- Picture and page: `apps/web/src/arena/`, loaded only on that address.
- Measuring: `npx tsx scripts/arena-stats.ts [rounds]`.

## What was measured (computers only, 100 rounds each)

| Karts | Middle length of a round | Shared wins |
|---|---|---|
| 2 | 46 s | 0% |
| 3 | 38 s | 0% |
| 4 | 38 s | 0% |
| 6 | 48 s | 0% |
| 8 | 60 s | 0% |

- With eight karts most rounds run to the time limit, and the first kart is out after about 7 seconds. That is up to
  53 seconds of watching for whoever goes first.
- With eight karts the Buggy wins 15%, the Racer 13% and the Truck 10% of rounds each; even would be 13%.
- Pushing where you want to go: a kart facing the wrong way has come right round after about 2 seconds.
- At 1080p a kart is 46 pixels wide at the far edge and 64 at the near edge. The whole picture takes about 360 draws.

## Not known yet: needs people
1. Is it fun after ten rounds, or only the first?
2. Which steering do people pick without being told? The phone would need a stick for *push where you want to go*.
3. Can eight people find their own kart from the sofa?
4. Is being out for up to 50 seconds acceptable? If not: shorter rounds, or let those who are out be the Giant.

## Before it could join the main game
Phones as controllers, a place in the lobby and in the cup's points, sound and effects, reduced motion, quality
levels, and the art bible's look for the table. None of it is started, on purpose: play it first.
