# coppie.py: per ogni immagine ricca "<nome>_giorno_gioco.png" stampa il comando per il .glb e poi monta le coppie
import json,sys,os,glob
B=os.environ['RACCOLTA']+'/'; R=B+'Navi e natura/'; U=json.load(open(B+'Per Unity/Modelli/modelli.json',encoding='utf8')); L=[]
for f in sorted(glob.glob(R+'*/*.png')):
    n=os.path.basename(f)
    for coda in ('_giorno_gioco.png','_gioco.png'):
        if n.endswith(coda):
            m=n[:-len(coda)]; k=[q for q in U if q.split('/')[1] in (m,m+'1')]
            if k and not k[0].startswith(('navi/','mostri/')) and k[0] not in [x[0] for x in L]: L.append((k[0],f))
            break
if sys.argv[1]=='comandi':
    for k,f in L: v=U[k]; d=max(b-a for a,b in zip(v['da'],v['a'])); print(f"../out/gl/{k}.glb:45:35:{max(1.2,d*1.75):.2f}:0")
else:
    from PIL import Image,ImageDraw
    n=0; W=500; per=int(sys.argv[2])
    for p in range(0,len(L),per):
        S=Image.new('RGB',(W*6,(W*3//4+18)*((per+2)//3)))
        for i,(k,f) in enumerate(L[p:p+per]):
            x,y=(i%3)*W*2,(i//3)*(W*3//4+18)
            for j,g in enumerate((f,f'../out/cop/{p+i}.png')):
                I=Image.open(g).convert('RGB'); r=max(W/I.width,W*.75/I.height); I=I.resize((round(I.width*r),round(I.height*r))); a,b=(I.width-W)//2,(I.height-W*3//4)//2; S.paste(I.crop((a,b,a+W,b+W*3//4)),(x+j*W,y+18))
            ImageDraw.Draw(S).text((x+4,y+3),k)
        S.save(f'../out/cop_{n}.jpg',quality=88); n+=1
    print(len(L),n)
