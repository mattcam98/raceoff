"""Ember, a tiny dragon in hard vinyl: moulded scales, gilded horns, sailcloth wings, and oven gloves, because the wheel gets hot."""
import math
import os
import sys

sys.path.insert(0, os.path.dirname(__file__))
from toy import *  # noqa: E402,F403

RED, DEEP, SAND, SAIL, MITT = '#e03048', '#a51c3a', '#ffe0a0', '#ff9b3d', '#2f8f96'


def build():
    P, piv = [], {}
    # ---- head: a brow like a cliff, a blunt square snout, frills at the jaw.
    skull = place(ellipsoid(0.47, 0.4, 0.43), (0, 0.36, -0.03))
    snout = both(place(rbox(0.25, 0.17, 0.3, 0.13), (0, 0.17, 0.33), (0.06, 0, 0)), place(ellipsoid(0.36, 0.3, 0.42), (0, 0.17, 0.26)), k=0.05)
    nostril = mirror(place(ellipsoid(0.07, 0.06, 0.07), (0.115, 0.31, 0.54)))
    brow = mirror(capsule((0.09, 0.5, 0.37), (0.34, 0.62, 0.2), 0.075, 0.045))
    frill = mirror(union(*[capsule((0.36, 0.26 - i * 0.05, 0.02), (0.62 - i * 0.07, 0.36 - i * 0.17, -0.12), 0.075, 0.02) for i in range(3)], k=0.05))
    sockets = mirror(place(ellipsoid(0.125, 0.14, 0.1), (0.205, 0.39, 0.38)))
    holes = mirror(place(ellipsoid(0.03, 0.022, 0.04), (0.125, 0.325, 0.6)))
    plain = cut(union(skull, snout, nostril, brow, frill, k=0.08), sockets, holes, k=0.04)

    def scaly(p):
        # Rows of overlapping scallops over the crown and the back of the head, fading out towards the face.
        q = p - np.array(NECK, np.float32)
        fade = np.clip((0.02 - q[..., 2]) * 6, 0, 1)
        return plain(q) - 0.016 * fade * scale_height(q)
    P.append(Part('head', 'skin', scaly, ((-0.7, 0.72, -0.54), (0.7, 1.64, 0.74)), 0.012, 2000))
    horns = mirror(tube([(0.2, 0.64, -0.12), (0.33, 0.86, -0.2), (0.38, 1.08, -0.32), (0.3, 1.3, -0.36)], [0.1, 0.085, 0.06, 0.018], k=0.02))
    horns = groove(horns, lambda p: (np.abs((p[..., 1] * 11.5) % 1 - 0.5) - 0.001) / 11.5, 0.014, 0.01)
    P.append(Part('head', 'gilt', h(horns), ((-0.52, 1.34, -0.46), (0.52, 2.16, 0.02)), 0.0115, 640))
    crest = union(*[place(side([(-0.1, 0), (-0.05, 0.17 - i * 0.02), (0.1, 0)], 0.035, 0.03), (0, math.cos(a) * 0.38 + 0.36, -math.sin(a) * 0.42 - 0.03), (-a, 0, 0)) for i, a in enumerate((-0.15, 0.4, 0.95, 1.5, 2.05))])
    P.append(Part('head', 'gilt', h(crest), ((-0.06, 0.8, -0.68), (0.06, 1.8, 0.24)), 0.0105, 380))
    looks = eyes(P, piv, (0.205, 0.39, 0.27), 0.135, iris='#e8a51c', iris_r=0.85, pupil_r=0.42, look=(-0.08, 0.0))
    looks['gum'] = mouths(P, piv, plain, 0.13, w=0.2, lift=0.05, mat='line', z=(0.2, 0.8))
    fangs = mirror(capsule((0.13, 0.125, 0.555), (0.125, 0.07, 0.565), 0.026, 0.006))
    P.append(Part('head', 'ivory', h(fangs), ((-0.19, 0.82, 0.48), (0.19, 0.98, 0.64)), 0.0075, 90))

    # ---- body: a round belly plated in sand, stub feet with gilded claws.
    trunk = union(place(ellipsoid(0.34, 0.37, 0.3), (0, 0.3, 0.02)), place(ellipsoid(0.31, 0.2, 0.24), (0, 0.57, 0)), k=0.12)
    legs = mirror(union(capsule((0.18, 0.1, 0.08), (0.22, 0.08, 0.52), 0.165, 0.115), place(ellipsoid(0.125, 0.12, 0.14), (0.21, 0.05, 0.72)), k=0.06))
    hide = union(trunk, legs, k=0.08)
    plates = groove(hide, lambda p: np.where((p[..., 2] > 0.1) & (np.abs(p[..., 0]) < 0.19), (np.abs((p[..., 1] * 9.5) % 1 - 0.5)) / 9.5, 1.0), 0.018, 0.016)
    P.append(Part('torso', 'skin', plates, ((-0.46, -0.12, -0.36), (0.46, 0.84, 0.92)), 0.0135, 1000))
    claws = mirror(union(*[capsule((0.21 + dx, 0.09 - abs(dx) * 0.6, 0.81), (0.21 + dx * 1.15, 0.1 - abs(dx) * 0.6, 0.92), 0.036, 0.014) for dx in (-0.075, 0, 0.075)]))
    P.append(Part('torso', 'gilt', claws, ((-0.36, -0.03, 0.74), (0.36, 0.18, 0.96)), 0.0095, 200))

    # ---- wings: cloth stretched on three bent wires. Each is its own node, so they can beat.
    web = [(0.1, 0.5), (0.2, 0.76), (0.44, 1.08), (0.86, 1.24), (0.98, 1.2), (0.86, 0.98), (0.78, 0.86), (0.68, 0.84), (0.62, 0.68), (0.54, 0.58), (0.43, 0.6), (0.34, 0.48), (0.22, 0.4)]

    def bow(f):
        # Swept back, with a belly in the cloth.
        return lambda p: f(np.stack([p[..., 0], p[..., 1], p[..., 2] + 0.3 + 0.38 * (p[..., 0] - 0.12) - 0.25 * (p[..., 0] - 0.12) ** 2], -1)) * 0.85
    cloth = bow(front(web, -0.011, 0.011, 0.012))
    wires = bow(union(tube([(0.1, 0.56, 0), (0.24, 0.84, 0), (0.5, 1.12, 0), (0.98, 1.22, 0)], [0.05, 0.042, 0.036, 0.02]), capsule((0.24, 0.84, 0), (0.66, 0.85, 0), 0.03, 0.016), capsule((0.2, 0.74, 0), (0.42, 0.6, 0), 0.03, 0.016)))
    for nm, sx in (('wingL', 1), ('wingR', -1)):
        flip = (lambda f: f) if sx > 0 else (lambda f: (lambda p: f(p * np.array([-1, 1, 1], np.float32))))
        box = ((0.02, 0.34, -0.78), (1.04, 1.32, -0.2)) if sx > 0 else ((-1.04, 0.34, -0.78), (-0.02, 1.32, -0.2))
        P.append(Part(nm, 'sail', flip(cloth), box, 0.0105, 300))
        P.append(Part(nm, 'skin2', flip(wires), box, 0.0125, 300))
        piv[nm] = (sx * 0.12, 0.58, -0.28)

    # ---- tail: out from under the seat and up, ending in a gilded spade.
    tail = tube([(0, 0.12, -0.24), (-0.12, 0.14, -0.55), (-0.36, 0.32, -0.76), (-0.44, 0.62, -0.78)], [0.15, 0.13, 0.095, 0.05], k=0.04)
    P.append(Part('tail', 'skin2', tail, ((-0.6, -0.08, -0.94), (0.2, 0.74, -0.06)), 0.0125, 460))
    spade = place(both(front([(0, 0.24), (0.15, 0.0), (0.05, -0.04), (0, -0.1), (-0.05, -0.04), (-0.15, 0.0)], -0.035, 0.035, 0.035), k=0), (-0.45, 0.7, -0.78), (0, 0, 0.12))
    P.append(Part('tail', 'gilt', spade, ((-0.68, 0.54, -0.86), (-0.24, 1.02, -0.7)), 0.0105, 170))
    piv['tail'] = (0, 0.14, -0.24)

    limb(P, piv, 'skin2', 'mitt', cuff='cuff', fat=1.12)

    # ---- paint.
    def skin(px, p, n, ao):
        q = p - np.array([NECK])
        x, y, z = np.abs(q[:, 0]), q[:, 1], q[:, 2]
        on_head = (p[:, 1] > 0.8)
        fade = np.clip((0.02 - z) * 6, 0, 1) * on_head
        s = scale_height(q)
        px['base'] *= (1 - 0.36 * fade * (1 - s))[:, None]
        # Darker over the crown, sand under the jaw.
        blend(px, 0.75 * step(0.46, 0.62, y + 0.12 * (z < 0)) * (1 - step(0.05, 0.3, z)) * on_head * (0.6 + 0.4 * s), DEEP)
        blend(px, (1 - step(0.07, 0.085, y - 0.02 * np.sin(x * 9))) * step(0.0, 0.03, z) * on_head, SAND)
        blend(px, (1 - step(0.94, 1.0, np.hypot(p[:, 0] / 0.225, (p[:, 1] - 0.34) / 0.38))) * (p[:, 2] > 0.1) * (p[:, 2] < 0.42) * ~on_head, SAND)
        blend(px, step(0.8, 0.82, p[:, 2]) * ~on_head * (1 - step(0.07, 0.08, np.hypot(np.abs(p[:, 0]) - 0.21, p[:, 1] - 0.03))), SAND)

    def sail(px, p, n, ao):
        # Deckchair stripes fanning from the shoulder, and a square darned with thread.
        x, y = np.abs(p[:, 0]), p[:, 1]
        a = np.arctan2(y - 0.42, x - 0.02)
        blend(px, step(-0.15, 0.15, np.sin(a * 19)), '#fff0cf')
        u, v = x - 0.52, y - 0.95
        blend(px, (np.maximum(np.abs(u), np.abs(v)) < 0.075) * (p[:, 0] < 0), '#3aa6ad')
        blend(px, stitches(p, u + v, np.maximum(np.abs(u), np.abs(v)) - 0.06, 0.03, 0.005) * (p[:, 0] < 0), '#fff8ea')
        px['base'] *= (0.94 + 0.1 * noise(p, 90))[:, None]

    def mitt(px, p, n, ao):
        # Quilted in diamonds.
        u, v = (p[:, 0] - 3) * 17 + p[:, 1] * 17, (p[:, 0] - 3) * 17 - p[:, 1] * 17
        line = np.minimum(np.abs(u % 1 - 0.5), np.abs(v % 1 - 0.5))
        px['base'] *= (0.72 + 0.28 * step(0.0, 0.14, line))[:, None]

    looks.update(
        lid=Look(DEEP, 0.4), skin=Look(RED, 0.38, paint=skin, edge=0.06, ao=0.65), skin2=Look(RED, 0.38, edge=0.06, ao=0.6), gilt=Look('#f0b03a', 0.28, 0.9, edge=0.1, ao=0.5),
        line=Look('#5a0f22', 0.4, edge=0), ivory=Look('#fff8ea', 0.3), sail=Look(SAIL, 0.85, paint=sail, edge=0.02), mitt=Look(MITT, 0.9, paint=mitt, edge=0.02), cuff=Look('#fff3dc', 0.9))
    return P, looks, piv


def scale_height(q):
    """0 to 1 over a field of overlapping scales, worked from the head's own latitude and longitude."""
    d = q - np.array([0, 0.36, -0.03])
    lat = np.arctan2(d[..., 1], np.hypot(d[..., 0], d[..., 2])) / 0.2
    lon = np.arctan2(d[..., 0], -d[..., 2]) / 0.24
    best = 0
    # Each scale is a disc hanging from the row above; the topmost one at a point wins.
    for up in (0, 1):
        r = np.floor(lat) + up
        u = lon - 0.5 * (r % 2)
        u = u - np.round(u)
        t = np.hypot(u * 1.75, (lat - r - 0.12) * 0.95)
        best = np.maximum(best, np.where(t < 0.98, 1 - 0.55 * (r - lat + 0.9) * (up == 1) - 0.2 * (up == 0), 0) * (1 - np.clip((t - 0.86) / 0.12, 0, 1)))
    return np.clip(best, 0, 1)


if __name__ == '__main__':
    driver('char_ember', *build())
