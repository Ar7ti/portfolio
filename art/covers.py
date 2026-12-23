"""Renders the project covers: the real screen of the project on a display, its 3D object in front, one colour of room.

blender -b --factory-startup -P art/covers.py -- <objects-dir> <screens-dir> <out-dir> <scale-%> <samples> [name ...]
"""
import math
import sys

import bmesh
import bpy
from mathutils import Vector

# room colour, screen(s), object, object x / y / height / turn, display turn / x / y
COVERS = {
    'shill-or-chill': dict(room='#bfe3a4', screen='shill', obj='megaphone', at=(1.05, -1.15), size=1.35, turn=-28, display=17, dx=-.25),
    'sky-island-tower-defense': dict(room='#4fb4f0', screen='sky', obj='sky-island', at=(-1.15, -1.25), size=1.5, turn=14, display=-15, dx=.3, lift=.12),
    'throw-treats': dict(room='#ffb3c4', screen='throw', obj='peppermint-pig', at=(1.1, -1.2), size=1.3, turn=-26, display=16, dx=-.25),
    'arvaa-vuosi': dict(room='#2f9184', screen='arvaa', obj='bear', at=(-1.2, -1.2), size=1.75, turn=20, display=-14, dx=.3),
    'neon-ascent': dict(room='#23264a', screen='neon', obj='flying-car', at=(.95, -1.35), size=1.75, turn=-38, display=16, dx=-.2, lift=.2),
    'joulupelit': dict(room='#0f6b4a', screen='joulu', obj='gift-tower', at=(-1.3, -1.15), size=2.0, turn=18, display=-15, dx=.35),
    'ocean-opportunity-radar': dict(room='#0d4a63', screen='ocean', obj='radar-buoy', at=(1.0, -1.25), size=1.6, turn=0, display=15, dx=-.25),
    'life-simulator': dict(room='#ffc49a', screen='life', obj='suitcase', at=(-1.3, -1.15), size=1.55, turn=24, display=-15, dx=.3),
    'guardio': dict(room='#ffd257', screen='guardio', obj='penguin', at=(1.2, -1.15), size=1.6, turn=-18, display=15, dx=-.3),
    'sharky-blox': dict(room='#ff5a4d', phones=('VuMZR76NmgA', 'fWptJ84zdyo', 'ocP8EAH_DQg'), obj='glacier-shark', at=(.05, -1.75), size=1.5, turn=-14),
    'jegosin-fi': dict(room='#d8d0c0', screen='jegosin', obj='corner-shop', at=(1.12, -1.15), size=1.35, turn=-26, display=16, dx=-.3),
}


def lin(h):
    c = [int(h[i:i + 2], 16) / 255 for i in (1, 3, 5)]
    return tuple(v / 12.92 if v <= 0.04045 else ((v + 0.055) / 1.055) ** 2.4 for v in c) + (1,)


def mat(name, color, rough, metal=0.0):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    b = m.node_tree.nodes['Principled BSDF']
    b.inputs['Base Color'].default_value = color
    b.inputs['Roughness'].default_value = rough
    b.inputs['Metallic'].default_value = metal
    return m


def link(o):
    bpy.context.scene.collection.objects.link(o)
    return o


def slab(w, h, d, r, material, parent, at, seg=10):
    """A rounded plate standing in the xz plane, front towards -y."""
    bm = bmesh.new()
    pts = []
    for cx, cz, a0 in ((w / 2 - r, h / 2 - r, 0), (-w / 2 + r, h / 2 - r, 90), (-w / 2 + r, -h / 2 + r, 180), (w / 2 - r, -h / 2 + r, 270)):
        for i in range(seg + 1):
            a = math.radians(a0 + 90 * i / seg)
            pts.append((cx + r * math.cos(a), 0, cz + r * math.sin(a)))
    f = bm.faces.new([bm.verts.new(p) for p in pts])
    uv = bm.loops.layers.uv.new('UVMap')
    if d:
        g = bmesh.ops.extrude_face_region(bm, geom=[f])['geom']
        bmesh.ops.translate(bm, vec=(0, d, 0), verts=[v for v in g if isinstance(v, bmesh.types.BMVert)])
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    for face in bm.faces:
        for l in face.loops:
            l[uv].uv = (l.vert.co.x / w + .5, l.vert.co.z / h + .5)
    me = bpy.data.meshes.new('slab')
    bm.to_mesh(me)
    bm.free()
    me.materials.append(material)
    o = link(bpy.data.objects.new('slab', me))
    if d:
        b = o.modifiers.new('b', 'BEVEL')
        b.width, b.segments, b.limit_method = min(d * .3, .012), 3, 'ANGLE'
    o.parent, o.location = parent, at
    return o


