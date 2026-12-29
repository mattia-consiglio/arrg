# una persona intera, dal gesto alla versione leggera: persona.sh nome [da quale passo]
cd "$(dirname "$0")"; n=$1; da=${2:-3}; L=work/p/$n; mkdir -p $L; P="bash run.sh tools/p.py -- $n"
[ $da -le 3 ] && $P g3_gesti > $L/l3.txt 2>&1
[ $da -le 4 ] && $P u4_vesti > $L/l4.txt 2>&1
if [ $da -le 5 ]; then
  ($P u6_dettagli > $L/l6.txt 2>&1) & ($P u5_sim Calzoni > $L/l5a.txt 2>&1) & ($P u5_sim Camicia > $L/l5b.txt 2>&1) & wait
  F=$(python -c "import sys; sys.path.insert(0,'tools'); from gente import CHI; c=CHI['$n']; print('Grembiule' if c.get('grembiule') else 'Gilet' if c.get('gilet',1) else '')")
  [ -n "$F" ] && $P u5_sim $F > $L/l5c.txt 2>&1
fi
[ $da -eq 6 ] && $P u6_dettagli > $L/l6.txt 2>&1
[ $da -le 7 ] && $P u7_unisci > $L/l7.txt 2>&1
echo "== $n"; cat $L/l?*.txt | grep -a "Error\|line [0-9]\|scatto\|^dopo\|^dove" | cut -c1-900
