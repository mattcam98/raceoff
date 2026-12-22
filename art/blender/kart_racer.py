"""The Racer: a low die-cast wedge. Long nose, swept side pods, big rear tyres under flared arches, twin pipes."""
import math
import os
import sys

sys.path.insert(0, os.path.dirname(__file__))
from forge import *  # noqa: E402,F403


def parts():
    P = []

    def add(mat, f, lo, hi, tris, voxel=0.016):
        P.append(Part('shell', mat, f, (lo, hi), voxel, tris))

    # ---- the body: one moulded shell. Side view crossed with plan view gives the wedge.
    spine = side([(2.0, 0.2), (2.02, 0.32), (1.55, 0.47), (0.95, 0.62), (0.45, 0.76), (0.18, 0.78), (0.05, 0.6), (-0.6, 0.5), (-0.95, 0.52), (-1.1, 0.5), (-1.1, 0.16), (1.0, 0.13)], 1.2, 0.1)
    top = plan([(0.16, 2.06), (0.3, 1.6), (0.44, 1.0), (0.52, 0.35), (0.56, -0.2), (0.54, -1.0), (-0.54, -1.0), (-0.56, -0.2), (-0.52, 0.35), (-0.44, 1.0), (-0.3, 1.6), (-0.16, 2.06)], -1, 3, 0.1)
    tub = both(spine, top, k=0.16)
    # Side pods with a pinched waist, flowing back into the arches.
    pod = mirror(both(
        side([(0.42, 0.18), (0.47, 0.36), (0.3, 0.52), (-0.1, 0.58), (-0.42, 0.56), (-0.46, 0.2)], 3, 0.1),
        plan([(0.3, 0.46), (0.82, 0.38), (0.98, 0.1), (0.98, -0.3), (0.86, -0.46), (0.3, -0.5)], -1, 3, 0.1), k=0.12))
    # Rear arches: a flared band over each tyre, rising from the pod and dropping to the bumper.
    def arch(p):
        q = np.stack([np.abs(p[..., 0]) - 0.92, p[..., 1] - 0.45, p[..., 2] + 0.95], -1)
        r = np.sqrt(q[..., 1] ** 2 + q[..., 2] ** 2 + 1e-12)
        band = np.abs(r - 0.555) - 0.045
        wide = np.abs(q[..., 0] + 0.02) - (0.25 + 0.05 * np.clip(q[..., 1] * 2, 0, 1))
        ang = np.arctan2(q[..., 1], q[..., 2])
        ends = (np.abs(ang - 1.36) - 1.24) * 0.55
        return smax(smax(band, wide, 0.05), ends, 0.05)
    cowl = both(side([(-0.55, 0.3), (-0.6, 0.62), (-0.9, 0.7), (-1.35, 0.66), (-1.64, 0.52), (-1.66, 0.16), (-0.6, 0.16)], 0.44, 0.09), plan([(0.5, -0.5), (0.4, -1.65), (-0.4, -1.65), (-0.5, -0.5)], -1, 3, 0.09), k=0.1)
    body = union(tub, pod, arch, cowl, k=0.1)
    # Cockpit well, engine bay, pod intakes.
    well = place(rbox(0.4, 0.5, 0.47, 0.16), (0, 0.92, -0.22))
    bay = place(rbox(0.29, 0.3, 0.3, 0.08), (0, 0.86, -1.06))
    intake = mirror(place(ellipsoid(0.17, 0.12, 0.16), (0.72, 0.38, 0.45), (0.2, 0.2, 0)))
    body = cut(body, well, bay, intake, k=0.045)
    # Moulded panel lines: bonnet, nose cap, pod seam.
    body = groove(body, plane((0, 0, 1), 1.52), 0.016, 0.014)
    body = groove(body, lambda p: np.where(p[..., 2] > 0.3, np.abs(p[..., 0]) - (0.34 - 0.1 * (p[..., 2] - 0.3)), 1.0), 0.014, 0.012)
    body = groove(body, lambda p: np.where(np.abs(p[..., 0]) > 0.6, p[..., 1] - 0.31, 1.0), 0.014, 0.012)
    add('paint', body, (-1.3, 0.05, -1.75), (1.3, 1.12, 2.12), 3600, 0.0145)

    # ---- trim: front wing, bonnet fin, rear wing with end plates.
    wing = both(plan([(0.12, 1.98), (0.62, 1.94), (1.02, 1.78), (1.08, 1.5), (0.95, 1.42), (0.5, 1.6), (-0.5, 1.6), (-0.95, 1.42), (-1.08, 1.5), (-1.02, 1.78), (-0.62, 1.94), (-0.12, 1.98)], 0.1, 0.2, 0.06), place(rbox(1.1, 0.055, 0.5, 0.04), (0, 0.15, 1.7), (0.07, 0, 0)), k=0.03)
    plates = mirror(place(rbox(0.045, 0.15, 0.24, 0.04), (1.04, 0.24, 1.62), (0, 0.12, 0.08)))
    tail = place(rbox(0.88, 0.04, 0.2, 0.038), (0, 1.0, -1.58), (0.2, 0, 0))
    tail = union(tail, place(rbox(0.88, 0.035, 0.05, 0.03), (0, 1.06, -1.75), (0.7, 0, 0)), k=0.05)
    tailp = mirror(both(place(rbox(0.045, 0.2, 0.27, 0.04), (0.88, 0.99, -1.6)), plane((0, -0.55, 1), -1.62 - 0.55 * 0.78 + 0.6), k=0.04))
    add('trim', union(wing, plates, k=0.05), (-1.15, 0.05, 1.3), (1.15, 0.45, 2.05), 900)
    add('trim', union(tail, tailp, k=0.05), (-0.98, 0.72, -1.95), (0.98, 1.25, -1.28), 700)

    # ---- floor, bumpers, splitter: moulded dark plastic.
    floor = plan([(0.3, 1.9), (0.5, 1.3), (0.52, 0.55), (0.92, 0.42), (0.92, -0.42), (0.56, -0.5), (0.56, -1.7), (-0.56, -1.7), (-0.56, -0.5), (-0.92, -0.42), (-0.92, 0.42), (-0.52, 0.55), (-0.5, 1.3), (-0.3, 1.9)], 0.08, 0.18, 0.04)
    rear = place(rbox(0.72, 0.1, 0.1, 0.07), (0, 0.24, -1.72))
    diff = union(*[place(rbox(0.018, 0.09, 0.14, 0.015), (x, 0.16, -1.72)) for x in (-0.36, -0.18, 0, 0.18, 0.36)])
    bump = place(rbox(0.36, 0.06, 0.06, 0.05), (0, 0.25, 2.02))
    dash = place(rbox(0.36, 0.1, 0.08, 0.05), (0, 0.74, 0.22), (-0.5, 0, 0))
    struts = mirror(union(capsule((0.4, 0.58, -1.36), (0.46, 0.98, -1.56), 0.035), capsule((0.4, 0.45, -1.5), (0.46, 0.96, -1.6), 0.026)))
    axle = union(capsule((-0.88, 0.42, 0.95), (0.88, 0.42, 0.95), 0.05), capsule((-0.92, 0.45, -0.95), (0.92, 0.45, -0.95), 0.06))
    column = capsule((0, 0.62, 0.62), (0, 0.95, 0.31), 0.032)
    add('plastic', union(floor, rear, diff, bump, k=0.03), (-1, 0.02, -1.9), (1, 0.4, 2.12), 700)
    add('plastic', union(dash, struts, axle, column, k=0.02), (-0.95, 0.3, -1.7), (0.95, 1.05, 1.05), 700)

    # ---- the seat: a stitched bucket.
    base = place(rbox(0.36, 0.09, 0.32, 0.08), (0, 0.46, -0.24))
    back = both(place(rbox(0.38, 0.44, 0.09, 0.085), (0, 0.84, -0.6), (-0.16, 0, 0)), place(ellipsoid(0.44, 0.5, 0.6), (0, 0.86, -0.6)), k=0.08)
    wings = mirror(place(rbox(0.06, 0.26, 0.17, 0.055), (0.36, 0.74, -0.47), (-0.16, 0, 0)))
    s = union(base, back, wings, k=0.08)
    s = groove(s, lambda p: np.where(p[..., 1] > 0.5, np.abs(np.abs(p[..., 0]) - 0.13), 1.0), 0.018, 0.016)
    add('seat', s, (-0.46, 0.32, -0.82), (0.46, 1.36, 0.12), 700)

    # ---- the engine, on show through the bay.
    block = place(rbox(0.23, 0.13, 0.27, 0.05), (0, 0.6, -1.06))
    pots = mirror(union(*[place(cylinder(0.105, 0.022, 0.012), (0.15, 0.68 + i * 0.052, -1.08), (0, 0, -0.35)) for i in range(5)]))
    core = mirror(place(cylinder(0.08, 0.16, 0.02), (0.15, 0.78, -1.08), (0, 0, -0.35)))
    add('steel', union(block, pots, core, k=0.01), (-0.36, 0.44, -1.4), (0.36, 1.02, -0.74), 1100, 0.011)
    pipes = mirror(tube([(0.22, 0.66, -1.0), (0.34, 0.6, -1.2), (0.34, 0.5, -1.45), (0.33, 0.49, -1.66)], [0.055, 0.06, 0.062, 0.068]))
    tips = mirror(cut(place(cylinder(0.105, 0.1, 0.018), (0.33, 0.49, -1.74), (math.pi / 2, 0, 0)), place(cylinder(0.074, 0.12, 0.01), (0.33, 0.49, -1.8), (math.pi / 2, 0, 0)), k=0.01))
    trumpets = mirror(cut(union(*[place(lathe([(0.03, 0), (0.034, 0.08), (0.06, 0.15), (0.066, 0.17)]), (0.075, 0.76, z)) for z in (-0.95, -1.18)]), *[place(lathe([(0.02, 0.05), (0.024, 0.09), (0.05, 0.17), (0.05, 0.3)]), (0.075, 0.76, z)) for z in (-0.95, -1.18)], k=0.006))
    add('chrome', union(pipes, tips, k=0.02), (-0.5, 0.36, -1.9), (0.5, 0.76, -0.9), 900, 0.011)
    add('gold', trumpets, (-0.18, 0.74, -1.28), (0.18, 0.96, -0.84), 420, 0.0085)

    # ---- the steering wheel, its own node: authored flat, away from the kart, and hung on the column by the game.
    rim = place(torus(0.2, 0.036), (3, 0, 0), (math.pi / 2, 0, 0))
    spokes = union(*[place(rbox(0.1, 0.024, 0.016, 0.014), (3 + math.cos(a) * 0.1, math.sin(a) * 0.1, 0), (0, 0, a)) for a in (0, math.pi, -math.pi / 2)])
    P.append(Part('steering', 'plastic', union(rim, spokes, k=0.03), ((2.74, -0.26, -0.06), (3.26, 0.26, 0.06)), 0.0095, 420))
    P.append(Part('steering', 'trim', place(cylinder(0.062, 0.03, 0.014), (3, 0, -0.012), (math.pi / 2, 0, 0)), ((2.92, -0.08, -0.06), (3.08, 0.08, 0.04)), 0.0085, 90))

    # ---- lights.
    lamps = mirror(place(ellipsoid(0.105, 0.06, 0.13), (0.24, 0.42, 1.62), (0.45, 0.25, -0.12)))
    add('lamp', lamps, (-0.42, 0.3, 1.42), (0.42, 0.56, 1.82), 200, 0.011)
    bar = both(place(rbox(0.6, 0.035, 0.05, 0.03), (0, 0.32, -1.83)), k=0)
    add('tail', union(mirror(place(rbox(0.13, 0.045, 0.04, 0.03), (0.52, 0.26, -1.82))), mirror(place(rbox(0.03, 0.09, 0.03, 0.022), (0.62, 0.3, -1.81))), k=0.02), (-0.72, 0.16, -1.92), (0.72, 0.44, -1.74), 220, 0.011)
    return P


