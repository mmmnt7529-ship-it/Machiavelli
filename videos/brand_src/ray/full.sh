export OMP_NUM_THREADS=1
python3 comp.py d/a0.mp4 0 1000 & python3 comp.py d/a1.mp4 1000 2000 & python3 comp.py d/a2.mp4 2000 3000 & python3 comp.py d/a3.mp4 3000 4050 & wait
