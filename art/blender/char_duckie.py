"""Duckie, a bath toy straight from the tub: glossy moulded rubber, a frilled shower cap, and the plug for a medal."""
import math
import os
import sys

sys.path.insert(0, os.path.dirname(__file__))
from toy import *  # noqa: E402,F403

YELLOW, ORANGE, WHITE, SPOT = '#ffcf33', '#ff8420', '#f6fdff', '#19a9c9'
CAP = ((0, 0.47, -0.05), (-0.2, 0, 0))


def build():
    P, piv = [], {}
    # ---- head: a smooth round bulb with full cheeks.
    skull = place(ellipsoid(0.47, 0.45, 0.45), (0, 0.36, 0.0))
    cheeks = mirror(place(ellipsoid(0.22, 0.19, 0.2), (0.25, 0.2, 0.2)))
    sockets = mirror(place(ellipsoid(0.115, 0.14, 0.1), (0.19, 0.42, 0.42)))
    neck = place(ellipsoid(0.27, 0.16, 0.26), (0, -0.01, 0))
    head = cut(union(skull, cheeks, neck, k=0.1), sockets, k=0.05)
    # The seam where the two halves of the mould met.
    head = groove(head, plane((0, 0, 1), -0.02), 0.012, 0.008)
    P.append(Part('head', 'skin', h(head), ((-0.58, 0.62, -0.52), (0.58, 1.7, 0.56)), 0.0125, 1300))

    # ---- the bill: the top half is the head's, the bottom half is the mouth.
    def bill(a, b, c, at, rx):
        # Flat, wide, and curling up at the tip.
        f = place(ellipsoid(a, b, c), at, (rx, 0, 0))
        return lambda p: f(np.stack([p[..., 0], p[..., 1] - 0.5 * np.maximum(p[..., 2] - 0.5, 0) ** 2 * 2.2, p[..., 2]], -1)) * 0.85
    upper = union(bill(0.25, 0.06, 0.27, (0, 0.265, 0.49), 0.08), place(ellipsoid(0.12, 0.08, 0.13), (0, 0.29, 0.42)), k=0.06)
    upper = cut(upper, mirror(place(ellipsoid(0.026, 0.05, 0.035), (0.065, 0.36, 0.52))), k=0.015)
    P.append(Part('head', 'bill', h(upper), ((-0.3, 0.96, 0.2), (0.3, 1.3, 0.84)), 0.0105, 560))
    for m in ('mouth', 'mouth_open', 'mouth_ow'):
        piv[m] = NECK
    aside(P, piv, Part('mouth', 'bill', h(bill(0.2, 0.045, 0.22, (0, 0.205, 0.45), 0.02)), ((-0.24, 0.92, 0.2), (0.24, 1.16, 0.74)), 0.0105, 240), ASIDE['mouth'])
    aside(P, piv, Part('mouth_open', 'billin', h(place(ellipsoid(0.2, 0.045, 0.21), (0, 0.115, 0.44), (0.52, 0, 0))), ((-0.24, 0.74, 0.2), (0.24, 1.1, 0.7)), 0.0105, 260), ASIDE['mouth_open'])
    aside(P, piv, Part('mouth_ow', 'billin', h(place(ellipsoid(0.13, 0.045, 0.17), (0, 0.13, 0.43), (0.4, 0, 0))), ((-0.17, 0.78, 0.2), (0.17, 1.08, 0.66)), 0.0105, 200), ASIDE['mouth_ow'])
    looks = eyes(P, piv, (0.19, 0.42, 0.315), 0.13, iris='#2c1a14', iris_r=0.95, pupil_r=0.72, look=(-0.08, 0.0))

    # ---- the shower cap: gathered on elastic, puffed out above it, frilled below.
    def cap(p):
        q = p
        a = np.arctan2(q[..., 0], q[..., 2])
        y = q[..., 1]
        gather = np.clip(1 - (y - 0.03) / 0.34, 0, 1)
        dome = ellipsoid(0.525, 0.44, 0.525)(q) + 0.02 * gather * np.cos(a * 17)
        return smax(dome, 0.03 - y, 0.05)

    def frill(p):
        a = np.arctan2(p[..., 0], p[..., 2])
        r = np.hypot(p[..., 0], p[..., 2])
        # A ribbon standing out from the elastic, its edge waving up and down.
        wave = 0.032 * np.sin(a * 17) * np.clip((r - 0.49) / 0.08, 0, 1)
        d = np.stack([np.maximum(np.abs(r - 0.555) - 0.06, 0), np.maximum(np.abs(p[..., 1] - 0.0 - wave) - 0.004, 0)], -1)
        return (np.sqrt((d * d).sum(-1)) - 0.018) * 0.8
    elastic = both(lambda p: np.hypot(np.hypot(p[..., 0], p[..., 2]) - 0.5, p[..., 1] - 0.025) - 0.035, k=0)
    P.append(Part('head', 'cap', h(place(union(cap, elastic, frill, k=0.03), *CAP)), ((-0.68, 0.9, -0.76), (0.68, 1.84, 0.7)), 0.0135, 1500))

    # ---- body: a little boat, its breast pushed out, with fat orange feet.
    body = union(place(ellipsoid(0.36, 0.32, 0.33), (0, 0.3, 0.03)), place(ellipsoid(0.29, 0.26, 0.24), (0, 0.55, 0.05)), k=0.14)
    thighs = mirror(capsule((0.16, 0.12, 0.14), (0.2, 0.12, 0.58), 0.14, 0.09))
    body = groove(union(body, thighs, k=0.08), plane((0, 0, 1), -0.02), 0.012, 0.008)
    P.append(Part('torso', 'skin', body, ((-0.46, -0.1, -0.38), (0.46, 0.86, 0.74)), 0.0135, 760))
    web = union(place(ellipsoid(0.075, 0.14, 0.045), (0.2, 0.2, 0.74)), *[capsule((0.2, 0.1, 0.72), (0.2 + dx, 0.29 - abs(dx) * 0.3, 0.77), 0.05, 0.04) for dx in (-0.1, 0.0, 0.1)], capsule((0.2, 0.12, 0.55), (0.2, 0.1, 0.72), 0.06), k=0.05)
    P.append(Part('torso', 'bill', mirror(web), ((-0.42, -0.02, 0.5), (0.42, 0.38, 0.86)), 0.0125, 460))
    # The bath plug, on its chain.
    chain = place(torus(0.265, 0.024), (0, 0.69, 0.03), (0.32, 0, 0))
    P.append(Part('torso', 'chain', chain, ((-0.32, 0.54, -0.28), (0.32, 0.84, 0.34)), 0.0095, 360))
    plug = union(place(cylinder(0.1, 0.03, 0.015), (0, 0.47, 0.325), (math.pi / 2 - 0.1, 0, 0)), place(torus(0.03, 0.012), (0, 0.585, 0.31), (math.pi / 2, 0, 0)), k=0.01)
    P.append(Part('torso', 'plug', plug, ((-0.13, 0.34, 0.24), (0.13, 0.64, 0.4)), 0.0095, 200))

    # ---- tail: a perky upturned point behind the seat.
    tail = union(capsule((0, 0.22, -0.26), (0, 0.4, -0.56), 0.15, 0.14), capsule((0, 0.4, -0.56), (0, 1.0, -0.76), 0.17, 0.04), k=0.1)
    fan = mirror(capsule((0.08, 0.36, -0.54), (0.17, 0.72, -0.7), 0.12, 0.05))
    P.append(Part('tail', 'skin', union(tail, fan, k=0.06), ((-0.32, 0.02, -0.88), (0.32, 1.1, -0.1)), 0.0125, 420))
    piv['tail'] = (0, 0.25, -0.26)
    limb(P, piv, 'skin', 'skin', fat=1.0)

    # ---- paint.
    def skin(px, p, n, ao):
        # Rubber lets a little light through: warmer in the folds, a blush on each cheek.
        px['base'] = px['base'] * (1 - 0.28 * (1 - ao)[:, None] * np.array([[0.2, 0.6, 1.0]]))
        q = p - np.array([NECK])
        cheek = 1 - step(0.03, 0.085, np.hypot(np.abs(q[:, 0]) - 0.37, (q[:, 1] - 0.24) * 1.3))
        blend(px, cheek * 0.55 * (q[:, 2] > 0.1) * (p[:, 0] < 1), '#ff9a4a')

    def cap_paint(px, p, n, ao):
        q = (p - np.array([NECK]) - np.array([CAP[0]])) @ rot(*CAP[1])
        # Spots in staggered rows round the dome.
        lat = np.arcsin(np.clip(q[:, 1] / np.maximum(np.linalg.norm(q, axis=1), 1e-6), -1, 1))
        lon = np.arctan2(q[:, 0], q[:, 2])
        spot = np.zeros(len(p))
        for i, (la, cnt) in enumerate(((0.33, 11), (0.72, 8), (1.1, 5), (1.5, 1))):
            k = 2 * math.pi / cnt
            o = lon + 0.5 * k * (i % 2)
            do = (o - k * np.round(o / k)) * np.cos(la)
            if cnt == 1:
                do = np.zeros(len(p))
            spot = np.maximum(spot, 1 - step(0.115, 0.13, np.hypot(do, lat - la)))
        blend(px, spot * (q[:, 1] > 0.07), SPOT)
        blend(px, step(0.592, 0.6, np.hypot(q[:, 0], q[:, 2])) * (q[:, 1] < 0.07), SPOT)

    def inside(px, p, n, ao):
        blend(px, step(0.35, 0.6, n[:, 1]), '#c9364a')

    def chain_paint(px, p, n, ao):
        px['base'] *= (0.45 + 0.55 * np.abs(np.sin(np.arctan2(p[:, 0], p[:, 2] - 0.03) * 22)))[:, None]

    looks.update(
        lid=Look(YELLOW, 0.26), skin=Look(YELLOW, 0.26, paint=skin, edge=0.03, ao=0.35), bill=Look(ORANGE, 0.28, edge=0.04, ao=0.5), billin=Look(ORANGE, 0.3, paint=inside, edge=0.02),
        cap=Look(WHITE, 0.3, paint=cap_paint, edge=0.03, ao=0.6), chain=Look('#d8dce2', 0.25, 1.0, paint=chain_paint), plug=Look('#3a3943', 0.6, edge=0.15))
    return P, looks, piv


if __name__ == '__main__':
    driver('char_duckie', *build())
