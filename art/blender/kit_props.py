"""
The signature props of every track but breakfast. Each fills its footprint in packages/game/src/track/props.ts at
kart height: where the real thing would be narrow at the bottom it stands on something that is not.

Name the kits to make after `--` (desk, bath, garden, toys, garage); all of them by default.
"""
import os
import sys

sys.path.insert(0, os.path.dirname(__file__))
from kits import *  # noqa: E402,F403

PAPER, INK, TOMATO, MUSTARD, LAGOON, SKY, LEAF = '#fff5e1', '#231f2b', '#f2452d', '#ffc02e', '#12a5a0', '#5bb8f0', '#58b84a'
BRASS = Look('#e0ab4c', 0.28, 1.0, edge=0.05)
pi = math.pi


def up(p):
    return np.hypot(p[:, 0], p[:, 2])


def handmade(f=0.5, k=0.07):
    """Paint that is not perfectly even."""
    def paint(px, p, n, ao):
        px['base'] *= (1 - k / 2 + k * fbm(p, f))[:, None]
    return paint


# ---------------------------------------------------------------- desk

STICKS = [(2.4, 0.7, 14.5, 0.13, '#ffc02e'), (0.4, 2.5, 17, -0.02, '#f2452d'), (-2.3, 1.2, 15.6, -0.14, '#5bb8f0'), (-1.2, -2.3, 18, -0.08, '#58b84a')]


