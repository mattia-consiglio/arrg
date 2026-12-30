from edifici import EDIFICI, SEMI
BESTIE = {}
def costruisci(nome, ricca=True, seme=1, posa=0): return EDIFICI[nome](ricca, SEMI.get(nome, {}).get(seme, seme))
