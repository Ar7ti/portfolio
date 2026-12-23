"""The 3D objects of the showcase that no project had a model for. Blender 5.3, no add-ons.

blender -b --factory-startup -P art/objects.py -- <out-dir> [name ...]
Each object becomes <out-dir>/<name>.glb: plain colours, no textures, about two units tall.
"""
import math
import random
import sys

import bmesh
import bpy
from mathutils import Matrix, Vector

TAU = math.tau


def lin(h):
    h = h.lstrip('#')
    c = [int(h[i:i + 2], 16) / 255 for i in (0, 2, 4)]
    return tuple(v / 12.92 if v <= 0.04045 else ((v + 0.055) / 1.055) ** 2.4 for v in c) + (1,)


def mat(color, rough=0.45, metal=0.0, glow=0.0):
    name = f'{color}-{rough}-{metal}-{glow}'
    m = bpy.data.materials.get(name)
    if m:
        return m
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    b = m.node_tree.nodes['Principled BSDF']
    b.inputs['Base Color'].default_value = lin(color)
    b.inputs['Roughness'].default_value = rough
    b.inputs['Metallic'].default_value = metal
    if glow:
        b.inputs['Emission Color'].default_value = lin(color)
        b.inputs['Emission Strength'].default_value = glow
    return m


def add(bm, material, at=(0, 0, 0), rot=(0, 0, 0), smooth=True, bevel=0.0, seg=3, sub=0):
    """Turns a bmesh into an object, with optional rounded edges."""
    me = bpy.data.meshes.new('m')
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.to_mesh(me)
    bm.free()
    o = bpy.data.objects.new('o', me)
    bpy.context.scene.collection.objects.link(o)
    o.location = at
    o.rotation_euler = rot
    me.materials.append(material)
    if bevel:
        b = o.modifiers.new('b', 'BEVEL')
        b.width, b.segments, b.limit_method, b.angle_limit = bevel, seg, 'ANGLE', math.radians(35)
        b.harden_normals = False
    if sub:
        s = o.modifiers.new('s', 'SUBSURF')
        s.levels = s.render_levels = sub
    for p in me.polygons:
        p.use_smooth = smooth
    if smooth and bevel:
        w = o.modifiers.new('w', 'WEIGHTED_NORMAL')
        w.keep_sharp = False
    return o


def box(size, material, at=(0, 0, 0), rot=(0, 0, 0), bevel=0.03, seg=3):
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1)
    bmesh.ops.scale(bm, vec=size, verts=bm.verts)
    return add(bm, material, at, rot, bevel=bevel, seg=seg)


def cyl(r1, r2, h, material, at=(0, 0, 0), rot=(0, 0, 0), n=40, bevel=0.0, smooth=True):
    bm = bmesh.new()
    bmesh.ops.create_cone(bm, cap_ends=True, segments=n, radius1=r1, radius2=max(r2, 1e-4), depth=h)
    o = add(bm, material, at, rot, smooth=smooth, bevel=bevel)
    if smooth and not bevel:
        o.modifiers.new('e', 'EDGE_SPLIT').split_angle = math.radians(40)
    return o


