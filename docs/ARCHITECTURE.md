# Architecture

```
 phones ──┐  inputs (30/s)                      ┌── packages/game ─────────────┐
          ├── WebSocket ── server ── WebSocket ─┤ the race: tracks, karts,     │
 TV ──────┘  status, dashboards     (relay +    │ items, AI. Pure, fixed-step,  │
                                     rooms +    │ no DOM: runs on the TV and in │
                                     records)   │ the tests.                    │
                                                └───────────────────────────────┘
```

## Who runs what

The **TV runs the race.** Rendering a 3D race for four players is the TV's job
anyway, so it also owns the simulation: inputs arrive, the race steps, the
screen draws. Nothing about the race is streamed back and forth, which keeps
it smooth even on a busy network.

The **server is a switchboard** (`apps/server`). It keeps each room's roster
(names, picked characters and karts, ready flags), the race settings and who
the host phone is; it relays phone inputs to the TV as they arrive, and passes
the TV's race status and per-player dashboards back out. It also keeps the
records file and the server's own settings (`admin.ts`): there is no config
file, everything is changed on the `/settings` page and read live. A room
expires a while after its TV leaves (30 minutes unless changed in Settings).

**Phones** (`apps/web/src/phone`) show the kart picker, the controller and the
results. The controller keeps its state in refs and sends the steering angle,
a button bitmask and an item-press counter 30 times a second (and on every
change). An item press is any increase of the counter, so a dropped packet can
never eat one.

Once a second each phone also sends a ping that the TV answers, so what is measured
is the way an input really goes: phone, server, TV and back. The phone warns when it
is slow and reports it with its next ping; `director.network()` gives every phone's
round trip, input rate and time since its last input as a plain object.

Taps made offline are dropped, except the latest pick, name and ready state. A
menu command says which phase and race it was tapped in, and the TV ignores one
from a phase that is over, so a double tap of Next cannot skip the standings.

A start before everyone is ready first counts down five seconds, which the host can
cancel, and ends early once everybody is ready.

## Seats and the bench

A room holds eight players; four have a kart. A player's `slot` says which: 0 to
3 race next (and it is their screen quarter, colour and P-number), 4 to 7 are on
the bench. That one number is all there is: the server deals slots out in
`Room.arrange`, everybody gets them in the room view, and so every phone and the
TV can show who races next. The director gives karts to slots 0 to 3 and nobody
else; the bench play as giants.

- **Turns.** When a cup or a single race reaches its results, the players who
  waited longest take the first seats, and of those who have just raced, the ones
  with fewest races stay. The bench is never more than four, so nobody sits out
  twice running. A newcomer starts level with whoever has raced least. Within a
  cup nobody is rotated out, so its points mean something.
- **Empty seats.** Joining takes a free race seat, or else the bench. If a racer
  leaves, the first on the bench gets their seat from the next race, mid-cup too
  (on no points).
- **Phones that have gone.** A phone keeps its seat when it drops. After a minute
  away, in the lobby, it gives a race seat up to someone on the bench, and in a
  full room its place to a newcomer.
- **Leaving.** A player can leave at any time, and the host's phone (or the TV's
  lobby) can remove one. Their kart is driven home by a computer, which keeps the
  character and the points for the rest of the cup under an id of its own.

A phone that goes quiet mid-race (its heartbeat is 120 ms) goes neutral after half
a second and is driven by a computer after three, until its next input. A race a
computer drove any part of counts for cup points but not for the Hall of Fame,
nor does a cup with such a race in it.

## The simulation (`packages/game`)

- **Tracks** (`track/types.ts`, `tracks/*.ts`) are written as a closed loop of
  control points plus shortcuts, ramps, pads, zones, props and hazards, with
  positions along the road given in control-point units. `track/build.ts`
  compiles a track into:
  - paths resampled every metre, with a racing line relaxed toward minimum
    curvature for the computers;
  - a half-metre **grid** of surface, ground height, and *progress*: the
    distance along the main road, painted onto the ground. Shortcuts carry their
    own progress mapped onto the main road's, so a kart's place in the race is
    one lookup, wherever it is. Cells behind a wall are flagged, so a kart
    shoved through one is caught;
  - **colliders** (wall capsules along road edges, prop circles and boxes) in a
    spatial hash. Walls open automatically where another road meets them.
