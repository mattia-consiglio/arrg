import sys
from PIL import Image
o,c=sys.argv[1],int(sys.argv[2]); w=int(sys.argv[3]); I=[Image.open(f).convert('RGB') for f in sys.argv[4:]]; I=[i.resize((w,round(i.height*w/i.width)),Image.LANCZOS) for i in I]; h=max(i.height for i in I); r=-(-len(I)//c); S=Image.new('RGB',(c*w,r*h))
for k,i in enumerate(I): S.paste(i,(k%c*w,k//c*h))
S.save(o,quality=90)
