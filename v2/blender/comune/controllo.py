"""Controlla i livelli dei modelli per Unity guardandoli da tutte le parti, senza disegnarli.

blender -b --python controllo.py -- cartella|file.glb … [tutto] [parte=0/4]
buco: raggi che da vicino toccano il modello e in un livello lontano passano oltre, o ci entrano dentro. sagoma: quanto le due forme coincidono dal lato peggiore. doppie: facce esattamente sovrapposte (sfarfallano)."""
import json, struct, sys, os, glob
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import numpy as np
from unity import confronta
def leggi(f):
    d = open(f, 'rb').read(); n = struct.unpack('<I', d[12:16])[0]; g = json.loads(d[20:20 + n]); b = 28 + n; L = []
    def acc(i): a = g['accessors'][i]; v = g['bufferViews'][a['bufferView']]; k = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3, 'VEC4': 4}[a['type']]; t = {5126: '<f4', 5125: '<u4', 5123: '<u2', 5121: 'u1'}[a['componentType']]; return np.frombuffer(d, t, a['count'] * k, b + v.get('byteOffset', 0) + a.get('byteOffset', 0)).reshape(-1, k)
    for m in g['meshes']:
        P, T, F, n = [], [], [], 0
        for p in m['primitives']: a = acc(p['attributes']['POSITION']); t = acc(p['indices']).reshape(-1, 3).astype(int); P.append(a); T.append(t + n); F.append(np.full(len(t), g['materials'][p['material']]['name'] in ('T08', 'T09', 'T10', 'T11', 'T12', 'T26', 'T27', 'Velo'))); n += len(a)
        L.append((np.concatenate(P).astype(float), np.concatenate(T), np.concatenate(F)))
    return L
def esamina(f):
    L = leggi(f); buco, sagoma = confronta([q[:2] for q in L])
    d = []
    for P, T, _ in L: w = np.unique(np.round(P, 3), axis=0, return_inverse=True)[1].reshape(-1); F = np.sort(w[T], 1); F = F[(F[:, 0] != F[:, 1]) & (F[:, 1] != F[:, 2])]; d.append(len(F) - len(np.unique(F, axis=0)))
    return buco, sagoma, d, L[0][2].mean() > .3
a = sys.argv[sys.argv.index('--') + 1:]; i, k = map(int, next((q[6:] for q in a if q.startswith('parte=')), '0/1').split('/')); L = [f for q in a if q != 'tutto' and '=' not in q for f in (sorted(glob.glob(os.path.join(q, '**', '*.glb'), recursive=True)) if os.path.isdir(q) else [q])]
for f in L[i::k]:
    b, s, d, foglie = esamina(f); n = [t for t, v in (('BUCHI', not foglie and any(x > l for x, l in zip(b, (.012, .03)))), ('SAGOMA', any(x < l for x, l in zip(s, (.70, .5) if foglie else (.93, .84)))), ('DOPPIE', any(d))) if v]
    if n or 'tutto' in a: print('ESITO', '/'.join(f.replace('\\', '/').split('/')[-2:]), 'buco', *(f'{x:.3f}' for x in b), 'sagoma', *(f'{x:.2f}' for x in s), 'doppie', *d, *n, flush=True)
