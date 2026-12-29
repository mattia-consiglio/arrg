# ogni persona: riga da lontano, dietro, vicino, notte + riga di primi piani -> out/g.png
cd "$(dirname "$0")"; bash vedi8.sh "$@" >/dev/null; cp out/v8.png out/g8.png; A=(); for n in "$@"; do A+=("$n" .3 2.5 .5 .3 "$n" -.9 2.5 .4 .9 "$n" 1.2 2.5 .4 1.3 "$n" 3 2.5 .5 .3); done; bash vicino.sh "${A[@]}" >/dev/null
python -c "
from PIL import Image
a=Image.open('out/g8.png').convert('RGB'); b=Image.open('out/y.png').convert('RGB'); n=b.height//500; b=b.resize((1920,480*n)); W=Image.new('RGB',(1920,960*n))
for k in range(n): W.paste(a.crop((0,480*k,1920,480*k+480)),(0,960*k)); W.paste(b.crop((0,480*k,1920,480*k+480)),(0,960*k+480))
W.save('out/g.png')"
