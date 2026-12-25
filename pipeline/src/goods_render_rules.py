"""How a part looks for a given colour and fabric: the rules of partLook in src/three/garments/materials.ts plus extras.look."""
import numpy as np
def lin(h):
    """'#rrggbb' -> linear rgb"""
    c = np.array([int(h[i:i+2], 16) / 255 for i in (1, 3, 5)]); return np.where(c <= .04045, c / 12.92, ((c + .055) / 1.055) ** 2.4)
ROUGH = dict(leather=.45, suede=.95, rubber=.65, metal=.24, acetate=.16, canvas=.9, twill=.9, cotton=.9)
FIX = dict(hardware=('metal', '#b9b9b6'), sole=('rubber', '#e9e6de'), outsole=('rubber', '#5b5850'), dial=('acetate', '#d8d6cc'), lens=('acetate', '#ffffff'))
def look(p, hx, fabric):
    """Same rules as partLook in src/three/garments/materials.ts, plus extras.look"""
    c = lin(hx); dark = c.mean() < .05; L = p.look; f = fabric; h = c
    if p.slot in FIX: f, h = FIX[p.slot]; h = lin(h)
    elif p.slot == 'lining': f, h = 'twill', c * .55
    elif p.slot == 'accent': h = lin('#d9d6cd' if dark else '#2a2a2c')
    elif p.slot == 'suede': f, h = 'suede', c * (1.5 if dark else .8)
    elif p.slot == 'lace': f = 'canvas'
    elif p.slot == 'stitch': q = fabric in ('leather', 'suede', 'mesh'); a = .035 if q else .14; f, h = 'cotton', c * (1 - a) + a if dark else c * (.8 if q else .72)
    if L: f, h = L.get('fabric', fabric), lin(L['hex']) if 'hex' in L else c * L.get('tint', 1)      # a look replaces the slot's own colour and fabric
    return f, h, L.get('rough', ROUGH.get(f, .8)), L.get('metal', 1. if f == 'metal' else 0.), L.get('opacity', 1.), L.get('coat', .22 if f == 'leather' else 0)
