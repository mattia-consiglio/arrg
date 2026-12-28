import * as THREE from 'three'
import type { Point } from '../sim/types'
import { Builder } from './builder'
import { fire, MOLDS, pour } from './buildings'
import type { Cast } from './figures'
import type { Particles } from './particles'
import { smooth } from './sculpt'

/** Secondi per riempire una forma, e perché il metallo diventi abbastanza freddo da prenderlo. */
const FILL = 16
const COOL = 28
const HOT = new THREE.Color(0xffa838)
const COLD = new THREE.Color(0xaab4bc)
/** Quanti lingotti stanno sotto la tettoia, e quanti per strato. */
const STACK = 16
const LAYER = 4
/** Dove si accatastano, rispetto alla fonderia. */
export const PILE = { x: 4.3, z: 0.1 }

/** La colata di una fonderia: le forme si riempiono una alla volta, si raffreddano e aspettano chi le svuoti. */
export class Forge {
	readonly metal: THREE.Mesh
	readonly flames: THREE.Mesh
	private lit = false
	/** Da quanti secondi c'è metallo in ogni forma. Null se è vuota. */
	private readonly molds: (number | null)[] = MOLDS.map((_, i) => COOL - i * 6)
	/** La forma che si sta riempiendo. */
	private filling: number | null = null
	/** Lingotti già sotto la tettoia. */
	pile = 7
	private readonly matrix = new THREE.Matrix4()
	private readonly local = new THREE.Matrix4()
	private readonly spot = new THREE.Vector3()
	private readonly shade = new THREE.Color()

	constructor(private readonly at: THREE.Matrix4, material: THREE.Material, private readonly particles: Particles) {
		const part = (draw: (b: Builder) => void) => {
			const b = new Builder()
			draw(b)
			const mesh = new THREE.Mesh(b.geometry(), material)
			mesh.applyMatrix4(at)
			mesh.visible = false
			return mesh
		}
		this.metal = part(pour)
		this.flames = part(fire)
	}

	/** `lit` è falso quando il forno è spento: il metallo già colato si raffredda lo stesso. */
	tick(dt: number, lit: boolean) {
		this.lit = lit
		this.molds.forEach((age, i) => age !== null && (this.molds[i] = age + dt))
		if (this.filling !== null && this.molds[this.filling]! >= FILL) this.filling = null
		if (this.filling === null && lit) {
			const empty = this.molds.indexOf(null)
			if (empty >= 0) {
				this.filling = empty
				this.molds[empty] = 0
			}
		}
	}

	/** La forma con il lingotto più freddo, null se scottano tutti. */
	ready() {
		const best = this.molds.reduce<number>((a, age, i) => ((age ?? 0) > (this.molds[a] ?? 0) ? i : a), 0)
		return (this.molds[best] ?? 0) >= COOL ? best : null
	}

	take(mold: number) {
		this.molds[mold] = null
	}

	get full() {
		return this.pile >= STACK
	}

	/** Un punto della fonderia nel mondo. */
	place(x: number, z: number): Point {
		const { x: wx, z: wz } = this.spot.set(x, 0, z).applyMatrix4(this.at)
		return { x: wx, z: wz }
	}

	draw(cast: Cast, dt: number) {
		this.metal.visible = this.filling !== null
		this.flames.visible = this.lit
		this.molds.forEach((age, i) => {
			if (age === null) return
			const fill = smooth(0, 1, age / FILL)
			this.matrix.makeScale(1, 0.1 + 0.9 * fill, 1).setPosition(MOLDS[i], 0.02, 5.45).premultiply(this.at)
			cast.put('casting', this.matrix, this.shade.copy(HOT).lerp(COLD, smooth(0.35, 0.95, age / COOL)).getHex())
			// Dove cade il metallo sprizza, e finché scotta fuma.
			if (i === this.filling && Math.random() < dt * 9) this.spark(MOLDS[i], 0.25, 4.8)
			else if (age < COOL * 0.7 && Math.random() < dt * 0.9) {
				const { x, y, z } = this.spot.set(MOLDS[i], 0.3, 5.45).applyMatrix4(this.at)
				this.particles.chimney(x, y, z, 0.32, 0xd8d2ca, 0.2)
			}
		})
		for (let k = 0; k < this.pile; k++) {
			const layer = Math.floor(k / LAYER)
			const side = ((k % LAYER) - 1.5) * 0.43
			// Uno strato per il lungo e uno per il largo.
			this.local.makeRotationY((layer % 2) * (Math.PI / 2)).setPosition(PILE.x + (layer % 2 ? 0 : side), layer * 0.1, PILE.z + (layer % 2 ? side : 0))
			cast.put('casting', this.matrix.multiplyMatrices(this.at, this.local), COLD.getHex())
		}
		if (this.filling !== null && Math.random() < dt * 5) this.spark(-2, 0.8, 2.4)
	}

	private spark(sx: number, sy: number, sz: number) {
		const { x, y, z } = this.spot.set(sx, sy, sz).applyMatrix4(this.at)
		this.particles.sparks(x, y, z)
	}
}
