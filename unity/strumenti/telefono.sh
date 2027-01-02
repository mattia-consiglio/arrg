#!/bin/bash
# telefono.sh cartella [opzioni come -e viste porto,notte]: apre il gioco sul telefono, fa foto e misure e le copia qui.
S="$(cd "$(dirname "$0")/../../../strumenti" && pwd)"; a="bash $S/adb.sh"; D="$1"; shift; mkdir -p "$D"; rm -f "$D"/*.png "$D"/misure.txt
P=it.arrg.gioco; F=/sdcard/Android/data/$P/files/foto; t(){ $a shell dumpsys battery | grep temperature | tr -dc 0-9; }
bash "$S/collega.sh" >/dev/null || { echo "telefono non raggiungibile"; exit 1; }
$a shell am force-stop $P; $a shell rm -rf $F; T0=$(t); $a logcat -c
A=$($a shell cmd package resolve-activity --brief $P | tail -1 | tr -d '\r')
$a shell am start -n $A -e partita foto -e seme 1 -e foto 1 "$@" >/dev/null
for i in $(seq 90); do sleep 2; $a shell ls $F 2>/dev/null | grep -q misure.txt && break; [ $((i%5)) = 0 ] || continue; $a get-state >/dev/null 2>&1 || { echo "telefono scollegato, riprovo"; bash "$S/collega.sh" >/dev/null; continue; }; [ -z "$($a shell pidof $P)" ] && ! $a shell ls $F 2>/dev/null | grep -q misure.txt && { echo "l'app si è chiusa"; break; }; done
$a pull $F/. "$(cygpath -w "$D")" >/dev/null 2>&1; echo "batteria $T0 -> $(t) decimi di grado"; cat "$D/misure.txt"
$a logcat -d -s Unity:W | grep -vE "^-+" | cut -c1-260 | sort -k7 | uniq -c -f5 | head -${RIGHE:-12}; $a shell am force-stop $P
