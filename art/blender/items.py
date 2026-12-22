"""
Everything the toys throw, drop and collect: the item parcel (`item_box`) and the rest in one set (`items`), so all
of them share a material. Each piece is instanced by items3d.ts, which also says how much bigger it is in the game:
big flat things are made small here so they do not take the whole texture.

  item_box   box      a parcel in mustard card, tied with ribbon, a "?" sticker on each side
  items      ball     bouncy ball, radius 0.9
             bee      clockwork felt bee flying to +z; `wing` is one card wing, its root at the origin, pointing +x
             bomb     standing on y = 0; its shell is white for the game to tint
             plane    paper dart pointing +z
             slick    a spill of radius 1, white for the game to tint
             butter   an unwrapped pat on y = 0
             candy    gobstopper, radius 1
             hand     a felt glove, palm down, fingers to +z; the cuff takes the player's colour
"""
import math
import os
import sys

sys.path.insert(0, os.path.dirname(__file__))
from forge import *  # noqa: E402,F403
from toy import blend, flock  # noqa: E402

MUSTARD, LAGOON, TOMATO, PAPER, INK, LEAF, SKY = '#ffb81f', '#12a5a0', '#f2452d', '#fff5e1', '#231f2b', '#46b04a', '#5bb8f0'


def soft(d, w=0.012):
    """1 inside a 2D shape, 0 outside, its edge w wide."""
    return 1 - step(-w, w, d)


def question(u, v, s=1.0):
    """Distance to a hand-painted question mark, about 1 tall."""
    hook = stroke2([(-0.25, 0.22), (-0.17, 0.43), (0.04, 0.5), (0.25, 0.38), (0.25, 0.17), (0.08, 0.02), (0.01, -0.17)], 0.105)
    return np.minimum(hook(u / s, v / s), np.hypot(u / s - 0.01, v / s + 0.43) - 0.125) * s


def star2(u, v, r, points=5, inner=0.5, turn=0.0):
    """Roughly the distance to a rounded star, one point up."""
    a = np.arctan2(u, v) + turn
    w = np.abs(((a / (2 * math.pi) * points) + 0.5) % 1 - 0.5) * 2
    return np.hypot(u, v) - r * (1 - (1 - inner) * w)


