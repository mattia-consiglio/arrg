import { ENEMY_SPAWNS, GOOD_IDS, HUNT_MARGIN, isHunter, SELL_SHARE, statsFor } from './data'
import { distance, type Navigator } from './path'
import { storeSpace } from './production'
import { cargoUsed, pricesAt, unitsOf } from './progress'
import type { Island, Point, Route, Ship, Stop, World } from './types'

/** Soste: il minimo per scaricare e il massimo ad aspettare che ci sia merce. */
const MIN_STOP = 4
const MAX_STOP = 20
const REPAIR = 0.02
/** Distanza a cui un mercantile è arrivato al suo posto in porto. */
const BERTHED = 6

export interface Danger extends Point {
	r: number
	level: number
}

/** Le zone di caccia, uguali per tutta la partita. */
export const DANGERS: Danger[] = ENEMY_SPAWNS.filter(isHunter).map(({ home, roam, level }) => ({
	...home,
	r: roam + HUNT_MARGIN,
	level,
}))

/** Probabilità al secondo di essere avvistati: conta il livello di entrambi. */
export const huntRate = (hunter: number, prey: number) => (0.05 * hunter) / (hunter + prey)

export interface RoutePlan {
	/** Punti da toccare per ogni tratto, dalla tappa `i` alla successiva. */
	legs: Point[][]
	/** Durata di un giro, soste comprese. */
	seconds: number
	/** Probabilità che un giro intero fili liscio, mai più del 99%. */
	chance: number
	/** Non attraversa nessuna zona di caccia. */
	quiet: boolean
}

interface Harbour {
	world: World
	navigator: Navigator
	safe: (p: Point) => boolean
	earn: (gold: number) => void
}

/** Le navi del giocatore che lavorano da sole. */
export class Fleet {
	private readonly plans = new WeakMap<Route, { key: string; plan: RoutePlan }>()

	constructor(private readonly harbour: Harbour) {}

	private island(id: number): Island {
		return this.harbour.world.islands.find(i => i.id === id)!
	}

	shipOf(route: Route): Ship | undefined {
		return this.harbour.world.ships.find(s => s.id === route.shipId)
	}

	/** Ogni rotta ha un posto suo, di lato al molo che resta libero per il giocatore. */
	berth(island: Island, route: Route): Point {
		const { world, navigator } = this.harbour
		const place = world.routes.indexOf(route)
		const side = (place % 2 ? -1 : 1) * (11 + 9 * Math.floor(place / 2))
		const out = { x: Math.sin(island.dockHeading), z: Math.cos(island.dockHeading) }
		return navigator.nearestSea({
			x: island.dock.x + out.x * 4 + out.z * side,
			z: island.dock.z + out.z * 4 - out.x * side,
		})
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
		const owned = this.harbour.world.islands.filter(i => i.owner === 'player').length
		const key = JSON.stringify([route.stops, level, ship?.points, owned, this.harbour.world.routes.indexOf(route)])
		const known = this.plans.get(route)
		if (known?.key === key) return known.plan

		const speed = ship ? statsFor(ship).speed : statsFor({ level, category: 'cargo', points: { life: 0, attack: 0, hold: 0 } }).speed
		const berths = route.stops.map(s => this.berth(this.island(s.islandId), route))
		const legs = route.stops.map((stop, i) =>
			this.chain(berths[i], [...stop.via, berths[(i + 1) % berths.length]]),
		)
		let length = 0
		let exposure = 0
		legs.forEach((leg, i) => {
			let at = berths[i]
			for (const to of leg) {
				const d = distance(at, to)
				length += d
				const steps = Math.max(1, Math.ceil(d / 3))
				for (let k = 0; k < steps; k++) {
					const t = (k + 0.5) / steps
					const p = { x: at.x + (to.x - at.x) * t, z: at.z + (to.z - at.z) * t }
					if (this.harbour.safe(p)) continue
					for (const danger of DANGERS)
						if (distance(p, danger) < danger.r)
							exposure += (huntRate(danger.level, level) * d) / steps / speed
				}
				at = to
			}
		})
		const plan = {
			legs,
			seconds: length / speed + legs.length * MIN_STOP,
			chance: Math.min(0.99, Math.exp(-exposure)),
			quiet: exposure === 0,
		}
		this.plans.set(route, { key, plan })
		return plan
	}

	/** Vero se in quel punto un mercantile può essere avvistato. */
	risky(p: Point) {
		return !this.harbour.safe(p) && DANGERS.some(danger => distance(p, danger) < danger.r)
	}

