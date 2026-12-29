import sys; from PIL import Image
n=sys.argv[1]; W=Image.new('RGB',(1980,990))
for r in range(3):
    for c in range(6): W.paste(Image.open(f'out/g/{n}_{r}_{c}.png').convert('RGB'),(c*330,r*330))
W.save(f'out/g_{n}.png')
