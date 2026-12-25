"""Shoes. python goods_shoes.py <id>[+draft] ...   +draft only draws a CPU preview. Then goods_render.py for Cycles and the thumbnail."""
import os, sys
import numpy as np
import garments_core as C, garments_catalog as K, goods_core as G, goods_view as W
from goods_last import *
from goods_views import GOODS
FOOT = ('foot_l', 'ball_l', 'foot_r', 'ball_r')
SUEDE = dict(fabric='suede', tint=.60)
DARK = .045                     # vertex tint of the contrast leather on a white shoe

def fan(c, r, y, n=14): th = np.linspace(0, 2 * np.pi, n, endpoint=False); return np.concatenate([[[c[0], y, c[1]]], np.c_[c[0] + r * np.cos(th), 0 * th + y, c[1] + r * np.sin(th)]]), np.array([[0, i + 1, (i + 1) % n + 1] for i in range(n)])
def eye_u(L, zs, t):
    """u of the eyelets at lengths zs (toe first) on the line t, outside and inside"""
    a = np.linspace(.22, .47, 200); b = np.linspace(.77, .51, 200); za, zb = L(a, np.full(200, t))[0][:, 2], L(b, np.full(200, t))[0][:, 2]; return np.interp(zs, za, a), np.interp(zs, zb, b)
def tstrip(us, t0, t1, nb):
    f = np.array([rows(nb, t0, b) for b in np.broadcast_to(t1, us.shape)]); return us[:, None], f

def vent(k, c, r=.0011, look=None):
    """Punched hole straight below c on the outer leather"""
    import trimesh
    from trimesh.ray.ray_pyembree import RayMeshIntersector
    s = [p for p in k.parts if p.name == 'shell'][0]; h, _, t = RayMeshIntersector(trimesh.Trimesh(s.X, s.T, process=False)).intersects_location([c], [[0, -1., 0]], multiple_hits=False); n = norm(np.cross(s.X[s.T[t[0], 1]] - s.X[s.T[t[0], 0]], s.X[s.T[t[0], 2]] - s.X[s.T[t[0], 0]])); n = n * np.sign(n[1]); k.disc('main', h[0] + n * .00015, n, r, 8, col=.10, ao=False, carrier=False, name='label', look=look)

