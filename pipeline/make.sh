# bash pipeline/make.sh script.py args...  Drapes and builds use only the processor (numba, embree), so they wait in the cpu line; only garments_render.py is Blender.
cd "$HOME/forme"; case $1 in garments_render.py|goods_*) slot=gpu;; *) slot=cpu;; esac
exec node scripts/heavy.mjs $slot -- bash pipeline/src/build.sh "$@"
