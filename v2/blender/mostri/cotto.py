"""Il mostro per il motore di gioco con le immagini cotte dal modello definito.

blender -b --python cotto.py -- nome fitti lontani uscita [lato=4096] [prova]
`fitti`: cartella con <nome>1.bin, <nome>_colpo.bin e, se c'è, <nome>_attacco.bin scritti con FITTO=1.6 (il livello da vicino).
`lontani`: la stessa cosa scritta con FITTO=1; da lì vengono i livelli 1 e 2.
Scrive un .glb per movimento e tre immagini in comune: <nome>_colore (alfa: quanto è opaca), <nome>_normale (OpenGL, tangenti di TEXCOORD_3), <nome>_orm (rosso occlusione, verde ruvidità, blu traslucenza, alfa luce propria).
La pelle è una sola per tutti i movimenti e tutti i livelli: TEXCOORD_3, senza sovrapposizioni."""
import sys, os, json; Q = os.path.dirname(os.path.abspath(__file__)); sys.path[:0] = [os.path.join(Q, '..', 'comune'), Q]
import numpy as np, bpy, unity, mostri, materie
from forme import in_blender
from unity import unit
a = sys.argv[sys.argv.index('--') + 1:]; NOME, FITTI, LONTANI, FUORI = a[0], a[1], a[2], os.path.abspath(a[3]); kw = dict(q.split('=') for q in a[4:] if '=' in q); LATO = int(kw.get('lato', 4096))
MOTI = [m for m in ('1', '_attacco', '_colpo') if os.path.exists(os.path.join(FITTI, NOME + m + '.bin')) and os.path.exists(os.path.join(LONTANI, NOME + m + '.bin'))]
GRUPPO = {**{k: 29 for k in (29, 25, 38, 45, 46, 47, 51)}, **{k: 31 for k in (49, 52, 55)}, 50: 30, 53: 0, 56: 32, 37: 4}  # le materie del modello definito e quella che prendono nel gioco
if NOME == 'medusa': GRUPPO.update({54: 29, 36: 29, 0: 29})  # nel gioco campana, braccia e strisce sono una pelle sola
SPORGE = {0: .035, 30: .06, 4: .03, 32: .10}  # quanto fuori parte il raggio, in metri
if NOME == 'pescatrice': GRUPPO[43] = 29; SPORGE[0] = .09  # i fili dell'esca; i denti leggeri hanno pochi lati e quelli definiti sporgono di più
CORPO = {'serpente': lambda P, g: np.where((P[:, 2] > 1.) & (P[:, 1] > 2.4) & (g != 32), 1., {31: 2.7, 32: 6.}.get(g, 1.))}  # sul corpo le scaglie sporgono di più: se il raggio parte da dentro una scaglia ne vede il rovescio, nero
TRASLUCE = {30: 1., 29: .35, 31: .22, 0: .30, 32: .12, 4: 0.}
PICCOLI = {'squalo': (1.2, .35), 'polpo': (2.2, 1.3), 'kraken': (5., 2.)}  # i pezzi sotto questa misura e di quanto cambia il loro raggio: denti fitti, ventose definite più alte di quelle leggere
ZONA = {'serpente': lambda P: np.where((P[:, 2] > 1.) & (P[:, 1] > 2.4), 1.7, 1.)}  # dove si guarda di più la pelle è più grande

def carica(dove):
    """I movimenti di una cartella in un modello solo: la posa ferma e tutte le altre in fila."""
    L = [unity.leggi(os.path.join(dove, NOME + m + '.bin')) for m in MOTI]; c = [q[1]['corpo'] for q in L]
    for m, q in zip(MOTI, c): assert len(q['T']) == len(c[0]['T']) and (q['T'] == c[0]['T']).all(), ('i movimenti hanno punti diversi', m, len(q['T']), len(c[0]['T']))
    ferma = (c[0]['pose'][0][-1], c[0]['pose'][1][-1]); return dict(c[0], P=ferma[0], N=ferma[1], pose=tuple(np.concatenate([q['pose'][i] for q in c]) for i in (0, 1))), [len(q['pose'][0]) for q in c], [q[0] for q in L], [q[1].get('luci') for q in L]