def retro():
    L = Last(); k = Kit(CX); lin = np.linspace; u5 = L.u(.057); col = lambda u: smooth(.27, .20, np.minimum(u % 1, 1 - u % 1))          # 1 around the collar, 0 along the lacing
    pad = lambda u: .0022 + .0048 * col(u)
    puff = lambda u, t: .0022 * col(u) * np.sin(np.pi * smooth(.70, 1.02, t)) ** 1.0
    L.puff = puff; upper(k, L, pad)
    for sx in (1, -1):
        U = lambda z: L.u(z, sx)
        # saddle: one waisted band of dark leather
        s = lin(0, 1, 9)[None]; tt = rows(9, .04, .86)[None]; f = lin(0, 1, 5)[:, None]; w = .0135 + .009 * (2 * s - 1) ** 2; zc = .078 - .020 * s; panel(k, L, 'main', U(zc + (f - .5) * 2 * w), tt, off=.0012, stitch=('a0', 'a1'), inset=(.0018, .0040), col=DARK, scol=2.)
    # heel counter, one piece around the back
    h0, h1 = L.u(.036, -1) - 1, L.u(.034, 1); q = lin(0, 1, 34); a = 1 - np.abs(2 * q - 1); panel(k, L, 'suede', *tstrip(h0 + (h1 - h0) * q, .03, .07 + .50 * smooth(0, .62, a) ** 1.1, 6), look=SUEDE, stitch=('b1',), inset=(.0020,))
    # mudguard: wraps the toe, higher over the big toe
    q = lin(0, 1, 44); u0, u1 = L.u(.128, 1), L.u(.116, -1); a = 1 - np.abs(2 * q - 1); panel(k, L, 'suede', *tstrip(u0 + (u1 - u0) * q, .03, .06 + .47 * np.sin(np.pi / 2 * a ** .75) ** 1.25, 8), look=SUEDE, stitch=('b1',), inset=(.0020, .0043))
    # eyestay: a U around the throat
    e0, e1 = L.u(.030, 1), L.u(.018, -1); us = lin(.232, .755, 58); a = np.abs(us - .4875) / .26; panel(k, L, 'main', *strip(us, .74 + .06 * np.clip(a, 0, 1) ** 3 - .04 * (1 - np.clip(a, 0, 1)) ** 2, .992, 5), off=.0026, base=-.0004, stitch=('b0', 'a0', 'a1'), inset=(.0020,))
    line(k, L, us[2:-2], np.full(54, .975), off=.0027)
    # heel tab and collar seam
    q = lin(-.068, .068, 20); panel(k, L, 'main', *strip(q, .52 + 60 * q ** 2 * .6, .985, 6), off=.0026, stitch=('b0', 'a0', 'a1'), col=DARK, scol=2.)
    for r in ((lin(.075, .225, 22)), (lin(-.075, -.235, 22))): P, N = L(r, np.full(22, .735), .0004); k.seam(P, N)
    zs = lin(.1300, .0745, 6); ul, um = eye_u(L, zs, .885)
    tg = tongue(k, [(.045, .148, -.002), (.0550, .122, -.002), (.0705, .092, -.002), (.0885, .0650, -.002), (.1050, .0545, -.001), (.1165, .0500, 0)], [.012, .017, .024, .029, .031, .0305], [.003, .004, .0055, .0075, .0085, .0080])
    eyelets(k, L, ul, .885, .0027); eyelets(k, L, um, .885, .0027); laces(k, L, ul, um, tg, t=.885)
    # tongue label
    g = lin(-.0125, .0125, 7); h = lin(.74, .85, 5); P, N = tg(np.repeat(h[:, None], 7, 1), np.repeat(g[None], 5, 0), .0007); oriented(k, 'main', P, N, col=DARK, name='label', carrier=False)
    for i in (0, -1): k.seam(P[i] + (P[1 if i == 0 else -2] - P[i]) * .12, N[i], col=2.)
    # sole
    yg = -.017; toe = lambda z: smooth(.150, .214, z)
    def prof(u, z):
        f = toe(z); top = .0078 - .0014 * smooth(-.03, .06, z) + .0050 * f; rb = np.where((f > .5), .00045 * (np.arange(len(u)) % 2), 0)
        return [(.0012, top - .0012), (.0020, top), (.0036, top), (.0044, top - .0007), (.0046, top - .0040), (.0039, top - .0046), (.0044, top - .0052), (.0054 + rb, -.0040 + .003 * f), (.0050 + rb - .002 * f, yg + .0042 + .0035 * f), (.0034 - .005 * f, yg + .0014 + .0018 * f), (.0008 - .008 * f, yg + .0004 + .0006 * f)]
    gum = dict(fabric='rubber', hex='#8b8478'); c = np.array([1, 1, 1, 1, 1, .55, .8, .8, .78, .7, .6]); web = cup(k, L, prof, yg + .0022, look=gum, cols=c)
    P0, N0 = L.edge(lin(0, 1, 150)); z = P0[:, 1]; top = .0078 - .0014 * smooth(-.03, .06, z) + .0050 * toe(z); q = P0 + N0 * .0046; k.seam(np.c_[q[:, 0], top - .0024, q[:, 1]], np.c_[N0[:, 0], 0 * z, N0[:, 1]], col=1.5, w=.0010)
    inset = web + (np.array([0, .08]) - web) * .02; gr = dict(look=gum, col=.55); rings(k, (.001, .128), np.arange(.006, .036, .0085), .0050, yg + .0022, yg, **gr); k.add('sole', *fan(np.array([.001, .128]), .0035, yg), None, .55, gum, name='tread')
    T = bars(0, .0098, .0052, (-.06, -.07, .06, .082), zig=.0055, wave=.0160) + bars(0, .0098, .0052, (-.06, .174, .06, .23), zig=.0055, wave=.0160); lugs(k, inset, T, yg + .0022, yg, **gr)
    for z in (.1755, .1825, .1895):                      # vent holes on the vamp
        for x in lin(-.0135, .0095, 4): c = np.array([x - .0015 + .0035 * (z > .178) * (z < .185), .10, z]); vent(k, c)
    cull(k); k.warp(toe_spring(.0095)); return k

def shaped(dt=0., dy=0., out=0., keys=LOW):
    """The low last with a fuller toe (dy at the front) and more volume at the sides"""
    r = []
    for i, k in enumerate(keys): f = float(smooth(5, 8.5, min(i, 19.5 - i))); r.append((np.array(k[0]) + [0, dt * f, 0],) + tuple((a, o + out, y + dy * f * w) for (a, o, y), w in zip(k[1:], (.6, 1., .8))))
    return r
def collar(L, amount=.0022, t0=.70):
    col = lambda u: smooth(.27, .20, np.minimum(u % 1, 1 - u % 1)); L.puff = lambda u, t: amount * col(u) * np.sin(np.pi * smooth(t0, 1.02, t)); return col

