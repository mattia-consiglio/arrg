import type { Atlas } from './atlas'
import { CATEGORIES, HUNT_MARGIN, isBeast, WORLD_SIZE } from './data'
import { pierLand, traderBerth } from './quay'
import { distance, shoreDistance, Waters } from './path'
import { nextRandom } from './random'
import { nightIn, type SeaInfo } from './seas'
import type { BeastId, EnemySpawn, Lair, Point, Ship, World } from './types'

/** Un giorno dura otto minuti, di cui tre di notte. */
export const DAY = 480
/** Secondi dall'alba al tramonto. */
export const NIGHTFALL = 300
const DUSK = NIGHTFALL / DAY
const LAIRS = 10
/** Quanti in più nel mare dei mostri. */
const MORE_LAIRS = 6
/** Attorno al porto di partenza non ci sono covi, così chi comincia non ci finisce per caso. */
const QUIET_START = 190
const LAIR_RADIUS = 34
/** Secondi prima che un covo svuotato abbia un altro mostro. */
export const LAIR_REST = 300
/** Parte dell'attesa dopo cui si scopre chi arriverà. */
const FORESEEN = 0.6
/** Al tramonto e all'alba un mostro si immerge e poco dopo ne emerge un altro. */
const CHANGE_OVER = 6
/** Quanto un mostro si allontana dal suo covo per inseguire. */
const LEASH = 28
/** Di notte escono quelli più forti. */
const NIGHT_LEVELS = 2
const KRAKEN_CHANCE = 1e-6

/** Quanto è buio, da 0 a 1, con alba e tramonto graduali. */
export function darkness(time: number) {
	const t = (time % DAY) / DAY
	const fade = 0.05
	return Math.max(0, Math.min(1, (t - DUSK) / fade, (1 - t) / fade))
}
/** La parte del giorno in cui è notte. */
export const NIGHT_SHARE = 1 - DUSK
export const isNight = (time: number) => (time % DAY) / DAY >= DUSK

/** Il giorno in ore: il sole sorge alle 6 e tramonta alle 21. */
export const DAWN_HOUR = 6
export const DUSK_HOUR = DAWN_HOUR + DUSK * 24

export interface DayTime {
	/** Da 0 a 24. */
	hour: number
	night: boolean
	/** Quanto è già buio, da 0 a 1. */
	dark: number
	/** Qui il sole non sorge mai. */
	endless: boolean
}
export const dayTime = (time: number, endless = false): DayTime => ({
	endless,
	hour: (((time % DAY) / DAY) * 24 + DAWN_HOUR) % 24,
	night: isNight(time),
	dark: darkness(time),
})

/** Lo stesso giorno, a un'altra ora. */
export const atHour = (time: number, hour: number) => (Math.floor(time / DAY) + ((hour - DAWN_HOUR + 24) % 24) / 24) * DAY

/** La strada tra i primi due porti resta libera: è la prima rotta di chiunque. */
function nearRoute(p: Point, route: Point[]) {
	return route.slice(1).some((b, i) => {
		const a = route[i]
		const [dx, dz] = [b.x - a.x, b.z - a.z]
		const t = Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.z - a.z) * dz) / (dx * dx + dz * dz || 1)))
		return distance(p, { x: a.x + dx * t, z: a.z + dz * t }) < LAIR_RADIUS + HUNT_MARGIN
	})
}

/** I covi sono fissi per tutta la partita: deboli verso il centro del mare, forti ai bordi. */
export function placeLairs(map: number, { islands, ports }: Atlas, { rise, rule }: Pick<SeaInfo, 'rise' | 'rule'> = { rise: 0, rule: null }): Omit<Lair, 'sea'>[] {
	const waters = new Waters([...islands, ...ports.map(pierLand)], WORLD_SIZE)
	const wanted = LAIRS + (rule === 'beasts' ? MORE_LAIRS : 0)
	const [first, second] = [1, 2].map(id => traderBerth(islands, ports.find(port => port.id === id)!, 0))
	const route = [first, ...waters.find(first, second), ...waters.find(second, first)]
	const state = { seed: map * 7919 + 13 }
	const lairs: Omit<Lair, 'sea'>[] = []
	const most = WORLD_SIZE / 2 - LAIR_RADIUS - 10
	let stuck = 0
	for (let tries = 0; lairs.length < wanted && tries < 20_000; tries++) {
		// Uno per anello. Dove le isole non lasciano posto si cerca sempre più lontano dal proprio anello.
		const drift = (nextRandom(state) - 0.5) * (stuck++ / 40)
		const out = most * Math.max(0, Math.min(1, (lairs.length + nextRandom(state) + drift) / wanted))
		const angle = nextRandom(state) * Math.PI * 2
		const at = { x: Math.sin(angle) * out, z: Math.cos(angle) * out }
		if (
			shoreDistance(islands, at) < LAIR_RADIUS + 12 ||
			ports.some(port => distance(port.dock, at) < port.safeRadius + LAIR_RADIUS + 20) ||
			lairs.some(lair => distance(lair, at) < LAIR_RADIUS * 3) ||
			nearRoute(at, route) ||
			distance(ports[0].dock, at) < QUIET_START
		)
			continue
		stuck = 0
		lairs.push({
			...at,
			id: lairs.length + 1,
			r: LAIR_RADIUS,
			level: rise + Math.max(1, Math.round(1 + (9 * out) / most + nextRandom(state) - 0.5)),
			shipId: null,
			left: 0,
			rest: LAIR_REST,
			next: null,
		})
	}
	return lairs
}

/** Probabilità al secondo di essere avvistati: conta il livello di entrambi. */
export const huntRate = (hunter: number, prey: number) => (0.05 * hunter) / (hunter + prey)