def picture(path, w, h):
    """The screen: the picture itself gives the light, fitted to cover w x h, with a thin sheen on top."""
    im = bpy.data.images.load(path)
    m = mat('screen', (0, 0, 0, 1), .22)
    n, l = m.node_tree.nodes, m.node_tree.links
    t, mp, tc = n.new('ShaderNodeTexImage'), n.new('ShaderNodeMapping'), n.new('ShaderNodeTexCoord')
    t.image, t.extension = im, 'EXTEND'
    a, b = im.size[0] / im.size[1], w / h
    sx, sy = (b / a, 1) if a > b else (1, a / b)
    mp.inputs['Scale'].default_value = (sx, sy, 1)
    mp.inputs['Location'].default_value = ((1 - sx) / 2, (1 - sy), 0)
    l.new(tc.outputs['UV'], mp.inputs['Vector'])
    l.new(mp.outputs['Vector'], t.inputs['Vector'])
    p = n['Principled BSDF']
    l.new(t.outputs['Color'], p.inputs['Emission Color'])
    p.inputs['Emission Strength'].default_value = 1
    p.inputs['Specular IOR Level'].default_value = .25
    return m


def area(at, to, size, power, color=(1, 1, 1)):
    d = bpy.data.lights.new('a', 'AREA')
    d.shape, d.size, d.energy, d.color = 'DISK', size, power, color
    o = link(bpy.data.objects.new('a', d))
    o.location = at
    o.rotation_euler = (Vector(to) - Vector(at)).to_track_quat('-Z', 'Y').to_euler()


