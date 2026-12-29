# primi piani: vicino.sh "Nome" yaw zoom alto [secondi] — quattro numeri per foto, risultato in out/y.png
cd "$(dirname "$0")"; rm -f out/a1/*; L=""; while [ $# -gt 0 ]; do L="$L[\"$1\",$2,$3,$4,$5],"; shift 5; done
cat > tools/_a1.js <<J
(async () => { const l=catalogue.groups.flatMap(g=>g.models), o={}; let i=0;
 for (const [n,y,z,h,s] of [$L]) o['q'+String(i++).padStart(2,'0')]=await catalogue.shoot(l.find(m=>m.name===n+', da Blender').id,${G:-1000},{yaw:y,pitch:.1,secs:s,zoom:z,pan:{x:${X:-0},y:h}}); return o })()
J
node tools/shot.mjs http://localhost:5199/catalogo.html out/a1 tools/_a1.js > out/a1.txt 2>&1 || cat out/a1.txt
python -c "
from PIL import Image; import glob
fs=sorted(glob.glob('out/a1/*.png')); r=(len(fs)+3)//4; W=Image.new('RGB',(2000,500*r))
for k,f in enumerate(fs): W.paste(Image.open(f).convert('RGB').resize((500,500)),(k%4*500,k//4*500))
W.save('out/y.png'); print(len(fs))"
