#!/bin/bash
# avvio.sh volte [opzioni]: quanto ci mette il gioco ad aprirsi sul PC, passo per passo. Serve una partita sua, senza audio.
Q="$(cd "$(dirname "$0")/.." && pwd)"; N=${1:-3}; shift
for i in $(seq $N); do L="$Q/Logs/avvio$i.log"; rm -f "$L"
"${ARRG:-$Q/Build/PC}/Arrg.exe" -screen-fullscreen 0 -screen-width 1600 -screen-height 900 -partita avvio -zitta 1 "$@" -logFile "$(cygpath -w "$L")" >/dev/null 2>&1 & P=$!
for s in $(seq 40); do sleep 1; grep -aq "^avvio:" "$L" 2>/dev/null && break; done; sleep 1; kill $P 2>/dev/null; grep -a "^avvio:" "$L"; done
