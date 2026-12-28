import type * as THREE from 'three'
import { Builder, model, type Paint } from './builder'
import { blend, rgb, type P } from './sculpt'
import { hash } from './voxel'

/** Alberi, cespugli, sassi e colture. Ogni pianta esiste in poche varianti, copiate girate e ingrandite. */

const TAU = Math.PI * 2
const VARIANTS = 3
const variants = (draw: (b: Builder, seed: number) => void) => Array.from({ length: VARIANTS }, (_, i) => model(b => draw(b, i + 1)))

/** Più in alto, più si piega. */
const supple = (k: number, from = 0) => (p: P) => Math.max(0, p[1] - from) * k

/** Una fronda: la costa si alza e ricade, con le foglioline a pettine dai due lati. */
function frond(b: Builder, [x, y, z]: P, turn: number, long: number, lift: number, color: number) {
	const [s, c] = [Math.sin(turn), Math.cos(turn)]
	const steps = 7
	const at = (t: number): P => {
		const out = long * (t - 0.18 * t * t)
		return [x + s * out, y + lift * t * 1.6 - (lift + long * 0.62) * t * t, z + c * out]
	}
	const [dark, light] = [rgb(color), blend(rgb(color), rgb(0xc2cf62), 0.35)]
	for (let i = 0; i < steps; i++) {
		const t = (i + 0.35) / steps
		const [p, q] = [at(t), at(Math.min(1, t + 0.13))]
		const wide = long * 0.36 * Math.sin(Math.PI * Math.min(1, t * 0.86 + 0.16)) ** 0.7
		for (const k of [-1, 1]) {
			const tip: P = [q[0] + c * k * wide + s * wide * 0.45, q[1] - wide * 0.55, q[2] - s * k * wide + c * wide * 0.45]
			b.leaf([p, q, tip], [s * 0.35 + c * k * 0.45, 1, c * 0.35 - s * k * 0.45], 'leaf', blend(dark, light, t), [t * 0.1, t * 0.12, t * 0.16], [0.62 + t * 0.3, 0.75 + t * 0.3, 1.05])
		}
	}
	const end = at(1)
	const last = at(0.86)
	b.leaf([[last[0] + c * 0.09, last[1], last[2] - s * 0.09], [last[0] - c * 0.09, last[1], last[2] + s * 0.09], [end[0] + s * 0.25, end[1] - 0.2, end[2] + c * 0.25]], [0, 1, 0], 'leaf', light, [0.12, 0.12, 0.17])
}

const PALM = variants((b, seed) => {
	const tall = 4.4 + seed * 0.55
	const lean = 0.5 + hash(seed, 4) * 0.9
	b.tube([[0, -0.4, 0], [lean * 0.25, tall * 0.35, 0], [lean * 0.6, tall * 0.72, 0], [lean, tall, 0]], t => 0.23 - t * 0.1 + (t < 0.08 ? 0.1 : 0), 7, 9, { skin: 'bark', color: 0xa58a68, foot: 0.7, sway: supple(0.012, 1) })
	const fronds = 11
	for (let i = 0; i < fronds; i++) {
		const young = i % 3 === 0
		frond(b, [lean, tall, 0], (i / fronds) * TAU + hash(i, seed) * 0.5, 2.3 + hash(i, seed, 2) * 0.6, young ? 1.15 : 0.35 + hash(i, seed, 3) * 0.4, [0x4f8a35, 0x417a31, 0x5f9438][i % 3])
	}
	for (let i = 0; i < 4; i++) b.blob([lean + Math.sin(i * 1.7) * 0.22, tall - 0.24, Math.cos(i * 1.7) * 0.22], [0.15, 0.17, 0.15], 0, 0.1, i, { skin: 'plain', color: i % 2 ? 0x6d4a26 : 0x6f8034 })
})

