#!/bin/bash
# spegni.sh [volte]: chiude il gioco di forza in momenti diversi e misura quanti secondi di partita si perdono. Usa una partita sua.
Q="$(cd "$(dirname "$0")/.." && pwd)"; S="$(cygpath -u "$USERPROFILE")/AppData/LocalLow/Arrg/Arrg/partite-spegni"; rm -rf "$S"
for n in $(seq ${1:-6}); do
  "$Q/Build/PC/Arrg.exe" -screen-fullscreen 0 -screen-width 640 -screen-height 360 -partita spegni -seme 1 -zitta 1 -logFile "$(cygpath -w "$Q/Logs/spegni.log")" >/dev/null 2>&1 & P=$!
  sleep "$((16 + n)).$((n * 17 % 10))"; kill -9 $P; F=$(date +%s%3N); wait $P 2>/dev/null
  python - "$(cygpath -m "$S")" $F <<'P'
import json,sys,os
d,f=sys.argv[1],int(sys.argv[2]); g=json.load(open(d+'/partita.json',encoding='utf8'))['save']
json.load(open(d+'/partita-prima.json',encoding='utf8')) if os.path.exists(d+'/partita-prima.json') else None
print('persi %.1f s, ora del gioco %.1f, oro %s, file %s' % ((f-g['at'])/1000, g['time'], g['player']['gold'], sorted(os.listdir(d))))
P
done; grep -aE "xception|Salvataggio" "$Q/Logs/spegni.log" | head
