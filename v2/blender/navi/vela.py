"""La tela di una vela, simulata: una rete di fili che non si allungano, tesa tra pennone e scotte, spinta dal vento."""
import hashlib, os
import numpy as np

DEPOSITO = os.environ.get("VELE", "")  # cartella delle vele già simulate

def _lato(P, a, b, L, wa, wb, k=1., solo_tira=False):
    d = P[b] - P[a]; l = np.linalg.norm(d, axis=-1, keepdims=True) + 1e-12
    e = (l - L) / l
    if solo_tira: e = np.maximum(e, 0)
    c = d * e * k / np.maximum(wa + wb, 1e-9)
    P[a] += c * wa; P[b] -= c * wb

def _passi(P, R, ag, w, spinta, peso, passi, giri, piega, fine):
    """R è la rete a riposo, da cui vengono le lunghezze; w vale 0 dove la tela è legata."""
    Q = P.copy(); s = np.s_
    links = []
    ny, nx = P.shape[:2]
    def add(a, b, k, tira=False):
        links.append((a, b, np.linalg.norm(R[b] - R[a], axis=-1, keepdims=True) * (ag[a] + ag[b]) / 2, w[a], w[b], k, tira))
    for o in (0, 1):
        n = (nx - o) // 2 * 2; add(s[:, o:o + n:2], s[:, o + 1:o + n:2], 1.)
        n = (ny - o) // 2 * 2; add(s[o:o + n:2, :], s[o + 1:o + n:2, :], 1.)
    for o in (0, 1):
        n = (nx - o) // 2 * 2
        add(s[:-1, o:o + n:2], s[1:, o + 1:o + n:2], .35); add(s[1:, o:o + n:2], s[:-1, o + 1:o + n:2], .35)
    for o in range(4):
        n = len(range(o, nx - 2, 4)); add(s[:, o:nx - 2:4], s[:, o + 2:nx:4], piega)
        add(s[o:ny - 2:4, :], s[o + 2:ny:4, :], piega)
    links = [l for l in links if l[2].size]
    for k in range(passi):
        du = np.gradient(P, axis=1); dv = np.gradient(P, axis=0); n = np.cross(du, dv); n /= np.linalg.norm(n, axis=-1, keepdims=True) + 1e-12
        f = n * (n @ spinta)[..., None] * 1.6 + spinta * .12 + np.array([0, -peso, 0])
        # il vento cresce piano, poi la tela si ferma
        v = (P - Q) * (.985 if k < passi * .6 else .9); Q = P.copy(); P = P + (v + f * min(1, k / 12)) * (w > 0)
        for _ in range(giri):
            for l in links: _lato(P, *l)
    # la tela non è gomma: qui torna alla sua lunghezza, e la pancia resta solo quella che le dà l'agio
    for _ in range(fine):
        for l in links: _lato(P, *l)
    return P

def _raddoppia(P, ny, nx):
    a, b = np.linspace(0, P.shape[0] - 1, ny), np.linspace(0, P.shape[1] - 1, nx)
    i, j = np.minimum(a.astype(int), P.shape[0] - 2), np.minimum(b.astype(int), P.shape[1] - 2); u, v = (a - i)[:, None, None], (b - j)[None, :, None]
    return (P[i][:, j] * (1 - u) + P[i + 1][:, j] * u) * (1 - v) + (P[i][:, j + 1] * (1 - u) + P[i + 1][:, j + 1] * u) * v

def simula(posto, legata, vento, agio=1.05, peso=.0002, forza=.0003, fitta=(49, 61)):
    """`posto(x, y)` dà la tela tesa e piatta, x da -1 a 1, y da 0 in basso a 1; `legata(X, Y)` dice dove è fissa.
    `agio` è quanta tela c'è in più: da lì viene la pancia."""
    X, Y = np.meshgrid(np.linspace(-1, 1, 21), np.linspace(0, 1, 21))
    ag = agio(X, Y) if callable(agio) else np.full(X.shape, agio)
    segno = np.round(np.concatenate([posto(X, Y).ravel(), legata(X, Y).ravel(), np.broadcast_to(ag, X.shape).ravel(), np.asarray(vento, float), [peso, forza, *fitta, 2]]), 5) + 0.
    file = os.path.join(DEPOSITO, hashlib.sha1(segno.tobytes()).hexdigest()[:16] + '.npy') if DEPOSITO else ''
    if file and os.path.exists(file): return np.load(file).astype(float)
    P = None
    for d, (passi, giri, fine) in ((4, (260, 40, 300)), (2, (80, 30, 250)), (1, (24, 24, 160))):
        ny, nx = [(n - 1) // d + 1 for n in fitta]
        X, Y = np.meshgrid(np.linspace(-1, 1, nx), np.linspace(0, 1, ny)); F = posto(X, Y); w = np.where(legata(X, Y), 0., 1.)[..., None]
        L = np.linalg.norm(F[-1, 0] - F[0, 0])
        P = F + np.asarray(vento) * .03 * L * w if P is None else _raddoppia(P, ny, nx)
        P = np.where(w > 0, P, F)
        ag = (agio(X, Y) if callable(agio) else np.full(X.shape, agio))[..., None]
        P = _passi(P, F, ag, w, np.asarray(vento, float) * forza * L * d, peso * L * d, passi, giri, .02 if d > 1 else .05, fine)
    if file: np.save(file, P.astype(np.float32))
    return P
