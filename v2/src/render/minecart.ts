import * as THREE from 'three'
import { climb, RAILS } from './buildings'
import type { Cast } from './figures'
import { smooth } from './sculpt'

/** Quanto dura il ribaltamento. */
export const TIPPING = 3.4
/** Dove si ferma il carrello, con lo spazio per girarci attorno prima del fermo dei binari. */
export const STOP = RAILS.out - 2.7
/** Il mucchio accanto ai binari, dove il minerale rotola giù. */
export const SPILL = { x: -2.2, z: STOP }
/** Carichi in un carrello, e quanti al massimo aspettano a terra. */
const LOADS = 4
const MOST = 10

/** Il carrello della miniera: lo muovono i minatori, lui sa solo dov'è e quanto è pieno. */
export class Minecart {
	z = RAILS.in
	full = 0
	/** Carichi a terra, in attesa di chi li porta via. */
	heap = 5
	private tipping: number | null = null
	/** Chi è pronto per il prossimo passo: si parte solo in due. */
	private readonly ready = new Set<unknown>()
	/** Cresce ogni volta che i due sono pronti insieme. */
	beat = 0
	/** Se al prossimo giro si scava ancora. */
	more = true
	private readonly matrix = new THREE.Matrix4()
	private readonly local = new THREE.Matrix4()
	private readonly shade = new THREE.Color()

	constructor(private readonly at: THREE.Matrix4, private readonly ore: number) {}

	/** Uno dei due è pronto. Restituisce il giro che aspetta di veder passare. */
	arrive(who: unknown, working: boolean) {
		const now = this.beat
		this.ready.add(who)
		if (this.ready.size > 1) {
			this.ready.clear()
			this.beat++
			this.more = working && this.heap < MOST
		}
		return now
	}

	leave(who: unknown) {
		this.ready.delete(who)
	}

	tip() {
		this.tipping ??= 0
	}

	tick(dt: number) {
		if (this.tipping === null) return
		const was = this.tipping
		this.tipping += dt / TIPPING
		this.full = 1 - smooth(0.2, 0.5, this.tipping)
		if (was < 0.4 && this.tipping >= 0.4) this.heap += LOADS
		if (this.tipping >= 1) this.tipping = null
	}

	draw(cast: Cast) {
		const { z, full } = this
		const t = this.tipping ?? 0
		// Si ribalta di lato, e il minerale rotola giù.
		const tip = smooth(0, 0.25, t) * (1 - smooth(0.7, 1, t))
		// Ogni giunto dei binari è un sobbalzo.
		const jolt = Math.abs(Math.sin(z * 4.4)) * 0.025
		this.matrix.makeRotationZ(tip * 0.75).setPosition(tip * -0.35, 0.16 + climb(z) + jolt + tip * 0.3, z).premultiply(this.at)
		// Nella galleria la luce cala.
		const light = smooth(-1.6, 1.9, z)
		cast.put('cart', this.matrix, this.shade.setScalar(light).getHex())
		if (full > 0.02) cast.put('ore', this.local.makeScale(1, full, 1).setPosition(0, (1 - full) * 0.4, 0).premultiply(this.matrix), this.shade.setHex(this.ore).multiplyScalar(light).getHex())
		// Il mucchio a terra cresce e cala con i carichi.
		for (let i = 0; i < Math.min(3, Math.ceil(this.heap / 3)); i++) {
			const size = Math.min(1, (this.heap - i * 3) / 3) * 0.35 + 0.65
			this.local.makeRotationY(i * 2.1).scale(new THREE.Vector3(size, size, size)).setPosition(SPILL.x - (i % 2) * 0.55, -0.62 * size + (i === 2 ? 0.22 : 0), SPILL.z + (i - 1) * 0.5)
			cast.put('ore', this.local.premultiply(this.at), this.ore)
		}
	}
}
