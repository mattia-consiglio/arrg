# fotografa in catalogo le versioni leggere: vedi8.sh Nome "Nome due" …  -> out/v8.png
cd "$(dirname "$0")"; python - "$@" <<'P'
import sys,json; open('tools/_g2.js','w',encoding='utf8').write(open('tools/gente2.js',encoding='utf8').read().replace('NOMI',json.dumps(sys.argv[1:],ensure_ascii=False)))
P
node tools/shot.mjs http://localhost:5199/catalogo.html out/fab tools/_g2.js 2>&1 | grep -i "error" | head -3; python - $# <<'P'
import sys; from PIL import Image
n=int(sys.argv[1]); W=Image.new('RGB',(1920,480*n))
for i in range(4*n): W.paste(Image.open(f'out/fab/q{i}.png').convert('RGB').resize((480,480)),(i%4*480,i//4*480))
W.save('out/v8.png')
P
