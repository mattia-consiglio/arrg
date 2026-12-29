import { GATE, gateBy, GATES, originOf, PITCH, seaAt, sidesOf, WALL, wallDistance } from './chart'
import type { Island, Point } from './types'

const CELL = 5
const CLEARANCE = 5

/** Si chiede migliaia di volte a fotogramma, e `Math.hypot` costa quindici volte tanto. */
export const distance = (a: Point, b: Point) => {
	const dx = a.x - b.x
	const dz = a.z - b.z
	return Math.sqrt(dx * dx + dz * dz)
}

/** Distanza dalla costa: negativa sulla terra, positiva in mare. */
export type Land = Pick<Island, 'land' | 'center' | 'radius'>

export function shoreDistance(islands: Land[], p: Point): number {
	let best = Infinity
	for (const island of islands) {
		// Da un'isola lontana non serve guardare ogni cerchio.
		if (distance(island.center, p) - island.radius >= best) continue
		for (const c of island.land) best = Math.min(best, distance(c, p) - c.r)
	}
	return best
}

export type Rock = Point & { r: number }

/** Quanto passa lontano da un punto il tratto da `a` a `b`. */
function fromLine(p: Point, a: Point, b: Point) {
	const dx = b.x - a.x
	const dz = b.z - a.z
	const t = Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.z - a.z) * dz) / (dx * dx + dz * dz || 1)))
	return Math.hypot(a.x + dx * t - p.x, a.z + dz * t - p.z)
}

/** Il punto spostato sul bordo dello spazio che serve attorno a un ingombro, se ci cade dentro. */
function pushOut(p: Point, rock: Rock): Point {
	const d = distance(rock, p)
	if (d >= rock.r) return p
	const [nx, nz] = d > 0.01 ? [(p.x - rock.x) / d, (p.z - rock.z) / d] : [1, 0]
	return { x: rock.x + nx * (rock.r + 0.5), z: rock.z + nz * (rock.r + 0.5) }
}

function lineIsClear(islands: Land[], a: Point, b: Point, clearance: number) {
	const dx = b.x - a.x
	const dz = b.z - a.z
	const len2 = dx * dx + dz * dz || 1
	for (const island of islands)
		for (const c of island.land) {
			const t = Math.max(0, Math.min(1, ((c.x - a.x) * dx + (c.z - a.z) * dz) / len2))
			if (Math.hypot(a.x + dx * t - c.x, a.z + dz * t - c.z) < c.r + clearance) return false
		}
	return true
}

/** Le celle da visitare, sempre dalla più promettente. */
class Queue {
	private readonly items: { i: number; f: number }[] = []

	push(i: number, f: number) {
		const { items } = this
		let at = items.length
		items.push({ i, f })
		while (at > 0) {
			const up = (at - 1) >> 1
			if (items[up].f <= f) break
			items[at] = items[up]
			at = up
		}
		items[at] = { i, f }
	}

	/** -1 quando è vuota. */
	pop() {
		const { items } = this
		if (!items.length) return -1
		const top = items[0]
		const last = items.pop()!
		if (items.length) {
			let at = 0
			for (;;) {
				let down = at * 2 + 1
				if (down >= items.length) break
				if (down + 1 < items.length && items[down + 1].f < items[down].f) down++
				if (items[down].f >= last.f) break
				items[at] = items[down]
				at = down
			}
			items[at] = last
		}
		return top.i
	}
}

/** Le rotte dentro un mare solo: un quadrato d'acqua con le sue isole. */
export class Waters {
	private readonly n: number
	private readonly half: number
	private readonly blocked: Uint8Array

	constructor(
		private readonly islands: Land[],
		size: number,
		private readonly center: Point = { x: 0, z: 0 },
	) {
		this.n = Math.floor(size / CELL)
		this.half = size / 2
		this.blocked = new Uint8Array(this.n * this.n)
		for (let i = 0; i < this.blocked.length; i++)
			this.blocked[i] = shoreDistance(islands, this.toPoint(i)) < CLEARANCE ? 1 : 0
	}

	private toPoint(i: number): Point {
		return {
			x: ((i % this.n) + 0.5) * CELL - this.half + this.center.x,
			z: (Math.floor(i / this.n) + 0.5) * CELL - this.half + this.center.z,
		}
	}

