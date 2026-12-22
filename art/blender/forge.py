"""
The asset forge: sculpt with distance fields, reduce, unwrap, bake, export.

Everything is written in GAME space: x to the kart's left, y up, z forward, in
game units. `to_blender` turns that into Blender's axes only when a mesh is made.

An asset is a list of Parts. A Part has a distance function (or a ready mesh),
a material name and a node name. Parts with the same node are joined; all nodes
of an asset share one set of baked textures:

  <name>_c   base colour (sRGB)
  <name>_n   tangent normal
  <name>_o   R occlusion, G roughness, B metalness
  <name>_m   R paint mask, G trim mask, B glow mask (only if any is used)

Colours are worked out per texel from the baked position, so painted edges stay
sharp however few triangles the mesh has.
"""
import bpy
import json
import math
import os
import time
import numpy as np
import openvdb as vdb

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
OUT = os.environ.get('FORGE_OUT', os.path.join(ROOT, 'apps', 'web', 'public', 'models'))
PREVIEW = os.environ.get('FORGE_PREVIEW', '')

# ---------------------------------------------------------------- vectors


def rot(ax=0.0, ay=0.0, az=0.0):
    """Rotation matrix, applied x then y then z (game space, radians)."""
    cx, sx, cy, sy, cz, sz = math.cos(ax), math.sin(ax), math.cos(ay), math.sin(ay), math.cos(az), math.sin(az)
    X = np.array([[1, 0, 0], [0, cx, -sx], [0, sx, cx]])
    Y = np.array([[cy, 0, sy], [0, 1, 0], [-sy, 0, cy]])
    Z = np.array([[cz, -sz, 0], [sz, cz, 0], [0, 0, 1]])
    return Z @ Y @ X


def place(f, at=(0, 0, 0), r=(0, 0, 0), s=1.0):
    """Move, turn and scale a distance function."""
    M = rot(*r).astype(np.float32)
    o = np.array(at, np.float32)
    return lambda p: f(((p - o) @ M) / s) * s


def mirror(f):
    """Both sides of the kart from one."""
    return lambda p: f(np.stack([np.abs(p[..., 0]), p[..., 1], p[..., 2]], -1))


# ---------------------------------------------------------------- shapes


def length(v):
    return np.sqrt(np.maximum((v * v).sum(-1), 1e-12))


def sphere(r):
    return lambda p: length(p) - r


def ellipsoid(a, b, c):
    s = np.array([a, b, c], np.float32)

    def f(p):
        k0 = length(p / s)
        k1 = length(p / (s * s))
        return np.where(k0 < 1e-4, -min(a, b, c), k0 * (k0 - 1) / np.maximum(k1, 1e-6))
    return f


def rbox(x, y, z, r):
    """Half extents and corner radius."""
    b = np.array([x - r, y - r, z - r], np.float32)

    def f(p):
        q = np.abs(p) - b
        return length(np.maximum(q, 0)) + np.minimum(q.max(-1), 0) - r
    return f


def capsule(a, b, r0, r1=None):
    """A limb from a to b, its radius running from r0 to r1."""
    r1 = r0 if r1 is None else r1
    a = np.array(a, np.float32)
    b = np.array(b, np.float32)
    ab = b - a
    L = float(ab @ ab)

    def f(p):
        t = np.clip(((p - a) @ ab) / L, 0, 1)
        return length(p - a - t[..., None] * ab) - (r0 + (r1 - r0) * t)
    return f


def tube(pts, r, k=0.0, r1=None):
    """A bent pipe through points; the radius may be one number or one per point."""
    pts = [np.array(q, np.float32) for q in smooth_path(pts)]
    n = len(pts)
    if isinstance(r, (int, float)):
        rr = np.linspace(r, r if r1 is None else r1, n)
    else:
        rr = np.interp(np.linspace(0, 1, n), np.linspace(0, 1, len(r)), r)
    segs = [capsule(pts[i], pts[i + 1], float(rr[i]), float(rr[i + 1])) for i in range(n - 1)]
    return union(*segs, k=k)


def cylinder(r, h, e=0.02):
    """Upright, half height h, edges rounded by e."""
    def f(p):
        dx = np.sqrt(p[..., 0] ** 2 + p[..., 2] ** 2 + 1e-12) - (r - e)
        dy = np.abs(p[..., 1]) - (h - e)
        return np.minimum(np.maximum(dx, dy), 0) + np.sqrt(np.maximum(dx, 0) ** 2 + np.maximum(dy, 0) ** 2) - e
    return f


def torus(R, r):
    """Lying flat, axis up."""
    return lambda p: np.sqrt((np.sqrt(p[..., 0] ** 2 + p[..., 2] ** 2 + 1e-12) - R) ** 2 + p[..., 1] ** 2) - r


