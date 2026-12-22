"""Hopper, a frog prince cast in soft silicone. The crown is gold card, and it has been mended with tape."""
import math
import os
import sys

sys.path.insert(0, os.path.dirname(__file__))
from toy import *  # noqa: E402,F403

GREEN, PALE, DEEP, GOLD = '#43c95a', '#eaffd2', '#1f9246', '#ffc02e'
EYE = (0.29, 0.62, 0.13)
CROWN = ((0, 0.56, -0.2), (-0.22, 0, 0.06))


def build():
    P, piv = [], {}
    # ---- head: a wide flat bun, split by the smile, eyes riding on top.
    skull = place(ellipsoid(0.6, 0.34, 0.47), (0, 0.27, 0.0))
    jaw = place(ellipsoid(0.55, 0.2, 0.42), (0, 0.13, 0.06))
    bumps = mirror(place(ellipsoid(0.205, 0.215, 0.2), (0.29, 0.6, 0.05)))
    sockets = mirror(place(ellipsoid(0.145, 0.15, 0.1), (0.292, 0.63, 0.26)))
    nose = mirror(place(ellipsoid(0.02, 0.015, 0.03), (0.055, 0.345, 0.455)))
    head = cut(union(skull, jaw, bumps, k=0.1), sockets, nose, k=0.03)
    # The lip: a fold all the way round the front.
    lip = groove(head, lambda p: np.where(p[..., 2] > -0.05, p[..., 1] - 0.165 - 0.28 * np.maximum(np.abs(p[..., 0]) - 0.22, 0) ** 1.4, 1.0), 0.022, 0.024)
    P.append(Part('head', 'skin', h(lip), ((-0.68, 0.68, -0.54), (0.68, 1.7, 0.58)), 0.0125, 1900))
    looks = eyes(P, piv, EYE, 0.158, iris='#d99a1c', iris_r=0.8, pupil_r=0.44, look=(-0.03, 0.0))

    # The mouths sit in the lip's fold.
    looks['gum'] = mouths(P, piv, head, 0.165, w=0.3, lift=0.05, mat='line', z=(0.1, 0.7), s=1.15)

    # ---- the crown.
    def crown(p):
        r = np.hypot(p[..., 0], p[..., 2])
        a = np.arctan2(p[..., 0], p[..., 2])
        k = 2 * math.pi / 7
        tri = np.abs(a / k - np.round(a / k)) * 2
        wall = np.abs(r - 0.2 - 0.16 * p[..., 1]) - 0.018
        return smax(smax(wall, p[..., 1] - 0.3 + 0.17 * tri, 0.014), -p[..., 1] - 0.06, 0.01) * 0.75
    P.append(Part('head', 'crown', h(place(crown, *CROWN)), ((-0.32, 1.26, -0.52), (0.32, 1.78, 0.12)), 0.0095, 700))
    k = 2 * math.pi / 7
    gems = union(*[place(ellipsoid(0.034, 0.042, 0.022), (math.sin(i * k) * 0.232, 0.085, math.cos(i * k) * 0.232), (0, i * k, 0)) for i in range(7)])
    P.append(Part('head', 'gem', h(place(gems, *CROWN)), ((-0.32, 1.26, -0.52), (0.32, 1.7, 0.12)), 0.0085, 300))

    # ---- body: a pear, with long folded legs and a pale belly.
    trunk = union(place(ellipsoid(0.36, 0.34, 0.3), (0, 0.27, 0.02)), place(ellipsoid(0.32, 0.2, 0.25), (0, 0.55, 0.02)), k=0.14)
    legs = mirror(union(capsule((0.2, 0.08, 0.05), (0.29, 0.25, 0.42), 0.16, 0.115), capsule((0.29, 0.25, 0.42), (0.22, 0.04, 0.66), 0.105, 0.08), k=0.05))
    foot = mirror(union(*[union(capsule((0.22, 0.02, 0.66), (0.22 + dx, 0.16 - abs(dx) * 0.4, 0.86), 0.055, 0.04), place(sphere(0.055), (0.22 + dx, 0.17 - abs(dx) * 0.4, 0.87)), k=0.02) for dx in (-0.1, 0.0, 0.1)], k=0.04))
    P.append(Part('torso', 'skin', union(trunk, legs, foot, k=0.07), ((-0.5, -0.1, -0.34), (0.5, 0.82, 0.96)), 0.0135, 1250))
    # A bow tie, because one dresses for the podium.
    bow = union(mirror(place(both(front([(0.0, 0.03), (0.17, 0.095), (0.17, -0.095), (0.0, -0.03)], -0.035, 0.035, 0.035), k=0), (0.02, 0.6, 0.31), (0, 0.25, 0))), place(rbox(0.04, 0.045, 0.045, 0.03), (0, 0.6, 0.325)), k=0.012)
    P.append(Part('torso', 'gem', bow, ((-0.24, 0.48, 0.18), (0.24, 0.72, 0.42)), 0.0095, 300))
    limb(P, piv, 'skin', 'skin', fat=0.95)

    # ---- paint.
    def skin(px, p, n, ao):
        q = p - np.array([NECK])
        x, y, z = np.abs(q[:, 0]), q[:, 1], q[:, 2]
        near = p[:, 0] < 1.5
        on_head = near & (p[:, 1] > 0.8)
        lip = 0.165 + 0.28 * np.maximum(x - 0.22, 0) ** 1.4
        chin = (1 - step(lip - 0.006, lip + 0.006, y)) * step(-0.12, -0.02, z)
        blend(px, chin * on_head, PALE)
        body = near & (p[:, 1] <= 0.8)
        blend(px, (1 - step(0.94, 1.0, np.hypot(p[:, 0] / 0.235, (p[:, 1] - 0.4) / 0.36))) * step(0.1, 0.25, p[:, 2]) * (p[:, 2] < 0.4) * body, PALE)
        # Big soft spots over the crown and back, larger towards the middle.
        s = np.zeros(len(p))
        for cx, cy, cz, r in ((0.0, 0.42, -0.45, 0.115), (0.27, 0.3, -0.42, 0.085), (0.14, 0.14, -0.42, 0.06), (0.44, 0.42, -0.2, 0.075), (0.5, 0.22, -0.24, 0.05), (0.31, 0.75, -0.08, 0.065), (0.0, 0.62, 0.12, 0.05)):
            s = np.maximum(s, 1 - step(r - 0.008, r + 0.008, np.sqrt((x - cx) ** 2 + (y - cy) ** 2 + 0.5 * (z - cz) ** 2)))
        blend(px, s * on_head, DEEP)
        # Silicone glows a little where it is thin.
        px['base'] = px['base'] * (1 + 0.16 * (n[:, 1:2] > 0.3) * n[:, 1:2])

    def crown_paint(px, p, n, ao):
        q = (p - np.array([NECK]) - np.array([CROWN[0]])) @ rot(*CROWN[1])
        r = np.hypot(q[:, 0], q[:, 2])
        blend(px, (np.abs(q[:, 1] + 0.012) < 0.022) * 1.0, '#f08a1c')
        blend(px, (r < 0.2 + 0.16 * q[:, 1]) * 1.0, '#b98a52')
        # Two strips of tape across the join at the back.
        a = np.arctan2(q[:, 0], -q[:, 2])
        for t, c in ((0.5, 0.105), (-0.45, 0.04)):
            u, v = a * 0.23 - 0.02, q[:, 1] - c
            uu, vv = u * math.cos(t) + v * math.sin(t), v * math.cos(t) - u * math.sin(t)
            on = (np.abs(uu) < 0.1) & (np.abs(vv) < 0.026)
            blend(px, on * 1.0, '#fdf3d0', 0.35)
            px['metal'] = np.where(on, 0, px['metal'])

    looks.update(
        lid=Look(GREEN, 0.34), skin=Look(GREEN, 0.34, paint=skin, edge=0.03, ao=0.5), line=Look('#125c2b', 0.4, edge=0), crown=Look(GOLD, 0.34, 0.35, paint=crown_paint, edge=0.08, ao=0.6),
        gem=Look('#e8313f', 0.15, edge=0.04))
    return P, looks, piv


if __name__ == '__main__':
    driver('char_hopper', *build())