/** Un abete: palchi di rami frangiati, sempre più stretti, ognuno in ombra sotto quello sopra. */
const PINE = variants((b, seed) => {
	const tall = 5.4 + seed * 0.9
	b.tube([[0, -0.4, 0], [0, 1.4, 0], [0, tall * 0.8, 0]], t => 0.2 - t * 0.13, 6, 3, { skin: 'bark', color: 0x6e5138, foot: 0.7 })
	const tiers = 7
	for (let k = 0; k < tiers; k++) {
		const t = k / (tiers - 1)
		const y = 0.95 + (tall - 1.7) * t
		const r = (1.62 - t * 1.32) * (0.92 + hash(k, seed) * 0.18)
		const boughs = Math.round(9 - t * 3)
		const color = blend(rgb(0x2c5a34), rgb(0x54803f), t * 0.6 + hash(k, seed, 5) * 0.25)
		for (let i = 0; i < boughs; i++) {
			const a = ((i + (k % 2) * 0.5 + (hash(i, k, seed) - 0.5) * 0.5) / boughs) * TAU
			const w = (TAU / boughs) * 0.62
			const far = r * (0.86 + hash(i, k, seed + 9) * 0.28)
			const high = 0.95 - t * 0.2
			const p = (turn: number, out: number, up: number): P => [Math.sin(turn) * out, y + up, Math.cos(turn) * out]
			const sway = [0, t * 0.05, 0.05 + t * 0.06, t * 0.05]
			b.leaf([p(a, 0.05, high), p(a - w, far * 0.66, 0.1), p(a, far, -0.3), p(a + w, far * 0.66, 0.1)], [Math.sin(a), 0.85, Math.cos(a)], 'leaf', color, sway, [0.42, 0.85, 1.25, 0.85])
		}
	}
	b.leaf([[-0.09, tall - 0.5, 0.05], [0.09, tall - 0.5, 0.05], [0, tall + 0.25, 0]], [0, 1, 0.5], 'leaf', 0x5c8a45, [0.1, 0.1, 0.13])
})

/** Una latifoglia: il tronco si apre in rami e la chioma è fatta di masse di foglie, sfrangiate ai bordi. */
const BROAD = variants((b, seed) => {
	const tall = 2.5 + seed * 0.35
	const wood: Paint = { skin: 'bark', color: 0x7a5f45, foot: 0.7 }
	b.tube([[0, -0.4, 0], [0.08, tall * 0.5, 0.05], [0, tall, 0]], t => 0.27 - t * 0.12 + (t < 0.1 ? 0.1 : 0), 7, 4, wood)
	const clumps = 6
	const greens = [0x4d7a30, 0x5b8a35, 0x43702f]
	for (let i = 0; i < clumps; i++) {
		const top = i === clumps - 1
		const a = (i / (clumps - 1)) * TAU + hash(seed, i) * 0.7
		const out = top ? 0.15 : 1.05 + hash(seed, i, 2) * 0.35
		const c: P = [Math.sin(a) * out, tall + (top ? 1.55 : 0.35 + hash(seed, i, 3) * 0.7), Math.cos(a) * out]
		const r = top ? 1.25 : 1.02 + hash(seed, i, 4) * 0.35
		if (!top) b.tube([[0, tall * 0.72, 0], [c[0] * 0.5, tall * 0.95, c[2] * 0.5], [c[0] * 0.9, c[1], c[2] * 0.9]], t => 0.11 - t * 0.06, 5, 2, wood)
		const green = rgb(greens[(i + seed) % 3])
		b.blob(c, [r, r * 0.8, r], 1, 0.3, seed * 10 + i, { skin: 'leaf', color: green, foot: 0.4, sway: supple(0.014, 1) })
		// Ciuffi che escono dalla massa: il contorno non è mai una palla.
		for (let k = 0; k < 18; k++) {
			const [u, v] = [hash(k, i, seed) * TAU, hash(k, i, seed + 20) * 1.8 - 0.5]
			const n: P = [Math.sin(u) * Math.cos(v), Math.sin(v), Math.cos(u) * Math.cos(v)]
			const at = (q: number): P => [c[0] + n[0] * r * q, c[1] + n[1] * r * 0.8 * q, c[2] + n[2] * r * q]
			const [low, high] = [at(0.88), at(1.16 + hash(k, i, 7) * 0.16)]
			const [sx, sz] = [Math.cos(u) * 0.27, -Math.sin(u) * 0.27]
			const droop = 0.12 * hash(k, i, 8)
			b.leaf([[low[0] - sx, low[1] - 0.06, low[2] - sz], [low[0] + sx, low[1] + 0.06, low[2] + sz], [high[0], high[1] - droop, high[2]]], [n[0], n[1] + 0.35, n[2]], 'leaf', blend(green, rgb(0xa4b84c), 0.12 + Math.max(0, n[1]) * 0.3 + hash(k, i, 9) * 0.2), [0.05, 0.05, 0.09], [0.78, 0.78, 1.2])
		}
	}
})