- **Karts** (`kart.ts`) are arcade physics on that grid: a heading, a forward
  speed that closes on top speed, and sideways slip that grip removes. Ordinary
  steering softens as speed builds, so the stick's travel covers the bends
  a track actually has instead of a few pixels of it. A drift
  always turns into the bend, on an arc the steering trims between wide and
  well past full lock, eased so it never jerks; every kart drifts much alike,
  handling mostly changes ordinary steering. It keeps its momentum (grip
  redirects the slide into the nose rather than scrubbing it off) and the
  body's swing into the corner is a pose that eases in and out, so the kart goes
  where it points. Charge builds at full rate for any real lean into the bend
  (a switch, not a slider, as in Mario Kart) into a boost. Steering from keys
  and arrow buttons is eased in; analog steering is passed through almost as
  is. Walls and ledges scrub speed by how square-on the hit was, so a graze
  costs almost nothing. The optional automatic drift lives here too. The
  kart leaves the ground only when gravity could not hold it there, which is
  what makes a ramp's lip a launch. `docs/HANDLING.md` has the research and
  measurements behind these numbers.
- **The race** (`race.ts`) steps everything: inputs, karts, items in flight,
  drops, hazards, kart-against-kart bumps (karts closing in slowly only rub; a
  real bump shoves apart, costs a little speed and turns glancing noses away,
  then a short cooldown; a moving or boosting kart is heavier), slipstreams, the graded rocket start, smart steering, item boxes
  (drawn by the gap to the leader more than by place), progress, laps and
  places, falls and the lift back onto the track. Its unwrapped distance is the
  ranking. Everything worth a sound or an effect goes onto `events`.
- **Computers** (`ai.ts`) follow the racing line with their own wandering lane,
  slow for bends they cannot take flat, drift long bends (letting go when the
  drift would carry them off the inside), steer around danger and toward item
  boxes, take shortcuts only if the way in is clear, time stompers, back out of
  trouble, and use items at someone. Rubber-banding keeps the pack near the
  players.

The race is deterministic for a given seed. `race.test.ts` runs full
eight-computer races on every track and checks they all finish, close together,
without anyone spending long behind a wall.

## The TV (`apps/web/src/tv`, `apps/web/src/game3d`)

- `director.ts` runs the show: the game loop (fixed 60 Hz steps, rendering
  interpolated between them), the order of races in a cup, who drives which
  kart, and turning race events into sounds, particle effects, phone buzzes and
  dashboards. React draws the menus around it.
- `view.ts` owns one WebGL renderer for the whole session and draws one camera
  or up to four viewports into a single HDR buffer; the sun's shadow map is
  drawn once a frame, fitted to the table as the sun sees it, and shared.
  Cameras: chase (one per player: it trails the slide in a drift, leans toward
  the inside, banks a little, dips on landings and widens on boosts; it comes in
  past any solid prop between it and the kart, watches a fall from the edge
  rather than diving after it, leaves out karts right in front of its lens, and
  rises to look over a wall rather than sit in it; with reduced motion it holds
  still: no shake, roll, zoom or speed blur),
  shared table-top (`sharedView.ts`: as close as keeps every player inside an
  ellipse on the screen, so the corners stay free for their numbers, and where
  each name tag goes), the intro (a crane round the whole table, then a swoop down
  behind the grid), and a cinematic orbit for the lobby's demo race, results and
  podium.
- `post.ts` runs the picture after the scene: depth of field per viewport (the
  far room melts away, the miniature look), bloom for anything brighter than
  white (sparks, flames, lamps, windows), speed blur at the edges on boosts,
  vignette and a per-theme grade, which also does the Neutral tone mapping and
  sRGB output and dithers after them. Every shader a race can need is compiled
  while the track is built, not mid-race.
- If the browser takes the WebGL context away, the view says so (`onLost`), the
  race holds under a "Bringing the picture back" notice, and carries on when it is back.
  A closed room gives its context back at once: a browser only keeps so many.
- `tv/hud.ts` is the race's numbers, plain DOM over the canvas. Each player's
  messages go through one queue (`banners.ts`): one at a time, the urgent first,
  old news dropped. On the TV 1em is the smallest text, 26 px at 1080 lines, and
  everything is sized from it (`styles/tv.css`); `e2e/text.spec.ts` checks that
  on every screen, and that nothing in a race lies on top of anything else.
- `lib/options.ts` keeps this TV's own options on the device (picture, camera
  motion, volumes, mute); the pause menu and keys set them, the view and the
  sound follow them.
- `quality.ts` decides how good the picture is (no WebGL, so it is tested on its
  own). Levels are budgets of real drawn pixels plus effects, and a slow machine
  walks down them: resolution first, then depth of field, multisampling and
  shadow size, and moving shadows last. A steady 24 to 48 Hz pace could be the
  display's or a struggling machine's, so it is tried one level down and put back
  if nothing got quicker. Quality comes back only at the start of a race, a level
  at a time while the frames keep up, and a level that keeps failing is tried
  less and less often. `options.set({ quality })` (`lib/options.ts`, kept on the
  device) picks auto, low, medium, high or ultra; `view.quality` says what is on.
