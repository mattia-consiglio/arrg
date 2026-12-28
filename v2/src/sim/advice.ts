import { GOODS, statsFor } from './data'
import type { Game } from './game'
import { homeFirst, madeWith, makesHere, tripsOf, withTrip, type Trip } from './itinerary'
import { lackingOf, reserveOf } from './materials'
import { distance } from './path'
import { NIGHT_SHARE } from './monsters'
import { nightIn, seaIn } from './seas'
import { balanceOf, isWorking, missingFor, NIGHT_PACE, outputOf, stepOf } from './production'
import { sellPrice } from './progress'
import { doseOf, limitOf, RENEWAL, riskOf, smuggledCost, smuggledPrice, USUAL_DOSE, wantsOf } from './smuggling'
import type { GoodId, Port, Route, Ship, Stop } from './types'

/** Le rotte da proporre a chi ha scelto una merce, dalla più utile. */

export interface Reason {
	/** `stopped`: chi la lavora è fermo. `build`: serve per un miglioramento. `full`: chi la produce non ha più posto. */
	kind: 'stopped' | 'build' | 'full' | 'works' | 'sell'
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
	/** Oro che rende un giro, a occhio, tolto ciò che si spende per comprare. */
	gold: number
	/** Probabilità che in un giro il contrabbando venga scoperto. 0 se non ce n'è. */
	caught: number
	/** Una parte arriva solo dopo che il porto ha lavorato la merce. */
	later: boolean
	/** Navi che fanno già questo trasporto. */
	served: number
}

/** Ritmo medio tra giorno e notte: la stima non deve cambiare con l'ora. */
const AVERAGE = 1 - NIGHT_SHARE * (1 - NIGHT_PACE)
const MOST = 4
/** Quanto pesa ogni motivo: far ripartire un porto viene prima di tutto. */
const URGENCY: Record<Reason['kind'], number> = { stopped: 4, build: 3, full: 2, works: 0, sell: 0 }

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

/** Uno scambio in un porto nemico, come andrà a ogni giro. */
export interface Deal {
	portId: number
	buys: { good: GoodId; units: number; price: number } | null
	sells: { good: GoodId; units: number; price: number }[]
	/** Probabilità di essere scoperti a ogni visita: di giorno, di notte, e quella da aspettarsi con le scelte fatte. */
	day: number
	night: number
	usual: number
}

export interface Forecast {
	deals: Deal[]
	/** Oro speso per comprare e oro incassato vendendo, a ogni giro. */
	paid: number
	earned: number
	/** Oro che i porti ricaveranno dalla merce dopo averla lavorata. */
	later: number
	/** Valore di ciò che si perde se si viene scoperti, nel porto dove si rischia di più. */
	stake: number
	caught: number
}

/** Cosa rende un giro, con i carichi che la nave farebbe davvero. */
export function forecast(game: Game, ship: Ship, stops: Stop[], seconds: number): Forecast {
	const { world } = game
	const portOf = (id: number) => world.ports.find(p => p.id === id)!
	const { hold } = statsFor(ship)
	const trips = tripsOf(stops, portOf)
	const foreign = (i: number) => portOf(stops[i].portId).owner === 'enemy'
	/** Spazio che un porto nemico tratta in un giro: la parte scelta, se fa in tempo a rifornirsi. */
	const quota = (i: number) => limitOf(portOf(stops[i].portId)) * Math.min(doseOf(stops[i]), seconds / RENEWAL)
	const left = new Map(stops.map((_, i) => [i, quota(i)]))
	const deals = new Map<number, Deal>()
	const dealAt = (i: number) => {
		const port = portOf(stops[i].portId)
		// La nave si ferma alla parte scelta: è lì che si fa notare di più.
		const [day, night] = [false, true].map(dark => riskOf(doseOf(stops[i]), dark))
		const dark = seaIn(world, port.dock).rule === 'night' ? 1 : stops[i].dark && !foreign((i + stops.length - 1) % stops.length) ? 1 : NIGHT_SHARE
		const deal = deals.get(i) ?? { portId: port.id, buys: null, sells: [], day, night, usual: day * (1 - dark) + night * dark }
		deals.set(i, deal)
		return deal
	}
	let [paid, earned, later] = [0, 0, 0]
	stops.forEach((stop, from) => {
		const mine = trips.filter(t => t.from === from)
		if (!stop.load || !mine.length) return
		const { size } = GOODS[stop.load]
		const port = portOf(stop.portId)
		const most = Math.floor(hold / size)
		const units = foreign(from) ? Math.min(most, Math.floor(quota(from) / size + 1e-6)) : Math.min(most, supply(port, stop.load, seconds))
		if (foreign(from)) {
			const price = smuggledCost(stop.load, port)
			dealAt(from).buys = { good: stop.load, units, price }
			paid += Math.ceil(units * price)
		}
		for (const trip of mine) {
			const { to, good, fate } = trip
			const goal = portOf(stops[to].portId)
			if (!foreign(to)) {
				// Ciò che si compra apposta per i miglioramenti resta nel porto: non è un incasso.
				const kept = foreign(from) && fate === 'sell' && stops[to].deliver === 'auto' ? lackingOf(goal, good) : 0
				const gold = Math.max(0, units / mine.length - kept) * worth(goal, trip)
				if (fate === 'store') later += gold
				else earned += gold
				continue
			}
			const amount = Math.min(units / mine.length, Math.floor(left.get(to)! / size + 1e-6))
			left.set(to, left.get(to)! - amount * size)
			const price = smuggledPrice(good, goal)
			dealAt(to).sells.push({ good, units: amount, price })
			earned += amount * price
		}
	})
	const list = [...deals.values()]
	const atRisk = ({ buys, sells }: Deal) => (buys ? buys.units * buys.price : 0) + sells.reduce((sum, s) => sum + s.units * s.price, 0)
	return {
		deals: list,
		paid: Math.round(paid),
		earned: Math.round(earned),
		later: Math.round(later),
		stake: Math.round(Math.max(0, ...list.map(atRisk))),
		caught: 1 - list.reduce((clean, deal) => clean * (1 - deal.usual), 1),
	}
}

