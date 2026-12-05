import sys
from PIL import Image
ts=open(sys.argv[1]).read().split()
for k in range(0,len(ts),6):
  g=Image.new('RGB',(1920,1080))
  for j,t in enumerate(ts[k:k+6]):
    g.paste(Image.open(f'preview/t{t}.jpg').resize((640,360)),((j%3)*640,(j//3)*360))
  g.save(f'/tmp/claude-0/s/094280537613/scratchpad/s3d_{k//6}.jpg',quality=85)
print((len(ts)+5)//6)
