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
  tail, extra           anything that wags, flaps or spins, pivot given by the character
"""
import math
import os
import sys

sys.path.insert(0, os.path.dirname(__file__))
from forge import *  # noqa: E402,F403

NECK = (0, 0.8, 0.0)
UPPER, FORE = 0.36, 0.34

FLOCK = 0.86


def eyes(parts, pivots, at, r, squash=(1, 1, 1), iris='#7a3d12', iris_r=0.74, pupil_r=0.46, lid='skin', look=(0.0, 0.0)):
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
        parts.append(Part(f'lid{side}', lid, lidf, b, r / 16, 220))
        pivots[f'eye{side}'] = c
        pivots[f'lid{side}'] = c
    return looks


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
    k = np.clip(k, 0, 1)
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
