# tutta la coda, N alla volta: coda.sh N nome:passo …  (d-nome per le donne)
cd "$(dirname "$0")"; N=$1; shift
printf '%s\n' "$@" | xargs -P $N -I{} bash -c 'q={}; n=${q%%:*}; p=${q##*:}; case $n in d-*) n=${n#d-}; S=persona_d.sh;; *) S=persona.sh;; esac; bash $S $n $p > work/p/$n.esito 2>&1; bash foto.sh $n > /dev/null 2>&1; echo "$(date +%H:%M) $n finito"'
