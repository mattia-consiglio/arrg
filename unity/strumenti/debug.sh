#!/bin/bash
# debug.sh cartella [larghezza altezza] [altre opzioni]: sblocca il debug, cambia la copia, torna alla partita vera e controlla che sia rimasta com'era.
Q="$(cd "$(dirname "$0")/.." && pwd)"; D="$1"; W=${2:-1200}; H=${3:-540}; shift 3 2>/dev/null || shift $#; mkdir -p "$D"; rm -f "$D"/*.jpg "$D"/diario.txt; N=provadebug-$(basename "$D"); L="$Q/Logs/$N.log"
S="$(cygpath -u "$USERPROFILE")/AppData/LocalLow/Arrg/Arrg/partite-$N"; rm -rf "$S" "$S-debug"
"$Q/Build/PC/Arrg.exe" -screen-fullscreen 0 -screen-width $W -screen-height $H -partita $N -seme 1 -zitta 1 -provadebug "$(cygpath -w "$(cd "$D" && pwd)")" "$@" -logFile "$(cygpath -w "$L")" >/dev/null 2>&1 & P=$!
for i in $(seq ${ATTESA:-70}); do sleep 1; kill -0 $P 2>/dev/null || break; done; kill $P 2>/dev/null
cat "$D/diario.txt"; grep -aE "xception|^  at Arrg|Salvataggio" "$L" | sort | uniq -c | sort -rn | cut -c1-240 | head
