# versioni leggere, una alla volta: la scheda grafica è una sola
cd "$(dirname "$0")"; for n in "$@"; do bash run.sh tools/p.py -- $n u8_leggera > work/p/$n/l8.txt 2>&1; D=arrg/v2/src/render/people/$n; mkdir -p $D; cp work/p/$n/gioco/* $D/; echo "== $n"; grep -a "Error\|line [0-9]\|triangoli [0-9]\|incroci leggera\|rientro massimo\|fatto" work/p/$n/l8.txt | cut -c1-500; done
