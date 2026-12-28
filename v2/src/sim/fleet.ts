import { GOOD_IDS, NO_GOODS, HUNT_MARGIN, isHunter, GOODS, statsFor, underLoad } from './data'
import { fateAt, makesHere, salesFrom, stopAt, trimmed, tripsOf } from './itinerary'
import { lackingOf, reserveOf } from './materials'
import { huntRate } from './monsters'
import { distance, type Navigator } from './path'
import { roomFor } from './production'
import { coveBerth, traderBerth } from './quay'
import { cargoUsed, sellPrice, unitsOf } from './progress'
import { nightIn, seaIn } from './seas'
import { disgrace, doseOf, limitOf, noticeOf, RENEWAL, offersOf, reward, riskOf, roomAt, smuggledCost, smuggledPrice, standingOf, untilDark } from './smuggling'
import type { EnemySpawn, GoodId, Lair, Port, Point, Route, Ship, Stop, World } from './types'

/** Soste: il minimo per scaricare e il massimo ad aspettare che ci sia merce. */
const MIN_STOP = 4
const MAX_STOP = 20
const REPAIR = 0.02
/** Quanto cala il rischio per ogni nave di scorta. */
export const ESCORTED = 0.55
/** Quanto cresce il rischio con l'oro a bordo: ai mostri non interessa, ai cacciatori sì. */
export const LURE = 1.6
/** Distanza a cui un mercantile è arrivato al suo posto in porto. */
const BERTHED = 6
/** Se il posto è occupato va bene anche fermarsi lì accanto. */
const CROWDED = 18

export interface Danger extends Point {
	r: number
	level: number
	/** Un covo: chi lo abita non bada all'oro. */
	lair: boolean
}

export interface RoutePlan {
	/** Punti da toccare per ogni tratto, dalla tappa `i` alla successiva. */
	legs: Point[][]
	/** Durata di un giro, soste comprese. */
	seconds: number
	/** Probabilità che un giro intero fili liscio, mai più del 99%. */
	chance: number
	/** Secondi di navigazione di ogni tratto. */
	times: number[]
	/** Non attraversa nessuna zona di caccia, e non tocca porti nemici. */
	quiet: boolean
}

interface Harbour {
	world: World
	navigator: Navigator
	safe: (p: Point) => boolean
	earn: (gold: number) => void
	/** L'oro che il giocatore può spendere. */
	purse: () => number
	random: () => number
	/** Le navi di guardia di un porto si lanciano su un mercantile scoperto. Falso se non ce ne sono. */
	chase: (port: Port, ship: Ship) => boolean
	/** Navi da guerra che accompagnano una rotta. */
	escorts: (route: Route) => number
	dash: (ship: Ship) => void
}

/** Le navi del giocatore che lavorano da sole. */
export class Fleet {
	private readonly plans = new WeakMap<Route, { key: string; plan: RoutePlan }>()

	constructor(private readonly harbour: Harbour) {}

	/** I nemici e i covi di un mare appena aperto: conta dove cacciano, uguale per tutta la partita. */
	learn(hunters: EnemySpawn[], lairs: Lair[]) {
		this.dangers.push(
			...hunters.filter(isHunter).map(({ home, roam, level }) => ({ ...home, r: roam + HUNT_MARGIN, level, lair: false })),
			...lairs.map(({ x, z, r, level }) => ({ x, z, r, level, lair: true })),
		)
	}

	/** Dove un mercantile rischia: vicino ai cacciatori e nei covi dei mostri. */
	readonly dangers: Danger[] = []

	private port(id: number): Port {
		return this.harbour.world.ports.find(i => i.id === id)!
	}

	shipOf(route: Route): Ship | undefined {
		return this.harbour.world.ships.find(s => s.id === route.shipId)
	}

	/** Vale anche per la copia di una rotta, con cui si prova un giro prima di sceglierlo. */
	private placeOf({ id }: Route) {
		return this.harbour.world.routes.findIndex(r => r.id === id)
	}

	/** Ogni rotta ha un posto suo, di lato al molo che resta libero per il giocatore. */
	berth(port: Port, route: Route): Point {
		const { world, navigator } = this.harbour
		const place = this.placeOf(route)
		return navigator.nearestSea((port.owner === 'enemy' ? coveBerth : traderBerth)(world.islands, port, Math.max(0, place)))
	}

