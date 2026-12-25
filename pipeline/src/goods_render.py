"""Cycles pictures of hard goods, from the exported <id>.raw.glb: a contact sheet in out/garments and the transparent thumbnail.
heavy.mjs gpu -- python goods_render.py <id> ...   (embree and bpy do not load together, so this never imports the modelling code)

A view is dict(az, el, at=(x, y, z), w=metres across) with az 0 = front, 90 = the wearer's left.
"""
import json, os, struct, sys, tempfile
from types import SimpleNamespace as NS
import numpy as np, bpy, mathutils
from PIL import Image
from goods_render_rules import look
from goods_views import GOODS
R = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..'); CACHE, ASSETS = os.path.join(R, 'out', 'garments'), os.path.join(R, '..', 'public', 'assets')
def vnormals(X, T, weld):
    n = np.zeros((weld.max() + 1, 3)); f = np.cross(X[T[:, 1]] - X[T[:, 0]], X[T[:, 2]] - X[T[:, 0]])
    for a in range(3): np.add.at(n, weld[T[:, a]], f)
    return (n / (np.linalg.norm(n, axis=1, keepdims=True) + 1e-12))[weld]
def read(gid, half=False, rest=False):
    """Parts of the shipped mesh. half keeps the left one of a pair, rest takes the lying shape."""
    b = open(os.path.join(CACHE, gid + '.raw.glb'), 'rb').read(); n = struct.unpack('<I', b[12:16])[0]; J = json.loads(b[20:20+n]); D = b[28+n:]; out = []
    def acc(i): a = J['accessors'][i]; v = J['bufferViews'][a['bufferView']]; k = dict(SCALAR=1, VEC2=2, VEC3=3, VEC4=4, MAT4=16)[a['type']]; return np.frombuffer(D, {5126: '<f4', 5125: '<u4', 5123: '<u2', 5121: 'u1'}[a['componentType']], a['count'] * k, v['byteOffset']).reshape(a['count'], k)
    for p in J['meshes'][0]['primitives']:
        at, m = p['attributes'], J['materials'][p['material']]; X = acc(at['POSITION']).astype('f8'); T = acc(p['indices']).reshape(-1, 3).astype(int)
        if rest: X = X + acc(p['targets'][J['meshes'][0]['extras']['targetNames'].index('rest')]['POSITION'])
        if half: T = T[(X[T, 0] > 0).all(1)]; u, i = np.unique(T, return_inverse=True); T = i.reshape(-1, 3)
        else: u = np.arange(len(X))
        out.append(NS(slot=m['name'], X=X[u], T=T, uv=acc(at['TEXCOORD_0'])[u] * [1, -1], col=acc(at['COLOR_0'])[u, :3] / 255, weld=np.unique(acc(at['_WELD'])[u, 0].astype(int), return_inverse=True)[1].ravel(), look=m.get('extras', {}).get('look', {})))
    return out