def desk():
    turned = lathe([(0.2, 0), (4.55, 0), (4.8, 0.3), (4.85, 1.2), (5.0, 10.6), (4.85, 11), (0.2, 11)])
    ribs = lambda p: turned(p) + 0.07 * (np.cos(np.arctan2(p[..., 0], p[..., 2]) * 26) > 0.3) * (p[..., 1] > 1.6) * (p[..., 1] < 8.4)  # noqa: E731
    cup = cut(ribs, lathe([(0.2, 1.4), (4.1, 1.4), (4.45, 11.4), (0.2, 11.4)]), k=0.12)

    def cup_paint(px, p, n, ao):
        r, y = up(p), p[:, 1]
        band = (y > 8.7) & (r > 4.6)
        dab(px, band, PAPER)
        dab(px, band & (np.abs(((round_(p) * 12 / pi) % 2) - 1) * 0.62 + np.abs(y - 9.7) * 1.1 < 0.5), TOMATO)
        px['mask'][:, 0] = ~band

    def stick(x, z, h, lean, _):
        turn = (z * 0.05, 0, -lean)
        return place(both(cylinder(0.72, h / 2, 0.04), lambda p: (np.hypot(p[..., 0], p[..., 2]) - (h / 2 - p[..., 1]) * 0.36) * 0.9), (x + lean * h * 0.4, 1.5 + h / 2, z), turn)
    sticks = [stick(*s) for s in STICKS]

    def pencils(px, p, n, ao):
        d = np.stack([f(p) for f in sticks], -1).argmin(-1)
        for i, (_, _, h, _, c) in enumerate(STICKS):
            mine = d == i
            y = p[:, 1] - 1.5
            dab(px, mine, c)
            dab(px, mine & (y > h - 2.05 + 0.12 * np.sin(round_(p - np.array([STICKS[i][0], 0, STICKS[i][1]])) * 6)), '#e8c08c')
            dab(px, mine & (y > h - 0.75), INK if i % 2 else c)
    ruler = place(rbox(1.15, 8.6, 0.14, 0.1), (1.7, 10.4, -2.4), (0.05, 0.3, -0.12))

    def marks(px, p, n, ao):
        u, v = p[:, 0] - 1.7 - (p[:, 1] - 10.4) * 0.12, p[:, 1]
        dab(px, (u > 0.35) & (np.abs((v * 2) % 1 - 0.5) < 0.12), INK)
        dab(px, (u > -0.1) & (np.abs((v / 2) % 1 - 0.5) < 0.035), INK)

    # The globe leans on its axis in a full brass ring, on a turned foot as wide as the ball.
    foot = lathe([(0.2, 0), (8.7, 0), (9.0, 0.35), (9.0, 1.7), (8.6, 2.2), (6.6, 2.5), (5.8, 3.0), (3.2, 3.4), (1.9, 4.1), (1.4, 5.6), (0.2, 5.9)])
    lean = (0, 0, -0.41)
    at = (0, 14.1, 0)
    ball = place(sphere(7.7), at)
    ring = union(place(torus(8.45, 0.36), at, (pi / 2, 0, 0)), place(cylinder(0.34, 8.9, 0.1), at, lean), place(sphere(0.75), (8.9 * math.sin(0.41), 14.1 + 8.9 * math.cos(0.41), 0)), place(cylinder(1.0, 0.45, 0.15), (0, 5.8, 0)))

    def world(px, p, n, ao):
        q = (p - np.array(at)) @ rot(*lean)
        lat = np.arcsin(np.clip(q[:, 1] / 7.7, -1, 1))
        lon = np.arctan2(q[:, 0], q[:, 2])
        land = fbm(q, 0.17, 4, 12) + 0.03 * np.cos(lat * 3)
        dab(px, np.abs(lat) > 1.18 + 0.08 * np.sin(lon * 5), '#f7fbff')
        coast = 0.535
        dry = land > coast
        dab(px, (land > coast - 0.025) & ~dry, '#8fd6ec')
        patch = np.floor(fbm(q, 0.32, 1, 4) * 9).astype(int) % 5
        for i, c in enumerate(['#7cc65c', '#f4c64e', '#ef8a5a', '#58a865', '#e9a0b4']):
            dab(px, dry & (patch == i), c)
        dab(px, (np.abs((lon / (pi / 6)) % 1 - 0.5) < 0.012 / np.maximum(np.cos(lat), 0.15)) | (np.abs((lat / (pi / 6)) % 1 - 0.5) < 0.012), '#ffffff', None, 0.45)

    # The mouse is cordless: a tail on the desk would be something to see and not hit.
    top = [(-5.5, 0), (5.5, 0), (5.5, 1.1), (4.9, 2.2), (3.2, 3.2), (0.6, 3.9), (-2.2, 3.9), (-4.4, 3.0), (-5.4, 1.4)]
    hull = both(side(top, 3.5, 0.3, False), plan([(-2.7, -5.2), (2.7, -5.2), (3.4, -3), (3.5, 0), (3.4, 3.4), (2.6, 5.4), (-2.6, 5.4), (-3.4, 3.4), (-3.5, 0), (-3.4, -3)], -0.2, 5, 0.3), front([(-3.5, 0), (3.5, 0), (3.45, 1.4), (2.6, 3.2), (1.2, 3.95), (-1.2, 3.95), (-2.6, 3.2), (-3.45, 1.4)], -6, 6, 0.2), k=0.7)
    hull = groove(hull, lambda p: np.maximum(np.abs(p[..., 0]), 0.6 - p[..., 2]), 0.09, 0.12)
    hull = groove(hull, lambda p: p[..., 2] - 0.6, 0.09, 0.12)
    slot = place(rbox(0.5, 1.2, 1.2, 0.3), (0, 3.7, 3))
    wheel = place(cylinder(0.95, 0.36, 0.12), (0, 2.75, 3), (0, 0, pi / 2))

    def mouse_paint(px, p, n, ao):
        low = p[:, 1] < 0.7
        dab(px, low, '#3d4252')
        px['mask'][:, 0] = ~low
        d = star2(p[:, 0], -p[:, 2] - 2.2, 1.0) & (n[:, 1] > 0.5)
        dab(px, d, MUSTARD)
        px['mask'][d, 0] = 0
    looks = dict(glaze=Look('#ffffff', 0.2, mask='main', paint=cup_paint, edge=0.02), pencil=Look('#ffffff', 0.45, paint=pencils), ruler=Look('#f7d774', 0.4, paint=marks),
                 foot=wood('#8a5430', '#5e3519', along=0), ball=Look('#3f9ed6', 0.3, paint=world, edge=0), brass=BRASS, shell=Look('#ffffff', 0.35, mask='main', paint=mouse_paint, edge=0.03), wheel=Look('#3d4252', 0.7))
    kit('kit_desk', {
        'pencilcup': [Part('pencilcup', 'glaze', cup, ((-5.2, -0.1, -5.2), (5.2, 11.3, 5.2)), 0.1, 900), Part('pencilcup', 'pencil', union(*sticks), ((-5.6, 1.4, -4), (5.6, 20, 4)), 0.09, 520), Part('pencilcup', 'ruler', ruler, ((-1.5, 1.4, -4), (5, 19.5, -0.8)), 0.08, 60)],
        'globe': [Part('globe', 'foot', foot, ((-9.2, -0.1, -9.2), (9.2, 6, 9.2)), 0.16, 620), Part('globe', 'ball', ball, ((-7.9, 6.2, -7.9), (7.9, 22, 7.9)), 0.2, 900), Part('globe', 'brass', ring, ((-9, 5, -1.3), (9, 23.5, 1.3)), 0.12, 620)],
        'mouse': [Part('mouse', 'shell', cut(hull, slot, k=0.1), ((-3.7, -0.1, -5.7), (3.7, 4.1, 5.7)), 0.08, 640), Part('mouse', 'wheel', wheel, ((-0.5, 1.7, 1.9), (0.5, 3.8, 4.1)), 0.06, 110)],
    }, looks, density=dict(pencilcup=1.1, globe=0.95, mouse=1.2), extrude=0.3, ao_dist=5)


# ---------------------------------------------------------------- bath

