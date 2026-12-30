#!/bin/bash
# dito.sh foto.png [x y ...]: tocca il telefono in quei punti (pixel dello schermo), un secondo e mezzo fra l'uno e l'altro, poi fotografa. Solo con Arrg davanti.
S="$(cd "$(dirname "$0")/../../../strumenti" && pwd)"; a="bash $S/adb.sh"; F="$1"; shift
davanti(){ $a shell "dumpsys activity activities | grep topResumedActivity" | grep -q it.arrg.gioco; }
davanti || { echo "Arrg non è davanti"; exit 1; }
while [ $# -ge 2 ]; do davanti || { echo "Arrg non è più davanti"; exit 1; }; $a shell input tap $1 $2; shift 2; sleep 1.5; done
davanti && $a exec-out screencap -p > "$F"
