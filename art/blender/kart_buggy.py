"""The Buggy: a bouncy bubble. An egg of a body slung between open knobbly wheels on coil springs, frog-eye lamps, one fat pipe and a whip flag."""
import math
import os
import sys

sys.path.insert(0, os.path.dirname(__file__))
from forge import *  # noqa: E402,F403


def spring(a, b, r, wire, turns):
    """A coil-over damper from a to b: a rod with rings stacked along it."""
    a, b = np.array(a, float), np.array(b, float)
    d = (b - a) / np.linalg.norm(b - a)
    # Lean the rings to lie square to the rod (it leans sideways only).
    rz = math.atan2(-d[0], d[1])
    rings = [place(torus(r, wire), tuple(a + (b - a) * (i + 1) / (turns + 1)), (0, 0, rz)) for i in range(turns)]
    return union(*rings)


def parts():
    P = []

    def add(mat, f, lo, hi, tris, voxel=0.016):
        P.append(Part('shell', mat, f, (lo, hi), voxel, tris))

    # ---- the egg: a rounded side view crossed with a rounded plan view.
    spine = side([(1.44, 0.66), (1.24, 0.9), (0.85, 1.04), (0.4, 1.15), (0.0, 1.1), (-0.45, 1.06), (-0.8, 1.14), (-1.1, 1.02), (-1.28, 0.7), (-1.1, 0.44), (0, 0.38), (1.15, 0.44)], 0.8, 0.3, curve=True)
    half = [(0.3, 1.36), (0.43, 0.95), (0.49, 0.45), (0.63, 0.0), (0.64, -0.45), (0.55, -0.9), (0.36, -1.24)]
    top = plan([(0, 1.5)] + half + [(0, -1.32)] + [(-x, z) for x, z in reversed(half)], -1, 3, 0.3, curve=True)
    eyes = mirror(place(ellipsoid(0.17, 0.165, 0.24), (0.29, 1.03, 1.08), (-0.12, 0.12, 0)))
    body = union(both(spine, top, k=0.34), eyes, k=0.09)
    well = place(rbox(0.41, 0.5, 0.47, 0.2), (0, 1.3, -0.24))
    grin = place(rbox(0.24, 0.05, 0.2, 0.048), (0, 0.74, 1.46), (0.1, 0, 0))
    vents = [place(rbox(0.2 - 0.03 * i, 0.02, 0.09, 0.018), (0, 1.12 - 0.055 * i, -0.99 - 0.075 * i), (0.6, 0, 0)) for i in range(3)]
    sockets = mirror(place(ellipsoid(0.135, 0.13, 0.06), (0.305, 1.04, 1.31), (-0.12, 0.12, 0)))
    body = cut(body, well, grin, sockets, *vents, k=0.035)
    body = groove(body, lambda p: np.where(p[..., 2] > 0.25, np.abs(p[..., 0]) - 0.2 - 0.05 * (1.2 - p[..., 2]), 1.0), 0.015, 0.013)
    body = groove(body, plane((0, 0, 1), -0.79), 0.015, 0.013)
    add('paint', body, (-0.75, 0.3, -1.4), (0.75, 1.32, 1.55), 3000, 0.0145)

    # ---- cycle wings over the front wheels, on stalks.
    def wing(p):
        q = np.stack([np.abs(p[..., 0]) - 0.89, p[..., 1] - 0.55, p[..., 2] - 0.85], -1)
        r = np.sqrt(q[..., 1] ** 2 + q[..., 2] ** 2 + 1e-12)
        ang = np.arctan2(q[..., 1], q[..., 2])
        crown = 0.05 * (q[..., 0] / 0.25) ** 2
        return smax(smax(np.abs(r - 0.665 + crown) - 0.03, np.abs(q[..., 0]) - 0.24, 0.05), (np.abs(ang - 1.55) - 0.85) * 0.6, 0.06)
    add('trim', wing, (-1.2, 0.9, 0.2), (1.2, 1.3, 1.5), 700)

    # ---- hoop behind the shoulders, low enough to leave the driver's head clear.
    hoop = mirror(tube([(0.5, 0.92, -0.76), (0.49, 1.35, -0.86), (0.36, 1.62, -0.92), (0.0, 1.7, -0.94)], 0.05))
    stays = mirror(capsule((0.4, 1.58, -0.91), (0.4, 0.92, -1.14), 0.036))
    add('trim', union(hoop, stays, k=0.04), (-0.62, 0.85, -1.25), (0.62, 1.8, -0.68), 700, 0.013)

    # ---- the whip flag: a pennant on a bendy wire.
    whip = tube([(-0.44, 0.95, -1.02), (-0.5, 1.5, -1.05), (-0.55, 2.1, -1.14), (-0.58, 2.62, -1.3)], 0.02, r1=0.014)
    add('plastic', union(whip, capsule((-0.44, 0.92, -1.02), (-0.455, 1.12, -1.025), 0.045, 0.03), place(sphere(0.035), (-0.58, 2.63, -1.3)), k=0.01), (-0.66, 0.86, -1.36), (-0.36, 2.7, -0.96), 300, 0.0095)
    flag = place(both(front([(0, 0.17), (0, -0.17), (0.46, 0.0)], -0.02, 0.02, 0.012), k=0), (-0.565, 2.4, -1.22), (0.2, 2.6, 0.08))
    add('trim', flag, (-1.05, 2.15, -1.55), (-0.5, 2.65, -1.12), 120, 0.0095)

    # ---- chassis plate, suspension arms, bumpers.
    pan = plan([(0.4, 1.2), (0.5, 0.4), (0.54, -0.6), (0.4, -1.15), (-0.4, -1.15), (-0.54, -0.6), (-0.5, 0.4), (-0.4, 1.2)], 0.36, 0.47, 0.04)
    arms = mirror(union(*[capsule((0.34, y0, z + dz), (0.84, 0.56, z), 0.036) for z in (0.85, -0.85) for y0, dz in ((0.48, 0.16), (0.48, -0.16), (0.68, 0.0))]))
    stalks = mirror(capsule((0.4, 0.9, 0.85), (0.74, 1.19, 0.85), 0.03))
    dash = place(rbox(0.34, 0.09, 0.07, 0.05), (0, 1.13, 0.22), (-0.4, 0, 0))
    column = capsule((0, 1.0, 0.62), (0, 1.17, 0.385), 0.032)
    mount = place(rbox(0.27, 0.15, 0.05, 0.03), (0, 0.84, -1.27))
    add('plastic', union(pan, arms, stalks, dash, column, mount, k=0.02), (-0.95, 0.3, -1.4), (0.95, 1.28, 1.3), 1000)
    nose = mirror(tube([(0.0, 0.47, 1.6), (0.32, 0.47, 1.57), (0.5, 0.52, 1.36), (0.44, 0.56, 1.14)], 0.05))
    tail = mirror(tube([(0.2, 0.36, -1.46), (0.42, 0.37, -1.42), (0.56, 0.44, -1.26), (0.46, 0.5, -1.05)], 0.048))
    add('chrome', union(nose, tail), (-0.65, 0.28, -1.55), (0.65, 0.65, 1.68), 700, 0.0135)

    # ---- coil springs: the buggy's bounce, on show at all four corners.
    c1, c2 = spring((0.36, 1.2, -1.0), (0.63, 0.62, -1.0), 0.085, 0.021, 7), spring((0.36, 1.08, 0.72), (0.62, 0.6, 0.72), 0.075, 0.019, 6)
    add('gold', mirror(union(c1, c2)), (-0.8, 0.5, -1.15), (0.8, 1.28, 0.86), 1100, 0.0125)
    rods = mirror(union(capsule((0.35, 1.23, -1.0), (0.65, 0.58, -1.0), 0.042), capsule((0.35, 1.11, 0.72), (0.64, 0.56, 0.72), 0.036)))
    add('steel', rods, (-0.75, 0.5, -1.1), (0.75, 1.3, 0.82), 240, 0.013)

    # ---- a flat-twin engine under the tail, and one fat megaphone.
    pots = mirror(union(*[place(cylinder(0.135, 0.016, 0.01), (0.2 + i * 0.05, 0.58, -1.24), (0, 0, math.pi / 2)) for i in range(5)], place(cylinder(0.095, 0.16, 0.02), (0.28, 0.58, -1.24), (0, 0, math.pi / 2))))
    add('steel', union(place(rbox(0.18, 0.15, 0.13, 0.05), (0, 0.56, -1.24)), pots, k=0.01), (-0.5, 0.38, -1.42), (0.5, 0.76, -1.08), 800, 0.0115)
    mega = place(cut(lathe([(0.07, 0), (0.07, 0.1), (0.135, 0.38), (0.15, 0.4), (0.15, 0.44)]), lathe([(0.04, 0.12), (0.115, 0.4), (0.12, 0.6)]), k=0.01), (0, 0.5, -1.26), (-math.pi / 2 + 0.1, 0, 0))
    add('chrome', mega, (-0.18, 0.32, -1.76), (0.18, 0.74, -1.22), 420, 0.0105)

    # ---- the seat: a round bucket.
    base = place(rbox(0.34, 0.09, 0.32, 0.08), (0, 0.69, -0.24))
    back = place(ellipsoid(0.4, 0.46, 0.12), (0, 1.04, -0.6), (-0.16, 0, 0))
    wings = mirror(place(ellipsoid(0.08, 0.26, 0.2), (0.33, 0.94, -0.46), (-0.16, 0, 0)))
    s = union(base, back, wings, k=0.08)
    s = groove(s, lambda p: np.where(p[..., 1] > 0.75, np.hypot(p[..., 0], p[..., 1] - 1.06) - 0.24, 1.0), 0.018, 0.016)
    add('seat', s, (-0.46, 0.55, -0.82), (0.46, 1.54, 0.12), 640)

    # ---- the steering wheel, hung on the column by the game.
    rim = place(torus(0.2, 0.038), (3, 0, 0), (math.pi / 2, 0, 0))
    spokes = union(*[place(rbox(0.1, 0.026, 0.016, 0.014), (3 + math.cos(a) * 0.1, math.sin(a) * 0.1, 0), (0, 0, a)) for a in (0, math.pi)])
    P.append(Part('steering', 'plastic', union(rim, spokes, k=0.03), ((2.74, -0.26, -0.06), (3.26, 0.26, 0.06)), 0.0095, 380))
    P.append(Part('steering', 'trim', place(ellipsoid(0.075, 0.075, 0.035), (3, 0, -0.012)), ((2.9, -0.1, -0.06), (3.1, 0.1, 0.04)), 0.0085, 80))

    # ---- lamps: frog eyes in front, two round ones behind.
    add('lamp', mirror(place(ellipsoid(0.118, 0.114, 0.06), (0.3, 1.04, 1.285), (-0.12, 0.12, 0))), (-0.46, 0.9, 1.18), (0.46, 1.18, 1.38), 260, 0.011)
    add('tail', mirror(place(ellipsoid(0.085, 0.085, 0.05), (0.405, 0.86, -1.2), (0, 0.5, 0))), (-0.52, 0.74, -1.3), (0.52, 0.98, -1.1), 200, 0.011)
    return P


