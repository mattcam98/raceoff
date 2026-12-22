# RaceOff

Tiny karts, giant kitchen. A party kart racer for the living room: the race
runs on the TV, and up to four players at a time drive with their phones, out of
up to eight in the room. Computer racers fill the grid to eight. No app, no accounts: scan the QR code on the
TV or type the four-letter room code.

Six tracks across two cups, each a household surface at kart scale: a kitchen
table, a study desk, a bathroom floor round a full tub, the garden sandpit, the
playroom carpet and the garage at night. Drifting with spark boosts, item
boxes, shortcuts, ramps and jumps, moving hazards, split screen or a shared
table-top camera, Grand Prix points, a podium, and a Hall of Fame of track
records.

## Run it

```sh
docker compose up -d --build
```

There is nothing to configure first: no `.env`, no environment variables.
Everything is set from RaceOff's own **Settings** page (below).

Open `http://<server>:3300` on the TV (a laptop plugged into one works well),
press **Start a room**, then **Click for sound** and **Full screen** (or F).
Players open the address shown in the lobby on their phones, or scan the QR
code, pick a name, a character and a kart, and press **Ready**. The first
player to join is the host: their phone also has the race settings and the
**Start** button, and can remove players. The TV can do all of that with a mouse
too.

With more than four players, four race and the rest wait on the bench, playing as
[giants](#the-giants-hand) meanwhile. Everyone on the bench is in the next race or
cup; every phone and the TV show who that is. A phone that drops out mid-race is
driven by a computer until it is back (a race like that sets no records).

Without Docker (Node 22 or later):

```sh
npm install
npm run build
npm start          # http://localhost:3300
```

For development, `npm run dev` runs the server on 3300 and the web app with hot
reload on 5174. Open the TV at `http://localhost:5174/tv`; phones on the same
network use the address the lobby shows (the machine's network address, not
localhost).

### Settings

Open **Settings** from the home page (`/settings`). The first time, it asks for
a one-time setup code, which proves the server is yours before anyone can set
the password. The code is printed in the server's log on every start until a
password is set:

```sh
docker logs raceoff 2>&1 | grep setup
```

After that the page is behind the password, and every change applies the moment
it is saved, with no restart:

| Setting | Default | What it does |
|---|---|---|
| Phones join at | wherever the TV is | The address in the lobby and its QR code, e.g. `https://race.example.com`. By default, the address the TV was opened with. |
| Network | none | Reverse proxies in front of RaceOff: none, one (Nginx Proxy Manager, Caddy, Traefik), or Cloudflare in front of one. Rate limits are per phone, so this must match; the page says how your own request arrived. |
| New rooms start with | Grand Prix, 100cc, 8 racers, 3 laps | The race setup a new lobby opens on. |
| Rooms | close 30 min after the TV leaves | Also lists the rooms open now, with who is in them, and can close one. |
| Hall of Fame | | Take a name off the board, or wipe it. |
| Password and devices | | Change the password (signs every other device out), how long a sign-in lasts, and the devices signed in. |
| Activity | | Sign-ins, failed attempts and changes. |

Settings, records and open rooms are kept in `/data` (the `raceoff-data`
volume): `admin.json` (settings, the password's scrypt hash, sign-ins),
`records.json` and `rooms.json`.

**Lost the password?** Run
`docker compose exec raceoff node apps/server/dist/index.js reset-admin-password`,
then `docker compose restart raceoff`, and set a new one with the setup code the
restart prints.

The port is set in `docker-compose.yml` (`3300:3300`); change the left number to
publish it elsewhere.

**Behind a reverse proxy**, forward to port 3300 with WebSocket support enabled:
RaceOff uses WebSockets only, never long-polling, to keep steering latency low.
Then set **Network** in Settings to match.

Phones work over plain `http://` on the local network, but browsers only allow
tilt steering and keeping the screen awake on a secure (`https://`) address.
Serve RaceOff over HTTPS (a reverse proxy with a certificate) to have those.

## Playing

**On the phone.** Either way up. The left thumb steers: put it down anywhere
on the left side and a stick appears under it; slide left or right. Past full
lock the stick follows the thumb, so turning back answers at once. Under ⚙ you
can switch to tilt (tap the left side to recentre) or two big arrows you can
slide between. The right thumb has, on its natural arc:

- **DRIFT**, the big button under the resting thumb: hold it while turning to
  hop into a power slide. The drift keeps your speed and turns tighter than
  the tyres can grip; steer into the bend to tighten it, out of it to widen
  it, or hands off to hold a steady arc. Sparks build from blue to orange to
  purple, fastest while you lean into the bend (any real lean counts, not only
  full lock); let go for a speed boost that grows with them, purple by far the
  longest. Tap it in mid-air off a ramp for a trick and a boost on landing.
- **ITEM**, up and in from DRIFT: use what you are holding. Flick down off it
  (or hold **BRAKE** at the same time) to throw it backwards.
- **BRAKE**: slow down, and reverse when stopped.

Held sideways, the place and lap are in the top bar; held upright, they fill the
top half and both thumbs work along the bottom. The kart accelerates on its
own; turn that off under ⚙ for a GAS button (holding DRIFT accelerates too).
Tap DRIFT just as GO appears for a rocket start: the nearer GO, the longer the
boost (too early and you stall). Tuck in right behind another kart for a moment
and its slipstream slings you past. Android phones buzz on hits, items and
laps, and once, twice, three times as the drift sparks turn blue, orange and
purple, so you can feel when to let go.

New to it? Answer **Yes, help me** on the kart picker: it turns on the two assists
below and shows how to steer, drift and use items. Steering can be chosen there too.

Two assists under ⚙, each per player: **Drift by itself** slides on its own
when you hold a hard turn and cashes in when you straighten up, and **Smart
steering** steers you back when you are about to leave the road. Both stop the
sparks at orange: purple is for drifting by hand.

**On the keyboard.** For a quick game without phones, add up to two keyboard
players in the lobby: W A S D, Space to drift, E for items; and the arrow
keys, Right Shift to drift, Enter for items. On the TV, Esc or P pauses,
M mutes and F is full screen. The pause menu also has this TV's volumes, camera
motion (reduced leaves out the shake, zoom and swoops) and picture quality.

**Developer panel.** F5 on the TV shows frame times and draw counts, each phone's
delay, and controls for the light, the karts' handling, the computers and the race
itself (slow motion, single steps, any item). Changes last until the page is
reloaded, and a race they touched sets no records. Ctrl+R still reloads.

### Items

| Item | What it does |
|---|---|
| Bouncy Ball | Fires straight and bounces off walls up to five times. |
| Triple Balls | Three balls circle you, blocking hits, until fired one by one. |
| Seeker Bee | Follows the track and homes in on the racer one place ahead. |
| Oil Slick | Dropped behind: whoever drives through it spins. |
| Pop Bomb | Lobbed ahead (or dropped behind); bursts and flips everyone nearby. |
| Paper Jet | Flies to the leader and explodes on them. |
| Bubble | Absorbs one hit; lasts ten seconds. |
| Nitro / Triple Nitro | A burst of speed that also cuts through rough ground. |
| Sugar Rush | Faster and untouchable for a few seconds; bump others aside. |
| Toy Rocket | Takes the wheel and blasts you up the track. |

What a box gives depends on your place: the leader mostly gets defence, the
back of the field the big catch-up items. **Frantic** gives everyone the
back-of-the-field odds; **Off** removes items.

### Modes and options

- **Grand Prix**: a cup of three tracks. Points per place are 15, 12, 10, 8,
  6, 4, 2, 1; the cup leader starts each race at the back. Top three get the
  podium.
- **One race**: any track, or a surprise.
- **Speed** 50cc, 100cc or 150cc; **Laps** 1 to 5.
- Under **More**: **Racers** 1 to 8; **Computers** easy, normal or hard (they
  ease off when far ahead of the players and push when far behind); **Items**
  normal, frantic or off; and the two below.
- **Screen**: *Split* gives each player their own chase camera (side by side
  for two, quarters for three or four, with a live overview in the spare
  quarter). *Shared* is one table-top camera that keeps everyone in shot,
  each with a name tag, like the old miniature racers.
- **Giant's Hand**: on or off (below).

### The Giant's Hand

Finished first? You are not done. Anyone in the room who is not racing (they
have finished, or they joined after the start) becomes **the giant**: their
phone shows the racers still going, and a giant hand in their colour reaches
into the race on the TV.

| Move | Charges | What it does |
|---|---|---|
| 🧈 Butter | 1 | Dropped in a racer's lane, ahead of them: drive over it and spin. |
| 🍬 Gobstopper | 2 | Dropped where they are heading. A red ring marks the spot as it falls: get out of it or flip. |
| 👉 Flick | 1 | A friendly flick forward: a burst of speed. Help someone catch up. |

A giant holds up to three charges and gets one back every 3.5 seconds. A racer
who has just been picked is safe from giants for a few seconds, and their phone
warns them what is coming. Finished racers are left alone. The computers try to
dodge too.

When every human is home, the race runs on while the computers finish (up to 30
seconds, counted down on the TV and the giants' phones), so the giants get to
play: where the computers finish still counts for Grand Prix points. Each giant's
view on the TV follows the racer they last picked. The host can finish the race
early from their phone. Turn the Giant's Hand off in the lobby for straight
races, which end a few seconds after the last human finishes, as before.

### Records

Every race reports the players' times to the server. Track records (fastest
three-lap race at 100cc or faster, and best lap at any length) and a table of
cups, wins and podiums by name are kept in `DATA_DIR/records.json` and shown in
the lobby under **Records** and at `/records`.

## How it is built

See [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md). In short: TypeScript
throughout, npm workspaces, a small Express + Socket.IO server that keeps rooms
and relays messages, and a React + three.js web app. The race itself is a pure
simulation in `packages/game` that runs on the TV at a fixed 60 steps a second.
Karts, drivers, items, barriers and the main props are modelled by Blender
scripts ([art/README.md](art/README.md)); the rest of each room, every sound and
every tune is generated in code.

```sh
npm test              # simulation and server tests, including full computer races on every track
npm run typecheck
npm run pack:models   # after rebuilding a Blender model: makes it quicker to download
npm run e2e           # builds, then plays it in a real browser: a TV and up to four phones (e2e/)
npx tsx scripts/trackmap.ts garage out.png   # a track's compiled map with a computer race traced over it
npx tsx scripts/balance.ts                   # how fair the karts and characters are, over thousands of races (about a minute)
```

The browser tests start the built server on a free port with a throwaway data
folder and drive it with the installed Microsoft Edge, drawing on the graphics
card. CI uses Playwright's Chromium and draws in software; `E2E_SOFTWARE=1`
does the same drawing locally. One file: `npx playwright test -c e2e split`
(it runs whatever was last built).

### Pictures and measurements

`npm run shoot` builds the game, opens the TV in Edge on the real graphics
card, has the computer drive the players to the moment asked for, and saves a
picture with a `.json` beside it: the graphics card, draw calls, triangles,
textures, shader programs, the smallest text on the TV and anything on it that
overlaps (`tvText`), and frame times (median, 95th and 99th percentile)
over five seconds of running with the frame rate uncapped.

```sh
npm run shoot                                                  # one player, ten seconds into Breakfast Bend
npm run shoot -- --track garage --humans 4 --at 25 --out shots/garage-4p.png
npm run shoot -- --humans 4 --throttle 4                       # also timed with the processor four times slower
npm run shoot -- --mode podium --track bath --measure 0        # only the picture
npm run shoot -- --phone --size 390x844                        # the player's phone, held upright
```

`--mode` is `race`, `lobby`, `intro`, `results`, `standings` or `podium`;
`--camera shared` is the table-top view; `--help` lists the rest. The same
options and `--seed` give the same race and the same moment, so two pictures
can be compared before and after a change. `npx tsx scripts/shoot.ts …` skips
the build, and `--url http://localhost:5174` uses a running `npm run dev`.
`frameMs` is from one frame to the next, `cpuMs` the part of it spent in the
game's own code. Time things with nothing else running: `machineBusyPercent`
says how busy the whole processor was, and much above 20 the times are not to
be trusted, the slowed-down ones least of all.

`npm run loadtest` starts a server and fills ten rooms with phones sending 60
inputs a second each, and reports how many reached their TV and how long the
relay took (`--rooms`, `--phones`, `--rate`, `--seconds`).

Every push runs the type check, unit tests, build, `npm audit` and the browser
tests on GitHub (`.github/workflows/ci.yml`).
