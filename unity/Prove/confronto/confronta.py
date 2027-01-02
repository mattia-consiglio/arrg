"""Trova il primo numero diverso tra due tracce."""
import sys
import numpy as np
a, b = (np.fromfile(p) for p in sys.argv[1:3])
m = min(len(a), len(b))
bad = np.nonzero(~((a[:m] == b[:m]) | (np.isnan(a[:m]) & np.isnan(b[:m]))))[0]
if not len(bad) and len(a) == len(b):
    print('uguali:', m, 'numeri'); sys.exit()
first = bad[0] if len(bad) else m
at = 0
while at + 1 + a[at] <= first: at += int(a[at]) + 1
rec, k = a[at + 1:], int(first - at - 1)
other = b[at + 1:]
print('diversi al passo', rec[0], 'posto', k)
HEAD = 'passo time seed nextId siege respawn mari covi nebbia rinascite navi'.split()
SHIP = 'id tipo nemico livello x z heading speed hp gold xp mood cargo target chasing path aggro reload dockPort docked guards raids dash'.split()
ships = int(rec[10])
if k < 11: print(HEAD[k], rec[k], other[k])
elif k < 11 + ships * 23:
    s = 11 + (k - 11) // 23 * 23
    for i, name in enumerate(SHIP): print(f'{name:9}', rec[s + i], other[s + i], '' if rec[s + i] == other[s + i] else '<<<')
else: print('dopo le navi, scarto', k - 11 - ships * 23, rec[k - 6:k + 6], other[k - 6:k + 6])
