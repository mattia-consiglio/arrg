# Uomo da lavoro, 1715-1725

Gli script che costruiscono in Blender 5.3.1 l'uomo ad altissima definizione: camicia di lino con le maniche rimboccate, gilet di lana aperto con diciotto bottoni, calzoni larghi, calze sopra il ginocchio, scarpe con fibbia, berretto a maglia. Non c'è ancora una versione leggera per il gioco.

Usa gli stessi materiali di partenza e gli stessi script di servizio (`luce.py`, `clay.py`, `sheet.py`) di `../portatrice`. `u1` e `u2` si lanciano una volta sola, `tuttouomo.sh` rifà il resto.

| Script | Cosa fa |
| --- | --- |
| `u1`–`u3` | corpo, scheletro a ossa fisse, camminata con le braccia che oscillano |
| `u4`, `u5` | taglio dei vestiti e simulazione: prima calzoni e camicia, poi il gilet sopra |
| `u6` | materiali, barba, capelli legati, scarpe |
| `u7` | ciclo chiuso di 36 fotogrammi, separazione degli strati, misura degli incroci, bottoni |
