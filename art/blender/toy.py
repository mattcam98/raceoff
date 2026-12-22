"""
What every driver has in common. A driver is an action figure: moulded pieces
that turn at their joints, so no skinning is needed.

Nodes, each with its own pivot (game space, driver's seat at the origin):
  torso                 sits on the seat
  head                  turns at the neck
  eyeL eyeR             balls that look around
  lidL lidR             half shells; turned forward they blink or squint
  mouth, mouth_open, mouth_ow   one shown at a time
  arm fore hand         one side (+x); the game mirrors it. Each hangs along -y from its joint
  tail, extra           anything that wags or streams, pivot given by the character
  wingL wingR, windup   optional: a pair that flaps, and a key that turns about z
"""
import math
import os
import sys

sys.path.insert(0, os.path.dirname(__file__))
from forge import *  # noqa: E402,F403

NECK = (0, 0.8, 0.0)
UPPER, FORE = 0.36, 0.34

FLOCK = 0.86


def eyes(parts, pivots, at, r, squash=(1, 1, 1), iris='#7a3d12', iris_r=0.74, pupil_r=0.46, lid='lid', look=(0.0, 0.0)):
    """Two eyeballs and their lids. `at` is the +x eye's centre in head space."""
    looks = {}

    def paint(px, p, n, ao):
        # Work from the ball's own direction, seen from whichever eye this is.
        c = np.where(p[:, :1] > 0, 1, -1) * np.array([[1, 0, 0]]) * at[0] + np.array([[0, NECK[1] + at[1], NECK[2] + at[2]]])
        d = p - c
        d = d / np.linalg.norm(d, axis=1, keepdims=True)
        d[:, 0] -= look[0] * np.sign(p[:, 0])
        d[:, 1] -= look[1]
        a = np.arccos(np.clip(d[:, 2] / np.linalg.norm(d, axis=1), -1, 1))
        ir = 1 - step(iris_r - 0.03, iris_r + 0.03, a)
        pu = 1 - step(pupil_r - 0.03, pupil_r + 0.03, a)
        ring = ir * step(iris_r - 0.16, iris_r - 0.02, a)
        shade = lin(iris)[None] * (0.75 + 1.1 * np.clip(-d[:, 1:2] + 0.15, 0, 1))
        col = lin('#fffaf2')[None] * (1 - ir[:, None]) + shade * ir[:, None]
        col = col * (1 - 0.7 * ring[:, None])
        col = col * (1 - pu[:, None]) + lin('#14111a')[None] * pu[:, None]
        # Two catchlights, always up and to the same side.
        for u, v, s in ((-0.2, 0.3, 0.17), (0.2, -0.2, 0.08)):
            q = 1 - step(s - 0.025, s + 0.025, np.hypot(d[:, 0] - u, d[:, 1] - v))
            q = q * (d[:, 2] > 0)
            col = col * (1 - q[:, None]) + q[:, None]
            px['mask'][:, 2] = np.maximum(px['mask'][:, 2], q * 0.5)
        px['base'] = col
        px['rough'] = np.full(len(p), 0.08)
    looks['eye'] = Look('#ffffff', 0.08, paint=paint, edge=0, ao=0.7)
    for side, sx in (('L', 1), ('R', -1)):
        c = (sx * at[0], NECK[1] + at[1], NECK[2] + at[2])
        b = tuple(np.array(c) - r * 1.2), tuple(np.array(c) + r * 1.2)
        parts.append(Part(f'eye{side}', 'eye', place(sphere(r), c), b, r / 14, 260))
        lidf = place(both(shell(sphere(r * 1.13), r * 0.1), plane((0, -1, 0), 0.0), k=0.012), c)
        pivots[f'eye{side}'] = pivots[f'lid{side}'] = c
        aside(parts, pivots, Part(f'lid{side}', lid, lidf, b, r / 16, 220), ASIDE[f'lid{side}'])
    return looks


def aside(parts, pivots, part, d):
    """Add a part modelled `d` away from where it goes. Lids and mouths lie so close to other pieces that their bakes would mix."""
    part.home = tuple(pivots[part.node])
    part.f = place(part.f, d)
    part.box = tuple(np.array(part.box[0]) + d), tuple(np.array(part.box[1]) + d)
    pivots[part.node] = tuple(np.array(part.home) + d)
    parts.append(part)


