"""Porta nel progetto Unity i modelli di Blender e le immagini delle materie.

python copia.py <cartella "Per Unity"> <cartella delle immagini comuni> [<cartella delle persone del browser>]

Le persone che ci sono solo in "Per Unity/Persone" si aggiungono a quelle del browser.

I modelli vanno in Assets/Modelli, solo quelli cambiati. Le materie diventano tre fogli
(tinta, normale, orm) con 35 caselle: le prime 30 sono le comuni, poi quelle di `ALTRE`, che Unity legge come una sola immagine a strati.
"""
import json, os, shutil, struct, sys
from pathlib import Path
from PIL import Image

COLONNE, RIGHE, LATO = 5, 7, 512
# Le materie arrivate dopo, in fondo al foglio: il numero nel modello non è quello della casella (lo sa GlbImporter).
ALTRE = ['33_taglio']
# Le persone sono più delle materie: una riga in più.
FILE_PERSONE = 7


def modelli(da: Path, a: Path):
    if list(da.glob('scheda_*.json')):
        sys.exit('Blender sta ancora scrivendo i modelli: riprovo più tardi')
    elenco = json.loads((da / 'modelli.json').read_text(encoding='utf8'))
    copiati = 0
    tenuti = {'modelli.json'}
    for nome, voce in elenco.items():
        tenuti.add(voce['file'])
        origine, arrivo = da / voce['file'], a / voce['file']
        if arrivo.exists() and arrivo.stat().st_size == origine.stat().st_size and arrivo.stat().st_mtime >= origine.stat().st_mtime:
            continue
        arrivo.parent.mkdir(parents=True, exist_ok=True)
        shutil.copyfile(origine, arrivo)
        copiati += 1
    # Le notizie di ogni modello stanno accanto al modello: se ne cambia uno, Unity rilegge solo quello.
    for nome, voce in elenco.items():
        testo = json.dumps(voce, ensure_ascii=False)
        accanto = a / (voce['file'][:-4] + '.json')
        if not accanto.exists() or accanto.read_text(encoding='utf8') != testo:
            accanto.write_text(testo, encoding='utf8')
    print(f'modelli {len(elenco)}, copiati {copiati}')


def immagini(da: Path, a: Path, nuove: Path):
    a.mkdir(parents=True, exist_ok=True)
    materie = json.loads((da / 'materie.json').read_text(encoding='utf8'))
    for tipo in ('tinta', 'normale', 'orm'):
        origini = [da / f"{m['file']}_{tipo}.png" for m in materie] + [nuove / 'comuni' / f'{n}_{tipo}.png' for n in ALTRE]
        foglio = a / f'materie_{tipo}.png'
        if foglio.exists() and foglio.stat().st_mtime >= max(o.stat().st_mtime for o in origini):
            continue
        tutto = Image.new('RGBA' if tipo == 'tinta' else 'RGB', (COLONNE * LATO, RIGHE * LATO))
        for i, o in enumerate(origini):
            tutto.paste(Image.open(o).convert(tutto.mode).resize((LATO, LATO)), (i % COLONNE * LATO, i // COLONNE * LATO))
        tutto.save(foglio)
        print('foglio', foglio.name)
    for nome in ('onde_normale', 'fuoco'):
        if not (a / f'{nome}.png').exists():
            shutil.copyfile(da / f'{nome}.png', a / f'{nome}.png')
    # I mostri con i colori già cotti in immagini loro.
    (a / 'cotte').mkdir(exist_ok=True)
    for o in list((nuove / 'mostri').glob('*.png')):
        arrivo = a / 'cotte' / o.name
        if not arrivo.exists() or arrivo.read_bytes() != o.read_bytes():
            shutil.copyfile(o, arrivo)
            print('cotta', o.name)


def persone(cartelle: list, a: Path, fogli: Path):
    """Le persone arrivano dai file del browser: una maglia con tutte le sue pose, e due immagini di 1024."""
    a.mkdir(parents=True, exist_ok=True)
    dove = {p.name: p for da in cartelle if da.exists() for p in da.iterdir() if (p / 'passo.bin').exists()}
    nomi = sorted(dove)
    if len(nomi) > COLONNE * FILE_PERSONE:
        sys.exit('Troppe persone per un foglio solo')
    copiati = 0
    for i, nome in enumerate(nomi):
        # Davanti al file si scrive in quale casella del foglio stanno i suoi vestiti.
        testo = struct.pack('<I', i) + (dove[nome] / 'passo.bin').read_bytes()
        arrivo = a / f'{nome}.persona'
        if not arrivo.exists() or arrivo.read_bytes() != testo:
            arrivo.write_bytes(testo)
            copiati += 1
    for tipo in ('colore', 'rilievo'):
        origini = [dove[n] / f'{tipo}.webp' for n in nomi]
        foglio = fogli / f'persone_{tipo}.png'
        if not copiati and foglio.exists() and foglio.stat().st_mtime >= max(o.stat().st_mtime for o in origini):
            continue
        tutto = Image.new('RGB', (COLONNE * 1024, FILE_PERSONE * 1024))
        for i, o in enumerate(origini):
            tutto.paste(Image.open(o).convert('RGB').resize((1024, 1024)), (i % COLONNE * 1024, i // COLONNE * 1024))
        tutto.save(foglio)
        print('foglio', foglio.name)
    print(f'persone {len(nomi)}, copiate {copiati}')


if __name__ == '__main__':
    qui = Path(__file__).resolve().parent.parent / 'Assets'
    modelli(Path(sys.argv[1]) / 'Modelli', qui / 'Modelli')
    immagini(Path(sys.argv[2]), qui / 'Immagini', Path(sys.argv[1]) / 'Modelli')
    if len(sys.argv) > 3:
        persone([Path(sys.argv[3]), Path(sys.argv[1]) / 'Persone'], qui / 'Modelli' / 'persone', qui / 'Immagini')
