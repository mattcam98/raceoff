"""Volt, a wind-up robot in printed tin. The key in his back never stops, and nor does he."""
import math
import os
import sys

sys.path.insert(0, os.path.dirname(__file__))
from toy import *  # noqa: E402,F403

BLUE, CREAM, RED, NIGHT, CYAN = '#23b4e6', '#fff3df', '#f2452d', '#12283a', '#7df4ff'
EYE = (0.17, 0.44, 0.285)


def build():
    P, piv = [], {}
    # ---- head: a biscuit tin with a television's face, wider at the top.
    def taper(f):
        return lambda p: f(np.stack([p[..., 0] / (0.94 + 0.16 * p[..., 1]), p[..., 1], p[..., 2] / (0.95 + 0.12 * p[..., 1])], -1)) * 0.95
    tin = taper(union(place(rbox(0.46, 0.33, 0.37, 0.13), (0, 0.38, 0)), place(ellipsoid(0.34, 0.12, 0.27), (0, 0.69, 0)), k=0.06))
    collar = place(cylinder(0.24, 0.06, 0.02), (0, 0.03, 0))
    screen = taper(place(rbox(0.36, 0.235, 0.09, 0.1), (0, 0.365, 0.38)))
    head = cut(union(tin, collar, k=0.02), screen, k=0.025)
    # A pressed rim front and back, where the tin's halves fold together.
    for z in (-0.2, 0.2):
        head = union(head, both(grow(tin, 0.016), place(rbox(1, 1, 0.022, 0.01), (0, 0.3, z)), k=0.012), k=0.012)
    vents = [place(rbox(0.17, 0.014, 0.06, 0.013), (0, 0.27 + i * 0.062, -0.385)) for i in range(4)]
    head = cut(head, *vents, k=0.012)
    P.append(Part('head', 'tin', h(head), ((-0.6, 0.72, -0.48), (0.6, 1.66, 0.5)), 0.012, 1900))
    face = taper(place(rbox(0.38, 0.25, 0.04, 0.035), (0, 0.365, 0.262)))
    P.append(Part('head', 'screen', h(face), ((-0.46, 0.86, 0.18), (0.46, 1.46, 0.36)), 0.012, 90))
    ears = mirror(union(place(cylinder(0.13, 0.05, 0.02), (0.505, 0.4, 0), (0, 0, math.pi / 2)), place(cylinder(0.075, 0.06, 0.02), (0.56, 0.4, 0), (0, 0, math.pi / 2)), k=0.01))
    P.append(Part('head', 'red', h(ears), ((-0.66, 1.04, -0.16), (0.66, 1.36, 0.16)), 0.011, 420))
    # The aerial: a spring with a bolt of tin lightning on it.
    mast = union(capsule((0, 0.76, 0), (0, 0.95, 0), 0.022), *[place(torus(0.045, 0.016), (0, 0.82 + i * 0.036, 0)) for i in range(4)])
    P.append(Part('head', 'steel', h(mast), ((-0.08, 1.5, -0.08), (0.08, 1.8, 0.08)), 0.009, 360))
    bolt = front([(0.03, 1.36), (-0.15, 1.1), (-0.02, 1.11), (-0.03, 0.88), (0.15, 1.17), (0.02, 1.16), (0.1, 1.36)], -0.035, 0.035, 0.025)
    P.append(Part('head', 'bolt', h(bolt), ((-0.2, 1.66, -0.08), (0.2, 2.26, 0.08)), 0.0105, 200))

    looks = eyes(P, piv, EYE, 0.128, iris='#35d6ff', iris_r=0.95, pupil_r=0.4, look=(-0.06, 0.0))
    human = looks['eye'].paint

    def lens(px, p, n, ao):
        # The usual eye, lit from inside and set in a dark socket.
        human(px, p, n, ao)
        c = np.stack([np.sign(p[:, 0]) * EYE[0], np.full(len(p), NECK[1] + EYE[1]), np.full(len(p), EYE[2])], 1)
        d = (p - c) / np.linalg.norm(p - c, axis=1, keepdims=True)
        a = np.arccos(np.clip(d[:, 2] + 0.05 * np.abs(d[:, 0]), -1, 1))
        out = step(0.92, 0.98, a)
        blend(px, out, NIGHT)
        px['mask'][:, 2] = np.maximum(px['mask'][:, 2], 0.55 * (1 - out) * step(0.4, 0.46, a))
    looks['eye'] = Look('#ffffff', 0.08, paint=lens, edge=0, ao=0.3)

    looks['gum'] = mouths(P, piv, face, 0.215, w=0.15, lift=0.045, mat='light', z=(0.2, 0.4), s=0.8)
    looks['gum'] = looks['light'] = Look(CYAN, 0.3, glow=0.9, edge=0, ao=0)

    # ---- body: a boiler with a printed dial, shoulder boxes, rubber legs in red boots.
    trunk = union(place(rbox(0.33, 0.3, 0.26, 0.12), (0, 0.4, 0.0)), place(ellipsoid(0.33, 0.16, 0.26), (0, 0.66, 0)), k=0.05)
    trunk = union(trunk, both(grow(trunk, 0.016), place(rbox(1, 0.02, 1, 0.01), (0, 0.24, 0)), k=0.01), k=0.01)
    P.append(Part('torso', 'suit', trunk, ((-0.42, 0.06, -0.36), (0.42, 0.86, 0.36)), 0.0125, 620))
    neck = union(*[place(torus(0.15, 0.035), (0, 0.76 + i * 0.045, 0)) for i in range(3)])
    P.append(Part('torso', 'steel', neck, ((-0.2, 0.7, -0.2), (0.2, 0.92, 0.2)), 0.012, 240))
    legs = mirror(union(*[place(torus(0.09, 0.045), (0.18 + i * 0.004, 0.12, 0.14 + i * 0.075), (math.pi / 2, 0, 0)) for i in range(8)], capsule((0.17, 0.12, 0.05), (0.2, 0.12, 0.7), 0.1), k=0.02))
    hips = place(rbox(0.31, 0.13, 0.26, 0.09), (0, 0.06, 0.02))
    P.append(Part('torso', 'bellows', union(legs, hips, k=0.02), ((-0.4, -0.12, -0.3), (0.4, 0.32, 0.8)), 0.0135, 700))
    boots = mirror(union(place(rbox(0.13, 0.1, 0.17, 0.06), (0.2, 0.09, 0.84), (-0.45, 0, 0)), place(cylinder(0.14, 0.05, 0.02), (0.2, 0.12, 0.69), (math.pi / 2, 0, 0)), k=0.02))
    P.append(Part('torso', 'red', boots, ((-0.38, -0.1, 0.6), (0.38, 0.34, 1.08)), 0.0125, 340))
    P.append(Part('torso', 'steel', mirror(place(ellipsoid(0.13, 0.12, 0.13), (0.34, 0.62, 0.02))), ((-0.5, 0.48, -0.14), (0.5, 0.76, 0.18)), 0.0125, 220))

    # ---- the key: two great loops on a shaft, turned by the game.
    loops = mirror(place(torus(0.115, 0.047), (0.165, 0, -0.29), (math.pi / 2, 0, 0)))
    key = union(loops, capsule((0, 0, 0.02), (0, 0, -0.29), 0.042), place(rbox(0.08, 0.085, 0.05, 0.035), (0, 0, -0.29)), k=0.03)
    P.append(Part('windup', 'gold', place(key, (0, 0.7, -0.25)), ((-0.36, 0.5, -0.64), (0.36, 0.9, -0.2)), 0.0105, 620))
    piv['windup'] = (0, 0.7, -0.25)
    P.append(Part('torso', 'red', place(cylinder(0.1, 0.035, 0.015), (0, 0.68, -0.27), (math.pi / 2, 0, 0)), ((-0.13, 0.55, -0.34), (0.13, 0.81, -0.2)), 0.011, 110))
    limb(P, piv, 'bellows', 'red', cuff='steel', fat=0.95)

    # ---- printed tin.
    def rivets(px, q, xs, ys, r=0.014):
        d = np.min([np.hypot(np.abs(q[:, 0]) - x, q[:, 1] - y) for x in xs for y in ys], axis=0)
        blend(px, 1 - step(r, r + 0.006, d), '#c9d3da', 0.3)

    def tin_paint(px, p, n, ao):
        q = p - np.array([NECK])
        x, y, z = np.abs(q[:, 0]), q[:, 1], q[:, 2]
        # The back plate: cream, bordered in red, held on with four rivets.
        e = np.maximum(x - 0.27, np.abs(y - 0.39) - 0.2)
        back = (n[:, 2] < -0.3)
        blend(px, (1 - step(0.0, 0.01, e)) * back, CREAM)
        blend(px, (1 - step(0.012, 0.018, np.abs(e + 0.035))) * back, RED)
        keep = px['base'].copy()
        rivets(px, q, (0.32,), (0.17, 0.62))
        px['base'] = np.where((np.abs(z) > 0.25)[:, None], px['base'], keep)
        # Sides: a chequered band under a cream line.
        side = (np.abs(n[:, 0]) > 0.6) & (np.abs(z) < 0.17)
        chk = ((np.floor(z * 17.6) + np.floor(y * 17.6)) % 2 == 0) & (y > 0.115) & (y < 0.228)
        blend(px, side * ((y > 0.115) & (y < 0.228)), CREAM)
        blend(px, side * chk, RED)
        top = step(0.695, 0.7, y)
        blend(px, top, CREAM)
        blend(px, (np.abs(y - 0.69) < 0.012) * 1.0, RED)
        # Handling has worn the print a little.
        px['rough'] = px['rough'] + 0.16 * step(0.5, 0.75, fbm(p, 7, 3))

    def suit(px, p, n, ao):
        x, y = p[:, 0], p[:, 1]
        r = np.hypot(x, y - 0.45)
        f = n[:, 2] > 0.3
        blend(px, (1 - step(0.145, 0.15, r)) * f, RED)
        blend(px, (1 - step(0.12, 0.125, r)) * f, CREAM)
        a = np.arctan2(x, y - 0.45)
        blend(px, ((np.abs((a * 5 / math.pi) % 1 - 0.5) > 0.42) & (r > 0.085) & (r < 0.11) & (np.abs(a) < 2.2)) * f, NIGHT)
        blend(px, ((np.abs((x - 0.7 * (y - 0.45))) < 0.014) & (r < 0.09)) * f, RED)

    looks.update(
        tin=Look(BLUE, 0.2, paint=tin_paint, edge=0.12, ao=0.55), suit=Look(BLUE, 0.2, paint=suit, edge=0.12), red=Look(RED, 0.22, edge=0.12),
        screen=Look(NIGHT, 0.12, edge=0, ao=0.2), lid=Look('#a9d9ea', 0.3, edge=0.04, ao=0.4), bolt=Look('#ffc02e', 0.22, glow=0.25, edge=0.05), bellows=Look('#3b4656', 0.6, edge=0.12, ao=0.8))
    return P, looks, piv


if __name__ == '__main__':
    driver('char_volt', *build())