	/** Riprende la rotta dal punto di passaggio più vicino. */
	private resume(route: Route, ship: Ship) {
		const { stops, next } = route
		const from = stops[(next + stops.length - 1) % stops.length]
		const points = [...from.via, this.berth(this.island(stops[next].islandId), route)]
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
			ship.repathLeft -= dt
			if (ship.repathLeft > 0) return
			ship.repathLeft = 2
			const refuges = world.islands.filter(i => i.owner === 'player')
			const refuge = refuges.reduce((a, b) => (distance(b.dock, ship) < distance(a.dock, ship) ? b : a))
			ship.path = this.harbour.navigator.find(ship, this.berth(refuge, route))
			return
		}
		if (route.fleeing) {
			route.fleeing = false
			ship.path = []
		}

		const stop = route.stops[route.next]
		const island = this.island(stop.islandId)
		if (route.waiting === null) {
			if (distance(ship, this.berth(island, route)) < BERTHED) {
				ship.path = []
				route.waiting = 0
				this.deliver(route, stop, ship)
			} else if (!ship.path.length) this.resume(route, ship)
			return
		}

		route.waiting += dt
		const { maxHp } = statsFor(ship)
		ship.hp = Math.min(maxHp, ship.hp + maxHp * REPAIR * dt)
		this.load(stop, ship)
		if (route.waiting < MIN_STOP || ship.hp < maxHp) return
		if (stop.load && route.waiting < MAX_STOP && cargoUsed(ship.cargo) < statsFor(ship).hold / 2) return
		this.depart(route, ship)
	}

	private depart(route: Route, ship: Ship) {
		const leg = this.plan(route).legs[route.next]
		route.next = (route.next + 1) % route.stops.length
		route.waiting = null
		ship.path = leg.map(p => ({ ...p }))
	}

	private deliver(route: Route, stop: Stop, ship: Ship) {
		const island = this.island(stop.islandId)
		const prices = pricesAt(island)
		let gold = 0
		for (const id of GOOD_IDS) {
			const units = unitsOf(ship.cargo, id)
			if (!units) continue
			const amount = stop.deliver === 'sell' ? units : Math.min(units, Math.floor(storeSpace(island)))
			ship.cargo[id] -= amount
			if (stop.deliver === 'sell') gold += amount * prices[id] * SELL_SHARE
			else island.stock[id] += amount
		}
		gold = Math.floor(gold)
		if (!gold) return
		route.earned += gold
		this.harbour.earn(gold)
		this.harbour.world.events.push({ type: 'sold', gold, at: { x: ship.x, z: ship.z } })
	}

	private load(stop: Stop, ship: Ship) {
		if (!stop.load) return
		const { stock } = this.island(stop.islandId)
		const amount = Math.min(Math.floor(stock[stop.load]), statsFor(ship).hold - cargoUsed(ship.cargo))
		if (amount <= 0) return
		stock[stop.load] -= amount
		ship.cargo[stop.load] += amount
	}

	/**
	 * Le rotte senza pericoli lavorano anche a gioco chiuso, senza muovere le navi
	 * sulla mappa. Le altre restano ferme: nessuno perde una nave mentre non gioca.
	 */
	awayStep(dt: number, timers: Map<Route, number>) {
		for (const route of this.harbour.world.routes) {
			const ship = this.shipOf(route)
			if (!ship || !this.plan(route).quiet) continue
			const { legs, seconds } = this.plan(route)
			const left = (timers.get(route) ?? 0) - dt
			timers.set(route, left)
			if (left > 0) continue
			const stop = route.stops[route.next]
			this.deliver(route, stop, ship)
			this.load(stop, ship)
			Object.assign(ship, this.berth(this.island(stop.islandId), route), { path: [], speed: 0 })
			route.next = (route.next + 1) % route.stops.length
			route.waiting = null
			timers.set(route, seconds / legs.length)
		}
	}

	/** Il giro più utile con le isole già conquistate. */
	suggest(): Stop[] | null {
		const own = this.harbour.world.islands.filter(i => i.owner === 'player')
		if (own.length < 2) return null
		const stop = (island: Island, deliver: Stop['deliver'], load: Stop['load']): Stop => ({
			islandId: island.id,
			deliver,
			load,
			via: [],
		})
		for (const maker of own)
			for (const works of own)
				if (maker.makes && works.turns?.from === maker.makes.good)
					return [stop(maker, 'sell', maker.makes.good), stop(works, 'store', works.turns.to)]
		return [stop(own[0], 'sell', own[0].makes?.good ?? null), stop(own[1], 'sell', own[1].makes?.good ?? null)]
	}
}
