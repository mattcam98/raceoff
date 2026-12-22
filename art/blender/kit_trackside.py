"""What the toys built to run a race: the start gantry, corner signs, bunting, flags, and the crowd on its cotton reels."""
import os
import sys

sys.path.insert(0, os.path.dirname(__file__))
from kits import *  # noqa: E402,F403

TOMATO, MUSTARD, LAGOON, SKY, LEAF, PAPER, INK, CARD = '#f2452d', '#ffc02e', '#12a5a0', '#5bb8f0', '#58b84a', '#fff5e1', '#231f2b', '#c99b63'

# Half the length of the gantry's board: made for a road 28.8 wide.
BOARD = 17.4


def reel(r=1.7, h=3.4, thread=1.25):
    """A wooden cotton reel, its thread wound between two flanges."""
    body = lathe([(0.3, 0), (r - 0.08, 0), (r, 0.08), (r, 0.34), (r * 0.72, 0.62), (r * 0.6, 0.8), (r * 0.6, h - 0.8), (r * 0.72, h - 0.62), (r, h - 0.34), (r, h - 0.08), (r - 0.08, h), (0.3, h)])
    base = lathe([(0.3, 0.66), (thread * 0.92, 0.7), (thread, 0.9), (thread, h - 0.9), (thread * 0.92, h - 0.7), (0.3, h - 0.66)])

    def wound(p):
        ang = np.arctan2(p[..., 0], p[..., 2])
        return base(p) + 0.035 * np.sin((p[..., 1] * 5.2 + ang / (2 * math.pi)) * 2 * math.pi)
    return body, wound


def straw_paint(px, p, n, ao):
    twist = (p[:, 1] * 0.55 + round_(p) / (2 * math.pi)) % 1
    dab(px, step(0.0, 0.03, twist) * (1 - step(0.47, 0.5, twist)), TOMATO)
    px['base'] *= (0.96 + 0.06 * noise(p, 6))[:, None]


def board_paint(px, p, n, ao):
    x, y = p[:, 0] * np.sign(n[:, 2] + 1e-6), p[:, 1]
    face = np.abs(n[:, 2]) > 0.6
    # Corrugated card shows along the cut edges.
    dab(px, ~face, CARD)
    dab(px, ~face & (np.sin(p[:, 0] * 9) > 0.2), '#a87a45')
    dab(px, face, TOMATO)
    px['base'] *= (0.93 + 0.12 * fbm(p * np.array([0.25, 1.6, 1]), 1.4, 3, 2))[:, None]
    sq = 0.62
    for y0 in (0.0, 4.4 - sq * 2):
        row = np.floor((y - y0) / sq)
        strip = face & (y > y0) & (y < y0 + 2 * sq)
        dab(px, strip, PAPER)
        dab(px, strip & ((np.floor(p[:, 0] / sq) + row) % 2 == 0), INK)
    wob = 0.03 * np.sin(x * 2.3)
    dab(px, face & text('RACEOFF', 2.9, 0.055)(x + 0.14, y - 2.2 + wob - 0.14), INK)
    dab(px, face & text('RACEOFF', 2.9, 0.055)(x, y - 2.2 + wob), PAPER)
    for s in (-1, 1):
        for k, c in ((8.6, MUSTARD), (11.2, PAPER), (13.8, LAGOON)):
            dab(px, face & star2(x - s * k, y - 2.2, 0.95), c)
        # Taped to its straws.
        tape = face & (np.abs(np.abs((p[:, 0] - s * (BOARD - 0.9)) * 0.94 + (y - 2.2) * 0.3)) < 0.42)
        dab(px, tape, '#f3e3b0', 0.35, 0.85)


def signl_paint(px, p, n, ao):
    sign_paint(px, p * np.array([-1, 1, 1]), n, ao)


def sign_paint(px, p, n, ao):
    face = n[:, 2] > 0.6
    x, y = p[:, 0], p[:, 1] - 4.1
    dab(px, face, PAPER)
    edge = np.maximum(np.abs(x) - 3.62, np.abs(y) - 1.52)
    dab(px, face & (edge > -0.2 + 0.05 * np.sin(x * 3 + y * 5)), INK)
    for k in (-2.1, 0.0, 2.1):
        a = x - k + np.abs(y) * 0.8
        dab(px, face & (np.abs(a - 0.2 + 0.05 * np.sin(y * 7 + k)) < 0.62) & (edge < -0.34), TOMATO)
    dab(px, ~face & (np.sin(x * 9) > 0.3) & (np.abs(n[:, 2]) < 0.4), '#a87a45')