def campana_(p):
    """I punti della campana: il pezzo largo e centrato. Bracci e filamenti restano del loro viola."""
    k = unity.pezzi(p['P'], p['T']); X = p['P'][p['T']].reshape(-1, 3); kk = np.repeat(k, 3); lo, hi = np.full((k.max() + 1, 3), 1e9), np.full((k.max() + 1, 3), -1e9); np.minimum.at(lo, kk, X); np.maximum.at(hi, kk, X); L = p['P'][:, [0, 2]]; r = np.abs(L).max(); si = (np.abs((lo + hi)[:, [0, 2]] / 2).max(1) < .06 * r) & ((hi - lo)[:, [0, 2]].min(1) > .5 * r); v = np.zeros(len(p['P']), bool); v[p['T'][si[k]].ravel()] = True; print('campana', int(si.sum()), 'pezzi', int(v.sum()), 'punti', flush=True); return v
def interi_(p):
    """Ciò che da lontano fa riconoscere il mostro e non si dirada: i denti dello squalo, le chele del granchio, l'esca della pescatrice."""
    T = p['T']; k = unity.pezzi(p['P'], T); n = np.bincount(k)[k]
    return n == 16 if NOME == 'squalo' else n > 400 if NOME == 'granchio' else p['K'][T[:, 0]] == 0 if NOME == 'pescatrice' else None
def B(P): return np.stack([P[..., 0], -P[..., 2], P[..., 1]], -1)
def maglia(nome, P, N, T, U=None):
    me = bpy.data.meshes.new(nome); me.vertices.add(len(P)); me.vertices.foreach_set('co', B(P).astype(np.float32).ravel()); me.loops.add(T.size); me.loops.foreach_set('vertex_index', T.astype(np.int32).ravel()); me.polygons.add(len(T)); me.polygons.foreach_set('loop_start', np.arange(0, T.size, 3, dtype=np.int32)); me.polygons.foreach_set('loop_total', np.full(len(T), 3, np.int32)); me.update(calc_edges=True); me.polygons.foreach_set('use_smooth', np.ones(len(T), bool))
    if U is not None: me.uv_layers.new(name='unica').data.foreach_set('uv', U.astype(np.float32).ravel())
    if N is not None: me.normals_split_custom_set_from_vertices(B(N).astype(np.float32))
    o = bpy.data.objects.new(nome, me); bpy.context.scene.collection.objects.link(o); return o
def dritti(P, N, T): g = np.cross(P[T[:, 1]] - P[T[:, 0]], P[T[:, 2]] - P[T[:, 0]]); return np.where(((g * N[T].sum(1)).sum(1) < 0)[:, None], T[:, ::-1], T)