	private chain(from: Point, points: Point[]) {
		const path: Point[] = []
		for (const to of points) {
			path.push(...this.harbour.navigator.find(from, to))
			from = path[path.length - 1]
		}
		return path
	}

	plan(route: Route): RoutePlan {
		const ship = this.shipOf(route)
		const level = ship?.level ?? 1
		const owned = this.harbour.world.ports.filter(i => i.owner === 'player').length
		const escorts = this.harbour.escorts(route)
		// Il carico minimo non cambia la strada.
		const key = JSON.stringify([route.stops.map(s => ({ ...s, least: 0 })), level, ship?.points, owned, route.stops.map(s => this.port(s.portId).owner), this.placeOf(route), escorts])
		const known = this.plans.get(route)
		if (known?.key === key) return known.plan

		// Si conta a stiva piena ogni tratto con merce a bordo: quanta ce ne sarà davvero non si sa.
		const light = ship ? statsFor({ ...ship, cargo: undefined }).speed : statsFor({ level, category: 'cargo', points: { life: 0, attack: 0, hold: 0 } }).speed
		const berths = route.stops.map(s => this.berth(this.port(s.portId), route))
		const legs = route.stops.map((stop, i) =>
			this.chain(berths[i], [...stop.via, berths[(i + 1) % berths.length]]),
		)
		const trips = tripsOf(route.stops, id => this.port(id))
		const loaded = (leg: number) => trips.some(({ from, to }) => (from < to ? from <= leg && leg < to : leg >= from || leg < to))
		let exposure = 0
		const times = legs.map((leg, i) => {
			let sailing = 0
			const gold = route.stops.some((s, k) => s.collect && k > 0 && k <= i)
			const speed = light * underLoad(loaded(i) ? 1 : 0)
			let at = berths[i]
			for (const to of leg) {
				const d = distance(at, to)
				sailing += d / speed
				const steps = Math.max(1, Math.ceil(d / 3))
				for (let k = 0; k < steps; k++) {
					const t = (k + 0.5) / steps
					const p = { x: at.x + (to.x - at.x) * t, z: at.z + (to.z - at.z) * t }
					if (this.harbour.safe(p)) continue
					for (const danger of this.dangers)
						if (distance(p, danger) < danger.r)
							exposure += (huntRate(danger.level, level) * (gold && !danger.lair ? LURE : 1) * ESCORTED ** escorts * d) / steps / speed
				}
				at = to
			}
			return sailing
		})
		const smuggling = route.stops.some(s => this.port(s.portId).owner === 'enemy')
		const plan = {
			legs,
			times,
			seconds: this.lasting(route.stops, times),
			chance: Math.min(0.99, Math.exp(-exposure)),
			quiet: exposure === 0 && !smuggling,
		}
		this.plans.set(route, { key, plan })
		return plan
	}

	/** Durata di un giro. Chi fa contrabbando a volte aspetta prima di partire: si fa la media di qualche giorno. */
	private lasting(stops: Stop[], times: number[]) {
		const ROUNDS = 6
		const visits = new Map<number, number>()
		let t = 0
		let first = 0
		for (let round = 0; round <= ROUNDS; round++) {
			if (round === 1) first = t
			times.forEach((time, i) => {
				const next = (i + 1) % stops.length
				const last = visits.get(next)
				t += MIN_STOP
				t += this.patience(stops, i, t, time, last === undefined ? 0 : last + doseOf(stops[next]) * RENEWAL - t) + time
				visits.set(next, t)
			})
		}
		return (t - first) / ROUNDS
	}

	/**
	 * Quanto aspettare alla tappa `i` prima di andare in un porto nemico: che sia di nuovo rifornito, tra `restock`
	 * secondi, e che ci si arrivi col buio se così è stato chiesto. Tornare prima vorrebbe dire rischiare per niente.
	 */
	private patience(stops: Stop[], i: number, time: number, travel: number, restock: number) {
		const next = stops[(i + 1) % stops.length]
		const goal = this.port(next.portId)
		// Fermarsi ad aspettare in un porto nemico sarebbe peggio.
		if (goal.owner !== 'enemy' || this.port(stops[i].portId).owner === 'enemy') return 0
		const ready = Math.max(0, restock - travel)
		return next.dark && seaIn(this.harbour.world, goal.dock).rule !== 'night' ? ready + untilDark(time + ready, travel) : ready
	}

