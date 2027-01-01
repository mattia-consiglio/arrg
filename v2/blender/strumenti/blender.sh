#!/bin/bash
# blender.sh script.py -- argomenti : Blender senza finestra. BLENDER dice dov'è il programma.
"${BLENDER:-/c/Program Files/Blender Foundation/Blender 5.3/blender.exe}" -b --factory-startup --python-exit-code 1 --python "$@" 2>&1 | grep -v -E "^$|Saved|^Fra:|^Time|Blender (5|quit)|Read blend|Read prefs|Writing|warning"