/** Vero se a quell'ora, in quel porto, è buio. */
export const darkAt = ({ world }: Game, port: Port) => nightIn(world.time, seaIn(world, port.dock))

function reasonsFor(from: Port, to: Port, good: GoodId): Reason[] {
	if (to.owner === 'enemy') return [{ kind: 'sell', port: to, amount: 0 }]
	const made = madeWith(to, good)
	const maker = made && [outputOf(to), stepOf(to)].find(o => o?.good === made)
	const lacking = lackingOf(to, good)
	const main = from.owner === 'player' ? outputOf(from) : null
	const list: Reason[] = []
	if (maker && maker.perMinute > 0 && missingFor(to, { ...maker, from: maker.from.filter(([id]) => id === good) })) list.push({ kind: 'stopped', port: to, amount: 0 })
	if (lacking) list.push({ kind: 'build', port: to, amount: lacking })
	if (main?.good === good && !main.from.length && !isWorking(from)) list.push({ kind: 'full', port: from, amount: 0 })
	if (made && !list.some(r => r.kind === 'stopped')) list.push({ kind: 'works', port: to, amount: 0 })
	return list.length ? list : [{ kind: 'sell', port: to, amount: 0 }]
}

export function suggestRoutes(game: Game, route: Route, good: GoodId, sources: Port[]): Suggestion[] {
	const { ports, routes } = game.world
	const ship = game.fleet.shipOf(route)
	if (!ship) return []
	const portOf = (id: number) => ports.find(p => p.id === id)!
	const { speed } = statsFor(ship)
	const carries = (stops: Stop[], from: number, to: number) =>
		tripsOf(stops, portOf).some(t => t.good === good && stops[t.from].portId === from && stops[t.to].portId === to)

	const goldOf = (stops: Stop[], seconds: number) => {
		const { paid, earned, later, caught } = forecast(game, ship, stops, seconds)
		return { gold: earned + later - paid, later: later > 0, caught }
	}

	const urgency = ({ reasons, served }: Pick<Suggestion, 'reasons' | 'served'>) => Math.max(...reasons.map(r => URGENCY[r.kind])) - (served ? 1.5 : 0)
	const options = sources.flatMap(from =>
		ports
			.filter(to => to.id !== from.id && (to.owner === 'player' ? to.buys.includes(good) && !makesHere(to).includes(good) : from.owner === 'player' && game.smuggles(to.id) && wantsOf(to).includes(good)))
			.flatMap(to => {
				const stops = homeFirst(withTrip(route.stops, good, from.id, to.id, portOf), portOf)
				if (!stops || !carries(stops, from.id, to.id)) return []
				const about = Math.max((2 * distance(from.dock, to.dock)) / speed, from.owner === 'player' && to.owner === 'player' ? 0 : RENEWAL * USUAL_DOSE)
				if (from.owner === 'player' && Math.max(spareOf(from, good), supply(from, good, about)) < 1) return []
				const served = routes.filter(r => r.id !== route.id && game.fleet.shipOf(r) && carries(r.stops, from.id, to.id)).length
				const reasons = reasonsFor(from, to, good)
				return [{ from, to, stops, reasons, served, rate: goldOf(stops, about).gold / about }]
			}),
	)
	// La strada vera si cerca solo per le migliori: costa più di tutto il resto.
	return options
		.sort((a, b) => urgency(b) - urgency(a) || b.rate - a.rate)
		.slice(0, MOST)
		.map(({ from, to, stops, reasons, served }) => {
			const { seconds, chance } = game.fleet.plan({ ...route, stops })
			const back = tripsOf(stops, portOf).find(t => stops[t.from].portId === to.id && stops[t.to].portId === from.id)?.good ?? null
			return { from: from.id, to: to.id, reasons, back, seconds, chance, served, ...goldOf(stops, seconds) }
		})
		.sort((a, b) => urgency(b) - urgency(a) || (b.gold * b.chance * (1 - b.caught)) / b.seconds - (a.gold * a.chance * (1 - a.caught)) / a.seconds)
}
