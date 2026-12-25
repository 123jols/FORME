"""Tileable fabric maps, all procedural (no third-party images). python fabrics.py [name...]
Writes public/assets/fabrics/<fabric>/{normal,rough,albedo}.webp. Tile sizes in metres match FABRICS in src/three/garments/materials.ts.
Albedo is neutral grey detail around white that multiplies the garment colour. Everything is periodic, so there are no seams."""
import json, os, sys
import numpy as np
from PIL import Image
from scipy.spatial import cKDTree
from scipy.ndimage import gaussian_filter
R = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', 'public', 'assets'); N = 1024
SIZE = dict(leather=.3, suede=.3, denim=.12, cotton=.1, jersey=.08, mesh=.06, fleece=.2, knit=.12, linen=.12, wool=.15, twill=.08, nylon=.08, pinstripe=.12, canvas=.1, rubber=.1)
y, x = np.mgrid[0:N, 0:N] / N; TAU = 2*np.pi
def noise(seed, lo, hi, ax=1., ay=1.):
    """Band-limited periodic noise; lo..hi are cycles per tile, ax/ay stretch it along an axis."""
    r = np.random.default_rng(seed); f = np.fft.fft2(r.normal(size=(N, N))); k = np.fft.fftfreq(N)*N; q = np.hypot(k[None]*ax, k[:, None]*ay)
    n = np.fft.ifft2(f*np.exp(-(q/hi)**4)*(1 - np.exp(-(q/lo)**4))).real; return n / n.std()
def blur(h, s): return gaussian_filter(h, s, mode='wrap')
def weave(nx, ny, shift, over, seed, wob=.12, slub=.25):
    """Warp and weft yarns. shift moves the crossing per row (1 plain, >1 twill); over = warp share on the face."""
    j = np.rint(1/1)
    wx = x*nx + wob*noise(seed, 1, 14, 1, .3)/3; wy = y*ny + wob*noise(seed+1, 1, 14, .3, 1)/3
    tw = lambda t: np.sqrt(np.clip(1 - (2*(t % 1) - 1)**2, 0, 1)); ix, iy = np.floor(wx).astype(int), np.floor(wy).astype(int); per = shift[0]
    up = ((ix*shift[1] + iy) % per) < over; tkx = 1 + slub*noise(seed+2, 2, 40, 6, .4)/3; tky = 1 + slub*noise(seed+3, 2, 40, .4, 6)/3
    h1, h2 = tw(wx)*tkx, tw(wy)*tky; ph = ((ix*shift[1] + wy) % per)/over; arch = np.sin(np.pi*np.clip(ph, 0, 1))
    return np.where(up, .55 + .45*h1*(.7 + .3*arch), .45*h2), up
def cells(n, seed, jitter=1.):
    g = int(np.sqrt(n)); r = np.random.default_rng(seed); p = (np.stack(np.meshgrid(np.arange(g), np.arange(g)), -1).reshape(-1, 2) + .5 + jitter*(r.random((g*g, 2)) - .5))/g % 1
    d, i = cKDTree(p, boxsize=1.0000001).query(np.stack([x, y], -1).reshape(-1, 2), k=2, workers=6); return (d*g).reshape(N, N, 2), i[:, 0].reshape(N, N), r.random(g*g)
def leather():
    w = .004*np.stack([noise(1, 4, 30), noise(2, 4, 30)], -1); d, i, v = cells(28000, 3); e = np.clip((d[..., 1] - d[..., 0])*1.7, 0, 1); h = np.sqrt(e)*(.75 + .35*v[i]); d2, _, _ = cells(1500, 4); crease = np.exp(-((d2[..., 1] - d2[..., 0])/.05)**2)
    h = blur(h, 1.0) - .22*blur(crease, 1.5) + .02*noise(5, 2, 10); return h, .40 + .16*(1 - np.clip(h, 0, 1)) + .025*noise(6, 2, 12), .93 + .05*blur(np.clip(h, 0, 1), 1), 1.7
def suede(): n = noise(1, 30, 300); return n*.25 + .3*noise(2, 3, 20), .97 + 0*n, .95 + .02*n, 1.2
def denim():
    h, up = weave(192, 144, (3, 1), 2, 1, slub=.55); s = noise(9, 6, 60, .25, 8); h = h + .10*s; return h, .93 - .05*up, np.where(up, .84, 1.06) + .045*s + .03*noise(11, 60, 400), 2.4
def cotton(): h, up = weave(200, 200, (2, 1), 1, 1, slub=.2); return h, .95 + 0*h, .955 + .05*h, 1.0
def jersey():
    nx, ny = 112, 160; u = x*nx + .10*noise(1, 2, 16)/2; v = y*ny + .10*noise(2, 2, 16)/2; a = np.abs((u % 1) - .5); lg = np.sin(TAU*(v - 1.1*a)); h = np.sqrt(np.clip(1 - (4*a - 1)**2, 0, 1))*(.72 + .28*lg)
    return blur(h, .5) + .05*noise(3, 40, 300), .96 + 0*h, .955 + .045*h, 1.3
