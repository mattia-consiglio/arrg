import { ear, rings } from './cargo'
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
	const steps = 13
	const at = (t: number): P => {
		const out = long * (t - 0.18 * t * t)
		return [x + s * out, y + lift * t * 1.6 - (lift + long * 0.62) * t * t, z + c * out]
	}
	const [dark, light] = [rgb(color), blend(rgb(color), rgb(0xb4b95e), 0.4)]
	for (let i = 0; i < steps; i++) {
		const t = (i + 0.35) / steps
		const [p, q] = [at(t), at(Math.min(1, t + 0.075))]
		const wide = long * 0.36 * Math.sin(Math.PI * Math.min(1, t * 0.86 + 0.16)) ** 0.7 * (0.86 + hash(i, turn * 9) * 0.28)
		for (const k of [-1, 1]) {
			const tip: P = [q[0] + c * k * wide + s * wide * 0.45, q[1] - wide * 0.55, q[2] - s * k * wide + c * wide * 0.45]
			// Le venature corrono lungo la fogliolina.
			const lane = hash(i, k + 5)
			b.leaf([p, q, tip], [s * 0.35 + c * k * 0.45, 1, c * 0.35 - s * k * 0.45], 'bark', blend(dark, light, t), [t * 0.1, t * 0.12, t * 0.16], [0.66 + t * 0.3, 0.9 + t * 0.3, 1.2], [[lane, 0], [lane + 0.16, 0], [lane + 0.08, 0.5]])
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
		frond(b, [lean, tall, 0], (i / fronds) * TAU + hash(i, seed) * 0.5, 2.3 + hash(i, seed, 2) * 0.6, young ? 1.15 : 0.35 + hash(i, seed, 3) * 0.4, [0x47752f, 0x38642b, 0x5a8238][i % 3])
	}
	for (let i = 0; i < 4; i++) b.blob([lean + Math.sin(i * 1.7) * 0.22, tall - 0.24, Math.cos(i * 1.7) * 0.22], [0.15, 0.17, 0.15], 0, 0.1, i, { skin: 'plain', color: i % 2 ? 0x6d4a26 : 0x6f8034 })
})

/** La sagoma di un rametto frondoso, dalla radice alla punta: dentellata, perché il bordo è fatto di foglie. */
const SPRIG: [number, number][] = [[0, 0], [0.3, 0.5], [0.5, 0.27], [0.74, 0.4], [1, 0], [0.7, -0.42], [0.46, -0.26], [0.26, -0.5]]

/** Com'è il fogliame di una pianta: foglie lunghe `long` e larghe `wide`, dal verde in ombra a quello in pieno sole. */
interface Leafage {
	long: number
	wide: number
	dark: number
	light: number
	/** Quanto le foglie ricadono. */
	droop: number
	sway: number
}

/**
 * Una massa di foglie vere, a ciuffi: fitte e scure dentro, chiare in cima e verso fuori, con i vuoti tra un ciuffo e l'altro.
 * Ognuna prende la luce come la massa intera, appena girata per conto suo: così la chioma ha volume e non luccica.
 */
