# RaceOff art bible

Reference boards: [colour](art/board-colour.jpg), [form and material](art/board-form.jpg), [interface](art/board-interface.jpg). Their source is `art/boards.html`.

This is the visual target for every model, texture, light, effect and screen in the game. If something here and something on screen disagree, one of them is a bug.

## The idea in one line

**The toys built their own race track while you were out.**

Everything is real household stuff at real scale, borrowed by collectible toys who take racing far too seriously. The track is not "a road on a table": it is a circuit somebody small has *made*, with straws for railings, biscuits for barriers, string bunting, hand-painted signs and spectators on cotton reels.

That sentence answers most questions. Why is there a lamp post? A toy needed one, so it is a bendy straw with a fairy light. Why is the sign crooked? It was painted by a duck.

## What was wrong before (December 2026)

Measured from 1080p captures of the old game:

| Problem | Seen in | Rule that fixes it |
|---|---|---|
| One amber wash over everything; walls, sugar, floor and paint share a hue | Breakfast Bend | Light: warm key, **cool** fill |
| Road almost black (about 4% grey), the biggest area on screen | all tracks | Value plan: road at 30–40% |
| Karts take about 10% of the screen's width and are spheres and boxes | all tracks | Shape language; closer camera |
| Big empty blurred walls | Breakfast Bend, garage | Three depth layers, always |
| Barriers are the same height, colour and detail as the scenery | Breakfast Bend | Barriers are designed, two-tone and rhythmic |
| Navy and purple glass panels, unrelated to the world | lobby, HUD | UI is printed card and paint |
| Fine noise on every surface | road, sugar, wood | Big shape, then medium, then quiet detail |

## Pillars

1. **Toy, not cartoon.** Surfaces are things you can buy: flocked vinyl, die-cast paint, turned beech, enamel, rubber. Forms are simple and thick, with soft edges at least 2% of the object's size.
2. **Handmade by someone small.** Joints show, tape is used, paint lines are brushed. One handmade detail per object, not five.
3. **Read it at 60 km/h.** From a sofa, in a quarter of a TV: where is the road, where am I, what is about to hit me. Anything that hurts that is cut, however pretty.
4. **Joy in the light.** It is always a good time of day. Even the garage at night is cosy, not grim.

We learn from modern big-budget kart racers: clear silhouettes, saturated heroes on calmer grounds, soft global light, authored landmarks at every corner, crisp effects. We copy none of their characters, tracks, items, logos or interface.

## Shape language

- **Characters:** big head (45% of height), small body, thick limbs. One silhouette feature you can name in black: Zip's ears and scarf, Bonk's shoulders, Volt's key, Duckie's bill, Mochi's tail, Hopper's eyes, Pebble's scarf and belly, Ember's horns and wings.
- **Karts:** wedge = Racer (points forward), bubble = Buggy (bounces), block = Monster (pushes). Wheels are oversized. The three must be told apart as black shapes from behind at 80 pixels wide.
- **World:** human objects keep true proportions, so scale reads. Toy-built things are chunky.
- **Size rhythm:** every view has one large, two or three medium and a scatter of small things. Never an even spread.
- Primitives are never shipped bare. If you can name the primitive from the silhouette (a "sphere head", a "box fender"), it isn't finished.

## Colour and value

Value plan, as display brightness:

| Layer | Value | Saturation |
|---|---|---|
| Road | 30–42% | low, slightly tinted by the track |
| Road edge line | 85–92% | none |
| Off-road ground | 50–70% | medium |
| Barriers | alternating 85% and a mid accent | medium |
| Karts and items | full range | **highest on screen** |
| Mid props | 45–80% | medium |
| Room beyond | 60–85%, low contrast | low, shifted to the fill colour |

Palette "Paintbox":

| Name | Hex | Use |
|---|---|---|
| Ink | `#231F2B` | outlines, type, deep shadow; never pure black |
| Paper | `#FFF5E1` | UI card, white paint |
| Tomato | `#F2452D` | brand, primary action, player 1 |
| Mustard | `#FFC02E` | highlight, coins of attention |
| Lagoon | `#12A5A0` | secondary, information |
| Sky | `#5BB8F0` | fill light, player 2 |
| Leaf | `#58B84A` | go, success, player 4 |
| Plum | `#7A3E8E` | rare: top-tier drift |

Player colours are P1 tomato, P2 sky, P3 mustard, P4 leaf. They are always paired with a number, never used alone.

Each track owns two key colours plus a light:

