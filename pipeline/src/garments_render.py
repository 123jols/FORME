"""Cycles pictures with the real fabric maps, for judging garments against docs/reference and for the thumbnails.
node scripts/heavy.mjs gpu -- bash pipeline/src/build.sh garments_render.py out.png scene.npz ["dict(views=[...], size=(w, h))"]
node scripts/heavy.mjs gpu -- bash pipeline/src/build.sh garments_render.py thumb <id> scene.npz        scene.npz comes from garments_dump.py"""
import json, os, sys, tempfile
from types import SimpleNamespace as NS
import numpy as np, bpy, mathutils
from PIL import Image
from goods_render_rules import look, lin
R = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..'); A = os.path.join(R, '..', 'public', 'assets'); CACHE = os.path.join(R, 'out', 'garments')
SIZE = dict(mesh=.06, leather=.3, suede=.3, denim=.12, cotton=.1, jersey=.08, fleece=.2, knit=.12, linen=.12, wool=.15, twill=.08, nylon=.08, pinstripe=.12, canvas=.1, rubber=.1)   # as FABRICS in materials.ts
NORMAL = dict(mesh=.8, leather=.55, suede=.5, denim=.9, cotton=.45, jersey=.5, fleece=.7, knit=1, linen=.8, wool=.6, twill=.6, nylon=.4, pinstripe=.6, canvas=.8, rubber=.3); SHEEN = dict(suede=.5, cotton=.15, jersey=.2, fleece=.4, knit=.3, wool=.3)
ROUGH = dict(leather=.45, nylon=.55, rubber=.7, twill=.88, mesh=.72); MEAN = {'canvas': 0.94, 'cotton': 0.95, 'denim': 0.9, 'fleece': 0.98, 'jersey': 0.96, 'knit': 0.97, 'leather': 0.47, 'linen': 0.92, 'mesh': 0.7, 'nylon': 0.82, 'pinstripe': 0.95, 'rubber': 0.86, 'suede': 0.97, 'twill': 0.92, 'wool': 0.97}
def load(path):
    d = np.load(path); return [NS(**m, X=d[f'X{i}'], T=d[f'T{i}'], N=d[f'N{i}'], uv=d[f'uv{i}'], uv1=d[f'w{i}'], c=d[f'c{i}']) for i, m in enumerate(json.loads(str(d['meta'])))]
