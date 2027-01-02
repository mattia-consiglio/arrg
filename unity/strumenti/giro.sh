#!/bin/bash
# giro.sh Tour|Presets|Items cartella [larghezza altezza] [altre opzioni]: fa una prova di velocità sul PC e scrive risultati e foto.
Q="$(cd "$(dirname "$0")/.." && pwd)"; G=$1; D="$2"; W=${3:-1600}; H=${4:-900}; shift 4 2>/dev/null || shift $#; mkdir -p "$D"; rm -f "$D"/*.jpg "$D"/rapporto.txt; L="$Q/Logs/giro-$(basename "$D").log"
"$Q/Build/PC/Arrg.exe" -screen-fullscreen 0 -screen-width $W -screen-height $H -partita giro -zitta 1 -giro $G -girofoto "$(cygpath -w "$(cd "$D" && pwd)")" "$@" -logFile "$(cygpath -w "$L")" >/dev/null 2>&1 & P=$!
for i in $(seq ${ATTESA:-300}); do sleep 1; kill -0 $P 2>/dev/null || break; done; kill $P 2>/dev/null
cat "$D/rapporto.txt"; grep -aE "xception|^  at Arrg" "$L" | sort | uniq -c | sort -rn | cut -c1-240 | head
