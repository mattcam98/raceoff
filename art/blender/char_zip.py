"""Zip, a fox who never brakes. Flying goggles, a teal scarf, ears like sails."""
import math
import os
import sys

sys.path.insert(0, os.path.dirname(__file__))
from toy import *  # noqa: E402,F403

FUR, CREAM, DARK, TEAL = '#f26a1b', '#fff0d6', '#4a2418', '#12a5a0'
H = NECK


def h(f):
    return place(f, H)


def build():
    P, piv = [], {}
    # ---- head: a wide wedge, cheeks flaring into tufts, a short tilted muzzle.
    skull = place(ellipsoid(0.5, 0.43, 0.44), (0, 0.32, 0.0))
    cheeks = mirror(union(place(ellipsoid(0.24, 0.2, 0.24), (0.3, 0.17, 0.12)), capsule((0.36, 0.16, 0.05), (0.6, 0.1, -0.06), 0.12, 0.025), capsule((0.34, 0.08, 0.06), (0.52, -0.02, -0.02), 0.1, 0.02), k=0.08))
    muzzle = union(capsule((0, 0.16, 0.25), (0, 0.16, 0.56), 0.21, 0.1), mirror(place(ellipsoid(0.12, 0.085, 0.14), (0.075, 0.1, 0.47))), k=0.07)
    brow = mirror(capsule((0.1, 0.5, 0.37), (0.29, 0.53, 0.29), 0.05, 0.03))
    ears = mirror(cut(place(both(ellipsoid(0.2, 0.46, 0.13), k=0), (0.3, 0.78, -0.02), (0, -0.25, -0.3)), place(ellipsoid(0.13, 0.34, 0.09), (0.305, 0.76, 0.1), (0, -0.25, -0.3)), k=0.03))
    tuft = union(capsule((0, 0.72, 0.1), (0.05, 0.86, 0.2), 0.07, 0.015), capsule((0, 0.72, 0.04), (-0.06, 0.88, 0.1), 0.07, 0.015), k=0.05)
    sockets = mirror(place(ellipsoid(0.135, 0.165, 0.12), (0.2, 0.33, 0.43)))
    head = cut(union(skull, cheeks, muzzle, brow, ears, tuft, k=0.09), sockets, k=0.05)
    P.append(Part('head', 'skin', h(head), ((-0.72, 0.62, -0.52), (0.72, 2.1, 0.74)), 0.0125, 2500))
    P.append(Part('head', 'nose', h(place(ellipsoid(0.082, 0.06, 0.06), (0, 0.235, 0.645))), ((-0.12, 0.94, 0.55), (0.12, 1.14, 0.74)), 0.008, 160))

    # ---- goggles pushed up on the forehead.
    strap = h(place(both(shell(ellipsoid(0.52, 0.45, 0.46), 0.035), place(rbox(1, 0.05, 1, 0.02), (0, 0.17, 0.0), (-0.36, 0, 0)), k=0.012), (0, 0.32, 0.0)))
    P.append(Part('head', 'strap', strap, ((-0.6, 0.85, -0.6), (0.6, 1.75, 0.6)), 0.0105, 700))
    rims = h(mirror(place(cut(cylinder(0.155, 0.05, 0.03), place(cylinder(0.108, 0.05, 0.01), (0, 0.04, 0)), k=0.012), (0.175, 0.655, 0.345), (1.0, 0.28, 0))))
    glass = h(mirror(place(ellipsoid(0.115, 0.045, 0.115), (0.175, 0.66, 0.35), (1.0, 0.28, 0))))
    bridge = h(capsule((-0.05, 0.665, 0.4), (0.05, 0.665, 0.4), 0.03))
    P.append(Part('head', 'gold', union(rims, bridge, k=0.02), ((-0.4, 1.25, 0.15), (0.4, 1.68, 0.56)), 0.0095, 640))
    P.append(Part('head', 'glass', glass, ((-0.34, 1.3, 0.2), (0.34, 1.62, 0.52)), 0.0095, 200))

    looks = eyes(P, piv, (0.195, 0.33, 0.325), 0.15, iris='#8a4a12', look=(-0.12, 0.0))

    # ---- mouths on the muzzle.
    skin_h = h(head)
    top = H[1]
    for m in ('mouth', 'mouth_open', 'mouth_ow'):
        piv[m] = H
    smile = decal(skin_h, stroke2([(-0.19, top + 0.125), (-0.1, top + 0.045), (0, top + 0.1), (0.1, top + 0.045), (0.19, top + 0.125)], 0.013), 0.007)
    aside(P, piv, Part('mouth', 'nose', smile, ((-0.24, 0.78, 0.2), (0.24, 0.98, 0.72)), 0.0065, 260), ASIDE['mouth'])
    grin = decal(skin_h, poly2(smooth_path([(-0.17, top + 0.115), (0, top + 0.09), (0.17, top + 0.115), (0.11, top - 0.0), (0, top - 0.035), (-0.11, top - 0.0)], 5, True)), 0.006)
    aside(P, piv, Part('mouth_open', 'gum', grin, ((-0.24, 0.7, 0.2), (0.24, 0.98, 0.72)), 0.0075, 300), ASIDE['mouth_open'])
    ow = decal(skin_h, lambda u, v: np.hypot(u / 0.055, (v - top - 0.055) / 0.065) * 0.06 - 0.06, 0.007)
    aside(P, piv, Part('mouth_ow', 'gum', ow, ((-0.12, 0.74, 0.2), (0.12, 0.97, 0.72)), 0.007, 140), ASIDE['mouth_ow'])

    # ---- body: a padded racing suit, belt, boots reaching for the pedals.
    trunk = union(place(ellipsoid(0.33, 0.38, 0.27), (0, 0.34, 0.0)), place(ellipsoid(0.36, 0.17, 0.24), (0, 0.55, 0.0)), k=0.12)
    hips = place(ellipsoid(0.34, 0.2, 0.3), (0, 0.1, 0.04))
    legs = mirror(union(capsule((0.17, 0.12, 0.1), (0.2, 0.14, 0.5), 0.14, 0.12), capsule((0.2, 0.14, 0.5), (0.2, 0.05, 0.74), 0.12, 0.11), k=0.06))
    suit = union(trunk, hips, legs, k=0.1)
    plain = suit
    suit = groove(suit, lambda p: np.where((p[..., 2] > 0) & (p[..., 1] > 0.2), p[..., 0], 1.0), 0.018, 0.014)
    suit = groove(suit, lambda p: np.where(p[..., 2] < 0.1, np.abs(p[..., 0]) - 0.17 - 0.1 * p[..., 1], 1.0), 0.014, 0.012)
    P.append(Part('torso', 'suit', suit, ((-0.5, -0.14, -0.36), (0.5, 0.78, 0.92)), 0.0135, 1100))
    boots = mirror(union(place(ellipsoid(0.12, 0.13, 0.2), (0.2, 0.08, 0.86), (-0.5, 0, 0)), capsule((0.2, 0.115, 0.64), (0.2, 0.08, 0.74), 0.142, 0.135), k=0.03))
    P.append(Part('torso', 'boot', boots, ((-0.36, -0.15, 0.6), (0.36, 0.34, 1.1)), 0.012, 360))
    belt = both(grow(plain, 0.018), place(rbox(1, 0.042, 0.42, 0.02), (0, 0.3, 0)), k=0.015)
    P.append(Part('torso', 'boot', belt, ((-0.42, 0.22, -0.38), (0.42, 0.38, 0.4)), 0.0115, 320))
    P.append(Part('torso', 'gold', place(rbox(0.07, 0.055, 0.025, 0.018), (0, 0.3, surface_z(plain, 0, 0.3) + 0.02)), ((-0.1, 0.22, 0.2), (0.1, 0.38, 0.4)), 0.008, 90))

    # ---- scarf: a fat wrap, and two tails that stream out behind.
    wrap = union(place(torus(0.2, 0.085), (0, 0.73, 0.0), (0.12, 0, 0)), place(torus(0.215, 0.07), (0, 0.66, 0.01), (-0.1, 0, 0.08)), k=0.03)
    P.append(Part('torso', 'scarf', wrap, ((-0.36, 0.54, -0.34), (0.36, 0.86, 0.34)), 0.0115, 640))

    def ribbon(pts, w):
        # A flat strap following a path, waving as it goes.
        q = [np.array(v) for v in smooth_path(pts, 5)]
        return union(*[place(rbox(w, 0.022, 0.5 * float(np.linalg.norm(q[i + 1] - q[i])) + 0.03, 0.02), tuple((q[i] + q[i + 1]) / 2), (-math.asin((q[i + 1] - q[i])[1] / np.linalg.norm(q[i + 1] - q[i])), math.atan2(*(q[i + 1] - q[i])[[0, 2]]), 0)) for i in range(len(q) - 1)], k=0.03)
    streamer = union(ribbon([(0.08, 0.7, -0.2), (0.16, 0.76, -0.45), (0.22, 0.68, -0.72), (0.32, 0.76, -0.98)], 0.085), ribbon([(0.03, 0.68, -0.2), (0.04, 0.66, -0.44), (0.12, 0.56, -0.66), (0.14, 0.6, -0.84)], 0.075), k=0.02)
    P.append(Part('extra', 'scarf', streamer, ((-0.1, 0.42, -1.12), (0.48, 0.9, -0.1)), 0.0115, 700))
    piv['extra'] = (0.05, 0.7, -0.2)

    # ---- the brush: a big curled tail with a cream tip, up behind the seat.
    tail = union(capsule((0, 0.08, -0.26), (-0.22, 0.2, -0.52), 0.09, 0.14), capsule((-0.22, 0.2, -0.52), (-0.44, 0.52, -0.62), 0.15, 0.23), capsule((-0.44, 0.52, -0.62), (-0.5, 0.86, -0.56), 0.23, 0.17), capsule((-0.5, 0.86, -0.56), (-0.42, 1.14, -0.5), 0.16, 0.02), k=0.12)
    P.append(Part('tail', 'fur', tail, ((-0.82, -0.06, -0.94), (0.14, 1.24, -0.12)), 0.0145, 760))
    piv['tail'] = (0, 0.1, -0.26)
    limb(P, piv, 'suit', 'glove', cuff='gold')
    piv['head'] = H

    # ---- paint.
    def skin(px, p, n, ao):
        q = p - np.array([H])
        x, y, z = np.abs(q[:, 0]), q[:, 1], q[:, 2]
        flock(px, p)
        # Cream over the muzzle and cheeks, its edge swooping up beside the eyes.
        edge = 0.2 + 0.1 * np.sin(np.clip(x / 0.5, 0, 1) * math.pi) - 0.16 * step(0.0, 0.1, 0.1 - x) + 0.02 * (fbm(p, 14) - 0.5)
        cream = (1 - step(edge - 0.012, edge + 0.012, y)) * step(-0.1, -0.07, z + 0.12 * x)
        blend(px, cream, CREAM)
        inner = step(0.45, 0.6, y) * step(0.02, 0.06, z - 0.02) * step(0.0, 0.03, 0.15 - np.hypot((x - 0.3 - 0.26 * (y - 0.76)) , 0.42 * (y - 0.76))) * step(0.3, 0.5, n[:, 2])
        blend(px, inner, '#ffd9b0')
        blend(px, step(0.98, 1.0, y + 0.02 * np.sin(x * 60)), DARK)
        spots = 1 - step(0.028, 0.036, np.hypot(x - 0.16, y - 0.52))
        blend(px, spots * step(0.2, 0.3, z), CREAM)

    def fur(px, p, n, ao):
        flock(px, p, 0.07)
        blend(px, step(0.83, 0.855, p[:, 1] + 0.05 * np.sin(p[:, 0] * 34) + 0.03 * np.sin(p[:, 2] * 41)), CREAM)

    def suit_paint(px, p, n, ao):
        x, y = np.abs(p[:, 0]), p[:, 1]
        near = p[:, 0] < 1.5
        # A fox-orange chest band edged in teal, and a stripe down each sleeve.
        blend(px, (1 - step(0.055, 0.062, np.abs(y - 0.45))) * near, FUR)
        blend(px, (1 - step(0.01, 0.015, np.abs(np.abs(y - 0.45) - 0.075))) * near, TEAL)
        blend(px, (~near) * step(0.35, 0.5, n[:, 0]), FUR)
        px['base'] *= 0.97 + 0.06 * fbm(p, 40, 2)[:, None]

    def scarf(px, p, n, ao):
        s = np.sin(p[:, 2] * 34) * (p[:, 2] < -0.3)
        blend(px, step(0.72, 0.85, s), CREAM)
        px['base'] *= 0.9 + 0.2 * noise(p * np.array([[1, 1, 1]]), 60)[:, None]

    def gum(px, p, n, ao):
        blend(px, step(0.0, 0.012, (H[1] + 0.025) - p[:, 1]), '#ff7d7d')
        blend(px, step(0.0, 0.012, p[:, 1] - (H[1] + 0.078)), '#fffaf2')

    looks.update(
        lid=Look(FUR, FLOCK), skin=Look(FUR, FLOCK, paint=skin, edge=0.03, ao=0.6), fur=Look(FUR, FLOCK, paint=fur, edge=0.03, ao=0.6),
        nose=Look('#231a20', 0.22, edge=0.05), strap=Look('#5a3222', 0.6), glass=Look('#0f5f66', 0.05, edge=0, ao=0.2),
        gum=Look('#7a1626', 0.35, paint=gum, edge=0), suit=Look('#fff3df', 0.78, paint=suit_paint, ao=0.65), boot=Look('#4a2c22', 0.5),
        scarf=Look(TEAL, 0.9, paint=scarf, ao=0.65), glove=Look('#7a4328', 0.6))
    return P, looks, piv


if __name__ == '__main__':
    reset()
    P, looks, piv = build()
    objs = forge('char_zip', P, looks, size=1024, pivots=piv, lods=(0.35, 0.1), meta=dict(pivots=piv))
    pose_preview('char_zip', objs, mouth=os.environ.get('MOUTH', 'mouth'), lid=-0.75)
    preview('char_zip', dist=4.0, look_at=(0, 0.85, 0), views=[(28, 10), (0, 4), (205, 18)], size=(600, 600))
