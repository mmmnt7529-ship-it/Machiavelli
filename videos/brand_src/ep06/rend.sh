cd /tmp/claude-0/s/287470098210/scratchpad/f7r; export PAGE=ep07.html NODE_PATH=$(npm root -g)
L="$@"; [ -z "$L" ] && L=$(seq 0 23)
echo $L | tr ' ' '\n' | xargs -P4 -I{} bash -c 'i={}; n=3876; a=$((i*n/24)); b=$(((i+1)*n/24)); node shot.js v 60 $a $b p/$(printf %02d $i).mp4 > p/$i.log 2>&1'
echo ALLDONE
