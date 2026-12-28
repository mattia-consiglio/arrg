import { GOOD_IDS } from './data'
import { reserveOf } from './materials'
import { outputOf, stepOf } from './production'
import { offersOf, wantsOf } from './smuggling'
import type { GoodId, Port, Stop } from './types'

/** Cosa succede alle merci lungo un giro. Lo stesso conto muove le navi e scrive le frasi delle schede. */

type PortOf = (id: number) => Port
export type Fate = 'store' | 'sell' | 'keep'

/** Il porto lavora quella merce, quindi conviene lasciarla nel suo magazzino. */
export const needs = (port: Port, good: GoodId) =>
	port.turns?.from === good || !!stepOf(port)?.from.some(([id]) => id === good)

/** Cosa ne fa il porto, null se non la lavora. */
export const madeWith = (port: Port, good: GoodId): GoodId | null =>
	port.turns?.from === good ? port.turns.to : stepOf(port)?.from.some(([id]) => id === good) ? stepOf(port)!.good : null

/** Se il porto lavora già il passaggio successivo si spedisce quello, che vale di più. */
export const productOf = (port: Port): GoodId | null => stepOf(port)?.good ?? port.makes?.good ?? port.turns?.to ?? null

/** Le merci che nascono in quel porto. */
export const makesHere = (port: Port): GoodId[] => [outputOf(port), stepOf(port)].flatMap(o => (o ? [o.good] : []))

/** Ciò che una nave può caricare lì: quello che il porto produce e quello che ha in magazzino da parte. */
export const loadsAt = (port: Port): GoodId[] => {
	if (port.owner === 'enemy') return offersOf(port)
	const made = makesHere(port)
	return [...made, ...GOOD_IDS.filter(id => !made.includes(id) && port.stock[id] - reserveOf(port, id) >= 1 && !needs(port, id))]
}

/** Una tappa già pronta per un porto. */
export const stopAt = (port: Port): Stop => ({ portId: port.id, deliver: 'auto', load: productOf(port), via: [] })

/** Vero se una merce portata lì ci resta, comprata o messa in magazzino. */
const accepts = ({ deliver, load, portId }: Stop, good: GoodId, portOf: PortOf) => {
	const port = portOf(portId)
	if (port.owner === 'enemy') return deliver !== 'keep' && load !== good && wantsOf(port).includes(good)
	return deliver === 'store' || (deliver !== 'keep' && load !== good && port.buys.includes(good))
}

/** Cosa fa una nave con una merce che porta alla tappa `i`. */
export function fateAt(stops: Stop[], i: number, good: GoodId, portOf: PortOf): Fate {
	const { deliver, load, portId } = stops[i]
	// In un porto nemico non c'è un magazzino del giocatore: o si vende, o resta a bordo.
	if (portOf(portId).owner === 'enemy') return accepts(stops[i], good, portOf) ? 'sell' : 'keep'
	if (deliver === 'store' || deliver === 'keep') return deliver
	const port = portOf(portId)
	// Una merce che nessuna tappa vuole si lascia in magazzino, invece di occupare la stiva per sempre.
	const wanted = stops.some((stop, k) => k !== i && accepts(stop, good, portOf)) ? 'keep' : 'store'
	if (deliver === 'sell') return port.buys.includes(good) ? 'sell' : wanted
	// Qui la si carica: quella avanzata dal giro prima resta a bordo.
	if (load === good) return wanted
	if (needs(port, good)) return 'store'
	for (let k = 1; k < stops.length; k++) {
		const next = stops[(i + k) % stops.length]
		if (next.load === good) break
		if (next.deliver === 'store' || (next.deliver === 'auto' && needs(portOf(next.portId), good))) return 'keep'
	}
	return port.buys.includes(good) ? 'sell' : wanted
}

/** In quante tappe si vende ancora una merce prima di ricaricarla, contando la `i`: ognuna ne riceve una parte uguale. */
export function salesFrom(stops: Stop[], i: number, good: GoodId, portOf: PortOf) {
	let count = 1
	for (let k = 1; k < stops.length; k++) {
		const next = (i + k) % stops.length
		if (stops[next].load === good) break
		if (fateAt(stops, next, good, portOf) === 'sell') count++
	}
	return count
}

export interface Trip {
	good: GoodId
	/** Posti delle tappe nell'elenco. */
	from: number
	to: number
	fate: 'store' | 'sell'
}

/** I viaggi di ogni merce, da dove si carica a dove si lascia. Ciò che si vende si divide tra le tappe che lo comprano. */
export function tripsOf(stops: Stop[], portOf: PortOf): Trip[] {
	return stops.flatMap(({ load }, from) => {
		if (!load) return []
		const trips: Trip[] = []
		for (let k = 1; k < stops.length; k++) {
			const to = (from + k) % stops.length
			if (stops[to].load === load) break
			const fate = fateAt(stops, to, load, portOf)
			if (fate === 'keep' || (fate === 'store' && !accepts(stops[to], load, portOf))) continue
			trips.push({ good: load, from, to, fate })
			if (fate === 'store') break
		}
		return trips
	})
}

/** Toglie i carichi che nessuna tappa prenderebbe. */
export const trimmed = (stops: Stop[], portOf: PortOf): Stop[] => {
	const trips = tripsOf(stops, portOf)
	return stops.map((stop, i) => (stop.load && !trips.some(t => t.from === i) ? { ...stop, load: null } : stop))
}

/**
 * Aggiunge a un giro il trasporto di una merce da un porto a un altro. Chi consegna torna con ciò che
 * produce, se al porto di partenza serve.
 */
export function withTrip(stops: Stop[], good: GoodId, fromId: number, toId: number, portOf: PortOf): Stop[] {
	const empty = (portId: number): Stop => ({ portId, deliver: 'auto', load: null, via: [] })
	// Un mercantile fermo non ha ancora un giro: comincia da qui.
	const next = stops.length > 1 ? stops.map(stop => ({ ...stop, via: [] as Stop['via'] })) : []
	let from = next.findIndex(s => s.portId === fromId)
	if (from < 0) from = next.push(empty(fromId)) - 1
	// Il minimo valeva per la merce di prima.
	if (next[from].load !== good) next[from] = { ...next[from], load: good, least: undefined }
	if (!next.some(s => s.portId === toId)) next.splice(from + 1, 0, empty(toId))
	const to = next.find(s => s.portId === toId)!
	if (to.load === good) to.load = null
	// Da un porto nemico non si compra niente senza averlo chiesto.
	const back = portOf(toId).owner === 'enemy' ? null : productOf(portOf(toId))
	if (!to.load && !to.collect && back && (portOf(fromId).owner === 'enemy' ? wantsOf(portOf(fromId)) : portOf(fromId).buys).includes(back) && !makesHere(portOf(fromId)).includes(back)) to.load = back
	return next
}

/** Il giro comincia sempre da un porto del giocatore: lì l'oro raccolto diventa suo. Null se non ne tocca nessuno. */
export function homeFirst(stops: Stop[], portOf: PortOf): Stop[] | null {
	const home = stops.findIndex(s => portOf(s.portId).owner === 'player')
	return home < 0 ? null : [...stops.slice(home), ...stops.slice(0, home)]
}