def poly2(pts):
    """Exact distance to a closed 2D outline."""
    P = np.array(pts, np.float32)

    def f(u, v):
        d = np.full(u.shape, 1e9, np.float32)
        s = np.ones(u.shape, np.float32)
        n = len(P)
        for i in range(n):
            a = P[i]
            b = P[i - 1]
            ex, ey = b - a
            wx, wy = u - a[0], v - a[1]
            t = np.clip((wx * ex + wy * ey) / (ex * ex + ey * ey + 1e-12), 0, 1)
            d = np.minimum(d, (wx - ex * t) ** 2 + (wy - ey * t) ** 2)
            c1 = v >= a[1]
            c2 = v < b[1]
            c3 = ex * wy > ey * wx
            flip = (c1 & c2 & c3) | (~c1 & ~c2 & ~c3)
            s = np.where(flip, -s, s)
        return s * np.sqrt(d)
    return f


def smooth_path(pts, per=6, closed=False):
    """Catmull-Rom through the points."""
    P = np.array(pts, float)
    n = len(P)
    if n < 3:
        return P
    out = []
    for i in range(n if closed else n - 1):
        p0 = P[(i - 1) % n] if closed or i > 0 else 2 * P[0] - P[1]
        p1, p2 = P[i], P[(i + 1) % n]
        p3 = P[(i + 2) % n] if closed or i + 2 < n else 2 * P[-1] - P[-2]
        for j in range(per):
            t = j / per
            out.append(0.5 * (2 * p1 + (p2 - p0) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t * t + (3 * p1 - p0 - 3 * p2 + p3) * t ** 3))
    if not closed:
        out.append(P[-1])
    return np.array(out)


def side(pts, half, k=0.05, curve=False):
    """A shape drawn from the side as (z, y), `half` wide each way."""
    f2 = poly2(smooth_path(pts, 5, True) if curve else pts)
    return lambda p: smax(f2(p[..., 2], p[..., 1]), np.abs(p[..., 0]) - half, k)


def plan(pts, y0, y1, k=0.05, curve=False):
    """A shape drawn from above as (x, z), from height y0 to y1."""
    f2 = poly2(smooth_path(pts, 5, True) if curve else pts)
    return lambda p: smax(f2(p[..., 0], p[..., 2]), np.abs(p[..., 1] - (y0 + y1) / 2) - (y1 - y0) / 2, k)


def front(pts, z0, z1, k=0.05, curve=False):
    """A shape drawn from the front as (x, y), from z0 to z1."""
    f2 = poly2(smooth_path(pts, 5, True) if curve else pts)
    return lambda p: smax(f2(p[..., 0], p[..., 1]), np.abs(p[..., 2] - (z0 + z1) / 2) - (z1 - z0) / 2, k)


def lathe(pts, curve=False):
    """Turned on the y axis from (radius, y) points; the outline is closed along the axis."""
    P = smooth_path(pts, 5) if curve else np.array(pts, float)
    P = np.vstack([[-0.001 - abs(P[0][0]) * 0, P[0][1]], P, [-0.001, P[-1][1]]]) if P[0][0] > 0.001 or P[-1][0] > 0.001 else P
    f2 = poly2(P)
    return lambda p: f2(np.sqrt(p[..., 0] ** 2 + p[..., 2] ** 2 + 1e-12), p[..., 1])


def stroke2(pts, r):
    """A drawn line in 2D, for marks laid on a surface."""
    P = smooth_path(pts, 6).astype(np.float32)

    def f(u, v):
        d = np.full(u.shape, 1e9, np.float32)
        for a, b in zip(P[:-1], P[1:]):
            e = b - a
            t = np.clip(((u - a[0]) * e[0] + (v - a[1]) * e[1]) / (e @ e + 1e-12), 0, 1)
            d = np.minimum(d, (u - a[0] - e[0] * t) ** 2 + (v - a[1] - e[1] * t) ** 2)
        return np.sqrt(d) - r
    return f


def decal(f, f2, out=0.008, deep=0.02, k=0.008):
    """A thin raised patch that follows surface f wherever the front view (x, y) is inside f2."""
    def g(p):
        a = f(p)
        return smax(smax(a - out, -a - deep, k), np.maximum(f2(p[..., 0], p[..., 1]), -p[..., 2]), k)
    return g


def surface_z(f, x, y, z0=1.5, z1=-0.5):
    """How far forward surface f reaches at (x, y)."""
    z = np.linspace(z0, z1, 2000, dtype=np.float32)
    d = f(np.stack([np.full_like(z, x), np.full_like(z, y), z], -1))
    return float(z[np.argmax(d < 0)])


# ---------------------------------------------------------------- joining


def smin(a, b, k):
    if k <= 0:
        return np.minimum(a, b)
    h = np.maximum(k - np.abs(a - b), 0) / k
    return np.minimum(a, b) - h * h * k * 0.25


