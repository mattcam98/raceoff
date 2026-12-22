"""Pebble, a turned beech skittle painted as a penguin, wrapped up against the cold in somebody's best knitting."""
import math
import os
import sys

sys.path.insert(0, os.path.dirname(__file__))
from toy import *  # noqa: E402,F403

NAVY, WHITE, ORANGE, BEECH, RED, CREAM = '#34466f', '#fdf6ea', '#ff9a1f', '#d9a870', '#e6392f', '#fff3dc'
HAT = ((0, 0.46, -0.03), (-0.24, 0, 0.0))


def build():
    P, piv = [], {}
    # ---- head: turned on a lathe, so a true round, with a bead cut above the neck.
    ball = place(lathe([(0.2, -0.06), (0.3, 0.0), (0.42, 0.12), (0.475, 0.28), (0.47, 0.44), (0.4, 0.62), (0.26, 0.74), (0.08, 0.79)], curve=True), (0, 0, 0))
    sockets = mirror(place(ellipsoid(0.12, 0.14, 0.1), (0.175, 0.36, 0.44)))
    head = cut(ball, sockets, k=0.045)
    head = groove(head, plane((0, 1, 0), 0.07), 0.018, 0.016)
    P.append(Part('head', 'wood', h(head), ((-0.52, 0.7, -0.52), (0.52, 1.62, 0.52)), 0.0125, 1050))
    looks = eyes(P, piv, (0.175, 0.36, 0.345), 0.122, iris='#1f2a44', iris_r=0.9, pupil_r=0.66, look=(-0.06, 0.0))

    # ---- the beak: two turned halves; the lower one is the mouth.
    beak = both(place(ellipsoid(0.135, 0.095, 0.23), (0, 0.225, 0.47)), plane((0, -1, 0.06), -0.18), k=0.02)
    P.append(Part('head', 'beak', h(beak), ((-0.17, 0.95, 0.3), (0.17, 1.16, 0.74)), 0.0095, 300))
    for m in ('mouth', 'mouth_open', 'mouth_ow'):
        piv[m] = NECK
    lower = both(place(ellipsoid(0.12, 0.07, 0.19), (0, 0.0, 0.0)), plane((0, 1, 0), 0.005), k=0.015)
    for m, at, rx, mat in (('mouth', (0, 0.2, 0.46), 0.03, 'beak'), ('mouth_open', (0, 0.145, 0.44), 0.42, 'beakin'), ('mouth_ow', (0, 0.165, 0.42), 0.26, 'beakin')):
        c = np.array(at) + NECK
        aside(P, piv, Part(m, mat, place(lower, tuple(c), (rx, 0, 0)), (tuple(c - (0.15, 0.17, 0.22)), tuple(c + (0.15, 0.14, 0.22))), 0.0095, 200), ASIDE[m])

    # ---- the hat: ribbed, turned up at the brim, with a pompom as big as an ear.
    def ribs(p, n):
        return np.cos(np.arctan2(p[..., 0], p[..., 2]) * n)

    def dome(p):
        d = ellipsoid(0.505, 0.45, 0.505)(p) - 0.013 * ribs(p, 24)
        return smax(d, 0.04 - p[..., 1], 0.03)

    def brim(p):
        r = np.hypot(p[..., 0], p[..., 2])
        q = np.stack([np.maximum(np.abs(r - 0.505) - 0.02, 0), np.maximum(np.abs(p[..., 1] - 0.045) - 0.065, 0)], -1)
        return np.sqrt((q * q).sum(-1)) - 0.045 - 0.012 * ribs(p, 24)
    P.append(Part('head', 'hat', h(place(dome, *HAT)), ((-0.6, 1.1, -0.68), (0.6, 1.82, 0.6)), 0.0135, 800))
    P.append(Part('head', 'brim', h(place(brim, *HAT)), ((-0.66, 1.02, -0.72), (0.66, 1.62, 0.68)), 0.0135, 780))

    def fluff(p):
        d = p / np.maximum(np.linalg.norm(p, axis=-1, keepdims=True), 1e-6)
        return sphere(0.17)(p) - 0.022 * np.sin(d[..., 0] * 13) * np.sin(d[..., 1] * 13 + 1) * np.sin(d[..., 2] * 13 + 2)
    P.append(Part('head', 'pompom', h(place(fluff, (0, 1.0, -0.17))), ((-0.24, 1.55, -0.4), (0.24, 2.05, 0.12)), 0.0125, 420))

    # ---- body: the skittle's belly, on two flat orange feet.
    trunk = lathe([(0.24, -0.06), (0.36, 0.06), (0.4, 0.25), (0.36, 0.46), (0.27, 0.64), (0.21, 0.76), (0.2, 0.84)], curve=True)
    trunk = groove(trunk, plane((0, 1, 0), 0.02), 0.02, 0.018)
    P.append(Part('torso', 'wood', place(trunk, (0, 0, 0.0)), ((-0.46, -0.1, -0.46), (0.46, 0.88, 0.46)), 0.0135, 560))
    legs = mirror(capsule((0.16, 0.08, 0.2), (0.2, 0.08, 0.66), 0.095, 0.08))
    feet = mirror(union(*[place(ellipsoid(0.055, 0.16, 0.045), (0.2 + dx, 0.13, 0.74), (0.15, 0, -dx * 3)) for dx in (-0.075, 0, 0.075)], place(ellipsoid(0.11, 0.09, 0.05), (0.2, 0.05, 0.73)), k=0.03))
    P.append(Part('torso', 'beak', union(legs, feet, k=0.04), ((-0.42, -0.1, 0.1), (0.42, 0.34, 0.84)), 0.0125, 560))
    nub = union(capsule((0, 0.12, -0.34), (0, 0.24, -0.6), 0.12, 0.035), k=0)
    P.append(Part('tail', 'wood', nub, ((-0.16, -0.02, -0.68), (0.16, 0.32, -0.2)), 0.0125, 160))
    piv['tail'] = (0, 0.14, -0.34)

    # ---- the scarf: one fat turn, and two ends that stream behind.
    wrap = union(place(torus(0.235, 0.09), (0, 0.72, 0.0), (0.1, 0, 0)), place(ellipsoid(0.11, 0.1, 0.09), (-0.12, 0.7, -0.27)), k=0.03)
    P.append(Part('torso', 'scarf', wrap, ((-0.38, 0.54, -0.42), (0.38, 0.88, 0.38)), 0.0125, 480))
    ends = union(strap([(-0.12, 0.72, -0.27), (-0.2, 0.84, -0.5), (-0.34, 0.8, -0.78), (-0.46, 0.92, -1.02)], 0.105, 0.032), strap([(-0.08, 0.68, -0.27), (-0.02, 0.66, -0.5), (0.02, 0.54, -0.72), (0.12, 0.56, -0.9)], 0.1, 0.032))
    P.append(Part('extra', 'scarf', ends, ((-0.64, 0.4, -1.16), (0.28, 1.06, -0.16)), 0.0125, 620))
    piv['extra'] = (-0.1, 0.7, -0.26)
    limb(P, piv, 'wood', 'mitt', cuff='mitt', fat=1.0)

    # ---- paint.
    def grain(p):
        # Rings of a branch running up through the figure, a little off centre.
        r = np.hypot(p[:, 0] + 0.12, p[:, 2] - 0.2) + 0.05 * fbm(p * np.array([[1, 0.25, 1]]), 5)
        return 0.5 + 0.5 * np.sin(r * 120)

    def wood(px, p, n, ao):
        q = p - np.array([NECK])
        near = p[:, 0] < 1.5
        head_ = near & (p[:, 1] > 0.78)
        x, y, z = np.abs(q[:, 0]), q[:, 1], q[:, 2]
        # A white mask: two lobes round the eyes meeting under the beak.
        d = np.minimum(np.hypot((x - 0.16) / 0.2, (y - 0.37) / 0.24), np.hypot(x / 0.31, (y - 0.17) / 0.17))
        blend(px, (1 - step(0.97, 1.02, d)) * (z > 0.05) * head_, WHITE)
        blend(px, (1 - step(0.055, 0.075, np.hypot(x - 0.33, y - 0.19))) * 0.6 * (z > 0) * head_, '#ff9d92')
        belly = (1 - step(0.97, 1.02, np.hypot(p[:, 0] / 0.29, (p[:, 1] - 0.3) / 0.38))) * (p[:, 2] > 0) * near * (p[:, 1] < 0.78)
        blend(px, belly, WHITE)
        # The paint has worn through to bare beech where he has been knocked over, and at every turned edge.
        w = fbm(p, 6, 3, seed=3)
        bare = step(0.69, 0.71, w + 0.25 * step(0.02, 0.0, np.abs(y - 0.07)) * head_)
        bare = np.maximum(bare, step(0.6, 0.66, w + 0.2 * (1 - step(0.0, 0.05, np.abs(p[:, 1] - 0.02)))) * near * (p[:, 1] < 0.1))
        g = grain(p)
        blend(px, bare, BEECH, 0.6)
        px['base'] *= (1 - (0.05 + 0.17 * bare) * g)[:, None]

    def beak_paint(px, p, n, ao):
        px['base'] *= (1 - 0.09 * grain(p * np.array([[1, 1, 0.2]])))[:, None]

    def beakin(px, p, n, ao):
        blend(px, step(0.5, 0.7, n[:, 1]), '#a8283a')

    def wool(px, p, n, ao):
        c = np.array([NECK]) + np.array([HAT[0]])
        q = (p - c) @ rot(*HAT[1])
        rows = np.abs(np.sin(q[:, 1] * 52 + 1.1 * np.abs(np.sin(np.arctan2(q[:, 0], q[:, 2]) * 24))))
        px['base'] *= (0.74 + 0.3 * rows)[:, None]

    def hat(px, p, n, ao):
        # A row of white stitches between two thin ones.
        c = np.array([NECK]) + np.array([HAT[0]])
        q = (p - c) @ rot(*HAT[1])
        a = np.arctan2(q[:, 0], q[:, 2]) / (2 * math.pi) * 24
        zig = 0.255 + 0.035 * np.abs((a % 2) - 1)
        blend(px, 1 - step(0.018, 0.024, np.abs(q[:, 1] - zig)), CREAM)
        wool(px, p, n, ao)

    def scarf(px, p, n, ao):
        far = p[:, 2] < -0.3
        blend(px, far * step(0.5, 0.6, np.sin(p[:, 2] * 24 + 1.0)), CREAM)
        px['base'] *= (0.78 + 0.26 * np.abs(np.sin((p[:, 2] + 0.35 * np.abs(np.sin(p[:, 0] * 45))) * 60)))[:, None]

    looks.update(
        lid=Look(WHITE, 0.4), wood=Look(NAVY, 0.36, paint=wood, edge=0.1, ao=0.55), beak=Look(ORANGE, 0.38, paint=beak_paint, edge=0.08), beakin=Look(ORANGE, 0.38, paint=beakin),
        hat=Look(RED, 0.95, paint=hat, edge=0, ao=0.75), brim=Look(CREAM, 0.95, paint=wool, edge=0, ao=0.75), pompom=Look(CREAM, 0.97, edge=0.05, ao=0.8),
        scarf=Look(RED, 0.95, paint=scarf, edge=0, ao=0.6), mitt=Look(RED, 0.95, edge=0, ao=0.6))
    return P, looks, piv


if __name__ == '__main__':
    driver('char_pebble', *build())