def court():
    """Chunky all-white court shoe: rounded toe box with vents, wing-shaped toe guard, swept quarter panel, thick cup sole."""
    L = Last(shaped(.004, .0055, .0010)); k = Kit(CX); lin = np.linspace; col = collar(L, .0032, .66); upper(k, L, lambda u: .0024 + .0062 * col(u))
    for sx in (1, -1):
        U = lambda z: L.u(z, sx)
        z = lin(-.028, .150, 26); f = (z + .028) / .178; panel(k, L, 'main', *tstrip(U(z), .03, .30 + .30 * np.exp(-((f - .42) / .20) ** 2) - .06 * f, 6), off=.0013, stitch=('b1',), inset=(.0020, .0042))      # quarter panel
    q = lin(0, 1, 46); u0, u1 = L.u(.092, 1), L.u(.086, -1); a = 1 - np.abs(2 * q - 1); panel(k, L, 'main', *tstrip(u0 + (u1 - u0) * q, .03, .05 + .37 * np.sin(np.pi / 2 * a ** 1.15) ** .9, 7), off=.0021, stitch=('b1',), inset=(.0020, .0042))
    h0, h1 = L.u(.030, -1) - 1, L.u(.030, 1); q = lin(0, 1, 34); a = 1 - np.abs(2 * q - 1); panel(k, L, 'main', *tstrip(h0 + (h1 - h0) * q, .03, .10 + .50 * smooth(0, .55, a), 6), off=.0027, stitch=('b1',), inset=(.0020,))
    us = lin(.212, .775, 60); a = np.clip(np.abs(us - .4935) / .28, 0, 1); panel(k, L, 'main', *strip(us, .70 - .14 * smooth(.35, .95, a) + .02 * (1 - a), .992, 6), off=.0032, stitch=('b0', 'a0', 'a1'), inset=(.0020, .0042)); line(k, L, us[2:-2], np.full(56, .972), off=.0033)
    q = lin(-.072, .072, 20); panel(k, L, 'main', *strip(q, .56 + 26 * q ** 2, .985, 6), off=.0040, stitch=('b0', 'a0', 'a1'))
    for r in (lin(.080, .205, 20), lin(-.080, -.215, 20)): P, N = L(r, np.full(20, .70), .0002); k.seam(P, N)
    zs = lin(.1300, .0735, 7); ul, um = eye_u(L, zs, .885); tg = tongue(k, [(.048, .150, -.002), (.0590, .122, -.002), (.0750, .092, -.002), (.0930, .0660, -.002), (.1090, .0560, -.001), (.1175, .0520, 0)], [.013, .018, .025, .031, .033, .032], [.004, .005, .0075, .0105, .012, .011])
    eyelets(k, L, ul, .885, .0033); eyelets(k, L, um, .885, .0033); laces(k, L, ul, um, tg, t=.885, off=.0036, w=.0036, flat=.27)
    h = lin(.73, .84, 5); g = lin(-.014, .014, 7); P, N = tg(np.repeat(h[:, None], 7, 1), np.repeat(g[None], 5, 0), .0009); sheet(k, 'main', P, N, off=.0009, stitch=('a0', 'a1', 'b0', 'b1'), inset=(.0015,), name='label', col=.94)
    for i, z in enumerate((.1660, .1735, .1810, .1885)):
        for x in (lin(-.018, .013, 5) if i % 2 == 0 else lin(-.014, .009, 4)): vent(k, np.array([x - .003 * i * .5, .12, z]), .0012)
    yg = -.024; toe = lambda z: smooth(.150, .214, z); top = lambda z: .0075 - .0015 * smooth(-.03, .06, z) + .0030 * toe(z)
    def prof(u, z):
        f = toe(z); t = top(z); e = np.maximum(f, smooth(-.025, -.045, z)); r = .0006 * (np.arange(len(u)) % 2) * (e > .35)
        return [(.0014, t - .0012), (.0024, t), (.0046, t), (.0054, t - .0008), (.0057, t - .0056), (.0048, t - .0062), (.0054, t - .0068), (.0066 + r, -.0060), (.0068 + r, -.0125 + .001 * f), (.0068, yg + .0052 + .0035 * f), (.0052 - .004 * f, yg + .0018 + .0018 * f), (.0020 - .007 * f, yg + .0004 + .0006 * f)]
    white = dict(fabric='rubber', hex='#efede7'); web = cup(k, L, prof, yg + .0026, look=white, nu=168, cols=np.array([1, 1, 1, 1, 1, .72, .95, 1, 1, .98, .95, .92]))
    P0, N0 = L.edge(lin(0, 1, 150)); z = P0[:, 1]; q = P0 + N0 * .0056; k.seam(np.c_[q[:, 0], top(z) - .0030, q[:, 1]], np.c_[N0[:, 0], 0 * z, N0[:, 1]], col=1.15, w=.0011)
    inset = web + (np.array([0, .08]) - web) * .015; gr = dict(look=white, col=.90); rings(k, (.001, .130), np.arange(.007, .037, .0095), .0052, yg + .0026, yg, **gr); k.add('sole', *fan(np.array([.001, .130]), .0040, yg), None, .9, white, name='tread')
    lugs(k, inset, bars(.5, .0100, .0062, (-.07, -.08, .07, .082)) + bars(-.5, .0100, .0062, (-.07, .176, .07, .24)), yg + .0026, yg, **gr); cull(k); k.warp(toe_spring(.0080)); return k

