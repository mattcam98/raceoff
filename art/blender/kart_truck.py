"""The Monster: a block that pushes. Slab sides, square arches, a plank of a bumper at each end, twin stacks behind the seat."""
import math
import os
import sys

sys.path.insert(0, os.path.dirname(__file__))
from forge import *  # noqa: E402,F403


def parts():
    P = []

    def add(mat, f, lo, hi, tris, voxel=0.018):
        P.append(Part('shell', mat, f, (lo, hi), voxel, tris))

    # ---- three blocks: bonnet, cab, bed. Sides lean in a little towards the top.
    bonnet = both(place(rbox(0.66, 0.34, 0.6, 0.1), (0, 1.17, 1.06)), plane((0, 1, 0.16), 1.655), k=0.08)
    cab = place(rbox(0.7, 0.26, 0.85, 0.1), (0, 1.12, -0.1))
    bed = place(rbox(0.72, 0.38, 0.52, 0.1), (0, 1.25, -1.2))
    body = union(bonnet, cab, bed, k=0.06)
    well = place(rbox(0.46, 0.5, 0.5, 0.14), (0, 1.76, -0.26))
    load = place(rbox(0.54, 0.3, 0.33, 0.06), (0, 1.76, -1.2))
    tailgate = place(rbox(0.5, 0.21, 0.05, 0.045), (0, 1.27, -1.73))
    grille = place(rbox(0.42, 0.2, 0.08, 0.05), (0, 1.15, 1.67))
    body = cut(body, well, load, tailgate, grille, k=0.035)
    for z in (0.5, -0.71):
        body = groove(body, plane((0, 0, 1), z), 0.018, 0.015)
    body = groove(body, lambda p: np.where((p[..., 2] > 0.5) & (p[..., 1] > 1.3), np.abs(p[..., 0]) - 0.45, 1.0), 0.016, 0.014)
    add('paint', body, (-0.8, 0.76, -1.8), (0.8, 1.7, 1.75), 2600)

    # ---- square arches: the widest, flattest thing on the track.
    def arch(cz, cy, r):
        out = poly2([(-r - 0.17, cy - 0.02), (-r * 0.8, cy + r + 0.17), (r * 0.8, cy + r + 0.17), (r + 0.17, cy - 0.02)])
        inn = poly2([(-r - 0.055, cy - 0.3), (-r * 0.72, cy + r + 0.05), (r * 0.72, cy + r + 0.05), (r + 0.055, cy - 0.3)])

        def f(p):
            z, y = p[..., 2] - cz, p[..., 1]
            # Stopped short above the axle, so half of each tyre shows.
            band = smax(smax(out(z, y), -inn(z, y), 0.03), cy + 0.3 - y, 0.04)
            return smax(band, np.abs(np.abs(p[..., 0]) - 0.985) - 0.315, 0.06)
        return groove(f, lambda p: np.abs(p[..., 0]) - 1.2, 0.018, 0.014)
    add('arch', arch(1.0, 0.7, 0.74), (-1.35, 0.9, 0.0), (1.35, 1.7, 2.0), 860, 0.0165)
    add('arch', arch(-1.0, 0.756, 0.79), (-1.35, 0.95, -2.05), (1.35, 1.8, 0.05), 860, 0.0165)
    scoop = cut(place(rbox(0.23, 0.11, 0.26, 0.05), (0, 1.52, 0.98)), place(rbox(0.17, 0.06, 0.2, 0.03), (0, 1.535, 1.2)), k=0.02)
    add('trim', scoop, (-0.3, 1.35, 0.68), (0.3, 1.68, 1.3), 260, 0.014)

    # ---- bumpers like planks, frame rails, dash, roll bar.
    front_b = place(rbox(1.02, 0.17, 0.12, 0.06), (0, 0.8, 1.86))
    rear_b = place(rbox(0.96, 0.13, 0.11, 0.055), (0, 0.78, -1.86))
    rails = mirror(place(rbox(0.08, 0.08, 1.75, 0.03), (0.42, 0.76, 0)))
    dash = place(rbox(0.4, 0.1, 0.08, 0.05), (0, 1.55, 0.27), (-0.35, 0, 0))
    column = capsule((0, 1.45, 0.5), (0, 1.73, 0.25), 0.034)
    mount = place(rbox(0.27, 0.15, 0.05, 0.03), (0, 1.06, -1.72))
    bar = mirror(tube([(0.6, 1.5, -0.84), (0.6, 1.98, -0.92), (0.5, 2.1, -0.94), (0.0, 2.1, -0.94)], 0.06))
    add('bumper', union(front_b, rear_b), (-1.1, 0.55, -2.02), (1.1, 1.05, 2.05), 420, 0.0175)
    add('plastic', union(rails, dash, column, mount, k=0.02), (-0.6, 0.62, -1.82), (0.6, 1.8, 1.8), 520)
    add('plastic', bar, (-0.72, 1.45, -1.05), (0.72, 2.2, -0.76), 420, 0.015)

    # ---- axles with a fat gearbox in the middle, and gold springs, seen under the tail.
    axles = union(*[union(capsule((-0.8, y, z), (0.8, y, z), 0.075), place(ellipsoid(0.2, 0.19, 0.2), (0, y, z)), place(cylinder(0.12, 0.05, 0.02), (0, y, z - 0.2 * math.copysign(1, -z) * -1), (math.pi / 2, 0, 0)), k=0.05) for y, z in ((0.7, 1.0), (0.74, -1.0))])
    add('steel', axles, (-0.9, 0.48, -1.3), (0.9, 0.98, 1.3), 620)
    coils = mirror(union(*[place(torus(0.1, 0.026), (0.56, 0.8 + i * 0.062, z)) for i in range(5) for z in (1.0, -1.22)]))
    add('gold', coils, (-0.72, 0.72, -1.38), (0.72, 1.12, 1.16), 620, 0.0145)

    # ---- the stacks: fat pipes in slotted heat shields, cut off at a slant.
    pipe = union(capsule((0.6, 1.4, -1.14), (0.6, 2.1, -1.14), 0.08), place(cylinder(0.098, 0.1, 0.02), (0.6, 2.13, -1.14)), k=0.01)
    pipe = cut(both(pipe, place(plane((0, 1, 0.55), 0.0), (0, 2.18, -1.14)), k=0.01), place(cylinder(0.07, 0.3, 0.01), (0.6, 2.3, -1.14)), k=0.01)
    add('chrome', mirror(pipe), (-0.75, 1.5, -1.3), (0.75, 2.3, -0.98), 560, 0.0125)
    shield = cut(place(cylinder(0.118, 0.17, 0.03), (0.6, 1.79, -1.14)), *[place(rbox(0.055, 0.019, 0.2, 0.015), (0.6, 1.69 + i * 0.068, -1.3)) for i in range(4)], k=0.01)
    add('steel', mirror(shield), (-0.75, 1.58, -1.3), (0.75, 2.0, -0.98), 420, 0.0125)

    # ---- grille teeth and a tow hook.
    teeth = union(*[place(rbox(0.032, 0.17, 0.05, 0.022), (x, 1.15, 1.64)) for x in np.linspace(-0.33, 0.33, 6)])
    hook = place(torus(0.075, 0.03), (0, 0.6, -1.88), (math.pi / 2, 0, 0))
    add('chrome', teeth, (-0.42, 0.94, 1.55), (0.42, 1.36, 1.74), 380, 0.0135)
    add('gold', union(hook, capsule((0, 0.62, -1.9), (0, 0.72, -1.88), 0.035), k=0.02), (-0.13, 0.48, -1.97), (0.13, 0.78, -1.82), 140, 0.011)

    # ---- the seat: a square, tufted armchair of a thing.
    base = place(rbox(0.38, 0.09, 0.34, 0.07), (0, 1.25, -0.24))
    back = place(rbox(0.41, 0.36, 0.1, 0.08), (0, 1.58, -0.62), (-0.14, 0, 0))
    arms = mirror(place(rbox(0.07, 0.2, 0.18, 0.06), (0.38, 1.46, -0.48), (-0.14, 0, 0)))
    s = union(base, back, arms, k=0.06)
    s = groove(s, lambda p: np.where(p[..., 1] > 1.36, np.abs(p[..., 0]) - 0.13, 1.0), 0.02, 0.018)
    s = groove(s, lambda p: np.where(p[..., 1] > 1.36, p[..., 1] - 1.66, 1.0), 0.02, 0.018)
    add('seat', s, (-0.5, 1.12, -0.86), (0.5, 2.0, 0.14), 620)

    # ---- the steering wheel, hung on the column by the game.
    rim = place(torus(0.2, 0.042), (3, 0, 0), (math.pi / 2, 0, 0))
    spokes = union(*[place(rbox(0.1, 0.034, 0.018, 0.014), (3 + math.cos(a) * 0.1, math.sin(a) * 0.1, 0), (0, 0, a)) for a in (0, math.pi, math.pi / 2, -math.pi / 2)])
    P.append(Part('steering', 'plastic', union(rim, spokes, k=0.03), ((2.74, -0.26, -0.06), (3.26, 0.26, 0.06)), 0.0095, 420))
    P.append(Part('steering', 'trim', place(rbox(0.07, 0.07, 0.03, 0.02), (3, 0, -0.012)), ((2.9, -0.1, -0.06), (3.1, 0.1, 0.04)), 0.0085, 80))

    # ---- square lamps.
    add('lamp', mirror(place(rbox(0.1, 0.12, 0.05, 0.035), (0.545, 1.16, 1.65))), (-0.7, 1.0, 1.56), (0.7, 1.32, 1.74), 180, 0.0125)
    add('tail', mirror(place(rbox(0.065, 0.17, 0.045, 0.03), (0.605, 1.27, -1.71))), (-0.7, 1.05, -1.8), (0.7, 1.5, -1.62), 180, 0.0125)
    return P


