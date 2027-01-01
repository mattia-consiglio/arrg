"""Scrive le versioni leggere per il gioco.  blender -b --python esporta.py -- cartella nome:seme … [da=edifici]"""
import sys, os; Q = os.path.dirname(os.path.abspath(__file__)); DA = next((q[3:] for q in sys.argv if q.startswith('da=')), 'natura'); sys.path[:0] = [os.path.join(Q, '..', DA), os.path.join(Q, '..', 'comune')]
import numpy as np, leggera
from modelli import costruisci, BESTIE
QUADRI = 16; LIV = next((int(q[8:]) for q in sys.argv if q.startswith('livello=')), 0)
if LIV: import piante; piante.LIV = LIV
a = [q for q in sys.argv[sys.argv.index('--') + 1:] if not q.startswith(('da=', 'livello='))]; FOGLIE = (8, 9, 10, 11, 12, 26, 27)
def fai(nome, seme):
    b = BESTIE[nome](False, seme) if nome in BESTIE else None; c = b.posa(0, 0) if b else costruisci(nome, False, seme); giu, su = (lambda dove, k: dove not in ('luci', 'dentro', 'fuoco')), (lambda dove, k: dove in ('luci', 'fiamma')); d = c.insieme(giu); K = np.asarray(d['K']).ravel(); foglia = np.isin(np.round(K).astype(int), FOGLIE); O = np.ones(len(K))
    # le foglie portano già la loro ombra: qui si conta quella dei solidi, chiusi dal terreno
    if (~foglia).any(): sol = ~foglia; i = np.where(sol)[0]; O[i] = leggera.ombre(d['P'], d['N'], d['T'], lontano=getattr(c, 'lontano', .9), sotto=-9. if nome == 'gabbiano' or DA == 'mostri' else 0.)[i] if len(d['T']) < 60000 else 1
    if b:
        # sedici momenti del passo, e per ultimo la bestia ferma
        d['pose'] = []
        for k in range(QUADRI + 1): c = b.posa(k / QUADRI, k < QUADRI); q = c.insieme(giu); d['pose'].append((q['P'], q['N']))
    d['O'] = O; parti = dict(corpo=d); l = c.insieme(su); 
    if len(l['P']):
        parti['luci'] = l
        if b and DA == 'mostri': l['pose'] = [(q['P'], q['N']) for q in (b.posa(k / QUADRI, k < QUADRI).insieme(su) for k in range(QUADRI + 1))]
    l = c.insieme(lambda dove, k: dove == 'dentro')  # ciò che un lume rischiara dentro: si vede dai vani, ma non illumina i muri fuori
    if len(l['P']): parti['dentro'] = l
    l = c.insieme(lambda dove, k: dove == 'fuoco')  # la brace sta per conto suo, perché di notte si spegne
    if len(l['P']): parti['brace'] = l
    fu = [[round(float(q), 3) for q in p] for p in getattr(c, 'fuochi', [])]; leggera.scrivi(os.path.join(a[0], f'{nome}{seme}' + (f'.{LIV}' if LIV else '') + '.bin'), parti, dict(fuochi=fu) if fu else None)
for q in a[1:]: n, s = q.split(':'); fai(n, int(s))