def material(p):
    m = bpy.data.materials.new(p.slot); m.use_nodes = True; t = m.node_tree; b = t.nodes['Principled BSDF']; L = t.links; q = NS(slot=p.slot, look=p.look)
    if p.slot == 'body': b.inputs['Base Color'].default_value = (*lin(p.hex), 1); b.inputs['Roughness'].default_value = .5; return m
    f, h, r, me, op, coat = look(q, p.hex, p.fabric)
    if p.slot == 'rib' and 'fabric' not in p.look: f = 'knit'
    a = t.nodes.new('ShaderNodeVertexColor'); a.layer_name = 'col'
    def mul(x, y):
        n = t.nodes.new('ShaderNodeMix'); n.data_type = 'RGBA'; n.blend_type = 'MULTIPLY'; n.inputs[0].default_value = 1; L.new(x, n.inputs[6]); L.new(y, n.inputs[7]); return n.outputs[2]
    rgb = t.nodes.new('ShaderNodeRGB'); rgb.outputs[0].default_value = (*h, 1); base = rgb.outputs[0]
    if p.look.get('wash'):      # as washOut in materials.ts
        png = os.path.join(tempfile.gettempdir(), 'forme_wash.png'); Image.open(os.path.join(A, 'garments', p.look['wash'])).convert('RGB').save(png); im = t.nodes.new('ShaderNodeTexImage'); im.image = bpy.data.images.load(png); im.image.colorspace_settings.name = 'Non-Color'; um = t.nodes.new('ShaderNodeUVMap'); um.uv_map = 'uv1'; L.new(um.outputs[0], im.inputs[0]); sp = t.nodes.new('ShaderNodeSeparateColor'); L.new(im.outputs[0], sp.inputs[0])
        dark = h.sum() < .36; f_ = .4 if dark else .8; to = h*(1 - f_) + lin('#b7b2aa' if dark else '#e9ece8')*f_; x = t.nodes.new('ShaderNodeMix'); x.data_type = 'RGBA'; L.new(sp.outputs[0], x.inputs[0]); L.new(base, x.inputs[6]); x.inputs[7].default_value = (*to, 1); k = t.nodes.new('ShaderNodeMath'); k.operation = 'MULTIPLY_ADD'; k.inputs[1].default_value = -.8; k.inputs[2].default_value = 1; L.new(sp.outputs[1], k.inputs[0]); base = mul(x.outputs[2], k.outputs[0])
    base = mul(base, a.outputs[0]); b.inputs['Roughness'].default_value = r; b.inputs['Metallic'].default_value = me; b.inputs['Coat Weight'].default_value = coat; b.inputs['Coat Roughness'].default_value = .45
    uv = t.nodes.new('ShaderNodeTexCoord')
    if f in SIZE and p.slot != 'stitch' and os.path.exists(os.path.join(A, 'fabrics', f, 'albedo.webp')):
        mp = t.nodes.new('ShaderNodeMapping'); mp.inputs['Scale'].default_value = (1/SIZE[f],)*3; L.new(uv.outputs['UV'], mp.inputs[0])
        def tex(k, cs):
            n = t.nodes.new('ShaderNodeTexImage'); png = os.path.join(tempfile.gettempdir(), f'forme_{f}_{k}.png'); src = os.path.join(A, 'fabrics', f, k + '.webp')
            if not os.path.exists(png) or os.path.getmtime(png) < os.path.getmtime(src): Image.open(src).convert('RGB').save(png)
            n.image = bpy.data.images.load(png, check_existing=True); n.image.colorspace_settings.name = cs; L.new(mp.outputs[0], n.inputs[0]); return n.outputs[0]
        base = mul(base, tex('albedo', 'sRGB'))
        if 'rough' not in p.look:
            k = t.nodes.new('ShaderNodeMath'); k.operation = 'MULTIPLY'; k.inputs[1].default_value = ROUGH.get(f, .92)/MEAN.get(f, .95); L.new(tex('rough', 'Non-Color'), k.inputs[0]); L.new(k.outputs[0], b.inputs['Roughness'])
        nm = t.nodes.new('ShaderNodeNormalMap'); nm.inputs[0].default_value = NORMAL[f]; L.new(tex('normal', 'Non-Color'), nm.inputs[1]); L.new(nm.outputs[0], b.inputs['Normal']); b.inputs['Sheen Weight'].default_value = SHEEN.get(f, 0); b.inputs['Sheen Tint'].default_value = (*(h*.7 + .3), 1)
    if p.look.get('inside'):
        g = t.nodes.new('ShaderNodeNewGeometry'); k = t.nodes.new('ShaderNodeMath'); k.operation = 'MULTIPLY'; L.new(g.outputs['Backfacing'], k.inputs[0]); L.new(a.outputs[1], k.inputs[1]); c2 = t.nodes.new('ShaderNodeRGB'); c2.outputs[0].default_value = (*lin(p.look['inside']), 1)
        x = t.nodes.new('ShaderNodeMix'); x.data_type = 'RGBA'; L.new(k.outputs[0], x.inputs[0]); L.new(base, x.inputs[6]); L.new(mul(c2.outputs[0], a.outputs[0]), x.inputs[7]); base = x.outputs[2]
    L.new(base, b.inputs['Base Color'])
    if op < 1: b.inputs['Alpha'].default_value = op
    if p.slot == 'stitch':
        s = t.nodes.new('ShaderNodeSeparateXYZ'); L.new(uv.outputs['UV'], s.inputs[0]); w = t.nodes.new('ShaderNodeMath'); w.operation = 'WRAP'; w.inputs[1].default_value = .0036; w.inputs[2].default_value = 0; L.new(s.outputs[0], w.inputs[0]); c = t.nodes.new('ShaderNodeMath'); c.operation = 'LESS_THAN'; c.inputs[1].default_value = .0026; L.new(w.outputs[0], c.inputs[0]); L.new(c.outputs[0], b.inputs['Alpha'])
    return m
def scene(ps, floor=None, bg=.8):
    bpy.ops.wm.read_factory_settings(use_empty=True); sc = bpy.context.scene; y = lambda X: np.c_[X[:, 0], -X[:, 2], X[:, 1]]
    for p in ps:
        m = bpy.data.meshes.new('m'); m.from_pydata(y(p.X).tolist(), [], p.T.tolist()); m.update(); vi = np.empty(len(m.loops), 'i4'); m.loops.foreach_get('vertex_index', vi)
        u = m.uv_layers.new(name='uv'); u.data.foreach_set('uv', p.uv[vi].ravel()); w_ = m.uv_layers.new(name='uv1'); w_.data.foreach_set('uv', (p.uv1*[1, -1] + [0, 1]).astype('f4')[vi].ravel()); u.active = True; u.active_render = True; a = m.color_attributes.new('col', 'FLOAT_COLOR', 'POINT'); a.data.foreach_set('color', p.c.ravel()); m.shade_smooth(); m.normals_split_custom_set_from_vertices(y(p.N).tolist())
        o = bpy.data.objects.new('o', m); sc.collection.objects.link(o); m.materials.append(material(p))
    w = bpy.data.worlds.new('w'); sc.world = w; w.use_nodes = True; w.node_tree.nodes['Background'].inputs[0].default_value = (1, 1, 1, 1); w.node_tree.nodes['Background'].inputs[1].default_value = .32
    if floor is not None:      # cyclorama, turned with the camera by being round
        th = np.linspace(0, 2*np.pi, 49); a = np.linspace(0, np.pi/2, 10); rad = np.r_[0, 2.2 + 1.2*np.sin(a), 3.4]; zz = np.r_[floor, floor + 1.2*(1 - np.cos(a)), 7]; V = [(r*np.cos(q), r*np.sin(q), z) for r, z in zip(rad, zz) for q in th]; F = [(49*i + j, 49*i + j + 1, 49*i + j + 50, 49*i + j + 49) for i in range(len(rad)-1) for j in range(48)]
        m = bpy.data.meshes.new('f'); m.from_pydata(V, [], F); m.shade_smooth(); o = bpy.data.objects.new('f', m); o.visible_shadow = False; sc.collection.objects.link(o); q = bpy.data.materials.new('f'); q.use_nodes = True; b = q.node_tree.nodes['Principled BSDF']; b.inputs['Base Color'].default_value = (bg, bg, bg, 1); b.inputs['Roughness'].default_value = .95; q.use_backface_culling = True; m.materials.append(q)
    return sc
