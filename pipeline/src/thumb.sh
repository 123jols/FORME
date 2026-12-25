#!/usr/bin/env bash
# bash thumb.sh <id> [spec]   -> public/assets/thumbs/<id>.webp, the garment alone
cd "$(dirname "$0")"; n=../out/garments/thumb-$1.npz; bash build.sh garments_dump.py $n @alone "${2:-$1}" || exit 1
node ../../scripts/heavy.mjs gpu -- bash build.sh garments_render.py thumb $1 $n 2>&1 | grep -i "error\|Traceback"; rm -f $n; ls -la ../../public/assets/thumbs/$1.webp
