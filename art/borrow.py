"""Takes a model out of one of the projects and gets it ready for the showcase: one still mesh, centred, two units tall,
textures at most 1024 px. Poses the Arvaa vuosi bear, which is stored with its arms out.

blender -b --factory-startup -P art/borrow.py -- <in.glb> <out.glb> [Bone:axis:degrees ...]
"""
import math
import sys

import bpy
from mathutils import Matrix, Quaternion, Vector

src, dst, *pose = sys.argv[sys.argv.index('--') + 1:]
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=src)
sc = bpy.context.scene
rig = next((o for o in sc.objects if o.type == 'ARMATURE'), None)
if rig:
    rig.animation_data_clear()
    print('BONES', [b.name for b in rig.pose.bones])
    for step in pose:
        name, axis, deg = step.split(':')
        b = rig.pose.bones[name]
        world = Quaternion({'x': (1, 0, 0), 'y': (0, 1, 0), 'z': (0, 0, 1)}[axis], math.radians(float(deg)))
        bpy.context.view_layer.update()
        m = b.matrix.copy()
        b.matrix = Matrix.Translation(m.translation) @ world.to_matrix().to_4x4() @ m.to_quaternion().to_matrix().to_4x4()
dg = bpy.context.evaluated_depsgraph_get()
dg.update()
keep = []
for o in [o for o in sc.objects if o.type == 'MESH' and not o.hide_render and o.name != 'Icosphere']:
    me = bpy.data.meshes.new_from_object(o.evaluated_get(dg), depsgraph=dg)
    me.transform(o.matrix_world)
    keep.append(me)
for o in list(bpy.data.objects):
    bpy.data.objects.remove(o)
new = []
for me in keep:
    o = bpy.data.objects.new('part', me)
    sc.collection.objects.link(o)
    new.append(o)
with bpy.context.temp_override(active_object=new[0], selected_objects=new, selected_editable_objects=new):
    if len(new) > 1:
        bpy.ops.object.join()
o = new[0]
v = [w.co for w in o.data.vertices]
lo, hi = (Vector([f(c[k] for c in v) for k in range(3)]) for f in (min, max))
o.data.transform(Matrix.Scale(2 / max(hi - lo), 4) @ Matrix.Translation(-(lo + hi) / 2))
for im in bpy.data.images:
    if im.size[0] > 1024:
        im.scale(1024, 1024)
bpy.ops.export_scene.gltf(filepath=dst, export_format='GLB', export_image_format='WEBP', export_image_quality=86,
                          export_animations=False, export_skins=False, export_morph=False)
print('BUILT', dst, len(o.data.polygons))