def smax(a, b, k):
    return -smin(-a, -b, k)


def union(*fs, k=0.0):
    def f(p):
        d = fs[0](p)
        for g in fs[1:]:
            d = smin(d, g(p), k)
        return d
    return f


def cut(f, *gs, k=0.02):
    """Take shapes away, with a softened edge."""
    def h(p):
        d = f(p)
        for g in gs:
            d = smax(d, -g(p), k)
        return d
    return h


def both(f, *gs, k=0.03):
    """Only where all of them are."""
    def h(p):
        d = f(p)
        for g in gs:
            d = smax(d, g(p), k)
        return d
    return h


def shell(f, t):
    return lambda p: np.abs(f(p) + t / 2) - t / 2


def grow(f, r):
    return lambda p: f(p) - r


def groove(f, g, w=0.012, d=0.012):
    """A moulded line where surface g crosses f."""
    def h(p):
        a = f(p)
        return smax(a, -(np.maximum(np.abs(g(p)) - w * 0.5, -(a + d))), 0.008)
    return h


def plane(n, d):
    n = np.array(n, np.float32) / np.linalg.norm(n)
    return lambda p: p @ n - d


# ---------------------------------------------------------------- parts


class Part:
    """One moulded piece. Give `f` and `box` (min, max corners), or `mesh` (verts, faces)."""

    # Where the node really goes, if it is modelled off to one side to keep it out of its neighbours' bake.
    home = None

    def __init__(self, node, mat, f=None, box=None, voxel=0.014, tris=600, mesh=None, name=''):
        self.node, self.mat, self.f, self.box, self.voxel, self.tris, self.mesh = node, mat, f, box, voxel, tris, mesh
        self.name = name or f'{node}.{mat}'


def grid_points(box, h):
    lo, hi = np.array(box[0], float) - 3 * h, np.array(box[1], float) + 3 * h
    n = np.ceil((hi - lo) / h).astype(int) + 1
    return lo, n


def sculpt(part):
    h = part.voxel
    lo, n = grid_points(part.box, h)
    # Coarse blocks first; only those the surface may pass through are sampled in full.
    B = 8
    nb = (n + B - 1) // B
    c = np.stack(np.meshgrid(*[(lo[i] + (np.arange(nb[i]) * B + (B - 1) / 2) * h).astype(np.float32) for i in range(3)], indexing='ij'), -1)
    dc = np.asarray(part.f(c.reshape(-1, 3))).reshape(nb)
    d = np.repeat(np.repeat(np.repeat(np.where(dc < 0, -3 * h, 3 * h), B, 0), B, 1), B, 2).astype(np.float32)[:n[0], :n[1], :n[2]].copy()
    near = np.argwhere(np.abs(dc) < B * h * 1.75)
    o = np.arange(B)
    off = np.stack(np.meshgrid(o, o, o, indexing='ij'), -1).reshape(-1, 3)
    for i in range(0, len(near), 1024):
        idx = (near[i:i + 1024, None, :] * B + off[None]).reshape(-1, 3)
        idx = idx[(idx < n).all(1)]
        d[idx[:, 0], idx[:, 1], idx[:, 2]] = part.f((lo + idx * h).astype(np.float32))
    if d.min() >= 0:
        raise ValueError(f'{part.name}: nothing inside its box')
    g = vdb.FloatGrid(3 * h)
    g.copyFromArray(np.clip(d, -3 * h, 3 * h), tolerance=0.0)
    v, q = g.convertToQuads(isovalue=0.0)
    v = v * h + lo
    # Faces must look outwards, or the game culls them and the occlusion bake sees only the inside.
    a, b, c = v[q[:, 0]], v[q[:, 1]], v[q[:, 2]]
    if np.einsum('ij,ij->', np.cross(b - a, c - a), a - v.mean(0)) < 0:
        q = q[:, ::-1]
    return v, q


def to_blender(v):
    v = np.asarray(v, float)
    return np.stack([v[:, 0], -v[:, 2], v[:, 1]], 1)


def new_mesh(name, v, faces, uv=None):
    me = bpy.data.meshes.new(name)
    v = to_blender(v)
    if isinstance(faces, np.ndarray):
        k = faces.shape[1]
        me.vertices.add(len(v))
        me.vertices.foreach_set('co', v.astype(np.float32).ravel())
        me.loops.add(faces.size)
        me.loops.foreach_set('vertex_index', faces.astype(np.int32).ravel())
        me.polygons.add(len(faces))
        me.polygons.foreach_set('loop_start', np.arange(0, faces.size, k, dtype=np.int32))
        me.update(calc_edges=True)
        me.validate()
    else:
        me.from_pydata(v.tolist(), [], faces)
    me.polygons.foreach_set('use_smooth', np.ones(len(me.polygons), bool))
    o = bpy.data.objects.new(name, me)
    bpy.context.collection.objects.link(o)
    return o