def mesh():
    """Sports mesh: a close knit with rows of small round holes, every second row set over by half."""
    n = 24; v = y*n; u = x*n + .5*(np.floor(v) % 2); d = np.hypot((u % 1) - .5, ((v % 1) - .5)); hole = 1/(1 + np.exp((d - .23)/.035)); r = np.sin(TAU*(x*n*4))*.12 + np.sin(TAU*(y*n*4))*.08
    return (1 - hole)*(1 + r) + .03*noise(3, 60, 300), .66 + .2*hole, 1 - .62*hole + .02*r, 3.0
def fleece():
    h, _, _, _ = jersey(); f = noise(5, 40, 400, 1, .6); return blur(h, 1.5)*.5 + .22*f + .3*noise(6, 6, 40), .98 + 0*h, .93 + .035*f + .04*noise(8, 14, 60), 1.3
def knit():
    nx, ny = 30, 44; u = x*nx; v = y*ny; a = np.abs((u % 1) - .5); lg = (v - 1.0*a*2) % 1; h = np.sqrt(np.clip(1 - (4*a - 1)**2, 0, 1))*np.sqrt(np.clip(1 - (2*lg - 1)**2, 0, 1))**.6; f = noise(3, 60, 400)
    return blur(h, 1.2) + .05*f, .97 + 0*h, .84 + .14*blur(h, 1.5) + .02*f, 3.2
def linen():
    h, up = weave(108, 108, (2, 1), 1, 1, wob=.3, slub=.95); s = noise(5, 1, 60, 9, .2) + noise(6, 1, 60, .2, 9); return h + .10*s, .92 + 0*h, .93 + .055*h + .028*s, 2.2
def wool(): h, up = weave(150, 150, (4, 1), 2, 1, slub=.4); f = noise(5, 50, 400); return blur(h, 1.2) + .12*f, .97 + 0*h, .92 + .05*h + .03*f + .03*noise(6, 3, 30), 1.4
def twill(): h, up = weave(168, 126, (3, 1), 2, 1, slub=.2); return h, .92 + 0*h, .94 + .05*h, 1.4
def nylon(): h, up = weave(240, 240, (2, 1), 1, 1, wob=.03, slub=.08); return h, .78 + .1*(1-h), .97 + .03*h, .7
def pinstripe():
    h, up = weave(192, 144, (3, 1), 2, 1, slub=.4); s = np.zeros((N, N)); c = (x*8) % 1; s = np.exp(-((c - .5)/.045)**2)*(.75 + .25*np.sign(np.sin(TAU*y*72))); s *= .8 + .2*noise(4, 4, 60)/2
    a = .60 + .06*h; return h, .95 + 0*h, a, 1.8, np.clip(s, 0, 1)
def canvas(): h, up = weave(80, 80, (2, 1), 1, 1, slub=.3); return h, .94 + 0*h, .93 + .06*h, 2.0
def rubber(): n = noise(1, 100, 420); return .2*n, .86 + .03*n, .985 + .01*n, .5
def save(name):
    r = globals()[name](); h, rough, alb, k = r[:4]; gx = (np.roll(h, -1, 1) - np.roll(h, 1, 1))*k*.8; gy = (np.roll(h, -1, 0) - np.roll(h, 1, 0))*k*.8     # +y is up in the map, rows run down
    n = np.stack([-gx, gy, np.ones_like(h)], -1); n /= np.linalg.norm(n, axis=-1, keepdims=True); d = os.path.join(R, 'fabrics', name); os.makedirs(d, exist_ok=True)
    im = lambda a: Image.fromarray(np.clip(a*255 + .5, 0, 255).astype('u1')); im(n*.5 + .5).save(os.path.join(d, 'normal.webp'), quality=88, method=6)
    im(np.repeat(np.clip(rough, 0, 1)[..., None], 3, -1)).save(os.path.join(d, 'rough.webp'), quality=70, method=6)
    alb = alb/(1 + (blur(alb, 90)/alb.mean() - 1)); a = np.clip(alb/np.percentile(alb, 97), 0, 1); a = np.repeat(a[..., None], 3, -1)
    if len(r) > 4: a = a*(1 - r[4][..., None]) + r[4][..., None]
    im(a).save(os.path.join(d, 'albedo.webp'), quality=82, method=6); print(name, sum(os.path.getsize(os.path.join(d, f)) for f in os.listdir(d))//1024, 'KB', flush=True)
if __name__ == '__main__':
    for n in sys.argv[1:] or SIZE: save(n)
    p = os.path.join(R, 'LICENSES.json'); L = json.load(open(p, encoding='utf8')) if os.path.exists(p) else {}
    if isinstance(L, dict): L.setdefault('files', {}); L['files']['fabrics/*'] = dict(source='pipeline/src/fabrics.py', license='Original work, generated by this project'); json.dump(L, open(p, 'w', encoding='utf8'), indent=1)