# Clear of the head and the arm pieces, but inside their spread: the occlusion bake's reach follows the model's size.
ASIDE = dict(lidL=(2.7, 0.8, 0), lidR=(3.6, 0.8, 0), mouth=(2.4, 0, 0), mouth_open=(3.2, 0, 0), mouth_ow=(2.4, 0, 1.2))


def limb(parts, pivots, sleeve, glove, cuff=None, fat=1.0):
    """Arm pieces hanging down from the origin: the game bends them to the wheel."""
    up = capsule((0, 0, 0), (0, -UPPER, 0), 0.105 * fat, 0.085 * fat)
    fo = capsule((0, 0, 0), (0, -FORE + 0.05, 0), 0.088 * fat, 0.082 * fat)
    parts.append(Part('arm', sleeve, place(up, (2, 0, 0)), ((1.85, -0.5, -0.15), (2.15, 0.15, 0.15)), 0.011, 170))
    parts.append(Part('fore', sleeve, place(fo, (2.5, 0, 0)), ((2.35, -0.5, -0.15), (2.65, 0.15, 0.15)), 0.011, 150))
    if cuff:
        parts.append(Part('fore', cuff, place(torus(0.075 * fat, 0.035), (2.5, -FORE + 0.075, 0)), ((2.35, -0.4, -0.15), (2.65, -0.15, 0.15)), 0.01, 160))
    # A mitten closed round the wheel: palm, a roll of fingers and a thumb.
    palm = place(ellipsoid(0.105, 0.115, 0.095), (3, -0.05, 0))
    fingers = union(*[capsule((2.93 + i * 0.047, -0.13, 0.05), (2.93 + i * 0.047, -0.1, 0.115), 0.036) for i in range(4)], k=0.02)
    thumb = capsule((2.91, -0.03, 0.05), (2.9, -0.1, 0.12), 0.036)
    parts.append(Part('hand', glove, union(palm, fingers, thumb, k=0.035), ((2.82, -0.24, -0.15), (3.18, 0.1, 0.2)), 0.009, 420))
    pivots.update(arm=(2, 0, 0), fore=(2.5, 0, 0), hand=(3, 0, 0))


def flock(px, p, amount=0.05, f=26):
    """The soft, slightly uneven nap of flocked vinyl."""
    px['base'] = px['base'] * (1 - amount + 2 * amount * fbm(p, f)[:, None])


def blend(px, k, colour, rough=None):
    k = np.clip(np.asarray(k, float), 0, 1)
    px['base'] = px['base'] * (1 - k[:, None]) + lin(colour)[None] * k[:, None]
    if rough is not None:
        px['rough'] = px['rough'] * (1 - k) + rough * k


def pose_preview(name, objs, **kw):
    """Put the pieces together roughly as they sit in the game, for a portrait."""
    import mathutils
    ob = {o.name: o for o in objs}

    def g(x, y, z):
        return mathutils.Vector((x, -z, y))
    for o in objs:
        if o.name.startswith(('mouth_open', 'mouth_ow')) and kw.get('mouth', 'mouth') != o.name.split('_lod')[0]:
            o.location = g(0, -50, 0)
        if o.name.startswith('mouth') and not o.name.startswith(('mouth_o',)) and kw.get('mouth', 'mouth') != 'mouth':
            o.location = g(0, -50, 0)
        if o.name.startswith('lid'):
            o.rotation_euler = (kw.get('lid', -0.45), 0, 0)
        if o.name.startswith(('arm', 'fore', 'hand')):
            S, E, W = g(0.33, 0.6, 0.02), g(0.44, 0.33, 0.24), g(0.22, 0.42, 0.52)
            a, b = {'a': (S, E), 'f': (E, W), 'h': (W, W + (W - E))}[o.name[0]]
            o.location = a
            # Each piece hangs along game -y, which is Blender -z.
            o.rotation_euler = (b - a).to_track_quat('-Z', 'Y').to_euler()


# ---------------------------------------------------------------- shared by the drivers after Zip


def h(f):
    """Head space: the neck at the origin."""
    return place(f, NECK)


