import glob,sys
from PIL import Image
L=sorted(glob.glob(sys.argv[1]));n=int(sys.argv[3]);w=270;W=Image.new('RGB',(w*n,480*-(-len(L)//n)))
for i,p in enumerate(L):W.paste(Image.open(p).resize((w,480)),(i%n*w,i//n*480))
W.save(sys.argv[2])
