import { GOODS, isAmmo, statsFor } from './data'
import type { Game } from './game'
import { madeWith, makesHere, tripsOf, withTrip, type Trip } from './itinerary'
import { lackingOf, reserveOf } from './materials'
import { distance } from './path'
import { NIGHT_SHARE } from './monsters'
import { balanceOf, isWorking, missingFor, NIGHT_PACE, outputOf, stepOf } from './production'
import { sellPrice } from './progress'
import type { GoodId, Port, Route, Stop } from './types'

/** Le rotte da proporre a chi ha scelto una merce, dalla più utile. */

export interface Reason {
	/** `stopped`: chi la lavora è fermo. `build`: serve per un miglioramento. `arms`: mancano palle alla scorta. `full`: chi la produce non ha più posto. */
	kind: 'stopped' | 'build' | 'arms' | 'full' | 'works' | 'sell'
	port: Port
	/** Unità che servono, per i miglioramenti. */
	amount: number
}

export interface Suggestion {
	from: number
	to: number
	reasons: Reason[]
	/** Cosa riporta indietro. */
	back: GoodId | null
	/** Durata e probabilità di un giro intero. */
	seconds: number
	chance: number
	/** Oro che rende un giro, a occhio. */
	gold: number
	/** Una parte arriva solo dopo che il porto ha lavorato la merce. */
	later: boolean
	/** Navi che fanno già questo trasporto. */
	served: number
}

/** Ritmo medio tra giorno e notte: la stima non deve cambiare con l'ora. */
const AVERAGE = 1 - NIGHT_SHARE * (1 - NIGHT_PACE)
const MOST = 4
/** Quanto pesa ogni motivo: far ripartire un porto viene prima di tutto. */
const URGENCY: Record<Reason['kind'], number> = { stopped: 4, build: 3, arms: 3, full: 2, works: 0, sell: 0 }

/** Ciò che è già pronto da spedire. */
const spareOf = (port: Port, good: GoodId) => Math.max(0, port.stock[good] - reserveOf(port, good))

/** Unità che un porto può dare a ogni giro: ciò che avanza mentre la nave è via, o la scorta se non la produce. */
function supply(port: Port, good: GoodId, seconds: number) {
	const output = [outputOf(port), stepOf(port)].find(o => o?.good === good)
	const spare = spareOf(port, good)
	if (!output || missingFor(port, output)) return spare
	const left = balanceOf({ ...port, pace: AVERAGE }).find(b => b.good === good)?.left ?? 0
	return left > 0 ? (left * seconds) / 60 : spare
}

/** Quanto vale una unità dove arriva: il prezzo, oppure la sua parte di ciò che il porto ne fa. */
function worth(port: Port, { good, fate }: Trip) {
	const made = fate === 'store' && madeWith(port, good)
	if (!made) return fate === 'sell' ? sellPrice(good, port) : 0
	const { from } = [outputOf(port), stepOf(port)].find(o => o?.good === made)!
	const total = from.reduce((sum, [id, ratio]) => sum + ratio * sellPrice(id, port), 0)
	return (sellPrice(made, port) * sellPrice(good, port)) / total
}

function reasonsFor(from: Port, to: Port, good: GoodId): Reason[] {
	const made = madeWith(to, good)
	const maker = made && [outputOf(to), stepOf(to)].find(o => o?.good === made)
	const lacking = lackingOf(to, good)
	const main = outputOf(from)
	const list: Reason[] = []
	if (maker && maker.perMinute > 0 && missingFor(to, { ...maker, from: maker.from.filter(([id]) => id === good) })) list.push({ kind: 'stopped', port: to, amount: 0 })
	if (lacking) list.push({ kind: isAmmo(good) ? 'arms' : 'build', port: to, amount: lacking })
	if (main?.good === good && !main.from.length && !isWorking(from)) list.push({ kind: 'full', port: from, amount: 0 })
	if (made && !list.some(r => r.kind === 'stopped')) list.push({ kind: 'works', port: to, amount: 0 })
	return list.length ? list : [{ kind: 'sell', port: to, amount: 0 }]
}

export function suggestRoutes(game: Game, route: Route, good: GoodId, sources: Port[]): Suggestion[] {
	const { ports, routes } = game.world
	const ship = game.fleet.shipOf(route)
	if (!ship) return []
	const portOf = (id: number) => ports.find(p => p.id === id)!
	const { hold, speed } = statsFor(ship)
	const carries = (stops: Stop[], from: number, to: number) =>
		tripsOf(stops, portOf).some(t => t.good === good && stops[t.from].portId === from && stops[t.to].portId === to)

	/** L'oro di un giro, con i carichi che la nave farebbe davvero. */
	const earned = (stops: Stop[], seconds: number) => {
		let gold = 0
		let later = false
		const trips = tripsOf(stops, portOf)
		for (const trip of trips) {
			const { from, to, good: id, fate } = trip
			const shared = trips.filter(t => t.from === from).length
			const units = Math.min(Math.floor(hold / GOODS[id].size), supply(portOf(stops[from].portId), id, seconds)) / shared
			gold += units * worth(portOf(stops[to].portId), trip)
			later ||= fate === 'store'
		}
		return { gold: Math.round(gold), later }
	}

	const urgency = ({ reasons, served }: Pick<Suggestion, 'reasons' | 'served'>) => Math.max(...reasons.map(r => URGENCY[r.kind])) - (served ? 1.5 : 0)
	const options = sources.flatMap(from =>
		ports
			.filter(to => to.owner === 'player' && to.id !== from.id && to.buys.includes(good) && !makesHere(to).includes(good))
			.flatMap(to => {
				const stops = withTrip(route.stops, good, from.id, to.id, portOf)
				if (!carries(stops, from.id, to.id)) return []
				const about = (2 * distance(from.dock, to.dock)) / speed
				if (Math.max(spareOf(from, good), supply(from, good, about)) < 1) return []
				const served = routes.filter(r => r.id !== route.id && game.fleet.shipOf(r) && carries(r.stops, from.id, to.id)).length
				const reasons = reasonsFor(from, to, good)
				return [{ from, to, stops, reasons, served, rate: earned(stops, about).gold / about }]
			}),
	)
	// La strada vera si cerca solo per le migliori: costa più di tutto il resto.
	return options
		.sort((a, b) => urgency(b) - urgency(a) || b.rate - a.rate)
		.slice(0, MOST)
		.map(({ from, to, stops, reasons, served }) => {
			const { seconds, chance } = game.fleet.plan({ ...route, stops })
			const back = tripsOf(stops, portOf).find(t => stops[t.from].portId === to.id && stops[t.to].portId === from.id)?.good ?? null
			return { from: from.id, to: to.id, reasons, back, seconds, chance, served, ...earned(stops, seconds) }
		})
		.sort((a, b) => urgency(b) - urgency(a) || (b.gold * b.chance) / b.seconds - (a.gold * a.chance) / a.seconds)
}
