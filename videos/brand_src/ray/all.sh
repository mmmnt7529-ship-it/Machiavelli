export TH=.15 MB=3 DB=1
for s in A1 A2 A3 A4 B C1 C2 E F H; do python3 film.py $s 1 999 1 62 5 f/$s > f_$s.log 2>&1; done; echo done