def select(*objs, active=None):
    bpy.ops.object.select_all(action='DESELECT')
    for o in objs:
        o.select_set(True)
    bpy.context.view_layer.objects.active = active or objs[-1]


def tri_count(o):
    o.data.calc_loop_triangles()
    return len(o.data.loop_triangles)


def reduce(o, tris):
    n = tri_count(o)
    if n > tris:
        m = o.modifiers.new('d', 'DECIMATE')
        m.ratio = tris / n
        m.use_collapse_triangulate = True
        select(o)
        bpy.ops.object.modifier_apply(modifier='d')
    return o


def set_int(o, name, value):
    a = o.data.attributes.new(name, 'FLOAT', 'POINT')
    a.data.foreach_set('value', np.full(len(o.data.vertices), value, np.float32))


def drop_hidden(o, others, eps):
    """Delete faces buried inside other pieces: they cost triangles and texture and are never seen."""
    if not others:
        return
    me = o.data
    v = np.empty(len(me.vertices) * 3, np.float32)
    me.vertices.foreach_get('co', v)
    v = v.reshape(-1, 3)
    game = np.stack([v[:, 0], v[:, 2], -v[:, 1]], 1)
    inside = np.zeros(len(v), bool)
    for q in others:
        lo, hi = np.array(q.box[0]), np.array(q.box[1])
        near = ((game > lo) & (game < hi)).all(1)
        if near.any():
            inside[near] |= q.f(game[near]) < -eps
    import bmesh
    bm = bmesh.new()
    bm.from_mesh(me)
    bm.verts.ensure_lookup_table()
    dead = [f for f in bm.faces if all(inside[w.index] for w in f.verts)]
    if dead and len(dead) < len(bm.faces):
        bmesh.ops.delete(bm, geom=dead, context='FACES')
    bm.to_mesh(me)
    bm.free()


# ---------------------------------------------------------------- baking


def reset():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    s = bpy.context.scene
    s.render.engine = 'CYCLES'
    p = bpy.context.preferences.addons['cycles'].preferences
    for kind in ('OPTIX', 'CUDA', 'HIP', 'METAL', 'ONEAPI'):
        try:
            p.compute_device_type = kind
        except TypeError:
            continue
        p.get_devices()
        if any(d.type == kind for d in p.devices):
            for d in p.devices:
                d.use = d.type == kind
            s.cycles.device = 'GPU'
            break
    s.cycles.samples = 48
    s.cycles.use_denoising = False
    s.render.bake.margin = 8
    s.world = bpy.data.worlds.new('w')


def emission(kind, dist=1.0):
    m = bpy.data.materials.new(kind)
    m.use_nodes = True
    t = m.node_tree
    t.nodes.clear()
    out = t.nodes.new('ShaderNodeOutputMaterial')
    em = t.nodes.new('ShaderNodeEmission')
    t.links.new(em.outputs[0], out.inputs[0])
    if kind in ('Position', 'Normal', 'Pointiness'):
        g = t.nodes.new('ShaderNodeNewGeometry')
        t.links.new(g.outputs[kind], em.inputs[0])
    elif kind == 'Occlusion':
        # The node, not the AO bake: it can be told to see only the sculpt, not the reduced copy lying on top of it.
        g = t.nodes.new('ShaderNodeAmbientOcclusion')
        g.only_local = True
        g.samples = 32
        g.inputs['Distance'].default_value = dist
        t.links.new(g.outputs['AO'], em.inputs[0])
    else:
        a = t.nodes.new('ShaderNodeAttribute')
        a.attribute_name = kind
        t.links.new(a.outputs['Fac'], em.inputs[0])
    return m


def weigh_uvs(me, weights):
    """Scale each node's islands, so small things people see close up get a fair share of the texture."""
    node = np.empty(len(me.vertices), np.float32)
    me.attributes['node'].data.foreach_get('value', node)
    loop = np.empty(len(me.loops), np.int32)
    me.loops.foreach_get('vertex_index', loop)
    uv = np.empty(len(me.loops) * 2, np.float32)
    data = me.uv_layers.active.data
    data.foreach_get('uv', uv)
    uv = uv.reshape(-1, 2) * np.array(weights, np.float32)[np.rint(node[loop]).astype(int)][:, None]
    data.foreach_set('uv', uv.ravel())


def halve(a):
    return (a[::2, ::2] + a[1::2, ::2] + a[::2, 1::2] + a[1::2, 1::2]) / 4


