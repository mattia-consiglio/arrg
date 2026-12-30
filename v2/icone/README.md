# Icone del gioco

88 icone frontali e bidimensionali, con volume dato da luce, ombra e materiali. Sostituiscono quelle isometriche a cubetti. La versione browser continua a usare le vecchie: queste servono alla versione Unity.

![Prima e dopo](atlante/confronto.jpg)

| File | Contenuto |
| --- | --- |
| `atlante/icone.png` | Tutte le icone in una sola immagine 2048×2048 con trasparenza, 192×192 l'una, 12 punti di spazio tra l'una e l'altra |
| `atlante/icone.json` | Per ogni icona: `name`, `group`, `label` (a che cosa serve), `x`, `y` dall'alto, `yBottom` dal basso (come vuole Unity), `w`, `h` |
| `atlante/nomi.jpg` | Le icone con il loro nome |
| `unity/IconeArrg.cs` | Script per l'editor di Unity: taglia l'atlante negli sprite con i loro nomi |
| `disegni.py` | I disegni, una funzione per icona |
| `motore.py` | Sagome, profili, materiali e luce |

I nomi sono quelli di `v2/src/ui/iconModels.ts`. I ritratti dei mostri sono `beast_` più il nome del mostro (`beast_crab`, `beast_kraken`…).

## Icone in più

- `minus`, `follow` (segui con la vista), `trader` (mercantile, finora uguale a `ship`), `night` (la notte, finora mostrata con la perla `moon`), `camera` (modalità foto).
- `scrap_wood` e `scrap_iron`: due munizioni che finora avevano la stessa icona. `scrap` resta quella generica.
- `hand` e `pointer`: la mano e la freccia della guida, finora disegnate a parte. `pointer` punta in alto e si gira.

## In Unity

1. Copiare `icone.png` e `icone.json` nella stessa cartella sotto `Assets`, e `IconeArrg.cs` in una cartella `Editor`. Serve il pacchetto **2D Sprite**.
2. Menu **Arrg > Taglia le icone**.

Si può rifare dopo ogni aggiornamento: gli identificativi restano legati ai nomi. Lo script segue la documentazione di Unity ma non è ancora stato provato in un progetto.

## Rifarle

```
pip install -r requirements.txt
python atlante.py                          # atlante, coordinate e foglio dei nomi: circa mezzo minuto
python prova.py prova.png center port      # solo alcune, grandi e piccole, sugli sfondi del gioco
python atlante.py --singole 512 cartella   # un PNG per icona, alla misura voluta
```

Su Linux skia chiede `libegl1` e `libgl1`. Una nuova icona è una funzione in fondo a `disegni.py`: così le altre non cambiano posto nell'atlante, che ne tiene 100.

## Regole dello stile

- Viste di fronte. Fa eccezione ciò che di fronte non si riconosce: navi, cannone e serpente sono di profilo, attrezzi e ossa in diagonale.
- Luce sempre da in alto a sinistra. Contorno scuro e un filo chiaro attorno, perché si stacchino anche dai pulsanti rossi, dall'oro e dal mare di notte.
- Si devono riconoscere a 20 punti: una sagoma sola e grande, i dettagli dentro.
