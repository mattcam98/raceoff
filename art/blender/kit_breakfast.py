"""The breakfast table's biggest things. Each fills its footprint in packages/game/src/track/props.ts at kart height."""
import os
import sys

sys.path.insert(0, os.path.dirname(__file__))
from kits import *  # noqa: E402,F403

CREAM, TOMATO, BLUE, LEAF, MINT = '#fff4e0', '#ee4a33', '#2b6fd0', '#5cb548', '#7fd0c0'


# ---------------------------------------------------------------- milk

def carton():
    """11 square, 18 to the shoulders, 23.5 to the top of its crimped fin."""
    w = 5.5
    body = place(rbox(w, 9, w, 0.35), (0, 9, 0))
    roof = side([(-w + 0.05, 17.6), (w - 0.05, 17.6), (0.35, 22.2), (-0.35, 22.2)], w - 0.05, 0.12)
    # Folded card: the gable ends are tucked in, the fin stands up and is crimped.
    tuck = [place(front([(-4.6, 17.9), (4.6, 17.9), (0, 21.6)], -0.6, 0.6), (s * (w + 0.12), 0, 0), (0, math.pi / 2, 0)) for s in (-1, 1)]
    fin = place(rbox(w - 0.05, 1.15, 0.3, 0.1), (0, 22.4, 0))
    crimp = lambda p: fin(p) + 0.05 * np.sin(p[..., 0] * 7) * (p[..., 1] > 21.9)  # noqa: E731
    return union(cut(union(body, roof, k=0.12), *tuck, k=0.15), crimp, k=0.12)


def carton_paint(px, p, n, ao):
    x, y, z = p.T
    front_, back = n[:, 2] > 0.6, n[:, 2] < -0.6
    sides = np.abs(n[:, 0]) > 0.6
    wall = y < 17.9
    u = np.where(front_, x, np.where(back, -x, np.where(n[:, 0] > 0, -z, z)))
    # Rolling fields and a sky-blue roof.
    hill = 4.2 + 0.9 * np.sin(u * 0.55 + 1) + 0.35 * np.sin(u * 1.3)
    dab(px, wall & (y < hill + 1.3 + 0.5 * np.sin(u * 0.8 + 3)), '#8fd06a')
    dab(px, wall & (y < hill), LEAF)
    dab(px, y > 17.2 + 0.12 * np.sin(u * 1.7), BLUE)
    dab(px, (y > 17.9) & (np.abs(n[:, 0]) > 0.6), CREAM)
    dab(px, y > 21.7, TOMATO)
    label = (front_ | back) & wall
    dab(px, label & text('MILK', 4.4, 0.06)(u, y - 11.2), BLUE)
    dab(px, label & text('Daisy Dell', 1.75, 0.045)(u, y - 14.9), TOMATO)
    for ux, uy, r in ((-3.3, 6.6, 0.8), (3.1, 7.0, 0.95), (0.3, 6.4, 0.65)):
        a = np.arctan2(u - ux, y - uy)
        d = np.hypot(u - ux, y - uy)
        dab(px, label & (d < r * (0.75 + 0.25 * np.abs(np.cos(a * 4)))), '#ffffff')
        dab(px, label & (d < r * 0.34), '#ffc02e')
    # The sides are the cow.
    blot = fbm(np.stack([u, y, np.zeros_like(u)], -1), 0.27, 2, 7)
    dab(px, sides & wall & (y > hill + 1.6) & (y < 16.6) & (blot > 0.55), '#2b2733')
    px['base'] *= (0.97 + 0.05 * noise(p, 1.4))[:, None]


# ---------------------------------------------------------------- mug