def racer_paint(px, p, n, ao):
    """A cream racing stripe over the nose and cowl, a roundel each side, and a pinstripe on the pods."""
    x, y, z = np.abs(p[:, 0]), p[:, 1], p[:, 2]
    w = 0.012
    s = (1 - step(0.13 - w, 0.13 + w, x)) * step(0.1, 0.35, n[:, 1] + 0.3 * (z > 1.6))
    s = np.maximum(s, (1 - step(0.018 - w * 0.6, 0.018 + w * 0.6, np.abs(x - 0.19))) * step(0.1, 0.35, n[:, 1]))
    pin = (1 - step(0.02, 0.032, np.abs(y - (0.45 + 0.03 * z)))) * step(0.5, 0.75, np.abs(n[:, 0])) * step(0.7, 0.72, x) * (1 - step(0.55, 0.6, np.abs(z)))
    s = np.clip(np.maximum(s, pin), 0, 1)
    px['mask'][:, 0] = 1 - s
    px['mask'][:, 1] = s


if __name__ == '__main__':
    reset()
    # Dim and deep: brighter, the game's tone mapping turns red lights pink.
    LOOKS['tail'] = Look('#e0060e', 0.25, glow=0.16, edge=0, ao=0.2)
    LOOKS['paint'] = Look('#ffffff', 0.32, mask='main', paint=racer_paint)
    forge('kart_racer', parts(), size=1024, lods=(0.35, 0.1), pivots=dict(steering=(3, 0, 0)))
    preview('kart_racer', dist=6.4, look_at=(0, 0.45, 0), views=[(35, 20), (205, 24)])
