import type { Bounds } from './chart'
import { distance } from './path'
import type { Circle, Point } from './types'

/** Lato di una casella di nebbia. */
export const FOG_CELL = 12
const EVERY = 0.2
/** Parte del raggio in cui la vista va calando. */
const DIMMING = 0.35

/** Quanto bene si vede a una certa distanza: tutto da vicino, poi sempre meno fino al limite. */
const sharpness = (d: number, r: number) => Math.max(0, Math.min(1, (1 - d / r) / DIMMING))

/** La posizione nel mondo del centro della casella `i` lungo un lato che comincia in `from`. */
export const middleOf = (i: number, from: number) => from + (i + 0.5) * FOG_CELL

/** Raggio della zona in cui si nasconde una nave: dal centro anche la nave più piccola vede fino al bordo. */
export const HIDING = 45
const HIDING_CELL = 60

/**
 * Una zona di mare che contiene la nave, ma non attorno a lei: il mare è diviso in caselle, diverse
 * per ogni nave, e la zona resta ferma finché la nave non cambia casella.
 */
export function hidingArea({ id, x, z }: Point & { id: number }): Circle {
	const middle = (v: number, shift: number) => (Math.floor((v - shift) / HIDING_CELL) + 0.5) * HIDING_CELL + shift
	return { x: middle(x, (id * 37) % HIDING_CELL), z: middle(z, (id * 23) % HIDING_CELL), r: HIDING }
}

/** Cosa si vede adesso e cosa si è già visto. */
export class Vision {
	/** Caselle per il largo e per il lungo. */
	nx = 0
	nz = 0
	/** Quanto bene si vede adesso ogni casella: 1 vicino a chi guarda, poi sempre meno fino a 0. */
	watched = new Float32Array(0)
	explored = new Uint8Array(0)
	/** Quante caselle si sono viste finora. */
	known = 0
	private eyes: Circle[] = []
	private left = 0

	constructor(public bounds: Bounds) {
		this.stretch(bounds)
	}

	/** Allarga il mondo, senza dimenticare ciò che si è visto. */
	stretch(bounds: Bounds) {
		const old = { explored: this.explored, nx: this.nx, nz: this.nz, from: this.bounds }
		this.bounds = bounds
		this.nx = Math.round(bounds.width / FOG_CELL)
		this.nz = Math.round(bounds.depth / FOG_CELL)
		this.watched = new Float32Array(this.nx * this.nz)
		this.explored = new Uint8Array(this.nx * this.nz)
		if (old.explored.length) this.fill(old.explored, old.nx, old.from)
	}

	/** Segna come viste le caselle di un riquadro largo `side` che comincia in `from`. */
	fill(cells: Uint8Array, side: number, from: Point) {
		const [x0, z0] = [this.column(from.x + 1), this.row(from.z + 1)]
		for (let i = 0; i < cells.length; i++) if (cells[i]) this.mark((z0 + Math.floor(i / side)) * this.nx + x0 + (i % side))
	}

	/** Le caselle di un riquadro quadrato: è così che si salva ogni mare. */
	tile(from: Point, side: number) {
		const [x0, z0] = [this.column(from.x + 1), this.row(from.z + 1)]
		return Uint8Array.from({ length: side * side }, (_, i) => this.explored[(z0 + Math.floor(i / side)) * this.nx + x0 + (i % side)])
	}

	private mark(i: number) {
		if (this.explored[i]) return
		this.explored[i] = 1
		this.known++
	}

	private column(x: number) {
		return Math.floor((x - this.bounds.x) / FOG_CELL)
	}

	private row(z: number) {
		return Math.floor((z - this.bounds.z) / FOG_CELL)
	}

	step(dt: number, eyes: () => Circle[], found: () => Circle[]) {
		this.left -= dt
		if (this.left > 0) return
		this.left = EVERY
		this.look(eyes(), found())
	}

	/** `found` sono le zone scoperte per intero, anche dove adesso non guarda nessuno. */
	look(eyes: Circle[], found: Circle[] = []) {
		this.eyes = eyes
		this.watched.fill(0)
		for (const eye of eyes)
			this.within(eye, (i, d) => {
				this.mark(i)
				this.watched[i] = Math.max(this.watched[i], sharpness(d, eye.r))
			})
		for (const zone of found) this.within(zone, i => this.mark(i))
	}

	/** Le caselle con il centro dentro un cerchio. */
	private within(eye: Circle, visit: (i: number, distance: number) => void) {
		const { nx, nz, bounds } = this
		for (let z = Math.max(0, this.row(eye.z - eye.r)); z <= Math.min(nz - 1, this.row(eye.z + eye.r)); z++)
			for (let x = Math.max(0, this.column(eye.x - eye.r)); x <= Math.min(nx - 1, this.column(eye.x + eye.r)); x++) {
				const d = Math.hypot(middleOf(x, bounds.x) - eye.x, middleOf(z, bounds.z) - eye.z)
				if (d <= eye.r) visit(z * nx + x, d)
			}
	}

	/** Qualcuno di amico lo vede adesso. */
	sees(p: Point) {
		for (const eye of this.eyes) if (distance(eye, p) <= eye.r) return true
		return false
	}

	/** Quanto si vede bene adesso, da 0 a 1. */
	clarity(p: Point) {
		let best = 0
		for (const eye of this.eyes) best = Math.max(best, sharpness(distance(eye, p), eye.r))
		return best
	}

	/** È già stato visto almeno una volta. */
	knows(p: Point) {
		const x = this.column(p.x)
		const z = this.row(p.z)
		return x >= 0 && z >= 0 && x < this.nx && z < this.nz && this.explored[z * this.nx + x] === 1
	}
}