def mug():
    """Radius 5.5, 10.4 tall. The handle clears a kart's roof, so it may stand out past the footprint."""
    out = lathe([(0.2, 0.12), (4.0, 0.12), (4.2, 0), (4.75, 0), (5.1, 0.5), (5.42, 2.2), (5.5, 5), (5.42, 8), (5.38, 10.1), (5.2, 10.4), (0.2, 10.4)])
    inner = lathe([(0.2, 1.2), (4.2, 1.3), (4.75, 2.2), (4.85, 5), (4.8, 10.1), (4.98, 10.7), (0.2, 10.7)])
    handle = tube([(4.9, 8.7, 0), (7.3, 8.9, 0), (8.6, 7.2, 0), (8.0, 4.9, 0), (4.9, 3.9, 0)], [0.85, 0.72, 0.72, 0.75, 0.95])
    return cut(union(out, handle, k=0.5), inner, k=0.12)


def mug_paint(px, p, n, ao):
    r = np.hypot(p[:, 0], p[:, 2])
    y, a = p[:, 1], round_(p)
    inside = ((r < 5.05) & (y > 1.1) & (n[:, 0] * p[:, 0] + n[:, 2] * p[:, 2] < 0.2 * r)) | (y > 10.15)
    foot = y < 0.6
    band = (np.abs(y - 2.3 - 0.05 * np.sin(a * 5)) < 0.16) & (r < 5.7)
    # A potter's heart, front and back.
    u = np.where(p[:, 2] > 0, p[:, 0], -p[:, 0]) / 2.1
    v = (y - 6.0) / 2.1
    heart = ((u * u + v * v - 0.62) ** 3 - 1.3 * u * u * v * v * v < 0) & (np.abs(p[:, 2]) > 3.5) & (r < 5.8) & ~inside
    plain = inside | foot | band | heart
    dab(px, plain, CREAM)
    dab(px, foot & (n[:, 1] < -0.3), '#d3b48c', 0.9)
    px['mask'][:, 0] = ~plain
    speck = noise(p, 3.4, 4) > 0.86
    dab(px, speck & ~inside, '#6b4a3a', None, 0.45)
    px['rough'] = px['rough'] + 0.05 * noise(p, 1.1)


def latte(px, p, n, ao):
    x, z = p[:, 0], p[:, 2]
    r = np.hypot(x, z)
    dab(px, r > 4.35 + 0.1 * np.sin(np.arctan2(x, z) * 9), '#a9693c')
    # A leaf poured in milk.
    u, v = np.abs(x), z + 0.4
    for k in range(5):
        c = 1.9 - k * 0.95
        w = 2.4 - k * 0.42
        d = np.hypot(u / w, (v - c + u * 0.45) / 0.6) - 1
        dab(px, 1 - step(-0.25, 0.1, np.abs(d + 0.25) - 0.18), '#fbeed8')


# ---------------------------------------------------------------- teapot

def teapot():
    """Belly radius 9 at kart height, 15 tall. Spout and handle leave it above a kart's roof."""
    belly = lathe([(0.3, 0), (5.6, 0), (6.1, 0.35), (6.3, 1.0), (7.9, 2.2), (8.9, 4.2), (9.0, 6.2), (8.3, 8.6), (6.7, 10.5), (5.0, 11.3), (4.7, 11.5), (0.3, 11.5)])
    spout = tube([(7.0, 5.0, 0), (10.2, 6.2, 0), (11.7, 9.0, 0), (13.3, 11.6, 0)], [2.3, 1.7, 1.15, 0.95])
    mouth = place(cylinder(0.62, 1.6, 0.1), (13.7, 12.4, 0), (0, 0, -0.55))
    handle = tube([(-7.2, 9.9, 0), (-10.4, 11.3, 0), (-12.9, 9.4, 0), (-12.4, 6.2, 0), (-8.6, 4.6, 0)], [1.0, 0.8, 0.85, 0.8, 0.95])
    lid = lathe([(0.3, 11.1), (4.75, 11.1), (4.95, 11.35), (4.7, 11.7), (3.4, 12.6), (1.5, 13.1), (0.75, 13.25), (0.7, 13.5), (1.35, 14.0), (1.45, 14.6), (1.0, 15.2), (0.3, 15.35)])
    return cut(union(belly, spout, handle, k=0.7), mouth, k=0.1), lid


