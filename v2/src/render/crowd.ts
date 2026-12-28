import type { Point } from '../sim/types'

/** Un cerchio per terra: dove sta un corpo e quanto è largo davvero, con la gonna e ciò che porta. */
export interface Disc extends Point {
	r: number
	/** Il corpo soltanto, senza ciò che porta né l'aria attorno: qui non si entra mai. */
	core: number
}

/** Chi occupa posto: una persona è un cerchio solo, un carretto con la sua bestia una fila di cerchi. */
export interface Body {
	readonly discs: Disc[]
	/** L'ultima volta che si è mosso: chi è lontano da chi guarda sta fermo e non si vede, quindi non conta. */
	seen: number
	hidden: boolean
	/** Da quanti secondi qualcuno gli sbarra la strada. */
	stuck: number
	/** Quanto forte chiede strada: 0 se non la chiede. Nelle strettoie passa chi insiste di più, gli altri tornano indietro. */
	push: number
}

const crowds = new WeakMap<object, Crowd>()
/** Quelli di un'isola: due porti vicini usano lo stesso magazzino e le stesse strade. */
export function crowdOf(terrain: object) {
	let crowd = crowds.get(terrain)
	if (!crowd) crowds.set(terrain, (crowd = new Crowd()))
	return crowd
}

/** Nessuno entra mai dentro qualcun altro: ogni passo si chiede prima qui. */
export class Crowd {
	private readonly bodies = new Set<Body>()
	private now = 0

	join(body: Body) {
		this.bodies.add(body)
	}

	/** Segna chi si sta muovendo adesso. */
	mark(time: number, bodies: Iterable<Body>) {
		this.now = time
		for (const body of bodies) body.seen = time
	}

	private readonly queues = new Map<object, { line: Set<Body>; busy: Set<Body> }>()
	/** Chi aspetta davanti a un magazzino, in ordine d'arrivo, e chi ci sta passando. */
	queue(place: object) {
		let queue = this.queues.get(place)
		if (!queue) this.queues.set(place, (queue = { line: new Set(), busy: new Set() }))
		return queue
	}

	/** Solo chi si sta muovendo adesso: nessuno aspetta chi è rimasto fermo in un porto lontano. */
	awake(bodies: Iterable<Body>) {
		return [...bodies].filter(body => Math.abs(this.now - body.seen) < 0.5)
	}

	private *others(me: Body | null) {
		for (const body of this.bodies) if (body !== me && !body.hidden && Math.abs(this.now - body.seen) < 0.5) yield body
	}

	/** Si può spostare un cerchio di `me` da dov'è a `to`? Ci si può sempre allontanare, e sfiorare di lato chi è già accanto. */
	free(me: Body, from: Disc, to: Point) {
		const step = Math.hypot(to.x - from.x, to.z - from.z)
		for (const body of this.others(me))
			for (const { x, z, r, core } of body.discs) {
				const far = Math.hypot(to.x - x, to.z - z)
				if (far >= from.r + r) continue
				const nearer = Math.hypot(from.x - x, from.z - z) - far
				if (nearer > (far < from.core + core ? 1e-6 : step * 0.45)) return false
			}
		return true
	}

	/** Non c'è nessuno attorno a un punto? */
	vacant({ x, z }: Point, room: number) {
		for (const body of this.others(null)) for (const disc of body.discs) if (Math.hypot(disc.x - x, disc.z - z) < room + disc.r) return false
		return true
	}

	/** Da che parte deve spostarsi `me` per fare posto a chi insiste più di lui. */
	pressed(me: Body, { x, z, r }: Disc) {
		const away = { x: 0, z: 0, push: 0 }
		for (const body of this.others(me)) {
			if (body.push <= me.push) continue
			for (const disc of body.discs) {
				const [dx, dz] = [x - disc.x, z - disc.z]
				const far = Math.hypot(dx, dz) || 1e-3
				if (far > r + disc.r + 0.3) continue
				away.x += dx / far
				away.z += dz / far
				away.push = Math.max(away.push, body.push)
			}
		}
		return away.push ? away : null
	}

	/** Da che parte deve spostarsi chi sta fermo per fare posto: a chi gli è addosso, o a chi aspetta di passare. */
	yield(me: Body, { x, z, r }: Disc): Point | null {
		let away: Point | null = null
		for (const body of this.others(me))
			for (const disc of body.discs) {
				const [dx, dz] = [x - disc.x, z - disc.z]
				const far = Math.hypot(dx, dz) || 1e-3
				if (far > r + disc.r + (body.stuck > 0.5 ? 0.3 : 0)) continue
				away ??= { x: 0, z: 0 }
				away.x += dx / far
				away.z += dz / far
			}
		return away
	}
}
