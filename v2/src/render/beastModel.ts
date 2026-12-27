import type * as THREE from 'three'
import { shipLength } from '../sim/data'
import type { BeastId } from '../sim/types'
import type { Swim } from './shipMaterial'
import { flagCloth, hash, Voxels } from './voxel'

/** Lato di un cubetto di un mostro di livello 1. Poi cresce con il livello, come le navi. */
const BEAST_VOXEL = 0.2

type P = [number, number, number]
type Paint = (x: number, y: number, z: number) => number

const mix = (a: number, b: number, t: number) => a + (b - a) * t

/** Uno di più colori vicini, a macchie: la pelle non è mai tutta uguale. */
const skin =
	(...colors: number[]): Paint =>
	(x, y, z) =>
		colors[Math.floor(hash(x >> 1, y >> 1, z >> 1) * colors.length)]

/** Un modello con l'origine in mezzo e sul pelo dell'acqua: `x` di lato, `z` in avanti. */
class Clay {
	readonly v: Voxels

	constructor(
		readonly half: number,
		readonly below: number,
		above: number,
		readonly long = half,
	) {
		this.v = new Voxels(half * 2 + 1, below + above, long * 2 + 1)
	}

	set(x: number, y: number, z: number, color: number) {
		this.v.set(x + this.half, y + this.below, z + this.long, color)
	}