	/** La cella di mare libera più vicina al punto. */
	private freeCell(p: Point): number {
		const clamp = (v: number) =>
			Math.max(0, Math.min(this.n - 1, Math.floor((v + this.half) / CELL)))
		const cx = clamp(p.x - this.center.x)
		const cz = clamp(p.z - this.center.z)
		let best = -1
		let bestDistance = Infinity
		for (let r = 0; r < this.n; r++) {
			for (let z = Math.max(0, cz - r); z <= Math.min(this.n - 1, cz + r); z++)
				for (let x = Math.max(0, cx - r); x <= Math.min(this.n - 1, cx + r); x++) {
					if (Math.max(Math.abs(x - cx), Math.abs(z - cz)) !== r) continue
					const i = z * this.n + x
					const d = distance(this.toPoint(i), p)
					if (!this.blocked[i] && d < bestDistance) {
						best = i
						bestDistance = d
					}
				}
			// Un anello in più, perché gli angoli di un anello sono più lontani dei lati di quello dopo.
			if (best >= 0 && bestDistance <= r * CELL) break
		}
		return best
	}

	/** Il punto riportato dentro i confini di questo mare. */
	inside(p: Point): Point {
		const limit = this.half - CELL
		const { x, z } = this.center
		return { x: x + Math.max(-limit, Math.min(limit, p.x - x)), z: z + Math.max(-limit, Math.min(limit, p.z - z)) }
	}

	/** Il punto stesso se è navigabile, altrimenti il mare più vicino. */
	nearestSea(p: Point): Point {
		const inside = this.inside(p)
		if (shoreDistance(this.islands, inside) >= CLEARANCE) return inside
		return this.toPoint(this.freeCell(inside))
	}

	/** Vero se si può andare dritti da un punto all'altro senza toccare la costa né ciò che ingombra. */
	clear(from: Point, to: Point, rocks: Rock[] = []) {
		return lineIsClear(this.islands, from, to, CLEARANCE - 1) && rocks.every(c => fromLine(c, from, to) >= c.r - 0.1)
	}

	/** `rocks`: ciò che ingombra il mare per un po', come le torri, con lo spazio che serve attorno. */
	find(from: Point, to: Point, rocks: Rock[] = []): Point[] {
		// Chi ci è già dentro deve poterne uscire.
		const round = rocks.filter(c => distance(c, from) > c.r)
		const goal = this.nearestSea(rocks.reduce(pushOut, to))
		const free = (a: Point, b: Point) => this.clear(a, b, round)
		if (free(from, goal)) return [goal]

		const { n } = this
		const start = this.freeCell(from)
		const end = this.freeCell(goal)
		const cost = new Float32Array(n * n).fill(Infinity)
		const previous = new Int32Array(n * n).fill(-1)
		const open = new Queue()
		open.push(start, 0)
		cost[start] = 0
		const endPoint = this.toPoint(end)

		for (let i = open.pop(); i >= 0; i = open.pop()) {
			if (i === end) break
			const x = i % n
			const z = Math.floor(i / n)
			for (let dz = -1; dz <= 1; dz++)
				for (let dx = -1; dx <= 1; dx++) {
					const nx = x + dx
					const nz = z + dz
					if ((!dx && !dz) || nx < 0 || nz < 0 || nx >= n || nz >= n) continue
					const j = nz * n + nx
					// Accanto alla meta il centro della cella può cadere nell'ingombro anche se la meta è fuori.
					if (this.blocked[j] || (round.length && j !== end && round.some(c => distance(c, this.toPoint(j)) < c.r))) continue
					const c = cost[i] + Math.hypot(dx, dz)
					if (c < cost[j] - 1e-4) {
						cost[j] = c
						previous[j] = i
						open.push(j, c + distance(this.toPoint(j), endPoint) / CELL)
					}
				}
		}
		// Se gli ingombri chiudono ogni passaggio contano solo le isole.
		if (previous[end] < 0) return round.length ? this.find(from, goal) : [goal]

		const cells: Point[] = [goal]
		for (let i = previous[end]; i !== start && i >= 0; i = previous[i])
			cells.unshift(this.toPoint(i))

		// Tiene solo i punti di svolta.
		const path: Point[] = []
		let at = from
		let k = 0
		while (k < cells.length) {
			let far = k
			for (let j = cells.length - 1; j > k; j--)
				if (free(at, cells[j])) {
					far = j
					break
				}
			path.push(cells[far])
			at = cells[far]
			k = far + 1
		}
		return path
	}
}

