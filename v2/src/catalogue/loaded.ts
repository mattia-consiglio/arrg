import { walker, type Walker } from '../render/walkers'

/** Le persone arrivate da un file: si caricano solo quando si guarda la loro scheda. */
export const walkers = new Map<string, Walker>()
export const bring = async (name: string) => void walkers.set(name, await walker(name))
