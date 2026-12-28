import { followLimit, isWarship, statsFor } from './data'
import { distance } from './path'
import type { Point, Port, Post, Ship, World } from './types'

/** Navi da guerra che possono stare a difesa di un porto, e scortare un mercantile. */
export const GUARD_LIMIT = 3
export const ESCORT_LIMIT = 2
/** Vita recuperata ogni secondo nelle acque dei propri porti. */
const REPAIR = 0.02
/** Fin dove si allontanano per combattere, rispetto a chi o cosa proteggono. */
const LEASH: Record<Post['kind'], number> = { follow: 85, guard: 95, escort: 70 }
/** Vicino al proprio posto, con il capofila fermo, ci si ferma. */
const SETTLED = 7
/** Secondi tra una correzione di rotta e l'altra. */
const REPLAN = 0.4
/** Rispetto al capofila, di lato e in avanti: i vascelli davanti, le bombarde dietro. */
const FRONT: [number, number][] = [[-13, 13], [13, 13], [0, 23], [-23, 4], [23, 4]]
const REAR: [number, number][] = [[-12, -15], [12, -15], [0, -25], [-23, -8], [23, -8]]
/** Davanti al molo, dove non intralciano chi entra. */
const HARBOUR: [number, number][] = [[-25, 20], [25, 20], [0, 33]]

interface Realm {
	world: World
	/** Il punto navigabile più vicino, dalla stessa parte delle mura di `mate`. */
	nearestSea: (p: Point, mate: Point) => Point
	travel: (ship: Ship, to: Point) => void
	offDock: (port: Port, side: number, forward: number) => Point
	isSafe: (p: Point) => boolean
	attack: (ship: Ship, targetId: number) => void
}

/** Le navi da guerra del giocatore: seguono lui, difendono un porto o scortano un mercantile. */
export class Squadron {
	constructor(private readonly realm: Realm) {}

	get ships() {
		return this.realm.world.ships.filter(s => s.owner === 'player' && isWarship(s))
	}

	/** Chi ha lo stesso ordine. */
	mates(post: Post) {
		return this.ships.filter(s => s.post?.kind === post.kind && s.post.id === post.id)
	}

	/** Posti per un ordine, occupati e in tutto. */
	room(post: Post): { used: number; most: number } {
		const { world } = this.realm
		const level = world.ships.find(s => s.id === world.playerId)?.level ?? 1
		const most = { follow: followLimit(level), guard: GUARD_LIMIT, escort: ESCORT_LIMIT }[post.kind]
		return { used: this.mates(post).length, most }
	}

	/** Dà un ordine a una nave, se c'è ancora posto. */
	assign(ship: Ship, post: Post) {
		const { ports, routes, ships } = this.realm.world
		if (post.kind === 'guard' && !ports.some(p => p.id === post.id && p.owner === 'player')) return false
		if (post.kind === 'escort' && !ships.some(s => s.id === routes.find(r => r.id === post.id)?.shipId)) return false
		if (ship.post?.kind === post.kind && ship.post.id === post.id) return true
		const { used, most } = this.room(post)
		if (used >= most) return false
		Object.assign(ship, { post, targetId: null, chasing: false, path: [], repathLeft: 0 })
		return true
	}

	/** Chi resta senza ordine, per esempio perché il porto è perduto, va a difendere quello con più posto. */
	reassign(ship: Ship) {
		const ports = this.realm.world.ports
			.filter(p => p.owner === 'player')
			.sort((a, b) => distance(a.dock, ship) - distance(b.dock, ship))
		const free = ports.find(p => this.assign(ship, { kind: 'guard', id: p.id }))
		// Tutti pieni: si stringono nel porto più vicino.
		if (!free) Object.assign(ship, { post: { kind: 'guard', id: ports[0].id }, targetId: null, chasing: false, path: [] })
	}

	/** Chi segue o scorta, undefined per chi difende un porto. */
	leader(post: Post): Ship | undefined {
		const { world } = this.realm
		const id = post.kind === 'follow' ? world.playerId : world.routes.find(r => r.id === post.id)?.shipId
		return post.kind === 'guard' ? undefined : world.ships.find(s => s.id === id)
	}

