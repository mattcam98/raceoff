"""Bonk, a bear built like a sofa. Stitched plush, a quilted body-warmer, and a sticking plaster from the last race."""
import math
import os
import sys

sys.path.insert(0, os.path.dirname(__file__))
from toy import *  # noqa: E402,F403

FUR, TAN, DARK, QUILT, LINING = '#8f5a38', '#f0c391', '#3d2318', '#2f7a55', '#ffc02e'


def build():
    P, piv = [], {}
    # ---- head: broad and low-browed, jowls wider than the crown, a loaf of a muzzle.
    skull = place(ellipsoid(0.52, 0.42, 0.44), (0, 0.34, -0.02))
    jowls = mirror(place(ellipsoid(0.3, 0.24, 0.3), (0.29, 0.18, 0.06)))
    muzzle = union(place(ellipsoid(0.25, 0.17, 0.2), (0, 0.155, 0.4)), mirror(place(ellipsoid(0.15, 0.12, 0.13), (0.09, 0.12, 0.47))), k=0.08)
    brow = mirror(capsule((0.09, 0.5, 0.36), (0.31, 0.56, 0.25), 0.07, 0.05))
    ears = mirror(cut(place(ellipsoid(0.185, 0.185, 0.11), (0.43, 0.7, -0.05), (0, 0.15, -0.35)), place(ellipsoid(0.115, 0.115, 0.08), (0.445, 0.71, 0.06), (0, 0.15, -0.35)), k=0.03))
    tuft = union(*[capsule((x, 0.7, 0.06), (x * 1.6 + 0.05, 0.83 - abs(x), 0.15), 0.075, 0.04) for x in (-0.07, 0.01, 0.09)], k=0.03)
    sockets = mirror(place(ellipsoid(0.12, 0.14, 0.11), (0.2, 0.36, 0.42)))
    head = cut(union(skull, jowls, muzzle, brow, ears, tuft, k=0.09), sockets, k=0.05)
    # Sewn from panels: a seam over the crown, and one round each side.
    seam = groove(head, lambda p: np.where((p[..., 2] < 0.2) | (p[..., 1] > 0.55), p[..., 0], 1.0), 0.016, 0.016)
    P.append(Part('head', 'skin', h(seam), ((-0.72, 0.62, -0.56), (0.72, 1.82, 0.72)), 0.0125, 2100))
    P.append(Part('head', 'nose', h(place(ellipsoid(0.115, 0.075, 0.07), (0, 0.255, 0.585), (-0.25, 0, 0))), ((-0.15, 0.94, 0.48), (0.15, 1.17, 0.7)), 0.0085, 170))
    # The plaster: a crossed pair on the back of the head.
    pad = both(grow(skull, 0.022), union(*[place(rbox(0.185, 0.062, 1, 0.05), (0.17, 0.5, -0.5), (0, 0, a)) for a in (0.6, -0.97)]), plane((0, 0, 1), -0.05), k=0.012)
    P.append(Part('head', 'plaster', h(pad), ((-0.1, 1.02, -0.56), (0.46, 1.58, -0.05)), 0.0105, 340))

    looks = eyes(P, piv, (0.2, 0.355, 0.31), 0.128, iris='#5a3012', iris_r=0.86, pupil_r=0.56, look=(-0.1, 0.0))
    looks['gum'] = mouths(P, piv, head, 0.06, w=0.17, lift=0.075, mat='nose', cat=True, z=(0.36, 0.8))

    # ---- body: all shoulders, in a quilted body-warmer.
    trunk = union(place(ellipsoid(0.4, 0.4, 0.31), (0, 0.3, 0.02)), place(ellipsoid(0.42, 0.2, 0.27), (0, 0.55, -0.01)), k=0.12)
    legs = mirror(union(capsule((0.2, 0.1, 0.12), (0.23, 0.07, 0.5), 0.17, 0.145), capsule((0.23, 0.07, 0.5), (0.22, 0.03, 0.74), 0.145, 0.15), k=0.06))
    fur = union(place(ellipsoid(0.37, 0.2, 0.31), (0, 0.08, 0.04)), legs, place(sphere(0.11), (0, 0.12, -0.33)), k=0.08)
    P.append(Part('torso', 'fur', fur, ((-0.5, -0.16, -0.46), (0.5, 0.34, 0.94)), 0.0135, 620))
    P.append(Part('torso', 'pad', mirror(place(ellipsoid(0.115, 0.115, 0.03), (0.22, 0.04, 0.875))), ((-0.36, -0.1, 0.82), (0.36, 0.18, 0.94)), 0.0105, 160))

    def quilt(p):
        # Fat rolls of wadding with a stitched valley between each.
        return grow(trunk, 0.035)(p) - 0.034 * np.abs(np.sin((p[..., 1] - 0.1) * 21.5)) ** 0.7
    vest = both(quilt, plane((0, -1, 0), -0.13), plane((0, 1, 0), 0.72), k=0.04)
    vest = union(vest, mirror(place(ellipsoid(0.21, 0.155, 0.23), (0.45, 0.63, 0.0), (0, 0, -0.3))), k=0.05)
    vest = groove(vest, lambda p: np.where(p[..., 2] > 0.05, p[..., 0], 1.0), 0.03, 0.03)
    P.append(Part('torso', 'quilt', vest, ((-0.74, 0.08, -0.44), (0.74, 0.9, 0.46)), 0.013, 1200))
    collar = place(cut(lathe([(0.25, 0), (0.34, 0.03), (0.35, 0.15), (0.31, 0.17), (0.24, 0.1)]), place(cylinder(0.23, 0.5), (0, 0, 0))), (0, 0.67, 0.0), (0.1, 0, 0))
    P.append(Part('torso', 'lining', collar, ((-0.4, 0.6, -0.42), (0.4, 0.92, 0.42)), 0.0125, 460))
    P.append(Part('torso', 'gold', union(*[place(sphere(0.032), (0.0, y, surface_z(vest, 0.03, y) + 0.008)) for y in (0.24, 0.38, 0.52)]), ((-0.06, 0.16, 0.2), (0.06, 0.6, 0.5)), 0.009, 130))
    limb(P, piv, 'fur', 'paw', fat=1.32)

    # ---- paint.
    def skin(px, p, n, ao):
        q = p - np.array([NECK])
        x, y, z = np.abs(q[:, 0]), q[:, 1], q[:, 2]
        flock(px, p, 0.1, 18)
        snout = 1 - step(0.98, 1.02, np.sqrt((x / 0.285) ** 2 + ((y - 0.14) / 0.185) ** 2) + 9 * (z < 0.12))
        blend(px, snout, TAN)
        inner = (1 - step(0.095, 0.11, np.hypot(x - 0.44, y - 0.71))) * step(0.0, 0.02, z)
        blend(px, inner, TAN)
        # Waxed thread either side of the crown seam.
        blend(px, stitches(q, np.arctan2(y - 0.3, z), x - 0.03, 0.1, 0.0065) * ((z < 0.2) | (y > 0.55)), TAN)

    def fur_paint(px, p, n, ao):
        flock(px, p, 0.1, 18)

    def quilt_paint(px, p, n, ao):
        valley = 1 - np.abs(np.sin((p[:, 1] - 0.1) * 21.5))
        px['base'] *= (1 - 0.3 * step(0.7, 1.0, valley))[:, None] * (0.96 + 0.08 * fbm(p, 30, 2)[:, None])
        blend(px, step(0.0, 0.02, 0.165 - p[:, 1]), LINING)

    def plaster(px, p, n, ao):
        q = p - np.array([[0.17, NECK[1] + 0.5, 0]])
        mid = 1 - step(0.055, 0.062, np.maximum(np.abs(q[:, 0]), np.abs(q[:, 1])))
        blend(px, mid, '#fff8ea')
        holes = (np.hypot((q[:, 0] * 26) % 1 - 0.5, (q[:, 1] * 26) % 1 - 0.5) < 0.2) * (1 - mid)
        blend(px, holes * 0.45, '#a86a45')

    looks.update(
        lid=Look(FUR, 0.92), skin=Look(FUR, 0.92, paint=skin, edge=0.05, ao=0.6), fur=Look(FUR, 0.92, paint=fur_paint, edge=0.05, ao=0.6),
        nose=Look(DARK, 0.3), pad=Look(TAN, 0.8), paw=Look(TAN, 0.8), quilt=Look(QUILT, 0.62, paint=quilt_paint, edge=0.08, ao=0.75),
        lining=Look(LINING, 0.9, ao=0.6), plaster=Look('#f7cfa0', 0.7, paint=plaster, edge=0.02))
    return P, looks, piv


if __name__ == '__main__':
    driver('char_bonk', *build())
