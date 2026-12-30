#!/bin/bash
# salvataggi.sh <semi...>: una partita passa dal browser al C# e torna indietro, e deve andare avanti uguale.
cd "$(dirname "$0")"; out=${TMP:-/tmp}/arrg-tracce; mkdir -p "$out"
N="node --no-warnings --experimental-strip-types --import ./carica.mjs salva.mjs"
one() { $N scrivi $1 "$out" >/dev/null && dotnet ../bin/Release/net8.0/Prove.dll riprendi $1 "$out" && $N leggi $1 "$out" >/dev/null &&
	echo "seme $1: da browser a C# $(python confronta.py "$out/$1.scrivi.js.bin" "$out/$1.scrivi.cs.bin" | head -c 600)" && echo "seme $1: da C# a browser $(python confronta.py "$out/$1.leggi.js.bin" "$out/$1.leggi.cs.bin" | head -c 600)"; }
for s in "$@"; do one $s & done; wait
