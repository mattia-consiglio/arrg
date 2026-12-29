cd "$(dirname "$0")"
for n in Calzoni Camicia; do bash run.sh tools/u5_sim.py -- $n > work/uomo/log_$n.txt 2>&1 & done; wait
bash run.sh tools/u5_sim.py -- Gilet > work/uomo/log_Gilet.txt 2>&1
tail -n 4 work/uomo/log_*.txt