def doll_paint(px, p, n, ao):
    y, a = p[:, 1], round_(p)
    head = y > 1.3
    tint = np.ones(len(p))
    tint[head] = 0
    # A scarf of bare paint, buttons, and a face the size of a pinhead.
    scarf = np.abs(y - 1.3 - 0.03 * np.sin(a * 6)) < 0.1
    tint[scarf] = 0
    dab(px, head, '#eac39a')
    dab(px, scarf, PAPER)
    face = p[:, 2] > 0
    for s in (-1, 1):
        dab(px, face & (np.hypot(p[:, 0] - s * 0.17, y - 1.82) < 0.065), INK, 0.25)
        dab(px, face & (np.hypot(p[:, 0] - s * 0.32, y - 1.68) < 0.08), '#f0866b')
    smile = np.abs(np.hypot(p[:, 0], y - 1.76) - 0.15) < 0.028
    dab(px, face & smile & (y < 1.7), INK)
    dab(px, y > 2.0 + 0.08 * np.sin(a * 5) + 0.15 * np.cos(a), '#6b4226')
    for b in (0.55, 0.9):
        spot = face & (np.hypot(p[:, 0], y - b) < 0.07)
        dab(px, spot, PAPER)
        tint[spot] = 0
    px['mask'][:, 0] = tint


FLAGS = [TOMATO, PAPER, LAGOON, MUSTARD, SKY]


def sag(x, half, drop):
    return drop * ((x / half) ** 2 - 1)


def bunting(half=7.0, drop=1.1, n=9):
    """A string of paper pennants: ends at y = 0, hanging."""
    step_ = 2 * half / n
    line = tube([(x, sag(x, half, drop), 0) for x in np.linspace(-half, half, 9)], 0.055)
    tri = poly2([(-0.52, 0), (0.52, 0), (0, -1.25)])

    def f(p):
        i = np.clip(np.floor((p[..., 0] + half) / step_), 0, n - 1)
        c = -half + (i + 0.5) * step_
        u, v = p[..., 0] - c, p[..., 1] - sag(c, half, drop)
        flap = 0.1 * np.sin(v * 2.4 + i * 1.9)
        return smax(tri(u, v), np.abs(p[..., 2] - flap) - 0.05, 0.02) * 0.8
    return union(line, f)


def bunting_paint(px, p, n, ao, half=7.0, num=9):
    i = np.clip(np.floor((p[:, 0] + half) / (2 * half / num)), 0, num - 1).astype(int)
    for k, c in enumerate(FLAGS):
        dab(px, i % len(FLAGS) == k, c)
    dab(px, p[:, 1] > sag(p[:, 0], half, 1.1) - 0.06, '#e9dcc0')


def pennant(p):
    """A flag on a cocktail stick, caught mid-flap."""
    x, y = p[..., 0], p[..., 1]
    z = p[..., 2] - 0.28 * np.sin(x * 1.5) * np.clip(x / 2, 0, 1)
    return smax(poly2([(0, 4.9), (0, 7.1), (3.7, 6.0)])(x, y), np.abs(z) - 0.06, 0.02) * 0.8


def thread_paint(px, p, n, ao):
    s = (p[:, 1] * 5.2 + round_(p) / (2 * math.pi)) % 1
    px['base'] *= (0.8 + 0.25 * np.sin(s * math.pi))[:, None]


def lights():
    """A matchbox tray on its side, a bottle-cap hood over each lamp. The game's lamps sit at x = -1.7, 0, 1.7 and y = 1.3."""
    tray = cut(place(rbox(3.3, 1.3, 0.62, 0.12), (0, 1.3, 0)), *[place(cylinder(0.72, 1, 0.05), (x, 1.3, -0.9), (math.pi / 2, 0, 0)) for x in (-1.7, 0, 1.7)], k=0.05)
    hood = shell(cylinder(0.86, 0.5, 0.06), 0.13)
    hoods = [place(both(hood, plane((0, 0.35, 1), 0.42), lambda p: p[..., 1] - 0.3, k=0.04), (x, 1.3, -0.95), (-math.pi / 2, 0, 0)) for x in (-1.7, 0, 1.7)]
    return tray, union(*hoods)


def tray_paint(px, p, n, ao):
    dab(px, np.abs(p[:, 1] - 1.3) > 1.12, MUSTARD)
    face = n[:, 2] > 0.6
    dab(px, face & text('3  2  1  GO!', 1.0, 0.05)(p[:, 0], p[:, 1] - 1.3), PAPER)


