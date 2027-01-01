"""Porta nel gioco i ritratti che parlano. Uso: ritratti.py cartella-dei-ritratti cartella-di-arrivo

Copia le figure allungandole in basso e a destra fino a misure multiple di 4, che servono per comprimerle,
e scrive ritratti.txt: nome, rettangolo del viso, delle palpebre a riposo e delle palpebre in dialogo.
"""
import json, os, sys
from PIL import Image
da, a = sys.argv[1:3]
os.makedirs(a, exist_ok=True)
moto = json.load(open(f'{da}/moto.json', encoding='utf-8'))
righe = []
for nome, m in moto.items():
    for parte in ('', '-parla', '-viso', '-pose', '-palpebre', '-parla-palpebre'):
        i = Image.open(f'{da}/{nome}{parte}.png', formats=['PNG']).convert('RGBA')
        o = Image.new('RGBA', ((i.width + 3) // 4 * 4, (i.height + 3) // 4 * 4))
        o.paste(i, (0, 0))
        o.save(f'{a}/{nome}{parte}.png')
    assert m['base'] == [768, 960] and m['viso']['margine'] == 4 and (m['viso']['colonne'], m['viso']['righe']) == (5, 7), nome
    q = [m['viso'], m['palpebre']['riposo'], m['palpebre']['dialogo']]
    righe.append(nome + ' ' + ' '.join(str(r[k]) for r in q for k in 'xywh'))
open(f'{a}/ritratti.txt', 'w', encoding='utf-8', newline='\n').write('\n'.join(righe) + '\n')
print(len(righe), 'ritratti')
