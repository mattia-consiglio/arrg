# cuoce le versioni leggere una alla volta, aspettando chi si sta ancora calcolando
cd "$(dirname "$0")"; for n in "$@"; do for i in $(seq 240); do [ -e work/p/$n/in_corso ] || break; sleep 5; done; bash leggera.sh $n; done
