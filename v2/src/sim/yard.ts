import { LABOUR, RECIPES, WARSHIP_IDS, WARSHIPS, type WarshipId } from './data'
import { distance } from './path'
import { materialsFor } from './materials'
import { TRADER_PRICE, traderUpgradeCost, warshipUpgradeCost } from './progress'
import type { Squadron } from './squadron'
import type { GoodId, Port, Route, Ship, World } from './types'

/** Secondi per costruire una nave ordinata una volta per tutte. */
export const BUILD_SECONDS = 40
/** Dopo tante navi perse di fila l'ordine si ferma, per non bruciare oro. */
export const SETBACKS = 2

interface Job {
	category: 'cargo' | WarshipId
	level: number
	/** Porto a cui serve la nave. */
	port: Port
	route: Route | null
}

export interface YardState {
	category: Job['category']
	level: number
	port: string
	cost: number
	/** Secondi alla consegna, null se manca l'oro. */
	left: number | null
	short: number
}

interface Realm {
	world: World
	squadron: Squadron
	/** Chi paga: anche mentre la sua nave è affondata. */
	captain: () => Ship | null | undefined
	/** Navi che ci sono e quante possono essere. */
	traders: () => [number, number]
	warships: () => [number, number]
	launch: (category: Job['category'], level: number, at: Port) => Ship
}

/** Gli ordini fissi: il cantiere rimpiazza da solo le navi perse e le manda dove servono. */
export class Yard {
	private left = BUILD_SECONDS

	constructor(private readonly realm: Realm) {}

	/** La prima nave che manca, se un cantiere può costruirla. */
	private job(): Job | null {
		const { world, squadron, traders, warships } = this.realm
		const port = (id: number) => world.ports.find(p => p.id === id)!
		const [trading, tradersMost] = traders()
		if (trading < tradersMost)
			for (const route of world.routes)
				if (route.renew && route.losses < SETBACKS && !world.ships.some(s => s.id === route.shipId))
					return { category: 'cargo', level: route.level, port: port(route.stops[0].portId), route }
		const [fighting, warshipsMost] = warships()
		if (fighting >= warshipsMost) return null
		for (const place of world.ports) {
			const { garrison } = place
			if (place.owner !== 'player' || garrison.losses >= SETBACKS) continue
			const mates = squadron.mates({ kind: 'guard', id: place.id })
			const { used, most } = squadron.room({ kind: 'guard', id: place.id })
			if (used >= most) continue
			for (const category of WARSHIP_IDS)
				if (mates.filter(s => s.category === category).length < garrison[category])
					return { category, level: garrison.level, port: place, route: null }
		}
		return null
	}

	/** Il cantiere più vicino a dove serve la nave. */
	private yardFor({ port }: Job) {
		return this.realm.world.ports
			.filter(p => p.owner === 'player' && p.shipyard)
			.sort((a, b) => distance(a.dock, port.dock) - distance(b.dock, port.dock))[0]
	}

	/** Con i materiali nel magazzino del cantiere si paga solo il lavoro. I livelli costano come sempre. */
	private bill({ category, level }: Job, yard: Port) {
		const materials: [GoodId, number][] = materialsFor(RECIPES[category === 'cargo' ? 'trader' : category], 1)
		const ready = materials.every(([good, need]) => yard.stock[good] >= need)
		let cost = Math.round((category === 'cargo' ? TRADER_PRICE : WARSHIPS[category].price) * (ready ? LABOUR : 1))
		for (let l = 1; l < level; l++) cost += (category === 'cargo' ? traderUpgradeCost : warshipUpgradeCost)(l)
		return { cost, materials: ready ? materials : [] }
	}

	get state(): YardState | null {
		const job = this.job()
		const yard = job && this.yardFor(job)
		if (!yard) return null
		const { cost } = this.bill(job, yard)
		const short = Math.max(0, cost - (this.realm.captain()?.gold ?? 0))
		return { category: job.category, level: job.level, port: job.port.name, cost, left: short ? null : Math.ceil(Math.max(0, this.left)), short }
	}

	step(dt: number) {
		const job = this.job()
		const yard = job && this.yardFor(job)
		if (!yard) {
			this.left = BUILD_SECONDS
			return
		}
		this.left = Math.max(0, this.left - dt)
		if (this.left > 0) return
		const captain = this.realm.captain()
		const { cost, materials } = this.bill(job, yard)
		if (!captain || captain.gold < cost) return
		captain.gold -= cost
		for (const [good, need] of materials) yard.stock[good] -= need
		this.left = BUILD_SECONDS
		const ship = this.realm.launch(job.category, job.level, yard)
		if (job.route) Object.assign(job.route, { shipId: ship.id, next: 0, waiting: null, fleeing: false })
		else this.realm.squadron.assign(ship, { kind: 'guard', id: job.port.id })
		this.realm.world.events.push({ type: 'built', category: job.category, portId: job.port.id })
	}

	/** Conta una nave affondata, e ferma l'ordine se è la seconda di fila. */
	mourn(ship: Ship) {
		const { world } = this.realm
		const route = world.routes.find(r => r.shipId === ship.id)
		const port = ship.post?.kind === 'guard' && world.ports.find(p => p.id === ship.post!.id)
		if (route) {
			route.losses++
			if (route.renew && route.losses === SETBACKS)
				world.events.push({ type: 'suspended', what: 'route', portId: route.stops[0].portId })
		} else if (port) {
			port.garrison.losses++
			if (port.garrison.ward + port.garrison.bomb && port.garrison.losses === SETBACKS)
				world.events.push({ type: 'suspended', what: 'garrison', portId: port.id })
		}
	}
}