def tech():
    """Technical runner: mesh upper, bonded overlays, sculpted foam midsole, lugged rubber."""
    L = Last(shaped(.003, .004, .0004)); k = Kit(CX); lin = np.linspace; col = collar(L, .0034, .62); mesh = dict(fabric='nylon', rough=.8); film = dict(fabric='rubber', tint=.42, rough=.55)
    upper(k, L, lambda u: .0020 + .0070 * col(u), look=mesh, llook=mesh, lcol=.5)
    q = lin(0, 1, 46); u0, u1 = L.u(.108, 1), L.u(.100, -1); a = 1 - np.abs(2 * q - 1); panel(k, L, 'accent', *tstrip(u0 + (u1 - u0) * q, .03, .05 + .30 * np.sin(np.pi / 2 * a ** .9), 6), off=.0009, look=film)
    h0, h1 = L.u(.040, -1) - 1, L.u(.044, 1); q = lin(0, 1, 36); a = 1 - np.abs(2 * q - 1); panel(k, L, 'accent', *tstrip(h0 + (h1 - h0) * q, .03, .06 + .46 * smooth(0, .8, a) ** 1.4, 6), off=.0016, look=film)
    for sx in (1, -1):                                                 # one flared lacing wing and a heel cradle
        U = lambda z: L.u(z, sx)
        s = lin(0, 1, 10)[None]; f = lin(-1, 1, 9)[:, None]; za = .100 - .012 * s ** 1.5; panel(k, L, 'accent', U(za + f * (.030 - .020 * smooth(0, .75, s))), rows(10, .04, .80)[None], off=.0010, look=film)
        z = lin(-.020, .052, 14); f = (z + .020) / .072; panel(k, L, 'accent', *tstrip(U(z), .03, .16 + .54 * f ** 1.6, 6), off=.0013, look=film)
    us = lin(.232, .755, 54); panel(k, L, 'accent', *strip(us, .80, .992, 4), off=.0020, look=film)
    zs = lin(.1270, .0745, 6); ul, um = eye_u(L, zs, .90); tg = tongue(k, [(.046, .150, -.002), (.0565, .122, -.002), (.0720, .092, -.002), (.0900, .0650, -.002), (.1060, .0550, -.001), (.1175, .0520, 0)], [.012, .017, .024, .029, .030, .028], [.003, .004, .0055, .0075, .0080, .0070], look=mesh)
    eyelets(k, L, ul, .90, .0021, look=mesh); [vent(k, np.array([x, .12, z]), .0008, look=mesh) for i, z in enumerate(lin(.158, .198, 7)) for x in np.arange(-.026 + .0035 * (i % 2), .020, .0070) if ((x + .004) / .024) ** 2 + ((z - .165) / .040) ** 2 < 1]; eyelets(k, L, um, .90, .0021, look=mesh); laces(k, L, ul, um, tg, t=.90, off=.0024, w=.0026, flat=.42, look=dict(fabric='canvas', tint=.55))
    # heel pull loop
    s = lin(0, np.pi, 15); k.tube('lace', np.c_[0 * s - .0002, .0600 + .036 * np.sin(s) ** .8, -.0565 + .0010 * (s / np.pi) + .0035 * np.sin(s) ** 2 * 0 - .0012 * np.cos(s)], .0048, 6, .22, up=np.c_[0 * s, .017 * np.sin(s), -.0035 * np.cos(s) * 5], look=dict(fabric='canvas', tint=.55), carrier=False)
    yg = -.027; toe = lambda z: smooth(.140, .214, z); wave = lambda z: .0045 * np.sin((z + .04) * 2 * np.pi / .125); top = lambda z: .0100 - .0035 * smooth(-.02, .07, z) + .0065 * toe(z) + .0045 * smooth(-.02, -.055, z)
    def prof(u, z):
        f = toe(z); t = top(z); h = smooth(.0, -.055, z); g = -.0085 + wave(z) * (1 - f); r = 0
        return [(.0010, t - .0010), (.0018, t), (.0034, t - .0002), (.0050 + .002 * h, t - .0022), (.0066 + .004 * h, g + .0040), (.0046 + .004 * h, g), (.0072 + .005 * h + r, g - .0050), (.0086 + .006 * h + r, yg + .0088 + .004 * f), (.0076 + .005 * h - .002 * f, yg + .0060 + .0045 * f), (.0080 + .005 * h - .002 * f, yg + .0056 + .0045 * f), (.0070 + .004 * h - .005 * f, yg + .0028 + .003 * f), (.0040 + .002 * h - .010 * f, yg + .0022 + .0012 * f)]
    foam = dict(fabric='rubber', hex='#d3d1cb'); dark = .06; web = cup(k, L, prof, yg + .0036, look=foam, nu=150, cols=np.array([1, 1, 1, 1, 1, .70, .95, .95, .9, dark, dark, dark]), deg=50)
    inset = web + (np.array([0, .08]) - web) * .005; T = [t for t in bars(np.pi / 2, .0150, .0098, (-.08, -.09, .08, .25)) for t in [clip(t, c) for c in (np.array([[-.1, z], [.1, z], [.1, z + .0088], [-.1, z + .0088]]) for z in np.arange(-.075, .24, .0125)) ] if t is not None]
    T = [t + [0, .0045 * (round(t[:, 0].mean() / .015) % 2)] for t in T]; lugs(k, inset, T, yg + .0036, yg, look=foam, col=dark * 1.2, taper=.0010); cull(k); k.warp(toe_spring(.0130, .09)); return k

