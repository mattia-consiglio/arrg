# lancia uno script dell'uomo o della donna sulla cartella di un'altra persona: p.py -- nome script [argomenti]
import sys,os
i=sys.argv.index('--'); nome,scr=sys.argv[i+1:i+3]; os.environ['GENTE']=nome; sys.argv=sys.argv[:i+1]+sys.argv[i+3:]; sys.path.insert(0,os.path.abspath('tools'))
t=open(f'tools/{scr}.py',encoding='utf8').read()
if scr!='g3_gesti': t=t.replace('work/uomo/fin/lavoratore',f'work/p/{nome}/fin/{nome}').replace('work/uomo',f'work/p/{nome}')
from gente import CHI
if CHI.get(nome,{}).get('base')=='d':
    import donne
    if scr[0]=='s': t=donne.donna(scr,t,nome)
    if scr=='u8_leggera': t=donne.leggera(donne.togli_coda(t))
if scr=='u8_leggera' and CHI.get(nome,{}).get('eta') and CHI[nome].get('base')=='u': i_=t.index('# la coda di capelli'); t=t[:i_]+t[t.index('# superfici morbide per tutti',i_):]; t=t.replace("'Nastro',",'',1).replace("hi+=[O['Capelli'],O['Barba']]","hi+=[O['Capelli']]")
exec(compile(t,scr+'.py','exec'),{'__name__':'__main__'})