function foliage(b: Builder, c: P, [rx, ry, rz]: P, tufts: number, seed: number, { long, wide, dark, light, droop, sway }: Leafage) {
	const [low, high] = [rgb(dark), rgb(light)]
	b.blob(c, [rx * 0.72, ry * 0.68, rz * 0.72], 0, 0.3, seed, { skin: 'leaf', color: blend(low, high, 0.08), foot: 0.5, sway: p => Math.max(0, p[1]) * sway })
	for (let i = 0; i < tufts; i++) {
		const r = (k: number) => hash(i, seed, k)
		// Sparse in modo uguale su tutta la massa, poche sotto dove non si vedono.
		const y = 1 - ((i + r(1)) / tufts) * 1.45
		const turn = i * 2.39996 + r(2) * 0.9
		const flat = Math.sqrt(Math.max(0, 1 - y * y))
		const n: P = [Math.sin(turn) * flat, y, Math.cos(turn) * flat]
		const deep = 0.74 + r(3) * 0.3
		const root: P = [c[0] + n[0] * rx * deep, c[1] + n[1] * ry * deep, c[2] + n[2] * rz * deep]
		// Dentro è buio; in alto e in fuori arriva il sole. Ogni ciuffo ha la sua età.
		const lit = Math.max(0, Math.min(1, (deep - 0.74) * 1.4 + n[1] * 0.4 + 0.2))
		const age = r(4)
		const tint = blend(blend(low, high, lit * 0.8 + age * 0.2), age > 0.97 ? rgb(0xb59a3c) : rgb(0x3d6a3c), age > 0.97 ? 0.35 : age * 0.25)
		const leaves = 2
		for (let k = 0; k < leaves; k++) {
			const q = (m: number) => hash(i * 7 + k, seed, m) - 0.5
			const fan = (k / leaves) * TAU + r(5) * TAU
			const [side, up] = [Math.sin(fan), Math.cos(fan)]
			// Due direzioni sulla superficie, e la foglia che si apre a ventaglio verso fuori.
			const e: P = [Math.cos(turn), 0, -Math.sin(turn)]
			const f: P = [-Math.sin(turn) * y, flat, -Math.cos(turn) * y]
			const out = 0.45 + q(6) * 0.5
			const axis = [0, 1, 2].map(m => n[m] * out + e[m] * side * 0.85 + f[m] * up * 0.85 - (m === 1 ? droop : 0)) as P
			const across = [0, 1, 2].map(m => e[m] * up - f[m] * side + n[m] * q(7) * 1.1) as P
			const size = long * (0.75 + (q(8) + 0.5) * 0.55)
			const at = (t: number, w: number): P => [0, 1, 2].map(m => root[m] + axis[m] * size * t + across[m] * wide * w - (m === 1 ? t * t * droop * size * 0.5 : 0)) as P
			const bend = Math.max(0, root[1]) * sway
			const glow = 0.86 + (q(9) + 0.5) * 0.3
			const twig = SPRIG.map(([t, w]) => [t, w * 1.15] as [number, number])
			b.leaf(twig.map(([t, w]) => at(t, w)), [n[0] * 0.8 + q(10) * 0.75, n[1] * 0.8 + 0.4 + q(11) * 0.5, n[2] * 0.8 + q(12) * 0.75], 'leaf', tint, twig.map(([t]) => bend * (1 + t * 0.4)), twig.map(([t]) => (0.62 + t * 0.56) * glow), twig.map(([t, w]) => [r(13) + k * 0.31 + w * wide * 0.6, r(14) + t * long * 0.6]))
		}
	}
}

