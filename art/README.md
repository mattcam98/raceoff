# How the models are made

Every model is a Python script for headless Blender. Nothing is hand-edited, so any asset can be rebuilt from source.

```
"C:/Program Files/Blender Foundation/Blender 5.2/blender.exe" -b --factory-startup -P art/blender/char_zip.py
```

writes `apps/web/public/models/char_zip.glb`, its textures (`_c` colour, `_n` normal, `_o` occlusion/roughness/metal, `_m` tint mask) and a small `.json`. Set `FORGE_OUT=<dir>` to write somewhere else and `FORGE_PREVIEW=<dir>` to render the finished asset there. An asset takes about 20 seconds; do not run more than two at once. Then run `npm run pack:models`, which rounds the geometry so it compresses well; a test fails if you forget.

| File | Makes |
|---|---|
| `forge.py` | the toolkit: shapes, joining, reducing, unwrapping, baking, export, previews |
| `toy.py` | what all drivers share: eyes, lids, arms, joints, flocking |
| `char_*.py` | drivers |
| `kart_*.py`, `wheels.py` | karts |
| `barriers.py` | track walls; name the styles to make after `--` |
| `kits.py` | what the prop kits share: many things on one set of textures, lettering, paint helpers |
| `kit_trackside.py`, `kit_breakfast.py` | start gantry, arrow boards, bunting and crowd; the breakfast props |
| `kit_props.py` | the signature props of the other five tracks; name the kits to make after `--` |

## The method

1. Describe each moulded piece as a **distance function**: a function that says how far a point is from the surface. `union(a, b, k=0.1)` melts two together over 0.1; `cut` takes one away with a softened edge; `groove` scribes a panel line; `decal` lays a raised patch on a surface.
2. `Part(node, material, f, box, voxel, tris)`. Parts sharing a **node** become one piece. Keep `voxel` near 1/80 of the part's size and `tris` as low as the outline allows: the normal map carries the rest.
3. `Look` says what a material is. Its `paint(px, p, n, ao)` recolours from the surface **position**, so painted edges are sharp whatever the mesh. `mask='main'` / `'trim'` leaves white for the game to tint; `glow` makes it shine.
4. `forge(name, parts, looks, size, pivots, lods)` does the rest. A node's pivot is where it turns.

Work in game axes: x to the kart's left, y up, z forward.

## Conventions the game relies on

- **Drivers** (`char_<id>`): nodes `torso head eyeL eyeR lidL lidR mouth mouth_open mouth_ow arm fore hand`, optional `tail`, `extra` (a scarf: it droops, then streams), `wingL wingR` (they beat) and `windup` (turns about z). Seat at the origin, neck at `NECK`, facing +z. `arm fore hand` hang along -y from their joint and are mirrored for the other side. Aim for the head's middle at y 1.1 and half a unit in radius.
- **Kart bodies** (`kart_<id>`): nodes `shell`, `steering` (flat in x/y, radius 0.2). Where wheels, seat and exhausts go is in `BODIES` in `kartModel.ts`.
- **Wheels**: node `wheel`, axle along x, radius 1, 1.04 wide, outer face to +x.
- **Barriers** (`wall_<style>`): pieces `a`, `b`, ... running along z, standing on y = 0, at most 1.8 tall. How they repeat is in `BARRIERS` in `world.ts`.
- Add the name to `MODELS` in `apps/web/src/game3d/models.ts`, or it is never loaded.
- `modelProp(name)` puts any other model in the scene.

## Traps

- A dark band across an eye, or the ghost of one mouth on another: two pieces lie closer together than the bake can tell apart. Model one of them to the side with `aside` in `toy.py`; it is put back afterwards.
- Feet through a bonnet: on the Racer, nothing further forward than z 0.5 may stand higher than y 0.2.
- Nothing on a driver below y 0.75 is seen from behind, unless it is wider than the seat or behind it.
- "nothing inside its box": the box misses the shape.
- Dark holes in the bake: the rough surface sticks out further than the bake can reach. Raise `extrude`.
- A mark buried in a surface: place it with `decal`, or find the surface with `surface_z`.
- A thing that looks fine in Blender can vanish at race distance. Judge it in a race capture.