def bath():
    body = union(place(ellipsoid(3.0, 2.5, 3.05), (0, 2.0, 0.1)), tube([(0, 3.5, -1.2), (0, 4.4, -2.3), (0, 5.8, -3.2)], [1.3, 0.95, 0.4]), k=0.9)
    wings = mirror(place(ellipsoid(0.6, 1.15, 1.9), (2.6, 3.0, -0.4), (0.35, 0, 0.18)))
    duck = both(union(body, place(sphere(2.15), (0, 5.7, 1.0)), wings, k=0.45), lambda p: -p[..., 1], k=0.15)
    beak = union(place(ellipsoid(1.25, 0.42, 1.35), (0, 5.45, 3.2), (0.12, 0, 0)), place(ellipsoid(0.95, 0.3, 1.0), (0, 4.95, 3.0), (-0.12, 0, 0)), k=0.12)
    eye = (0.95, 6.5, 2.55)
    eyes = mirror(place(ellipsoid(0.52, 0.66, 0.36), eye, (0, 0.4, 0)))

    def duck_paint(px, p, n, ao):
        px['mask'][:, 0] = 1
        px['base'] *= (0.95 + 0.06 * fbm(p, 0.6))[:, None]
        cheek = np.hypot(np.abs(p[:, 0]) - 1.6, p[:, 1] - 5.2) < 0.45
        cheek &= p[:, 2] > 1.5
        dab(px, cheek, '#ff8f6b')
        px['mask'][cheek, 0] = 0

    def look(px, p, n, ao):
        dx, dy = np.abs(p[:, 0]) - eye[0], p[:, 1] - eye[1]
        dab(px, np.hypot(dx + 0.05, (dy + 0.02) * 0.85) < 0.36, INK, 0.1)
        dab(px, np.hypot(p[:, 0] - np.sign(p[:, 0]) * eye[0] - 0.12, dy - 0.2) < 0.12, '#ffffff')

    slab_ = place(rbox(5, 1.65, 3.5, 0.85), (0, 1.65, 0))
    lozenge = lambda p: length(np.stack([p[..., 0] * 0.62, p[..., 2]], -1)) - 2.45  # noqa: E731
    bar = lambda p: slab_(p) + 0.16 * step(0.25, -0.1, lozenge(p)) * (p[..., 1] > 2)  # noqa: E731

    def soap_paint(px, p, n, ao):
        px['mask'][:, 0] = 1
        px['base'] *= (0.94 + 0.08 * fbm(p * np.array([0.4, 1, 1]), 0.8, 3, 2))[:, None]
        hit = (n[:, 1] > 0.5) & text('PEARLY', 1.75, 0.04)(p[:, 0], -p[:, 2])
        px['base'][hit] *= 0.72
    r = np.random.default_rng(4)
    suds = [(3.4 + r.uniform(-1.6, 1.0), 3.2 + r.uniform(-0.1, 0.45), -2.0 + r.uniform(-1.0, 1.5), r.uniform(0.4, 1.0)) for _ in range(13)]
    foam = union(*[place(sphere(q[3]), q[:3]) for q in suds], k=0.12)

    flask = lathe([(0.2, 0), (3.5, 0), (3.78, 0.3), (3.8, 1.2), (3.8, 9.2), (3.6, 10.8), (2.9, 12.1), (1.7, 12.8), (1.5, 13.2), (0.2, 13.2)])
    pump = union(lathe([(0.2, 13), (1.75, 13), (1.75, 14.4), (1.45, 14.7), (0.6, 14.8), (0.6, 16.3), (1.5, 16.4), (1.6, 17.3), (1.2, 17.6), (0.2, 17.6)]), tube([(0, 17.0, 0.8), (0, 17.05, 2.6), (0, 16.4, 3.5)], [0.55, 0.45, 0.38]), k=0.15)

    def label(px, p, n, ao):
        a, y = round_(p) * 3.8, p[:, 1]
        px['mask'][:, 0] = 1
        card = (np.maximum(np.abs(a) - 3.9, np.abs(y - 5.6) - 3.1) < 0) & (up(p) > 3.4)
        dab(px, card, PAPER)
        edge = card & (np.maximum(np.abs(a) - 3.6, np.abs(y - 5.6) - 2.8) > -0.12) & (np.maximum(np.abs(a) - 3.6, np.abs(y - 5.6) - 2.8) < 0.06)
        dab(px, edge, LAGOON)
        dab(px, card & text('SPLISH', 2.0, 0.05)(a, y - 6.9), LAGOON)
        for u, v, q in ((-1.9, 4.4, 0.75), (-0.5, 4.0, 0.5), (0.7, 4.7, 0.85), (2.1, 4.1, 0.6)):
            d = np.hypot(a - u, y - v)
            dab(px, card & (np.abs(d - q) < 0.1), SKY)
            dab(px, card & (np.hypot(a - u + q * 0.35, y - v - q * 0.35) < q * 0.2), SKY)
        px['mask'][card, 0] = 0
    looks = dict(duck=Look('#ffffff', 0.22, mask='main', paint=duck_paint, edge=0.02), beak=Look('#ff7a1a', 0.3), eye=Look('#ffffff', 0.12, paint=look, edge=0), soap=Look('#ffffff', 0.3, mask='main', paint=soap_paint, edge=0.03),
                 foam=Look('#ffffff', 0.35, edge=0), flask=Look('#ffffff', 0.22, mask='main', paint=label, edge=0.02), pump=Look('#fbf7ef', 0.35))
    kit('kit_bath', {
        'duck': [Part('duck', 'duck', duck, ((-3.6, -0.05, -4.3), (3.6, 8, 3.4)), 0.075, 1000), Part('duck', 'beak', beak, ((-1.4, 4.4, 1.8), (1.4, 6, 4.7)), 0.05, 220), Part('duck', 'eye', eyes, ((-1.7, 5.7, 1.9), (1.7, 7.3, 3.2)), 0.04, 160)],
        'soap': [Part('soap', 'soap', bar, ((-5.1, -0.1, -3.6), (5.1, 3.4, 3.6)), 0.075, 560), Part('soap', 'foam', foam, ((0.8, 2, -4.2), (5.6, 4.8, 0.8)), 0.07, 420)],
        'bottle': [Part('bottle', 'flask', flask, ((-3.9, -0.1, -3.9), (3.9, 13.3, 3.9)), 0.1, 620), Part('bottle', 'pump', pump, ((-1.9, 12.9, -1.9), (1.9, 17.8, 4)), 0.06, 420)],
    }, looks, size=1024, density=dict(duck=1.2, soap=1, bottle=1), extrude=0.25, ao_dist=4)


