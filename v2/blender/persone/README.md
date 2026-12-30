# Tutte le persone, 1715-1725

Da un solo corpo d'uomo (`../lavoratore`) e da un solo corpo di donna (`../portatrice`) nascono tutti gli abitanti: `gente.py` dice per ognuno gesto, vestiti, cappello, tinte, pelle, barba e capelli. Per aggiungerne uno basta una riga lì e, se serve, un gesto nuovo in `g_gesti.py`.

| File | Cosa fa |
| --- | --- |
| `gente.py` | l'elenco delle persone |
| `g_gesti.py`, `g3_gesti.py` | i gesti: dove stanno piedi, mani e attrezzo in ogni istante; le ossa non si allungano mai e la mano stringe davvero il manico |
| `p.py` | lancia i passi `u4`…`u8` (o quelli della portatrice, con `donne.py`) per una persona |
| `cupola.py` | allarga la cupola del cappello dove lascerebbe uscire la testa |
| `spiana.py` | dopo l'unione: toglie le piccole punte che la simulazione lascia sulla stoffa dei calzoni, senza toccare le pieghe |
| `manica_fuori.py` | dopo l'unione: misura se una manica preme dentro fianco o gilet e, con `--scrivi`, la riporta fuori |
| `gambe_dentro.py` | dopo l'unione: misura se gamba o calza escono dai calzoni, o i calzoni dal grembiule, e con `--scrivi` li riporta fuori. Da rifare ogni volta che si liscia una veste con `spiana.py` |
| `scatti.py` | cerca le ossa che per qualche fotogramma girano di colpo su sé stesse (strozzano calza e pelle) e con `--scrivi` raddrizza i polpacci girati di mezzo giro. Da passare su ogni persona nuova, soprattutto se corre |
| `ginocchio.py` | per ginocchia molto piegate, come nella corsa: rifà i calzoni da metà coscia in giù seguendo le ossa. Dopo va ripassato `gambe_dentro.py` |
| `bimbo.py`, `u7b_bimbo.py` | dal corpo adulto vestito al bambino: scala, testa più grande, viso, spalle e collo |
| `dist8.py` | quanto la versione leggera si allontana da quella ricca |

`gesti.sh nome` mostra il gesto sul manichino, `persona.sh nome [passo]` rifà un uomo, `persona_d.sh` una donna, `foto.sh` lo fotografa da vicino e da lontano, `leggera.sh` cuoce la versione per il gioco in `v2/src/render/people/<nome>`. `coda.sh` e `coda8.sh` mettono in fila più persone.

I fotogrammi buoni vanno da `frame_start` a `frame_end`: prima di `frame_start` la stoffa non è ancora allineata al corpo.

Se le braccia incrociano il petto (sega, ascia, piccone, falce) niente gilet: tra un colpo e l'altro resterebbe rigido e aperto.

Le versioni leggere si guardano sempre anche da vicino con `vicino.sh` e di notte con `vedi8.sh`: le misure non bastano. Trappole già corrette in `u8_leggera.py`:

- una mano sul fianco non va infilata sotto la gonna o la cintura, e una manica non va infilata in vita come l'orlo della camicia: braccia e maniche si riconoscono dai pesi delle ossa;
- le immagini si cuociono nella posa con i gomiti più lontani dal corpo, e l'ombra delle pieghe profonde si ammorbidisce, altrimenti restano macchie dipinte;
- cappelli, lame e piante sottili non si riducono a caso: perderebbero la forma;
- l'avambraccio è liscio e la riduzione lo squadra: ha un peso suo;
- le stoffe infilate in vita (gonna, grembiule, corpetto, calzoni sotto la cintura) rientrano verso la schiena, non lungo la propria superficie, altrimenti spunta una punta sopra la fascia;
- il metallo che cola è più stretto di un punto dell'immagine: usa il colore del metallo nel mestolo;
- i fili d'acqua, tutti più stretti di un punto, usano un quadretto riservato dell'immagine;
- la suola nel modello ricco è a pezzi staccati: va saldata prima di ridurla, altrimenti sotto il tacco si aprono buchi. Le scarpe si guardano anche da sotto.

## La gente di bordo

Timoniere, cannoniere e vedetta stanno in file loro, così le altre persone non cambiano: `marinai_gente.py` (chi sono), `marinai_gesti.py` (i gesti), `marinai_cose.py` (ruota del timone, buttafuoco, cannocchiale). `marinai.sh cartella_della_catena cartella_nuova` prepara una cartella di lavoro che li contiene; lì si usano gli stessi comandi di sopra.

Il carrettiere (`guida`) è seduto: lo zero è l'asse sotto i piedi e il sedile sta 43 cm più su. Il suo posto sul carretto, i posti a bordo delle navi e il perno del mulino sono in `../comune/posti.json`; quelli delle navi li calcola `../navi/posti.py`, provando le persone leggere in tutte le pose.