def buggy_paint(px, p, n, ao):
    """Cream below a wave, and a row of bubbles rising along each flank."""
    x, y, z = np.abs(p[:, 0]), p[:, 1], p[:, 2]
    w = 0.01
    s = 1 - step(-w, w, y - (0.64 + 0.05 * np.sin(z * 4.2 + 0.6)))
    for cz, cy, r in ((-0.42, 0.86, 0.13), (-0.08, 0.9, 0.09), (0.16, 0.95, 0.06), (0.32, 1.0, 0.038)):
        s = np.maximum(s, (1 - step(r - w, r + w, np.hypot(z - cz, y - cy))) * step(0.3, 0.45, np.abs(n[:, 0])))
    px['mask'][:, 0] = 1 - s
    px['mask'][:, 1] = s


if __name__ == '__main__':
    reset()
    # Dim and deep: brighter, the game's tone mapping turns red lights pink.
    LOOKS['tail'] = Look('#e0060e', 0.25, glow=0.16, edge=0, ao=0.2)
    LOOKS['paint'] = Look('#ffffff', 0.32, mask='main', paint=buggy_paint)
    forge('kart_buggy', parts(), size=1024, lods=(0.33, 0.09), pivots=dict(steering=(3, 0, 0)))
    preview('kart_buggy', tint='#ff7eb6', dist=6.8, look_at=(0, 1.0, 0), views=[(35, 18), (205, 20), (180, 12)], size=(800, 700))
