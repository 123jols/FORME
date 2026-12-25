#!/usr/bin/env bash
# bash dress.sh <name> "<render options or empty>" <specs...>   -> out/garments/<name>.png, as the runtime dresses it
cd "$(dirname "$0")"; n=$1; o=$2; shift 2; bash build.sh garments_dump.py ../out/garments/$n.npz "$@" || exit 1
node ../../scripts/heavy.mjs gpu -- bash build.sh garments_render.py ../out/garments/$n.png ../out/garments/$n.npz "${o:-dict()}" 2>&1 | grep -i "error\|Traceback\|line " ; rm -f ../out/garments/$n.npz; ls -la ../out/garments/$n.png