def teapot_paint(px, p, n, ao):
    x, y, z = p.T
    r = np.hypot(x, z)
    a = np.arctan2(z, x)
    body = (r < 9.2) & (y < 11.2)
    # Dabbed spots, staggered row by row, smaller towards the top.
    row = np.round((y - 2.6) / 2.05)
    yy = 2.6 + row * 2.05
    n_ = np.array([14, 14, 14, 12, 10])[np.clip(row, 0, 4).astype(int)]
    ph = a * n_ / (2 * math.pi) + 0.5 * (row % 2)
    da = (ph - np.round(ph)) * 2 * math.pi / n_ * r
    size = np.array([0.6, 0.72, 0.72, 0.6, 0.46])[np.clip(row, 0, 4).astype(int)]
    dab(px, body & (row >= 0) & (row <= 4) & (np.hypot(da, (y - yy) * 1.15) < size), CREAM)
    dab(px, (y < 0.95) & (r < 7), CREAM)
    gold = ((np.abs(y - 1.1) < 0.16) & (r < 7.2)) | ((np.abs(y - 11.3) < 0.2) & (r > 4.5) & (r < 6)) | ((x > 12.2) & (y > 10.9 - (x - 12.2) * 0.4) & (np.hypot(x - 13.3, y - 11.6) < 1.05)) | ((r < 1.7) & (y > 13.4))
    dab(px, gold, '#e2ab45', 0.25)
    px['metal'][gold] = 1
    px['base'] *= (0.96 + 0.07 * fbm(p, 0.35))[:, None]


# ---------------------------------------------------------------- toaster

BREAD = [(-5.4, 0), (5.4, 0), (5.7, 0.4), (5.6, 6.2), (6.6, 7.4), (6.4, 9.4), (4.6, 10.4), (0, 10.9), (-4.6, 10.4), (-6.4, 9.4), (-6.6, 7.4), (-5.6, 6.2), (-5.7, 0.4)]


def toaster():
    shellf = plan([(-11.9, -4.4), (-10.6, -6.6), (-7, -7), (7, -7), (10.6, -6.6), (11.9, -4.4), (11.9, 4.4), (10.6, 6.6), (7, 7), (-7, 7), (-10.6, 6.6), (-11.9, 4.4)], 0.9, 14, 0.1)
    dome = front([(-12, 0.9), (12, 0.9), (12, 8.6), (11, 12), (8.4, 13.8), (0, 14.2), (-8.4, 13.8), (-11, 12), (-12, 8.6)], -7, 7, 0.1)
    round_top = side([(-7, 0.9), (7, 0.9), (7, 10), (6.2, 13), (4.4, 14.1), (-4.4, 14.1), (-6.2, 13), (-7, 10)], 12, 0.1)
    body = both(shellf, dome, round_top, k=1.2)
    slots = [place(rbox(7.6, 3, 1.05, 0.4), (0, 14, z)) for z in (-2.9, 2.9)]
    slit = place(rbox(0.6, 3.6, 0.35, 0.15), (12, 7.6, 0))
    body = cut(body, *slots, slit, k=0.15)
    # A pressed line round the middle, as steel ones have.
    body = groove(body, lambda p: p[..., 1] - 10.4, 0.18, 0.14)
    trim = union(both(grow(both(shellf, dome, round_top, k=1.2), 0.12), lambda p: np.abs(p[..., 1] - 2.0) - 0.55, k=0.1), *[both(place(rbox(8.1, 0.35, 1.5, 0.3), (0, 14.05, z)), lambda p, z=z: -place(rbox(7.4, 3, 0.95, 0.4), (0, 14, z))(p), k=0.08) for z in (-2.9, 2.9)])
    feet = union(*[place(cylinder(1.1, 0.55, 0.12), (x, 0.55, z)) for x in (-9, 9) for z in (-4.6, 4.6)], place(rbox(10.6, 0.3, 5.6, 0.2), (0, 0.75, 0)))
    knobs = union(place(rbox(0.55, 0.5, 1.7, 0.35), (12.35, 10.2, 0)), place(cylinder(1.25, 0.4, 0.15), (11.9, 4.2, -3.8), (0, 0, math.pi / 2)))
    bread = [place(front(BREAD, -0.62, 0.62, 0.45, True), (0, 7.4, z), (0, 0, t)) for z, t in ((-2.9, 0.03), (2.9, -0.05))]
    return body, trim, feet, knobs, union(*bread)