def stendi(livelli):
    """La pelle unica: ogni livello si apre per conto suo, poi tutte le pezze vanno in un foglio solo. I livelli lontani si prendono poco posto."""
    import bmesh
    O = []
    for q, p in enumerate(livelli):
        T = p['T']; U, w = np.unique(np.c_[np.round(p['P'], 4), p['K']], axis=0, return_inverse=True); F = w.reshape(-1)[T]; o = maglia(f'L{q}', U[:, :3], None, F, np.zeros((T.size, 2))); O.append(o)
        for x in bpy.context.selected_objects: x.select_set(False)
        o.select_set(True); bpy.context.view_layer.objects.active = o; bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.uv.smart_project(angle_limit=np.radians(58), island_margin=0., area_weight=0., correct_aspect=True, scale_to_bounds=False); bpy.ops.uv.select_all(action='SELECT'); bpy.ops.uv.average_islands_scale(); bpy.ops.object.mode_set(mode='OBJECT')
        z = np.zeros(T.size * 2, np.float32); o.data.uv_layers[0].data.foreach_get('uv', z); z = z.reshape(-1, 3, 2).astype(float); X = p['P'][T]; ar = np.linalg.norm(np.cross(X[:, 1] - X[:, 0], X[:, 2] - X[:, 0]), axis=1); u, v = z[:, 1] - z[:, 0], z[:, 2] - z[:, 0]; au = np.abs(u[:, 0] * v[:, 1] - u[:, 1] * v[:, 0]); s = np.sqrt(ar.sum() / max(au.sum(), 1e-12)); z *= s * (1, .42, .30)[q]  # stessa scala in metri
        # le pezze: triangoli che toccano gli stessi angoli della pelle
        _, w = np.unique(np.round(np.c_[z.reshape(-1, 2), F.reshape(-1)], 5), axis=0, return_inverse=True); w = w.reshape(-1, 3); e = np.arange(w.max() + 1)
        while True:
            m = e[w].min(1); n = e.copy(); [np.minimum.at(n, w[:, i], m) for i in range(3)]; n = n[n]
            if (n == e).all(): break
            e = n
        k = np.unique(e[w[:, 0]], return_inverse=True)[1]; cm = np.stack([np.bincount(k, X.mean(1)[:, i] * ar) for i in range(3)], 1) / np.maximum(np.bincount(k, ar), 1e-12)[:, None]; z *= ZONA.get(NOME, lambda P: np.ones(len(P)))(cm)[k][:, None, None]; o.data.uv_layers[0].data.foreach_set('uv', z.astype(np.float32).ravel()); o.data.update()
    for o in O: o.select_set(True)
    bpy.context.view_layer.objects.active = O[0]; bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.uv.select_all(action='SELECT'); bpy.ops.uv.pack_islands(udim_source='CLOSEST_UDIM', rotate=True, rotate_method='ANY', scale=True, margin_method='FRACTION', margin=3. / 2048, shape_method='CONCAVE'); bpy.ops.object.mode_set(mode='OBJECT'); fuori = []
    for o in O: z = np.zeros(len(o.data.loops) * 2, np.float32); o.data.uv_layers[0].data.foreach_get('uv', z); fuori.append(z.reshape(-1, 3, 2).astype(float)); bpy.data.objects.remove(o)
    X = np.concatenate(fuori); u, v = X[:, 1] - X[:, 0], X[:, 2] - X[:, 0]; print('pelle', len(X), 'triangoli, foglio usato', round(float(np.abs(u[:, 0] * v[:, 1] - u[:, 1] * v[:, 0]).sum() / 2), 3), 'da', X.min().round(3), 'a', X.max().round(3), flush=True); return fuori

def per_cuocere(ma, cosa, gruppo, luce=0.):
    """Rifà l'uscita di un materiale: esce il numero che serve invece della luce."""
    t = ma.node_tree; b = next((n for n in t.nodes if n.type == 'BSDF_PRINCIPLED'), None); out = next(n for n in t.nodes if n.type == 'OUTPUT_MATERIAL' and n.is_active_output); vecchio = out.inputs[0].links[0].from_socket if out.inputs[0].links else None
    def presa(nome):
        s = b.inputs[nome]; return (s.links[0].from_socket, None) if s.links else (None, s.default_value)
    if cosa == 'normale':
        if b: t.links.new(b.outputs[0], out.inputs[0])
        return lambda: t.links.new(vecchio, out.inputs[0])
    e = t.nodes.new('ShaderNodeEmission'); em = next((n for n in t.nodes if n.type == 'EMISSION' and n != e), None)
    if cosa == 'colore':
        s, v = presa('Base Color') if b else (em.inputs[0].links[0].from_socket, None) if em and em.inputs[0].links else (None, (.5, .5, .5, 1))
        if s: t.links.new(s, e.inputs[0])
        else: e.inputs[0].default_value = tuple(v)
    else:
        c = t.nodes.new('ShaderNodeCombineColor'); o = t.nodes.new('ShaderNodeAmbientOcclusion'); o.samples = 16; o.inputs['Distance'].default_value = .6; t.links.new(o.outputs['AO'], c.inputs[0]); s, v = presa('Roughness') if b else (None, .5)
        if s: t.links.new(s, c.inputs[1])
        else: c.inputs[1].default_value = v
        c.inputs[2].default_value = TRASLUCE.get(gruppo, .2); t.links.new(c.outputs[0], e.inputs[0])
    t.links.new(e.outputs[0], out.inputs[0]); return lambda: t.links.new(vecchio, out.inputs[0])