def mouths(parts, pivots, face, y, w=0.17, lift=0.05, mat='ink', cat=False, z=(0.1, 0.8), s=1.0):
    """The three mouths, laid on surface `face` (head space) at height `y`. `cat` gives the two-lobed smile; `z` keeps them off whatever is behind the chin."""
    f, t = h(face), NECK[1] + y
    for m in ('mouth', 'mouth_open', 'mouth_ow'):
        pivots[m] = NECK
    line = [(-w, t + lift), (-w * 0.75, t - 0.008), (-w * 0.35, t - 0.018), (0, t + 0.012), (w * 0.35, t - 0.018), (w * 0.75, t - 0.008), (w, t + lift)] if cat else [(-w, t + lift), (-w * 0.55, t - 0.005), (0, t - 0.02), (w * 0.55, t - 0.005), (w, t + lift)]
    lo, hi = t - 0.16 * s, t + lift + 0.05
    aside(parts, pivots, Part('mouth', mat, decal(f, stroke2(line, 0.0135 * s), 0.007), ((-w - 0.05, lo, z[0]), (w + 0.05, hi, z[1])), 0.0065, 260), ASIDE['mouth'])
    grin = [(-w * 0.95, t + lift * 0.8), (0, t + 0.012), (w * 0.95, t + lift * 0.8), (w * 0.62, t - 0.075 * s), (0, t - 0.115 * s), (-w * 0.62, t - 0.075 * s)]
    aside(parts, pivots, Part('mouth_open', 'gum', decal(f, poly2(smooth_path(grin, 5, True)), 0.006), ((-w - 0.05, lo, z[0]), (w + 0.05, hi, z[1])), 0.0075, 280), ASIDE['mouth_open'])
    aside(parts, pivots, Part('mouth_ow', 'gum', decal(f, lambda u, v: np.hypot(u / 0.06, (v - t + 0.02) / 0.07) * 0.065 - 0.065, 0.007), ((-0.13, lo, z[0]), (0.13, hi, z[1])), 0.007, 130), ASIDE['mouth_ow'])

    def gum(px, p, n, ao):
        blend(px, step(0.0, 0.012, (t - 0.055 * s) - p[:, 1]), '#ff7d7d')
    return Look('#7a1626', 0.35, paint=gum, edge=0)


def strap(pts, w, thick=0.022):
    """A flat ribbon along a path, `w` wide each way, lying flat."""
    q = [np.array(v) for v in smooth_path(pts, 5)]
    out = []
    for a, b in zip(q[:-1], q[1:]):
        d = b - a
        L = float(np.linalg.norm(d))
        out.append(place(rbox(w, thick, 0.5 * L + 0.03, thick * 0.9), tuple((a + b) / 2), (-math.asin(d[1] / L), math.atan2(d[0], d[2]), 0)))
    return union(*out, k=0.03)


def stitches(p, along, across, pitch=0.05, w=0.007, fill=0.62):
    """0 to 1: a sewn line where `across` is 0, dashes running with `along`."""
    return (1 - step(w, w * 1.7, np.abs(across))) * (np.abs((along / pitch) % 1 - 0.5) < fill / 2)


def driver(name, P, looks, piv, views=None, dist=4.7, lid=-0.6, size=1024):
    """Build a driver and take their portrait: from the front, and twice from behind, where players see them."""
    reset()
    piv.update(head=NECK)
    objs = forge(name, P, looks, size=size, pivots=piv, lods=(0.33, 0.09), meta=dict(pivots=piv))
    pose_preview(name, objs, mouth=os.environ.get('MOUTH', 'mouth'), lid=lid)
    preview(name, dist=dist, look_at=(0, 0.85, 0), views=views or [(28, 10), (0, 4), (205, 18), (180, 10)], size=(560, 640))


def knit(p, n, pitch):
    """Height, 0 to 1, of rows of knitted stitches running round the y axis, `n` to a turn. Each is a little V."""
    # Arm pieces are modelled off to one side, each round its own axis.
    x = np.where(p[..., 0] > 1.5, p[..., 0] - np.round(p[..., 0] * 2) / 2, p[..., 0])
    u = (np.arctan2(x, p[..., 2]) / (2 * math.pi) * n) % 1
    leg = np.abs(2 * u - 1)
    return np.abs(np.sin(math.pi * (p[..., 1] / pitch + 0.55 * leg))) ** 0.7 * (1 - (2 * leg - 1) ** 2 * 0.8)


def knitted(f, n, pitch, amp=0.012):
    return lambda p: f(p) - amp * knit(p, n, pitch) * (np.abs(f(p)) < 0.1)
