cd "$(dirname "$0")"
bash run.sh tools/u3_passo.py | grep ESTENS; bash run.sh tools/u4_vesti.py | tail -1; (bash simuomo.sh | grep scatto) & (bash run.sh tools/u6_dettagli.py | tail -1) & wait; bash run.sh tools/u7_unisci.py | grep "dove\|dopo\|totale\|rror"
