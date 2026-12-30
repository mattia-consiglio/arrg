#!/bin/bash
# giro.sh <secondi> <semi...>: confronta browser e C# su partite a caso.
cd "$(dirname "$0")"; out=${TMP:-/tmp}/arrg-tracce; mkdir -p "$out"; s=$1; shift
for seed in "$@"; do
	echo "== seme $seed"
	node --no-warnings --experimental-strip-types --import ./carica.mjs traccia.mjs $seed $s "$out/$seed.js.bin" || exit 1
	dotnet ../bin/Release/net8.0/Prove.dll traccia $seed $s "$out/$seed.cs.bin" || exit 1
	python confronta.py "$out/$seed.js.bin" "$out/$seed.cs.bin"
done
