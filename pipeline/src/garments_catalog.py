"""Catalogue facts per garment and the manifest writer. A garment is listed only after its GLB has been written."""
import contextlib, json, os, time
import garments_core as C
FITS5 = ['fitted', 'regular', 'relaxed', 'oversized', 'extra']
c = lambda *a: [dict(id=i, name=n, hex=h) for i, n, h in a]
CAT = {
 'court-sneakers': dict(name='Court sneakers', label='White court sneakers', slot='shoes', type='sneakers', fabric='leather', fabrics=['leather', 'suede', 'canvas'],
    colors=c(('white', 'White', '#f3f2ee'), ('bone', 'Bone', '#ddd4c2'), ('black', 'Black', '#1c1c1d')), defaultColor='white', layer=1, tags=['court', 'low-top', 'chunky', 'minimal'], warmth=1, breathable=False, formality=1, estimatePHP=[2500, 8000]),
 'tech-sneakers': dict(name='Technical runners', label='Technical sneakers', slot='shoes', type='running shoes', fabric='nylon', fabrics=['nylon', 'knit', 'canvas'],
    colors=c(('graphite', 'Graphite', '#54565a'), ('black', 'Black', '#1b1b1c'), ('stone', 'Stone', '#c9c3b6'), ('olive', 'Olive', '#565a45')), defaultColor='graphite', layer=1, tags=['technical', 'running', 'mesh'], warmth=1, breathable=True, formality=0, estimatePHP=[3000, 9500]),
 'loafers': dict(name='Penny loafers', label='Leather loafers', slot='shoes', type='loafers', fabric='leather', fabrics=['leather', 'suede'],
    colors=c(('black', 'Black', '#1a1919'), ('brown', 'Brown', '#55331f'), ('oxblood', 'Oxblood', '#431a1c')), defaultColor='black', layer=1, tags=['loafers', 'lug sole', 'slip-on'], warmth=1, breathable=False, formality=3, estimatePHP=[2500, 9000]),
 'chelsea-boots': dict(name='Chelsea boots', label='Black leather boots', slot='shoes', type='chelsea boots', fabric='leather', fabrics=['leather', 'suede'],
    colors=c(('black', 'Black', '#1b1a1a'), ('brown', 'Dark brown', '#46301f'), ('tan', 'Tan', '#94683f')), defaultColor='black', layer=1, tags=['boots', 'ankle', 'pull-on'], warmth=2, breathable=False, formality=2, estimatePHP=[3500, 12000]),
 'watch-silver': dict(name='Steel watch', label='Silver wristwatch', slot='accessory', zone='wrist', type='watch', fabric='metal', fabrics=['metal'],
    colors=c(('silver', 'Silver', '#c9c9c6')), defaultColor='silver', layer=0, tags=['steel', 'bracelet', 'minimal'], warmth=0, breathable=True, formality=2, estimatePHP=[1500, 9000]),
 'tee-heavyweight': dict(name='Heavyweight tee', label='White crewneck T-shirt', slot='top', type='T-shirt', fabric='jersey', fabrics=['jersey', 'cotton', 'linen'],
    colors=c(('white', 'White', '#f1f0ec'), ('black', 'Black', '#1b1b1c'), ('bone', 'Bone', '#ddd5c5'), ('grey', 'Grey marl', '#8f9091'), ('navy', 'Navy', '#232c3f')),
    defaultColor='white', layer=4, tags=['oversized', 'crewneck', 'basic'], warmth=1, breathable=True, formality=1, estimatePHP=[500, 1800]),
 'retro-sneakers': dict(name='Retro sneakers', label='White retro sneakers', slot='shoes', type='sneakers', fabric='leather', fabrics=['leather', 'suede', 'canvas'],
    colors=c(('white', 'White', '#f0eee8'), ('cream', 'Cream', '#e6dcc8'), ('grey', 'Grey', '#8b8a86'), ('black', 'Black', '#1d1d1e'), ('navy', 'Navy', '#28324a')),
    defaultColor='white', layer=1, tags=['retro', 'low-top', 'lace-up'], warmth=1, breathable=False, formality=1, estimatePHP=[2500, 7000]),
 'wide-denim': dict(name='Wide-leg denim', label='Light-wash wide denim', slot='bottom', type='wide-leg denim', fabric='denim', fabrics=['denim', 'twill', 'canvas'],
    colors=c(('light-wash', 'Light wash', '#9db1bd'), ('light-blue', 'Light blue', '#a7c1d6'), ('mid-wash', 'Mid wash', '#5f7d9d'), ('indigo', 'Raw indigo', '#2b3550'), ('washed-charcoal', 'Washed charcoal', '#59524d'), ('black', 'Washed black', '#29292b'), ('ecru', 'Ecru', '#e4ddcd')),
    defaultColor='light-wash', layer=3, tags=['wide-leg', 'denim', 'five-pocket'], warmth=2, breathable=True, formality=1, estimatePHP=[1200, 4500]),
 'trousers-taupe': dict(name='Wide pleated trousers', label='Taupe wide trousers', slot='bottom', type='wide trousers', fabric='twill', fabrics=['twill', 'wool', 'linen', 'pinstripe'],
    colors=c(('taupe', 'Taupe', '#8f8272'), ('charcoal', 'Charcoal', '#46474a'), ('black', 'Black', '#1f1f21'), ('sand', 'Sand', '#c3b59c'), ('cream', 'Cream', '#e6decd'), ('beige', 'Beige', '#cbb99b')),
    defaultColor='taupe', layer=3, tags=['trousers', 'wide-leg', 'pleated', 'smart'], warmth=2, breathable=True, formality=3, estimatePHP=[700, 4000]),
 'cargo-olive': dict(name='Cargo pants', label='Olive cargo pants', slot='bottom', type='cargo pants', fabric='twill', fabrics=['twill', 'canvas', 'nylon'],
    colors=c(('olive', 'Olive', '#565a45'), ('black', 'Black', '#1f1f21'), ('khaki', 'Khaki', '#b5a582'), ('charcoal', 'Charcoal', '#46474a')),
    defaultColor='olive', layer=3, tags=['cargo', 'wide-leg', 'utility', 'streetwear'], warmth=2, breathable=True, formality=0, estimatePHP=[700, 4000]),
 'denim-shorts': dict(name='Long denim shorts', label='Black long denim shorts', slot='bottom', type='denim shorts', fabric='denim', fabrics=['denim', 'twill', 'canvas'],
    colors=c(('black', 'Washed black', '#2a2a2c'), ('light-wash', 'Light wash', '#9db1bd'), ('mid-wash', 'Mid wash', '#5f7d9d'), ('ecru', 'Ecru', '#e4ddcd')),
    defaultColor='black', layer=3, tags=['shorts', 'denim', 'baggy', 'summer'], warmth=0, breathable=True, formality=0, estimatePHP=[500, 2500]),
 'shirt-denim-rolled': dict(name='Denim shirt, sleeves rolled', label='Washed black denim shirt', slot='top', type='button-up shirt', fabric='denim', fabrics=['denim', 'cotton', 'linen', 'twill'],
    colors=c(('washed-black', 'Washed black', '#3a3b3d'), ('light-blue', 'Light blue', '#b9cbdd'), ('white', 'White', '#f1f0ec'), ('navy', 'Navy', '#252d3e'), ('olive', 'Olive', '#54563f')),
    defaultColor='washed-black', layer=4, tags=['shirt', 'button-up', 'denim', 'rolled sleeves', 'patch pocket', 'relaxed'], warmth=2, breathable=True, formality=1, estimatePHP=[700, 3500]),
 'leather-jacket-brown': dict(name='Leather blouson', label='Brown leather jacket', slot='outerwear', type='leather jacket', fabric='leather', fabrics=['leather', 'suede'],
    colors=c(('chocolate', 'Chocolate', '#3b2a22'), ('black', 'Black', '#1b1a1a'), ('tan', 'Tan', '#8a5f3d'), ('olive', 'Olive', '#45452f')),
    defaultColor='chocolate', layer=6, tags=['leather', 'blouson', 'zip', 'boxy'], warmth=3, breathable=False, formality=2, estimatePHP=[2500, 15000]),
 'shirt-blue': dict(name='Poplin shirt', label='Light blue shirt', slot='top', type='button-up shirt', fabric='cotton', fabrics=['cotton', 'linen', 'denim'],
    colors=c(('light-blue', 'Light blue', '#b9cbdd'), ('white', 'White', '#f1f0ec'), ('sand', 'Sand', '#d6c8ae'), ('black', 'Black', '#1f1f21')),
    defaultColor='light-blue', layer=4, tags=['shirt', 'button-up', 'poplin', 'relaxed', 'patch pocket'], warmth=1, breathable=True, formality=2, estimatePHP=[500, 3000]),
 'shirt-navy-short': dict(name='Short-sleeve shirt', label='Navy short-sleeve shirt', slot='top', type='short-sleeve shirt', fabric='cotton', fabrics=['cotton', 'linen'],
    colors=c(('navy', 'Navy', '#252d3e'), ('white', 'White', '#f1f0ec'), ('olive', 'Olive', '#54563f'), ('black', 'Black', '#1f1f21')),
    defaultColor='navy', layer=4, tags=['shirt', 'short sleeve', 'boxy', 'summer'], warmth=0, breathable=True, formality=2, estimatePHP=[400, 2500]),
 'longsleeve': dict(name='Long-sleeve tee', label='White long-sleeve T-shirt', slot='top', type='long-sleeve T-shirt', fabric='jersey', fabrics=['jersey', 'cotton'],
    colors=c(('white', 'White', '#f1f0ec'), ('black', 'Black', '#1b1b1c'), ('grey', 'Grey marl', '#8f9091'), ('navy', 'Navy', '#232c3f')),
    defaultColor='white', layer=4, tags=['long sleeve', 'crewneck', 'basic', 'layering'], warmth=1, breathable=True, formality=1, estimatePHP=[350, 1800]),
 'henley-knit': dict(name='Knit henley', label='Cream knit henley', slot='top', type='henley', fabric='knit', fabrics=['knit', 'jersey'],
    colors=c(('cream', 'Cream', '#e6dcc8'), ('charcoal', 'Charcoal', '#46474a'), ('brown', 'Brown', '#5a4436'), ('navy', 'Navy', '#28324a')),
    defaultColor='cream', layer=4, tags=['henley', 'knit', 'long sleeve', 'buttons'], warmth=2, breathable=True, formality=2, estimatePHP=[600, 3500]),
 'polo-tipped': dict(name='Tipped polo', label='Cream polo with black tipping', slot='top', type='polo shirt', fabric='knit', fabrics=['knit', 'jersey'],
    colors=c(('cream', 'Cream', '#ece3d0'), ('white', 'White', '#f1f0ec'), ('sage', 'Sage', '#8b957d'), ('brown', 'Brown', '#5a4436')),
    defaultColor='cream', layer=4, tags=['polo', 'knit', 'short sleeve', 'tipped'], warmth=1, breathable=True, formality=2, estimatePHP=[500, 3000]),
 'football-jersey': dict(name='Football jersey 33', label='Green football jersey with a cream 33', slot='top', type='football jersey', fabric='mesh', fabrics=['mesh', 'jersey'],
    colors=c(('forest', 'Forest green', '#1f4a36'), ('navy', 'Navy', '#232c46'), ('oxblood', 'Oxblood', '#5a2027'), ('black', 'Black', '#1c1c1d')),
    defaultColor='forest', layer=4, tags=['jersey', 'football', 'streetwear', 'boxy', 'number'], warmth=1, breathable=True, formality=0, estimatePHP=[500, 3500]),
 'overshirt-beige': dict(name='Twill overshirt', label='Beige overshirt', slot='outerwear', type='overshirt', fabric='twill', fabrics=['twill', 'canvas', 'denim', 'wool'],
    colors=c(('beige', 'Beige', '#cdbfa5'), ('olive', 'Olive', '#565a45'), ('black', 'Black', '#1f1f21'), ('navy', 'Navy', '#28324a')),
    defaultColor='beige', layer=6, tags=['overshirt', 'shirt jacket', 'button-up', 'flap pockets', 'layering'], warmth=2, breathable=True, formality=1, estimatePHP=[700, 4000]),
 'hoodie': dict(name='Heavyweight hoodie', label='Grey hoodie', slot='top', type='hoodie', fabric='jersey', fabrics=['jersey', 'fleece'],
    colors=c(('grey', 'Grey marl', '#8f9091'), ('black', 'Black', '#1c1c1d'), ('cream', 'Cream', '#e6dcc8'), ('navy', 'Navy', '#28324a'), ('forest', 'Forest green', '#26402f')),
    defaultColor='grey', layer=5, tags=['hoodie', 'streetwear', 'pullover', 'oversized', 'kangaroo pocket'], warmth=3, breathable=True, formality=0, estimatePHP=[600, 4000]),
 'blouson-black': dict(name='Zip blouson', label='Black zip blouson', slot='outerwear', type='zip blouson', fabric='nylon', fabrics=['nylon', 'twill', 'suede'],
    colors=c(('black', 'Black', '#1c1c1d'), ('olive', 'Olive', '#4b4e3c'), ('navy', 'Navy', '#232c3f'), ('stone', 'Stone', '#b9b0a0')),
    defaultColor='black', layer=6, tags=['blouson', 'bomber', 'zip', 'rib', 'streetwear'], warmth=2, breathable=False, formality=1, estimatePHP=[900, 6000]),
 'jacket-wool-charcoal': dict(name='Short wool jacket', label='Charcoal wool jacket', slot='outerwear', type='wool jacket', fabric='wool', fabrics=['wool', 'suede', 'twill'],
    colors=c(('charcoal', 'Charcoal', '#3d3e41'), ('black', 'Black', '#1f1f21'), ('brown', 'Brown', '#4a3a2e'), ('camel', 'Camel', '#a98a62')),
    defaultColor='charcoal', layer=6, tags=['wool', 'short jacket', 'button front', 'boxy', 'smart'], warmth=3, breathable=True, formality=2, estimatePHP=[1500, 9000]),
 'tee-fitted': dict(name='Fitted tee', label='White fitted T-shirt', slot='top', type='T-shirt', fabric='jersey', fabrics=['jersey', 'cotton'],
    colors=c(('white', 'White', '#f1f0ec'), ('black', 'Black', '#1b1b1c'), ('cream', 'Cream', '#e9e0cf'), ('grey', 'Grey marl', '#8f9091')),
    defaultColor='white', layer=4, tags=['fitted', 'crewneck', 'basic', 'slim'], warmth=0, breathable=True, formality=1, estimatePHP=[250, 1500]),
 'sweatshirt-washed': dict(name='Washed sweatshirt', label='Washed grey sweatshirt', slot='top', type='sweatshirt', fabric='jersey', fabrics=['jersey', 'fleece'],
    colors=c(('washed-grey', 'Washed grey', '#7d7e80'), ('black', 'Black', '#1f1f21'), ('cream', 'Cream', '#e6dcc8'), ('navy', 'Navy', '#28324a'), ('sage', 'Sage', '#8b957d')),
    defaultColor='washed-grey', layer=5, tags=['sweatshirt', 'crewneck', 'streetwear', 'oversized'], warmth=2, breathable=True, formality=0, estimatePHP=[500, 3500]),
 'knit-blue': dict(name='Textured knit', label='Muted blue knit sweater', slot='top', type='knit sweater', fabric='knit', fabrics=['knit', 'wool'],
    colors=c(('muted-blue', 'Muted blue', '#5d7596'), ('cream', 'Cream', '#e6dcc8'), ('charcoal', 'Charcoal', '#46474a'), ('brown', 'Brown', '#5a4436')),
    defaultColor='muted-blue', layer=5, tags=['sweater', 'knit', 'crewneck', 'textured'], warmth=3, breathable=True, formality=2, estimatePHP=[600, 5000]),
 'glasses-black': dict(name='Square glasses', label='Black acetate glasses', slot='accessory', zone='face', type='glasses', fabric='acetate', fabrics=['acetate'],
    colors=c(('black', 'Black', '#141415'), ('tortoise', 'Dark brown', '#3a2417'), ('smoke', 'Smoke', '#55585c')), defaultColor='black', layer=8, tags=['glasses', 'acetate', 'square'], warmth=0, breathable=True, formality=2, estimatePHP=[500, 6000]),
 'belt-black': dict(name='Leather belt', label='Black leather belt', slot='accessory', zone='waist', type='belt', fabric='leather', fabrics=['leather', 'suede'],
    colors=c(('black', 'Black', '#1b1a19'), ('brown', 'Brown', '#4a2f20'), ('tan', 'Tan', '#94683f')), defaultColor='black', layer=5, tags=['belt', 'leather', 'silver buckle'], warmth=0, breathable=True, formality=2, estimatePHP=[400, 3500]),
 'earphones-wired': dict(name='Wired earphones', label='White wired earphones', slot='accessory', zone='ears', type='earphones', fabric='rubber', fabrics=['rubber'],
    colors=c(('white', 'White', '#f2f1ed'), ('black', 'Black', '#1c1c1d')), defaultColor='white', layer=9, tags=['wired', 'earphones'], warmth=0, breathable=True, formality=0, estimatePHP=[200, 1500]),
 'cap': dict(name='Six-panel cap', label='Washed black cap', slot='accessory', zone='head', type='baseball cap', fabric='cotton', fabrics=['cotton', 'twill', 'suede'],
    colors=c(('black', 'Washed black', '#232324'), ('navy', 'Navy', '#252d3e'), ('stone', 'Stone', '#c7bfae'), ('olive', 'Olive', '#51533e')), defaultColor='black', layer=9, tags=['cap', 'six-panel', 'curved brim'], warmth=1, breathable=True, formality=0, estimatePHP=[300, 2000]),
 'chain': dict(name='Curb chain', label='Silver curb chain', slot='accessory', zone='neck', type='necklace', fabric='metal', fabrics=['metal'],
    colors=c(('silver', 'Silver', '#cfcfcc')), defaultColor='silver', layer=8, tags=['chain', 'silver', 'curb'], warmth=0, breathable=True, formality=1, estimatePHP=[300, 5000]),
 'tote-bag': dict(name='Canvas tote', label='Natural canvas tote', slot='accessory', zone='hand', type='tote bag', fabric='canvas', fabrics=['canvas', 'denim', 'leather'],
    colors=c(('natural', 'Natural', '#e3dccb'), ('black', 'Black', '#222223'), ('olive', 'Olive', '#5a5c48')), defaultColor='natural', layer=9, tags=['bag', 'tote', 'canvas'], warmth=0, breathable=True, formality=0, estimatePHP=[200, 2500]),
 'slides': dict(name='Moulded slides', label='Black rubber slides', slot='shoes', type='slides', fabric='rubber', fabrics=['rubber'],
    colors=c(('black', 'Black', '#1d1d1e'), ('bone', 'Bone', '#d8d0c0'), ('clay', 'Clay', '#8d6a55'), ('white', 'White', '#efeeea')), defaultColor='black', layer=1, tags=['slides', 'slippers', 'open toe'], warmth=0, breathable=True, formality=0, estimatePHP=[250, 2500]),
 'beanie': dict(name='Ribbed beanie', label='Grey ribbed beanie', slot='accessory', zone='head', type='beanie', fabric='knit', fabrics=['knit', 'wool'],
    colors=c(('grey', 'Charcoal', '#3b3d40'), ('black', 'Black', '#1c1c1d'), ('cream', 'Cream', '#ded5c3'), ('olive', 'Olive', '#50523d')), defaultColor='grey', layer=9, tags=['beanie', 'knit', 'cuffed'], warmth=2, breathable=True, formality=0, estimatePHP=[200, 1500]),
 'rings': dict(name='Signet and band', label='Silver rings', slot='accessory', type='rings', fabric='metal', fabrics=['metal'],
    colors=c(('silver', 'Silver', '#cfcfcc')), defaultColor='silver', layer=0, tags=['rings', 'silver', 'signet'], warmth=0, breathable=True, formality=1, estimatePHP=[200, 4000]),
 'bracelet': dict(name='Curb bracelet', label='Silver curb bracelet', slot='accessory', type='bracelet', fabric='metal', fabrics=['metal'],
    colors=c(('silver', 'Silver', '#cfcfcc')), defaultColor='silver', layer=0, tags=['bracelet', 'silver', 'curb'], warmth=0, breathable=True, formality=1, estimatePHP=[300, 5000]),
 'wallet': dict(name='Card case', label='Brown leather card case', slot='accessory', type='wallet', fabric='leather', fabrics=['leather', 'suede'],
    colors=c(('brown', 'Dark brown', '#46291f'), ('black', 'Black', '#1b1a19'), ('tan', 'Tan', '#94683f')), defaultColor='brown', layer=0, tags=['wallet', 'card case', 'leather'], warmth=0, breathable=True, formality=2, estimatePHP=[300, 3500]),
 'crossbody-black': dict(name='Crossbody messenger', label='Black nylon crossbody bag', slot='accessory', zone='body', type='crossbody bag', fabric='nylon', fabrics=['nylon', 'canvas', 'leather'],
    colors=c(('black', 'Black', '#1e1f21'), ('olive', 'Olive', '#4b4e3c'), ('grey', 'Grey', '#6a6c6f')), defaultColor='black', layer=9, tags=['bag', 'crossbody', 'messenger', 'nylon'], warmth=0, breathable=True, formality=0, estimatePHP=[400, 4000]),
}
DIR = os.path.join(C.R, '..', 'public', 'assets', 'garments')
@contextlib.contextmanager
def manifest_lock(wait=60):
    """Two pipelines write the manifest. The lock is created exclusively and only its owner removes it."""
    p = os.path.join(DIR, 'manifest.lock'); end = time.time() + wait
    while True:
        try: os.close(os.open(p, os.O_CREAT | os.O_EXCL)); break
        except (FileExistsError, PermissionError):
            if time.time() > end: raise TimeoutError(f'{p} is held by another writer; remove it only if no pipeline is running')
            time.sleep(.2)
    try: yield
    finally: os.remove(p)
def publish(gid, controls, fits=FITS5, **extra):
    t = f'assets/thumbs/{gid}.webp'; has = os.path.exists(os.path.join(C.R, '..', 'public', t)); p = os.path.join(DIR, 'manifest.json')
    d = dict(id=gid, **CAT[gid], glb=f'/assets/garments/{gid}.glb', thumb='/' + t if has else None, defaultFit='regular', fits=list(fits), controls=controls); d.update(extra)
    with manifest_lock():
        m = json.load(open(p, encoding='utf8')) if os.path.exists(p) else dict(version=1, garments=[]); ids = [g['id'] for g in m['garments']]
        if gid in ids: m['garments'][ids.index(gid)] = d
        else: m['garments'].append(d)
        with open(p + '.tmp', 'w', encoding='utf8') as f: json.dump(m, f, indent=1, ensure_ascii=False)
        os.replace(p + '.tmp', p)
