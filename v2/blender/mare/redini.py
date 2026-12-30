"""Le redini dal carrettiere alla bestia, nelle coordinate del carretto (origine a terra sotto l'asse, avanti +Z).
Partono dove finiscono quelle che il carrettiere ha in mano, corrono sul dorso e si fermano agli anelli del collare. La bestia sta a DIST davanti all'asse, come nel gioco."""
from opera import *
MANO = V(.13, 1.528, 1.572); DIST = dict(cavallo=2.79, asino=2.35)
VIA = dict(cavallo=[(.12, 1.60, 2.02), (.10, 1.655, 2.45), (.10, 1.655, 2.95), (.17, 1.68, 3.16), (.245, 1.50, 3.36)], asino=[(.125, 1.42, 1.80), (.10, 1.265, 2.15), (.10, 1.225, 2.50), (.16, 1.17, 2.66), (.215, 1.02, 2.80)])
def redini(A, chi):
    s = Opera(A, 1)
    for e in (1, -1):
        P = np.array([MANO, *VIA[chi]]) * V(e, 1, 1); k = np.r_[0, np.linalg.norm(np.diff(P, axis=0), axis=1).cumsum()]; t = np.linspace(0, k[-1], 60 if A else 13); Q = np.stack([np.interp(t, k, P[:, i]) for i in range(3)], 1)
        for _ in range(12 if A else 1): Q[1:-1] = Q[1:-1] * .5 + (Q[:-2] + Q[2:]) * .25
        s.tubo(Q, .0085, rgb(0x4a2c18), 0, s.lati(10, 4)); c = P[-1]; a = np.linspace(0, TAU, 25 if A else 7); s.tubo(np.stack([c[0] + 0 * a, c[1] - .02 + .022 * np.cos(a), c[2] + .022 * np.sin(a)], 1), .0045, rgb(0xb08a3a), ORO, s.lati(10, 3), tappi=False)
    return s
