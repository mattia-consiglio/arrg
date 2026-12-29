# rifà l'ultimo passo di alcune persone, due alla volta, poi libera la cottura
cd "$(dirname "$0")"; for n in "$@"; do touch work/p/$n/in_corso; done
printf '%s\n' "$@" | xargs -P 2 -I{} bash -c 'n={}; bash persona.sh $n 7 > work/p/$n.esito 2>&1; bash foto.sh $n >/dev/null 2>&1; rm -f work/p/$n/in_corso; echo "$(date +%H:%M) $n rifatto"'
