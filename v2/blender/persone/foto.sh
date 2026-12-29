cd "$(dirname "$0")"; for n in "$@"; do bash run.sh tools/p_vedi.py -- $n d 2>&1 | grep "Error\|line [0-9]"; python - $n <<'P'
import sys; from PIL import Image
n=sys.argv[1]
for o,k in (('p_',''),('pd_','d')):
    W=Image.new('RGB',(1920,960)); [W.paste(Image.open(f'out/p/{n}_{k}{r}{c}.png').convert('RGB'),(c*480,r*480)) for r in range(2) for c in range(4)]; W.save(f'out/{o}{n}.png')
P
done