	/** Secondi che una nave in un porto del giocatore aspetta ancora prima di andare da un nemico, 0 se non aspetta. */
	lingers(route: Route) {
		const { stops, next, waiting } = route
		if (waiting === null || stops.length < 2 || !this.shipOf(route)) return 0
		const goal = this.port(stops[(next + 1) % stops.length].portId)
		return this.patience(stops, next, this.harbour.world.time, this.plan(route).times[next], noticeOf(goal) * RENEWAL)
	}

	/** Vero se in quel punto un mercantile può essere avvistato. */
	risky(p: Point) {
		return !this.harbour.safe(p) && this.dangers.some(danger => distance(p, danger) < danger.r)
	}

	/** Riprende la rotta dal punto di passaggio più vicino. */
	private resume(route: Route, ship: Ship) {
		const { stops, next } = route
		const from = stops[(next + stops.length - 1) % stops.length]
		const points = [...from.via, this.berth(this.port(stops[next].portId), route)]
		let near = 0
		points.forEach((p, i) => {
			if (distance(p, ship) < distance(points[near], ship)) near = i
		})
		ship.path = this.chain(ship, points.slice(near))
	}

	step(dt: number) {
		for (const route of this.harbour.world.routes) {
			const ship = this.shipOf(route)
			if (ship) this.guide(route, ship, dt)
		}
	}

	private guide(route: Route, ship: Ship, dt: number) {
		const { world } = this.harbour
		if (world.ships.some(s => s.targetId === ship.id)) {
			if (!route.fleeing) {
				world.events.push({ type: 'raided', shipId: ship.id })
				ship.repathLeft = 0
			}
			route.fleeing = true
			route.waiting = null
			this.harbour.dash(ship)
			ship.repathLeft -= dt
			if (ship.repathLeft > 0) return
			ship.repathLeft = 2
			const refuges = world.ports.filter(i => i.owner === 'player')
			const refuge = refuges.reduce((a, b) => (distance(b.dock, ship) < distance(a.dock, ship) ? b : a))
			ship.path = this.harbour.navigator.find(ship, this.berth(refuge, route))
			return
		}
		if (route.fleeing) {
			route.fleeing = false
			ship.path = []
		}

		const stop = route.stops[route.next]
		const port = this.port(stop.portId)
		if (route.waiting === null) {
			if (distance(ship, this.berth(port, route)) < (ship.path.length ? BERTHED : CROWDED)) {
				ship.path = []
				route.waiting = 0
				// Arrivata fin qui dalla prima tappa: la strada si può fare.
				if (route.next === route.stops.length - 1) route.losses = 0
				this.deliver(route, ship)
			} else if (!ship.path.length) this.resume(route, ship)
			return
		}

		route.waiting += dt
		if (port.owner === 'enemy') {
			// Lo scambio si fa appena arrivati: poi si va via senza dare nell'occhio.
			if (route.waiting >= MIN_STOP) this.depart(route, ship)
			return
		}
		const { maxHp } = statsFor(ship)
		ship.hp = Math.min(maxHp, ship.hp + maxHp * REPAIR * dt)
		if (route.stops.length < 2) return
		this.load(route, ship)
		if (route.waiting < MIN_STOP || ship.hp < maxHp || this.awaited(route) || this.lingers(route)) return
		if (stop.load && !stop.least && route.waiting < MAX_STOP && cargoUsed(ship.cargo) < statsFor(ship).hold / 2 && unitsOf(ship.cargo, stop.load) < this.cap(route.stops, route.next)) return
		this.depart(route, ship)
	}

	private depart(route: Route, ship: Ship) {
		const leg = this.plan(route).legs[route.next]
		route.next = (route.next + 1) % route.stops.length
		route.waiting = null
		ship.path = leg.map(p => ({ ...p }))
	}

	private collect(port: Port, ship: Ship) {
		const gold = Math.floor(port.chest)
		port.chest -= gold
		ship.gold += gold
	}

