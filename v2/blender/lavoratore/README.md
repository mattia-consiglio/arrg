# Uomo da lavoro, 1715-1725

Gli script che costruiscono in Blender 5.3.1 l'uomo ad altissima definizione: camicia di lino con le maniche rimboccate, gilet di lana aperto con diciotto bottoni, calzoni larghi, calze sopra il ginocchio, scarpe con fibbia, berretto a maglia. La versione leggera per il gioco la fa `u8`.

Usa gli stessi materiali di partenza e gli stessi script di servizio (`luce.py`, `clay.py`, `sheet.py`) di `../portatrice`. `u1` e `u2` si lanciano una volta sola, `tuttouomo.sh` rifà il resto.

| Script | Cosa fa |
| --- | --- |
| `u1`–`u3` | corpo, scheletro a ossa fisse, camminata con le braccia che oscillano |
| `u4`, `u5` | taglio dei vestiti e simulazione: prima calzoni e camicia, poi il gilet sopra |
| `u6` | materiali, barba, capelli legati, scarpe |
| `u7` | ciclo chiuso di 36 fotogrammi, separazione degli strati, misura degli incroci, bottoni |
| `u8` | versione leggera: circa 11 mila triangoli, dettaglio cotto in due immagini, passo in una tabella di posizioni (`v2/src/render/people/lavoratore`) |

Le rifiniture comuni (pieghe pizzicate, orli, rilievo) stanno in `../portatrice/rifinisci.py`.