SLIP = [((0, .0660, -.0515), (0, .006, .019), (.2, .008, .040), (.9, -.002, .054)), ((.019, .0640, -.0445), (0, .006, .019), (.3, .007, .038), (.95, -.001, .052)), ((.0318, .0570, -.022), (0, .005, .017), (0, .006, .034), (1, 0, .047)),
        ((.0350, .0510, .006), (0, .005, .015), (0, .006, .030), (1, .002, .042)), ((.0345, .0535, .030), (0, .005, .015), (0, .006, .031), (.8, .003, .044)), ((.0300, .0630, .0475), (0, .005, .016), (.05, .006, .033), (.7, .004, .050)),
        ((.0230, .0745, .0595), (0, .005, .017), (.10, .005, .036), (.62, .003, .056)), ((.0150, .0820, .0665), (0, .005, .018), (.12, .003, .038), (.58, .001, .054)), ((.0080, .0850, .0695), (0, .004, .020), (.12, .002, .038), (.52, 0, .049)),
        ((.0020, .0860, .0705), (0, .003, .022), (.10, .002, .038), (.50, 0, .047)), ((-.0030, .0860, .0705), (0, .003, .022), (.10, .002, .038), (.50, 0, .047)), ((-.0085, .0850, .0695), (0, .004, .021), (.12, .002, .038), (.52, 0, .049)),
        ((-.0155, .0820, .0665), (0, .004, .019), (.12, .003, .039), (.56, .001, .054)), ((-.0225, .0745, .0595), (0, .004, .018), (.10, .004, .039), (.60, .002, .057)), ((-.0275, .0640, .0480), (0, .004, .017), (.08, .004, .037), (.65, .003, .052)),
        ((-.0305, .0550, .0315), (0, .003, .016), (.05, .004, .034), (.8, .002, .045)), ((-.0318, .0515, .012), (0, .003, .015), (0, .004, .031), (1, .002, .042)), ((-.0320, .0530, -.004), (0, .004, .015), (0, .005, .031), (1, .001, .043)),
        ((-.0305, .0575, -.022), (0, .005, .017), (0, .006, .034), (1, 0, .047)), ((-.018, .0640, -.0445), (0, .006, .019), (.3, .007, .038), (.95, -.001, .052))]
