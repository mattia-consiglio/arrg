#!/bin/bash
# gioco.sh Prepara|PC|Vulkan|Android: prepara o compila il gioco senza aprire la finestra di Unity.
Q="$(cd "$(dirname "$0")/.." && pwd)"; L="$Q/Logs/$1.log"; mkdir -p "$Q/Logs"; s=$(date +%s)
"/c/Program Files/Unity/Hub/Editor/6000.7.1f1/Editor/Unity.exe" -batchmode -quit -nographics $( [[ "$1" = Android || "$1" = Prova ]] && echo "-buildTarget Android" || echo "-buildTarget Win64" ) -projectPath "$(cygpath -w "$Q")" -executeMethod Arrg.Officina.Costruisci.$1 -logFile "$(cygpath -w "$L")" >/dev/null 2>&1; e=$?
echo "uscita $e in $(( $(date +%s) - s )) s"
grep -aE "error CS|Shader error|Shader warning|Exception:|PREPARATO|CATALOGO|COMPILATO|manca |Aborting|Error building|: error" "$L" | grep -av "shadergraph\|TOK_SHADER" | sort | uniq -c | sort -rn | cut -c1-330 | head -40; exit $e