def build(name, c, objects, screens, out, scale, samples):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    sc = bpy.context.scene
    room = lin(c['room'])
    luma = .21 * room[0] + .72 * room[1] + .07 * room[2]
    k = 1.0 if luma < .3 else 1.0 - .42 * min(1, (luma - .3) / .4)  # light rooms need less light to keep their colour
    # a floor that curves up into the wall
    bm = bmesh.new()
    prof = [(-14, 0), (1.4, 0)] + [(1.4 + 2.2 * math.sin(a), 2.2 - 2.2 * math.cos(a)) for a in [math.pi / 2 * i / 16 for i in range(1, 17)]] + [(3.6, 14)]
    rows = [[bm.verts.new((x, y, z)) for y, z in prof] for x in (-22, 22)]
    for i in range(len(prof) - 1):
        bm.faces.new((rows[0][i], rows[1][i], rows[1][i + 1], rows[0][i + 1]))
    me = bpy.data.meshes.new('room')
    bm.to_mesh(me)
    bm.free()
    me.polygons.foreach_set('use_smooth', [True] * len(me.polygons))
    me.materials.append(mat('room', room, .6))
    link(bpy.data.objects.new('room', me))

    shell, glass = mat('shell', lin('#15161a'), .3, .3), mat('bezel', (0.003, 0.003, 0.004, 1), .15)
    alu = mat('alu', lin('#cfd3d8'), .3, .8)

    if 'screen' in c:
        w, h = 3.2, 2.0
        e = link(bpy.data.objects.new('display', None))
        e.location, e.rotation_euler = (c['dx'], 0, 0), (0, 0, math.radians(c['display']))
        z = 1.42
        slab(w + .1, h + .1, .07, .09, shell, e, (0, 0, z))
        slab(w + .085, h + .085, 0, .083, glass, e, (0, -.003, z))
        slab(w, h, 0, .05, picture(f"{screens}/{c['screen']}.png", w, h), e, (0, -.006, z))
        slab(.5, .62, .05, .04, alu, e, (0, .12, .42))
        slab(1.05, .7, .035, .12, alu, e, (0, .42, .0175)).rotation_euler = (math.radians(-90), 0, 0)
    else:
        for i, s in enumerate(c['phones']):
            e = link(bpy.data.objects.new('phone', None))
            k = i - 1
            w, h = 1.22, 2.17
            e.location, e.rotation_euler = (k * 1.42, .1 + abs(k) * -.35, 0), (math.radians(-4), 0, math.radians(-k * 20))
            z = 1.2 + (.22 if k == 0 else 0)
            slab(w + .1, h + .1, .1, .17, shell, e, (0, 0, z))
            slab(w + .07, h + .07, 0, .155, glass, e, (0, -.003, z))
            slab(w, h, 0, .125, picture(f'{screens}/{s}.png', w, h), e, (0, -.006, z))

    before = set(bpy.data.objects)
    bpy.ops.import_scene.gltf(filepath=f"{objects}/{c['obj']}.glb")
    new = [o for o in bpy.data.objects if o not in before]
    e = link(bpy.data.objects.new('object', None))
    bpy.context.view_layer.update()
    pts = [o.matrix_world @ Vector(v) for o in new if o.type == 'MESH' for v in o.bound_box]
    lo, hi = min(p.z for p in pts), max(p.z for p in pts)
    span = max(max(p[k] for p in pts) - min(p[k] for p in pts) for k in range(3))
    s = c['size'] / span
    for o in new:
        if not o.parent:
            o.parent = e
    e.scale = (s, s, s)
    e.location = (*c['at'], -lo * s + c.get('lift', 0))
    e.rotation_euler = (0, 0, math.radians(c['turn']))

    area((-4.2, -5.5, 6.2), (0, 0, .8), 3.6, 600 * k)
    area((5.5, -3.5, 3.2), (0, 0, 1), 3, 170 * k, (1, .95, .9))
    area((1, 2.2, 6.5), (0, 0, 0), 2.5, 240 * k)
    wd = bpy.data.worlds.new('w')
    sc.world = wd
    wd.use_nodes = True
    bg = wd.node_tree.nodes['Background']
    bg.inputs[0].default_value = tuple(.75 + .25 * v for v in room[:3]) + (1,)
    bg.inputs[1].default_value = .5 * k

    cam = link(bpy.data.objects.new('cam', bpy.data.cameras.new('cam')))
    cam.data.lens = 58
    cam.location = (0, -8.1, 1.95)
    cam.rotation_euler = (Vector((0, 0, 1.16)) - cam.location).to_track_quat('-Z', 'Y').to_euler()
    sc.camera = cam

    sc.render.engine = 'CYCLES'
    prefs = bpy.context.preferences.addons['cycles'].preferences
    prefs.compute_device_type = 'OPTIX'
    prefs.get_devices()
    for d in prefs.devices:
        d.use = d.type == 'OPTIX'
    sc.cycles.device = 'GPU'
    sc.cycles.samples, sc.cycles.use_denoising = samples, True
    sc.view_settings.view_transform = 'Standard'
    sc.render.resolution_x, sc.render.resolution_y, sc.render.resolution_percentage = 1600, 1200, scale
    sc.render.filepath = f'{out}/{name}.png'
    bpy.ops.render.render(write_still=True)
    print('RENDERED', name)


objects, screens, out, scale, samples, *names = sys.argv[sys.argv.index('--') + 1:]
bpy.ops.preferences.addon_enable(module='cycles')
for n in names or COVERS:
    build(n, COVERS[n], objects, screens, out, int(scale), int(samples))
