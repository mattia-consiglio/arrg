import { stepOf } from './production'
import type { GoodId, Port, Stop } from './types'

/** Cosa succede alle merci lungo un giro. Lo stesso conto muove le navi e scrive le frasi delle schede. */

type PortOf = (id: number) => Port
export type Fate = 'store' | 'sell' | 'keep'

/** Il porto lavora quella merce, quindi conviene lasciarla nel suo magazzino. */
export const needs = (port: Port, good: GoodId) =>
	port.turns?.from === good || !!stepOf(port)?.from.some(([id]) => id === good)

/** Se il porto lavora già il passaggio successivo si spedisce quello, che vale di più. */
export const productOf = (port: Port): GoodId | null => stepOf(port)?.good ?? port.makes?.good ?? port.turns?.to ?? null

/** Una tappa già pronta per un porto. */
export const stopAt = (port: Port): Stop => ({ portId: port.id, deliver: 'auto', load: productOf(port), via: [] })

/** Cosa fa una nave con una merce che porta alla tappa `i`. */
export function fateAt(stops: Stop[], i: number, good: GoodId, portOf: PortOf): Fate {
	const { deliver, load, portId } = stops[i]
	if (deliver !== 'auto') return deliver
	// Qui la si carica: quella avanzata dal giro prima resta a bordo.
	if (load === good) return 'keep'
	if (needs(portOf(portId), good)) return 'store'
	for (let k = 1; k < stops.length; k++) {
		const next = stops[(i + k) % stops.length]
		if (next.load === good) break
		if (next.deliver === 'store' || (next.deliver === 'auto' && needs(portOf(next.portId), good))) return 'keep'
	}
	return 'sell'
}

export interface Trip {
	good: GoodId
	/** Posti delle tappe nell'elenco. */
	from: number
	to: number
	fate: 'store' | 'sell'
}

/** I viaggi di ogni merce, da dove si carica a dove si lascia. */
export function tripsOf(stops: Stop[], portOf: PortOf): Trip[] {
	return stops.flatMap(({ load }, from) => {
		if (!load) return []
		for (let k = 1; k < stops.length; k++) {
			const to = (from + k) % stops.length
			const fate = fateAt(stops, to, load, portOf)
			if (fate !== 'keep') return [{ good: load, from, to, fate }]
		}
		return []
	})
}
