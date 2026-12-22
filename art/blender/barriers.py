"""
Track barriers. Each asset holds a few pieces ('a', 'b', ...) the game repeats
along the walls: z runs along the wall, y = 0 is the ground, +x is one face of it.
Low enough to see over from the kart behind.
"""
import math
import os
import sys

sys.path.insert(0, os.path.dirname(__file__))
from forge import *  # noqa: E402,F403


def sugar():
    """Sugar lumps set end to end; every few, one still in its paper wrapper, like a kerb stripe."""
    def lump(sx, sy, sz, seed):
        base = place(rbox(sx, sy, sz, 0.16), (0, sy, 0))

        def f(p):
            d = base(p)
            near = np.abs(d) < 0.25
            out = d.copy()
            q = p[near]
            # Pressed grains: broad dents and chipped corners, then a fine crystal bump.
            out[near] = d[near] + 0.06 * (fbm(q, 1.5, 2, seed) - 0.5) + 0.03 * (noise(q, 9, seed) - 0.5)
            return out
        return f
    a = lump(0.86, 0.78, 1.42, 3)
    box_a = ((-1.1, -0.1, -1.6), (1.1, 1.8, 1.6))
    # The wrapped one: a paper band pinched and twisted at both ends.
    body = place(rbox(0.9, 0.82, 1.06, 0.14), (0, 0.82, 0))
    twist = union(*[place(lathe([(0.02, 0.0), (0.2, 0.0), (0.24, 0.1), (0.62, 0.42), (0.6, 0.46), (0.05, 0.3)]), (0, 0.82, s * 1.0), (s * math.pi / 2, 0, 0)) for s in (-1, 1)], k=0.05)

    def pleat(p):
        ang = np.arctan2(p[..., 1] - 0.82, p[..., 0])
        return twist(p) + 0.035 * np.sin(ang * 11) * np.clip((np.abs(p[..., 2]) - 1.0) * 4, 0, 1)
    b = union(body, pleat, k=0.12)

    def grains(px, p, n, ao):
        g = noise(p, 16, 5)
        px['base'] *= (0.93 + 0.1 * g)[:, None]
        px['rough'] = 0.55 + 0.3 * noise(p, 22, 9)

    def paper(px, p, n, ao):
        y, z = p[:, 1], p[:, 2]
        end = step(0.98, 1.02, np.abs(z))
        band = 1 - step(0.4, 0.42, np.abs(z))
        # Printed wrapper: tomato ends, a cream label with a little star of the toys' own.
        px['base'][:] = lin('#e2402c')
        lab = band * (1 - end)
        px['base'] = px['base'] * (1 - lab[:, None]) + lin('#fff1d8') * lab[:, None]
        side = np.abs(n[:, 0]) > 0.6
        top = n[:, 1] > 0.6
        u = np.where(top, p[:, 0], y - 0.82)
        r = np.hypot(u, z)
        th = np.arctan2(u, z)
        star = (r < 0.2 + 0.09 * np.cos(5 * th)) & (side | top)
        px['base'][star] = lin('#12a5a0')
        lines = (np.abs(np.abs(z) - 0.5) < 0.022) & (end < 0.5)
        px['base'][lines] = lin('#fff1d8')
        px['base'] *= (0.95 + 0.08 * fbm(p, 5))[:, None]
    looks = dict(sugar=Look('#fff8ea', 0.7, paint=grains, edge=0.02, ao=0.7), paper=Look('#e2402c', 0.42, paint=paper, edge=0.03))
    forge('wall_sugar', [Part('a', 'sugar', a, box_a, 0.032, 420), Part('b', 'paper', b, ((-1.05, -0.05, -1.55), (1.05, 1.75, 1.55)), 0.026, 620)],
          looks, size=1024, lods=(0.35, 0.1), uv_angle=70, extrude=0.16)
    preview('wall_sugar', dist=7, look_at=(0, 0.7, 0), views=[(50, 22)], size=(640, 480))


if __name__ == '__main__':
    reset()
    sugar()
