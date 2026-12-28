import { loadBearer, type Bearer } from '../render/bearer'

/** I modelli che arrivano da un file: si aspettano prima di disegnare il catalogo. */
export let bearer: Bearer | null = null
export const ready = loadBearer().then(
	loaded => void (bearer = loaded),
	(error: unknown) => console.error('La portatrice non si è caricata', error),
)
