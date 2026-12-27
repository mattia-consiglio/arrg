import { distance } from './path'
import type { Circle, Point } from './types'

/** Lato di una casella di nebbia. */
export const FOG_CELL = 12
const EVERY = 0.2
/** Parte del raggio in cui la vista va calando. */
const DIMMING = 0.35

/** Quanto bene si vede a una certa distanza: tutto da vicino, poi sempre meno fino al limite. */
const sharpness = (d: number, r: number) => Math.max(0, Math.min(1, (1 - d / r) / DIMMING))

export const fogCells = (size: number) => Math.ceil(size / FOG_CELL)

/** Cosa si vede adesso e cosa si è già visto. */
export class Vision {
	readonly n: number
	/** Cambia quando la nebbia va ridisegnata. */
	version = 0
	/** Quanto bene si vede adesso ogni casella: 1 vicino a chi guarda, poi sempre meno fino a 0. */
	readonly watched: Float32Array
	private eyes: Circle[] = []
	private left = 0

	constructor(
		private readonly size: number,
		readonly explored: Uint8Array,
	) {
		this.n = fogCells(size)
		this.watched = new Float32Array(this.n * this.n)
	}

	private cell(v: number) {
		return Math.floor((v + this.size / 2) / FOG_CELL)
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
				this.explored[i] = 1
				this.watched[i] = Math.max(this.watched[i], sharpness(d, eye.r))
			})
		for (const zone of found) this.within(zone, i => (this.explored[i] = 1))
		this.version++
	}

	/** Le caselle con il centro dentro un cerchio. */
	private within(eye: Circle, visit: (i: number, distance: number) => void) {
		const { n } = this
		for (let z = Math.max(0, this.cell(eye.z - eye.r)); z <= Math.min(n - 1, this.cell(eye.z + eye.r)); z++)
			for (let x = Math.max(0, this.cell(eye.x - eye.r)); x <= Math.min(n - 1, this.cell(eye.x + eye.r)); x++) {
				const middle = { x: (x + 0.5) * FOG_CELL - this.size / 2, z: (z + 0.5) * FOG_CELL - this.size / 2 }
				const d = distance(middle, eye)
				if (d <= eye.r) visit(z * n + x, d)
			}
	}

	/** Qualcuno di amico lo vede adesso. */
	sees(p: Point) {
		return this.eyes.some(eye => distance(eye, p) <= eye.r)
	}

	/** Quanto si vede bene adesso, da 0 a 1. */
	clarity(p: Point) {
		return Math.max(0, ...this.eyes.map(eye => sharpness(distance(eye, p), eye.r)))
	}

	/** È già stato visto almeno una volta. */
	knows(p: Point) {
		const x = this.cell(p.x)
		const z = this.cell(p.z)
		return x >= 0 && z >= 0 && x < this.n && z < this.n && this.explored[z * this.n + x] === 1
	}
}
