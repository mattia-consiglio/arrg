#!/bin/bash
# robot.sh cartella [larghezza altezza] [altre opzioni]: il gioco si gioca da solo seguendo il dito. Con SEGUITA=1 riprende la partita salvata della prova.
Q="$(cd "$(dirname "$0")/.." && pwd)"; D="$1"; W=${2:-1600}; H=${3:-900}; shift 3 2>/dev/null || shift $#; mkdir -p "$D"; rm -f "$D"/*.jpg "$D"/robot.txt; N=robot-$(basename "$D"); L="$Q/Logs/$N.log"
S="$(cygpath -u "$USERPROFILE")/AppData/LocalLow/Arrg/Arrg/partite-$N"; [ -n "$SEGUITA" ] || rm -rf "$S"
"$Q/Build/PC/Arrg.exe" -screen-fullscreen 0 -screen-width $W -screen-height $H -partita $N -seme 1 -robot "$(cygpath -w "$(cd "$D" && pwd)")" "$@" -logFile "$(cygpath -w "$L")" >/dev/null 2>&1 & P=$!
for i in $(seq ${ATTESA:-100}); do sleep 1; kill -0 $P 2>/dev/null || break; done; kill $P 2>/dev/null
cat "$D/robot.txt" 2>/dev/null; grep -aE "xception|^  at Arrg|Salvataggio" "$L" | sort | uniq -c | sort -rn | cut -c1-240 | head; ls -la "$S" 2>/dev/null