/** Un abete: palchi di rami che ricadono, ognuno con i suoi rametti di aghi, scuri dentro e chiari in punta. */
const PINE = variants((b, seed) => {
	const tall = 5.4 + seed * 0.9
	b.tube([[0, -0.4, 0], [0, 1.4, 0], [0, tall * 0.92, 0]], t => 0.2 - t * 0.17, 6, 3, { skin: 'bark', color: 0x5d4634, foot: 0.7 })
	const tiers = 11
	for (let k = 0; k < tiers; k++) {
		const t = k / (tiers - 1)
		const y = 0.95 + (tall - 1.35) * t
		const r = (1.72 - t * 1.3) * (0.9 + hash(k, seed) * 0.2)
		const boughs = Math.round(9 - t * 3)
		for (let i = 0; i < boughs; i++) {
			const own = (m: number) => hash(i, k, seed + m)
			const a = ((i + (k % 2) * 0.5 + (own(0) - 0.5) * 0.7) / boughs) * TAU
			const [s, c] = [Math.sin(a), Math.cos(a)]
			const far = r * (0.78 + own(9) * 0.4)
			const [rise, drop] = [0.12 + t * 0.2, 0.62 - t * 0.35 + own(3) * 0.12]
			const at = (q: number): P => [s * far * q, y + rise * q * 1.6 - drop * q * q, c * far * q]
			const [inner, tip] = [blend(rgb(0x1d3a26), rgb(0x2c5232), t), blend(rgb(0x4c7a45), rgb(0x7c9c55), own(5) * 0.7)]
			const twigs = t > 0.6 ? 3 : 5
			for (let j = 0; j < twigs; j++) {
				const q = 0.16 + ((j + 0.2) / twigs) * 0.78
				const [p, n] = [at(q), at(Math.min(1, q + 0.13))]
				const wide = far * (0.5 - q * 0.3) * (0.85 + hash(j, i, k) * 0.3) + 0.06
				const color = blend(inner, tip, q * 0.75 + hash(i, j, k + 7) * 0.25)
				const bend = [0.02 + t * 0.05, 0.03 + t * 0.05, 0.05 + t * 0.06]
				for (const m of [-1, 1]) {
					const end: P = [n[0] + c * m * wide + s * wide * 0.35, n[1] - wide * 0.26, n[2] - s * m * wide + c * wide * 0.35]
					// Il rametto è disegnato ago per ago, e il bordo è dentellato.
					const [mid, notch]: P[] = [[0.62, 0.18], [0.5, -0.06]].map(([t, off]) => [0, 1, 2].map(d => p[d] + (end[d] - p[d]) * t + (n[d] - p[d]) * off + (d === 1 ? -0.02 : 0)) as P) as [P, P]
					const [du, dv] = [hash(i, j, k + 11), hash(i, j, k + 12)]
					b.leaf([p, n, mid, end, notch], [s * 0.8 + c * m * 0.35, 0.75, c * 0.8 - s * m * 0.35], 'grass', color, [bend[0], bend[1], bend[1], bend[2], bend[1]], [0.55 + q * 0.4, 0.8 + q * 0.4, 1.05, 1.25, 0.75], [[du, dv], [du + m * 0.16, dv + 0.08], [du + m * 0.07, dv + 0.2], [du, dv + 0.32], [du - m * 0.05, dv + 0.16]])
				}
			}
			const [last, end] = [at(0.82), at(1.1)]
			b.leaf([[last[0] + c * 0.09, last[1], last[2] - s * 0.09], [last[0] - c * 0.09, last[1], last[2] + s * 0.09], end], [s, 0.8, c], 'leaf', tip, [0.05, 0.05, 0.08], [0.95, 0.95, 1.2])
		}
	}
	for (const turn of [0, 1.6]) b.leaf([[-0.08 * Math.cos(turn), tall - 0.55, 0.08 * Math.sin(turn)], [0.08 * Math.cos(turn), tall - 0.55, -0.08 * Math.sin(turn)], [0, tall + 0.25, 0]], [0, 1, 0.5], 'leaf', 0x5c8a45, [0.1, 0.1, 0.13])
})

/** Una latifoglia: il tronco si apre in rami, e ogni ramo porta la sua massa di foglie, con il cielo tra una e l'altra. */
const BROAD = variants((b, seed) => {
	const tall = 2.5 + seed * 0.35
	const wood: Paint = { skin: 'bark', color: 0x6b5442, foot: 0.7 }
	b.tube([[0, -0.4, 0], [0.08, tall * 0.5, 0.05], [0, tall, 0]], t => 0.27 - t * 0.12 + (t < 0.1 ? 0.1 : 0), 7, 4, wood)
	const clumps = 8
	const [dark, light] = [[0x2f5226, 0x97ad4c], [0x36562a, 0xa6b254], [0x28492a, 0x7f9f4c]][seed - 1]
	for (let i = 0; i < clumps; i++) {
		const top = i > 5
		const a = (i / (top ? 2 : 6)) * TAU + hash(seed, i) * 0.7
		const out = top ? 0.42 : 1.12 + hash(seed, i, 2) * 0.42
		const c: P = [Math.sin(a) * out, tall + (top ? 1.35 + hash(seed, i, 3) * 0.45 : 0.2 + hash(seed, i, 3) * 0.8), Math.cos(a) * out]
		const r = top ? 0.98 : 0.78 + hash(seed, i, 4) * 0.34
		b.tube([[0, tall * 0.72, 0], [c[0] * 0.5, (tall + c[1]) * 0.48, c[2] * 0.5], [c[0] * 0.9, c[1], c[2] * 0.9]], t => 0.11 - t * 0.06, 5, 2, wood)
		foliage(b, c, [r, r * 0.76, r], 42, seed * 10 + i, { long: 0.44, wide: 0.36, dark, light, droop: 0.22, sway: 0.014 })
	}
})