const BUSH = variants((b, seed) => {
	for (let i = 0; i < 3; i++) {
		const a = i * 2.2 + seed
		const r = 0.42 + hash(i, seed) * 0.22
		b.blob([Math.sin(a) * 0.4, r * 0.55, Math.cos(a) * 0.4], [r, r * 0.85, r], 1, 0.35, seed * 5 + i, { skin: 'leaf', color: [0x567f33, 0x486f30, 0x6a8c3a][(i + seed) % 3], foot: 0.35, sway: supple(0.03) })
	}
	if (seed === 2)
		for (let i = 0; i < 9; i++) {
			const a = hash(i, 3) * TAU
			b.blob([Math.sin(a) * 0.7, 0.45 + hash(i, 4) * 0.35, Math.cos(a) * 0.7], [0.08, 0.08, 0.08], 0, 0, i, { skin: 'plain', color: i % 2 ? 0xd8577a : 0xe9b3c4, foot: 1 })
		}
})

const BOULDER = variants((b, seed) => {
	const rock: Paint = { skin: 'rock', color: [0x8c877e, 0x7d7a75, 0x96907f][seed - 1], foot: 0.5 }
	b.blob([0, 0.2, 0], [1, 0.85, 0.85], 2, 0.3, seed * 3.1, rock)
	b.blob([0.75, 0.05, 0.4], [0.45, 0.4, 0.5], 1, 0.3, seed * 5.7, rock)
	if (seed !== 2) b.blob([-0.6, 0.02, 0.65], [0.3, 0.26, 0.27], 1, 0.3, seed * 2.3, rock)
})

/** Un ciuffo d'erba, a volte con un fiore. */
const TUFT = Array.from({ length: 5 }, (_, kind) =>
	model(b => {
		for (let i = 0; i < 6; i++) {
			const a = (i / 6) * TAU + kind
			const [s, c] = [Math.sin(a), Math.cos(a)]
			const [out, high] = [0.13 + hash(i, kind) * 0.14, 0.3 + hash(i, kind, 2) * 0.3]
			b.leaf([[s * 0.04 - c * 0.045, -0.04, c * 0.04 + s * 0.045], [s * 0.04 + c * 0.045, -0.04, c * 0.04 - s * 0.045], [s * out, high, c * out]], [0, 1, 0], 'plain', [0x7f9a3e, 0x6d8c37, 0x94a848][i % 3], [0, 0, 0.09], [0.62, 0.62, 1.2])
		}
		if (kind > 2)
			for (let i = 0; i < 3; i++) {
				const [x, z, y] = [Math.sin(i * 2.1 + kind) * 0.2, Math.cos(i * 2.1 + kind) * 0.2, 0.36 + i * 0.06]
				b.leaf([[x - 0.07, y, z], [x, y - 0.02, z + 0.07], [x + 0.07, y, z], [x, y + 0.02, z - 0.07]], [0, 1, 0], 'plain', kind === 3 ? 0xf3ead0 : 0xe8c04a, [0.07, 0.07, 0.07, 0.07])
			}
	}),
)

/** Sassolini, conchiglie e un pezzo di legno portato dal mare. */
const FLOTSAM = Array.from({ length: 11 }, (_, kind) =>
	model(b => {
		if (kind === 10) {
			const wood: Paint = { skin: 'bark', color: 0xb3a48c, foot: 0.7 }
			b.tube([[-0.9, 0.08, 0], [0, 0.12, 0.12], [0.8, 0.1, -0.1]], t => 0.12 - t * 0.06, 6, 4, wood)
			return b.tube([[0.1, 0.12, 0.1], [0.35, 0.35, 0.3], [0.45, 0.6, 0.35]], t => 0.05 - t * 0.03, 4, 2, wood)
		}
		for (let i = 0; i < 4; i++) {
			const a = i * 1.9 + kind
			const r = 0.05 + hash(i, kind) * 0.09
			b.blob([Math.sin(a) * 0.3, r * 0.3, Math.cos(a) * 0.3], [r, r * 0.6, r * 0.85], 0, 0.3, i + kind, { skin: 'plain', color: [0x9a948a, 0xe9ddc8, 0x7c776f, 0xd9b79a][(i + kind) % 4], foot: 0.7 })
		}
	}),
)

