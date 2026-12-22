"""Tyres and rims. Axle along x, outer face to +x, unit radius: the game scales them to each kart."""
import math
import os
import sys

sys.path.insert(0, os.path.dirname(__file__))
from forge import *  # noqa: E402,F403

LAY = (0, 0, -math.pi / 2)  # a lathe's up becomes the wheel's outside


def ring(n, f, phase=0.0):
    """Repeat a shape n times round the axle by folding space."""
    a = 2 * math.pi / n

    def g(p):
        ang = np.arctan2(p[..., 1], p[..., 2]) + phase
        r = np.sqrt(p[..., 1] ** 2 + p[..., 2] ** 2 + 1e-12)
        t = ang - a * np.round(ang / a)
        return f(np.stack([p[..., 0], r * np.sin(t), r * np.cos(t)], -1))
    return g


def slick():
    """A fat racing tyre with two grooves, a painted sidewall and a five-spoke dished rim."""
    w = 0.52
    prof = [(0.6, -w * 0.92), (0.8, -w), (0.95, -w * 0.86), (1.0, -w * 0.55), (1.005, 0), (1.0, w * 0.55), (0.95, w * 0.86), (0.8, w), (0.6, w * 0.92)]
    tyre = place(lathe(prof), r=LAY)
    tyre = cut(tyre, *[place(torus(1.02, 0.03), (x, 0, 0), LAY) for x in (-0.16, 0.16)], k=0.02)
    tyre = cut(tyre, ring(26, lambda p: np.maximum(np.maximum(np.abs(p[..., 1] - 0.18 * (np.abs(p[..., 0]) - 0.3)) - 0.014, 0.93 - p[..., 2]), 0.24 - np.abs(p[..., 0]))), k=0.015)
    tyre = cut(tyre, place(cylinder(0.6, 1, 0.03), r=LAY), k=0.03)
    return tyre, w


def rim(w, spokes, wide):
    barrel = place(lathe([(0.5, -w * 0.8), (0.63, -w * 0.86), (0.6, 0), (0.64, w * 0.86), (0.585, w * 0.9), (0.54, w * 0.5), (0.5, 0.0)]), r=LAY)
    barrel = both(barrel, lambda p: 0.5 - np.sqrt(p[..., 1] ** 2 + p[..., 2] ** 2 + 1e-12), k=0.02)
    dish = place(cylinder(0.55, 0.03, 0.02), (w * 0.1, 0, 0), LAY)
    sp = ring(spokes, place(both(rbox(0.055, wide, 0.3, 0.04), plane((0, 1, 0.22), 0.13), plane((0, -1, 0.22), 0.13), k=0.03), (w * 0.52, 0, 0.32), (0, -0.28, 0)))
    hub = place(lathe([(0.2, -0.3), (0.19, 0.0), (0.15, 0.06), (0.0, 0.09)]), (w * 0.62, 0, 0), LAY)
    nuts = ring(5, place(cylinder(0.026, 0.03, 0.008), (w * 0.64, 0, 0.135), LAY))
    return union(barrel, dish, k=0.02), union(sp, hub, k=0.05), nuts


def tyre_paint(px, p, n, ao):
    r = np.hypot(p[:, 1], p[:, 2])
    face = step(0.5, 0.8, n[:, 0])
    band = (1 - step(0.018, 0.026, np.abs(r - 0.86))) * face
    px['base'] = px['base'] * (1 - band[:, None]) + lin('#fff5e1') * band[:, None]
    # The tread is scuffed paler where it meets the road.
    s = step(0.96, 0.99, r)[:, None] * 0.05 * fbm(p, 9)[:, None]
    px['base'] = px['base'] + s
    px['rough'] = np.where(r > 0.95, 0.92, 0.7)


def knobbly():
    w = 0.52
    prof = [(0.55, -w * 0.9), (0.78, -w), (0.92, -w * 0.84), (0.94, 0), (0.92, w * 0.84), (0.78, w), (0.55, w * 0.9)]
    tyre = place(lathe(prof, curve=True), r=LAY)
    tyre = cut(tyre, place(cylinder(0.6, 1, 0.03), r=LAY), k=0.03)
    mid = ring(14, place(rbox(0.1, 0.1, 0.09, 0.03), (0.1, 0, 0.95), (0, 0, 0.35)))
    mid2 = ring(14, place(rbox(0.1, 0.1, 0.09, 0.03), (-0.1, 0, 0.95), (0, 0, -0.35)), math.pi / 14)
    sh = ring(14, place(rbox(0.13, 0.085, 0.12, 0.035), (0.4, 0, 0.9), (0, 0.45, 0)), math.pi / 14)
    sh2 = ring(14, place(rbox(0.13, 0.085, 0.12, 0.035), (-0.4, 0, 0.9), (0, -0.45, 0)))
    return union(tyre, mid, mid2, sh, sh2, k=0.03), w


def build(name, tyre, w, spokes, wide, tris):
    b = ((-0.6, -1.08, -1.08), (0.66, 1.08, 1.08))
    r1, r2, nuts = rim(w, spokes, wide)
    ps = [Part('wheel', 'rubber', tyre, b, 0.016, tris), Part('wheel', 'plastic', r1, ((-0.5, -0.7, -0.7), (0.52, 0.7, 0.7)), 0.016, 420),
          Part('wheel', 'trim', r2, ((-0.2, -0.62, -0.62), (0.56, 0.62, 0.62)), 0.013, 620), Part('wheel', 'chrome', nuts, ((0.2, -0.2, -0.2), (0.5, 0.2, 0.2)), 0.008, 100)]
    forge(name, ps, dict(rubber=Look('#2b2a30', 0.82, edge=0.1, paint=tyre_paint)), size=512, lods=(0.26, 0.07))
    preview(name, trim='#ff9a5a', dist=4.6, look_at=(0, 0, 0), size=(480, 480), views=[(60, 12), (20, 14)])


if __name__ == '__main__':
    which = os.environ.get('WHEEL', 'both')
    if which in ('both', 'slick'):
        reset()
        build('wheel_slick', *slick(), 5, 0.085, 900)
    if which in ('both', 'knobbly'):
        reset()
        build('wheel_knobbly', *knobbly(), 6, 0.07, 1500)
