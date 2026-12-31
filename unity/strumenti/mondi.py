"""mondi.py elenco.txt: scrive in Regole/WorldsList.cs i mondi senza difetti trovati da `Prove mondi impronte.txt elenco.txt primo quanti`."""
import os, sys
righe = sorted({r.strip() for r in open(sys.argv[1], encoding='utf8') if r.count('|') > 2}, key=lambda r: int(r.split('|')[1]))
qui = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'Assets', 'Arrg', 'Regole', 'WorldsList.cs')
with open(qui, 'w', encoding='utf8', newline='\n') as f:
    f.write('namespace Arrg.Regole\n{\n    // Scritto da strumenti/mondi.py con i mondi trovati da "Prove mondi": non si cambia a mano.\n    public static partial class Worlds\n    {\n        static readonly string[] Rows =\n        {\n')
    f.writelines(f'            "{r}",\n' for r in righe)
    f.write('        };\n    }\n}\n')
print(len(righe), 'mondi')