# ---------------------------------------------------------------- garden

def garden():
    def tower(x, z, h):
        t = lathe([(0.2, 0), (4.2, 0), (4.2, 3.5), (3.7, 8), (3.55, h - 2.2), (3.9, h - 2), (3.9, h - 0.7), (3.7, h), (0.2, h)])
        gaps = [place(rbox(0.65, 1.2, 5, 0.2), (0, h, 0), (0, k * pi / 3, 0)) for k in range(3)]
        dish = place(cylinder(2.5, 0.9, 0.1), (0, h, 0))
        return place(cut(t, *gaps, dish, k=0.18), (x, 0, z), (0, x, 0))
    spots = [(math.cos(i * pi / 2 + 0.4) * 8.4, math.sin(i * pi / 2 + 0.4) * 8.4, 13.5 + 2 * (i % 2)) for i in range(4)]
    mound = lathe([(0.3, 0), (12.9, 0), (13.0, 0.5), (12.7, 2.4), (11.6, 6.2), (10.4, 7.4), (0.3, 7.8)])
    keep = lathe([(0.2, 0), (5.3, 0), (5.1, 16), (5.7, 16.6), (5.7, 18.6), (5.5, 19.4), (0.2, 19.4)])
    keep = cut(keep, *[place(rbox(0.8, 1.3, 7, 0.2), (0, 19.4, 0), (0, k * pi / 4, 0)) for k in range(4)], place(cylinder(3.9, 1.1, 0.1), (0, 19.4, 0)), k=0.2)

    def arch(a, y, w, h):
        door = front([(-w, 0), (w, 0), (w, h - w), (w * 0.7, h - w * 0.3), (0, h), (-w * 0.7, h - w * 0.3), (-w, h - w)], 4.6, 9, 0.1)
        return place(door, (0, y, 0), (0, a, 0))
    holes = [arch(0, 7.4, 1.7, 4.8), arch(0.5, 12.6, 0.8, 2.6), arch(-0.55, 12.6, 0.8, 2.6), arch(2.4, 12.6, 0.8, 2.6), arch(-2.3, 12.6, 0.8, 2.6)]
    raw = cut(union(mound, *[tower(*s) for s in spots], keep, k=0.5), *holes, k=0.15)
    packed = lambda p: raw(p) + 0.22 * (fbm(p, 0.45, 2, 3) - 0.5)  # noqa: E731

    def sand(px, p, n, ao):
        wet = 1 - step(0.5, 3.6, p[:, 1] + 1.6 * fbm(p, 0.4, 2, 8))
        px['base'] *= (0.9 + 0.2 * fbm(p, 0.5, 3, 2))[:, None]
        dab(px, wet, '#c08a4c', None, 0.65)
        g = noise(p, 5, 3)
        dab(px, g > 0.8, '#fff0cc', None, 0.6)
        dab(px, g < 0.17, '#a8743c', None, 0.55)
        for i, (a, c) in enumerate([(0.0, '#ff9d86'), (1.2, '#fff4e6'), (2.5, '#f7b7c8'), (3.9, '#fff4e6'), (5.1, '#ff9d86')]):
            u = np.angle(np.exp(1j * (round_(p) - a))) * 12.4
            v = p[:, 1] - 3.1
            fan = np.arctan2(u, v + 1.3)
            hit = (np.hypot(u, v + 1.3) < 2.5 + 0.12 * np.cos(fan * 14)) & (np.abs(fan) < 0.85) & (up(p) > 10.6)
            dab(px, hit, c, 0.35)
            dab(px, hit & (np.cos(fan * 14) < -0.45), '#c98a74', None, 0.6)
    stick = place(rbox(0.32, 5, 0.14, 0.1), (0, 23.2, 0))
    flag = lambda p: place(rbox(2.7, 1.7, 0.16, 0.08), (3.0, 26.2, 0))(p - np.stack([0 * p[..., 0], 0 * p[..., 0], 0.35 * np.sin(p[..., 0] * 1.1)], -1)) * 0.85  # noqa: E731

    def flag_paint(px, p, n, ao):
        dab(px, star2(p[:, 0] - 3, p[:, 1] - 26.2, 1.25), PAPER)

    # The pail runs almost straight, so that it is as wide by a kart's wheels as its rim is.
    pail = lathe([(0.2, 0), (5.75, 0), (6.0, 0.3), (6.05, 2.4), (6.2, 2.6), (6.2, 3.1), (6.1, 3.3), (6.25, 9.6), (6.5, 9.9), (6.5, 11.2), (6.3, 11.5), (0.2, 11.5)])
    heap = lambda p: lathe([(0.2, 10), (5.6, 10), (5.6, 11.3), (4.4, 12.6), (2.4, 13.9), (0.2, 14.5)])(p) + 0.4 * (fbm(p, 0.6, 2, 5) - 0.5)  # noqa: E731
    pail = cut(pail, cylinder_at(5.75, 10.6, 2), k=0.12)
    grip = tube([(-6.6, 10.6, 0), (-5.9, 13.2, -3.4), (-3, 15, -5.6), (0, 15.5, -6.2), (3, 15, -5.6), (5.9, 13.2, -3.4), (6.6, 10.6, 0)], 0.38)
    lugs = mirror(place(cylinder(0.85, 0.45, 0.12), (6.6, 10.6, 0), (0, 0, pi / 2)))

    def pail_paint(px, p, n, ao):
        a, y = round_(p), p[:, 1]
        u = ((a * 6.2 / 6.5 + 0.5) % 1 - 0.5) * 6.5
        hit = star2(u, y - 6.6, 1.7) & (up(p) > 5.9)
        dab(px, hit, PAPER)
        px['mask'][:, 0] = ~hit
        px['base'][~hit] *= (0.95 + 0.06 * fbm(p, 0.5)[~hit])[:, None]

    # A gnome on his own patch of lawn.
    turf = lambda p: lathe([(0.2, 0), (4.1, 0), (4.2, 0.4), (4.0, 1.0), (3.2, 1.5), (0.2, 1.8)])(p) + 0.18 * (noise(p, 1.8, 2) - 0.5)  # noqa: E731
    boots = mirror(union(place(ellipsoid(1.15, 0.95, 1.75), (1.35, 1.9, 1.0)), capsule((1.3, 2, 0), (1.2, 3.6, -0.1), 1.0), k=0.3))
    coat = lathe([(0.2, 2.6), (3.3, 2.6), (3.45, 3.1), (3.2, 5.5), (2.7, 7.8), (2.0, 9.4), (0.2, 9.8)])
    arms = mirror(tube([(2.1, 8.7, 0), (3.3, 7.4, 0.7), (2.6, 6.3, 2.6), (1.4, 6.2, 3.2)], [1.05, 1.0, 0.85, 0.75]))
    head = place(sphere(2.1), (0, 10.9, 0.1))
    skin = union(head, place(sphere(0.8), (0, 10.7, 2.3)), mirror(place(sphere(0.8), (0.9, 6.3, 3.4))), mirror(place(ellipsoid(0.4, 0.7, 0.5), (2.1, 10.8, 0.2))), k=0.1)
    beard = union(place(ellipsoid(1.9, 2.2, 0.95), (0, 8.7, 1.75), (0.12, 0, 0)), place(ellipsoid(0.9, 1.6, 0.6), (0, 6.9, 2.6)), mirror(place(ellipsoid(1.2, 0.55, 0.6), (0.85, 10.0, 2.1), (0, 0, -0.3))), k=0.35)
    combed = lambda p: beard(p) + 0.09 * np.sin(p[..., 0] * 6 + np.sin(p[..., 1]) * 1.2)  # noqa: E731
    hat = union(place(torus(2.0, 0.55), (0, 11.95, 0)), tube([(0, 12, 0), (0, 14.4, -0.4), (0, 16.6, -0.2), (0.5, 18.2, 0.9), (1.1, 18.1, 1.9)], [2.25, 1.75, 1.05, 0.6, 0.35]), k=0.4)

    def lawn(px, p, n, ao):
        dab(px, noise(p, 3.5, 5) > 0.55, '#7ecb52')
        for x, z in ((3.0, 2.2), (-3.2, 1.7), (2.6, -2.7), (-2.4, -2.9)):
            d = np.hypot(p[:, 0] - x, p[:, 2] - z)
            dab(px, d < 0.42, '#ffffff')
            dab(px, d < 0.17, MUSTARD)

    def coat_paint(px, p, n, ao):
        y = p[:, 1]
        belt = (np.abs(y - 4.6) < 0.5) & (up(p) < 3.7)
        dab(px, belt, '#5a3820')
        buckle = belt & (np.abs(p[:, 0]) < 0.75) & (p[:, 2] > 1)
        dab(px, buckle, MUSTARD, 0.3)
        dab(px, buckle & (np.abs(p[:, 0]) < 0.42) & (np.abs(y - 4.6) < 0.24), '#5a3820')
        dab(px, y < 3.05, PAPER)

    def face(px, p, n, ao):
        x, y, z = np.abs(p[:, 0]), p[:, 1], p[:, 2]
        dab(px, 1 - step(0.4, 0.95, np.hypot(x, y - 10.7) + 3 * (z < 2)), '#f0705a', None, 0.8)
        dab(px, 1 - step(0.3, 0.7, np.hypot(x - 1.3, y - 10.4) + 3 * (z < 1)), '#f08a70', None, 0.6)
        dab(px, (np.hypot(x - 0.8, (y - 11.3) * 0.8) < 0.24) & (z > 1), INK, 0.12)

    def hat_paint(px, p, n, ao):
        dab(px, p[:, 1] < 12.45, PAPER)
        px['base'] *= (0.93 + 0.1 * fbm(p, 1.2))[:, None]
    looks = dict(sand=Look('#eec88a', 0.92, paint=sand, edge=0.04), wood=wood(), flag=Look(TOMATO, 0.7, paint=flag_paint), pail=Look('#ffffff', 0.32, mask='main', paint=pail_paint, edge=0.03), heap=Look('#eec88a', 0.92, paint=sand),
                 grip=Look(PAPER, 0.4), turf=Look('#4f9e3a', 0.9, paint=lawn), boot=Look('#4a2e22', 0.4), coat=Look('#2f6fb7', 0.5, paint=coat_paint), skin=Look('#f3c39c', 0.55, paint=face), beard=Look('#fbf7ee', 0.75), hat=Look('#e23a2a', 0.6, paint=hat_paint))
    b = 13.2
    kit('kit_garden', {
        'castle': [Part('castle', 'sand', packed, ((-b, -0.1, -b), (b, 19.8, b)), 0.2, 2600), Part('castle', 'wood', stick, ((-0.5, 18, -0.3), (0.5, 28.4, 0.3)), 0.06, 40), Part('castle', 'flag', flag, ((0, 24.2, -0.9), (6, 28.2, 0.9)), 0.08, 160)],
        'bucket': [Part('bucket', 'pail', pail, ((-6.7, -0.1, -6.7), (6.7, 11.7, 6.7)), 0.12, 900), Part('bucket', 'heap', heap, ((-5.9, 9.8, -5.9), (5.9, 14.9, 5.9)), 0.13, 260), Part('bucket', 'grip', union(grip, lugs, k=0.1), ((-7.2, 9.6, -6.8), (7.2, 16, 1)), 0.09, 460)],
        'gnome': [Part('gnome', 'turf', turf, ((-4.4, -0.1, -4.4), (4.4, 2, 4.4)), 0.1, 260), Part('gnome', 'boot', boots, ((-2.6, 0.9, -1.2), (2.6, 4.2, 2.9)), 0.08, 180), Part('gnome', 'coat', union(coat, arms, k=0.25), ((-4.4, 2.5, -3.6), (4.4, 10, 4.2)), 0.09, 620),
                  Part('gnome', 'skin', skin, ((-2.7, 5.4, -2.2), (2.7, 13.1, 4.3)), 0.07, 420), Part('gnome', 'beard', combed, ((-2.3, 5.1, 0.6), (2.3, 11, 3.4)), 0.06, 380), Part('gnome', 'hat', hat, ((-2.7, 11.3, -2.7), (2.7, 19, 2.7)), 0.08, 420)],
    }, looks, density=dict(castle=0.75, bucket=1, gnome=1.3), extrude=0.35, ao_dist=5)


