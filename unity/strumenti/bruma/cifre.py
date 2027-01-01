"""Alegreya Sans ha di base le cifre basse, e lo zero sembra una "o". Qui le cifre 0-9 puntano a quelle alte e tutte larghe uguali, che il carattere ha già.
Uso: python cifre.py Alegreya...ttf (cambia il file; la licenza OFL di Alegreya Sans lo permette, non ha nomi riservati)."""
import struct, sys
for nome in sys.argv[1:]:
    d = bytearray(open(nome, 'rb').read())
    u = lambda o: struct.unpack('>H', d[o:o + 2])[0]
    L = lambda o: struct.unpack('>I', d[o:o + 4])[0]
    T = {d[12 + i * 16:16 + i * 16].decode(): L(20 + i * 16) for i in range(u(4))}
    g = T['GSUB']; fl = g + u(g + 6); ll = g + u(g + 8)
    def cambi(tag):
        for i in range(u(fl)):
            if d[fl + 2 + 6 * i:fl + 6 + 6 * i].decode() != tag: continue
            lo = ll + u(ll + 2 + 2 * u(fl + u(fl + 6 + 6 * i) + 4)); st = lo + u(lo + 6)
            cov = st + u(st + 2)
            gl = [u(cov + 4 + 2 * k) for k in range(u(cov + 2))] if u(cov) == 1 else [x for k in range(u(cov + 2)) for x in range(u(cov + 4 + 6 * k), u(cov + 6 + 6 * k) + 1)]
            return {a: u(st + 6 + 2 * k) if u(st) == 2 else (a + u(st + 4)) % 65536 for k, a in enumerate(gl)}
    alte, pari = cambi('lnum'), cambi('tnum')
    def nuovo(x): x = alte.get(x, x); return pari.get(x, x)
    c = T['cmap']; fatti = set()
    for k in range(u(c + 2)):
        o = c + L(c + 8 + 8 * k)
        if o in fatti: continue
        fatti.add(o); f = u(o)
        if f == 4:
            s = u(o + 6) // 2
            for i in range(s):
                fine, dl, ro = o + 14 + 2 * i, o + 16 + 4 * s + 2 * i, o + 16 + 6 * s + 2 * i
                inizio = u(o + 16 + 2 * s + 2 * i)
                if inizio <= 48 and u(fine) >= 57:
                    if u(ro):
                        for ch in range(48, 58):
                            p = ro + u(ro) + 2 * (ch - inizio); d[p:p + 2] = struct.pack('>H', (nuovo((u(p) + u(dl)) % 65536) - u(dl)) % 65536)
                    else:
                        assert inizio == 48 and u(fine) == 57, (inizio, u(fine))
                        d[dl:dl + 2] = struct.pack('>H', (nuovo((48 + u(dl)) % 65536) - 48) % 65536)
                    print(nome, 'formato 4 a posto')
        elif f == 6:
            for ch in range(48, 58):
                p = o + 10 + 2 * (ch - u(o + 6)); d[p:p + 2] = struct.pack('>H', nuovo(u(p)))
            print(nome, 'formato 6 a posto')
    open(nome, 'wb').write(d)
