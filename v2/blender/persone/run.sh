#!/bin/bash 
set -o pipefail 
"/c/Program Files/Blender Foundation/Blender 5.3/blender.exe" -b --factory-startup --python-exit-code 1 --python "$@" 2>&1 | { grep -v "^$\|Saved\|^Fra:\|^Time\|Blender \(5\|quit\)\|Read blend\|Read prefs"  || true; }
