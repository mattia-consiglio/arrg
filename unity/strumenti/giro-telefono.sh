#!/bin/bash
# giro-telefono.sh Tour|Presets|Items cartella [altre opzioni -e nome valore]: fa una prova di velocità sul telefono e copia qui i risultati.
S="$(cd "$(dirname "$0")/../../../strumenti" && pwd)"; a="bash $S/adb.sh"; G=$1; D="$2"; shift 2; mkdir -p "$D"; rm -f "$D"/rapporto.txt "$D"/*.jpg
P=it.arrg.gioco; F=/sdcard/Android/data/$P/files; caldo(){ $a shell "dumpsys battery | grep temperature; dumpsys thermalservice | grep -E 'Thermal Status|HAL Ready' | head -1" | tr -d '\r\n'; }
$a shell am force-stop $P; $a shell rm -f $F/rapporto.txt $F/risultati.jpg; $a logcat -c; echo "prima: $(caldo)"
A=$($a shell cmd package resolve-activity --brief $P | tail -1 | tr -d '\r')
$a shell am start -n $A -e partita giro -e zitta 1 -e senzafoto 1 -e giro $G -e girofoto $F "$@" >/dev/null
for i in $(seq ${ATTESA:-300}); do sleep 1; [ $((i%4)) = 0 ] || continue; $a shell ls $F 2>/dev/null | grep -q risultati.jpg && { sleep 1; break; }; $a get-state >/dev/null 2>&1 || { bash "$S/collega.sh" >/dev/null; continue; }; [ -z "$($a shell pidof $P)" ] && { sleep 3; $a get-state >/dev/null 2>&1 || continue; echo "l app si è chiusa dopo $i s"; break; }; done
echo "dopo: $(caldo)"; for f in rapporto.txt risultati.jpg; do $a pull $F/$f "$(cygpath -w "$D")\\$f" >/dev/null 2>&1; done
$a shell am force-stop $P; cat "$D/rapporto.txt"; $a logcat -d -s Unity:W | grep -vE "^-+" | cut -c1-220 | sort -k7 | uniq -c -f5 | head -8