def dilata(I, buono, giri=24):
    """Il colore esce dalle pezze, così l'orlo non prende il nero del foglio."""
    I = I.copy(); m = buono.copy()
    for _ in range(giri):
        s = np.zeros_like(I); n = np.zeros(m.shape, np.float32)
        for d, x in ((1, 0), (-1, 0), (1, 1), (-1, 1)): q = np.roll(m, d, x); s += np.roll(I, d, x) * q[..., None]; n += q
        v = ~m & (n > 0); I[v] = s[v] / n[v][:, None]; m |= v
    return I
def cuoci(livelli, pelle):
    """Dal modello definito alla pelle: per ogni gruppo di materie i raggi vedono solo i pezzi di quel gruppo, così un dente non prende il colore della gengiva."""
    sc = bpy.context.scene; m = mostri.MOSTRI[NOME](True).posa(1., False); ma = materie.natura(False); ricchi = in_blender(m, ma, 'Ricco'); sc.render.engine = 'CYCLES'; sc.cycles.samples = int(kw.get('campioni', 4)); sc.cycles.use_denoising = False
    if 'PROCESSORE' in os.environ: sc.cycles.device = 'CPU'; sc.render.threads_mode = 'FIXED'; sc.render.threads = int(os.environ['PROCESSORE'])
    else: pr = bpy.context.preferences.addons['cycles'].preferences; pr.compute_device_type = 'OPTIX'; pr.get_devices(); [setattr(d, 'use', d.type == 'OPTIX') for d in pr.devices]; sc.cycles.device = 'GPU'
    be = sc.render.bake; be.use_selected_to_active = True; be.margin = 0; be.use_clear = False; be.normal_space = 'TANGENT'; be.use_cage = True; T0 = {}; fogli = {}
    for c in ('colore', 'normale', 'orm'): fogli[c] = np.zeros((LATO, LATO, 4), np.float32)
    capo = {d: GRUPPO.get(k, k) for (d, k) in ricchi for d in [(d, k)]}; print('gruppi', {str(k): v for k, v in capo.items()}, flush=True); G = sorted({int(k) for p in livelli for k in np.unique(p['K'][p['T'][:, 0]])})
    for g in G:
        P, N, T, U, S, n = [], [], [], [], [], 0
        for q, (p, z) in enumerate(zip(livelli, pelle)):
            v = p['K'][p['T'][:, 0]] == g
            if not v.any(): continue
            t = p['T'][v]; u = np.unique(t); nu = np.zeros(len(p['P']), int); nu[u] = np.arange(len(u)); P.append(p['P'][u]); N.append(p['N'][u]); T.append(nu[t] + n); U.append(z[v].reshape(-1, 2)); S.append(np.full(len(u), SPORGE.get(g, .13) * (1, 1.5, 2.2)[q]) * (CORPO[NOME](p['P'][u], g) if NOME in CORPO else 1.)); n += len(u)
            if NOME in PICCOLI:  # i denti stanno fitti: con il raggio lungo ognuno prende il colore del vicino
                c = unity.pezzi(P[-1], nu[t]); X = P[-1][nu[t]].reshape(-1, 3); cc = np.repeat(c, 3); lo, hi = np.full((c.max() + 1, 3), 1e9), np.full((c.max() + 1, 3), -1e9); np.minimum.at(lo, cc, X); np.maximum.at(hi, cc, X); d = np.zeros(len(u)); d[nu[t].reshape(-1)] = np.linalg.norm(hi - lo, axis=1)[cc]; S[-1] = np.where(d < PICCOLI[NOME][0], S[-1] * PICCOLI[NOME][1], S[-1])
        P, N, T, U, S = (np.concatenate(x) for x in (P, N, T, U, S)); basso = maglia('Basso', P, N, T, U); gabbia = maglia('Gabbia', P + N * S[:, None], N, T, U); gabbia.hide_render = True; alti = [o for k, o in ricchi.items() if capo[k] == g and k[0] != 'luci']
        if not alti: print('nessun pezzo definito per il gruppo', g, flush=True); continue
        for v in ('visible_camera', 'visible_diffuse', 'visible_glossy', 'visible_transmission', 'visible_shadow', 'visible_volume_scatter'): setattr(basso, v, False)
        mt = bpy.data.materials.new('Foglio'); mt.use_nodes = True; basso.data.materials.append(mt); nodo = mt.node_tree.nodes.new('ShaderNodeTexImage'); mt.node_tree.nodes.active = nodo; be.cage_object = gabbia; be.max_ray_distance = float(S.max() * 2.4)
        for o in bpy.context.selected_objects: o.select_set(False)
        [o.select_set(True) for o in alti]; basso.select_set(True); bpy.context.view_layer.objects.active = basso
        for c in fogli:
            im = bpy.data.images.new(c, LATO, LATO, alpha=True, float_buffer=True); im.colorspace_settings.name = 'Non-Color'; im.generated_color = (0, 0, 0, 0); nodo.image = im; rimetti = [per_cuocere(o.data.materials[0], c, g) for o in {o.data.materials[0].name: o for o in alti}.values()]; bpy.ops.object.bake(type='NORMAL' if c == 'normale' else 'EMIT'); [f() for f in rimetti]; A = np.zeros(LATO * LATO * 4, np.float32); im.pixels.foreach_get(A); A = A.reshape(LATO, LATO, 4); v = A[..., 3] > .5; fogli[c][v] = A[v]; bpy.data.images.remove(im)
        print('cotto', g, 'coperto', round(float(v.mean()), 4), flush=True); bpy.data.objects.remove(basso); bpy.data.objects.remove(gabbia)
    return fogli