def cylinder_at(r, y0, h):
    return place(cylinder(r, h, 0.08), (0, y0 + h, 0))


# ---------------------------------------------------------------- toys

def toys():
    # The bear sits on a round cushion, which is what a kart runs into.
    pad = union(place(torus(8.4, 1.55), (0, 1.6, 0)), place(cylinder(8.6, 1.35, 0.3), (0, 1.5, 0)), k=0.8)
    pad = groove(pad, lambda p: p[..., 1] - 1.6, 0.16, -0.14)
    s = 2.0
    bodyf = place(ellipsoid(5.6, 6.6, 5.0), (0, 6.6 + s, -1.0), (-0.12, 0, 0))
    legs = mirror(capsule((3.1, 2.9 + s, 0), (4.4, 2.6 + s, 5.2), 2.5, 2.35))
    armsf = mirror(tube([(4.4, 10.6 + s, -0.4), (6.5, 8.2 + s, 1.4), (6.4, 5.4 + s, 3.2)], [1.9, 1.8, 1.75]))
    headf = union(place(ellipsoid(5.0, 4.6, 4.5), (0, 16.2 + s, 0)), mirror(place(ellipsoid(2.0, 2.0, 1.1), (3.8, 20 + s, -0.3), (0, 0, -0.3))), k=0.5)
    bear = union(bodyf, legs, armsf, headf, k=0.6)
    plush = lambda p: bear(p) + 0.16 * (noise(p, 1.9, 3) - 0.5)  # noqa: E731
    snout = place(ellipsoid(2.4, 1.8, 1.9), (0, 14.9 + s, 3.7))
    nose = union(place(ellipsoid(0.95, 0.65, 0.55), (0, 15.8 + s, 5.45)), mirror(place(ellipsoid(0.62, 0.66, 0.4), (1.85, 17.2 + s, 4.2))))
    bow = union(place(ellipsoid(0.95, 0.85, 0.75), (0, 11.9 + s, 4.0)), mirror(place(ellipsoid(2.1, 1.35, 0.7), (2.1, 12.1 + s, 3.7), (0, 0.3, 0.25))), k=0.2)

    def fur(px, p, n, ao):
        x, y, z = np.abs(p[:, 0]), p[:, 1] - s, p[:, 2]
        g = fbm(p, 1.4, 3, 6)
        px['base'] *= (0.82 + 0.34 * g)[:, None]
        pale = (((x / 3.7) ** 2 + ((y - 6.4) / 4.3) ** 2 < 1) & (z > 1.5)) | (((x - 4.5) ** 2 + (y - 2.6) ** 2 < 2.9) & (z > 6.4)) | ((np.hypot(x - 3.8, y - 20) < 1.25) & (z > 0.2))
        dab(px, pale, '#f3d8ab')
        dab(px, pale * (g < 0.42), '#d9b27c', None, 0.6)
        # One seam up the tummy and a patch on the knee: well loved.
        dab(px, (x < 0.09) & (y > 2.6) & (y < 10.4) & (z > 1.5), '#7d5230')
        patch = np.maximum(np.abs(p[:, 0] + 3.9), np.abs(p[:, 2] - 3.2)) < 1.05
        patch &= (n[:, 1] > 0.4) & (y < 6)
        dab(px, patch, '#4a86d8')
        dab(px, patch & (((p[:, 0] * 2.4) % 1 < 0.3) | ((p[:, 2] * 2.4) % 1 < 0.3)), '#bcd9ff')

    def muzzle(px, p, n, ao):
        x, y = np.abs(p[:, 0]), p[:, 1] - s
        smile = np.abs(np.hypot(x - 0.75, y - 14.9) - 0.75) < 0.1
        dab(px, ((x < 0.09) & (y < 15.6) & (y > 14.7)) | (smile & (y < 14.9)), INK)

    def shine(px, p, n, ao):
        dab(px, (np.hypot(p[:, 0] - np.sign(p[:, 0]) * 1.85 + 0.15, p[:, 1] - s - 17.45) < 0.17), '#ffffff')

    def quilt(px, p, n, ao):
        a = round_(p)
        slice_ = np.floor((a + pi) / (pi / 4)).astype(int) % 4
        for i, c in enumerate([SKY, PAPER, MUSTARD, PAPER]):
            dab(px, slice_ == i, c)
        dab(px, np.abs(p[:, 1] - 1.6) < 0.26, TOMATO)
        px['base'] *= (0.93 + 0.1 * noise(p, 2.4))[:, None]

    hoop = [('#f2452d', 4.95, 1.45), ('#ff8c2e', 4.5, 1.35), ('#ffc02e', 4.0, 1.25), ('#58b84a', 3.5, 1.15), ('#3f8fe0', 3.0, 1.05)]
    stack, y, bands = [], 1.6, []
    for c, R, r in hoop:
        y += r * 0.9
        stack.append(place(torus(R - r, r), (0, y, 0)))
        stack.append(cylinder_at(R - r, y - r * 0.85, r * 0.85))
        bands.append((y + r * 0.9, c))
        y += r * 0.9
    base = lathe([(0.2, 0), (4.7, 0), (5.0, 0.35), (5.0, 1.3), (4.7, 1.7), (0.2, 1.8)])
    knob = lathe([(0.2, y - 0.4), (1.2, y - 0.4), (1.4, y), (2.0, y + 0.8), (2.1, y + 1.7), (1.5, y + 2.6), (0.2, y + 3)])

    def stripes(px, p, n, ao):
        yy = p[:, 1]
        lo = -9
        for top, c in bands:
            dab(px, (yy > lo) & (yy <= top), c)
            lo = top
        px['base'] *= (0.95 + 0.07 * fbm(p, 0.5))[:, None]
    looks = dict(fur=Look('#b98048', 0.92, paint=fur, edge=0.1), pale=Look('#f3d8ab', 0.9, paint=muzzle), black=Look(INK, 0.1, paint=shine, edge=0), bow=Look(TOMATO, 0.55, paint=handmade()), quilt=Look(PAPER, 0.85, paint=quilt), ring=Look(PAPER, 0.28, paint=stripes, edge=0.02),
                 base=wood('#e2bd8c', '#c3925a', along=0), knob=Look(TOMATO, 0.28))
    kit('kit_toys', {
        'teddy': [Part('teddy', 'quilt', pad, ((-10.2, -0.1, -10.2), (10.2, 3.6, 10.2)), 0.17, 700), Part('teddy', 'fur', plush, ((-8.6, 1.6, -6.6), (8.6, 24.6, 8.2)), 0.2, 2100), Part('teddy', 'pale', snout, ((-2.6, 14.9, 1.6), (2.6, 18.9, 5.8)), 0.1, 180),
                  Part('teddy', 'black', nose, ((-2.7, 16.9, 3.6), (2.7, 20, 6.2)), 0.05, 200), Part('teddy', 'bow', bow, ((-4.4, 12, 2.4), (4.4, 15.9, 5)), 0.09, 300)],
        'rings': [Part('rings', 'base', base, ((-5.2, -0.1, -5.2), (5.2, 2, 5.2)), 0.1, 180), Part('rings', 'ring', union(*stack), ((-5.2, 1.5, -5.2), (5.2, y + 0.1, 5.2)), 0.1, 1100), Part('rings', 'knob', knob, ((-2.3, y - 0.5, -2.3), (2.3, y + 3.2, 2.3)), 0.08, 200)],
    }, looks, density=dict(teddy=0.85, rings=1), extrude=0.35, ao_dist=5)


