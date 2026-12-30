#!/bin/bash
# copione-telefono.sh file.txt cartella [altre opzioni -e nome valore]: come copione.sh, ma sul telefono e in una partita di prova. Il telefono rifiuta i tocchi mandati dal PC: le dita finte sono dentro al gioco.
S="$(cd "$(dirname "$0")/../../../strumenti" && pwd)"; a="bash $S/adb.sh"; F="$1"; D="$2"; shift 2; mkdir -p "$D"; P=it.arrg.gioco; Q=/sdcard/Android/data/$P/files/copione; N=copione-$(basename "$F" .txt)
bash "$S/collega.sh" >/dev/null || { echo "telefono non raggiungibile"; exit 1; }
$a shell "dumpsys activity activities | grep topResumedActivity" | grep -q $P && { echo "il gioco è già aperto"; exit 1; }
$a shell "rm -rf $Q; mkdir -p $Q"; $a push "$(cygpath -m "$F")" $Q/copione.txt >/dev/null 2>&1; $a logcat -c
A=$($a shell cmd package resolve-activity --brief $P | tail -1 | tr -d '\r'); $a shell am start -n $A -e partita $N -e seme 1 -e zitta 1 -e copione $Q/copione.txt "$@" >/dev/null
for i in $(seq ${ATTESA:-70}); do sleep 1; [ $((i%5)) = 0 ] && [ -z "$($a shell pidof $P)" ] && break; done; $a shell am force-stop $P
$a pull $Q/. "$(cygpath -m "$D")" >/dev/null 2>&1; cat "$D/diario.txt"; $a logcat -d -s Unity:E | grep -vE "^-+" | cut -c1-200 | head -8
