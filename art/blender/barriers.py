"""
Track barriers. Each asset holds a few pieces ('a', 'b', ...) the game repeats
along the walls: z runs along the wall, y = 0 is the ground, +x is one face of it.
Low enough to see over from the kart behind.
"""
import math
import os
import sys

sys.path.insert(0, os.path.dirname(__file__))
from kits import *  # noqa: E402,F403

PAPER, INK, TOMATO, MUSTARD = '#fff5e1', '#231f2b', '#f2452d', '#ffc02e'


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


def pencil():
    """A pencil on its side, 8 long: six flats, a crimped ferrule, a used rubber and a point somebody sharpened with a knife."""
    def hexa(p, r):
        x, y = np.abs(p[..., 0]), np.abs(p[..., 1] - 0.95)
        return np.maximum(y, y * 0.5 + x * 0.8660254) - r

    def body(p):
        # Sharpened: a cone eats into the flats, which leaves the scalloped edge every pencil has.
        cone_ = (np.hypot(p[..., 0], p[..., 1] - 0.95) - (3.98 - p[..., 2]) * 0.62) * 0.85
        return smax(smax(hexa(p, 0.94), cone_, 0.03), -(p[..., 2] + 2.75), 0.03)
    lay = (math.pi / 2, 0, 0)
    ferrule = place(cylinder(0.93, 0.36, 0.05), (0, 0.95, -2.98), lay)
    crimped = lambda p: ferrule(p) + 0.05 * (np.abs(np.abs(p[..., 2] + 2.98) - 0.14) < 0.07)  # noqa: E731
    rubber = place(lathe([(0.2, 0), (0.84, 0), (0.86, 0.45), (0.74, 0.78), (0.45, 0.86), (0.2, 0.8)]), (0, 0.95, -3.2), (-math.pi / 2, 0, 0))

    def paint(px, p, n, ao):
        r = np.hypot(p[:, 0], p[:, 1] - 0.95)
        z = p[:, 2]
        on_cone = (3.98 - z) * 0.62 - 0.05 < r
        tint = np.ones(len(p))
        g = fbm(p * np.array([1, 1, 0.15]), 3, 3, 4)
        dab(px, on_cone, '#e6bd88')
        dab(px, on_cone * g, '#c08f56', 0.7)
        lead = on_cone & (z > 3.35 + 0.05 * np.sin(np.arctan2(p[:, 0], p[:, 1] - 0.95) * 5))
        dab(px, lead, INK, 0.3)
        band = np.abs(np.abs(z + 2.2) - 0.18) < 0.07
        dab(px, band & ~on_cone, MUSTARD)
        flat = ~on_cone & ~band
        # Stamped along both side faces, the right way up from either.
        u = np.where(p[:, 0] > 0, -z, z)
        gold = flat & (np.abs(n[:, 0]) > 0.3) & (p[:, 1] > 0.95) & (text('RACEOFF  2B', 0.62, 0.03)(u - np.where(p[:, 0] > 0, 0.3, -0.3) * -1, (p[:, 1] - 0.95) * 1.1 - 0.46 * (p[:, 1] > 0.95) + 0.0))
        dab(px, gold, '#ffe9b0')
        tint[on_cone | band | gold] = 0
        px['mask'][:, 0] = tint
    looks = dict(lacquer=Look('#ffffff', 0.34, mask='main', paint=paint, edge=0.05), ferrule=Look('#d3b26a', 0.3, 1.0), rubber_=Look('#f58fa0', 0.85, edge=0.08))
    kit('wall_pencil', {'a': [Part('a', 'lacquer', body, ((-1.15, -0.05, -2.8), (1.15, 1.95, 4.0)), 0.035, 300), Part('a', 'ferrule', crimped, ((-1, 0, -3.45), (1, 1.95, -2.5)), 0.03, 130),
                              Part('a', 'rubber_', rubber, ((-0.95, 0, -4.15), (0.95, 1.9, -3.1)), 0.035, 110)]}, looks, size=1024, lods=(0.4, 0.15), extrude=0.1, ao_dist=0.8)


