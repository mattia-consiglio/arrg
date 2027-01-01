# Icone del gioco

100 icone disegnate a mano, come su una vecchia mappa: contorno di penna, acquerello un po' fuori dalle righe, qualche tratteggio. Le usa la versione Unity; la versione browser continua a usare le sue.

![Prima e dopo](atlante/confronto.jpg)

| File | Contenuto |
| --- | --- |
| `atlante/icone.png` | Tutte le icone in una sola immagine 2048×2048 con trasparenza, 192×192 l'una, 12 punti di spazio tra l'una e l'altra |
| `atlante/icone.json` | Per ogni icona: `name`, `group`, `label` (a che cosa serve), `x`, `y` dall'alto, `yBottom` dal basso (come vuole Unity), `w`, `h` |
| `atlante/nomi.jpg` | Le icone con il loro nome |
| `unity/IconeArrg.cs` | Script per l'editor di Unity: taglia l'atlante negli sprite con i loro nomi |
| `atlante/ricerche.png`, `ricerche.json`, `ricerche-nomi.jpg` | Le 66 icone dell'albero della Ricerca, stesso formato; `name` è l'id della ricerca |
| `ricerche.py` | I disegni della Ricerca |
| `disegni.py` | I disegni, una funzione per icona |
| `menu.py` | Le icone del menu in basso. `center`, `port`, `map`, `settings`, `route` e `ship` sono gli stessi disegni, con un filo chiaro attorno |
| `penna.py` | La mano: trasforma le sagome in penna e acquerello |
| `motore.py` | Sagome e materiali |

I nomi sono quelli di `v2/src/ui/iconModels.ts`. I ritratti dei mostri sono `beast_` più il nome del mostro (`beast_crab`, `beast_kraken`…).

## Icone in più

- `minus`, `follow` (segui con la vista), `trader` (mercantile, finora uguale a `ship`), `night` (la notte, finora mostrata con la perla `moon`), `camera` (modalità foto).
- `scrap_wood` e `scrap_iron`: due munizioni che finora avevano la stessa icona. `scrap` resta quella generica.
- `yard` (cantiere navale), `barrels` (barili in mare) e `shield` (porto protetto): nate nella versione Unity, stanno in fondo all'atlante.
- `hand` e `pointer`: la mano e la freccia della guida, finora disegnate a parte. `pointer` punta in alto e si gira.

## Menu in basso

Una sola barra color crema, senza bordi attorno alle icone. I nomi cominciano per `menu_`, in coda all'atlante: le icone di prima conservano nome, posto e disegno.

| Nome | Uso |
| --- | --- |
| `menu_map`, `menu_ship`, `menu_route`, `menu_port`, `menu_research`, `menu_settings` | Le sei voci, in quest'ordine |
| `menu_research_off` | L'albero delle abilità prima del livello 3: già grigia e trasparente, non va scurita né sbiadita ancora |
| `menu_lock` | Lucchetto chiaro per l'etichetta «Liv 3» |
| `menu_center` | Torna alla nave: pulsante fuori dalla barra, poco sopra le palle di cannone |

Misure della proposta, su uno schermo largo 407 punti: barra alta 67, icone 55, `menu_research_off` 46 con l'etichetta sotto, pulsante `menu_center` 60×56 con l'icona a 47. Colori: barra `#f3e4c1`, voce aperta `#f2c14e` a tutta altezza (l'icona non cambia), etichetta `#4a2c1a` con testo `#fff6e2`, segnalino `#b3261e`.

## Albero della Ricerca

![Le icone delle ricerche](atlante/ricerche-nomi.jpg)

Le famiglie si leggono dal segno: scoppio rosso il colpo critico, scoppio viola il super critico (dado e quadrifoglio la probabilità, teschio il danno), infinito ciò che non si consuma, azzurro chiaro i fantasmi, freccia rossa più danno. Tre palle con fiamma, goccia o scoppio sono le ricerche «un po' di … in ogni palla». `vita` è lo stesso disegno di `hull`.

## In Unity

1. Copiare `icone.png` e `icone.json` nella stessa cartella sotto `Assets`, e `IconeArrg.cs` in una cartella `Editor`. Serve il pacchetto **2D Sprite**.
2. Menu **Arrg > Taglia le icone**.

Si può rifare dopo ogni aggiornamento: gli identificativi restano legati ai nomi. Lo script segue la documentazione di Unity ma non è ancora stato provato in un progetto, e taglia solo `icone.png`.

## Rifarle

```
pip install -r requirements.txt
python atlante.py                          # atlante, coordinate e foglio dei nomi: circa mezzo minuto
python atlante.py --ricerche                # solo l'atlante della Ricerca
python prova.py prova.png center port      # solo alcune, grandi e piccole, sugli sfondi del gioco
python atlante.py --singole 512 cartella   # un PNG per icona, alla misura voluta
```

Su Linux skia chiede `libegl1` e `libgl1`. Una nuova icona è una funzione in fondo a `disegni.py`: così le altre non cambiano posto. L'atlante ne tiene 100 ed è pieno: per una in più va ingrandito.

## Regole dello stile

- Viste di fronte. Fa eccezione ciò che di fronte non si riconosce: navi, cannone e serpente sono di profilo, attrezzi e ossa in diagonale.
- Niente luce né rilievo: tinte piene e cariche, tratto più pesante e tratteggio in basso a destra. Contorno scuro e un filo chiaro attorno, perché si stacchino anche dai pulsanti rossi, dall'oro e dal mare di notte.
- Si devono riconoscere a 20 punti: una sagoma sola e grande, i dettagli dentro.
