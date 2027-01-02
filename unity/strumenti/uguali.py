"""uguali.py pc.txt telefono.txt: le cose di ogni isola stanno nello stesso posto sui due apparecchi? Dice la distanza peggiore."""
import sys, math
def leggi(f):
    isole, qui = {}, None
    for r in open(f, encoding='utf8'):
        r = r.rstrip()
        if r.startswith('  : '): qui.append(r[4:].rsplit(' ', 4))
        elif ' isola ' in r: qui = isole.setdefault(r.split(':')[0], [])
        elif r.startswith('  '): print('difetto in', f, r)
    return isole
a, b = leggi(sys.argv[1]), leggi(sys.argv[2])
for k in a:
    if k not in b or len(a[k]) != len(b[k]) or any(x[0] != y[0] for x, y in zip(a[k], b[k])): print(k, 'DIVERSA'); continue
    print(k, len(a[k]), 'cose, la più lontana', '%.4f' % max(math.dist(list(map(float, x[1:4])), list(map(float, y[1:4]))) for x, y in zip(a[k], b[k])), 'm')
