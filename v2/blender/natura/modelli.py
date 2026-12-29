"""L'elenco di ciò che cresce, cammina e affiora sulle isole."""
import piante
MODELLI = {**piante.PIANTE}
def costruisci(nome, ricca=True, seme=1): return MODELLI[nome](ricca, seme)
