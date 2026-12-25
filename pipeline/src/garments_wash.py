"""A denim wash painted over the photo layout of a garment: red fades towards the pale colour, green darkens. Read by materials.ts (`look.wash`)."""
import os
import numpy as np
from PIL import Image, ImageDraw
from scipy.ndimage import distance_transform_edt as edt, gaussian_filter as gf
import garments_finish as F
N = 1024
def raster(ring):
    """Pixels inside a ring given in 0..1."""
    im = Image.new('L', (N*2, N*2)); ImageDraw.Draw(im).polygon([tuple(q) for q in np.asarray(ring)*N*2], fill=255); return np.asarray(im.resize((N, N), Image.BOX)) > 127
def field(seed, sx, sy):
    r = np.random.default_rng(seed).normal(size=(N, N)); a = gf(r, (sy, sx), mode='wrap'); return a/a.std()
def trousers(layout, gid, p, strength=1.):
    """Whiskers, thigh and knee fade, rubbed seams and hem, honeycombs behind the knee. Every leg gets its own."""
    y, x = np.mgrid[0:N, 0:N]; q = np.stack([(x + .5)/N, (y + .5)/N], -1); R = np.zeros((N, N)); D = np.zeros((N, N)); m = N/layout.side; g = lambda a, s: np.exp(-(a/s)**2)
    streak, cloud, grain = field(1, 1.1, 26), field(2, 22, 30), field(3, .9, .9); mid = p['hip']*.5 - .012
    for k, name in enumerate(('frontL', 'frontR', 'backL', 'backR')):
        on = raster(layout.uv(name, layout.shape[name])); ox, oy = layout.at[name]; u, v = np.abs(q[..., 0]*layout.side - ox), oy - q[..., 1]*layout.side; front = name.startswith('front'); r = np.random.default_rng(20 + k); d = edt(on)/m; f = np.zeros((N, N)); dk = np.zeros((N, N))
        if front:
            c = mid + r.uniform(-.006, .006); f += (.62*g(u - c - .010*np.sin(v*9 + k), .050)*g(v - .640, .150) + .42*g(u - c, .044)*g(v - .465, .085) + .16*g(v - .22, .12)*g(u - c, .05))*(1 + .10*streak + .16*cloud)
            for i in range(7):      # whiskers bend from the crotch up to the hip
                y0 = .800 + .0205*i + r.uniform(-.004, .004); sl = -.05 + .075*i + r.uniform(-.03, .03); a, b = r.uniform(.012, .035), r.uniform(.150, .225); yy = y0 + sl*(u - .03) - 1.1*(u - .11)**2 + .0016*np.sin(u*70 + i*2); w = np.clip((u - a)/.03, 0, 1)*np.clip((b - u)/.05, 0, 1); h = r.uniform(.24, .42)*(1 + .25*cloud); f += w*h*g(v - yy, r.uniform(.0030, .0046)); dk += .30*w*h*g(v - yy + .0075, .0045)
        else:
            f += (.40*g(u - mid - .01, .060)*g(v - .845, .070) + .20*g(u - mid, .055)*g(v - .60, .16))*(1 + .12*streak + .15*cloud)
            for i in range(5): y0 = .435 + .021*i; f += .20*(1 + .3*cloud)*g(v - (y0 + (.10 if i % 2 else -.12)*(u - mid)), .0040)*g(u - mid, .050); dk += .05*g(v - y0 - .009, .005)*g(u - mid, .045)
        rope = .5 + .5*np.sin((u*.6 + v)*2*np.pi/.0105 + 1.2*cloud); f += .34*g(d - .0040, .0028)*(.35 + .65*rope); dk += .22*g(d, .0016) + .10*g(d - .0105, .004)*(1 - rope)      # rubbed ridges along the seams
        hem = v - p['hemy']; f += .30*g(hem - .006, .005)*(.4 + .6*rope); dk += .10*g(hem - .05, .05) + .06*np.clip((v - .93)/.05, 0, 1); f += .03*streak + .035*grain + .05*cloud
        near = edt(~on); out = near < 14; j = edt(~on, return_distances=False, return_indices=True); R[out] = f[j[0][out], j[1][out]]; D[out] = dk[j[0][out], j[1][out]]
    im = np.zeros((N, N, 3), 'u1'); im[..., 0] = np.clip(R*strength, 0, 1)*255; im[..., 1] = np.clip(D*strength, 0, 1)*255; Image.fromarray(im).save(os.path.join(F.ASSETS, 'garments', gid + '.wash.webp'), quality=82, method=6); return f'{gid}.wash.webp'
def seams(layout, gid, lines=(), strength=1., fade=.30):
    """A garment-dyed wash for shirts and jackets: every edge rubbed pale, a little unevenness over the cloth. lines: (island, points in island metres) of placket, pocket and yoke."""
    y, x = np.mgrid[0:N, 0:N]; R = np.zeros((N, N)); D = np.zeros((N, N)); m = N/layout.side; g = lambda a, s: np.exp(-(a/s)**2); cloud, streak, grain = field(5, 16, 20), field(6, 1.1, 14), field(7, .9, .9); rope = .5 + .5*np.sin((x + y)/m*2*np.pi/.0125 + 1.4*cloud)
    for name, ring in layout.shape.items():
        on = raster(layout.uv(name, ring)); d = edt(on)/m; im = Image.new('L', (N*2, N*2), 255); dr = ImageDraw.Draw(im); [dr.line([tuple(q) for q in layout.uv(name, l)*N*2], fill=0, width=2) for n, l in lines if n == name]; e = edt(np.asarray(im.resize((N, N), Image.BOX)) > 200)/m
        f = fade*(g(d - .0045, .0040) + g(e - .0035, .0035))*(.35 + .65*rope)*(1 + .3*cloud) + .055*cloud + .035*streak + .03*grain + .05; k = .16*(g(d, .0016) + g(e, .0014)) + .06*g(np.minimum(d, e) - .013, .005)*(1 - rope); near = edt(~on); out = near < 14; j = edt(~on, return_distances=False, return_indices=True); R[out] = f[j[0][out], j[1][out]]; D[out] = k[j[0][out], j[1][out]]
    im = np.zeros((N, N, 3), 'u1'); im[..., 0] = np.clip(R*strength, 0, 1)*255; im[..., 1] = np.clip(D*strength, 0, 1)*255; Image.fromarray(im).save(os.path.join(F.ASSETS, 'garments', gid + '.wash.webp'), quality=82, method=6); return f'{gid}.wash.webp'