/** Acqua tra le mura e il punto più vicino in cui si può andare. */
const OFF_WALL = 10
/** Un mare navigabile, da un muro all'altro. */
export const REACH = PITCH - 2 * (WALL + OFF_WALL) + 2 * CELL
/** Quanto si sta di lato attraversando un varco: chi va e chi viene tengono ognuno la propria destra. */
const LANE = 9
/** Quanto si sta alla larga dai lati del varco. */
const JAMB = 6

/** Il passaggio di un varco, uscendo da un mare. */
interface Passage {
	sea: number
	into: Point
	out: Point
}

/** Le rotte in tutto il mondo: dentro ogni mare si aggirano le isole, da un mare all'altro si passa dai varchi. */
export class Navigator {
	private readonly seas = new Map<number, Waters>()
	/** Il giro di mari da attraversare per andare da uno all'altro. Cambia solo quando se ne apre uno. */
	private readonly tours = new Map<string, number[]>()

	/** Aggiunge un mare aperto, con le sue isole già al loro posto nel mondo. */
	open(sea: number, islands: Land[]) {
		this.seas.set(sea, new Waters(islands, REACH, originOf(sea)))
		this.tours.clear()
	}

	/** Vero se tra due mari vicini si passa. */
	readonly joined = (a: number, b: number) => this.seas.has(a) && this.seas.has(b)

	/** Il mare aperto in cui sta un punto, o il più vicino se lì non si può andare. */
	private home(p: Point): number {
		const sea = seaAt(p)
		if (this.seas.has(sea)) return sea
		const away = (n: number) => distance(p, this.seas.get(n)!.inside(p))
		return [...this.seas.keys()].reduce((a, b) => (away(b) < away(a) ? b : a))
	}

	/** Metri d'acqua fino alle mura. */
	wallAt(p: Point) {
		return wallDistance(p, this.joined)
	}

	/** Riporta in acqua una nave finita contro le mura, a `margin` metri. In un varco la rimette in mezzo. */
	offWall(ship: Point, margin: number) {
		const sea = seaAt(ship)
		if (!this.seas.has(sea)) return void Object.assign(ship, this.inside(ship))
		const { x, z } = originOf(sea)
		for (const { dx, dz, beyond } of sidesOf(sea)) {
			const over = (ship.x - x) * dx + (ship.z - z) * dz - (PITCH / 2 - WALL - margin)
			if (over <= 0) continue
			const across = dx ? ship.z - z : ship.x - x
			const along = across - gateBy(across)
			const aside = Math.abs(along) - (GATE - margin)
			if (this.joined(sea, beyond) && aside < Math.max(over, margin)) {
				if (aside <= 0) continue
				ship.x -= Math.sign(along) * aside * Math.abs(dz)
				ship.z -= Math.sign(along) * aside * Math.abs(dx)
			} else {
				ship.x -= over * dx
				ship.z -= over * dz
			}
		}
	}

	/** Il punto riportato in acque dove si può andare. */
	inside(p: Point): Point {
		return this.seas.has(seaAt(p)) && this.wallAt(p) >= OFF_WALL ? { x: p.x, z: p.z } : this.seas.get(this.home(p))!.inside(p)
	}

	/** Il punto stesso se è navigabile, altrimenti il mare più vicino. */
	nearestSea(p: Point): Point {
		return this.seas.get(this.home(p))!.nearestSea(p)
	}

	/** Come `nearestSea`, ma dalla stessa parte delle mura di chi è lì accanto. */
	nearestTo(p: Point, mate: Point): Point {
		const sea = this.home(mate)
		return this.home(p) === sea || this.clear(mate, p) ? this.nearestSea(p) : this.seas.get(sea)!.nearestSea(p)
	}

