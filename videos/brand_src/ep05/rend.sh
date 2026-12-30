cd "$(dirname "$0")"; mkdir -p p; rm -f p/*; export PAGE=ep05.html NODE_PATH=$(npm root -g)
seq 0 15 | xargs -P4 -I{} bash -c 'i={}; n=4185; a=$((i*n/16)); b=$(((i+1)*n/16)); node shot.js v 60 $a $b p/$(printf %02d $i).mp4 > p/$i.log 2>&1'
