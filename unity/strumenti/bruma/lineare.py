"""Adatta le trasparenze delle immagini Bruma al progetto, che mescola i colori in Linear.

Le immagini di partenza sono pensate per il browser, che mescola in gamma. Uso: lineare.py cartella-di-partenza cartella-di-arrivo
Scuro sopra chiaro: servono trasparenze più piene. Chiaro sopra scuro: più leggere.
"""
import sys
from PIL import Image
da, a = sys.argv[1:3]
scure, chiare = ('bruma-orlo-a', 'bruma-orlo-b', 'bruma-macchia'), ('bruma-nuvole', 'luce', 'linea')
for nome in scure + chiare + ('rombo',):
    t = Image.open(f'{da}/{nome}.png', formats=['PNG']).convert('RGBA').split()[3]
    if nome in scure: t = t.point([round(255 * (1 - (1 - i / 255) ** 1.9)) for i in range(256)])
    elif nome in chiare: t = t.point([round(255 * (i / 255) ** 1.5) for i in range(256)])
    b = Image.new('L', t.size, 255)
    Image.merge('RGBA', (b, b, b, t)).save(f'{a}/{nome.replace("bruma-", "")}.png', optimize=True)
    print(nome, t.size, t.getextrema())