def bake_pass(low, high, kind, size, material, extrude):
    img = bpy.data.images.new('bake', size, size, float_buffer=True, alpha=False)
    img.colorspace_settings.name = 'Non-Color'
    target = bpy.data.materials.new('target')
    target.use_nodes = True
    n = target.node_tree.nodes.new('ShaderNodeTexImage')
    n.image = img
    target.node_tree.nodes.active = n
    s = bpy.context.scene
    s.render.bake.use_clear = True
    from_high = high is not None
    if from_high:
        low.data.materials.clear()
        low.data.materials.append(target)
        if material:
            high.data.materials.clear()
            high.data.materials.append(material)
        select(high, low, active=low)
    else:
        low.data.materials.clear()
        low.data.materials.append(material)
        t = material.node_tree
        n2 = t.nodes.new('ShaderNodeTexImage')
        n2.image = img
        t.nodes.active = n2
        select(low)
    if kind == 'NORMAL':
        s.render.bake.normal_space = 'TANGENT'
    bpy.ops.object.bake(type=kind, use_selected_to_active=from_high, cage_extrusion=extrude, max_ray_distance=extrude * 3 if from_high else 0, margin=8)
    a = np.empty(size * size * 4, np.float32)
    img.pixels.foreach_get(a)
    bpy.data.images.remove(img)
    return a.reshape(size, size, 4)[..., :3]


def srgb(c):
    c = np.clip(c, 0, 1)
    return np.where(c <= 0.0031308, c * 12.92, 1.055 * np.power(c, 1 / 2.4) - 0.055)


def lin(hexa):
    c = np.array([int(hexa[i:i + 2], 16) / 255 for i in (1, 3, 5)])
    return np.where(c <= 0.04045, c / 12.92, ((c + 0.055) / 1.055) ** 2.4)


def save(name, rgb, quality=82, fmt='WEBP'):
    h, w = rgb.shape[:2]
    img = bpy.data.images.new(name, w, h, alpha=False)
    img.colorspace_settings.name = 'Non-Color'
    px = np.ones((h, w, 4), np.float32)
    px[..., :3] = np.clip(rgb, 0, 1)
    img.pixels.foreach_set(px.ravel())
    s = bpy.context.scene.render.image_settings
    s.file_format = fmt
    s.color_mode = 'RGB'
    if fmt == 'WEBP':
        s.quality = quality
    # 'Raw' so the numbers land in the file as they are.
    bpy.context.scene.view_settings.view_transform = 'Raw'
    path = os.path.join(OUT, f'{name}.webp')
    img.save_render(path)
    bpy.data.images.remove(img)
    return path


# ---------------------------------------------------------------- noise, for painted detail


def hash3(i):
    n = (i[..., 0] * 374761393 + i[..., 1] * 668265263 + i[..., 2] * 2147483647 % 4294967291).astype(np.int64)
    n = (n ^ (n >> 13)) * 1274126177
    return ((n ^ (n >> 16)) & 0xffff) / 65535.0


def noise(p, f=1.0, seed=0):
    """Smooth value noise, 0 to 1."""
    q = p * f + seed * 17.31
    i = np.floor(q).astype(np.int64)
    t = q - i
    t = t * t * (3 - 2 * t)
    out = 0
    for dx in (0, 1):
        for dy in (0, 1):
            for dz in (0, 1):
                w = (t[..., 0] if dx else 1 - t[..., 0]) * (t[..., 1] if dy else 1 - t[..., 1]) * (t[..., 2] if dz else 1 - t[..., 2])
                out = out + w * hash3(i + np.array([dx, dy, dz]))
    return out


def fbm(p, f=1.0, octaves=3, seed=0):
    return sum(noise(p, f * 2 ** o, seed + o) * 0.5 ** o for o in range(octaves)) / sum(0.5 ** o for o in range(octaves))


