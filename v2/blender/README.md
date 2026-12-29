# Modelli in Blender

Gli script che costruiscono in Blender 5.3.1 i modelli ad altissima definizione e, dalle stesse forme, le versioni leggere del catalogo (`v2/src/render/fine/`). Tutto nasce da numeri e materie procedurali: non serve scaricare niente, tranne che per le persone (`portatrice/`, `lavoratore/`, `cose/`), che hanno le loro note.

| Cartella | Cosa contiene |
| --- | --- |
| `comune/` | forme, sculture, materie, tessere dipinte, luci e mare, e la scrittura delle versioni leggere |
| `navi/` | tutte le categorie e i livelli, con vele e bandiere simulate |
| `natura/` | alberi, cespugli, colture, resti sulla riva, cavalli, asino, gabbiano |
| `edifici/` | magazzino, case, forte, botteghe, miniere, molo, scalo, i due fari |
| `mostri/` | i sette mostri, con i loro movimenti e le luci |
| `terreno/` | scogli, massi, una scogliera e un'isoletta intera |

Ogni modello è una funzione che riceve `A`: vero costruisce quello ricco, falso quello leggero con le stesse misure. Così i due non si allontanano mai.

```
blender -b --python natura/ritrai.py -- kraken 1 uscita gioco,davanti da=mostri terra=mare notte
blender -b --python natura/esporta.py -- ../src/render/fine/mostri kraken:1 da=mostri
python comune/tessere.py ../src/render/fine
```

Il primo fotografa (`leggera` per la versione del gioco, `salva=file.blend` per tenere la scena), il secondo scrive il file per il gioco, il terzo ridipinge le trenta tessere comuni a tutti. Le navi hanno i loro `ritrai.py` ed `esporta.py`.

Un file `.bin` è una testata JSON seguita dai numeri, già pronti per la scheda grafica. Chi si muove porta con sé sedici momenti del movimento più la posa ferma: lo shader passa dall'uno all'altro, senza ossa. La parte `luci` di notte splende sopra il buio.
