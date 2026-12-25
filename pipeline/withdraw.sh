# bash pipeline/withdraw.sh <id>...  -- takes a garment out of the manifest (its files stay), until it has been looked at and built again
cd "$HOME/forme"; bash pipeline/src/build.sh -c "import json,sys,garments_catalog as K,os
p=os.path.join(K.DIR,'manifest.json')
with K.manifest_lock():
  m=json.load(open(p,encoding='utf8')); m['garments']=[x for x in m['garments'] if x['id'] not in sys.argv[1:]]; json.dump(m,open(p+'.tmp','w',encoding='utf8'),indent=1,ensure_ascii=False); os.replace(p+'.tmp',p); print(len(m['garments']),[x['id'] for x in m['garments']])" "$@"