/** I cespugli: uno tondo e fitto, uno fiorito, uno sciolto con i rami che spuntano. */
const BUSH = variants((b, seed) => {
	const kind: Leafage = [
		{ long: 0.24, wide: 0.2, dark: 0x33542a, light: 0x7d9a45, droop: 0.1, sway: 0.03 },
		{ long: 0.25, wide: 0.19, dark: 0x2f5230, light: 0x6a9150, droop: 0.12, sway: 0.03 },
		{ long: 0.32, wide: 0.15, dark: 0x465d2c, light: 0x94a354, droop: 0.32, sway: 0.045 },
	][seed - 1]
	const lobes = 5
	for (let i = 0; i < lobes; i++) {
		const a = i * 2.4 + seed
		const out = i ? 0.34 + hash(i, seed) * 0.2 : 0
		const r = (i ? 0.3 : 0.44) + hash(i, seed, 2) * 0.13
		const c: P = [Math.sin(a) * out, r * (i ? 0.62 : 0.95), Math.cos(a) * out]
		foliage(b, c, [r, r * 0.9, r], i ? 26 : 40, seed * 5 + i, kind)
	}
	// Getti giovani che escono dalla sagoma: nessun cespuglio è potato a palla.
	for (let i = 0; i < 9; i++) {
		const a = hash(i, seed, 6) * TAU
		const [s, c] = [Math.sin(a), Math.cos(a)]
		const [from, high, lean] = [0.2 + hash(i, seed, 7) * 0.35, 0.5 + hash(i, seed, 8) * 0.3, 0.16 + hash(i, seed, 9) * 0.16]
		for (let k = 0; k < 4; k++) {
			const [t, m] = [k / 4, k % 2 ? 1 : -1]
			const p: P = [s * (from + lean * t), high + t * 0.32 - from * 0.35, c * (from + lean * t)]
			const [w, long] = [kind.wide * 0.55, kind.long * (0.8 - t * 0.25)]
			b.leaf([p, [p[0] + c * m * long * 0.5 + s * w, p[1] + long * 0.45, p[2] - s * m * long * 0.5 + c * w], [p[0] + c * m * long, p[1] + long * 0.35, p[2] - s * m * long], [p[0] + c * m * long * 0.5 - s * w, p[1] + long * 0.1, p[2] - s * m * long * 0.5 - c * w]], [s * 0.5, 1, c * 0.5], 'leaf', blend(rgb(kind.light), rgb(0xb4bf62), 0.15 + t * 0.3), [0.03, 0.04, 0.05, 0.04], [0.75, 1, 1.1, 0.9])
		}
	}
	if (seed === 2)
		for (let i = 0; i < 16; i++) {
			// Fiori a cinque petali, rivolti verso fuori.
			const a = i * 2.4
			const up = 0.25 + hash(i, 4) * 0.75
			const n: P = [Math.sin(a) * (1.05 - up * 0.6), up, Math.cos(a) * (1.05 - up * 0.6)]
			const at: P = [n[0] * 0.74, 0.12 + up * 0.82, n[2] * 0.74]
			const [e, f]: P[] = [[Math.cos(a), 0, -Math.sin(a)], [-Math.sin(a) * up, 0.7, -Math.cos(a) * up]]
			for (let k = 0; k < 5; k++) {
				const petal = (turn: number, r: number): P => [0, 1, 2].map(m => at[m] + (e[m] * Math.sin(turn) + f[m] * Math.cos(turn)) * r + n[m] * r * 0.3) as P
				const turn = (k / 5) * TAU + i
				b.leaf([at, petal(turn - 0.5, 0.075), petal(turn, 0.1), petal(turn + 0.5, 0.075)], [n[0], n[1] + 0.4, n[2]], 'plain', i % 3 ? 0xc9587c : 0xe6b3c2, [0.03, 0.035, 0.04, 0.035], [0.55, 1, 1.1, 1])
			}
		}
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
				// Lo stelo, cinque petali tondi e il bottone in mezzo.
				b.leaf([[x * 0.3 - 0.008, 0, z * 0.3], [x * 0.3 + 0.008, 0, z * 0.3], [x, y, z]], [0, 1, 0], 'plain', 0x6d8c37, [0, 0, 0.07], [0.7, 0.7, 1])
				const petals = Array.from({ length: 16 }, (_, k): P => {
					const [turn, r] = [(k / 15) * TAU + i, k % 3 ? 0.06 : 0.022]
					return [x + Math.sin(turn) * r, y + (k % 3 ? 0.012 : 0), z + Math.cos(turn) * r]
				})
				b.leaf([[x, y, z], ...petals], [0, 1, 0], 'plain', kind === 3 ? 0xf3ead0 : 0xe8c04a, Array(17).fill(0.07), [0.7, ...petals.map((_, k) => (k % 3 ? 1.06 : 0.8))])
				b.leaf([0, 1, 2, 3, 4].map((k): P => [x + Math.sin(k * 1.257) * 0.018, y + 0.016, z + Math.cos(k * 1.257) * 0.018]), [0, 1, 0], 'plain', kind === 3 ? 0xdca032 : 0x9a5a20, Array(5).fill(0.07))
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
	b.lathe([0, -0.3, 0], [[0.46, 0], [0.33, 0.2], [0.275, 0.42], [0.26, 0.72]], 16, { skin: 'bark', color: 0x7a5a3c, foot: 0.6 }, false)
	b.at(0, 0.42, 0, 0, () => rings(b, [0, 0, 0], 0.27), [-Math.PI / 2, 0])
	// Le radici partono larghe dal tronco e si perdono nel terreno.
	for (let i = 0; i < 5; i++) {
		const [s, c] = [Math.sin(i * 1.26 + 0.4), Math.cos(i * 1.26 + 0.4)]
		b.tube([[s * 0.17, 0.26, c * 0.17], [s * 0.33, 0.06, c * 0.33], [s * 0.5 + c * 0.05, -0.02, c * 0.5 - s * 0.05], [s * 0.68, -0.14, c * 0.68]], t => 0.115 * (1 - t) + 0.03, 7, 6, { skin: 'bark', color: 0x7a5a3c, foot: 0.8 })
	}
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
export const tuft = scatter(TUFT, 0.8, 1.5)
/** Solo i ciuffi fioriti: per vasi e fioriere. */
export const flowers = scatter(TUFT.slice(3), 0.8, 1.1)
export const flotsam = scatter(FLOTSAM, 0.7, 1.2)
export const stump = scatter([STUMP], 0.9, 1.3)

export type CropId = 'cane' | 'grain' | 'cotton'

/** Una piantina bassa con i batuffoli bianchi aperti. */
function cotton(b: Builder, seed: number) {
	// Un fusto bruno e legnoso, e lungo i rami le foglie a tre punte, larghe e pendenti, che in alto cominciano a seccare.
	b.tube([[0, 0, 0], [0.02, 0.3, 0.01], [0, 0.6, 0]], t => 0.02 - t * 0.01, 4, 2, { skin: 'plain', color: 0x7a5a3a, foot: 0.6 })
	for (let i = 0; i < 13; i++) {
		const a = i * 2.4 + seed
		const [s, c] = [Math.sin(a), Math.cos(a)]
		const t = i / 12
		const [from, high, size] = [0.07 + (1 - t) * 0.13 + hash(i, seed) * 0.05, 0.14 + t * 0.42, 0.24 - t * 0.07]
		const at = (r: number, wide: number, drop: number): P => [s * (from + r * size) + c * wide * size, high - drop * size, c * (from + r * size) - s * wide * size]
		const color = i % 5 === 4 ? 0xa89a4c : [0x557f38, 0x678f42, 0x4a7434][i % 3]
		b.leaf([at(0, 0, 0), at(0.12, -0.5, 0.12), at(0.62, -0.56, 0.34), at(0.56, -0.2, 0.1), at(1.12, 0, 0.42), at(0.56, 0.2, 0.1), at(0.62, 0.56, 0.34), at(0.12, 0.5, 0.12)], [s * 0.45, 1, c * 0.45], 'plain', color, [0.02, 0.03, 0.05, 0.04, 0.06, 0.04, 0.05, 0.03], [0.62, 0.78, 1.1, 0.82, 1.18, 0.82, 1.1, 0.78])
	}
	// I rametti che portano le capsule.
	for (let i = 0; i < 4; i++) {
		const [x, z, y] = [Math.sin(i * 1.7 + seed) * 0.2, Math.cos(i * 1.7 + seed) * 0.2, 0.46 + hash(i, seed, 3) * 0.2]
		b.beam([0, 0.24, 0], [x, y, z], 0.014, 0.014, { skin: 'plain', color: 0x7a5a3a })
	}
	for (let i = 0; i < 4; i++) {
		const a = i * 1.7 + seed
		// Quattro ciuffi stretti che escono dal guscio, non una palla.
		for (let k = 0; k < 4; k++) {
			const t = k * 1.57 + a + 0.78
			b.blob([Math.sin(a) * 0.2 + Math.sin(t) * 0.045, 0.545 + hash(i, seed, 3) * 0.2 + (k % 2) * 0.03, Math.cos(a) * 0.2 + Math.cos(t) * 0.045], [0.058, 0.07, 0.058], 0, 0.4, i * 4 + k, { skin: 'cloth', color: k % 2 ? 0xeeeade : 0xfdfaf2, foot: 0.62 })
		}
		// Il guscio aperto sotto il batuffolo.
		for (let k = 0; k < 4; k++) {
			const [x, y, z, t] = [Math.sin(a) * 0.2, 0.5 + hash(i, seed, 3) * 0.2, Math.cos(a) * 0.2, k * 1.57 + a]
			b.leaf([[x, y - 0.06, z], [x + Math.sin(t - 0.4) * 0.1, y + 0.03, z + Math.cos(t - 0.4) * 0.1], [x + Math.sin(t) * 0.135, y + 0.06, z + Math.cos(t) * 0.135], [x + Math.sin(t + 0.4) * 0.1, y + 0.03, z + Math.cos(t + 0.4) * 0.1]], [0, 1, 0], 'plain', 0x8a6540, [0.05, 0.05, 0.05, 0.05], [0.6, 1, 1.1, 1])
		}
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
				const high = (cane ? 1.35 : 0.82) * (0.85 + hash(i, seed) * 0.3)
				const lean = cane ? 0.16 : 0.12
				const [x, z] = [s * 0.12, c * 0.12]
				const top: P = [x + s * lean, high, z + c * lean]
				const [w, bend] = [0.008, high * 0.11]
				if (cane) {
					// Il fusto a nodi, e foglie strette e lunghe che si aprono e ricadono.
					b.tube([[x, 0, z], [x + s * lean * 0.4, high * 0.5, z + c * lean * 0.4], top], () => 0.036, 4, 2, { skin: 'plain', color: [0xa8b456, 0xb0a452, 0x9cae50][i], foot: 0.72, sway: ([, y]) => (y / high) * bend })
					for (const t of [0.25, 0.55]) b.lathe([x + s * lean * t, high * t, z + c * lean * t], [[0.036, -0.012], [0.047, 0], [0.036, 0.012]], 4, { skin: 'plain', color: 0x6a5638 }, false)
					for (let k = 0; k < 6; k++) {
						const t = a + k * 2.4 + 0.5
						const [ls, lc] = [Math.sin(t), Math.cos(t)]
						const [out, up] = [0.34 + (k % 3) * 0.09, 0.42 - (k % 3) * 0.08]
						const from: P = [top[0], high * (0.62 + k * 0.075), top[2]]
						const at = (r: number, y: number, wide: number): P => [from[0] + ls * r + lc * wide, from[1] + y, from[2] + lc * r - ls * wide]
						const color = [0x86ad3f, 0x9bbd4c, 0x739c38][k % 3]
						const [n0, n1]: P[] = [[-ls * 0.7, 0.8, -lc * 0.7], [ls * 0.35, 1, lc * 0.35]]
						b.leaf([at(0, 0, -0.014), at(0, 0, 0.014), at(out * 0.4, up, 0.026), at(out * 0.4, up, -0.026)], n0, 'plain', color, [bend * 0.7, bend * 0.7, bend, bend], [0.6, 0.6, 0.95, 0.95])
						b.leaf([at(out * 0.4, up, -0.026), at(out * 0.4, up, 0.026), at(out, up * 0.95, 0.02), at(out, up * 0.95, -0.02)], n1, 'plain', color, [bend, bend, bend * 1.3, bend * 1.3], [0.95, 0.95, 1.1, 1.1])
						b.leaf([at(out, up * 0.95, -0.02), at(out, up * 0.95, 0.02), at(out * 1.7, up * 0.35, 0)], n1, 'plain', color, [bend * 1.3, bend * 1.3, bend * 1.7], [1.1, 1.1, 1.2])
					}
				}
				else {
					b.leaf([[x - c * w, 0, z + s * w], [x + c * w, 0, z - s * w], [top[0] + c * w, top[1], top[2] - s * w], [top[0] - c * w, top[1], top[2] + s * w]], [s * 0.4, 0.8, c * 0.4], 'plain', 0xc9a448, [0, 0, bend, bend], [0.4, 0.4, 0.95, 0.95])
					// Tra una spiga e l'altra steli bassi e foglie secche: il campo resta fitto anche se ogni stelo è sottile.
					for (let k = 0; k < 2; k++) {
						const t = a + 0.7 + k * 1.9
						const [ls, lc, far] = [Math.sin(t), Math.cos(t), 0.05 + hash(i, seed, k + 5) * 0.17]
						const [px, pz, up] = [ls * far, lc * far, high * (0.55 + hash(i, seed, k + 8) * 0.4)]
						b.leaf([[px - lc * w, 0, pz + ls * w], [px + lc * w, 0, pz - ls * w], [px + ls * 0.09, up, pz + lc * 0.09]], [ls * 0.4, 0.8, lc * 0.4], 'plain', k ? 0xb99a48 : 0xd4b05a, [0, 0, bend], [0.45, 0.45, 1.05])
					}
					ear(b, [top[0], high - 0.03, top[2]], [top[0] + s * 0.09, high + 0.21, top[2] + c * 0.09], 0.024, i % 2 ? 0xeac468 : 0xdcb050, () => bend * 1.1, true)
					if (i % 2) {
						// Una foglia secca e stretta, che nasce dallo stelo, si apre e ricade.
						const fall = (r: number, y: number, wide: number): P => [x + s * (lean * 0.5 + r) + c * wide, high * y, z + c * (lean * 0.5 + r) - s * wide]
						b.leaf([fall(0, 0.5, -0.006), fall(0, 0.5, 0.006), fall(0.1, 0.61, 0.012), fall(0.1, 0.61, -0.012)], [s * 0.3, 1, c * 0.3], 'plain', 0xcfa650, [0.5, 0.5, 0.6, 0.6].map(v => v * bend), [0.7, 0.7, 1, 1])
						b.leaf([fall(0.1, 0.61, -0.012), fall(0.1, 0.61, 0.012), fall(0.25, 0.44, 0)], [s * 0.6, 1, c * 0.6], 'plain', 0xcfa650, [0.6, 0.6, 0.6].map(v => v * bend), [1, 1, 1.1])
					}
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
