"""python body_preview.py out.png file.npz [key=value morph weights]  -- clay look at the mannequin, whole and close."""
import sys, os, bpy, numpy as np
from PIL import Image
out, src = sys.argv[1:3]; d = np.load(src); v = d['verts'].copy()
for a in sys.argv[3:]:
    k, x = a.split('='); v += float(x) * d['morphs'][list(d['morph_names']).index(k)]
bpy.ops.wm.read_factory_settings(use_empty=True); sc = bpy.context.scene
m = bpy.data.meshes.new('b'); m.from_pydata(np.c_[v[:, 0], -v[:, 2], v[:, 1]].tolist(), [], [list(dict.fromkeys(q)) for q in d['quads'].tolist()])
m.shade_smooth(); o = bpy.data.objects.new('b', m); sc.collection.objects.link(o)
mat = bpy.data.materials.new('m'); mat.use_nodes = True; p = mat.node_tree.nodes['Principled BSDF']
p.inputs['Base Color'].default_value = (.78, .77, .75, 1); p.inputs['Roughness'].default_value = .42; m.materials.append(mat)
sc.world = bpy.data.worlds.new('w'); sc.world.use_nodes = True; sc.world.node_tree.nodes['Background'].inputs[0].default_value = (.32, .32, .33, 1)
def area(loc, size, power):
    import mathutils
    l = bpy.data.lights.new('l', 'AREA'); l.size = size; l.energy = power; q = bpy.data.objects.new('l', l); sc.collection.objects.link(q)
    q.location = loc
    q.rotation_euler = (mathutils.Vector((0, 0, 1.2)) - mathutils.Vector(loc)).to_track_quat('-Z', 'Y').to_euler()
area((-2.2, -2.0, 2.8), 1.2, 95); area((2.5, 1.5, 2.2), 1.0, 45)
cam = bpy.data.objects.new('c', bpy.data.cameras.new('c')); sc.collection.objects.link(cam); sc.camera = cam; cam.data.type = 'ORTHO'
sc.render.engine = 'CYCLES'; sc.cycles.samples = 24; sc.cycles.use_denoising = True; sc.view_settings.view_transform = 'Standard'
try:
    pr = bpy.context.preferences.addons['cycles'].preferences; pr.compute_device_type = 'OPTIX'; pr.get_devices(); sc.cycles.device = 'GPU'
except Exception as e: print('cpu', e)
top = v[:, 1].max(); hx = v[:, 0].max()
shots = [(0, 0, .9, 1.95, 420), (90, 0, .9, 1.95, 420), (180, 0, .9, 1.95, 420), (0, 0, top - .14, .36, 420), (40, 0, top - .14, .36, 420), (90, 0, top - .14, .36, 420), (180, 0, top - .14, .36, 420),
         (0, .25, .77, .3, 420), (90, 0, .77, .3, 420), (30, .1, .06, .4, 420), (90, 0, .06, .4, 420)]
ims = []
for a, x, h, s, w in shots:
    sc.render.resolution_x, sc.render.resolution_y = w, 780 if s > 1 else 420
    cam.data.ortho_scale = s; r = np.radians(a); cam.location = (5 * np.sin(r) + x * np.cos(r), -5 * np.cos(r) + x * np.sin(r), h); cam.rotation_euler = (np.pi / 2, 0, r)
    f = os.path.abspath(f'{out}.t.png'); sc.render.filepath = f; bpy.ops.render.render(write_still=True); ims.append(Image.open(f).convert('RGB').copy())
W = Image.new('RGB', (420 * 7, 780)); W.paste(ims[0], (0, 0)); W.paste(ims[1], (420, 0)); W.paste(ims[2], (840, 0))
k = [i.resize((360, 360)) for i in ims[3:]]
W = Image.new('RGB', (1260 + 1440, 780), (90, 90, 90))
for i in range(3): W.paste(ims[i], (420 * i, 0))
for i, t in enumerate(k): W.paste(t, (1260 + 360 * (i % 4), 390 * (i // 4)))
W.save(out); os.remove(f)
