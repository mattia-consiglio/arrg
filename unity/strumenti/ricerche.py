"""ricerche.py ricerche.json: scrive Regole/ResearchList.cs con i dati delle ricerche. Controlla requisiti, costi e valori prima di scrivere."""
import json, math, os, sys
L = json.load(open(sys.argv[1], encoding='utf-8'))
ids = {r['id']: r for r in L}
assert len(ids) == len(L), 'id ripetuti'
def testo(t): return 'null' if t is None else '"' + t.replace('\\', '\\\\').replace('"', '\\"') + '"'
def numeri(v): return 'null' if v is None else 'new double[] { ' + ', '.join(repr(x) for x in v) + ' }'
righe = []
for r in L:
    infinita = r['livelli'] == 'senza fine'
    quanti = 0 if infinita else r['livelli']
    c, v = r['costi'], r['valori']
    assert len(c) == (25 if infinita else quanti), r['id']
    assert v is None or len(v) == len(c), r['id']
    assert all(a < b for a, b in zip(c, c[1:])) or len(c) < 2 or r['id'] in ('critP',), r['id']
    if infinita:
        # Dopo l'ultimo livello scritto si continua con la stessa regola: costo +50% per eccesso, valori che crescono uguali ogni 5 livelli.
        assert c[24] == math.ceil(c[23] * 1.5 - 1e-9), (r['id'], c[23:])
        for n in range(10, 25): assert abs((v[n] - v[n - 5]) - (v[9] - v[4])) < 1e-6, (r['id'], n, v)
    nave = r['livello_nave'] if isinstance(r['livello_nave'], list) else [r['livello_nave']]
    assert len(nave) in (1, quanti), r['id']
    for q in r['richiede']:
        assert q['id'] in ids, q
        assert q['livello'] != 'max' or ids[q['id']]['livelli'] != 'senza fine', (r['id'], q)
    serve = ', '.join(f'("{q["id"]}", {0 if q["livello"] == "max" else q["livello"]})' for q in r['richiede'])
    u = r['unita'] or {'prima': None, 'dopo': None}
    s = r['svantaggio_a_livello'] or {'valore': 0, 'unita': None}
    righe.append(f'            new Research {{ id = "{r["id"]}", branch = "{r["ramo"]}", name = {testo(r["nome"])}, most = {quanti}, ship = new[] {{ {", ".join(map(str, nave))} }}, '
        f'needs = new (string, int)[] {{ {serve} }}, costs = {numeri(c)}, values = {numeri(v)}, before = {testo(u["prima"])}, after = {testo(u["dopo"])}, '
        f'gain = {testo(r["effetto_breve"])}, text = {testo(r["descrizione"])}, special = {testo(r["livello_speciale"])}, steps = {'null' if r["livelli_descritti"] is None else 'new[] { ' + ', '.join(map(testo, r["livelli_descritti"])) + ' }'}, drawback = {s['valore']}, drawbackOf = {testo(s['unita'])} }},')
# Nessun giro di requisiti: ogni ricerca deve potersi raggiungere.
fatte = set()
while True:
    nuove = {r['id'] for r in L if r['id'] not in fatte and all(q['id'] in fatte for q in r['richiede'])}
    if not nuove: break
    fatte |= nuove
assert len(fatte) == len(L), set(ids) - fatte
dove = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'Assets', 'Arrg', 'Regole', 'ResearchList.cs')
open(dove, 'w', encoding='utf-8', newline='\n').write('''namespace Arrg.Regole
{
    // Scritto da strumenti/ricerche.py: non si cambia a mano. Gli id stanno nei salvataggi, i nomi possono cambiare.
    public sealed partial class Research
    {
        public static readonly Research[] All =
        {
''' + '\n'.join(righe) + '''
        };
    }
}
''')
print(len(L), 'ricerche,', sum(r['livelli'] == 'senza fine' for r in L), 'senza fine')
