# una donna intera: persona_d.sh nome [da quale passo]
cd "$(dirname "$0")"; n=$1; da=${2:-3}; L=work/p/$n; mkdir -p $L; P="bash run.sh tools/p.py -- $n"
[ $da -le 3 ] && $P g3_gesti > $L/l3.txt 2>&1
[ $da -le 4 ] && $P s4_vesti > $L/l4.txt 2>&1
[ $da -le 5 ] && { for s in Gonna Camicia Code; do $P u5_sim $s > $L/l5$s.txt 2>&1 & done; $P s6_dettagli > $L/l6.txt 2>&1; wait; }
[ $da -eq 6 ] && $P s6_dettagli > $L/l6.txt 2>&1
[ $da -le 7 ] && $P s7_unisci > $L/l7.txt 2>&1
echo "== $n"; cat $L/l?*.txt | grep -a "Error\|line [0-9]\|^triangoli\|^altri\|^grembiule\|tallone\|differenza" | cut -c1-900
