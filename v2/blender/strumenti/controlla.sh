#!/bin/bash
# controlla.sh cartella : buchi, sagoma e facce doppie di tutti i .glb, in otto processi. Dalla radice del repository.
Q=$(dirname "$0"); for i in 0 1 2 3 4 5 6 7; do bash "$Q/blender.sh" v2/blender/comune/controllo.py -- "$@" parte=$i/8 2>&1 | grep "ESITO\|rror" & done; wait
