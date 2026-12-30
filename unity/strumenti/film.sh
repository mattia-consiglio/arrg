#!/bin/bash
# film.sh uscita.mp4 "scena:ora:campo:secondi,..." [altre opzioni]: fa girare le scene a fotogrammi fissi e le unisce in un video. Le scene sono in Foto.cs, funzione Film.
Q="$(cd "$(dirname "$0")" && pwd)"; U="$1"; S="$2"; shift; shift; D="$(mktemp -d)"
ATTESA=${ATTESA:-110} bash "$Q/foto.sh" "$D" ${MISURA:-1600 900} -viste nessuna -film "$S" -tetto 200 "$@"
for s in ${S//,/ }; do IFS=: read -r nome ora _ <<<"$s"; ffmpeg -v error -y -framerate 30 -i "$D/film_${nome}_${ora}_%04d.jpg" -c:v libx264 -crf 20 -pix_fmt yuv420p "$D/$nome$ora.mp4" && echo "file '$nome$ora.mp4'" >>"$D/elenco.txt"; done
(cd "$D" && ffmpeg -v error -y -f concat -safe 0 -i elenco.txt -c copy -movflags +faststart tutto.mp4) && cp "$D/tutto.mp4" "$U" && ls -la "$U"; rm -rf "$D"
