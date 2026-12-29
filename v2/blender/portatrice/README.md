# Portatrice di frutta

Gli script che costruiscono in Blender 5.3.1 il modello ad altissima definizione e, da quello, la versione leggera usata nel gioco (`v2/src/render/people/portatrice/`).

Da una cartella di lavoro con gli script in `tools/` si lanciano nell'ordine `src`, `s1` … `s8`; `anello.py` misura quanto il cercine tocca testa e cesta; `frutta.py` misura i frutti e quanto sporgono dall’orlo, `tocca.py` cerca frutti che attraversano cesta, mano o altri frutti; `tutto.sh` rifà i passi da `s4` in poi, con le tre stoffe simulate in parallelo. `run.sh` è solo la chiamata a Blender in background.

| Script | Cosa fa |
| --- | --- |
| `src`, `s1`–`s3` | camminata di partenza, corpo, scheletro a ossa fisse, passo con i piedi fermi a terra |
| `s4`, `s5` | vestiti e simulazione delle stoffe |
| `s6` | materiali, capelli, sandali, cesta e frutta a misura vera, su un falso fondo poco sotto l’orlo |
| `s7` | ciclo chiuso di 36 fotogrammi e misura delle compenetrazioni |
| `s8` | versione leggera: triangoli ridotti, immagini cotte, tabella delle 18 pose |

Materiali di partenza, da scaricare a parte, entrambi CC0:

- corpo: Human Base Meshes v1.4.1, Blender Studio (cartella `hbm/`)
- camminata: Universal Animation Library 2, Quaternius (cartella `ual2/`), `Walk_Carry_Loop`
