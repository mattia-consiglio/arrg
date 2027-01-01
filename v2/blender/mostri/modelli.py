from mostri import MOSTRI
BESTIE = MOSTRI
def costruisci(nome, ricca=True, seme=1, posa=.12): return MOSTRI[nome](ricca, seme).posa(posa)
