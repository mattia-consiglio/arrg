#!/bin/bash
# giro.sh <secondi> <semi...>: confronta browser e C# su partite a caso, quattro alla volta.
cd "$(dirname "$0")"; export out=${TMP:-/tmp}/arrg-tracce S=$1; mkdir -p "$out"; shift
one() {
	node --no-warnings --experimental-strip-types --import ./carica.mjs traccia.mjs $1 $S "$out/$1.js.bin" >/dev/null && dotnet ../bin/Release/net8.0/Prove.dll traccia $1 $S "$out/$1.cs.bin" >/dev/null &&
		echo "seme $1: $(python confronta.py "$out/$1.js.bin" "$out/$1.cs.bin")"
}
export -f one; printf '%s\n' "$@" | xargs -P 4 -I{} bash -c 'one {}'