def enamel(px, p, n, ao):
    px['base'] *= (0.96 + 0.06 * fbm(p, 0.3))[:, None]
    face = np.abs(n[:, 2]) > 0.5
    x = p[:, 0] * np.sign(p[:, 2])
    dab(px, face & text('Toastmaid', 2.3, 0.03)(x + 4.6, p[:, 1] - 7.6), CREAM)


def bread_paint(px, p, n, ao):
    zz = np.where(p[:, 2] > 0, 2.9, -2.9)
    crumb = np.abs(n[:, 2]) > 0.75
    q = p * np.array([1, 1, 0.3])
    g = fbm(q, 0.9, 3, 3)
    rim = np.maximum(np.abs(p[:, 0]) - 4.9, p[:, 1] - 16.6)
    dab(px, crumb, '#e6b06a')
    dab(px, crumb * step(-1.8, 0.4, rim + 1.4 * (g - 0.5)), '#b9702f')
    dab(px, crumb & (noise(q, 2.6, 8) > 0.8), '#c98d4a', None, 0.6)
    px['rough'] = 0.75 + 0.15 * (np.abs(p[:, 2] - zz) < 0.4)


if __name__ == '__main__':
    reset()
    pot, lid = teapot()
    body, trim, feet, knobs, bread = toaster()
    things = {
        'carton': [Part('carton', 'card', carton(), ((-5.7, -0.1, -5.7), (5.7, 23.8, 5.7)), 0.1, 700)],
        'mug': [Part('mug', 'glaze', mug(), ((-5.6, -0.1, -5.6), (9.5, 10.6, 5.6)), 0.09, 1100),
                Part('mug', 'latte', place(cylinder(4.9, 0.15, 0.05), (0, 8.9, 0)), ((-5, 8.6, -5), (5, 9.2, 5)), 0.09, 90)],
        'teapot': [Part('teapot', 'teal', pot, ((-14, -0.1, -9.2), (14.6, 13, 9.2)), 0.15, 1500), Part('teapot', 'teal', lid, ((-5.1, 11, -5.1), (5.1, 15.5, 5.1)), 0.1, 460)],
        'toaster': [Part('toaster', 'enamel', body, ((-12.1, 0.8, -7.1), (12.1, 14.4, 7.1)), 0.13, 1300), Part('toaster', 'chrome', trim, ((-12.3, 1.2, -7.3), (12.3, 14.6, 7.3)), 0.1, 900),
                    Part('toaster', 'rubber', feet, ((-10.8, -0.1, -5.9), (10.8, 1.3, 5.9)), 0.12, 200), Part('toaster', 'knob', knobs, ((11.4, 2.8, -5.2), (13.1, 10.9, 1.9)), 0.07, 220),
                    Part('toaster', 'bread', bread, ((-7.2, 7, -3.8), (7.2, 18.8, 3.8)), 0.1, 760)],
    }
    looks = dict(card=Look(CREAM, 0.55, paint=carton_paint, edge=0.03), glaze=Look('#ffffff', 0.18, mask='main', paint=mug_paint, edge=0.02), latte=Look('#c98f5c', 0.3, paint=latte, edge=0),
                 teal=Look('#1f9fb0', 0.14, paint=teapot_paint, edge=0.02), enamel=Look(MINT, 0.16, paint=enamel, edge=0.02), knob=Look(CREAM, 0.35), bread=Look('#a35f27', 0.8, paint=bread_paint, edge=0.05))
    kit('kit_breakfast', things, looks, density=dict(carton=1.25, mug=1.2, teapot=0.9, toaster=0.85), extrude=0.3, ao_dist=5)
