#!/bin/bash
# converti.sh uscita file.bin… : dai modelli leggeri ai .glb a tre livelli, in cinque processi. Dalla radice del repository.
Q=$(dirname "$0"); U="$1"; shift; mkdir -p "$U"
for i in 0 1 2 3 4; do L=(); k=0; for q in "$@"; do [ $((k%5)) = $i ] && L+=("$q"); k=$((k+1)); done; [ ${#L[@]} -gt 0 ] && (bash "$Q/blender.sh" v2/blender/comune/unity.py -- "$U" scheda=scheda_n$i.json "${L[@]}" 2>&1 | grep "KB\|Err\|File") & done; wait