def scene(parts, hx, fabric, floor=None):
    bpy.ops.wm.read_factory_settings(use_empty=True); sc = bpy.context.scene; groups = {}
    for p in parts: groups.setdefault((p.slot, str(sorted(p.look.items()))), []).append(p)
    for ps in groups.values():
        X, T, N, uv, col, k = [], [], [], [], [], 0
        for p in ps: X.append(p.X); T.append(p.T + k); N.append(vnormals(p.X, p.T, p.weld)); uv.append(p.uv); col.append(p.col * getattr(p, 'occ', np.ones(len(p.X)))[:, None]); k += len(p.X)
        X, T, N, uv, col = map(np.concatenate, (X, T, N, uv, col)); m = bpy.data.meshes.new('m'); m.from_pydata(np.c_[X[:, 0], -X[:, 2], X[:, 1]].tolist(), [], T.tolist()); m.update()
        vi = np.empty(len(m.loops), 'i4'); m.loops.foreach_get('vertex_index', vi); u = m.uv_layers.new(name='uv'); u.data.foreach_set('uv', uv[vi].astype('f4').ravel())
        a = m.color_attributes.new('col', 'FLOAT_COLOR', 'POINT'); a.data.foreach_set('color', np.c_[col, np.ones(len(col))].astype('f4').ravel()); m.shade_smooth(); m.normals_split_custom_set_from_vertices(np.c_[N[:, 0], -N[:, 2], N[:, 1]].tolist())
        o = bpy.data.objects.new('o', m); sc.collection.objects.link(o); m.materials.append(material(ps[0], hx, fabric))
    w = bpy.data.worlds.new('w'); sc.world = w; w.use_nodes = True; w.node_tree.nodes['Background'].inputs[0].default_value = (1, 1, 1, 1); w.node_tree.nodes['Background'].inputs[1].default_value = .5
    if floor is not None:
        m = bpy.data.meshes.new('f'); s = 6; m.from_pydata([(-s, -s, floor), (s, -s, floor), (s, s, floor), (-s, s, floor)], [], [(0, 1, 2, 3)]); o = bpy.data.objects.new('f', m); sc.collection.objects.link(o)
        q = bpy.data.materials.new('f'); q.use_nodes = True; q.node_tree.nodes['Principled BSDF'].inputs['Base Color'].default_value = (.72, .72, .72, 1); q.node_tree.nodes['Principled BSDF'].inputs['Roughness'].default_value = .9; m.materials.append(q)
    return sc

def material(p, hx, fabric):
    f, h, r, me, op, coat = look(p, hx, fabric); m = bpy.data.materials.new(p.slot); m.use_nodes = True; t = m.node_tree; b = t.nodes['Principled BSDF']; L = t.links
    a = t.nodes.new('ShaderNodeVertexColor'); a.layer_name = 'col'; x = t.nodes.new('ShaderNodeMix'); x.data_type = 'RGBA'; x.blend_type = 'MULTIPLY'; x.inputs[0].default_value = 1; x.inputs[6].default_value = (*h, 1); L.new(a.outputs[0], x.inputs[7]); L.new(x.outputs[2], b.inputs['Base Color'])
    b.inputs['Roughness'].default_value = r; b.inputs['Metallic'].default_value = me; b.inputs['Coat Weight'].default_value = coat; b.inputs['Coat Roughness'].default_value = .35
    if op < 1: b.inputs['Alpha'].default_value = op
    uv = t.nodes.new('ShaderNodeTexCoord')
    if f in ('leather', 'suede', 'canvas', 'rubber', 'twill') and p.slot != 'stitch':
        n = t.nodes.new('ShaderNodeTexVoronoi' if f == 'leather' else 'ShaderNodeTexNoise'); n.inputs['Scale'].default_value = dict(leather=950, suede=1500, canvas=2200, rubber=900, twill=2000)[f]; L.new(uv.outputs['Object'], n.inputs['Vector'])
        q = t.nodes.new('ShaderNodeBump'); q.inputs['Strength'].default_value = dict(leather=.10, suede=.35, canvas=.3, rubber=.06, twill=.25)[f]; q.inputs['Distance'].default_value = .0003; L.new(n.outputs[0], q.inputs['Height']); L.new(q.outputs[0], b.inputs['Normal'])
    if f == 'suede': b.inputs['Sheen Weight'].default_value = .5
    if p.slot == 'stitch':
        s = t.nodes.new('ShaderNodeSeparateXYZ'); L.new(uv.outputs['UV'], s.inputs[0]); w = t.nodes.new('ShaderNodeMath'); w.operation = 'WRAP'; w.inputs[1].default_value = .0036; w.inputs[2].default_value = 0; L.new(s.outputs[0], w.inputs[0])
        c = t.nodes.new('ShaderNodeMath'); c.operation = 'LESS_THAN'; c.inputs[1].default_value = .0026; L.new(w.outputs[0], c.inputs[0]); L.new(c.outputs[0], b.inputs['Alpha'])
    return m

def light(sc, at, e, big, off):
    l = bpy.data.lights.new('l', 'AREA'); l.energy = e; l.size = big; o = bpy.data.objects.new('l', l); sc.collection.objects.link(o); o.location = at + off; o.rotation_euler = off.to_track_quat('Z', 'Y').to_euler()