def step(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


# ---------------------------------------------------------------- materials


class Look:
    """What a named material looks like. `paint` recolours base (and anything else) from position and normal."""

    def __init__(self, base='#ffffff', rough=0.5, metal=0.0, mask=None, paint=None, glow=0.0, edge=0.06, ao=0.55):
        self.base, self.rough, self.metal, self.mask, self.paint, self.glow, self.edge, self.ao = base, rough, metal, mask, paint, glow, edge, ao


LOOKS = {
    # Tinted in the game: the texture holds shading only.
    'paint': Look('#ffffff', 0.32, mask='main'),
    'trim': Look('#ffffff', 0.34, mask='trim'),
    'plastic': Look('#3a3943', 0.5),
    'plastic2': Look('#55545f', 0.55),
    'rubber': Look('#2b2a30', 0.82, edge=0.12),
    'seat': Look('#4a3440', 0.7, edge=0.12),
    'chrome': Look('#d8dce2', 0.2, 1.0, edge=0.02),
    'steel': Look('#a9aeb8', 0.36, 1.0, edge=0.08),
    'gold': Look('#e8b34a', 0.3, 1.0),
    'white': Look('#fff5e1', 0.42),
    'ink': Look('#231f2b', 0.35),
    'gloss': Look('#17151d', 0.08, edge=0),
    'lamp': Look('#fff1cf', 0.2, glow=1.0, edge=0, ao=0),
    'tail': Look('#ff2a1c', 0.25, glow=0.55, edge=0, ao=0.2),
    'beech': Look('#d9b082', 0.6),
}


# ---------------------------------------------------------------- build


def forge(name, parts, looks=None, size=1024, pivots=None, lods=(), extrude=None, meta=None, uv_margin=0.004, uv_angle=78, density=None, ao_dist=None, half=()):
    """
    Build an asset. `pivots` gives each node's origin in game space (default 0,0,0).
    `lods` lists extra detail levels as fractions of the full triangle count.
    `density` gives nodes more (or less) than their share of the texture. `half` names maps ('n', 'o') saved at half size.
    `ao_dist` is how far occlusion looks; set it when the nodes are laid out apart.
    """
    t0 = time.time()
    looks = {**LOOKS, **(looks or {})}
    pivots = pivots or {}
    os.makedirs(OUT, exist_ok=True)
    keys = list(dict.fromkeys(p.mat for p in parts))
    nodes = list(dict.fromkeys(p.node for p in parts))
    highs, lows = [], []
    for part in parts:
        v, q = part.mesh if part.mesh else sculpt(part)
        hi = new_mesh('hi', v, q)
        lo = hi.copy()
        lo.data = hi.data.copy()
        bpy.context.collection.objects.link(lo)
        reduce(lo, part.tris)
        if max(abs(a - b) / max(b, 1e-6) for a, b in zip(lo.dimensions, hi.dimensions)) > 0.12:
            print(f'FORGE warning: {part.name} lost its outline when reduced to {part.tris}')
        drop_hidden(lo, [q2 for q2 in parts if q2 is not part and q2.f and q2.node == part.node], part.voxel * 1.6)
        set_int(lo, 'mat', keys.index(part.mat))
        set_int(lo, 'node', nodes.index(part.node))
        highs.append(hi)
        lows.append(lo)
    select(*highs)
    bpy.ops.object.join()
    high = bpy.context.view_layer.objects.active
    select(*lows)
    bpy.ops.object.join()
    low = bpy.context.view_layer.objects.active
    low.data.uv_layers.new(name='uv')
    select(low)
    bpy.ops.object.mode_set(mode='EDIT')
    bpy.ops.mesh.select_all(action='SELECT')
    bpy.ops.uv.smart_project(angle_limit=math.radians(uv_angle), island_margin=0, area_weight=0.6, correct_aspect=True, scale_to_bounds=False)
    bpy.ops.uv.select_all(action='SELECT')
    bpy.ops.uv.average_islands_scale()
    if density:
        bpy.ops.object.mode_set(mode='OBJECT')
        weigh_uvs(low.data, [density.get(n, 1.0) for n in nodes])
        bpy.ops.object.mode_set(mode='EDIT')
        bpy.ops.mesh.select_all(action='SELECT')
        bpy.ops.uv.select_all(action='SELECT')
    bpy.ops.uv.pack_islands(margin=uv_margin, rotate=True)
    bpy.ops.object.mode_set(mode='OBJECT')
    t1 = time.time()

    ext = extrude or max(p.voxel for p in parts) * 1.6
    s = bpy.context.scene
    s.cycles.samples = 1
    P = bake_pass(low, None, 'EMIT', size, emission('Position'), 0)
    P = np.stack([P[..., 0], P[..., 2], -P[..., 1]], -1)
    N = bake_pass(low, high, 'EMIT', size, emission('Normal'), ext)
    N = np.stack([N[..., 0], N[..., 2], -N[..., 1]], -1)
    mid = np.rint(bake_pass(low, None, 'EMIT', size, emission('mat'), 0)[..., 0]).astype(int)
    s.cycles.samples = 16
    nrm = bake_pass(low, high, 'NORMAL', size, bpy.data.materials.new('plain'), ext)
    curv = bake_pass(low, high, 'EMIT', size, emission('Pointiness'), ext)[..., 0]
    s.cycles.samples = 4
    span = max(np.ptp(np.array([v.co[j] for v in low.data.vertices])) for j in range(3))
    ao = bake_pass(low, high, 'EMIT', size, emission('Occlusion', ao_dist or span * 0.22), ext)[..., 0]
    if os.environ.get('FORGE_DEBUG'):
        for nm, a in (('P', P), ('N', N), ('ao', ao), ('curv', curv)):
            print('FORGE dbg', nm, np.percentile(a.reshape(-1, 3) if a.ndim > 2 else a.ravel(), [2, 50, 98], axis=0).round(3).tolist())
    t2 = time.time()

    base = np.ones((size, size, 3))
    orm = np.zeros((size, size, 3))
    mask = np.zeros((size, size, 3))
    orm[..., 1] = 0.6
    for i, key in enumerate(keys):
        w = mid == i
        if not w.any():
            continue
        L = looks[key]
        p, n, a, c = P[w], N[w], ao[w], curv[w]
        px = dict(base=np.tile(lin(L.base), (len(p), 1)), rough=np.full(len(p), L.rough), metal=np.full(len(p), L.metal), mask=np.zeros((len(p), 3)))
        if L.mask:
            px['mask'][:, 0 if L.mask == 'main' else 1] = 1
        px['mask'][:, 2] = L.glow
        if L.paint:
            L.paint(px, p, n, a)
        # Raised edges a touch lighter and smoother, as handled toys wear.
        e = np.clip((c - 0.5) * 9, 0, 1)[:, None]
        px['base'] = px['base'] * (1 - L.ao * 0.35 * (1 - a[:, None])) * (1 + L.edge * 2 * e)
        base[w], orm[w], mask[w] = px['base'], np.stack([a, px['rough'], px['metal']], 1), px['mask']
        orm[w, 0] = 1 - L.ao * (1 - a) * 1.4
    save(f'{name}_c', srgb(base))
    save(f'{name}_n', halve(nrm) if 'n' in half else nrm)
    save(f'{name}_o', halve(orm) if 'o' in half else orm, 72)
    has_mask = mask.max() > 0.01
    if has_mask:
        save(f'{name}_m', mask[::2, ::2] if size > 512 else mask)

    # One object per node, each with its lower-detail versions.
    bpy.data.objects.remove(high)
    low.data.materials.clear()
    m = bpy.data.materials.new(name)
    low.data.materials.append(m)
    counts = {}
    out = []
    for i, node in enumerate(nodes):
        o = low.copy()
        o.data = low.data.copy()
        bpy.context.collection.objects.link(o)
        import bmesh
        bm = bmesh.new()
        bm.from_mesh(o.data)
        lay = bm.verts.layers.float['node']
        bmesh.ops.delete(bm, geom=[v for v in bm.verts if round(v[lay]) != i], context='VERTS')
        px, py, pz = pivots.get(node, (0, 0, 0))
        bmesh.ops.translate(bm, verts=bm.verts, vec=(-px, pz, -py))
        bm.to_mesh(o.data)
        bm.free()
        for a in ('mat', 'node'):
            if a in o.data.attributes:
                o.data.attributes.remove(o.data.attributes[a])
        o.name = o.data.name = node
        px, py, pz = next((p.home for p in parts if p.node == node and p.home), (px, py, pz))
        o.location = (px, -pz, py)
        counts[node] = [tri_count(o)]
        out.append(o)
        for li, f in enumerate(lods):
            q = o.copy()
            q.data = o.data.copy()
            bpy.context.collection.objects.link(q)
            reduce(q, max(12, int(counts[node][0] * f)))
            q.name = q.data.name = f'{node}_lod{li + 1}'
            counts[node].append(tri_count(q))
            out.append(q)
    bpy.data.objects.remove(low)
    export(name, out)
    info = dict(tris=counts, mask=bool(has_mask), size=size, **(meta or {}))
    with open(os.path.join(OUT, f'{name}.json'), 'w') as fh:
        json.dump(info, fh)
    print(f'FORGE {name}: {sum(c[0] for c in counts.values())} tris, sculpt {t1 - t0:.0f}s bake {t2 - t1:.0f}s total {time.time() - t0:.0f}s {counts}')
    return out


def export(name, objs):
    select(*objs)
    bpy.ops.export_scene.gltf(filepath=os.path.join(OUT, f'{name}.glb'), export_format='GLB', use_selection=True, export_materials='PLACEHOLDER', export_normals=True, export_tangents=False, export_texcoords=True, export_attributes=False, export_animations=False, export_yup=True, export_apply=False)


# ---------------------------------------------------------------- preview


def preview(name, tint='#ff6a1f', trim='#fff0d8', views=None, look_at=(0, 0.6, 0), dist=6.0, size=(960, 720), extra=None, lod=None):
    """Render the finished, baked asset (not the sculpt), so what is judged is what ships."""
    if not PREVIEW:
        return
    s = bpy.context.scene
    objs = [o for o in s.objects if o.type == 'MESH']
    for o in objs:
        is_lod = '_lod' in o.name
        o.hide_render = is_lod if lod is None else not o.name.endswith(f'_lod{lod}')

    def img(suffix, colour):
        i = bpy.data.images.load(os.path.join(OUT, f'{name}{suffix}.webp'), check_existing=False)
        i.colorspace_settings.name = 'sRGB' if colour else 'Non-Color'
        return i
    m = bpy.data.materials[name]
    m.use_nodes = True
    t = m.node_tree
    b = t.nodes.get('Principled BSDF') or t.nodes.new('ShaderNodeBsdfPrincipled')
    if not t.nodes.get('Material Output'):
        o2 = t.nodes.new('ShaderNodeOutputMaterial')
        t.links.new(b.outputs[0], o2.inputs[0])

    def tex(suffix, colour):
        n = t.nodes.new('ShaderNodeTexImage')
        n.image = img(suffix, colour)
        return n
    col = tex('_c', True).outputs[0]
    orm = t.nodes.new('ShaderNodeSeparateColor')
    t.links.new(tex('_o', False).outputs[0], orm.inputs[0])
    if os.path.exists(os.path.join(OUT, f'{name}_m.webp')) and json.load(open(os.path.join(OUT, f'{name}.json')))['mask']:
        ms = t.nodes.new('ShaderNodeSeparateColor')
        t.links.new(tex('_m', False).outputs[0], ms.inputs[0])
        for ch, c in ((0, tint), (1, trim)):
            mix = t.nodes.new('ShaderNodeMix')
            mix.data_type = 'RGBA'
            mix.blend_type = 'MULTIPLY'
            t.links.new(ms.outputs[ch], mix.inputs[0])
            t.links.new(col, mix.inputs[6])
            mix.inputs[7].default_value = (*lin(c), 1)
            col = mix.outputs[2]
        t.links.new(ms.outputs[0], b.inputs['Coat Weight'])
        b.inputs['Coat Roughness'].default_value = 0.06
        t.links.new(col, b.inputs['Emission Color'])
        g = t.nodes.new('ShaderNodeMath')
        g.operation = 'MULTIPLY'
        g.inputs[1].default_value = 3
        t.links.new(ms.outputs[2], g.inputs[0])
        t.links.new(g.outputs[0], b.inputs['Emission Strength'])
    t.links.new(col, b.inputs['Base Color'])
    t.links.new(orm.outputs[1], b.inputs['Roughness'])
    t.links.new(orm.outputs[2], b.inputs['Metallic'])
    nm = t.nodes.new('ShaderNodeNormalMap')
    t.links.new(tex('_n', False).outputs[0], nm.inputs['Color'])
    t.links.new(nm.outputs[0], b.inputs['Normal'])
    studio(name, look_at, dist, size, views, extra)


def studio(name, look_at, dist, size, views, extra=None):
    s = bpy.context.scene
    s.world.use_nodes = True
    bg = s.world.node_tree.nodes['Background']
    bg.inputs[0].default_value = (0.55, 0.72, 0.95, 1)
    bg.inputs[1].default_value = 0.55
    import mathutils
    if 'key' not in bpy.data.objects:
        for nm, loc, e, c, sz in (('key', (4, -3, 6), 900, (1, 0.93, 0.8), 2.5), ('rim', (-5, 4, 3), 500, (0.7, 0.85, 1), 3), ('back', (3, 6, 4), 500, (1, 0.95, 0.9), 3)):
            L = bpy.data.lights.new(nm, 'AREA')
            L.energy, L.color, L.size = e * (dist / 6) ** 2, c, sz * dist / 6
            o = bpy.data.objects.new(nm, L)
            o.location = mathutils.Vector(loc) * dist / 6
            o.rotation_euler = (-mathutils.Vector(loc)).to_track_quat('-Z', 'Y').to_euler()
            s.collection.objects.link(o)
        bpy.ops.mesh.primitive_plane_add(size=200)
        fl = bpy.context.active_object
        fm = bpy.data.materials.new('floor')
        fm.use_nodes = True
        fm.node_tree.nodes['Principled BSDF'].inputs['Base Color'].default_value = (*lin('#c9b8a0'), 1)
        fl.data.materials.append(fm)
        fl.name = 'floor'
    if extra:
        extra()
    cam = bpy.data.cameras.new('c')
    cam.lens = 60
    co = bpy.data.objects.new('c', cam)
    s.collection.objects.link(co)
    s.camera = co
    s.render.resolution_x, s.render.resolution_y = size
    s.cycles.samples = 12
    s.cycles.use_denoising = True
    s.view_settings.view_transform = 'Khronos PBR Neutral'
    s.render.image_settings.file_format = 'PNG'
    tgt = mathutils.Vector((look_at[0], -look_at[2], look_at[1]))
    # Angles: degrees round from the front, and up.
    for i, (yaw, pitch) in enumerate(views or [(35, 18), (205, 22)]):
        a, e = math.radians(yaw), math.radians(pitch)
        d = mathutils.Vector((math.sin(a) * math.cos(e), -math.cos(a) * math.cos(e), math.sin(e))) * dist
        co.location = tgt + d
        co.rotation_euler = (-d).to_track_quat('-Z', 'Y').to_euler()
        s.render.filepath = os.path.join(PREVIEW, f'{name}_{i}.png')
        bpy.ops.render.render(write_still=True)
