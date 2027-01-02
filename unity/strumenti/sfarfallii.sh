#!/bin/bash
# sfarfallii.sh cartella [modelli separati da virgole] [altre opzioni]: a camera ferma misura quanto cambia la luce di ogni modello da un fotogramma all'altro.
Q="$(cd "$(dirname "$0")/.." && pwd)"; D="$1"; M="${2:-natura/abete1,natura/cespuglio1}"; shift; shift; mkdir -p "$D"; rm -f "$D"/*.jpg "$D"/misure.txt; L="$Q/Logs/sfarfallii.log"
"$Q/Build/PC/Arrg.exe" -screen-fullscreen 0 -screen-width 1200 -screen-height 800 -partita foto -seme 1 -zitta 1 -sfarfalla "$(cygpath -w "$(cd "$D" && pwd)")" -modelli "$M" "$@" -logFile "$(cygpath -w "$L")" >/dev/null 2>&1 & P=$!
for i in $(seq ${ATTESA:-110}); do sleep 1; kill -0 $P 2>/dev/null || break; done; kill $P 2>/dev/null
cat "$D/misure.txt"; grep -aE "xception|^  at Arrg" "$L" | sort | uniq -c | cut -c1-240 | head -5
