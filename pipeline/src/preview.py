"""python preview.py out.png file.npz|file.glb  -- fast 3-view EEVEE/Workbench look at a mesh."""
import sys, bpy, numpy as np, mathutils
out, src = sys.argv[1:3]
bpy.ops.wm.read_factory_settings(use_empty=True); sc = bpy.context.scene
if src.endswith('.npz'):
    d = np.load(src); v = d['verts']; m = bpy.data.meshes.new('b')
    m.from_pydata(np.c_[v[:, 0], -v[:, 2], v[:, 1]].tolist(), [], [list(dict.fromkeys(q)) for q in d['quads'].tolist()])
    m.shade_smooth(); objs = [bpy.data.objects.new('b', m)]; sc.collection.objects.link(objs[0])
else:
    bpy.ops.import_scene.gltf(filepath=src); objs = [o for o in sc.objects if o.type == 'MESH']
cam = bpy.data.objects.new('c', bpy.data.cameras.new('c')); sc.collection.objects.link(cam); sc.camera = cam
cam.data.type = 'ORTHO'; cam.data.ortho_scale = 2.0
sc.render.engine = 'BLENDER_WORKBENCH'; s = sc.display.shading; s.light = 'STUDIO'; s.show_cavity = True; s.show_shadows = True; s.color_type = 'MATERIAL'
sc.render.resolution_x, sc.render.resolution_y = 620, 1000; sc.world = bpy.data.worlds.new('w'); 
import os
from PIL import Image
ims = []
for k, a in enumerate([0, 45, 90, 180]):
    r = np.radians(a); cam.location = (5 * np.sin(r), -5 * np.cos(r), 0.9); cam.rotation_euler = (np.pi / 2, 0, r)
    p = os.path.abspath(f'{out}.{k}.png'); sc.render.filepath = p; bpy.ops.render.render(write_still=True); ims.append(Image.open(p).convert('RGBA'))
W = Image.new('RGB', (620 * 4, 1000), (235, 232, 225))
for k, i in enumerate(ims): W.paste(i, (620 * k, 0), i); os.remove(f'{out}.{k}.png')
W.save(out)