def soap():
    """Hotel soaps set end to end, a bath sponge every few: pale, wet and rounded."""
    bar = place(rbox(0.98, 0.74, 1.62, 0.5), (0, 0.76, 0))
    dish = lambda s: place(ellipsoid(0.62, 0.2, 1.1), (0, 1.52 * (s > 0), 0))  # noqa: E731

    def shellf(p):
        # A scallop pressed into the top, and a seam round the middle where the mould met.
        d = dish(1)(p)
        th = np.arctan2(p[..., 0], p[..., 2] + 1.15)
        return smax(bar(p), -d, 0.08) - 0.012 * np.clip(np.cos(th * 16), 0, 1) * (d < 0.02) + 0.03 * (np.abs(p[..., 1] - 0.76) < 0.035)
    block_ = place(rbox(0.96, 0.8, 1.5, 0.22), (0, 0.8, 0))

    def sponge(p):
        d = block_(p)
        near = np.abs(d) < 0.3
        q = p[near]
        holes = np.maximum(noise(q, 2.6, 3) - 0.66, 0) * 1.1 + np.maximum(noise(q, 5.5, 8) - 0.7, 0) * 0.45
        d = d.copy()
        d[near] += holes
        return d

    def wet(px, p, n, ao):
        px['base'] *= (0.95 + 0.07 * fbm(p * np.array([1, 1, 0.3]), 1.2, 3, 2))[:, None]
        side_ = np.abs(n[:, 0]) > 0.6
        u = np.where(p[:, 0] > 0, -p[:, 2], p[:, 2])
        ink = side_ & text('BUBBLE', 0.6, 0.03)(u, p[:, 1] - 0.76)
        px['mask'][:, 0] = 1
        px['base'][ink] *= 0.72

    def scrub(px, p, n, ao):
        low = p[:, 1] < 0.5 + 0.03 * np.sin(p[:, 2] * 8)
        dab(px, low, '#2fb39a')
        dab(px, noise(p, 5.5, 8) > 0.72, '#e0a01e', None, 0.55)
    looks = dict(soap=Look('#ffffff', 0.24, mask='main', paint=wet, edge=0.03), sponge=Look('#ffd34a', 0.95, paint=scrub, edge=0.05))
    kit('wall_soap', {'a': [Part('a', 'soap', shellf, ((-1.05, -0.02, -1.7), (1.05, 1.62, 1.7)), 0.03, 400)], 'b': [Part('b', 'sponge', sponge, ((-1.05, -0.05, -1.6), (1.05, 1.7, 1.6)), 0.03, 420)]},
        looks, size=1024, lods=(0.35, 0.12), extrude=0.14, ao_dist=0.8)


def stone():
    """Garden pebbles, no two alike, and one in five painted by the toys as a kerb."""
    def pebble(seed, a, b, c, yaw):
        egg = place(ellipsoid(a, b, c), (0, b * 0.82, 0), (0.05 * seed, yaw, 0.06))

        def f(p):
            return smax(egg(p) * 0.9 + 0.32 * (fbm(p, 0.62, 2, seed) - 0.5), -p[..., 1], 0.05)
        return f
    sizes = dict(a=(3, 1.15, 0.98, 1.5, 0.1), b=(5, 1.05, 0.8, 1.42, -0.2), c=(8, 1.2, 1.08, 1.36, 0.3), d=(11, 1.12, 1.0, 1.5, 0.0))

    def rock(base, vein):
        def paint(px, p, n, ao):
            g = fbm(p, 1.3, 3, 6)
            px['base'] *= (0.82 + 0.34 * g)[:, None]
            dab(px, np.abs(np.sin((p[:, 1] * 1.6 + p[:, 2] * 0.5 + g * 1.4) * 3)) < 0.09, vein, None, 0.6)
            # Moss in the damp by the ground.
            dab(px, (1 - step(0.1, 0.5, p[:, 1])) * (noise(p, 3.5, 2) > 0.4), '#6f8f3e', 0.95, 0.75)
        return Look(base, 0.8, paint=paint, edge=0.05)

    def painted(px, p, n, ao):
        g = fbm(p, 1.3, 3, 6)
        wob = p[:, 2] + 0.08 * np.sin(p[:, 1] * 5) + 0.05 * np.sin(p[:, 0] * 7)
        band = (np.floor(wob / 0.72 + 0.5) % 2) == 0
        dab(px, True * np.ones(len(p)), PAPER)
        dab(px, band, TOMATO)
        px['base'] *= (0.93 + 0.1 * g)[:, None]
        dab(px, p[:, 1] < 0.22 + 0.16 * noise(p, 3, 3), '#9a8f80', 0.9)
    looks = dict(ra=rock('#b3a894', '#d8cfbd'), rb=rock('#8f939a', '#b9bcc2'), rc=rock('#c4b193', '#e2d5bb'), rd=Look(PAPER, 0.5, paint=painted, edge=0.04))
    kit('wall_stone', {k: [Part(k, f'r{k}', pebble(*v), ((-1.5, -0.05, -1.9), (1.5, 2.3, 1.9)), 0.035, 260)] for k, v in sizes.items()}, looks, size=1024, lods=(0.4, 0.15), extrude=0.14, ao_dist=0.9)


