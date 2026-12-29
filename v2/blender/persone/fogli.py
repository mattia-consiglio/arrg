import sys,os; from PIL import Image
L=sys.argv[1:]; W=Image.new('RGB',(1980,495*((len(L)+1)//2)))
for i,n in enumerate(L):
    p=f'out/g_{n}.png'
    if os.path.exists(p): W.paste(Image.open(p).resize((990,495)),((i%2)*990,(i//2)*495))
W.save('out/gg0.png')
