# Tutte le persone, 1715-1725

Da un solo corpo d'uomo (`../lavoratore`) e da un solo corpo di donna (`../portatrice`) nascono tutti gli abitanti: `gente.py` dice per ognuno gesto, vestiti, cappello, tinte, pelle, barba e capelli. Per aggiungerne uno basta una riga lì e, se serve, un gesto nuovo in `g_gesti.py`.

| File | Cosa fa |
| --- | --- |
| `gente.py` | l'elenco delle persone |
| `g_gesti.py`, `g3_gesti.py` | i gesti: dove stanno piedi, mani e attrezzo in ogni istante; le ossa non si allungano mai e la mano stringe davvero il manico |
| `p.py` | lancia i passi `u4`…`u8` (o quelli della portatrice, con `donne.py`) per una persona |
| `cupola.py` | allarga la cupola del cappello dove lascerebbe uscire la testa |
| `bimbo.py`, `u7b_bimbo.py` | dal corpo adulto vestito al bambino: scala, testa più grande, viso, spalle e collo |
| `dist8.py` | quanto la versione leggera si allontana da quella ricca |

`gesti.sh nome` mostra il gesto sul manichino, `persona.sh nome [passo]` rifà un uomo, `persona_d.sh` una donna, `foto.sh` lo fotografa da vicino e da lontano, `leggera.sh` cuoce la versione per il gioco in `v2/src/render/people/<nome>`. `coda.sh` e `coda8.sh` mettono in fila più persone.

I fotogrammi buoni vanno da `frame_start` a `frame_end`: prima di `frame_start` la stoffa non è ancora allineata al corpo.