def shoot(sc, views, size, samples, transparent):
    sc.render.engine = 'CYCLES'; p = bpy.context.preferences.addons['cycles'].preferences; p.compute_device_type = 'OPTIX'; p.get_devices(); V = mathutils.Vector
    for d in p.devices: d.use = d.type == 'OPTIX'
    sc.cycles.device = 'GPU'; sc.cycles.samples = samples; sc.cycles.use_denoising = True; sc.cycles.denoiser = 'OPTIX'; sc.cycles.max_bounces = 6; sc.cycles.transparent_max_bounces = 12; sc.render.film_transparent = transparent; sc.view_settings.view_transform = 'Standard'; sc.render.resolution_x, sc.render.resolution_y = size; sc.render.use_persistent_data = True
    c = bpy.data.objects.new('c', bpy.data.cameras.new('c')); sc.collection.objects.link(c); sc.camera = c; c.data.lens = 85; c.data.clip_start = .001; ims = []
    for v in views:
        for o in [o for o in sc.objects if o.type == 'LIGHT']: bpy.data.objects.remove(o)
        az, el = np.radians(v.get('az', 0)), np.radians(v.get('el', 10)); at = v.get('at', (0, .05, .07)); w = v.get('w', .35); di = V((np.sin(az) * np.cos(el), -np.cos(az) * np.cos(el), np.sin(el))); ctr = V((at[0], -at[2], at[1]))
        c.location = ctr + di * (w * 85 / 36); c.rotation_euler = (di.to_track_quat('Z', 'Y') @ mathutils.Quaternion((0, 0, 1), np.radians(v.get('roll', 0)))).to_euler(); s = max(w, .1) * 2.2; up = 1 if v.get('el', 10) > -20 else -1; r = mathutils.Matrix.Rotation(az, 3, 'Z'); e = s * s * 5
        for k, b, q in ((2., 1.1, (-.7, -.6, 1.1 * up)), (.8, .7, (1.1, -.2, .5 * up)), (1., .5, (.2, 1.1, .8 * up))): light(sc, ctr, e * k, s * b, r @ V(q) * s)
        f = os.path.join(tempfile.gettempdir(), f'goods{os.getpid()}.png'); sc.render.filepath = f; bpy.ops.render.render(write_still=True); ims.append(Image.open(f).convert('RGBA').copy()); os.remove(f)
    return ims

def render(parts, out, views, hx='#f0eee8', fabric='leather', floor=None, size=(900, 640), cols=2, samples=48):
    ims = shoot(scene(parts, hx, fabric, floor), views, size, samples, floor is None); rows = -(-len(ims) // cols); W = Image.new('RGB', (size[0] * cols, size[1] * rows), (222, 222, 222))
    for i, im in enumerate(ims): W.paste(im, (size[0] * (i % cols), size[1] * (i // cols)), im)
    W.save(out)
def thumb(parts, gid, view, hx, fabric='leather', size=800):
    im = shoot(scene(parts, hx, fabric), [view], (1200, 1200), 160, True)[0]; b = im.getchannel('A').point(lambda a: 255 if a > 8 else 0).getbbox(); im = im.crop(b); s = size * .88 / max(im.size); im = im.resize((round(im.width * s), round(im.height * s)), Image.LANCZOS)
    T = Image.new('RGBA', (size, size), (0, 0, 0, 0)); T.paste(im, ((size - im.width) // 2, (size - im.height) // 2)); d = os.path.join(ASSETS, 'thumbs'); os.makedirs(d, exist_ok=True); T.save(os.path.join(d, gid + '.webp'), quality=86)
if __name__ == '__main__':
    for gid in sys.argv[1:]:
        g = GOODS[gid]; ps = read(gid, g.get('half', False)); render(ps, os.path.join(CACHE, gid + '.cycles.png'), g['views'], g['hex'], g['fabric'], cols=g.get('cols', 2)); thumb(read(gid, rest=g.get('rest', False)), gid, g['thumb'], g['hex'], g['fabric']); print('rendered', gid, flush=True)