def welted(k, L, thick, look, ext=.0052, cols=(1, 1, 1, .9, .9, .8, .8)):
    """Leather or rubber sole edge standing out from the upper, with welt stitches on top. Returns its outline."""
    p = lambda u, z: [(.0008, .0052), (.0016, .0040), (ext - .0010, .0036), (ext, .0026), (ext, -.0008), (ext - .0010, -.0014), (ext, -.0020), (ext, -thick + .0012), (ext - .0010, -thick)]
    cup(k, L, p, -thick, look=look, cols=np.array([.8, .7, 1, 1, .9, .45, .9, .85, .8]), deg=40); o, n = L.edge(np.linspace(0, 1, 170)); q = o + n * (ext * .5 + .0010); k.seam(np.c_[q[:, 0], 0 * q[:, 0] + .0041, q[:, 1]], np.tile([0, 1., 0], (170, 1)), w=.0011, h=.0005, col=1.); o, n = L.edge(edge_u(150)); return o + n * (ext - .0008)

def loafer():
    """Penny loafer on a lugged rubber sole: hand-sewn apron, saddle strap, low topline."""
    L = Last(SLIP); k = Kit(CX, .40); lin = np.linspace; upper(k, L, lambda u: .0026 + 0 * u); shell = k.parts[0]; shine = None
    # apron with a gathered moccasin seam
    us = lin(.262, .728, 60); a = np.clip(np.abs(us - .495) / .233, 0, 1); ts = .47 + .02 * np.cos(a * np.pi) + .20 * a ** 3; g = lin(0, 1, 120); te = np.array([g[max(int(np.searchsorted(-L.raw(np.full(120, u), g)[:, 2], -.086)) - 1, 0)] for u in us]); m = te > ts + .02; us, ts, te = us[m], ts[m], te[m]; panel(k, L, 'main', *strip(us, ts, te, 7), off=.0020)
    un = lin(.264, .726, 90); an = np.clip(np.abs(un - .495) / .233, 0, 1); tn = .47 + .02 * np.cos(an * np.pi) + .20 * an ** 3; P, N = L(un, tn - .004, .0012); k.tube('main', P, .0017 + .0002 * (np.arange(90) % 2), 6, up=N, col=.92, name='label', carrier=False)
    for i in range(2, 88, 2): tg = norm(P[i+1] - P[i-1]); d = np.cross(N[i], tg); k.tube('stitch', np.stack([P[i] + d * .0030 - N[i] * .0006, P[i] + N[i] * .0019, P[i] - d * .0030 + N[i] * .0006]), .00038, 4, up=N[i] + tg * .01, col=.8, ao=False, carrier=False, name='seam'); k.parts[-1].uv[:] = 0
    # strap over the instep
    ph = lin(-1.62, 1.62, 40)[:, None]; g = lin(-1, 1, 7)[None]; w = .0125 + .0050 * np.abs(ph / 1.62) ** 2.5; zc = .0890 + .004 * np.cos(ph * .97); P, N = around(shell, zc + g * w, ph, .0030, y=.034); sheet(k, 'main', P, N, off=.0030, base=-.0004, soft=.0009, stitch=('b0', 'b1'), inset=(.0020,))
    s = lin(-1, 1, 15); up_ = lin(-1, 1, 3); ph = s[:, None] * .36; zz = zc[20] + .0030 * (1 - np.abs(s[:, None]) ** 1.5) * up_[None] ; Q, M = around(shell, zz, np.broadcast_to(ph, zz.shape), .0032, y=.034); oriented(k, 'main', Q, M, col=.06, name='label', ao=False, carrier=False)
    for sg in (1, -1): k.tube('main', *[around(shell, zc[20] + sg * .0033 * (1 - np.abs(s) ** 1.5), s * .37, .0031, y=.034)[0]], .0006, 5, name='label', carrier=False)
    # back strip and topline seam
    q = lin(-.030, .030, 9); panel(k, L, 'main', *strip(q, .03, .985, 8), off=.0012, stitch=('a0', 'a1'), inset=(.0016,)); us = np.r_[lin(.045, .300, 34)]; line(k, L, us, np.full(34, .945)); line(k, L, 1 - us, np.full(34, .945))
    rub = dict(fabric='rubber', hex='#26231f'); O = welted(k, L, .0110, rub); y0 = -.0108; yg = -.0265; dr = .0085
    heel = resample(cut(O, -.09, .010), 56); front = resample(cut(O, .066, .30), 80); slab(k, heel, y0, yg + .0060, look=rub, bevel=.0004); slab(k, front, y0, yg + dr + .0050, look=rub, bevel=.0004)
    lugs(k, heel if area(heel) > 0 else heel[::-1], [t for t in bars(0, .0125, .0088, (-.08, -.09, .08, .012))], yg + .0060, yg, look=rub, col=.95, taper=.0006)
    lugs(k, front if area(front) > 0 else front[::-1], bars(0, .0130, .0090, (-.08, .0665, .08, .25)), yg + dr + .0050, yg + dr, look=rub, col=.95, taper=.0006); cull(k); k.warp(pitch(dr)); k.warp(toe_spring(.0085, .115)); return k