def parcel():
    B = 1.02
    body = rbox(B, 0.98, B, 0.1)

    def card(p):
        # The lid is a slightly wider tray than the box, as gift boxes are.
        lid = place(rbox(B + 0.07, 0.24, B + 0.07, 0.07), (0, 0.8, 0))
        return smin(body(p), lid(p), 0.01)
    outer = grow(card, 0.045)
    band = 0.2
    ribbon = both(outer, lambda p: np.minimum(np.abs(p[..., 0]), np.abs(p[..., 2])) - band, k=0.03)
    # The bow: two fat loops, a knot and two tails with cut ends.
    loop = place(lambda p: smax(np.abs(length(p * np.array([0.72, 1.12, 0], np.float32)) - 0.34) - 0.05, np.abs(p[..., 2]) - 0.24, 0.05), (0.5, 0, 0))
    bow = place(union(place(mirror(place(loop, (0, 0.12, 0), (0, 0, 0.42))), (0, 0, 0)), ellipsoid(0.2, 0.18, 0.27), k=0.08), (0, 1.24, 0), (0, 0.6, 0))
    tails = place(mirror(place(rbox(0.42, 0.035, 0.17, 0.03), (0.42, 0.0, 0.32), (0, -0.5, -0.12))), (0, 1.13, 0), (0, 0.6, 0))

    def label(p):
        q = np.stack([np.where(np.abs(p[..., 0]) > np.abs(p[..., 2]), p[..., 2], p[..., 0]), p[..., 1] + 0.14], -1)
        d = np.hypot(q[..., 0], q[..., 1]) - 0.7
        out = np.maximum(np.abs(p[..., 0]), np.abs(p[..., 2]))
        return smax(np.maximum(d, np.abs(out - (B + 0.06)) - 0.035), p[..., 1] - 0.58, 0.02)

    def paint_card(px, p, n, ao):
        px['base'] *= (0.95 + 0.09 * fbm(p, 4))[:, None]
        # Hand-stamped paper dots, clear of the ribbon.
        side_on = np.abs(n[:, 1]) < 0.6
        u = np.where(np.abs(n[:, 0]) > 0.6, p[:, 2], p[:, 0])
        v = np.where(side_on, p[:, 1], p[:, 2])
        d = np.hypot((u * 2.6) % 1 - 0.5, (v * 2.6) % 1 - 0.5) - 0.17
        blend(px, soft(d, 0.03), '#ffe08a')

    def paint_label(px, p, n, ao):
        ax = np.abs(p[:, 0]) > np.abs(p[:, 2])
        # Read left to right from outside, on every side.
        u = np.where(ax, -np.sign(p[:, 0]) * p[:, 2], np.sign(p[:, 2]) * p[:, 0])
        v = p[:, 1] + 0.14
        blend(px, soft(np.abs(np.hypot(u, v) - 0.63) - 0.022), TOMATO)
        blend(px, soft(question(u, v, 0.98)), INK)

    def paint_ribbon(px, p, n, ao):
        w = np.minimum(np.abs(p[:, 0]), np.abs(p[:, 2]))
        on_box = p[:, 1] < 1.08
        blend(px, soft(np.abs(w - band + 0.055) - 0.017) * on_box, '#bdf0e4')
    looks = dict(card=Look(MUSTARD, 0.62, paint=paint_card, edge=0.05, glow=0.06), label=Look(PAPER, 0.7, paint=paint_label, edge=0, glow=0.08), ribbon=Look(LAGOON, 0.42, paint=paint_ribbon, edge=0.05, glow=0.06))
    m = ((-1.3, -1.2, -1.3), (1.3, 1.25, 1.3))
    forge('item_box', [
        Part('box', 'card', card, m, 0.028, 150),
        Part('box', 'ribbon', ribbon, m, 0.022, 190),
        Part('box', 'ribbon', union(bow, tails), ((-1.4, 0.95, -1.4), (1.4, 1.95, 1.4)), 0.02, 420, name='bow'),
        Part('box', 'label', label, m, 0.02, 300),
    ], looks, size=1024, extrude=0.06)
    preview('item_box', dist=7, look_at=(0, 0.3, 0), views=[(25, 14), (130, 30)], size=(640, 560), extra=lift(1.3))


def lift(y):
    """Raise everything so the preview's floor does not cut it."""
    def f():
        for o in bpy.context.scene.objects:
            if o.name.startswith('floor'):
                o.location.z = -y
    return f