def truck_paint(px, p, n, ao):
    """A broad stripe over the bonnet, a stepped flash along the cab, a band across the tailgate."""
    x, y, z = np.abs(p[:, 0]), p[:, 1], p[:, 2]
    w = 0.01
    up = step(0.4, 0.6, n[:, 1])
    s = (1 - step(0.3 - w, 0.3 + w, x)) * up * step(0.49, 0.51, z)
    s = np.maximum(s, (1 - step(0.022, 0.034, np.abs(x - 0.375))) * up * step(0.49, 0.51, z))
    lift = 1.02 + 0.14 * step(-0.02, 0.02, z + 0.35) + 0.14 * step(-0.02, 0.02, z - 0.05)
    s = np.maximum(s, (1 - step(0.055, 0.067, np.abs(y - lift))) * step(0.5, 0.7, np.abs(n[:, 0])))
    s = np.maximum(s, (1 - step(0.06, 0.072, np.abs(y - 1.36))) * step(0.5, 0.7, -n[:, 2]) * (z < -1.5) * (1 - step(0.47, 0.49, x)))
    px['mask'][:, 0] = 1 - s
    px['mask'][:, 1] = s


def arch_paint(px, p, n, ao):
    """A pale lip round the outside."""
    s = step(1.193, 1.205, np.abs(p[:, 0]))
    px['mask'][:, 0] = 1 - s
    px['mask'][:, 1] = s