def pieno(livelli, pelle, lato):
    """Quali punti del foglio stanno dentro una pezza, e di che materia."""
    M = np.full((lato, lato), -1, np.int16)
    for p, z in zip(livelli, pelle):
        K = p['K'][p['T'][:, 0]]
        for t, k in zip(z * lato, K):
            x0, y0 = np.maximum(np.floor(t.min(0)).astype(int) - 1, 0); x1, y1 = np.minimum(np.ceil(t.max(0)).astype(int) + 2, lato); q = np.stack(np.meshgrid(np.arange(x0, x1) + .5, np.arange(y0, y1) + .5), -1); ar = (t[1, 0] - t[0, 0]) * (t[2, 1] - t[0, 1]) - (t[1, 1] - t[0, 1]) * (t[2, 0] - t[0, 0])
            if abs(ar) < 1e-9: continue
            w = [((B_[0] - A_[0]) * (q[..., 1] - A_[1]) - (B_[1] - A_[1]) * (q[..., 0] - A_[0])) / ar for A_, B_ in ((t[0], t[1]), (t[1], t[2]), (t[2], t[0]))]; M[y0:y1, x0:x1][(np.minimum(np.minimum(w[0], w[1]), w[2]) >= -.02)] = k
    return M
def denti(F, livelli, pelle, lato, misura, fili=0):
    """I denti piantati sulla pelle leggera non stanno proprio dove stanno quelli del modello definito, e i raggi prendono il vicino: il loro colore è quello dei punti."""
    for p, z in zip(livelli, pelle):
        T = p['T']; k = unity.pezzi(p['P'], T); X = p['P'][T].reshape(-1, 3); kk = np.repeat(k, 3); lo, hi = np.full((k.max() + 1, 3), 1e9), np.full((k.max() + 1, 3), -1e9); np.minimum.at(lo, kk, X); np.maximum.at(hi, kk, X); v = (np.linalg.norm(hi - lo, axis=1)[k] < misura) & (p['K'][T[:, 0]] == 29) if not fili else np.bincount(k)[k] < fili * len(T); fili and print('fili', sorted(set(np.bincount(k).tolist())), int(v.sum()), flush=True)
        for t, c in zip(z[v] * lato, p['A'][T[v]][..., :3]):
            x0, y0 = np.maximum(np.floor(t.min(0)).astype(int) - 2, 0); x1, y1 = np.minimum(np.ceil(t.max(0)).astype(int) + 3, lato); q = np.stack(np.meshgrid(np.arange(x0, x1) + .5, np.arange(y0, y1) + .5), -1); ar = (t[1, 0] - t[0, 0]) * (t[2, 1] - t[0, 1]) - (t[1, 1] - t[0, 1]) * (t[2, 0] - t[0, 0])
            if abs(ar) < 1e-9: continue
            w = np.stack([((b[0] - a_[0]) * (q[..., 1] - a_[1]) - (b[1] - a_[1]) * (q[..., 0] - a_[0])) / ar for a_, b in ((t[1], t[2]), (t[2], t[0]), (t[0], t[1]))], -1); m = w.min(-1) >= -.04; col = np.clip(w, 0, 1) @ c * ((.42, .40, .68) if fili else (.80, .77, .70)) * (1 - .10 * np.random.RandomState(int(x0 + y0)).rand(*m.shape)[..., None])  # avorio, un po' sporco come nel modello definito
            for n_, val in (('colore', col), ('normale', np.broadcast_to((.5, .5, 1.), col.shape)), ('orm', np.broadcast_to((.9, .34, .1), col.shape)))[:2 if fili else 3]: F[n_][y0:y1, x0:x1, :3][m] = val[m]; F[n_][y0:y1, x0:x1, 3][m] = 1.