if __name__ == '__main__':
    reset()
    wood_, thread = reel()
    small, small_thread = reel(1.6, 3.0, 1.2)
    tray, hoods = lights()
    straw = place(cut(cylinder(0.46, 5.6, 0.04), cylinder(0.34, 6, 0.0)), (0, 8.2, 0))
    stick = place(cylinder(0.42, 2.7, 0.12), (0, 0, 0))
    lolly = lambda x: place(rbox(0.36, 1.75, 0.1, 0.09), (x, 1.75, -0.16))  # noqa: E731
    things = {
        'post': [Part('post', 'beech', wood_, ((-1.8, -0.1, -1.8), (1.8, 3.5, 1.8)), 0.05, 420),
                 Part('post', 'thread', thread, ((-1.35, 0.5, -1.35), (1.35, 3, 1.35)), 0.04, 200),
                 Part('post', 'straw', straw, ((-0.55, 2.5, -0.55), (0.55, 13.9, 0.55)), 0.035, 120)],
        'board': [Part('board', 'board', place(rbox(BOARD, 2.2, 0.17, 0.05), (0, 2.2, 0)), ((-BOARD - 0.1, -0.1, -0.3), (BOARD + 0.1, 4.5, 0.3)), 0.075, 60)],
        'lights': [Part('lights', 'tray', tray, ((-3.4, -0.1, -0.8), (3.4, 2.7, 0.8)), 0.04, 420), Part('lights', 'cap', hoods, ((-2.7, 0.3, -1.6), (2.7, 2.3, -0.4)), 0.035, 420)],
        'sign': [Part('sign', 'sign', place(rbox(3.8, 1.7, 0.13, 0.05), (0, 4.1, 0)), ((-3.9, 2.3, -0.2), (3.9, 5.9, 0.2)), 0.045, 60),
                 Part('sign', 'beech', union(lolly(-2.2), lolly(2.2)), ((-2.7, -0.1, -0.4), (2.7, 3.6, 0.05)), 0.04, 120)],
        'signl': [Part('signl', 'signl', place(rbox(3.8, 1.7, 0.13, 0.05), (0, 4.1, 0)), ((-3.9, 2.3, -0.2), (3.9, 5.9, 0.2)), 0.045, 60),
                  Part('signl', 'beech', union(lolly(-2.2), lolly(2.2)), ((-2.7, -0.1, -0.4), (2.7, 3.6, 0.05)), 0.04, 120)],
        'reel': [Part('reel', 'beech', small, ((-1.7, -0.1, -1.7), (1.7, 3.1, 1.7)), 0.05, 360), Part('reel', 'wool', small_thread, ((-1.3, 0.5, -1.3), (1.3, 2.6, 1.3)), 0.04, 160)],
        'doll': [Part('doll', 'doll', union(lathe([(0.1, 0), (0.5, 0), (0.56, 0.08), (0.52, 0.5), (0.38, 1.1), (0.26, 1.3)], False), place(sphere(0.46), (0, 1.76, 0)), k=0.1), ((-0.65, -0.05, -0.65), (0.65, 2.3, 0.65)), 0.02, 220)],
        'flag': [Part('flag', 'stick', place(cylinder(0.12, 3.65, 0.05), (0, 3.65, 0)), ((-0.2, -0.1, -0.2), (0.2, 7.4, 0.2)), 0.025, 40), Part('flag', 'pennant', pennant, ((-0.05, 4.8, -0.5), (3.8, 7.2, 0.5)), 0.035, 90)],
        'bunting': [Part('bunting', 'bunting', bunting(), ((-7.1, -2.6, -0.25), (7.1, 0.15, 0.25)), 0.03, 420)],
    }
    looks = dict(
        beech=wood('#dcb384', '#b98851'), stick=wood('#e6c79a', '#c79c66'), thread=Look(TOMATO, 0.85, paint=thread_paint), wool=Look('#ffffff', 0.85, mask='main', paint=thread_paint),
        straw=Look(PAPER, 0.6, paint=straw_paint), board=Look(PAPER, 0.75, paint=board_paint, edge=0.02), tray=Look(SKY, 0.6, paint=tray_paint), cap=Look('#c9ced6', 0.3, 1.0),
        sign=Look(CARD, 0.75, paint=sign_paint, edge=0.02), signl=Look(CARD, 0.75, paint=signl_paint, edge=0.02), doll=Look('#ffffff', 0.4, mask='main', paint=doll_paint, edge=0.02), pennant=Look('#ffffff', 0.8, mask='main', edge=0.02), bunting=Look(PAPER, 0.8, paint=bunting_paint, edge=0.02),
    )
    # Thin card: the bake must not reach through to its other side.
    kit('kit_trackside', things, looks, size=1024, density=dict(doll=3.2, sign=1.2, signl=1.2, board=0.8, bunting=1.2), extrude=0.05, ao_dist=1.2)