SHAFT = [((.0020, .1640, -.0490), (0, .005, .022), (.35, .004, .062), (.62, -.006, .108)), ((.0200, .1620, -.0425), (0, .005, .022), (.35, .004, .062), (.65, -.006, .108)), ((.0340, .1570, -.0220), (0, .005, .020), (.2, .004, .056), (1, -.008, .105)),
         ((.0405, .1540, .0020), (0, .005, .019), (.2, .004, .052), (1, -.009, .104)), ((.0385, .1550, .0210), (0, .005, .019), (.2, .004, .050), (1, -.008, .104)), ((.0320, .1580, .0360), (0, .005, .018), (.18, .004, .046), (.95, -.004, .098)),
         ((.0235, .1615, .0455), (0, .005, .018), (.20, .003, .042), (.95, -.002, .088)), ((.0155, .1635, .0505), (0, .005, .019), (.24, .001, .038), (.97, 0, .078)), ((.0090, .1650, .0530), (0, .004, .021), (.28, 0, .036), (1, 0, .070)),
         ((.0040, .1655, .0540), (0, .003, .022), (.30, 0, .036), (1, 0, .066)), ((0, .1655, .0540), (0, .003, .022), (.30, 0, .036), (1, 0, .066)), ((-.0045, .1650, .0530), (0, .004, .021), (.28, 0, .036), (1, 0, .070)),
         ((-.0110, .1635, .0505), (0, .004, .019), (.24, .001, .039), (.97, 0, .078)), ((-.0180, .1615, .0455), (0, .004, .018), (.20, .003, .043), (.95, -.002, .088)), ((-.0260, .1580, .0360), (0, .004, .018), (.18, .004, .047), (.95, -.004, .098)),
         ((-.0325, .1550, .0210), (0, .003, .019), (.15, .003, .050), (1, -.007, .104)), ((-.0350, .1540, .0020), (0, .003, .019), (.15, .003, .052), (1, -.009, .104)), ((-.0335, .1555, -.0130), (0, .004, .019), (.15, .004, .053), (1, -.008, .105)),
         ((-.0290, .1580, -.0280), (0, .005, .020), (.2, .004, .056), (1, -.007, .106)), ((-.0165, .1620, -.0425), (0, .005, .022), (.35, .004, .062), (.65, -.006, .108))]