/** Un ceppo appena tagliato, chiaro in cima. */
const STUMP = model(b => {
	b.lathe([0, -0.3, 0], [[0.42, 0], [0.27, 0.35], [0.25, 0.72]], 8, { skin: 'bark', color: 0x7a5a3c, foot: 0.6 }, false)
	b.lathe([0, 0.4, 0], [[0.25, 0], [0.24, 0.03]], 8, { skin: 'plank', color: 0xe0b983 })
})

/** Le stesse piante per la mappa: pochi triangoli, ma con la loro forma e la loro ombra. */
const FAR = {
	palm: model(b => {
		for (let i = 0; i < 7; i++) {
			const a = (i / 7) * TAU
			const [s, c] = [Math.sin(a), Math.cos(a)]
			b.leaf([[0, 5, 0], [s * 1.3 + c * 0.42, 5, c * 1.3 - s * 0.42], [s * 2.5, 4, c * 2.5], [s * 1.3 - c * 0.42, 5, c * 1.3 + s * 0.42]], [s * 0.5, 1, c * 0.5], 'plain', 0x568c38, [0, 0, 0, 0], [0.6, 0.95, 1.15, 0.95])
		}
	}),
	pine: model(b => {
		for (const [y, r, high, light] of [[0.6, 1.6, 3, 0.75], [2.4, 1.1, 3.6, 1.05]])
			b.lathe([0, y, 0], [[r, 0], [0.02, high]], 7, { skin: 'plain', color: blend([0, 0, 0], rgb(0x3f7040), light), foot: 0.75 }, false)
	}),
	broad: model(b => {
		b.blob([0, 3.1, 0], [1.9, 1.5, 1.9], 1, 0.4, 3, { skin: 'plain', color: 0x568434, foot: 0.45 })
		b.blob([0.5, 4, 0.4], [1.1, 0.8, 1.1], 0, 0.3, 5, { skin: 'plain', color: 0x6c9a3e, foot: 0.7 })
	}),
}

export type TreeId = keyof typeof FAR
const NEAR: Record<TreeId, (() => Builder)[]> = { palm: PALM, pine: PINE, broad: BROAD }

export function tree(b: Builder, kind: TreeId, x: number, y: number, z: number, seed: number, detailed: boolean) {
	const grown = 0.82 + hash(seed * 1e4, 1) * 0.42
	const made = detailed ? NEAR[kind][Math.floor(hash(seed * 1e4, 2) * VARIANTS)] : FAR[kind]
	b.stamp(made(), x, y, z, seed * TAU, grown, 0.86 + hash(seed * 1e4, 3) * 0.28)
}

const scatter = (list: (() => Builder)[], small: number, big: number) => (b: Builder, x: number, y: number, z: number, seed: number, size = 1) => {
	const pick = hash(seed * 1e5, 11)
	b.stamp(list[Math.floor(pick * list.length)](), x, y, z, seed * 97, (small + hash(seed * 1e5, 12) * (big - small)) * size, 0.85 + hash(seed * 1e5, 13) * 0.3)
}
export const bush = scatter(BUSH, 0.8, 1.6)
export const boulder = scatter(BOULDER, 0.5, 1.5)
export const tuft = scatter(TUFT, 0.8, 1.5)
export const flotsam = scatter(FLOTSAM, 0.7, 1.2)
export const stump = scatter([STUMP], 0.9, 1.3)

export type CropId = 'cane' | 'grain' | 'cotton'

