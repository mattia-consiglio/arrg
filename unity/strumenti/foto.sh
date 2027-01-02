#!/bin/bash
# foto.sh cartella [larghezza altezza] [altre opzioni]: apre il gioco in una finestra, fa le foto delle inquadrature e chiude.
Q="$(cd "$(dirname "$0")/.." && pwd)"; D="$1"; W=${2:-1600}; H=${3:-900}; shift; shift; shift; mkdir -p "$D"; rm -f "$D"/*.png "$D"/*.jpg "$D"/misure.txt; L="$Q/Logs/foto-$(basename "$D").log"
S="$(cygpath -u "$USERPROFILE")/AppData/LocalLow/Arrg/Arrg/partite-foto"; rm -rf "$S" "$S-debug" # ogni volta una partita nuova: quella di ieri comincerebbe con "Mentre eri via"
"${ARRG:-$Q/Build/PC}/Arrg.exe" -screen-fullscreen 0 -screen-width $W -screen-height $H -partita foto -seme 1 -foto "$(cygpath -w "$(cd "$D" && pwd)")" "$@" -logFile "$(cygpath -w "$L")" >/dev/null 2>&1 & P=$!
for i in $(seq ${ATTESA:-100}); do sleep 1; kill -0 $P 2>/dev/null || break; [ $i -gt 25 ] && [ -z "$(ls "$D")" ] && { echo "nessuna foto dopo 25 s"; kill $P; break; }; done; kill $P 2>/dev/null
cat "$D/misure.txt" 2>/dev/null; grep -avi "memorysetup" "$L" | grep -aE "xception|rror:|rror in|Manca|WARNING: Shader|not supported|^  at Arrg" | sort | uniq -c | sort -rn | cut -c1-260 | head -${RIGHE:-15}
