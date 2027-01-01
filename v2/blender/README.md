# Modelli in Blender

Gli script che costruiscono in Blender 5.3.1 i modelli ad altissima definizione e, dalle stesse forme, le versioni leggere del catalogo (`v2/src/render/fine/`). Tutto nasce da numeri e materie procedurali: non serve scaricare niente, tranne che per le persone (`portatrice/`, `lavoratore/`, `cose/`), che hanno le loro note.

| Cartella | Cosa contiene |
| --- | --- |
| `comune/` | forme, sculture, materie, tessere dipinte, luci e mare, e la scrittura delle versioni leggere |
| `navi/` | tutte le categorie e i livelli, con vele e bandiere simulate |
| `natura/` | alberi, cespugli, colture, resti sulla riva, cavalli, asino, gabbiano |
| `edifici/` | magazzino, case, forte, botteghe, miniere, molo, scalo, i due fari |
| `mostri/` | i sette mostri, con i loro movimenti e le luci |
| `terreno/` | scogli, massi, tre scogliere e un'isoletta intera |
| `mare/` | boa, barile e cassa alla deriva, le mura fra i mari con torri, varco e sbarramento, la nave spezzata in due |

Ogni modello è una funzione che riceve `A`: vero costruisce quello ricco, falso quello leggero con le stesse misure. Così i due non si allontanano mai.

```
blender -b --python natura/ritrai.py -- kraken 1 uscita gioco,davanti da=mostri terra=mare notte
blender -b --python natura/esporta.py -- ../src/render/fine/mostri kraken:1 da=mostri
python comune/tessere.py ../src/render/fine
```

Il primo fotografa (`leggera` per la versione del gioco, `salva=file.blend` per tenere la scena), il secondo scrive il file per il gioco, il terzo ridipinge le trenta tessere comuni a tutti. Le navi hanno i loro `ritrai.py` ed `esporta.py`. Dopo ogni modifica a uno scafo, `navi/buchi.py` cerca le fessure da cui si vedrebbe il mare a bordo: deve dire zero per tutti i livelli di dettaglio. `danno=1` o `danno=2` rovina la nave: vele strappate, fori di palla, fumo e fuoco.

## Il fuoco

Le botteghe di notte lasciano spegnere forni e camini, e li riaccendono di primissima mattina: `ritrai.py` ha `notte spento` e `alba`, e nei file del gioco la brace è una parte a sé (`brace`).

Le fiamme sono gas simulato, non oggetti. I volumi pesano troppo per stare nel repository: si rifanno in pochi minuti, e la variabile `FUOCO` dice dove cercarli.

```
blender -b --python comune/fuoco.py -- braciere $FUOCO/braciere
blender -b --python comune/fuoco.py -- incendio $FUOCO/incendio
blender -b --python comune/fogli.py -- quadretti
python comune/fogli.py unisci quadretti ../src/render/fine/fuoco.webp
blender -b --python comune/filmato.py -- faro quadri w=1600 h=900
```

`fogli.py` riduce la simulazione a un foglio di trentadue figurine per fuoco: nel gioco (`v2/src/render/fireSheet.ts`) ogni fuoco è un solo rettangolo. `filmato.py` fa i video: `faro` e `nave`.

Un file `.bin` è una testata JSON seguita dai numeri, già pronti per la scheda grafica. Chi si muove porta con sé sedici momenti del movimento più la posa ferma: lo shader passa dall'uno all'altro, senza ossa. La parte `luci` di notte splende sopra il buio.

## Attacchi dei mostri

`mostri/attacco.py` mette kraken, polpo, pescatrice e serpente contro l'ammiraglia, in quattro fasi. Le braccia hanno lunghezza fissa, partono dal corpo e girano attorno a scafo e alberi.

La membrana del serpente è arancione; con la variabile `MEMBRANA=azzurra` torna quella di prima.

L'icona dell'app si fa con `navi/mappa_dipinta.py` (la mappa) e poi `navi/icona_mappa.py`: il comando intero è in testa al file.

La schermata di caricamento usa la stessa scena, per `verticale` (1440×3200) e `orizzontale` (2560×1152):

```
python navi/mappa_caricamento.py <cartella> verticale          # dipinge la carta e stampa INQ, le opzioni della camera
blender -b --python navi/icona_mappa.py -- <cartella> mappa buca dritti livelli video <INQ> campioni=64 nome=p1 dipinta=176 acqua=.38 onda=.13 chiaro=.5 mostro=6.6,3.6,-.55,-24,.88 margine=1.0 unisci=1.6 alto_=2.6 lembo=3.0 liscio=75 "monete=7.3,12.3,3;8.5,12.2,1;7.6,13.4,1"     # orizzontale: monete=10.3,10.4,3;11.5,10.3,1;10.6,11.5,1
python navi/livelli_caricamento.py <cartella> verticale p1 <uscita>   # fondo, figure ritagliate e livelli.txt
blender -b --python navi/penna.py -- <penna>                                        # la penna d'oca che scrive la linea di caricamento
python navi/linea_inchiostro.py <livelli> <penna> <cartella> immagini [orizzontale]   # le immagini della linea a inchiostro; con un .mp4 al posto della cartella, un filmato di prova
```

```
blender -b --factory-startup --python v2/blender/mostri/attacco.py -- kraken cartella [fasi=0,1,2,3] [notte] [w=1400 h=1050 campioni=96]
```

Con `prova` al posto delle immagini dice di quanto ogni braccio entra nella nave; con `leggero` scrive `<mostro>_attacco.bin`: sedici pose, più il movimento dello scafo.

`mostri/colpo.py` scrive i colpi di tutti e sette i mostri da soli, nelle loro coordinate e con i tempi del gioco: il bersaglio è davanti, a qualunque nave appartenga. Il file dice quando e dove arriva ogni colpo; lo script stampa di quanto ogni posa entra nella fiancata. Solo la chela del granchio e il morso della pescatrice la stringono davvero.

```
blender -b --factory-startup --python v2/blender/mostri/colpo.py -- cartella [granchio squalo medusa serpente pescatrice polpo kraken]
```

## Altri motori di gioco

`comune/unity.py` trasforma i `.bin` leggeri in `.glb` con tre livelli per la distanza. Prima spariscono le parti interne e i pezzetti, poi resta la sagoma; i vetri accesi ci sono sempre. Un pezzo si semplifica solo se non si apre e non perde i suoi colori.

```
blender -b --factory-startup --python v2/blender/comune/unity.py -- cartella v2/src/render/fine
```

Accanto ai modelli scrive `modelli.json`: triangoli per livello, ingombro, materie, luci, fuochi e animazioni.

La medusa porta in UV2.y quanta luce manda di notte ogni punto; colori e forze stanno in `modelli.json`, alla voce `notte`.
