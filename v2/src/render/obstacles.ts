import type { Point } from '../sim/types'
import { Builder } from './builder'

/** Lato delle caselle in cui si segna l'ingombro. */
const CELL = 0.25
/** Le zone in cui è diviso il terreno: l'ingombro si calcola solo dove passa qualcuno. */
const ZONE = 16
/** Quanto può allargarsi un modello attorno al suo centro. */
const REACH = 13
/** Conta solo ciò che sta tra le caviglie e il cappello: sotto si scavalca, sopra ci si passa sotto. */
const LOW = 0.35
const HIGH = 1.7

/** Qualcosa che ingombra: un tronco tondo, oppure il modello intero, da cui si ricava la pianta. */
export interface Bulk extends Point {
	trunk?: number | null
	draw?: (b: Builder, detailed: boolean) => void
}

const key = (i: number, j: number) => (i + 32768) * 65536 + (j + 32768)

/**
 * Dove una persona non può stare. La pianta di ogni cosa si legge dal suo stesso modello:
 * un edificio nuovo ingombra giusto senza scriverlo da nessuna parte.
 */
export class Obstacles {
	private readonly cells = new Set<number>()
	private readonly zones = new Map<number, Bulk[]>()
	private readonly seen = new Set<number>()
	private readonly done = new Set<Bulk>()

	/** `ground` è la quota del terreno: su un pendio l'altezza d'uomo sale con lui. */
	constructor(private readonly ground: (p: Point) => number) {}

	add(bulk: Bulk) {
		if (bulk.trunk === null) return
		const reach = bulk.trunk ?? REACH
		for (let i = Math.floor((bulk.x - reach - 1) / ZONE); i <= Math.floor((bulk.x + reach + 1) / ZONE); i++)
			for (let j = Math.floor((bulk.z - reach - 1) / ZONE); j <= Math.floor((bulk.z + reach + 1) / ZONE); j++) {
				const zone = key(i, j)
				const list = this.zones.get(zone)
				if (list) list.push(bulk)
				else this.zones.set(zone, [bulk])
				this.seen.delete(zone)
			}
	}

	/** Un modello appena disegnato in `b`, dal triangolo `from` in poi: così non lo si ridisegna apposta. Vero se non lo si conosceva. */
	learn(bulk: Bulk, b: Builder, from: number) {
		if (bulk.trunk !== undefined || this.done.has(bulk)) return false
		this.done.add(bulk)
		this.trace(b, from)
		return true
	}

	/** Qualche edificio è cambiato: lo si guarda di nuovo quando viene ridisegnato. */
	refresh() {
		this.done.clear()
	}

	/** C'è qualcosa a meno di `room` da un punto? */
	hit(x: number, z: number, room: number) {
		this.look(x, z)
		const n = Math.ceil(room / CELL)
		const i = Math.round(x / CELL)
		const j = Math.round(z / CELL)
		for (let a = -n; a <= n; a++) for (let b = -n; b <= n; b++) if (((i + a) * CELL - x) ** 2 + ((j + b) * CELL - z) ** 2 <= room * room && this.cells.has(key(i + a, j + b))) return true
		return false
	}

	/** Il punto libero più vicino. */
	free({ x, z }: Point, room: number): Point {
		if (!this.hit(x, z, room)) return { x, z }
		for (let r = 0.25; r < 4; r += 0.25)
			for (let k = 0; k < 16; k++) {
				const a = (k / 16) * Math.PI * 2
				const p = { x: x + Math.sin(a) * r, z: z + Math.cos(a) * r }
				if (!this.hit(p.x, p.z, room)) return p
			}
		return { x, z }
	}

	/** Si va dritti da un punto all'altro senza urtare niente? */
	clear(a: Point, b: Point, room: number) {
		if (a === b) return !this.hit(a.x, a.z, room)
		const n = Math.ceil(Math.hypot(b.x - a.x, b.z - a.z) / 0.3)
		for (let k = 1; k < n; k++) if (this.hit(a.x + ((b.x - a.x) * k) / n, a.z + ((b.z - a.z) * k) / n, room)) return false
		return true
	}

