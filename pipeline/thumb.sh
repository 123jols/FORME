# bash pipeline/thumb.sh <id> [colour hex] [variants]  -- the garment alone, lit like the shoes, saved as public/assets/thumbs/<id>.webp and listed in the manifest
cd "$HOME/forme"; g=$1; t=pipeline/out/garments/$g.thumb.npz
bash pipeline/src/build.sh garments_dump.py ../out/garments/$g.thumb.npz @alone "$g:${3:-}:${2:-}" && node scripts/heavy.mjs gpu -- bash pipeline/src/build.sh garments_render.py thumb $g ../out/garments/$g.thumb.npz | tail -1
bash pipeline/src/build.sh -c "import json,garments_catalog as K,os
p=os.path.join(K.DIR,'manifest.json')
with K.manifest_lock():
  m=json.load(open(p,encoding='utf8')); [x.update(thumb='/assets/thumbs/$g.webp') for x in m['garments'] if x['id']=='$g']; json.dump(m,open(p+'.tmp','w',encoding='utf8'),indent=1,ensure_ascii=False); os.replace(p+'.tmp',p)"
