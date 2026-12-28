import glob,sys
from PIL import Image
F=sorted(glob.glob((sys.argv[3] if len(sys.argv)>3 else 's')+'/*.jpg'));n=int(sys.argv[1]);w=int(sys.argv[2]);h=w*16//9
W=Image.new('RGB',(n*w,h*((len(F)+n-1)//n)))
for i,f in enumerate(F):W.paste(Image.open(f).resize((w,h),1),(i%n*w,i//n*h))
W.save('sheet.png')
