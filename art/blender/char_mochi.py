"""Mochi, a cat still being knitted: chunky pink stitches, a question mark of a tail, and the needles worn like swords."""
import math
import os
import sys

sys.path.insert(0, os.path.dirname(__file__))
from toy import *  # noqa: E402,F403

PINK, WHITE, BLUE = '#ff7eb6', '#fff8f2', '#2f7fd6'
N, PITCH = 40, 0.072


def build():
    P, piv = [], {}
    # ---- head: a wide cushion, ears set far out, tiny muzzle.
    skull = place(ellipsoid(0.53, 0.4, 0.42), (0, 0.33, 0.0))
    cheeks = mirror(place(ellipsoid(0.24, 0.19, 0.22), (0.31, 0.19, 0.12)))
    ear = mirror(place(both(front([(-0.21, -0.12), (0.02, 0.4), (0.2, -0.12)], -0.085, 0.085, 0.09), k=0), (0.33, 0.65, -0.03), (0, 0.2, -0.3)))
    hollow = mirror(place(front([(-0.1, -0.02), (0.02, 0.24), (0.11, -0.02)], -0.05, 0.05, 0.05), (0.335, 0.66, 0.065), (0, 0.2, -0.3)))
    muzzle = mirror(place(ellipsoid(0.115, 0.085, 0.1), (0.075, 0.15, 0.4)))
    sockets = mirror(place(ellipsoid(0.13, 0.145, 0.1), (0.215, 0.33, 0.4)))
    smooth = cut(union(skull, cheeks, ear, muzzle, k=0.08), hollow, sockets, k=0.04)
    P.append(Part('head', 'wool', knitted(h(smooth), N, PITCH), ((-0.72, 0.68, -0.52), (0.72, 1.98, 0.62)), 0.012, 2100))
    P.append(Part('head', 'nose', h(place(ellipsoid(0.055, 0.04, 0.035), (0, 0.215, 0.488))), ((-0.08, 0.95, 0.42), (0.08, 1.08, 0.55)), 0.0075, 110))
    whisk = mirror(union(*[capsule((0.24, 0.17 - i * 0.035, 0.36), (0.66, 0.22 - i * 0.085, 0.3), 0.014, 0.009) for i in range(3)]))
    P.append(Part('head', 'white', h(whisk), ((-0.7, 0.8, 0.24), (0.7, 1.08, 0.42)), 0.0085, 250))
    looks = eyes(P, piv, (0.215, 0.335, 0.285), 0.137, iris='#2f9e78', iris_r=0.88, pupil_r=0.5, look=(-0.08, 0.0))
    looks['gum'] = mouths(P, piv, smooth, 0.115, w=0.12, lift=0.03, mat='ink', cat=True, s=0.8)

    # ---- body: a stuffed jumper with a ribbed roll neck; white socks and mittens.
    trunk = union(place(ellipsoid(0.33, 0.37, 0.28), (0, 0.33, 0.02)), place(ellipsoid(0.32, 0.17, 0.23), (0, 0.56, 0)), k=0.12)
    legs = mirror(capsule((0.17, 0.11, 0.1), (0.2, 0.12, 0.62), 0.145, 0.12))
    P.append(Part('torso', 'wool', knitted(union(trunk, legs, k=0.1), 28, PITCH), ((-0.44, -0.12, -0.34), (0.44, 0.8, 0.8)), 0.0135, 900))
    paws = mirror(union(place(ellipsoid(0.125, 0.14, 0.15), (0.2, 0.13, 0.78)), place(torus(0.115, 0.04), (0.2, 0.12, 0.64), (math.pi / 2, 0, 0)), k=0.03))
    P.append(Part('torso', 'white', paws, ((-0.37, -0.06, 0.56), (0.37, 0.3, 0.98)), 0.0125, 360))
    P.append(Part('torso', 'paw', mirror(union(place(ellipsoid(0.05, 0.042, 0.02), (0.2, 0.1, 0.925)), *[place(sphere(0.022), (0.2 + dx, 0.17 - abs(dx) * 0.4, 0.915)) for dx in (-0.055, 0, 0.055)])), ((-0.3, 0.03, 0.88), (0.3, 0.22, 0.96)), 0.0085, 160))

    def rib(p):
        a = np.arctan2(p[..., 0], p[..., 2])
        return torus(0.225, 0.085)(p) - 0.012 * np.cos(a * 22)
    P.append(Part('torso', 'collar', place(rib, (0, 0.72, 0.0), (0.06, 0, 0)), ((-0.36, 0.58, -0.36), (0.36, 0.86, 0.36)), 0.0125, 520))
    bell = cut(place(sphere(0.095), (0, 0.58, 0.31)), place(rbox(0.1, 0.012, 0.1, 0.01), (0, 0.555, 0.38)), place(sphere(0.026), (0, 0.555, 0.4)), k=0.012)
    P.append(Part('torso', 'gold', union(bell, place(torus(0.09, 0.014), (0, 0.585, 0.31))), ((-0.13, 0.46, 0.18), (0.13, 0.7, 0.44)), 0.0085, 260))

    # ---- the needles, crossed behind the shoulders.
    A, B = np.array([-0.34, 0.42, -0.4]), np.array([0.7, 1.3, -0.5])
    P.append(Part('torso', 'beech', mirror2(capsule(A, B, 0.03, 0.038)), ((-0.8, 0.32, -0.6), (0.8, 1.4, -0.3)), 0.0115, 300))
    P.append(Part('torso', 'collar', mirror2(place(sphere(0.09), B)), ((-0.82, 1.18, -0.62), (0.82, 1.42, -0.38)), 0.0125, 220))

    # ---- tail: a tall question mark, white at the tip.
    tail = tube([(0, 0.12, -0.24), (-0.1, 0.16, -0.55), (-0.26, 0.45, -0.7), (-0.16, 0.8, -0.72), (-0.3, 1.1, -0.68), (-0.56, 1.16, -0.66), (-0.62, 0.94, -0.66)], [0.085, 0.09, 0.1, 0.1, 0.1, 0.1, 0.1], k=0.03)
    P.append(Part('tail', 'tail', tail, ((-0.8, 0.0, -0.88), (0.14, 1.32, -0.1)), 0.0125, 760))
    piv['tail'] = (0, 0.14, -0.24)
    limb(P, piv, 'wool', 'white', cuff='white', fat=1.05)

    # ---- paint.
    def wool(px, p, n, ao):
        q = p - np.array([NECK])
        x, y, z = np.abs(q[:, 0]), q[:, 1], q[:, 2]
        on_head = (p[:, 1] > 0.86) & (p[:, 0] < 1.5)
        # White muzzle, ears lined in white, and a Fair Isle band worked round the back of the head, stitch by stitch.
        blend(px, (1 - step(0.97, 1.03, np.hypot(x / 0.23, (y - 0.13) / 0.12))) * (z > 0.2) * on_head, WHITE)
        inner = (1 - step(0.0, 0.02, np.abs(x - 0.335 - 0.3 * (y - 0.66)) - 0.13 + 0.36 * (y - 0.62))) * (y > 0.6) * (z > 0.0) * (n[:, 2] > 0.2)
        blend(px, inner * on_head, '#ffe3ee')
        col = np.floor(np.arctan2(q[:, 0], z) / (2 * math.pi) * N)
        row = np.floor((y - 0.2) / (PITCH / 2))
        m = np.abs((col % 8) - 3.5) - 0.5
        diamond = np.abs(m + np.abs(row - 4) - 2.5) < 0.6
        edge = ((row == -1) | (row == 9)) & (col % 2 == 0)
        blend(px, (diamond & (row >= 0) & (row <= 8) | edge) * (z < 0.06) * on_head, WHITE)
        body = (p[:, 1] < 0.86) & (p[:, 0] < 1.5)
        blend(px, (1 - step(0.95, 1.02, np.hypot(p[:, 0] / 0.2, (p[:, 1] - 0.36) / 0.26))) * (n[:, 2] > 0.3) * body, WHITE)
        k = np.where(on_head, knit(p, N, PITCH), knit(p, 28, PITCH))
        px['base'] *= (0.72 + 0.36 * k)[:, None] * (0.95 + 0.1 * fbm(p, 60, 2))[:, None]

    def tail_paint(px, p, n, ao):
        # Two thin bands, and a white tip from the top of the hook on.
        s = p[:, 1] - 0.3 * p[:, 0]
        blend(px, ((p[:, 0] < -0.4) & (p[:, 1] > 0.7)) | (np.abs(s - 0.62) < 0.035) | (np.abs(s - 0.78) < 0.035), WHITE)
        px['base'] *= (0.8 + 0.25 * np.abs(np.sin((p[:, 1] + 0.3 * np.abs(np.sin(p[:, 0] * 40))) * 44)))[:, None]

    def collar(px, p, n, ao):
        rows = np.abs(np.sin(p[:, 1] * 70))
        px['base'] *= (0.78 + 0.26 * rows)[:, None]

    looks.update(
        wool=Look(PINK, 0.95, paint=wool, edge=0.0, ao=0.6), tail=Look(PINK, 0.95, paint=tail_paint, edge=0, ao=0.6), lid=Look(PINK, 0.9), paw=Look(PINK, 0.8),
        white=Look(WHITE, 0.9, edge=0, ao=0.6), nose=Look('#e23d7f', 0.3), collar=Look(BLUE, 0.9, paint=collar, edge=0, ao=0.6))
    return P, looks, piv


def mirror2(f):
    """Both of a crossed pair, which `mirror` would fold at the crossing."""
    return lambda p: np.minimum(f(p), f(p * np.array([-1, 1, 1], np.float32)))


if __name__ == '__main__':
    driver('char_mochi', *build())