# Where each piece is modelled: far enough apart not to shade each other.
SPOT = {n: (4.4 * (i % 3 - 1), 0, 4.4 * (i // 3 - 1)) for i, n in enumerate(['ball', 'bee', 'bomb', 'plane', 'slick', 'butter', 'candy', 'hand', 'wing'])}


def items():
    parts, looks = [], {}

    def part(node, look, f, lo, hi, voxel, tris):
        s = np.array(SPOT[node])
        parts.append(Part(node, look, place(f, tuple(s)), (tuple(s + lo), tuple(s + hi)), voxel, tris, name=f'{node}.{look}.{len(parts)}'))

    def look(name, node, base, rough, paint, **kw):
        s = np.array(SPOT[node])
        looks[name] = Look(base, rough, paint=(lambda px, p, n, ao: paint(px, p - s, n, ao)) if paint else None, **kw)

    # -------------------------------- bouncy ball: a moulded star each side, a wave round its middle
    def ball(p):
        d = length(p) - 0.9
        near = np.abs(d) < 0.2
        q = p[near]
        out = d.copy()
        e = np.maximum(-star2(q[..., 0], q[..., 1], 0.5, inner=0.52), 0)
        out[near] -= 0.035 * np.clip(e * 14, 0, 1)
        return out

    def paint_ball(px, p, n, ao):
        lon = np.arctan2(p[:, 1], p[:, 0])
        w = p[:, 2] + 0.07 * np.sin(lon * 6)
        blend(px, soft(np.abs(w) - 0.17), PAPER)
        blend(px, soft(np.abs(np.abs(w) - 0.31) - 0.035), MUSTARD)
        blend(px, soft(star2(p[:, 0], p[:, 1], 0.5, inner=0.52)), MUSTARD)
    look('ball', 'ball', LEAF, 0.3, paint_ball, edge=0.02)
    part('ball', 'ball', ball, (-1, -1, -1), (1, 1, 1), 0.02, 520)

    # -------------------------------- seeker bee: felt body, bead eyes, a clockwork key
    body = ellipsoid(0.74, 0.7, 0.98)

    def seams(p):
        z = p[..., 2]
        return body(p) + 0.03 * np.exp(-((((z + 0.98) * 2.3) % 1 - 0.5) / 0.09) ** 2) * (np.abs(z) < 0.72)
    head = place(ellipsoid(0.56, 0.53, 0.46), (0, 0.1, 0.92))
    part('bee', 'bee', union(seams, head, k=0.12), (-0.9, -0.9, -1.2), (0.9, 0.9, 1.5), 0.024, 520)
    part('bee', 'bead', mirror(place(sphere(0.19), (0.3, 0.2, 1.24))), (-0.7, -0.1, 0.95), (0.7, 0.5, 1.5), 0.02, 160)
    part('bee', 'felt', union(mirror(tube([(0.16, 0.5, 1.05), (0.24, 0.85, 1.2), (0.36, 1.05, 1.42)], 0.05)), mirror(place(sphere(0.15), (0.37, 1.1, 1.45))), capsule((0, 0, -0.9), (0, -0.05, -1.35), 0.17, 0.03), k=0.03), (-0.7, -0.3, -1.5), (0.7, 1.35, 1.7), 0.02, 330)
    hole = place(torus(0.2, 0.075), (0.24, 0, 0), (math.pi / 2, 0, 0))
    key = union(capsule((0, 0.6, -0.4), (0, 1.0, -0.4), 0.075), place(mirror(hole), (0, 1.2, -0.4)), k=0.05)
    part('bee', 'brass', key, (-0.7, 0.5, -0.65), (0.7, 1.6, -0.15), 0.02, 300)

    def paint_bee(px, p, n, ao):
        flock(px, p, 0.07)
        z = p[:, 2]
        blend(px, soft(np.abs(((z + 0.98) * 1.15) % 1 - 0.5) - 0.25, 0.02) * (z < 0.62), INK, 0.9)
        # A smile, and round pink cheeks.
        up = p[:, 1] - 0.1
        smile = np.abs(np.hypot(p[:, 0], up + 0.02) - 0.17) - 0.022
        blend(px, soft(smile) * (up < -0.06) * (z > 1.1), INK)
        blend(px, soft(np.hypot(np.abs(p[:, 0]) - 0.4, up + 0.1) - 0.085, 0.02) * (z > 1.0), '#ff8a5c')

    def paint_bead(px, p, n, ao):
        blend(px, soft(np.hypot(np.abs(p[:, 0]) - 0.27, p[:, 1] - 0.28) - 0.06) * (n[:, 2] > 0), '#ffffff')
    look('bee', 'bee', '#ffbf26', 0.88, paint_bee, edge=0.03)
    look('bead', 'bee', '#17141c', 0.08, paint_bead, edge=0)
    look('felt', 'bee', '#2b2733', 0.8, None)
    look('brass', 'bee', '#e8b34a', 0.32, None, metal=0.85)

    # One wing cut from card, the same above and below so it can be turned over for the other side.
    outline = [(0, 0), (0.35, 0.3), (0.95, 0.5), (1.4, 0.36), (1.52, 0), (1.4, -0.36), (0.95, -0.5), (0.35, -0.3)]
    part('wing', 'card', plan(outline, -0.03, 0.03, 0.02, curve=True), (-0.1, -0.1, -0.7), (1.7, 0.1, 0.7), 0.02, 110)

    def paint_wing(px, p, n, ao):
        blend(px, soft(poly2(smooth_path([(x * 0.78 + 0.16, z * 0.68) for x, z in outline], 5, True))(p[:, 0].astype(np.float32), p[:, 2].astype(np.float32)), 0.015), '#cfeaf7')
        blend(px, soft(np.abs(p[:, 2]) - 0.018) * (p[:, 0] < 1.2), SKY)
    look('card', 'wing', '#fffaf0', 0.8, paint_wing, edge=0)

    # -------------------------------- pop bomb: an enamel ball with a star label, a brass collar and a twine fuse
    shell_ = place(sphere(1.1), (0, 1.1, 0))
    part('bomb', 'shell', shell_, (-1.2, -0.1, -1.2), (1.2, 2.3, 1.2), 0.026, 480)
    part('bomb', 'collar', place(union(cylinder(0.42, 0.16, 0.05), place(cylinder(0.33, 0.26, 0.05), (0, 0.12, 0)), k=0.02), (0, 2.2, 0)), (-0.5, 1.95, -0.5), (0.5, 2.7, 0.5), 0.02, 210)
    path = [(0, 2.45, 0), (0.2, 2.72, 0.06), (0.02, 2.94, -0.08), (0.22, 3.12, 0)]
    part('bomb', 'twine', tube(path, 0.085), (-0.2, 2.35, -0.3), (0.45, 3.3, 0.3), 0.018, 160)

    def paint_shell(px, p, n, ao):
        # The labels are printed on: they keep their own colour while the shell is tinted.
        s = star2(p[:, 0], p[:, 1] - 1.1, 0.74, inner=0.55)
        k = soft(s)
        blend(px, k, PAPER, 0.6)
        blend(px, soft(star2(p[:, 0], p[:, 1] - 1.1, 0.52, inner=0.55)), MUSTARD, 0.6)
        px['mask'][:, 0] *= 1 - np.clip(k, 0, 1)

    def paint_twine(px, p, n, ao):
        blend(px, soft(((p[:, 1] * 7 + np.arctan2(p[:, 2], p[:, 0]) / 6.283) % 1) - 0.5, 0.1), '#b98a52')
        blend(px, step(3.05, 3.1, p[:, 1]), TOMATO)
    look('shell', 'bomb', '#ffffff', 0.2, paint_shell, mask='main', edge=0)
    look('collar', 'bomb', '#e8b34a', 0.3, None, metal=0.85)
    look('twine', 'bomb', '#e6cfa0', 0.85, paint_twine)

    # -------------------------------- paper jet: a folded dart in squared school paper
    def fold(sx):
        return place(plan([(0, 1.75), (1.6, -1.25), (0.05, -1.25)] if sx > 0 else [(0, 1.75), (-1.6, -1.25), (-0.05, -1.25)], -0.024, 0.024, 0.01), (0, 0.02, 0), (0, 0, 0.16 * sx))
    keel = side([(1.75, 0.02), (-1.25, 0.05), (-1.1, -0.62)], 0.045, 0.02)
    winglets = mirror(place(side([(-0.35, 0), (-1.25, 0), (-1.25, 0.42)], 0.024, 0.01), (1.38, 0.22, 0)))
    part('plane', 'paper', union(fold(1), fold(-1), keel, winglets, k=0.02), (-1.8, -0.75, -1.45), (1.8, 0.8, 1.9), 0.02, 330)

    def paint_paper(px, p, n, ao):
        g = np.minimum(np.abs((p[:, 0] * 4.5) % 1 - 0.5), np.abs((p[:, 2] * 4.5) % 1 - 0.5))
        flat = np.abs(n[:, 1]) > 0.7
        blend(px, soft(g - 0.045, 0.02) * flat * 0.5, SKY)
        # A brushed tomato racing stripe on each wing, and the keel and winglets painted to match.
        blend(px, soft(np.abs(np.abs(p[:, 0]) - (1.75 - p[:, 2]) * 0.34) - 0.13, 0.02) * flat, TOMATO)
        blend(px, (1.0 * (np.abs(n[:, 0]) > 0.8)), TOMATO)
    look('paper', 'plane', '#fffaf0', 0.75, paint_paper, edge=0)

    # -------------------------------- a spill: thick, glossy, with a clear lip
    def lobes(a):
        return 0.86 + 0.09 * np.sin(a * 3 + 0.6) + 0.055 * np.sin(a * 5 + 2.1) + 0.03 * np.sin(a * 8)

    def slick(p):
        r = np.sqrt(p[..., 0] ** 2 + p[..., 2] ** 2 + 1e-9)
        e = (r - lobes(np.arctan2(p[..., 2], p[..., 0]))) * 0.9
        # Low in the middle, a rounded bead at the edge.
        top = 0.045 + 0.03 * np.exp(-((e + 0.1) / 0.07) ** 2)
        return smax(smax(e, p[..., 1] - top, 0.08), -p[..., 1] - 0.01, 0.0)
    drops_ = [place(ellipsoid(r, 0.05, r), (x, 0.0, z)) for x, z, r in ((0.98, 0.42, 0.09), (-0.72, -0.86, 0.1), (-1.02, 0.3, 0.07))]
    part('slick', 'spill', union(slick, *drops_), (-1.2, -0.03, -1.2), (1.2, 0.15, 1.2), 0.016, 330)

    def paint_spill(px, p, n, ao):
        a = np.arctan2(p[:, 2], p[:, 0])
        r = np.hypot(p[:, 0], p[:, 2])
        R = lobes(a)
        # Two painted highlights that follow the rim: they say "wet" from any angle, whatever the light.
        for c, w in ((-2.2, 0.62), (0.75, 0.38)):
            da = np.abs((a - c + math.pi) % (2 * math.pi) - math.pi)
            k = soft(np.hypot(np.maximum(da - w, 0) * r, r - R * 0.78) - 0.045 * (1.1 - da / (w + 0.3)))
            blend(px, k, '#ffffff', 0.3)
            px['mask'][:, 0] *= 1 - np.clip(k * 0.75, 0, 1)
    look('spill', 'slick', '#ffffff', 0.1, paint_spill, mask='main', edge=0, ao=0)

    # -------------------------------- butter: a pat with its foil folded back
    pat = place(rbox(0.6, 0.23, 0.42, 0.07), (0, 0.23, 0))
    part('butter', 'butter', cut(pat, place(sphere(0.12), (0.62, 0.5, 0.42)), k=0.05), (-0.7, -0.05, -0.55), (0.7, 0.55, 0.55), 0.014, 190)

    def foil(p):
        crinkle = 0.02 * (noise(p, 7, 3) - 0.5)
        return smax(shell(grow(pat, 0.05), 0.035)(p) + crinkle, p[..., 0] + 0.08 + 0.1 * np.sin(p[..., 2] * 9) * 0.6, 0.02)
    part('butter', 'foil', foil, (-0.8, -0.1, -0.6), (0.2, 0.62, 0.6), 0.013, 240)

    def paint_foil(px, p, n, ao):
        blend(px, soft(np.abs((p[:, 0] + p[:, 2]) * 3.2 % 1 - 0.5) - 0.2, 0.03) * (np.abs(n[:, 1]) > 0.5), SKY)
    look('butter', 'butter', '#ffd84d', 0.38, None, edge=0.12)
    look('foil', 'butter', '#fff8ea', 0.4, paint_foil, edge=0.04)

    # -------------------------------- gobstopper: swirled sugar, a layer chipped away
    chip = place(sphere(0.42), (0.55, 0.62, 0.72))
    part('candy', 'candy', union(cut(sphere(1.0), chip, k=0.04), sphere(0.9)), (-1.1, -1.1, -1.1), (1.1, 1.1, 1.1), 0.024, 460)

    def paint_candy(px, p, n, ao):
        r = np.linalg.norm(p, axis=1)
        q = p / r[:, None]
        a = np.arctan2(q[:, 2], q[:, 0]) + q[:, 1] * 1.6
        blend(px, soft(np.abs((a / (2 * math.pi) * 6) % 1 - 0.5) - 0.25, 0.02), PAPER)
        blend(px, 1 - step(0.93, 0.95, r), MUSTARD)
    look('candy', 'candy', '#ee3f66', 0.16, paint_candy, edge=0.03)

    # -------------------------------- the giant's hand: a stuffed felt glove
    S = 0.16
    palm = place(rbox(3.5 * S, 1.25 * S, 3.7 * S, 1.1 * S), (0, 0, 0))
    digits = []
    for i in range(4):
        x, L = (-2.65 + i * 1.77) * S, (4.4 - abs(i - 1.6) * 0.75) * S
        z0 = 3.0 * S
        digits.append(tube([(x, 0, z0), (x * 1.03, -0.05 * S, z0 + L * 0.5), (x * 1.05, -1.5 * S, z0 + L)], [0.92 * S, 0.98 * S, 0.9 * S]))
    thumb = tube([(2.6 * S, -0.2 * S, -1.2 * S), (4.6 * S, -0.7 * S, 0.8 * S), (5.0 * S, -1.6 * S, 3.0 * S)], [1.1 * S, 1.08 * S, 0.95 * S])
    glove = union(palm, union(*digits), thumb, k=0.07)
    part('hand', 'glove', glove, (-0.8, -0.45, -0.8), (1.05, 0.35, 1.35), 0.02, 900)
    cuff = lambda p: length(np.stack([p[..., 0] * 0.86, p[..., 1] * 1.35, np.maximum(np.abs(p[..., 2] + 1.0) - 0.42, 0) * 1.0], -1)) - 0.5 - 0.02 * np.cos(np.arctan2(p[..., 1] * 1.5, p[..., 0]) * 22)
    part('hand', 'cuff', both(cuff, plane((0, 0, -1), 1.45), k=0.03), (-0.85, -0.6, -1.6), (0.85, 0.6, -0.4), 0.018, 420)

    def paint_glove(px, p, n, ao):
        flock(px, p, 0.06)
        # Running stitches along the back of each finger.
        for i in range(4):
            x = (-2.65 + i * 1.77) * S
            blend(px, soft(np.abs(p[:, 0] - x * 1.02) - 0.014) * (p[:, 1] > 0.05) * (p[:, 2] > -0.15) * (p[:, 2] < 0.62) * ((p[:, 2] * 11) % 1 < 0.6), '#c98a3a')

    def paint_cuff(px, p, n, ao):
        flock(px, p, 0.06)
        k = soft(np.abs(p[:, 2] + 1.0) - 0.1)
        blend(px, k, PAPER)
        px['mask'][:, 0] *= 1 - np.clip(k, 0, 1)
    look('glove', 'hand', '#fff0d2', 0.9, paint_glove, edge=0.02)
    look('cuff', 'hand', '#ffffff', 0.9, paint_cuff, mask='main', edge=0.03)

    forge('items', parts, looks, size=1024, pivots=SPOT, extrude=0.05)
    preview('items', tint='#3a3a55', dist=19, look_at=(0, 0.3, 0), views=[(20, 38), (200, 30)], size=(1280, 1100), extra=lift(1.3))


if __name__ == '__main__':
    todo = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else ['parcel', 'items']
    for name in todo:
        reset()
        globals()[name]()
