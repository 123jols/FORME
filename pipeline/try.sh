# bash pipeline/try.sh script.py id variant...  -- one job per garment; prints only the solver lines and errors
cd "$HOME/forme"; s=$1; shift; bash pipeline/make.sh $s "$@" 2>&1 | grep -E "verts|Error|error|assert|REFUSED|line [0-9]+, in" | cut -c1-170
