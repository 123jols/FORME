cd "$HOME/forme"; o=screens/garments/$1; shift; NODE_NO_WARNINGS=1 node scripts/heavy.mjs gpu -- node pipeline/shoot.mjs $o "$@"