- For measuring in a browser, `window.__RACEOFF_DIAG__()` reports the last
  frame's draw calls and triangles, frame-time percentiles, shader compiles,
  buffer size, quality and the human karts. `?quality=low|medium|high|ultra&pr=` (or the
  `raceoff:quality` storage key) pins the quality; the `raceoff:test` storage
  key exposes the dev handle in production, so browser tests can switch on
  `director.autopilot`.
- Materials are physically based. `env.ts` bakes a stand-in of each theme's
  room (walls, floor, a bright window where the sun is) into an environment
  map, so paint, ceramic and chrome reflect the room they are in.
  `surface.ts` turns painted textures into relief and roughness maps.
- `world.ts` builds a track's scenery from its compiled form: asphalt road,
  raised kerbs, instanced walls, ramps, glossy puddles, props, hazards and the
  start gantry whose lights count down. `rooms.ts` builds the room round it,
  with the window placed where the theme's sun is, so its light shafts and the
  shadows agree; `themes.ts` furnishes each room. Everything static is merged
  by `kit.bake`, plain finishes sharing meshes through vertex colours, so a
  whole room draws in a few dozen calls.
- Karts (`kartModel.ts`) are animated by `kartAnim.ts`: spring suspension,
  steering, the driver leaning into corners, celebrating, dizzy after a hit.
  Props are in `props.ts` and one `prop*.ts` module per room.
- Karts, drivers, items, barriers and the main props come from Blender scripts
  (`art/blender/`, loaded by `models.ts`; a model that fails to load leaves a
  stand-in made in code). A test holds the whole set under 12 MB to download.
- Everything else is generated in code: rooms and furniture, their textures
  (`textures.ts`, `prop*Tex.ts`), sound effects and engine notes
  (`audio/sound.ts`) and tunes (`audio/music.ts`, nine of them written as chord
  charts and melodies). Backdrop furniture is built inside `scenery()`, which
  halves its detail.

**The developer panel** (F5, `tv/dev/`) is fetched the first time it is opened. `tuning.ts` changes each kart's
`params` and the game's shared tables in place, and puts them back exactly; the director's `dev` object holds the
clock (speed, single steps) and marks a race as touched, which keeps it out of the records.

**The arena** (`/arena`, `apps/web/src/arena` and `packages/game/src/arena.ts`) is a prototype beside the game, not
part of it: see `ARENA.md`.

## The Giant's Hand

Players who are not racing (finished, or joined late) reach into the race from
their phones. The phone sends a move (`p:giant`: a kind and a kart index); the
server checks its shape and passes it to the TV stamped with the sender. The
director decides whether that player is a giant now and has the charges, and
`Race.giant` whether the target can be picked (racing, on the track, not picked
in the last few seconds). Butter and gobstoppers become `race.giants`: a spot on
the road ahead of the target, in their lane, that lands after a fixed fall, so
the ring on the road is fair warning; a flick is a boost at once. Charges and
the list of targets reach the giant's phone in its dashboard (`Hud.giant`), and
a racer's dashboard carries `incoming` while something is falling for them.

## Security

| Who | Proves it with | Can do |
|---|---|---|
| TV | A 256-bit key returned when the room is made, kept in that browser | Everything in its room |
| Player | A token issued on joining, kept on that phone | Drive and pick for that one player, and leave; the host phone also changes settings, moves between races and removes players |
| Administrator | A session from signing in to `/settings` with the password (scrypt-hashed); the very first password needs the one-time setup code from the server log | Change settings, close rooms, edit the Hall of Fame |
| Anyone | Nothing | Make a room, join one with its code, read the records |

Keys and tokens are stored hashed. Every message from a phone or the TV is
parsed with a zod schema, with a bound on every list and string, before it is
used; messages are at most 16 KB and each socket has a message budget; making
rooms, looking codes up, joining, connecting and password guesses are
rate-limited per address. A room no TV has opened closes after two minutes, so
made-up rooms cannot keep the server full. A throw in a socket handler is
logged, never left to stop the server. Pages refuse to be framed by other sites
(`frame-ancestors 'none'`). A saved file that cannot be read is moved aside as
`<name>.bad-<time>` and the server starts afresh (the administrator file
excepted: the server will not start without it, rather than offer a new setup
code).

The TV runs the race, so it is the authority on race results, and the Hall of
Fame believes it within limits: one report for each race the TV has said was
under way, only for the names of the players in the room when it began, and no
lap under ten seconds. That stops a casual forgery, not a determined one:
whoever holds a room's key can run a race of their own with any times above
those floors.
