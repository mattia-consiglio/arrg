"""Confronta le due liste di misure delle isole: python isole.py <c#> <browser>"""
import sys
a, b = ([r for r in open(f).read().split('\n') if r] for f in sys.argv[1:3])
diversi = 0
for i, (x, y) in enumerate(zip(a, b)):
    p, q = x.split(), y.split()
    if len(p) != len(q) or any(u != v and (u in 'x-' or v in 'x-' or abs(float(u) - float(v)) > .0002) for u, v in zip(p[1:], q[1:])):
        diversi += 1
        if diversi < 8: print(i, x, '|', y)
print(len(a), len(b), 'diversi:', diversi)