/** Una piantina bassa con i batuffoli bianchi aperti. */
function cotton(b: Builder, seed: number) {
	for (let i = 0; i < 7; i++) {
		const a = (i / 7) * TAU + seed
		const [s, c] = [Math.sin(a), Math.cos(a)]
		const [out, high] = [0.2 + hash(i, seed) * 0.14, 0.3 + hash(i, seed, 2) * 0.35]
		b.leaf([[0, 0.05, 0], [s * out - c * 0.11, high, c * out + s * 0.11], [s * out * 1.5, high * 0.9, c * out * 1.5], [s * out + c * 0.11, high, c * out - s * 0.11]], [s * 0.4, 1, c * 0.4], 'plain', [0x5f8a3c, 0x6f9a44][i % 2], [0, 0.04, 0.05, 0.04], [0.5, 0.9, 1.1, 0.9])
	}
	for (let i = 0; i < 4; i++) {
		const a = i * 1.7 + seed
		b.blob([Math.sin(a) * 0.2, 0.55 + hash(i, seed, 3) * 0.2, Math.cos(a) * 0.2], [0.12, 0.11, 0.12], 0, 0.2, i, { skin: 'plain', color: 0xf7f4ea, foot: 0.8 })
	}
}

/** Una pianta di canna da zucchero, una spiga di grano o una pianta di cotone. */
const CROPS = (['cane', 'grain', 'cotton'] as const).map(kind =>
	Array.from({ length: 3 }, (_, seed) =>
		model(b => {
			if (kind === 'cotton') return cotton(b, seed)
			const cane = kind === 'cane'
			const stalks = cane ? 3 : 5
			for (let i = 0; i < stalks; i++) {
				const a = (i / stalks) * TAU + seed
				const [s, c] = [Math.sin(a), Math.cos(a)]
				const high = (cane ? 1.2 : 0.82) * (0.85 + hash(i, seed) * 0.3)
				const lean = cane ? 0.16 : 0.12
				const [x, z] = [s * 0.12, c * 0.12]
				const top: P = [x + s * lean, high, z + c * lean]
				const [w, bend] = [cane ? 0.045 : 0.022, high * 0.11]
				b.leaf([[x - c * w, 0, z + s * w], [x + c * w, 0, z - s * w], [top[0] + c * w, top[1], top[2] - s * w], [top[0] - c * w, top[1], top[2] + s * w]], [s * 0.4, 0.8, c * 0.4], 'plain', cane ? 0x9aa24a : 0xc09a3c, [0, 0, bend, bend], [0.4, 0.4, 0.95, 0.95])
				if (cane)
					// Foglie lunghe che si aprono e ricadono.
					for (let k = 0; k < 3; k++) {
						const t = a + k * 2.1 + 0.5
						const [ls, lc] = [Math.sin(t), Math.cos(t)]
						const from: P = [top[0], high * (0.55 + k * 0.17), top[2]]
						const mid: P = [from[0] + ls * 0.32, from[1] + 0.32, from[2] + lc * 0.32]
						b.leaf([from, [mid[0] + lc * 0.055, mid[1], mid[2] - ls * 0.055], [from[0] + ls * 0.7, from[1] + 0.06, from[2] + lc * 0.7], [mid[0] - lc * 0.055, mid[1], mid[2] + ls * 0.055]], [ls * 0.3, 1, lc * 0.3], 'plain', [0x86ad3f, 0x9bbd4c, 0x739c38][k], [bend * 0.6, bend, bend * 1.4, bend], [0.6, 0.95, 1.15, 0.95])
					}
				else {
					const head: P = [top[0] + s * 0.1, high + 0.2, top[2] + c * 0.1]
					b.leaf([[top[0] - c * 0.06, high - 0.08, top[2] + s * 0.06], [top[0] + c * 0.06, high - 0.08, top[2] - s * 0.06], head], [s * 0.4, 1, c * 0.4], 'plain', 0xe3b64c, [bend, bend, bend * 1.3], [0.9, 0.9, 1.15])
				}
			}
		}),
	),
)

/** Colore delle file viste dalla mappa, in cima e sul fianco in ombra. */
const ROWS: Record<CropId, [number, number]> = { cane: [0x8db03f, 0x6d9335], grain: [0xdcaa44, 0xb98a34], cotton: [0xe9e6d8, 0x6f8f48] }