	/** Guarda in anticipo tutto ciò che sta entro `reach` da un punto, una cosa per volta: chi chiama decide quante prima di tornare al gioco. */
	*survey({ x, z }: Point, reach: number) {
		for (let i = Math.floor((x - reach) / ZONE); i <= Math.floor((x + reach) / ZONE); i++)
			for (let j = Math.floor((z - reach) / ZONE); j <= Math.floor((z + reach) / ZONE); j++) {
				const zone = key(i, j)
				for (const bulk of this.zones.get(zone) ?? []) {
					if (this.done.has(bulk)) continue
					this.study(bulk)
					yield
				}
				this.seen.add(zone)
			}
	}

	private look(x: number, z: number) {
		const zone = key(Math.floor(x / ZONE), Math.floor(z / ZONE))
		if (this.seen.has(zone)) return
		this.seen.add(zone)
		for (const bulk of this.zones.get(zone) ?? []) if (!this.done.has(bulk)) this.study(bulk)
	}

	private study(bulk: Bulk) {
		this.done.add(bulk)
		if (typeof bulk.trunk === 'number') return this.disc(bulk, bulk.trunk)
		const b = new Builder()
		bulk.draw!(b, true)
		this.trace(b, 0)
	}

	private disc({ x, z }: Point, r: number) {
		for (let i = Math.floor((x - r) / CELL); i <= Math.ceil((x + r) / CELL); i++)
			for (let j = Math.floor((z - r) / CELL); j <= Math.ceil((z + r) / CELL); j++) if (Math.hypot(i * CELL - x, j * CELL - z) <= r) this.cells.add(key(i, j))
	}

	/** Segna le caselle toccate dai triangoli ad altezza d'uomo, poi riempie ciò che resta chiuso dentro. */
	private trace({ positions: p, index }: Builder, from: number) {
		const marks = new Set<number>()
		let [i0, i1, j0, j1] = [Infinity, -Infinity, Infinity, -Infinity]
		const levels = new Map<number, number>()
		const level = (i: number, j: number) => {
			const k = key(i, j)
			let y = levels.get(k)
			if (y === undefined) levels.set(k, (y = this.ground({ x: i * CELL, z: j * CELL })))
			return y
		}
		for (let t = from; t < index.length; t += 3) {
			const [a, c, d] = [index[t] * 3, index[t + 1] * 3, index[t + 2] * 3]
			// Gran parte dei triangoli sta tutta sopra o sotto: si scarta guardando solo il primo punto.
			const y = level(Math.round(p[a] / CELL), Math.round(p[a + 2] / CELL))
			if (Math.max(p[a + 1], p[c + 1], p[d + 1]) < y + LOW - 1 || Math.min(p[a + 1], p[c + 1], p[d + 1]) > y + HIGH + 1) continue
			const long = Math.max(Math.hypot(p[c] - p[a], p[c + 1] - p[a + 1], p[c + 2] - p[a + 2]), Math.hypot(p[d] - p[a], p[d + 1] - p[a + 1], p[d + 2] - p[a + 2]), Math.hypot(p[d] - p[c], p[d + 1] - p[c + 1], p[d + 2] - p[c + 2]))
			const n = Math.max(1, Math.ceil(long / (CELL * 0.8)))
			for (let u = 0; u <= n; u++)
				for (let v = 0; v <= n - u; v++) {
					const [s, r] = [u / n, v / n]
					const at = (k: number) => p[a + k] + (p[c + k] - p[a + k]) * s + (p[d + k] - p[a + k]) * r
					const h = at(1)
					const [i, j] = [Math.round(at(0) / CELL), Math.round(at(2) / CELL)]
					const up = h - level(i, j)
					if (up < LOW || up > HIGH) continue
					marks.add(key(i, j))
					;[i0, i1, j0, j1] = [Math.min(i0, i), Math.max(i1, i), Math.min(j0, j), Math.max(j1, j)]
				}
		}
		if (!marks.size) return
		// Dall'esterno si raggiunge tutto tranne l'interno di una casa.
		const outside = new Set<number>()
		const queue = [[i0 - 1, j0 - 1]]
		while (queue.length) {
			const [i, j] = queue.pop()!
			const k = key(i, j)
			if (i < i0 - 1 || i > i1 + 1 || j < j0 - 1 || j > j1 + 1 || outside.has(k) || marks.has(k)) continue
			outside.add(k)
			queue.push([i + 1, j], [i - 1, j], [i, j + 1], [i, j - 1])
		}
		for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) if (!outside.has(key(i, j))) this.cells.add(key(i, j))
	}
}
