import type { Island, Point } from './types'

const CELL = 5
const CLEARANCE = 5

export const distance = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.z - b.z)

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

/** Una rotta in mare aperto che aggira le isole, senza il punto di partenza. */
export class Navigator {
	private readonly n: number
	private readonly half: number
	private readonly blocked: Uint8Array

	constructor(
		private readonly islands: Land[],
		size: number,
	) {
		this.n = Math.floor(size / CELL)
		this.half = size / 2
		this.blocked = new Uint8Array(this.n * this.n)
		for (let i = 0; i < this.blocked.length; i++)
			this.blocked[i] = shoreDistance(islands, this.toPoint(i)) < CLEARANCE ? 1 : 0
	}

	private toPoint(i: number): Point {
		return {
			x: ((i % this.n) + 0.5) * CELL - this.half,
			z: (Math.floor(i / this.n) + 0.5) * CELL - this.half,
		}
	}

	/** La cella di mare libera più vicina al punto. */
	private freeCell(p: Point): number {
		const clamp = (v: number) =>
			Math.max(0, Math.min(this.n - 1, Math.floor((v + this.half) / CELL)))
		const cx = clamp(p.x)
		const cz = clamp(p.z)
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

	/** Il punto riportato dentro i confini del mondo. */
	inside(p: Point): Point {
		const limit = this.half - CELL
		return { x: Math.max(-limit, Math.min(limit, p.x)), z: Math.max(-limit, Math.min(limit, p.z)) }
	}

	/** Il punto stesso se è navigabile, altrimenti il mare più vicino. */
	nearestSea(p: Point): Point {
		const inside = this.inside(p)
		if (shoreDistance(this.islands, inside) >= CLEARANCE) return inside
		return this.toPoint(this.freeCell(inside))
	}

	/** Vero se si può andare dritti da un punto all'altro senza toccare la costa. */
	clear(from: Point, to: Point) {
		return lineIsClear(this.islands, from, to, CLEARANCE - 1)
	}

	find(from: Point, to: Point): Point[] {
		const goal = this.nearestSea(to)
		if (lineIsClear(this.islands, from, goal, CLEARANCE - 1)) return [goal]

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
					if (this.blocked[j]) continue
					const c = cost[i] + Math.hypot(dx, dz)
					if (c < cost[j] - 1e-4) {
						cost[j] = c
						previous[j] = i
						open.push(j, c + distance(this.toPoint(j), endPoint) / CELL)
					}
				}
		}
		if (previous[end] < 0) return [goal]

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
				if (lineIsClear(this.islands, at, cells[j], CLEARANCE - 1)) {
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