	/** Vero se si può andare dritti da un punto all'altro senza toccare coste né mura. */
	clear(from: Point, to: Point, rocks: Rock[] = []) {
		const [a, b] = [seaAt(from), seaAt(to)]
		if (!this.joined(a, b)) return false
		if (a === b) return this.seas.get(a)!.clear(from, to, rocks)
		const side = sidesOf(a).find(s => s.beyond === b)
		if (!side) return false
		const { x, z } = originOf(a)
		const out = (p: Point) => (p.x - x) * side.dx + (p.z - z) * side.dz
		const along = (p: Point) => (p.x - x) * side.dz + (p.z - z) * side.dx
		// Si passa in un varco quando la retta ci sta dentro da una faccia all'altra delle mura.
		const [near, far] = [PITCH / 2 - WALL, PITCH / 2 + WALL].map(depth => {
			const t = Math.max(0, Math.min(1, (depth - out(from)) / (out(to) - out(from) || 1)))
			return along(from) + (along(to) - along(from)) * t
		})
		return (
			[near, far].every(p => Math.abs(p - gateBy(near)) < GATE - JAMB) && this.seas.get(a)!.clear(from, to, rocks) && this.seas.get(b)!.clear(from, to, rocks)
		)
	}

	/** I mari da attraversare, estremi compresi: la strada con meno varchi. */
	private tour(from: number, to: number): number[] {
		const key = `${from}-${to}`
		const known = this.tours.get(key)
		if (known) return known
		const before = new Map<number, number>([[from, from]])
		const line = [from]
		for (const sea of line) {
			if (sea === to) break
			for (const { beyond } of sidesOf(sea))
				if (this.seas.has(beyond) && !before.has(beyond)) {
					before.set(beyond, sea)
					line.push(beyond)
				}
		}
		const tour = [to]
		while (tour[0] !== from) tour.unshift(before.get(tour[0])!)
		this.tours.set(key, tour)
		return tour
	}

	/** Una rotta che aggira le isole e passa dai varchi, senza il punto di partenza. `rocks` come in `Waters.find`. */
	find(from: Point, to: Point, rocks: Rock[] = []): Point[] {
		const [start, end] = [this.home(from), this.home(to)]
		const within = (sea: number) => rocks.filter(c => seaAt(c) === sea)
		if (start === end) return this.seas.get(start)!.find(from, to, within(start))
		const path: Point[] = []
		let at = from
		for (const { sea, into, out } of this.passages(from, to, this.tour(start, end))) {
			path.push(...this.seas.get(sea)!.find(at, into, within(sea)), out)
			at = out
		}
		path.push(...this.seas.get(end)!.find(at, to, within(end)))
		return this.straighten(from, path, rocks.filter(c => distance(c, from) > c.r))
	}

	/** Da quali varchi passare per fare meno strada, con dove si entra e dove si esce da ognuno. */
	private passages(from: Point, to: Point, tour: number[]): Passage[] {
		let ways: { long: number; at: Point; through: Passage[] }[] = [{ long: 0, at: from, through: [] }]
		tour.slice(0, -1).forEach((sea, i) => {
			const { dx, dz } = sidesOf(sea).find(s => s.beyond === tour[i + 1])!
			const { x, z } = originOf(sea)
			const depth = WALL + OFF_WALL
			ways = GATES.map(gate => {
				const mouth = (far: number) => ({ x: x + dx * far + Math.abs(dz) * gate - dz * LANE, z: z + dz * far + Math.abs(dx) * gate + dx * LANE })
				const [into, out] = [mouth(PITCH / 2 - depth), mouth(PITCH / 2 + depth)]
				const [best] = ways.map(way => ({ ...way, long: way.long + distance(way.at, into) + depth * 2 })).sort((a, b) => a.long - b.long)
				return { long: best.long, at: out, through: [...best.through, { sea, into, out }] }
			})
		})
		return ways.reduce((a, b) => (b.long + distance(b.at, to) < a.long + distance(a.at, to) ? b : a)).through
	}

	/** Salta i punti di cui si può fare a meno: chi passa già in linea con un varco non fa deviazioni. */
	private straighten(from: Point, path: Point[], rocks: Rock[]) {
		const short: Point[] = []
		let at = from
		for (let i = 0; i < path.length; i++) {
			if (i < path.length - 1 && this.clear(at, path[i + 1], rocks)) continue
			short.push((at = path[i]))
		}
		return short
	}
}