	/** Un ellissoide. `keep` ne lascia solo una parte. */
	blob([cx, cy, cz]: P, [rx, ry, rz]: P, paint: Paint, keep: (x: number, y: number, z: number) => boolean = () => true) {
		for (let y = Math.floor(cy - ry); y <= cy + ry; y++)
			for (let z = Math.floor(cz - rz); z <= cz + rz; z++)
				for (let x = Math.floor(cx - rx); x <= cx + rx; x++)
					if (((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2 + ((z - cz) / rz) ** 2 <= 1 && keep(x - cx, y - cy, z - cz))
						this.set(x, y, z, paint(x, y, z))
	}

	/** Una forma allungata lungo una curva, più mossa verso la punta se `sway` è maggiore di zero. */
	tube(at: (t: number) => P, radius: (t: number) => number, paint: (t: number, x: number, y: number, z: number, low: boolean) => number, sway = 0) {
		const steps = 90
		for (let i = 0; i <= steps; i++) {
			const t = i / steps
			const [cx, cy, cz] = at(t)
			const r = radius(t)
			const cloth = flagCloth(Math.min(1, t * sway))
			for (let y = Math.floor(cy - r); y <= cy + r; y++)
				for (let z = Math.floor(cz - r); z <= cz + r; z++)
					for (let x = Math.floor(cx - r); x <= cx + r; x++)
						if ((x - cx) ** 2 + (y - cy) ** 2 + (z - cz) ** 2 <= r * r + 0.3) this.set(x, y, z, paint(t, x, y, z, y < cy - r * 0.35) + cloth)
		}
	}

	eye([x, y, z]: P, r: number, white: number, pupil = 0x15161a) {
		this.blob([x, y, z], [r, r, r], () => white)
		this.blob([x + Math.sign(x) * r * 0.35, y, z + r * 0.75], [r * 0.6, r * 0.6, r * 0.6], () => pupil)
	}

	geometry() {
		return this.v.toGeometry(BEAST_VOXEL, { x: this.half + 0.5, y: this.below, z: this.long + 0.5 })
	}
}

/** Tentacoli tutto intorno, che escono dall'acqua e si arricciano in punta. */
function tentacles(c: Clay, count: number, reach: number, rise: number, thick: number, paint: Paint, pale: number) {
	for (let i = 0; i < count; i++) {
		const a = ((i + 0.5) / count) * Math.PI * 2
		const tall = rise * (0.7 + 0.6 * hash(i, 3, count))
		const curl = i % 2 ? 1 : -1
		c.tube(
			t => {
				const out = reach * (0.25 + 0.75 * Math.sin(t * 1.9))
				const turn = a + curl * t * t * 0.75
				return [Math.sin(turn) * out, -3 + tall * Math.sin(Math.min(1, t * 1.12) * Math.PI * 0.62) - (t > 0.8 ? (t - 0.8) * tall * 0.9 : 0), Math.cos(turn) * out]
			},
			t => mix(thick, 1, t),
			(t, x, y, z, low) => (low && Math.floor(t * 26) % 2 ? pale : paint(x, y, z)),
			0.9,
		)
	}
}

const MODELS: Record<BeastId, () => Clay> = {
	crab: () => {
		const c = new Clay(30, 6, 26)
		const shell = skin(0xc9432c, 0xd6553a, 0xb93a27)
		c.blob([0, 3, -3], [15, 10, 12], (x, y, z) => (y < 2 ? 0xe9b48a : (x * x + (z + 3) ** 2) % 37 < 5 && y > 8 ? 0xf08a5e : shell(x, y, z)), (_, y) => y > -6)
		for (const s of [-1, 1]) {
			for (let i = 0; i < 3; i++)
				c.tube(t => [s * (12 + t * 14), 3 + Math.sin(t * Math.PI) * 7 - t * 6, -10 + i * 6 + (i - 1) * t * 5], t => mix(2.3, 1, t), (t, x, y, z) => (t > 0.8 ? 0x5e1d16 : shell(x, y, z)))
			c.tube(t => [s * (12 + t * 8), 5 + t * 4, 4 + t * 10], () => 2.5, (_, x, y, z) => shell(x, y, z))
			// Chele aperte: una ganascia grande e una piccola.
			c.blob([s * 20, 12, 18], [6, 6, 9], shell, (x, y, z) => !(Math.abs(y - 1) < 1.5 + z * 0.3 && z > 0) && Math.abs(x) < 6)
			for (const z of [21, 24]) c.set(s * 20, 11, z, 0xf6e3cf)
			c.tube(t => [s * 5, 9 + t * 7, 7 + t * 2], () => 1.2, () => 0x8e2c1f)
			c.eye([s * 5, 17, 9], 2.4, 0xf7f3e6)
		}
		return c
	},
	shark: () => {
		const c = new Clay(16, 7, 20, 32)
		const back = skin(0x5b7b91, 0x64869c, 0x547386)
		const body: Paint = (x, y, z) => (y < 0 ? 0xe8edef : back(x, y, z))
		c.blob([0, 2, -1], [7, 7, 25], body)
		// La testa a martello, con gli occhi alle punte.
		c.blob([0, 3, 23], [15, 3.4, 5], body)
		for (const s of [-1, 1]) {
			c.eye([s * 14, 4, 24], 2, 0xf4f1e4)
			c.tube(t => [s * (5 + t * 10), 0 - t, 6 - t * 8], t => mix(3, 1, t), (_, x, y, z) => back(x, y, z))
			for (let i = 0; i < 3; i++) for (let y = 1; y < 6; y++) c.set(s * 7, y, 8 + i * 2, 0x37505f)
		}
		const fin = (z0: number, h: number, base: number, sway: number) => {
			for (let y = 0; y < h; y++)
				for (let z = 0; z < base * (1 - y / h) + 1; z++)
					for (let x = -1; x <= 1; x++) c.set(x, 6 + y, z0 - z - y * 0.55, back(x, y, z) + flagCloth(sway))
		}
		fin(6, 13, 11, 0)
		for (let y = -5; y < 15; y++)
			for (let z = 0; z < 5; z++) c.set(0, y, -24 - Math.abs(y - 3) * 0.5 - z + 2, back(0, y, z) + flagCloth(0.8))
		for (let x = -7; x <= 7; x += 2) c.set(x, 0, 27 - Math.abs(x) * 0.2, 0xffffff)
		return c
	},
	octopus: () => {
		const c = new Clay(34, 6, 36)
		const flesh = skin(0x8a3f86, 0x964a91, 0x7d3779)
		tentacles(c, 8, 30, 21, 3.6, flesh, 0xf0b6cf)
		c.blob([0, 6, 0], [11, 9, 10], flesh)
		c.blob([0, 20, -4], [13, 14, 13], (x, y, z) => (hash(x >> 2, y >> 2, z >> 2) > 0.8 ? 0xb768ac : flesh(x, y, z)))
		for (const s of [-1, 1]) {
			c.eye([s * 7, 12, 8], 3.4, 0xf4d35e)
			c.blob([s * 7, 16, 8], [4.4, 1.6, 4], () => 0x632a60)
		}
		return c
	},
	jelly: () => {
		const c = new Clay(18, 8, 30)
		const dome = skin(0x67d8e6, 0x7fe5ee, 0x57c7dc)
		c.blob([0, 13, 0], [16, 14, 16], (x, y, z) => {
			const petal = Math.sin(Math.atan2(x, z) * 4) > 0.75 && Math.hypot(x, z) < 11
			return y > 24 ? 0xd8fbff : petal ? 0xf49ad2 : dome(x, y, z)
		}, (x, y, z) => y > -4 && (y > 0 || Math.hypot(x, z) > 11))
		for (let i = 0; i < 28; i++) {
			const a = (i / 28) * Math.PI * 2
			c.tube(t => [Math.sin(a) * (14 + Math.sin(t * 6 + i) * 1.2), 9 - t * 15, Math.cos(a) * (14 + Math.cos(t * 6 + i) * 1.2)], t => mix(1.4, 0.6, t), t => (t < 0.25 ? 0xf49ad2 : 0xbdf4f7), 1)
		}
		for (const [x, z] of [[-4, 4], [4, 4], [-4, -4], [4, -4]])
			c.tube(t => [x + Math.sin(t * 7) * 1.6, 10 - t * 16, z], () => 1.9, () => 0xf7b9df, 0.8)
		return c
	},
	angler: () => {
		const c = new Clay(20, 9, 34, 28)
		const hide = skin(0x3b3350, 0x453b5c, 0x322b45)
		c.blob([0, 4, -4], [15, 13, 19], (x, y, z) => (y < -2 ? 0x6b5f7f : hide(x, y, z)))
		// Bocca spalancata, piena di denti.
		c.blob([0, 1, 11], [12, 8, 9], () => 0x7c2433)
		c.blob([0, -5, 12], [14, 4, 11], hide)
		for (let i = -5; i <= 5; i++) {
			const z = 21 - Math.abs(i) * 1.1
			for (let y = 0; y < 5 + (i % 2 ? 2 : 0); y++) c.set(i * 2.2, -2 + y, z, 0xf5efda)
			for (let y = 0; y < 5; y++) c.set(i * 2.2, 9 - y, z - 5, 0xf5efda)
		}
		for (const s of [-1, 1]) {
			c.eye([s * 8, 13, 7], 2.7, 0xc9f56a)
			c.tube(t => [s * (13 + t * 6), 3 + t * 3, -6 - t * 6], t => mix(3, 1, t), (_, x, y, z) => hide(x, y, z) + 0x0a0810, 0.6)
		}
		for (let z = -18; z < 2; z++) for (let y = 0; y < 4 + (z % 3 ? 0 : 3); y++) c.set(0, 14 + y - Math.max(0, -z - 10), z, 0x5d4f78)
		for (let y = -5; y < 15; y++) for (let z = 0; z < 5; z++) c.set(0, y, -23 + z - Math.abs(y - 5) * 0.4 + 2, 0x5d4f78 + flagCloth(0.8))
		// La lanterna che attira le navi.
		c.tube(t => [0, 16 + Math.sin(t * 2.2) * 14, 2 + t * 20], () => 1.1, () => 0x5d4f78)
		c.blob([0, 26, 22], [3.4, 3.4, 3.4], () => 0xfff6a8)
		return c
	},
	serpent: () => {
		const c = new Clay(14, 6, 44, 46)
		const scales: Paint = (x, y, z) => ((x + y + z) % 5 === 0 ? 0x8fd06a : skin(0x2f8f6a, 0x37a076, 0x28805e)(x, y, z))
		const side = (t: number) => Math.sin(t * 9) * 4
		// Tre gobbe che escono dall'acqua, sempre più basse.
		for (const [z, h, r] of [[-2, 15, 5], [-20, 11, 4], [-35, 7, 3]] as P[]) {
			c.tube(t => [side(z / 40) + Math.sin(t * 3) * 2, -5 + Math.sin(t * Math.PI) * (h + 5), z + 8 - t * 16], () => r, (_, x, y, zz, low) => (low ? 0xe8dc9a : scales(x, y, zz)))
			for (let i = 2; i < 9; i++) for (let y = 0; y < 4; y++) c.set(side(z / 40) + 1, -5 + Math.sin((i / 10) * Math.PI) * (h + 5) + r + y, z + 8 - i * 1.6, 0xf0a63c)
		}
		const neck = (t: number): P => [Math.sin(t * 3) * 2, -5 + t * 34, 14 + Math.sin(t * Math.PI) * 9 - t * 2]
		c.tube(neck, t => mix(5.6, 4, t), (_, x, y, z) => (z > neck((y + 5) / 34)[2] + 2 ? 0xe8dc9a : scales(x, y, z)))
		c.blob([0, 31, 18], [6, 5, 9], scales)
		c.blob([0, 28, 23], [4.6, 2.6, 7], () => 0xe8dc9a)
		for (const s of [-1, 1]) {
			c.eye([s * 4.6, 33, 20], 2, 0xffd53d, 0xa3161b)
			c.tube(t => [s * (4 + t * 3), 35 + t * 7, 12 - t * 6], t => mix(1.8, 0.7, t), () => 0xf4ead2)
			for (let i = 0; i < 7; i++) for (let y = 0; y < 8 - i; y++) c.set(s * (5 + i), 27 + y, 12 - i * 0.6, 0xf0a63c + flagCloth(i / 9))
			for (const z of [24, 27]) c.set(s * 3, 27, z, 0xffffff)
		}
		for (let i = 0; i < 12; i++) for (let y = 0; y < 4; y++) { const [x, h, z] = neck(i / 12); c.set(x, h + y - 2, z - 6, 0xf0a63c) }
		return c
	},
	kraken: () => {
		const c = new Clay(48, 6, 58)
		const flesh = skin(0x8f2a2e, 0xa23338, 0x7a2227)
		tentacles(c, 10, 42, 42, 5, flesh, 0xf2c6a0)
		c.blob([0, 8, 0], [17, 12, 16], flesh)
		c.blob([0, 28, -6], [19, 22, 18], (x, y, z) => (hash(x >> 2, y >> 2, z >> 2) > 0.82 ? 0x5a161c : flesh(x, y, z)))
		for (const s of [-1, 1]) {
			c.eye([s * 11, 16, 13], 4.8, 0xffb52e, 0x240708)
			c.blob([s * 11, 21.5, 13], [6.5, 2, 5.5], () => 0x4c1217)
			c.tube(t => [s * (8 + t * 14), 40 + t * 9, -6 - t * 4], t => mix(5, 1, t), (_, x, y, z) => flesh(x, y, z))
		}
		return c
	},
}

/** I cubetti di un mostro, per disegnarne l'icona. */
export const beastVoxels = (kind: BeastId) => MODELS[kind]().v

const cache = new Map<BeastId, THREE.BufferGeometry>()

export function beastGeometry(kind: BeastId) {
	let geometry = cache.get(kind)
	if (!geometry) cache.set(kind, (geometry = MODELS[kind]().geometry()))
	return geometry
}

/** Ingrandimento del modello: un mostro cresce di livello in livello. */
export const beastScale = (level: number) => shipLength(level) / shipLength(1)

/** Altezza della testa, per le scritte. */
const HEIGHT: Record<BeastId, number> = { crab: 5, shark: 5, octopus: 8, jelly: 7, angler: 8, serpent: 9.5, kraken: 12 }
export const beastHeight = (kind: BeastId, level: number) => HEIGHT[kind] * beastScale(level)

/** Chi fa luce di notte, e di che colore. */
export const GLOWS: Partial<Record<BeastId, number>> = { jelly: 0x4fd8f0, angler: 0xffe36a, kraken: 0xff5a2a }

/** Chi ha un corpo lungo e nuota ondeggiando. */
export const SWIMMERS: Partial<Record<BeastId, Swim>> = {
	serpent: { amp: 0.75, wave: 0.62, long: 9 },
	shark: { amp: 0.6, wave: 0.42, long: 6 },
	angler: { amp: 0.4, wave: 0.4, long: 5 },
}
