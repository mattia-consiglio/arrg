import { distance } from './path'
import type { Circle, Point } from './types'

/** Lato di una casella di nebbia. */
export const FOG_CELL = 12
const EVERY = 0.2

export const fogCells = (size: number) => Math.ceil(size / FOG_CELL)

/** Cosa si vede adesso e cosa si è già visto. */
export class Vision {
	readonly n: number
	/** Cambia quando la nebbia va ridisegnata. */
	version = 0
	/** Caselle che qualcuno sta guardando adesso, 1 o 0. */
	readonly watched: Uint8Array
	private eyes: Circle[] = []
	private left = 0

	constructor(
		private readonly size: number,
		readonly explored: Uint8Array,
	) {
		this.n = fogCells(size)
		this.watched = new Uint8Array(this.n * this.n)
	}

	private cell(v: number) {
		return Math.floor((v + this.size / 2) / FOG_CELL)
	}

	step(dt: number, eyes: () => Circle[]) {
		this.left -= dt
		if (this.left > 0) return
		this.left = EVERY
		this.look(eyes())
	}

	look(eyes: Circle[]) {
		this.eyes = eyes
		this.watched.fill(0)
		const { n } = this
		for (const eye of eyes)
			for (let z = Math.max(0, this.cell(eye.z - eye.r)); z <= Math.min(n - 1, this.cell(eye.z + eye.r)); z++)
				for (let x = Math.max(0, this.cell(eye.x - eye.r)); x <= Math.min(n - 1, this.cell(eye.x + eye.r)); x++) {
					const middle = {
						x: (x + 0.5) * FOG_CELL - this.size / 2,
						z: (z + 0.5) * FOG_CELL - this.size / 2,
					}
					if (distance(middle, eye) <= eye.r) this.watched[z * n + x] = this.explored[z * n + x] = 1
				}
		this.version++
	}

	/** Qualcuno di amico lo vede adesso. */
	sees(p: Point) {
		return this.eyes.some(eye => distance(eye, p) <= eye.r)
	}

	/** È già stato visto almeno una volta. */
	knows(p: Point) {
		const x = this.cell(p.x)
		const z = this.cell(p.z)
		return x >= 0 && z >= 0 && x < this.n && z < this.n && this.explored[z * this.n + x] === 1
	}
}
