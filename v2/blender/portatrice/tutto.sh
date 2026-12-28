cd "$(dirname "$0")"
bash run.sh tools/s4_vesti.py | head -1
(bash run.sh tools/s6_dettagli.py > work/log_6.txt 2>&1) &
for n in Gonna Camicia Code; do bash run.sh tools/s5_sim.py -- $n > work/log_$n.txt 2>&1 & done; wait
grep -c DENTRO work/log_6.txt; tail -qn1 work/log_{Gonna,Camicia,Code}.txt
bash run.sh tools/s7_unisci.py | grep -E 'triangoli|altri|tallone|uguali|totale|rror'
bash run.sh tools/s8_leggera.py > work/log_8.txt 2>&1; grep -vi -E 'warn|Info' work/log_8.txt | cut -c1-600
cp work/gioco/* arrg/v2/src/render/people/portatrice/
