import sys
from PIL import Image
ts=sys.argv[1:]
for k in range(0,len(ts),4):
  g=Image.new('RGB',(1920,1080),'white')
  for j,t in enumerate(ts[k:k+4]):
    g.paste(Image.open(f'preview/t{t}.jpg').resize((960,540)),((j%2)*960,(j//2)*540))
  g.save(f'/tmp/claude-0/s/094280537613/scratchpad/sheet{k//4}.jpg',quality=85)
