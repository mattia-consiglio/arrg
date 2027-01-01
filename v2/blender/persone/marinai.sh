# la gente di bordo (timoniere, cannoniere, vedetta): prepara una cartella di lavoro a parte e le aggiunge alle altre, senza toccarle.
# marinai.sh cartella_della_catena cartella_nuova ; poi, nella nuova: gesti.sh, persona.sh, leggera.sh come per tutti
set -e; Q=$(cd "$(dirname "$0")" && pwd); D=$1; N=$2; mkdir -p "$N/tools" "$N/work/p" "$N/work/uomo" "$N/out/g" "$N/arrg/v2/src/render/people"
cp "$D"/work/walk.json "$N/work/"; cp "$D"/work/uomo/1_corpo.blend "$D"/work/uomo/2_scheletro.blend "$D"/work/uomo/forma.npz "$N/work/uomo/"; cp "$D"/tools/*.py "$N/tools/"; cp "$D"/*.sh "$N/"; cp "$Q"/*.py "$N/tools/"
cat "$Q/marinai_gente.py" >> "$N/tools/gente.py"; { echo; echo 'OCCHIO=V((-.033,-.148,1.574))'; cat "$Q/marinai_gesti.py"; } >> "$N/tools/g_gesti.py"
cd "$N"; python - <<'P'
# senza gilet e a braccia alzate la camicia tira sul fianco: qui la pelle resta sotto
f='tools/u7_unisci.py'; s=open(f,encoding='utf8').read(); a="    if FU=='Grembiule': # dove tocca"; assert s.count(a)==1
s=s.replace(a,"    if not FU:\n        alti=np.setdiff1d(np.arange(len(xc)),np.array(list(basso)))\n        for it in range(16): push(xc,tb,.0035,'Camicia',alti,mx=.03)\n"+a); open(f,'w',encoding='utf8',newline='\n').write(s)
# gli attrezzi di bordo hanno bisogno di più triangoli del solito
f='tools/u8_leggera.py'; s=open(f,encoding='utf8').read(); a="TGT={**{n:QUANTI.get"; assert s.count(a)==1
s=s.replace(a,"QUANTI.update({'Ruota':1700,'Pedana':90,'Redine sinistra':300,'Redine destra':300,'Colonnine':640,'Tamburo':420,'Cime':72,'Buttafuoco':900,'Cannocchiale':620})\n"+a); open(f,'w',encoding='utf8',newline='\n').write(s)
P
