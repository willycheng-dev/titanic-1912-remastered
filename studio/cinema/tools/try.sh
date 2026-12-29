# try.sh "shot:frame ..." height samples
# S: a folder with all/ (the scene files), bvenv/ (Python with bpy) and fin/
: ${S:?}; cd "$(dirname "$0")/.."; rm -rf $S/pv; mkdir -p $S/pv
one(){ s=${1%%:*}; f=${1##*:}; $S/bvenv/bin/python sink.py $S/all $s $f $f 1 $2 $3 $S/pv/$s-$f 2>&1 | grep -E "Error|error|line [0-9]|^frame" ; }
export -f one; export S; echo $1 | tr ' ' '\n' | xargs -P 2 -I{} bash -c "one {} $2 $3"
i=0; for d in $S/pv/*/; do n=$(basename $d); p=$(ls $d*.png | head -1); ffmpeg -v error -y -i $p -vf "scale=640:360,drawtext=text='$n':fontcolor=yellow:fontsize=22:x=8:y=8" $S/pv/$n.png; done
ffmpeg -v error -y -pattern_type glob -i "$S/pv/*.png" -vf "tile=3x${4:-3}" -frames:v 1 $S/fin/q.png