def bumper_paint(px, p, n, ao):
    """Hand-painted warning stripes on the ends of each plank."""
    x, y = np.abs(p[:, 0]), p[:, 1]
    s = step(-0.03, 0.03, np.sin((x + y * 0.8) * 26 + 0.5 * fbm(p, 3))) * step(0.54, 0.56, x) * step(0.5, 0.7, np.abs(n[:, 2]))
    px['base'] = px['base'] * (1 - s[:, None]) + lin('#fff5e1') * s[:, None]


if __name__ == '__main__':
    reset()
    # Dim and deep: brighter, the game's tone mapping turns red lights pink.
    LOOKS['tail'] = Look('#e0060e', 0.25, glow=0.16, edge=0, ao=0.2)
    LOOKS['paint'] = Look('#ffffff', 0.32, mask='main', paint=truck_paint)
    LOOKS['arch'] = Look('#ffffff', 0.32, mask='main', paint=arch_paint)
    LOOKS['bumper'] = Look('#3a3943', 0.5, paint=bumper_paint)
    forge('kart_truck', parts(), size=1024, lods=(0.33, 0.09), pivots=dict(steering=(3, 0, 0)))
    preview('kart_truck', tint='#4cd964', trim='#e8ffd9', dist=7.4, look_at=(0, 1.1, 0), views=[(35, 18), (205, 20), (180, 8)], size=(800, 700))
