"""Scrive le navi leggere per il gioco.  blender -b --python esporta.py -- cartella categoria:livello …"""
import sys, os, time; QUI = os.path.dirname(os.path.abspath(__file__)); sys.path[:0] = [QUI, os.path.join(QUI, '..', 'comune')]
import numpy as np, nave, leggera
from forme import rgb
a = sys.argv[sys.argv.index('--') + 1:]; giu = lambda dove, kind: dove != 'luci'; su = lambda dove, kind: dove == 'luci'
# quattro costruzioni uguali, con un solo colore diverso per volta: così si sa quali punti seguono i colori del padrone
PROVA = {k: 0xffffff for k in ('sail', 'stripe', 'flag')}
def fai(cat, liv, padrone='player'):
    vero = dict(nave.DATI['colori'][padrone][cat]); base = {**vero, 'sail': 0xf4ead2, 'stripe': 0xc84a2f, 'flag': 0x1c1d22}; C = {}
    for k in (None, 'sail', 'stripe', 'flag'):
        nave.DATI['colori'][padrone][cat] = {**base, **({k: PROVA[k]} if k else {})}; n = nave.Nave(cat, liv, padrone, False); C[k] = n.c.insieme(giu)['C']
        if k is None: prima, luci, d = n, n.c.insieme(su), n.c.insieme(giu)
    nave.DATI['colori'][padrone][cat] = vero; Q = np.zeros(len(d['P'])); col = d['C'].copy()
    for i, k in enumerate(('sail', 'stripe', 'flag'), 1): m = np.abs(C[k] - C[None]).max(1) > 1e-4; Q[m] = i; col[m] = (C[None] / rgb(base[k]))[m] * .5
    t = time.time(); O = leggera.ombre(d['P'], d['N'], d['T']); d.update(Q=Q, C=col, O=O); luci['K'][:] = 4
    m = [[round(float(b[k]), 3) for k in ('side', 'x', 'y', 'z')] for b in prima.bocche]
    leggera.scrivi(os.path.join(a[0], f'{cat}{liv}.bin'), dict(corpo=d, luci=luci), dict(bocche=m)); print('ombre', round(time.time() - t, 1), 's')
for q in a[1:]: c, l = q.split(':'); fai(c, int(l))