def block():
    """Nursery bricks: painted ones with the paint worn off the corners, and a bare beech one with a shape pressed into it."""
    base = place(rbox(0.95, 0.88, 1.5, 0.13), (0, 0.88, 0))
    faces = lambda p: np.where(np.abs(p[..., 0]) > 0.7, 1.0, 0.0)  # noqa: E731

    def framed(p):
        # A raised border on each long side.
        inner = np.maximum(np.abs(p[..., 2]) - 1.22, np.abs(p[..., 1] - 0.88) - 0.62)
        return base(p) + 0.05 * step(0.03, -0.03, inner) * faces(p)

    def pressed(p):
        return base(p) + 0.03 * (star2(p[..., 2], p[..., 1] - 0.88, 0.6) & (np.abs(p[..., 0]) > 0.7))

    def gloss(px, p, n, ao):
        # Bare wood where little hands have knocked it.
        e = np.sort(np.stack([0.95 - np.abs(p[:, 0]), 0.88 - np.abs(p[:, 1] - 0.88), 1.5 - np.abs(p[:, 2])], -1), -1)
        worn = (e[:, 1] < 0.13 * noise(p, 2.2, 5)) & (noise(p, 1.1, 9) > 0.5)
        dab(px, worn, '#dcb384', 0.7)
        px['mask'][:, 0] = ~worn
        px['base'] *= (0.94 + 0.08 * fbm(p * np.array([1, 1, 0.12]), 3, 2, 3))[:, None]

    beech = wood('#e2bd8c', '#c3925a', along=2)
    grain = beech.paint

    def shape(px, p, n, ao):
        grain(px, p, n, ao)
        hit = star2(p[:, 2], p[:, 1] - 0.88, 0.6) & (np.abs(n[:, 0]) > 0.5)
        dab(px, hit, TOMATO, 0.4)
        dab(px, (np.abs(np.maximum(np.abs(p[:, 2]) - 1.22, np.abs(p[:, 1] - 0.88) - 0.62)) < 0.05) & (np.abs(n[:, 0]) > 0.5), '#2f62c9', 0.4)
    looks = dict(gloss=Look('#ffffff', 0.36, mask='main', paint=gloss, edge=0.04), bare=Look('#e2bd8c', 0.6, paint=shape, edge=0.05))
    box_ = ((-1, -0.02, -1.55), (1, 1.8, 1.55))
    kit('wall_block', {'a': [Part('a', 'gloss', framed, box_, 0.03, 300)], 'b': [Part('b', 'bare', pressed, box_, 0.03, 220)]}, looks, size=1024, lods=(0.4, 0.15), extrude=0.12, ao_dist=0.8)


def tire():
    """Two old kart tyres, one on the other. Every third stack is painted, so the line reads in the dark."""
    def tyre(y, seed):
        prof = lathe([(0.72, -0.42), (1.1, -0.46), (1.36, -0.36), (1.46, -0.2), (1.47, 0), (1.46, 0.2), (1.36, 0.36), (1.1, 0.46), (0.72, 0.42)])
        hole = cylinder(0.76, 1, 0.05)
        well = lathe([(0.02, -0.25), (1.05, -0.25), (1.1, 0), (1.05, 0.25), (0.02, 0.25)])

        def f(p):
            a = np.arctan2(p[..., 0], p[..., 2])
            r = np.hypot(p[..., 0], p[..., 2])
            zig = np.abs(((a * 22 / (2 * math.pi) + np.abs(p[..., 1]) * 0.9 + seed * 0.3) % 1) - 0.5)
            tread = 0.07 * (zig < 0.13) * (r > 1.3)
            return smax(smax(prof(p), -hole(p), 0.05), -well(p), 0.05) + tread
        return place(f, (0.05 * seed, y, 0.04 * seed), (0, seed, 0))
    stack = union(tyre(0.46, 0), tyre(1.36, 1))

    def rub(tint):
        def paint(px, p, n, ao):
            px['base'] *= (0.85 + 0.4 * fbm(p, 1.6, 3, 4))[:, None]
            r = np.hypot(p[:, 0], p[:, 2])
            dab(px, (r > 1.35) * noise(p, 2.4, 6), '#6a655f', None, 0.35)
            if tint:
                worn = noise(p, 3.1, 7) > 0.88
                px['mask'][:, 0] = (r > 0.8) & ~worn
                px['base'][(r > 0.8) & ~worn] = 1
                px['rough'][(r > 0.8) & ~worn] = 0.5
        return paint
    looks = dict(rubber=Look('#3c3b44', 0.82, paint=rub(False), edge=0.12), painted=Look('#3c3b44', 0.8, mask='main', paint=rub(True), edge=0.06))
    box_ = ((-1.65, -0.05, -1.65), (1.65, 1.95, 1.65))
    kit('wall_tire', {'a': [Part('a', 'rubber', stack, box_, 0.035, 520)], 'b': [Part('b', 'painted', stack, box_, 0.035, 520)]}, looks, size=1024, lods=(0.4, 0.14), extrude=0.12, ao_dist=0.9)


if __name__ == '__main__':
    # Name the ones to make, after `--`; all of them by default.
    wanted = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else ['sugar', 'pencil', 'soap', 'stone', 'block', 'tire']
    for name in wanted:
        reset()
        globals()[name]()