def chelsea():
    """Ankle boot: plain vamp, elastic gores, back strap with a webbing loop, welted sole with a stacked heel."""
    L = Last([(a, (b[0], b[1], b[2] + .004), (c[0], c[1] + .001, c[2] + .006), d) for a, b, c, d in SHAFT]); k = Kit(CX, .42); lin = np.linspace
    def crease(U, T): f = np.exp(-(((U - .4875) / .15) ** 2) ** 2) * np.exp(-((T - .52) / .10) ** 2); return .0008 * f * np.sin(T * 2 * np.pi / .115 + 2.5 * np.cos((U - .4875) * 9))       # walking folds over the instep
    upper(k, L, lambda u: .0028 + 0 * u, nu=96, inner=18, wrinkle=crease, ts=np.r_[rows(9, 0, .30), lin(.33, 1, 21)])
    knit = dict(fabric='knit', tint=.75)
    for sx in (1, -1):
        c = .150 if sx > 0 else .845; e = np.linspace(0, 1, 13)[None]; f = lin(-1, 1, 49)[:, None]; tb, tt = .60, .985; w = .058 * (.50 + .50 * e ** .8); U = c + f * w; T = tb + (tt - tb) * e + .07 * (np.abs(f) ** 3) * (1 - e); rib = .00035 * (np.arange(49) % 2)[:, None] * np.ones((1, 13)); P, N = L(np.broadcast_to(U, (49, 13)), np.broadcast_to(T, (49, 13)), .0007 + rib); oriented(k, 'rib', P, N, look=knit, name='gore', col=np.where(np.arange(49) % 2, 1., .6)[:, None] * np.ones((1, 13)))
        # leather edge around the gore
        path = np.concatenate([np.stack([U[0] * np.ones(13), T[0]], 1)[::-1], np.stack([U[:, 0], T[:, 0]], 1)[2:-2:2], np.stack([U[-1] * np.ones(13), T[-1]], 1)]); up_ = np.array([.0, 1.]); ctr = np.array([c, .82]); d = norm((path - ctr) * [1, .35]); o = path + d * [.012, .030]
        A = np.linspace(0, 1, 4)[None, :, None]; G2 = path[:, None] * (1 - A) + o[:, None] * A; G2[..., 1] = np.clip(G2[..., 1], .02, .988); panel(k, L, 'main', G2[..., 0], G2[..., 1], off=.0016, stitch=('b0', 'b1'), inset=(.0014,))
    q = lin(-.034, .034, 9)[:, None]; e = lin(0, 1, 12)[None]; panel(k, L, 'main', .003 + q * (1 - .35 * np.sin(np.pi * e)), .03 + .955 * e, off=.0013, stitch=('a0', 'a1'), inset=(.0015,))
    P, N = L(lin(0, 1, 120), np.full(120, .972), .0001); keep = np.r_[0:10, 27:93, 110:120]; k.seam(P[27:93], N[27:93])
    s = lin(0, np.pi, 17); b, n = L(np.array([.003]), np.array([.90]), .0030); a = np.sin(s) ** .8; k.tube('lace', np.c_[0 * s + b[0, 0], .1450 + .0360 * a, -.0520 + .0050 * smooth(0, np.pi, s) + .0015 * np.sin(s)], .0070, 6, .13, up=np.c_[0 * s, np.sin(s), -np.cos(s) * 1.2], look=dict(fabric='canvas', tint=.85), carrier=False)
    sole_ = dict(fabric='rubber', hex='#2b2723'); O = welted(k, L, .0085, sole_, ext=.0046); dr = .0110; yg = -.0205; heel = resample(cut(O, -.09, .006), 60); heel[:, 1] -= .006 * np.clip(1 - (heel[:, 0] / .034) ** 2, 0, 1) * (heel[:, 1] > .003); slab(k, heel, -.0083, -.0125, look=sole_, bevel=.0005, col=.95); slab(k, heel, -.0125, yg + .0036, look=sole_, bevel=.0005, taper=.0006, col=.8); slab(k, heel, yg + .0036, yg + .0010, look=sole_, bevel=.0004, taper=.0010, col=.55)
    ccw = lambda o: o if area(o) > 0 else o[::-1]; c = np.array([0, -.027]); lugs(k, ccw(c + (heel - c) * .90), bars(.6, .0062, .0042, (-.05, -.08, .05, .02)), yg + .0010, yg, look=sole_, col=.6, taper=.0003, least=1e-5)      # rubber top piece and a thin forefoot sole
    fr = resample(cut(O, .070, .30), 90); c = np.array([0, .145]); lugs(k, ccw(c + (fr - c) * .90), bars(0, .0066, .0044, (-.07, .070, .07, .24)), -.0085, -.0095, look=sole_, col=.75, taper=.0003, least=1e-5); cull(k); k.warp(pitch(dr)); k.warp(toe_spring(.0080, .125)); return k

ANKLE = FOOT + ('calf_l', 'calf_r')
MODELS = {'retro-sneakers': (retro, dict(lift=1.7)), 'court-sneakers': (court, dict(lift=2.4)), 'tech-sneakers': (tech, dict(lift=2.7)), 'loafers': (loafer, dict(lift=2.65)), 'chelsea-boots': (chelsea, dict(lift=2.05, joints=ANKLE))}

if __name__ == '__main__':
    B = C.Body()
    for a in sys.argv[1:]:
        gid, draft = a.split('+')[0], '+draft' in a; fn, pub = MODELS[gid]; g = GOODS[gid]; k = fn(); G.slim(k.parts, 12300); ps = k.pair(); left = ps[:len(k.parts)]; out = os.path.join(C.CACHE, gid)
        if draft: G.occlusion(left, .025); print(gid, 'tris', sum(len(p.T) for p in ps), flush=True)
        else:
            G.export(gid, ps, B, joints=pub.pop('joints', FOOT), force=lambda v: (v[:, 1] < .040) & (v[:, 2] > .02)); X, T, n = [], [], 0
            for p in ps:
                if p.slot in ('stitch', 'lace', 'hardware'): continue
                X.append(p.X); T.append(p.T + n); n += len(p.X)
            np.savez(out + '.shell.npz', X=np.concatenate(X), T=np.concatenate(T)); K.publish(gid, [], fits=['regular'], **pub)
        W.view(left, out + '.png', g['views'], g['hex'], g['fabric'])