# ---------------------------------------------------------------- garage

def garage():
    hoops = [0.35, 6.1, 11.9, 17.6]
    can = lathe([(0.2, 0), (5.85, 0), (6, 0.35), (5.85, 0.75), (5.75, 1), (5.75, 5.7), (6, 6.1), (5.75, 6.5), (5.75, 11.5), (6, 11.9), (5.75, 12.3), (5.75, 17), (6, 17.4), (5.9, 17.9), (5.55, 17.9), (5.45, 17.4), (0.2, 17.4)])
    can = union(can, place(cylinder(1.15, 0.35, 0.1), (3.3, 17.6, 0)), place(cylinder(0.7, 0.3, 0.1), (-3.2, 17.6, 1.5)))

    def drum_paint(px, p, n, ao):
        a, y = round_(p), p[:, 1]
        x = np.angle(np.exp(1j * a)) * 5.8
        out = up(p) > 5.4
        g = fbm(p, 0.5, 3, 4)
        stripe = out & (y > 6.6) & (y < 11.4)
        dab(px, stripe, PAPER)
        for s_ in (0, pi):
            u = np.angle(np.exp(1j * (a - s_))) * 5.8
            dab(px, stripe & text('FIZZOL', 2.7, 0.06)(u, y - 9.4), INK)
            dab(px, stripe & text('kart oil', 1.35, 0.03)(u, y - 7.5), TOMATO)
        near = np.min(np.stack([np.abs(y - h) for h in hoops]), 0)
        rust = (near < 0.35) * noise(p, 1.6, 6) + (g > 0.66) * 0.4 * noise(p, 2.8, 7)
        scuff = rust > 0.56
        dab(px, scuff, '#8a4a2a', 0.85)
        px['mask'][:, 0] = ~(stripe | scuff)
        px['base'] *= (0.9 + 0.16 * g)[:, None]

    tray = place(rbox(13, 4.7, 7, 0.55), (0, 4.7, 0))
    tray = groove(tray, lambda p: np.maximum(np.abs(p[..., 1] - 4.4) - 2.6, np.abs(p[..., 0]) - 11.2), 0.16, 0.14)
    lid = both(place(rbox(13, 2.6, 7, 0.55), (0, 11.4, 0)), side([(-7, 9.6), (7, 9.6), (7, 11.4), (5, 13.4), (-5, 13.4), (-7, 11.4)], 13, 0.2), k=0.3)
    steel = union(*[place(rbox(1.3, 1.7, 0.4, 0.2), (x, 9.3, 7.1)) for x in (-8.5, 8.5)], *[place(rbox(1.3, 0.6, 1.5, 0.25), (x, 13.6, 0)) for x in (-7, 7)], *[place(rbox(0.9, 0.9, 0.35, 0.2), (x, 1.2, 6.9)) for x in (-11.8, 11.8)])
    bar = tube([(-7, 13.6, 0), (-6.8, 15.6, 0), (-5, 16.4, 0), (5, 16.4, 0), (6.8, 15.6, 0), (7, 13.6, 0)], [0.55, 0.55, 0.8, 0.8, 0.55, 0.55])

    def red(px, p, n, ao):
        g = fbm(p, 0.45, 3, 2)
        px['base'] *= (0.9 + 0.16 * g)[:, None]
        face = np.abs(n[:, 2]) > 0.5
        u = p[:, 0] * np.sign(p[:, 2])
        dab(px, face & text('GRIP & SONS', 2.5, 0.04)(u, p[:, 1] - 4.5), PAPER)
        e = np.sort(np.stack([13 - np.abs(p[:, 0]), 7 - np.abs(p[:, 2]), np.minimum(p[:, 1], np.abs(9.4 - p[:, 1]))], -1), -1)
        dab(px, (e[:, 1] < 0.55 * noise(p, 1.3, 5)) & (noise(p, 0.7, 3) > 0.52), '#b9bcc4', 0.35)
        # Somebody's stickers.
        dab(px, face & star2(u - 9.2, p[:, 1] - 3.4, 1.3), MUSTARD)

    skirt = plan([(math.cos(i * pi / 4 + pi / 8) * 2.3, math.sin(i * pi / 4 + pi / 8) * 2.3) for i in range(8)], 0, 0.7, 0.12)
    spire = lathe([(0.05, 0.6), (1.75, 0.6), (1.6, 1.0), (0.42, 8.6), (0.3, 8.8), (0.05, 8.8)])

    def bands_(px, p, n, ao):
        y = p[:, 1]
        dab(px, ((y > 2.7) & (y < 4.3)) | ((y > 5.5) & (y < 6.7)), '#fdfaf0', 0.3)
        dab(px, noise(p, 1.9, 4) > 0.8, '#7a4a3a', None, 0.35)
    looks = dict(drum=Look('#ffffff', 0.4, mask='main', paint=drum_paint, edge=0.05), red=Look('#d8321f', 0.32, paint=red, edge=0.03), steel=Look('#c9ccd4', 0.28, 1.0), grip=Look('#2d2b36', 0.75), rubber=Look('#33323c', 0.8, edge=0.1), cone=Look('#ff6a1f', 0.45, paint=bands_, edge=0.03))
    kit('kit_garage', {
        'drum': [Part('drum', 'drum', can, ((-6.2, -0.1, -6.2), (6.2, 18.1, 6.2)), 0.12, 1000)],
        'toolbox': [Part('toolbox', 'red', union(tray, lid), ((-13.2, -0.1, -7.2), (13.2, 14.2, 7.2)), 0.14, 620), Part('toolbox', 'steel', steel, ((-12.9, 0.2, -1.7), (12.9, 14.4, 7.7)), 0.09, 420), Part('toolbox', 'grip', bar, ((-7.8, 13, -1), (7.8, 17.4, 1)), 0.1, 300)],
        'cone': [Part('cone', 'rubber', skirt, ((-2.4, -0.05, -2.4), (2.4, 0.8, 2.4)), 0.05, 100), Part('cone', 'cone', spire, ((-1.9, 0.5, -1.9), (1.9, 8.9, 1.9)), 0.05, 260)],
    }, looks, size=1024, density=dict(drum=1, toolbox=0.85, cone=1.4), extrude=0.3, ao_dist=5)


if __name__ == '__main__':
    wanted = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else ['desk', 'bath', 'garden', 'toys', 'garage']
    for name in wanted:
        reset()
        globals()[name]()
