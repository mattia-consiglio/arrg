"""L'elenco di ciò che cresce, cammina e affiora sulle isole."""
import piante, bestie
BESTIE = dict(cavallo=bestie.cavallo, asino=bestie.asino)
MODELLI = {**piante.PIANTE}
def costruisci(nome, ricca=True, seme=1, posa=.12):
    if nome in BESTIE: return BESTIE[nome](ricca, seme).posa(posa)
    return MODELLI[nome](ricca, seme)