| Track | Key colours | Light |
|---|---|---|
| Breakfast Bend | gingham tomato, cream enamel | 9 am sun, blue sky fill |
| Office Overdrive | walnut, cutting-mat green | 3 pm sun through blinds |
| Bubble Bath Bay | sea-glass tile, white foam | bright, wet, bounced |
| Sandcastle Circuit | warm sand, garden green | high summer sun, open sky |
| Toybox Tangle | cobalt rug, primary blocks | rainy-day window plus fairy lights |
| Grease Lightning | petrol blue, sodium orange | practical lamps at night |

## Materials

Physically based, metallic/roughness. Named materials, shared by everything:

| Material | Base | Roughness | Notes |
|---|---|---|---|
| Die-cast paint | tinted | 0.32 | clear coat 1.0 at 0.06; edges a little lighter |
| Flocked vinyl (characters) | tinted | 0.85 | sheen; soft ambient occlusion in folds |
| Smooth vinyl | tinted | 0.45 | noses, boots, gloves |
| Moulded plastic | tinted | 0.5 | |
| Rubber | `#2B2A30` | 0.8 | never darker than this |
| Beech | `#D9B082` | 0.6 | end grain darker |
| Enamel / ceramic | tinted | 0.12 | |
| Chrome, steel | `#D8DCE2` | 0.18–0.3 | metal |
| Card, paper | tinted | 0.9 | |

Rules: ambient occlusion is always baked. Normal maps carry bevels and moulded detail, not noise. Roughness changes where hands and wheels touch. Emission only on things that give light: lamps, boost, item boxes, screens.

## Light

- One warm key (the window or lamp) with soft shadows, one cool sky fill, bounce from the ground colour. Shadow areas are blue-violet, never brown or black.
- The room is lit in the bake; karts take reflections and ambient colour from the track's environment map, so they always belong to the place.
- Exposure: Paper in sunlight lands near 92%, not clipped.
- Bloom only on emission and sun glints, small radius. If you notice the bloom, halve it.
- Depth of field only beyond the track, and light. The next three corners are always sharp.
- Air: a little haze toward the fill colour separates the depth layers.

## Track staging

Every view from the road has:

1. **Foreground:** kerb and barrier with a rhythm, under kart height on the inside of corners.
2. **Midground:** one landmark per corner that tells you where you are and which way it turns.
3. **Background:** the room, with furniture-sized shapes, a window, and a story.

Each track has a hero landmark, a joke, a place where the toys have obviously been busy, and at least one thing that moves without being a hazard.

## Effects

Effects are graphic and short. Solid shapes first, soft glow second. Every effect answers a question:

| Effect | Question | Look |
|---|---|---|
| Drift sparks | how charged am I? | white dust → sky → mustard → plum, each bigger and with a new shape |
| Boost | how fast, how long? | two tapered flames and paint-stroke trails |
| Dust / splash | what am I driving on? | chunky puffs in the surface's colour |
| Hit | what happened to whom? | one star burst, two-frame hold, crumbs |

Smoke never hides the road for more than a quarter of a second.

## Camera

Closer and a touch higher than before: the player's kart fills 15–18% of a full screen's width. The field of view opens with speed. Reduced motion removes shake, roll and pulses, not information.

## Interface: "race day print"

The interface is what the toys printed for race day: programme, tickets, number boards, painted signs.

- Paper cards, Ink type, one flat accent per card. No glass, no gradients on panels, no purple glow, no pill on every label.
- In the race there are no panels: bold numbers with a thick Ink edge sit straight on the picture.
- Type: Bricolage Grotesque ExtraBold for numbers and titles, Figtree for reading. Italic is only for speed: place, lap, countdown.
- TV text is at least 26 px at 1080p and scales with the screen.
- One primary action per screen, in Tomato.
- Motion is a stamp or a slide of card: 120–220 ms, never a bounce for its own sake.
- Phones: same card and colours, player colour across the top, big plain controls.

## Budgets (per frame at 1080p, four views)

| Item | Budget |
|---|---|
| Kart with driver | 14k triangles near, 5k middle, 1.5k far; 12 draw calls near |
| Track and room, one view | 350k triangles, 150 draw calls |
| Whole frame, four views | 1.5M triangles, 700 draw calls |
| Texture memory | 350 MB |
| Download for the first race | 12 MB |
| Frame time | 16.6 ms on integrated-class graphics at the "medium" tier |

## How assets are made

Models are written as Python for headless Blender in `art/`. Forms are sculpted as distance fields (so parts melt together the way moulded toys do) or modelled directly, then reduced, unwrapped and baked. See `art/README.md`.

An asset is finished when:

- it reads as a black silhouette;
- it has baked occlusion, a normal map and varied roughness;
- it sits correctly next to a kart in the real game, in light and in shade;
- it is inside budget and has its lower-detail versions;
- somebody has looked at it in a race capture, not only in Blender.