/** Metà larghezza e metà profondità di un campo. */
export const FIELD = { x: 7.2, z: 5.4 }
export const FURROW = 0.9
/** La parte di un campo che si coltiva: vicino al mare è più corta. */
export interface Area {
	x0: number
	x1: number
	z0: number
	z1: number
}
const within = ({ x0, x1, z0, z1 }: Area, x: number, z: number) => x > x0 - 0.01 && x < x1 + 0.01 && z > z0 && z < z1
const CROP_IDS: CropId[] = ['cane', 'grain', 'cotton']
const cropGeometry = new Map<string, THREE.BufferGeometry>()
/** Una delle varianti di una pianta coltivata, da disegnare in tante copie. */
export function cropModel(kind: CropId, variant: number) {
	const name = kind + variant
	let known = cropGeometry.get(name)
	if (!known) cropGeometry.set(name, (known = CROPS[CROP_IDS.indexOf(kind)][variant]().geometry()))
	return known
}

/** Il solco va seminato solo dove il terreno non scende troppo: sul bordo del mare niente. */
const tillable = (lift: (x: number, z: number) => number) => (x: number, z: number) => [-0.5, 0, 0.5].every(side => Math.abs(lift(x, z + side * FURROW)) < 0.9)

/** Dove sta ogni pianta di un campo, rispetto al suo centro. */
export function* sownAt(kind: CropId, seed: number, lift: (x: number, z: number) => number, area: Area) {
	const good = tillable(lift)
	const step = { cane: 0.52, grain: 0.4, cotton: 0.7 }[kind]
	for (let row = 0; row < Math.floor((FIELD.z * 2) / FURROW); row++) {
		const z = -FIELD.z + (row + 0.5) * FURROW
		for (let x = -FIELD.x + 0.25; x < FIELD.x; x += step) {
			const s = hash(Math.round(x * 9), row, Math.round(seed * 1e4))
			// Qualche pianta manca.
			if (s > 0.94 || !within(area, x, z) || !good(x, z)) continue
			yield { row, x: x + (s - 0.5) * 0.15, y: lift(x, z) + 0.2, z: z + (hash(row, Math.round(x * 7)) - 0.5) * 0.16, variant: Math.floor(s * 40) % 3, yaw: s * 40, size: 0.85 + s * 0.35, light: 0.82 + hash(Math.round(x), row, 5) * 0.34 }
		}
	}
}
export const sown = (...of: Parameters<typeof sownAt>) => [...sownAt(...of)]

/** La terra di un campo a solchi: le piante le disegna `Crop`, che da lontano sono già nel colore. `lift` è la quota del terreno rispetto al centro: sul bordo del mare non si semina. */
export function field(b: Builder, kind: CropId, lift: (x: number, z: number) => number, area: Area, detailed: boolean) {
	const rows = Math.floor((FIELD.z * 2) / FURROW)
	const pieces = detailed ? 12 : 3
	const good = tillable(lift)
	for (let r = 0; r < rows; r++) {
		const z = -FIELD.z + (r + 0.5) * FURROW
		if (!within(area, (area.x0 + area.x1) / 2, z)) continue
		for (let i = 0; i < pieces; i++) {
			const [x0, x1] = [i, i + 1].map(k => area.x0 + (k / pieces) * (area.x1 - area.x0))
			if (!good(x0, z) || !good(x1, z)) continue
			const y = (x: number, dz: number) => lift(x, z + dz)
			const h = detailed ? 0.24 : 0.7
			const earth: Paint = { skin: 'soil', color: 0x77512f }
			const crop: Paint = detailed ? earth : { skin: 'plain', color: ROWS[kind][0] }
			// Un dosso di terra, che da lontano è già la fila delle piante.
			const [a, c] = [FURROW * 0.5, FURROW * 0.16]
			b.poly([[x0, y(x0, a) - 0.02, z + a], [x1, y(x1, a) - 0.02, z + a], [x1, y(x1, c) + h, z + c], [x0, y(x0, c) + h, z + c]], detailed ? { ...earth, foot: 0.45 } : { ...earth, color: 0x5d4a26 })
			b.poly([[x0, y(x0, c) + h, z + c], [x1, y(x1, c) + h, z + c], [x1, y(x1, -c) + h, z - c], [x0, y(x0, -c) + h, z - c]], crop)
			b.poly([[x0, y(x0, -c) + h, z - c], [x1, y(x1, -c) + h, z - c], [x1, y(x1, -a) - 0.02, z - a], [x0, y(x0, -a) - 0.02, z - a]], detailed ? { ...earth, foot: 0.6 } : { ...crop, color: ROWS[kind][1] })
		}
	}
}