interface Sea {
	world: World
	random: () => number
	spawn: (spawn: EnemySpawn) => Ship
	ship: (id: number | null) => Ship | undefined
	isSafe: (p: Point) => boolean
	provoke: (ship: Ship, targetId: number) => void
}

/** I covi e chi li abita. */
export class Lairs {
	private inside: Lair | null = null

	constructor(private readonly sea: Sea) {}

	of(beast: Ship) {
		return this.sea.world.lairs.find(lair => lair.shipId === beast.id)
	}

	/** Chi c'è adesso, o chi arriverà se si è già capito. */
	resident(lair: Lair): { category: BeastId; level: number } | null {
		const beast = this.sea.ship(lair.shipId)
		if (beast && isBeast(beast.category)) return { category: beast.category, level: beast.level }
		return lair.left < lair.rest * (1 - FORESEEN) ? lair.next : null
	}

	private pick(lair: Lair, night: boolean): Lair['next'] {
		if (this.sea.random() < KRAKEN_CHANCE) {
			const [low, high] = CATEGORIES.kraken.beast!.levels
			return { category: 'kraken', level: low + Math.floor(this.sea.random() * (high - low + 1)) }
		}
		const level = lair.level + (night ? NIGHT_LEVELS : 0)
		const able = (Object.keys(CATEGORIES) as BeastId[]).filter(id => {
			const beast = CATEGORIES[id].beast
			return beast && id !== 'kraken' && beast.levels[0] <= level && level <= beast.levels[1] && (beast.night === null || beast.night === night)
		})
		return { category: able[Math.floor(this.sea.random() * able.length)], level }
	}

	/** Se nel mare del covo è notte, adesso o tra un po'. */
	private nightAt(lair: Lair, seconds = 0) {
		const { time, seas } = this.sea.world
		return nightIn(time + seconds, seas[lair.sea - 1])
	}

	private rest(lair: Lair, seconds: number) {
		lair.called = false
		lair.shipId = null
		lair.left = lair.rest = seconds
		lair.next = this.pick(lair, this.nightAt(lair, seconds))
	}

	/** Il covo in cui si trova un punto. */
	around(p: Point) {
		return this.sea.world.lairs.find(lair => distance(lair, p) < lair.r)
	}

	/** Per le prove: fa emergere un mostro a scelta al posto di quello che c'è. */
	call(lair: Lair, category: BeastId) {
		const { world, spawn } = this.sea
		const [low, high] = CATEGORIES[category].beast!.levels
		const level = Math.max(low, Math.min(high, lair.level))
		world.ships = world.ships.filter(s => s.id !== lair.shipId)
		lair.shipId = spawn({ category, level, home: { x: lair.x, z: lair.z }, roam: 15 }).id
		lair.next = null
		lair.called = true
		world.events.push({ type: 'emerge', at: { x: lair.x, z: lair.z } })
	}

	step(dt: number) {
		const { world, ship } = this.sea
		for (const lair of world.lairs) {
			const night = this.nightAt(lair)
			const beast = ship(lair.shipId)
			if (beast) {
				const when = CATEGORIES[beast.category].beast!.night
				if (lair.called || when === null || when === night || beast.targetId !== null) continue
				world.ships = world.ships.filter(s => s !== beast)
				world.events.push({ type: 'dive', at: { x: beast.x, z: beast.z } })
				this.rest(lair, CHANGE_OVER)
				continue
			}
			// Il mostro di prima è stato ucciso.
			if (lair.shipId !== null) this.rest(lair, LAIR_REST)
			lair.left -= dt
			if (lair.left > 0) continue
			const { category, level } = (lair.next ??= this.pick(lair, night))!
			lair.shipId = this.sea.spawn({ category, level, home: { x: lair.x, z: lair.z }, roam: 15 }).id
			lair.next = null
			world.events.push({ type: 'emerge', at: { x: lair.x, z: lair.z } })
		}
		const player = ship(world.playerId)
		const inside = (player && this.around(player)) ?? null
		if (inside && inside !== this.inside) world.events.push({ type: 'lair', lairId: inside.id })
		this.inside = inside
	}

	/** Si muove appena, attacca chi entra nel covo e lo insegue per poco. */
	guide(beast: Ship, dt: number) {
		const { world, ship, random } = this.sea
		const lair = this.of(beast)
		if (!lair) return
		const target = ship(beast.targetId)
		if (beast.targetId !== null) {
			beast.aggro -= dt
			if (target && beast.aggro > 0 && distance(target, lair) < lair.r + LEASH && !this.sea.isSafe(target)) return
			beast.targetId = null
			beast.chasing = false
			beast.path = [{ ...beast.home }]
			if (target) world.events.push({ type: 'lostInterest', shipId: beast.id })
			return
		}
		for (const prey of world.ships) {
			if (prey.owner !== 'player' || distance(prey, lair) > lair.r || this.sea.isSafe(prey)) continue
			// La nave del giocatore è un'intrusa, un mercantile può passare inosservato.
			if (prey.id === world.playerId || random() < huntRate(beast.level, prey.level) * dt) {
				this.sea.provoke(beast, prey.id)
				return
			}
		}
		// Gira attorno al covo senza fermarsi: c'è sempre già un punto dopo quello a cui sta andando.
		if (beast.path.length > 1) return
		const from = beast.path[0] ?? beast
		const way = beast.id % 2 ? 1 : -1
		const angle = Math.atan2(from.x - lair.x, from.z - lair.z) + way * (0.7 + random() * 0.5)
		const far = beast.roam * (0.75 + random() * 0.6)
		beast.path.push({ x: lair.x + Math.sin(angle) * far, z: lair.z + Math.cos(angle) * far })
	}
}
