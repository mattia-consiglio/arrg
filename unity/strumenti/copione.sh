#!/bin/bash
# copione.sh file.txt [larghezza altezza] [altre opzioni]: usa il gioco con dita finte, un gesto per riga. Foto e diario finiscono accanto al file.
# tocca x y | tocca "scritta" | trascina x y x y secondi | pizzica da a secondi | aspetta secondi | gira gradi secondi | insieme quanto secondi | scorri quanto secondi | scuoti | foto nome   (posizioni da 0 a 1, da sinistra e dall'alto)
# "-scheda modelli.navi.bomb6" comincia dalla mostra dei modelli, "-scheda debug" dal menu di debug.
Q="$(cd "$(dirname "$0")/.." && pwd)"; F="$(cd "$(dirname "$1")" && pwd)/$(basename "$1")"; W=${2:-1200}; H=${3:-540}; shift 3 2>/dev/null || shift $#; N=copione-$(basename "$F" .txt); L="$Q/Logs/$N.log"
S="$(cygpath -u "$USERPROFILE")/AppData/LocalLow/Arrg/Arrg/partite-$N"; rm -rf "$S" "$S-debug"
# Due finestre insieme si rubano i tocchi: si aspetta che l'altra finisca.
for i in $(seq 240); do tasklist | grep -qi "^Arrg.exe" || break; sleep 1; done
"${ARRG:-$Q/Build/PC}/Arrg.exe" -screen-fullscreen 0 -screen-width $W -screen-height $H -partita $N -seme 1 -zitta 1 -copione "$(cygpath -w "$F")" "$@" -logFile "$(cygpath -w "$L")" >/dev/null 2>&1 & P=$!
for i in $(seq ${ATTESA:-70}); do sleep 1; kill -0 $P 2>/dev/null || break; done; kill $P 2>/dev/null
cat "$(dirname "$F")/diario.txt"; grep -aE "xception|^  at Arrg" "$L" | sort | uniq -c | sort -rn | cut -c1-240 | head