	/** Al passo del capofila, un po' di più per riprendere il proprio posto. */
	pace(ship: Ship, speed: number) {
		const leader = ship.post && ship.targetId === null && this.leader(ship.post)
		return leader ? Math.max(speed, statsFor(leader).speed * 1.15, leader.speed * 1.15) : speed
	}

	/** Chi o cosa protegge. */
	private centre(post: Post): Point | undefined {
		return post.kind === 'guard' ? this.realm.world.ports.find(p => p.id === post.id)?.dock : this.leader(post)
	}

	step(dt: number) {
		for (const ship of this.ships) {
			const { maxHp } = statsFor(ship)
			if (ship.hp < maxHp && this.realm.isSafe(ship)) ship.hp = Math.min(maxHp, ship.hp + maxHp * REPAIR * dt)
			const { post } = ship
			const centre = post && this.centre(post)
			if (!post || !centre) {
				// La nave del giocatore torna da sola: chi scortava un mercantile affondato cambia ordine.
				if (post?.kind !== 'follow') this.reassign(ship)
				continue
			}
			const foe = this.foe(ship, post, centre)
			if (foe) {
				if (ship.targetId !== foe.id) this.realm.attack(ship, foe.id)
				continue
			}
			if (ship.targetId !== null) Object.assign(ship, { targetId: null, chasing: false, path: [], repathLeft: 0 })
			this.keepPlace(ship, post, dt)
		}
	}

	/** Il nemico da combattere: quello scelto dal giocatore, oppure chi minaccia ciò che si protegge. */
	private foe(ship: Ship, post: Post, centre: Point): Ship | undefined {
		const { world } = this.realm
		const leader = this.leader(post)
		if (leader && post.kind === 'follow' && leader.chasing && leader.targetId !== null) {
			const chosen = world.ships.find(s => s.id === leader.targetId)
			if (chosen) return chosen
		}
		const friends = new Set(this.mates(post).map(s => s.id))
		if (leader) friends.add(leader.id)
		if (post.kind === 'guard')
			for (const s of world.ships) if (s.owner === 'player' && distance(s, centre) < LEASH.guard) friends.add(s.id)
		const threats = world.ships.filter(
			s =>
				s.owner === 'enemy' &&
				distance(s, centre) < LEASH[post.kind] &&
				((s.targetId !== null && friends.has(s.targetId)) || (post.kind === 'guard' && s.raids === post.id)),
		)
		// Non si cambia bersaglio finché quello di prima è ancora una minaccia.
		return threats.find(s => s.id === ship.targetId) ?? threats.sort((a, b) => distance(a, ship) - distance(b, ship))[0]
	}

	private keepPlace(ship: Ship, post: Post, dt: number) {
		ship.repathLeft -= dt
		if (ship.repathLeft > 0) return
		ship.repathLeft = REPLAN
		const { nearestSea, offDock, travel, world } = this.realm
		const mates = this.mates(post)
		if (post.kind === 'guard') {
			const port = world.ports.find(p => p.id === post.id)!
			const place = offDock(port, ...HARBOUR[mates.indexOf(ship) % HARBOUR.length])
			if (distance(ship, place) < SETTLED) ship.path = []
			else if (!ship.path.length) travel(ship, place)
			return
		}
		const lead = this.leader(post)!
		const rank = mates.filter(s => s.category === ship.category).indexOf(ship)
		const [side, ahead] = (ship.category === 'ward' ? FRONT : REAR)[rank % FRONT.length]
		const sin = Math.sin(lead.heading)
		const cos = Math.cos(lead.heading)
		// Si punta a dove sarà quel posto tra poco, altrimenti si resta sempre indietro.
		const forward = ahead + lead.speed * 1.2
		const place = nearestSea({ x: lead.x + sin * forward + cos * side, z: lead.z + cos * forward - sin * side }, lead)
		if (lead.speed < 1 && distance(ship, place) < SETTLED * 2) ship.path = []
		else travel(ship, place)
	}
}
