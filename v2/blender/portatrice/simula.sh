cd "$(dirname "$0")"
(bash run.sh tools/s6_dettagli.py > work/log_6.txt 2>&1) &
for n in Gonna Camicia Code; do bash run.sh tools/s5_sim.py -- $n > work/log_$n.txt 2>&1 & done; wait
grep -c DENTRO work/log_6.txt; tail -qn1 work/log_{Gonna,Camicia,Code}.txt
bash run.sh tools/s7_unisci.py | grep -E 'triangoli|altri|tallone|uguali|totale|rror'
bash run.sh tools/anello.py
