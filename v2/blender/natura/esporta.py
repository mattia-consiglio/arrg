"""Scrive le versioni leggere per il gioco.  blender -b --python esporta.py -- cartella nome:seme …"""
import sys, os; Q = os.path.dirname(os.path.abspath(__file__)); sys.path[:0] = [Q, os.path.join(Q, '..', 'comune')]
import numpy as np, leggera
from modelli import costruisci
a = sys.argv[sys.argv.index('--') + 1:]; FOGLIE = (8, 9, 10, 11, 12, 26, 27)
def fai(nome, seme):
    c = costruisci(nome, False, seme); giu, su = (lambda dove, k: dove != 'luci'), (lambda dove, k: dove == 'luci'); d = c.insieme(giu); K = np.asarray(d['K']).ravel(); foglia = np.isin(np.round(K).astype(int), FOGLIE); O = np.ones(len(K))
    # le foglie portano già la loro ombra: qui si conta quella dei solidi, chiusi dal terreno
    if (~foglia).any(): sol = ~foglia; i = np.where(sol)[0]; O[i] = leggera.ombre(d['P'], d['N'], d['T'], lontano=getattr(c, 'lontano', .9), sotto=0.)[i] if len(d['T']) < 60000 else 1
    d['O'] = O; parti = dict(corpo=d); l = c.insieme(su); 
    if len(l['P']): parti['luci'] = l
    leggera.scrivi(os.path.join(a[0], f'{nome}{seme}.bin'), parti)
for q in a[1:]: n, s = q.split(':'); fai(n, int(s))