def scrivi_png(f, A, lato):
    A = A.reshape(lato, A.shape[0] // lato, lato, A.shape[1] // lato, -1).mean((1, 3)) if len(A) != lato else A; im = bpy.data.images.new('u', lato, lato, alpha=True); im.colorspace_settings.name = 'Non-Color'; im.alpha_mode = 'CHANNEL_PACKED'; im.pixels.foreach_set(np.clip(A, 0, 1).astype(np.float32).ravel()); im.filepath_raw = f; im.file_format = 'PNG'; im.save(); bpy.data.images.remove(im); print(os.path.basename(f), lato, os.path.getsize(f) // 1024, 'KB', flush=True)

def tangenti(P, N, T, U):
    """Le tangenti della pelle unica in una posa, un valore per angolo di triangolo."""
    o = maglia('Tg', P, N, T, U); me = o.data; me.calc_tangents(uvmap='unica'); t = np.zeros(T.size * 3, np.float32); s = np.zeros(T.size, np.float32); me.loops.foreach_get('tangent', t); me.loops.foreach_get('bitangent_sign', s); bpy.data.objects.remove(o); bpy.data.meshes.remove(me); t = t.reshape(-1, 3); return np.stack([t[:, 0], t[:, 2], -t[:, 1]], 1).astype(float), s.astype(float)
if __name__ == '__main__':
    for o in list(bpy.data.objects): bpy.data.objects.remove(o)
    p0, quanti, teste, luci = carica(FITTI); l0, _, _, luci0 = carica(LONTANI); luci = list(zip(luci, *[luci0] * 2)); livelli = [p0, *([unity.livello(l0, q) for q in (1, 2)] if NOME == 'serpente' else [l0, unity.livello(l0, 1, intero=interi_(l0)) if NOME not in ('polpo', 'kraken') else unity.livello(dict(l0, T=l0['T'][np.bincount(unity.pezzi(l0['P'], l0['T']))[unity.pezzi(l0['P'], l0['T'])] > 6]), 1)])]; livelli = [dict(p, T=dritti(p['P'], p['N'], p['T'])) for p in livelli]; print('triangoli', [len(p['T']) for p in livelli], flush=True)
    pelle = stendi(livelli); os.makedirs(os.path.join(FUORI, 'mostri'), exist_ok=True); via = os.path.join(FUORI, 'mostri', NOME)
    if 'solo_forma' not in a:
        F = cuoci(livelli, pelle); NOME == 'squalo' and denti(F, livelli, pelle, LATO, 1.2); NOME == 'medusa' and denti(F, livelli, pelle, LATO, 0, .0085); K = pieno(livelli, pelle, LATO); velo = K == 30; preso = F['colore'][..., 3] > .5; C = F['colore'][..., :3].copy(); freddo = (K == 31) & (C[..., 0] < C[..., 1] * .45); C[freddo] *= (2.2, 2.1, 1.55)  # nel gioco il velo cangiante è più debole che in Cycles
        if NOME == 'medusa': lu_ = C @ (.3, .5, .2); camp = pieno([dict(p, K=np.where(campana_(p), 1, 0)) for p in livelli], pelle, LATO) == 1; C *= np.where(camp, np.clip((lu_ / .28) ** .75, .24, .74), np.clip((lu_ / .28) ** .4, .60, .95))[..., None]  # la campana vera è di vetro scuro: ciò che la luce perde passandoci qui sta nel colore
        caldo = velo & (C[..., 0] > C[..., 2] * 1.5); C[caldo] *= (.80, .50, .32)  # nel velo di Cycles la luce che passa scurisce e scalda: qui la si mette nel colore
        print('buchi: solidi', round(float((~preso & (K >= 0) & ~velo).sum() / max((K >= 0).sum(), 1)), 4), 'velo', round(float((~preso & velo).sum() / max(velo.sum(), 1)), 4), flush=True); C = dilata(C, preso); C = np.where(C <= .0031308, C * 12.92, 1.055 * np.maximum(C, 1e-9) ** (1 / 2.4) - .055); al = np.where(velo & ~preso, 0., 1.)
        Nn = dilata(F['normale'][..., :3], F['normale'][..., 3] > .5); Nn = np.where(Nn.sum(-1, keepdims=True) < .1, (.5, .5, 1.), Nn); Nv = unit(Nn * 2 - 1); Nv[..., 2] = np.maximum(Nv[..., 2], .15); Nn = unit(Nv) * .5 + .5; Om = dilata(F['orm'][..., :3], F['orm'][..., 3] > .5); Om[..., 0] = .42 + .58 * Om[..., 0]; uno = np.ones((LATO, LATO, 1), np.float32); zero = uno * 0
        for lato in sorted({LATO, 2048} if LATO >= 2048 else {LATO}):
            s = '' if lato == min(LATO, 2048) else '_4k'; scrivi_png(f'{via}_colore{s}.png', np.concatenate([C, al[..., None]], -1), lato); scrivi_png(f'{via}_normale{s}.png', np.concatenate([Nn, uno], -1), lato); scrivi_png(f'{via}_orm{s}.png', np.concatenate([Om, zero], -1), lato)
    # i file: ogni angolo di triangolo per conto suo, poi unity.py risalda quelli uguali
    pronti = []
    for p, z in zip(livelli, pelle):
        T = p['T']; U = z.reshape(-1, 2); t = T.reshape(-1); tg, sg = tangenti(p['P'], p['N'], T, U); PT = []
        for X, M in zip(*p['pose']): PT.append(tangenti(X, M, T, U)[0])
        pronti.append(dict(P=p['P'][t], N=p['N'][t], K=p['K'][t], A=p['A'][t], D=None, T=np.arange(T.size).reshape(-1, 3), U=np.c_[U[:, 0], 1 - U[:, 1]], Tg=np.c_[tg, sg], pose=(p['pose'][0][:, t], p['pose'][1][:, t]), poseT=np.stack(PT)))
    da = 0
    for m, n, h, lus in zip(MOTI, quanti, teste, luci):
        g = unity.Glb(NOME == 'medusa'); att = m != '1'; tempi = h.get('tempi'); du = tempi[-1] if tempi else 3. if att else unity.DURATE[NOME]; tri = []
        for q, p in enumerate(pronti): lu = lus[q]; parte = dict(corpo=dict(p, pose=tuple(x[da:da + n] for x in p['pose']), poseT=p['poseT'][da:da + n])); parte.update(dict(luci=dict(lu, P=lu['pose'][0][-1] if m == '1' else lu['P'], N=lu['pose'][1][-1] if m == '1' else lu['N'])) if lu else {}); tri.append(g.nodo(f'{NOME}{m}_LOD{q}', parte, du, not att, tempi))
        da += n; g.scrivi(f'{via}{m}.glb', 'attacco' if att else 'passo'); print(NOME + m, tri, os.path.getsize(f'{via}{m}.glb') // 1024, 'KB', flush=True)