def shoot(sc, views, size, samples, transparent):
    sc.render.engine = 'CYCLES'; p = bpy.context.preferences.addons['cycles'].preferences; p.compute_device_type = 'OPTIX'; p.get_devices(); V = mathutils.Vector
    for d in p.devices: d.use = d.type == 'OPTIX'
    sc.cycles.device = 'GPU'; sc.cycles.samples = samples; sc.cycles.use_denoising = True; sc.cycles.denoiser = 'OPTIX'; sc.cycles.max_bounces = 6; sc.cycles.transparent_max_bounces = 12; sc.render.film_transparent = transparent; sc.view_settings.view_transform = 'Standard'; sc.render.resolution_x, sc.render.resolution_y = size; sc.render.use_persistent_data = True
    c = bpy.data.objects.new('c', bpy.data.cameras.new('c')); sc.collection.objects.link(c); sc.camera = c; c.data.sensor_fit = 'VERTICAL'; c.data.sensor_height = 36; c.data.lens = 85; ims = []
    for v in views:
        for o in [o for o in sc.objects if o.type == 'LIGHT']: bpy.data.objects.remove(o)
        az, el = np.radians(v.get('az', 0)), np.radians(v.get('el', 3)); at = v.get('at', (0, .88, 0)); h = v.get('h', 1.95); di = V((np.sin(az)*np.cos(el), -np.cos(az)*np.cos(el), np.sin(el))); ctr = V((at[0], -at[2], at[1])); dist = 3.2; c.data.lens = 36*dist/h; c.location = ctr + di*dist; c.rotation_euler = di.to_track_quat('Z', 'Y').to_euler(); r = mathutils.Matrix.Rotation(az, 3, 'Z')
        for e, b, q in ((52, 1.1, (-1.4, -1.6, 2.2)), (9, 1.6, (2.0, -1.2, 1.2)), (22, 1.0, (.5, 1.6, 2.2))):   # softbox high left, fill, edge
            l = bpy.data.lights.new('l', 'AREA'); l.energy = e; l.size = b; o = bpy.data.objects.new('l', l); sc.collection.objects.link(o); off = r @ V(q); o.location = V((0, 0, .95)) + off; o.rotation_euler = off.to_track_quat('Z', 'Y').to_euler()
        f = os.path.join(tempfile.gettempdir(), f'garm{os.getpid()}.png'); sc.render.filepath = f; bpy.ops.render.render(write_still=True); ims.append(Image.open(f).convert('RGBA').copy()); os.remove(f)
    return ims
def sheet(ims, out):
    w, h = ims[0].size; W = Image.new('RGB', (w*len(ims), h), (236, 236, 236)); [W.paste(im, (w*i, 0), im) for i, im in enumerate(ims)]; W.save(out)
def thumb(ps, gid, size=800):
    X = np.concatenate([p.X for p in ps]); at = tuple(((X.min(0) + X.max(0))/2).tolist()); im = shoot(scene(ps), [dict(az=0, el=2, at=at, h=float(np.ptp(X, 0).max())*1.12)], (1200, 1200), 128, True)[0]; im = im.crop(im.getchannel('A').point(lambda a: 255 if a > 8 else 0).getbbox()); s = size*.9/max(im.size); im = im.resize((round(im.width*s), round(im.height*s)), Image.LANCZOS)
    T = Image.new('RGBA', (size, size), (0, 0, 0, 0)); T.paste(im, ((size - im.width)//2, (size - im.height)//2)); os.makedirs(os.path.join(A, 'thumbs'), exist_ok=True); T.save(os.path.join(A, 'thumbs', gid + '.webp'), quality=86)
if __name__ == '__main__':
    a = sys.argv[1:]
    if a[0] == 'thumb': thumb(load(a[2]), a[1])
    else:
        k = dict(views=[dict(az=x) for x in (0, 40, 90, 180)], size=(560, 1100), samples=48, floor=-.017); k.update(eval(a[2]) if len(a) > 2 else {}); sheet(shoot(scene(load(a[1]), k['floor']), k['views'], k['size'], k['samples'], k['floor'] is None), a[0])
