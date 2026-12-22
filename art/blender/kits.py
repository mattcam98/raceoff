"""
What the prop kits share. A kit is one model holding many separate things that
use one set of textures, so the game can merge a whole track's worth of them
into a few draws.

`kit(name, things)` takes {node: [Part, ...]}, every thing standing on y = 0 at
its own origin. They are laid out in a row to be baked, then exported each about
its own origin. `tint` (a Look with mask='main') is the part the game colours.
"""
import math
import os
import sys

sys.path.insert(0, os.path.dirname(__file__))
from forge import *  # noqa: E402,F403
import forge as F  # noqa: E402

FONT = os.path.join(F.ROOT, 'node_modules', '@fontsource-variable', 'bricolage-grotesque', 'files', 'bricolage-grotesque-latin-wght-normal.woff2')


def shifted(f, x):
    o = np.array([x, 0, 0], np.float32)
    return lambda p: f(p - o)


def settle(f, voxel):
    """Nudge a surface off the sampling grid: flats that land exactly on it reduce into torn triangles."""
    return lambda p: f(p) + voxel * (0.2 * noise(p, 0.08 / voxel) - 0.45)


def kit(name, things, looks, size=2048, density=None, gap=6, shot=None, **kw):
    """`things`: {node: [Part]}. Looks are shared; their paint sees each thing about its own origin."""
    parts, pivots, used, reach, x = [], {}, {}, 0, 0
    for node, list_ in things.items():
        lo = min(p.box[0][0] for p in list_)
        hi = max(p.box[1][0] for p in list_)
        x += gap - lo
        for p in list_:
            key = f'{node}|{p.mat}'
            L = looks.get(p.mat) or LOOKS[p.mat]
            paint = L.paint
            used[key] = Look(L.base, L.rough, L.metal, L.mask, (lambda px, q, n, a, paint=paint, x=x: paint(px, q - np.array([x, 0, 0]), n, a)) if paint else None, L.glow, L.edge, L.ao)
            box = tuple((c[0] + x, c[1], c[2]) for c in p.box)
            parts.append(Part(node, key, shifted(settle(p.f, p.voxel), x), box, p.voxel, p.tris))
            reach = max(reach, *(box[1][i] - box[0][i] for i in range(3)))
        pivots[node] = (x, 0, 0)
        x += hi
    kw.setdefault('ao_dist', reach * 0.2)
    kw.setdefault('lods', (0.25,))
    forge(name, parts, used, size=size, pivots=pivots, density=density, half=('n', 'o'), **kw)
    if PREVIEW:
        # A row is too long to judge: one picture of each.
        for node, list_ in things.items():
            if shot and node not in shot:
                continue
            top = max(p.box[1][1] for p in list_)
            wide = max(max(p.box[1][0] - p.box[0][0], p.box[1][2] - p.box[0][2]) for p in list_)
            mine = [o for o in bpy.data.objects if o.type == 'MESH' and o.name != 'floor']
            for o in mine:
                if o.name != node:
                    o.location.y = 5000
            dist = max(top * 1.15, wide) * 2.4
            preview(name, dist=dist, look_at=(pivots[node][0], top * 0.48, 0), views=[(32, 16)], size=(560, 480))
            os.replace(os.path.join(PREVIEW, f'{name}_0.png'), os.path.join(PREVIEW, f'{name}-{node}.png'))
            for o in mine:
                o.location.y = 0
            for o in [o for o in bpy.data.objects if o.type == 'LIGHT' or o.name == 'floor']:
                bpy.data.objects.remove(o)


# ---------------------------------------------------------------- printing


def raster(tri, lo, hi, res):
    """Fill 2D triangles into a coverage picture."""
    n = np.ceil((hi - lo) * res).astype(int) + 1
    img = np.zeros((n[1], n[0]), np.float32)
    for t in (tri - lo) * res:
        a, b = np.floor(t.min(0)).astype(int), np.ceil(t.max(0)).astype(int) + 1
        ys, xs = np.mgrid[a[1]:min(b[1], n[1]), a[0]:min(b[0], n[0])]
        p = np.stack([xs, ys], -1).astype(float)
        s = [np.cross(t[(i + 1) % 3] - t[i], p - t[i]) for i in range(3)]
        img[ys, xs] = np.maximum(img[ys, xs], (np.minimum.reduce(s) >= -0.5) | (np.maximum.reduce(s) <= 0.5))
    return img


def text(body, size=1.0, fat=0.04, at=(0, 0), turn=0.0):
    """Lettering in the game's own typeface, centred on `at`: a function of (u, v) giving 1 where there is ink."""
    c = bpy.data.curves.new('t', 'FONT')
    c.body, c.font, c.align_x, c.offset, c.space_character = body, bpy.data.fonts.load(FONT, check_existing=True), 'CENTER', fat, 1.0 + fat
    o = bpy.data.objects.new('t', c)
    bpy.context.collection.objects.link(o)
    me = bpy.data.meshes.new_from_object(o.evaluated_get(bpy.context.evaluated_depsgraph_get()))
    me.calc_loop_triangles()
    v = np.array([q.co[:2] for q in me.vertices])
    tri = v[np.array([t.vertices[:] for t in me.loop_triangles])]
    bpy.data.objects.remove(o)
    lo, hi = v.min(0), v.max(0)
    res = 160
    img = raster(tri, lo, hi, res)
    mid = (lo + hi) / 2
    cs, sn = math.cos(turn), math.sin(turn)

    def ink(u, w):
        u, w = u - at[0], w - at[1]
        x = ((u * cs + w * sn) / size + mid[0] - lo[0]) * res
        y = ((-u * sn + w * cs) / size + mid[1] - lo[1]) * res
        ok = (x >= 0) & (y >= 0) & (x < img.shape[1] - 1) & (y < img.shape[0] - 1)
        return np.where(ok, img[np.clip(np.rint(y).astype(int), 0, img.shape[0] - 1), np.clip(np.rint(x).astype(int), 0, img.shape[1] - 1)], 0) > 0.5
    return ink


def dab(px, where, colour, rough=None, k=1.0):
    """Paint `colour` where `where` (true/false or 0 to 1)."""
    w = np.clip(np.asarray(where, float) * k, 0, 1)
    px['base'][:] = px['base'] * (1 - w[:, None]) + (lin(colour) if isinstance(colour, str) else colour) * w[:, None]
    if rough is not None:
        px['rough'] = px['rough'] * (1 - w) + rough * w


def round_(p):
    """Angle round the y axis, 0 at the front (+z), growing towards +x."""
    return np.arctan2(p[:, 0], p[:, 2])


def wood(base='#d9a86c', dark='#b47c42', along=1, s=1.0, **kw):
    """Turned or sawn wood: long quiet grain along one axis."""
    def paint(px, p, n, ao):
        q = p * np.where(np.arange(3) == along, 0.12, 1.0) * s
        g = fbm(q, 1.6, 3, 5)
        rings = 0.5 + 0.5 * np.sin((q[:, (along + 1) % 3] + g * 1.6) * 7)
        dab(px, 0.55 * rings * g + 0.25 * noise(q, 7, 2), dark)
        px['rough'] = px['rough'] + 0.1 * (g - 0.5)
    return Look(base, 0.62, paint=paint, edge=0.05, **kw)


def star2(u, v, r, points=5, deep=0.45):
    th = np.arctan2(u, v)
    k = np.abs(((th * points / (2 * math.pi)) % 1) - 0.5) * 2
    return np.hypot(u, v) < r * (deep + (1 - deep) * k)