	private deliver(route: Route, ship: Ship) {
		const { stops, next } = route
		const port = this.port(stops[next].portId)
		if (port.owner === 'enemy') return this.smuggle(route, ship, port)
		let gold = 0
		let chests = 0
		if (!next) {
			// La prima tappa è quella centrale: qui l'oro raccolto diventa del giocatore.
			if (stops[0].collect) this.collect(port, ship)
			chests = gold = ship.gold
			ship.gold = 0
		}
		for (const id of GOOD_IDS) {
			const units = unitsOf(ship.cargo, id)
			if (!units) continue
			const fate = fateAt(stops, next, id, id => this.port(id))
			if (fate === 'keep') continue
			// Ciò che si vende si divide tra le tappe che lo comprano, così ogni porto ne riceve.
			// Prima la scorta per i miglioramenti, che trova posto anche a magazzino pieno.
			const kept = stops[next].deliver === 'sell' || stops[next].load === id ? 0 : Math.min(units, lackingOf(port, id))
			ship.cargo[id] -= kept
			port.stock[id] += kept
			const left = units - kept
			const amount = fate === 'sell' ? Math.ceil(left / salesFrom(stops, next, id, id => this.port(id))) : Math.min(left, Math.floor(roomFor(port, id)))
			ship.cargo[id] = Math.max(0, ship.cargo[id] - amount)
			if (fate === 'sell') gold += amount * sellPrice(id, port)
			else port.stock[id] += amount
		}
		gold = Math.floor(gold)
		if (!gold) return
		route.earned += gold
		this.harbour.earn(gold)
		this.harbour.world.events.push({ type: 'sold', gold, chests: chests > gold / 2, portId: port.id, at: { x: ship.x, z: ship.z } })
	}

	/** Uno scambio di nascosto in un porto nemico: si vende, si compra, e si spera che nessuno se ne accorga. */
	private smuggle(route: Route, ship: Ship, port: Port) {
		const { world, random, purse, earn } = this.harbour
		const { stops, next } = route
		const stop = stops[next]
		const dose = doseOf(stop)
		const { contact } = port
		const portOf = (id: number) => this.port(id)
		let earned = 0
		for (const good of GOOD_IDS) {
			const units = unitsOf(ship.cargo, good)
			if (!units || fateAt(stops, next, good, portOf) !== 'sell') continue
			const amount = Math.min(Math.ceil(units / salesFrom(stops, next, good, portOf)), roomAt(port, 'sold', dose, good))
			ship.cargo[good] = Math.max(0, ship.cargo[good] - amount)
			contact.sold += amount * GOODS[good].size
			earned += amount * smuggledPrice(good, port)
		}
		earned = Math.floor(earned)
		let paid = 0
		let bought: { good: GoodId; amount: number } | null = null
		const good = stop.load
		if (good && offersOf(port).includes(good) && this.carries(stops, next)) {
			const price = smuggledCost(good, port)
			const space = Math.floor((statsFor(ship).hold - cargoUsed(ship.cargo)) / GOODS[good].size)
			const amount = Math.min(space, roomAt(port, 'bought', dose, good), Math.floor(purse() / price))
			if (amount > 0) {
				paid = Math.min(purse(), Math.ceil(amount * price))
				bought = { good, amount }
				contact.bought += amount * GOODS[good].size
				ship.cargo[good] += amount
			}
		}
		// Una nave che non ha trattato niente è solo di passaggio.
		if (!bought && !earned) return
		earn(-paid)
		const at = { x: ship.x, z: ship.z }
		if (random() < riskOf(noticeOf(port), nightIn(world.time, seaIn(world, port.dock)))) {
			const lost = cargoUsed(ship.cargo)
			ship.cargo = { ...NO_GOODS }
			route.earned -= paid
			disgrace(contact)
			world.events.push({ type: 'caught', portId: port.id, shipId: ship.id, lost, paid, chased: this.harbour.chase(port, ship) })
			// Via subito: finita la fuga riprende dalla tappa dopo, non torna da chi l'ha scoperto.
			this.depart(route, ship)
			return
		}
		earn(earned)
		route.earned += earned - paid
		const before = standingOf(port)
		reward(contact)
		const after = standingOf(port)
		world.events.push({ type: 'smuggled', portId: port.id, bought, paid, earned, standing: after === before ? null : after.name, at })
	}

	/** Quanta merce ha senso caricare a una tappa: un porto nemico ne prende poca, e quella in più rischierebbe per niente. */
	cap(stops: Stop[], i: number) {
		const good = stops[i].load
		if (!good) return Infinity
		return tripsOf(stops, id => this.port(id))
			.filter(t => t.from === i)
			.reduce((sum, { to }) => {
				const port = this.port(stops[to].portId)
				return sum + (port.owner === 'enemy' ? Math.floor((limitOf(port) * doseOf(stops[to])) / GOODS[good].size + 1e-6) : Infinity)
			}, 0)
	}