def ball(r, material, at=(0, 0, 0), scale=(1, 1, 1), rot=(0, 0, 0), n=36):
    bm = bmesh.new()
    bmesh.ops.create_uvsphere(bm, u_segments=n, v_segments=n // 2, radius=r)
    bmesh.ops.scale(bm, vec=scale, verts=bm.verts)
    return add(bm, material, at, rot)


def lathe(profile, material, at=(0, 0, 0), rot=(0, 0, 0), n=56):
    """Spins (radius, z) points around z."""
    bm = bmesh.new()
    rings = [[bm.verts.new((r * math.cos(TAU * i / n), r * math.sin(TAU * i / n), z)) for i in range(n)]
             for r, z in profile]
    for a, b in zip(rings, rings[1:]):
        for i in range(n):
            bm.faces.new((a[i], a[(i + 1) % n], b[(i + 1) % n], b[i]))
    return add(bm, material, at, rot)


def tube(points, r, material, n=12, closed=False):
    """A round wire through the points."""
    cu = bpy.data.curves.new('c', 'CURVE')
    cu.dimensions = '3D'
    cu.bevel_depth, cu.bevel_resolution, cu.use_fill_caps = r, n // 4, True
    s = cu.splines.new('POLY')
    s.points.add(len(points) - 1)
    for p, q in zip(s.points, points):
        p.co = (*q, 1)
    s.use_cyclic_u = closed
    s.use_smooth = True
    cu.materials.append(material)
    o = bpy.data.objects.new('t', cu)
    bpy.context.scene.collection.objects.link(o)
    return o


def ring(r, w, material, z=0, a0=0, a1=TAU, n=72, axis='z', at=(0, 0, 0)):
    full = abs(a1 - a0 - TAU) < 1e-4
    pts = []
    for i in range(n if full else n + 1):
        a = a0 + (a1 - a0) * i / n
        c, s = r * math.cos(a), r * math.sin(a)
        p = (c, s, z) if axis == 'z' else (z, c, s)
        pts.append(tuple(Vector(p) + Vector(at)))
    return tube(pts, w, material, closed=full)


def sheet(poly, depth, material, at=(0, 0, 0), rot=(0, 0, 0), bevel=0.0):
    """Extrudes a flat outline (x, y) by depth along z."""
    bm = bmesh.new()
    f = bm.faces.new([bm.verts.new((x, y, 0)) for x, y in poly])
    up = bmesh.ops.extrude_face_region(bm, geom=[f])['geom']
    bmesh.ops.translate(bm, vec=(0, 0, depth), verts=[v for v in up if isinstance(v, bmesh.types.BMVert)])
    o = add(bm, material, at, rot, smooth=bool(bevel), bevel=bevel)
    return o


# ---------------------------------------------------------------- objects


def megaphone():
    red, cream, dark = mat('#ff4b2e', .32), mat('#fff3df', .5), mat('#1d1d24', .5)
    steel = mat('#d9dde3', .25, .6)
    tilt = (0, math.radians(72), 0)
    e = bpy.data.objects.new('root', None)
    bpy.context.scene.collection.objects.link(e)
    before = set(bpy.data.objects)
    horn = [(.2, 0), (.235, .12), (.28, .3), (.36, .52), (.48, .74), (.66, .95), (.83, 1.07)]
    lathe(horn + [(.87, 1.09), (.885, 1.12), (.87, 1.15), (.83, 1.15)], red)
    lathe([(.83, 1.15), (.8, 1.1), (.63, .96), (.45, .74), (.33, .52), (.22, .3), (.13, .22), (.001, .22)], cream)
    ring(.875, .035, cream, z=1.12)
    lathe([(.001, .5), (.06, .5), (.11, .46), (.13, .38), (.1, .3), (.08, .2)], dark)
    cyl(.24, .235, .34, cream, (0, 0, -.16), bevel=.03)
    cyl(.27, .27, .1, red, (0, 0, -.36), bevel=.035)
    cyl(.17, .14, .12, dark, (0, 0, -.46), bevel=.03)
    ring(.243, .018, dark, z=-.02)
    box((.4, .2, .16), dark, (.36, 0, -.13), bevel=.05)
    box((.62, .17, .2), dark, (.56, 0, -.21), (0, math.radians(14), 0), bevel=.07)
    box((.13, .07, .1), red, (.4, 0, .0), bevel=.03)
    ball(.035, steel, (.18, .2, -.16))
    for o in set(bpy.data.objects) - before:
        o.parent = e
    e.rotation_euler = tilt
    # sound
    for i, r in enumerate((.42, .66, .9)):
        a = math.radians(33)
        pts = [(1.02 + r * math.cos(t), 0, .33 + r * math.sin(t)) for t in
               [math.radians(18) - a + 2 * a * k / 24 for k in range(25)]]
        tube(pts, .042, red if i != 1 else cream)


def sky_island():
    rnd = random.Random(7)
    grass = [mat(c, .9) for c in ('#57c04a', '#66cc52', '#4cb546')]
    rock = [mat(c, .95) for c in ('#8c93a8', '#7b8299', '#a0a7ba')]
    sand, water, foam = mat('#e9cf93', .9), mat('#49c3ef', .15), mat('#e8fbff', .4)
    wood, wall, stone = mat('#7a4a2b', .8), mat('#d5d8e2', .9), mat('#aeb3c4', .9)
    roof, gold, pine = mat('#8a4fe0', .6), mat('#ffc83d', .3, .3), [mat('#1f8a55', .9), mat('#27a062', .9)]
    s = .125
    path = {(-5, 2), (-4, 2), (-3, 1), (-2, 1), (-1, 0), (0, 0), (0, 1), (0, 2), (1, 2), (2, 1), (3, 0), (3, -1)}
    river = {(-3, -3), (-2, -3), (-1, -3), (0, -4), (1, -4), (-4, -2), (-5, -1), (-6, 0), (2, -5)}
    tops = {}
    for q in range(-9, 10):
        for r in range(-9, 10):
            x, y = s * 1.5 * q, s * math.sqrt(3) * (r + q / 2)
            d = math.hypot(x / 1.12, y / .88)
            edge = 1.0 + .11 * math.sin(3 * math.atan2(y, x) + .6) + .05 * math.sin(7 * math.atan2(y, x))
            if d > edge:
                continue
            k = d / edge
            depth = .14 + 1.15 * (1 - k) ** .85 + rnd.uniform(-.1, .16) * (1 - .4 * k)
            top = rnd.choice((0, 0, .02, .035)) if k > .3 else 0
            wet, walk = (q, r) in river, (q, r) in path
            if wet:
                top = -.05
            if walk:
                top = .012
            tops[(q, r)] = (x, y, top)
            cyl(s * .985, s * .985, .1, water if wet else sand if walk else rnd.choice(grass), (x, y, top - .05),
                (0, 0, 0), 6, smooth=False)
            cyl(s * .55, s * .97, depth, rnd.choice(rock), (x, y, top - .1 - depth / 2), (0, 0, 0), 6, smooth=False)
    # waterfall
    for (q, r), h in (((2, -5), .75), ((1, -4), .0)):
        if h and (q, r) in tops:
            x, y, t = tops[(q, r)]
            box((.17, .05, h), water, (x, y - .125, t - h / 2 + .01), bevel=.02)
            for i in range(4):
                ball(.05, foam, (x + rnd.uniform(-.09, .09), y - .14, t - h + rnd.uniform(-.04, .04)), n=10)
    # trees
    free = [k for k in tops if k not in river and k not in path and math.hypot(*tops[k][:2]) > .25]
    rnd.shuffle(free)
    keep = [k for k in free if not (tops[k][0] > .1 and tops[k][1] > .1)][:26]
    for k in keep:
        x, y, t = tops[k]
        h = rnd.uniform(.75, 1.25)
        cyl(.018, .018, .08 * h, wood, (x, y, t + .04 * h), n=6, smooth=False)
        for i in range(3):
            cyl((.085 - i * .02) * h, .004, .12 * h, pine[i % 2], (x, y, t + (.11 + i * .065) * h), (0, 0, k[0] + i), 7,
                smooth=False)
    # castle
    cx, cy = .45, .42
    box((.42, .3, .26), wall, (cx, cy, .13), bevel=.008, seg=1)
    for i in range(6):
        for y in (cy - .14, cy + .14):
            box((.045, .03, .05), wall, (cx - .19 + i * .076, y, .28), bevel=.004, seg=1)
    box((.1, .03, .15), wood, (cx, cy - .15, .075), bevel=.01, seg=1)
    for dx, dy, r, h in ((-.23, -.13, .095, .44), (.23, -.13, .095, .5), (.2, .15, .115, .72), (-.2, .15, .09, .56)):
        x, y = cx + dx, cy + dy
        cyl(r, r * .94, h, wall, (x, y, h / 2), n=12, smooth=False)
        cyl(r * 1.16, r * 1.16, .05, stone, (x, y, h), n=12, smooth=False)
        cyl(r * 1.24, .004, r * 2.5, roof, (x, y, h + .02 + r * 1.25), n=12, smooth=False)
        ball(.018, gold, (x, y, h + .03 + r * 2.5), n=10)
        box((.03, .02, .06), wood, (x, y - r * .97, h * .72), bevel=0.0)
    # guard tower by the path
    x, y, t = tops[(-2, 2)] if (-2, 2) in tops else (-.4, .3, 0)
    for a in (-1, 1):
        for b in (-1, 1):
            box((.02, .02, .3), wood, (x + a * .06, y + b * .06, t + .15), bevel=0)
    box((.2, .2, .03), wood, (x, y, t + .3), bevel=.004, seg=1)
    cyl(.16, .004, .16, mat('#e8453c', .6), (x, y, t + .48), (0, 0, math.pi / 4), 4, smooth=False)
    for a in (-1, 1):
        for b in (-1, 1):
            box((.016, .016, .12), wood, (x + a * .08, y + b * .08, t + .36), bevel=0)


def gift(size, base, ribbon, at, turn=0.0, tilt=0.0, bow=True, dots=None):
    e = bpy.data.objects.new('g', None)
    bpy.context.scene.collection.objects.link(e)
    before = set(bpy.data.objects)
    w, d, h = size
    box((w, d, h * .8), base, (0, 0, h * .4), bevel=.025)
    box((w * 1.06, d * 1.06, h * .22), base, (0, 0, h * .87), bevel=.025)
    t = .13 * w
    box((t, d * 1.075, h * 1.0), ribbon, (0, 0, h * .495), bevel=.01)
    box((w * 1.075, t, h * 1.0), ribbon, (0, 0, h * .495), bevel=.01)
    if dots:
        for sx in (-1, 1):
            for sy in (-1, 1):
                for i in range(2):
                    for j in range(2):
                        ball(.032, dots, (sx * w * (.16 + .2 * i + .02), sy * d * .5, h * (.2 + .33 * j)), (1, .3, 1), n=12)
    if bow:
        for sgn in (-1, 1):
            pts = [(sgn * (.02 + .17 * w * 1.3 * math.sin(a / 2) * (1 + math.cos(a * .5) * .2)), 0,
                    h + .02 + .13 * w * 1.3 * (1 - math.cos(a)) * .5 + .06 * math.sin(a)) for a in
                   [TAU * i / 20 for i in range(21)]]
            o = tube([(p[0] + sgn * .1 * w * math.sin(i / 20 * math.pi), p[1], p[2]) for i, p in enumerate(pts)], .045 * w, ribbon)
            o.scale = (1, 1.9, 1)
        ball(.075 * w, ribbon, (0, 0, h + .05), (1, 1.2, .8), n=20)
    for o in set(bpy.data.objects) - before:
        o.parent = e
    e.location, e.rotation_euler = at, (0, tilt, turn)
    return e


def gift_tower():
    red, green, gold, cream, navy = (mat(c, .5) for c in ('#d6262f', '#14724c', '#f5b52e', '#fff1d6', '#23408f'))
    z = 0
    for size, a, b, dx, turn, dots in (
        ((1.15, 1.15, .52), red, cream, 0, .1, cream),
        ((.98, .98, .46), green, gold, .07, -.22, None),
        ((.9, .9, .42), cream, red, -.05, .3, red),
        ((.76, .76, .4), navy, gold, .06, -.05, cream),
    ):
        gift(size, a, b, (dx, dx * .5, z), turn, bow=False, dots=dots)
        z += size[2]
    # the next gift still swings from the crane
    gift((.6, .6, .42), gold, green, (.16, 0, z + .3), .35, math.radians(11), dots=None)
    top = Vector((.02, 0, z + 1.25))
    tube([(.27, 0, z + .76), tuple(top)], .014, cream)
    steel = mat('#e8b23a', .3, .4)
    cyl(.09, .001, .16, steel, tuple(top + Vector((0, 0, .1))), n=6, smooth=False)
    cyl(.001, .09, .12, steel, tuple(top + Vector((0, 0, -.04))), n=6, smooth=False)


def radar_buoy():
    navy, teal, glow = mat('#072a3a', .25), mat('#1fd0b3', .4, 0, .9), mat('#7dfbe3', .4, 0, 1.6)
    orange, white, steel, dark = mat('#ff6a2b', .4), mat('#f6f8f7', .45), mat('#c4d2d6', .3, .5), mat('#12323e', .5)
    lathe([(.001, -.14), (1.02, -.14), (1.1, -.1), (1.12, -.03), (1.1, .02), (1.05, .035), (.001, .035)], navy)
    for r in (.42, .7, .97):
        ring(r, .011, teal, z=.042)
    for a in range(24):
        t = TAU * a / 24
        r0, r1 = 1.0, 1.04 if a % 6 else 1.06
        tube([(r0 * math.cos(t), r0 * math.sin(t), .042), (r1 * math.cos(t), r1 * math.sin(t), .042)], .007, teal)
    # sweep
    a0, a1 = math.radians(-78), math.radians(-32)
    sheet([(0, 0)] + [(.96 * math.cos(a0 + (a1 - a0) * i / 14), .96 * math.sin(a0 + (a1 - a0) * i / 14)) for i in range(15)],
          .008, mat('#0f6f6d', .4, 0, .35), (0, 0, .036))
    for x, y in ((.55, -.62), (-.7, -.3), (.78, .25), (-.35, .72)):
        ball(.035, glow, (x, y, .06), (1, 1, .6), n=16)
    # buoy
    lathe([(.001, .02), (.3, .02), (.36, .06), (.38, .14), (.36, .22), (.3, .26), (.001, .26)], orange)
    lathe([(.24, .25), (.25, .3), (.22, .34), (.001, .34)], white)
    ring(.385, .022, white, z=.14)
    for i in range(4):
        t = TAU * i / 4 + math.pi / 4
        p, q = (.2 * math.cos(t), .2 * math.sin(t), .33), (.075 * math.cos(t), .075 * math.sin(t), 1.12)
        tube([p, q], .02, white)
        n = TAU * (i + 1) / 4 + math.pi / 4
        for z0, z1, r0, r1 in ((.36, .68, .196, .145), (.68, .96, .145, .1)):
            tube([(r0 * math.cos(t), r0 * math.sin(t), z0), (r1 * math.cos(n), r1 * math.sin(n), z1)], .011, steel)
    for z, r in ((.68, .15), (.96, .105)):
        ring(r, .014, orange, z=z)
    cyl(.13, .13, .05, orange, (0, 0, 1.14), bevel=.015)
    cyl(.035, .035, .12, dark, (0, 0, 1.22))
    # radar bar
    box((.66, .1, .13), white, (0, 0, 1.33), (0, 0, math.radians(-24)), bevel=.04)
    box((.5, .112, .035), orange, (0, 0, 1.33), (0, 0, math.radians(-24)), bevel=.01)
    cyl(.012, .012, .26, steel, (0, 0, 1.5), n=12)
    ball(.055, glow, (0, 0, 1.65))


def suitcase():
    blue, deep, yellow, dark, steel, cream = (mat('#2f6df6', .35), mat('#1d4ed2', .4), mat('#ffb81c', .45), mat('#1b1f2a', .5),
                                              mat('#d4dae3', .25, .6), mat('#fff6e6', .5))
    box((1.12, .52, 1.5), blue, (0, 0, .92), bevel=.16, seg=7)
    for i in range(6):
        x = -.4 + i * .16
        for y in (-1, 1):
            box((.055, .04, 1.22), deep, (x, y * .26, .92), bevel=.02)
    box((1.135, .035, 1.515), dark, (0, 0, .92), bevel=.017, seg=2)
    for x in (-.2, .2):
        tube([(x, 0, 1.6), (x, 0, 2.16)], .028, steel)
    box((.52, .1, .1), dark, (0, 0, 2.18), bevel=.04)
    tube([(-.17, -.03, 1.66), (-.15, -.03, 1.76), (.15, -.03, 1.76), (.17, -.03, 1.66)], .035, dark)
    tube([(.585, 0, .72), (.66, 0, .76), (.66, 0, 1.08), (.585, 0, 1.12)], .03, dark)
    for x in (-.4, .4):
        for y in (-.16, .16):
            box((.12, .12, .1), dark, (x, y, .15), bevel=.03)
            cyl(.085, .085, .055, dark, (x, y, .085), (0, math.pi / 2, 0), bevel=.015)
            cyl(.045, .045, .06, steel, (x, y, .085), (0, math.pi / 2, 0))
    # tag and stickers
    tube([(.12, -.06, 1.74), (.2, -.2, 1.62), (.26, -.3, 1.5)], .012, dark)
    box((.24, .03, .36), yellow, (.29, -.315, 1.33), (0, math.radians(-10), 0), bevel=.014)
    cyl(.028, .028, .036, cream, (.262, -.315, 1.46), (math.pi / 2, 0, 0), n=20)
    for i in range(2):
        box((.14 - i * .04, .034, .022), dark, (.292 - i * .02 + .01 * i, -.317, 1.33 - i * .055), (0, math.radians(-10), 0), bevel=.005)
    cyl(.17, .17, .03, cream, (-.24, -.285, .62), (math.pi / 2, 0, 0), bevel=.008)
    star = [((.115 if i % 2 == 0 else .05) * math.cos(TAU * i / 10 + math.pi / 2),
             (.115 if i % 2 == 0 else .05) * math.sin(TAU * i / 10 + math.pi / 2)) for i in range(10)]
    sheet(star, .012, mat('#ff4b2e', .5), (-.24, -.299, .62), (math.pi / 2, 0, 0))
    box((.36, .03, .2), mat('#ffd9d2', .5), (.16, -.285, .42), (0, math.radians(8), 0), bevel=.012)
    box((.26, .034, .03), mat('#ff4b2e', .5), (.16, -.287, .45), (0, math.radians(8), 0), bevel=.005)
    box((.18, .034, .03), dark, (.14, -.287, .39), (0, math.radians(8), 0), bevel=.005)


def penguin():
    navy, white, orange, eye = mat('#1f4f86', .55), mat('#fdfdfb', .55), mat('#ff8a2a', .5), mat('#10151f', .15)
    pink, yellow, hatc, band = mat('#ffb3a7', .6), mat('#ffcb3d', .35), mat('#f0682f', .6), mat('#fff0d4', .6)
    glint = mat('#ffffff', .2, 0, .6)
    ball(.7, navy, (0, 0, .8), (1, .92, 1.08))
    ball(.62, white, (0, -.12, .7), (.92, .9, .98))
    ball(.6, navy, (0, 0, 1.5), (1.04, .96, .92))
    for s in (-1, 1):
        ball(.32, white, (s * .22, -.32, 1.49), (.95, .82, 1.08))
        ball(.105, eye, (s * .235, -.575, 1.54), (.9, .5, 1.15), (0, 0, s * .3))
        ball(.034, glint, (s * .235 + .03, -.632, 1.59), n=16)
        ball(.085, pink, (s * .4, -.5, 1.35), (1, .45, .7), (0, 0, s * .65))
        ball(.2, orange, (s * .27, -.24, .07), (1.05, 1.5, .42), (0, 0, s * .25))
        for t in (-1, 0, 1):
            ball(.075, orange, (s * .27 + t * .11 + s * .06, -.48, .06), (1, 1.2, .7), n=16)
    ball(.19, white, (0, -.4, 1.3), (1.3, .75, .8))
    ball(.13, orange, (0, -.6, 1.4), (1.25, 1.1, .62))
    ball(.1, mat('#e06f14', .5), (0, -.58, 1.355), (1.05, 1, .5))
    # wings: one waves, one holds the badge
    ball(.42, navy, (.8, -.02, 1.13), (.3, .62, 1.05), (0, math.radians(38), 0))
    ball(.42, navy, (-.72, -.2, .82), (.3, .62, 1.0), (math.radians(-28), math.radians(20), math.radians(-18)))
    ball(.16, navy, (0, .68, .42), (1, 1, .55), (math.radians(35), 0, 0))
    # hat
    lathe([(.44, 0), (.66, -.03), (.69, .0), (.67, .035), (.47, .07), (.45, .16), (.42, .3), (.33, .4), (.15, .45), (.001, .46)],
          hatc, (.03, .03, 1.86), (math.radians(-6), math.radians(7), 0))
    lathe([(.468, .07), (.478, .1), (.468, .18), (.44, .2)], band, (.03, .03, 1.86), (math.radians(-6), math.radians(7), 0))
    # shield badge
    outline = [(-.3, .27), (0, .36), (.3, .27), (.29, -.02), (.2, -.2), (0, -.35), (-.2, -.2), (-.29, -.02)]
    at, rot = (-.5, -.74, .78), (math.radians(82), 0, math.radians(-16))
    sheet(outline, .09, yellow, at, rot, bevel=.03)
    m = Matrix.Translation(at) @ Matrix.Rotation(rot[2], 4, 'Z') @ Matrix.Rotation(rot[0], 4, 'X')
    tube([tuple(m @ Vector(p)) for p in ((-.12, .0, .1), (-.03, -.1, .1), (.14, .12, .1))], .034, navy)


def corner_shop():
    cream, green, paper, glass = mat('#f4ecdc', .8), mat('#1f6146', .5), mat('#fffaf0', .6), mat('#bfe3e6', .1)
    dark, wood, red, warm = mat('#23211d', .6), mat('#b98252', .7), mat('#d8432b', .5), mat('#ffd27a', .4, 0, .9)
    stone, leaf = mat('#cfc8b8', .9), mat('#3f8f57', .8)
    box((2.1, 1.5, .1), stone, (0, -.05, .05), bevel=.03)
    box((1.8, 1.1, 1.42), cream, (0, .1, .81), bevel=.03)
    box((1.92, 1.22, .1), green, (0, .1, 1.55), bevel=.025)
    box((1.8, 1.1, .1), cream, (0, .1, 1.63), bevel=.02)
    # window with goods, door
    box((.98, .05, .72), dark, (-.32, -.455, .74), bevel=.015)
    box((.9, .05, .64), glass, (-.32, -.465, .74), bevel=.01)
    box((.03, .06, .66), dark, (-.32, -.47, .74), bevel=.005)
    box((1.04, .14, .06), wood, (-.32, -.49, .36), bevel=.015)
    for i, c in enumerate((red, warm, green, red, warm)):
        lathe([(.001, 0), (.055, 0), (.06, .02), (.055, .1), (.03, .13), (.001, .14)], c, (-.68 + i * .18, -.5, .4), n=20)
    box((.5, .06, .96), green, (.56, -.46, .58), bevel=.02)
    box((.34, .07, .46), glass, (.56, -.467, .74), bevel=.01)
    ball(.03, warm, (.73, -.51, .54), n=16)
    box((.17, .02, .11), paper, (.56, -.51, .76), (0, math.radians(-5), 0), bevel=.005)
    box((.62, .22, .06), stone, (.56, -.56, .1), bevel=.02)
    # awning
    n, w, span = 9, 1.9, 1.9 / 9
    for i in range(n):
        m = paper if i % 2 else red
        x = -w / 2 + span * (i + .5)
        box((span, .56, .035), m, (x, -.68, 1.25), (math.radians(27), 0, 0), bevel=.004, seg=1)
        cyl(span / 2, span / 2, .035, m, (x, -.932, 1.122), (math.pi / 2, 0, 0), n=24)
    # sign
    box((1.0, .08, .3), green, (0, -.4, 1.86), bevel=.03)
    for i, l in enumerate((.17, .1, .22, .13)):
        box((l, .09, .055), paper, (-.36 + sum((.17, .1, .22, .13)[:i]) + .05 * i + l / 2, -.405, 1.86), bevel=.012)
    for x in (-.38, .38):
        box((.04, .04, .14), dark, (x, -.38, 1.68), bevel=.005)
    # lamp, plants, order phone on a stand
    for x in (-.96, 1.0):
        lathe([(.001, 0), (.1, 0), (.13, .18), (.12, .2), (.001, .2)], wood, (x * .93, -.62, .1), n=24)
        for a in range(7):
            t = TAU * a / 7
            ball(.09, leaf, (x * .93 + .06 * math.cos(t), -.62 + .06 * math.sin(t), .36 + .05 * (a % 3)), (.8, .8, 1.2), n=14)
    box((.42, .05, .74), dark, (-.32, -.98, .5), (math.radians(-12), 0, 0), bevel=.05, seg=5)
    box((.36, .05, .64), paper, (-.32, -.988, .5), (math.radians(-12), 0, 0), bevel=.03, seg=4)
    box((.28, .055, .2), red, (-.32, -.957, .66), (math.radians(-12), 0, 0), bevel=.02)
    for i in range(2):
        box((.28 - i * .08, .055, .035), dark, (-.32 - i * .04, -1.0 - i * .012 + .005, .49 - i * .07), (math.radians(-12), 0, 0), bevel=.008)
    box((.28, .055, .08), green, (-.32, -1.035, .28), (math.radians(-12), 0, 0), bevel=.02)


OBJECTS = {'megaphone': megaphone, 'sky-island': sky_island, 'gift-tower': gift_tower, 'radar-buoy': radar_buoy,
           'suitcase': suitcase, 'penguin': penguin, 'corner-shop': corner_shop}


def export(path):
    """One mesh per object, centred, two units on its longest side."""
    dg = bpy.context.evaluated_depsgraph_get()
    dg.update()
    bm, mats = bmesh.new(), []
    out = bpy.data.meshes.new('object')
    for o in list(bpy.data.objects):
        if o.type not in ('MESH', 'CURVE'):
            continue
        me = bpy.data.meshes.new_from_object(o.evaluated_get(dg), depsgraph=dg)
        me.transform(o.matrix_world)
        if o.matrix_world.determinant() < 0:
            me.flip_normals()
        remap = []
        for m in me.materials:
            m = m.original if m else m
            if m not in mats:
                mats.append(m)
            remap.append(mats.index(m))
        n = len(bm.faces)
        bm.from_mesh(me)
        bm.faces.ensure_lookup_table()
        for f in bm.faces[n:]:
            f.material_index = remap[f.material_index] if remap else 0
    lo = Vector([min(v.co[k] for v in bm.verts) for k in range(3)])
    hi = Vector([max(v.co[k] for v in bm.verts) for k in range(3)])
    s = 2 / max(hi - lo)
    bmesh.ops.transform(bm, matrix=Matrix.Scale(s, 4) @ Matrix.Translation(-(lo + hi) / 2), verts=bm.verts)
    bm.to_mesh(out)
    for m in mats:
        out.materials.append(m)
    for o in list(bpy.data.objects):
        bpy.data.objects.remove(o)
    o = bpy.data.objects.new('object', out)
    bpy.context.scene.collection.objects.link(o)
    bpy.ops.export_scene.gltf(filepath=path, export_format='GLB', export_texcoords=False, export_apply=True)
    print('BUILT', path, len(out.polygons), 'faces')


if __name__ == '__main__':
    args = sys.argv[sys.argv.index('--') + 1:]
    for name in args[1:] or OBJECTS:
        bpy.ops.wm.read_factory_settings(use_empty=True)
        OBJECTS[name]()
        export(f'{args[0]}/{name}.glb')