	/** Vero se la merce che si carica a quella tappa interessa a qualcuno: altrimenti resterebbe in stiva per sempre. */
	private carries(stops: Stop[], i: number) {
		return !!stops[i].load && tripsOf(stops, id => this.port(id)).some(t => t.from === i)
	}

	/** Il carico minimo che una nave ferma sta aspettando, null se può ripartire. */
	awaited(route: Route): { good: GoodId; aboard: number; need: number } | null {
		const { stops, next, waiting } = route
		const { load: good, least } = stops[next]
		const ship = this.shipOf(route)
		if (!ship || waiting === null || stops.length < 2 || !good || !least || this.port(stops[next].portId).owner === 'enemy' || !this.carries(stops, next)) return null
		const aboard = unitsOf(ship.cargo, good)
		// Più di così in stiva non entra: con la nave piena si parte comunque.
		const room = Math.max(0, Math.floor((statsFor(ship).hold - cargoUsed(ship.cargo)) / GOODS[good].size))
		const need = Math.min(least, aboard + room, this.cap(stops, next))
		return aboard < need ? { good, aboard, need } : null
	}

	private load({ stops, next }: Route, ship: Ship) {
		const stop = stops[next]
		const port = this.port(stop.portId)
		if (stop.collect && next) this.collect(port, ship)
		if (!stop.load || !this.carries(stops, next)) return
		const { stock } = port
		// Ciò che serve qui per il prossimo miglioramento non parte.
		const amount = Math.min(this.cap(stops, next) - unitsOf(ship.cargo, stop.load), Math.floor(stock[stop.load] - reserveOf(port, stop.load)), Math.floor((statsFor(ship).hold - cargoUsed(ship.cargo)) / GOODS[stop.load].size))
		if (amount <= 0) return
		stock[stop.load] -= amount
		ship.cargo[stop.load] += amount
	}

	/**
	 * Le rotte senza pericoli lavorano anche a gioco chiuso, senza muovere le navi
	 * sulla mappa. Le altre restano ferme: nessuno perde una nave mentre non gioca.
	 */
	awayStep(dt: number, timers: Map<Route, number>, routes = this.harbour.world.routes) {
		for (const route of routes) {
			const ship = this.shipOf(route)
			if (!ship || route.stops.length < 2 || !this.plan(route).quiet) continue
			const { legs, seconds } = this.plan(route)
			const left = (timers.get(route) ?? 0) - dt
			timers.set(route, left)
			if (left > 0) continue
			const stop = route.stops[route.next]
			// Una nave che aspettava il carico ha già scaricato.
			if (route.waiting === null) this.deliver(route, ship)
			this.load(route, ship)
			Object.assign(ship, this.berth(this.port(stop.portId), route), { path: [], speed: 0 })
			route.waiting = 0
			if (this.awaited(route)) continue
			route.next = (route.next + 1) % route.stops.length
			route.waiting = null
			timers.set(route, seconds / legs.length)
		}
	}

	/** Andata e ritorno tra due porti, con il carico che ha senso per ciò che producono. */
	between(fromId: number, toId: number): Stop[] {
		return trimmed([stopAt(this.port(fromId)), stopAt(this.port(toId))], id => this.port(id))
	}

	/** Il giro di tutte le casse: l'oro arriva al porto centrale, e lì diventa del giocatore. */
	collection(centreId: number): Stop[] {
		const ports = this.harbour.world.ports.filter(p => p.owner === 'player' && p.id !== centreId)
		return this.round(centreId, ports).map(({ id }) => ({ portId: id, deliver: 'auto', load: null, collect: true, via: [] }))
	}

	/** Un giro che porta una merce a tutti i porti del giocatore che la comprano e non la fanno. */
	distribution(good: GoodId, fromId: number): Stop[] {
		const ports = this.harbour.world.ports.filter(
			p => p.owner === 'player' && p.id !== fromId && p.buys.includes(good) && !makesHere(p).includes(good),
		)
		return this.round(fromId, ports).map(({ id }, i) => ({ portId: id, deliver: 'auto', load: i ? null : good, via: [] }))
	}

	/** Dal porto di partenza si va ogni volta al più vicino non ancora visto. */
	private round(startId: number, left: Port[]) {
		const round = [this.port(startId)]
		while (left.length) {
			const at = round[round.length - 1].dock
			left.sort((a, b) => distance(b.dock, at) - distance(a.dock, at))
			round.push(left.pop()!)
		}
		return round
	}
}
