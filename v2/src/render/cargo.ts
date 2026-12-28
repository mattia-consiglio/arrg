import { Color, Vector3 } from 'three'
import type { Builder, Paint, Ring } from './builder'
import { path, type P } from './sculpt'
import { hash } from './voxel'

/** Le merci come si vedono a mano, sui carretti e davanti alle botteghe: ognuna si riconosce per com'è fatta, non per il colore. */

const TAU = Math.PI * 2
const SIDES = [-1, 1]
const BOARD: Paint = { skin: 'plank', color: 0xb58a5a }
const IRON: Paint = { skin: 'iron', color: 0x55575c }
const TWINE: Paint = { skin: 'bark', color: 0xc8a870 }
export const GOLD: Paint = { skin: 'gold', color: 0xf0b63a }
const PALE = 0xd9b27c

/** La testa di un tronco tagliato: corteccia, legno chiaro, anelli e il midollo scuro. Guarda verso `z`, o verso `-z`. */
export function rings(b: Builder, [x, y, z]: P, r: number, way = 1) {
	b.at(x, y, z, way > 0 ? 0 : Math.PI, () => {
		for (const [i, [size, color]] of ([[0.9, PALE], [0.7, 0xc49a62], [0.62, PALE], [0.42, 0xbf945c], [0.34, 0xdcb882], [0.1, 0x9a6c3e]] as const).entries())
			b.poly(Array.from({ length: 12 }, (_, j): P => [Math.sin((j / 12) * TAU) * r * size + r * 0.05 * i, 0.004 + i * 0.003, Math.cos((j / 12) * TAU) * r * size]), { skin: 'bark', color }, [1, 0, 0])
	}, [Math.PI / 2, 0])
}

/** Una cassa di assi inchiodate ai quattro cantonali, con le fessure tra una e l'altra. */
export function boxed(b: Builder, w: number, h: number, d: number, lid: boolean, color: Paint['color'] = 0xb58a5a) {
	const rows = Math.max(2, Math.round(h / 0.17))
	const tall = h / rows
	const thick = Math.min(0.035, w * 0.06)
	const board = (i: number): Paint => ({ skin: 'plank', color: [color, 0xa57a4c, 0xc09664, 0x9a7146][Math.floor(hash(i, w * 9) * 4)], foot: 0.8 })
	b.box([0, 0.01, 0], [w - thick * 2, 0.03, d - thick * 2], { ...BOARD, color: 0x6a4c30 })
	for (let r = 0; r < rows; r++)
		for (const s of SIDES) {
			b.box([(hash(r, 3) - 0.5) * 0.01, r * tall + 0.008, s * (d / 2 - thick / 2)], [w, tall - 0.018, thick], board(r * 2 + s), 'x', true)
			b.box([s * (w / 2 - thick / 2), r * tall + 0.008, 0], [thick, tall - 0.018, d - thick * 2], board(r * 3 + s + 7), 'z', true)
		}
	// Un'asse di rinforzo su ogni capo, con le teste dei chiodi.
	for (const x of SIDES)
		for (const z of SIDES) {
			b.box([x * (w / 2 - thick * 1.6), 0, z * (d / 2 + thick * 0.35)], [thick * 2.6, h, thick * 0.9], { ...BOARD, color: 0x8d6a44 }, 'y', true)
			for (let r = 0; r < rows; r++) b.blob([x * (w / 2 - thick * 1.6), (r + 0.5) * tall, z * (d / 2 + thick * 0.85)], [0.012, 0.012, 0.008], 0, 0, 1, IRON)
		}
	if (!lid) return
	b.box([0, 0.02, 0], [w - thick * 2.2, h - 0.05, d - thick * 2.2], { skin: 'plain', color: 0x1c130c })
	const planks = Math.max(3, Math.round(d / 0.17))
	for (let i = 0; i < planks; i++) b.box([(hash(i, 5) - 0.5) * 0.02, h, ((i + 0.5) / planks - 0.5) * (d + 0.02)], [w + 0.03, thick, d / planks - 0.008], board(i + 20), 'x', true)
	for (const s of SIDES) b.box([s * w * 0.3, h + thick, 0], [thick * 2.4, thick * 0.8, d], { ...BOARD, color: 0x8d6a44 }, 'z', true)
}

/** Un lingotto: più largo sotto che sopra, come esce dalla forma. Lungo `z`. */
export function ingot(b: Builder, [x, y, z]: P, w: number, h: number, long: number, paint: Paint) {
	const [t, l, e] = [w * 0.36, long / 2, long / 2 - h * 0.35]
	const low: P[] = [[x - w / 2, y, z + l], [x + w / 2, y, z + l], [x + w / 2, y, z - l], [x - w / 2, y, z - l]]
	const high: P[] = [[x - t, y + h, z + e], [x + t, y + h, z + e], [x + t, y + h, z - e], [x - t, y + h, z - e]]
	for (let i = 0; i < 4; i++) b.poly([low[i], low[(i + 1) % 4], high[(i + 1) % 4], high[i]], { ...paint, foot: 0.7 })
	b.poly(high, paint)
	b.poly([...low].reverse(), { ...paint, foot: 0.4 })
}

/** Una pila di lingotti incrociati, uno strato sull'altro. */
export function bars(b: Builder, [x, y, z]: P, rows: number, paint: Paint) {
	for (let r = 0; r < rows; r++)
		for (let i = 0; i < 4; i++) b.at(x, y + r * 0.082, z, (r % 2) * (Math.PI / 2) + (hash(r, i) - 0.5) * 0.05, () => ingot(b, [(i - 1.5) * 0.132, 0, 0], 0.118, 0.08, 0.5, paint))
}

/** Un barile di doghe, coricato lungo `z` e centrato: due cerchi per parte e i fondi incassati. */
function keg(b: Builder) {
	const [half, staves] = [0.31, 14]
	const belly = (t: number) => 0.205 * (0.8 + 0.2 * Math.sin(Math.PI * t))
	b.at(0, 0, 0, 0, () => {
		for (let i = 0; i < staves; i++) {
			const tone = 0.82 + hash(i, 21) * 0.36
			b.loft([0, 0.25, 0.5, 0.75, 1].map(t => ({ y: (t * 2 - 1) * half, rx: belly(t), rz: belly(t), light: tone })), 1, { skin: 'plank', color: 0xffffff }, { upright: true, arc: [(i / staves) * TAU + 0.02, ((i + 1) / staves) * TAU - 0.02] })
		}
		b.lathe([0, 0, 0], [[belly(0) * 0.96, -half + 0.03], [belly(0.5) * 0.95, 0], [belly(1) * 0.96, half - 0.03]], 12, { skin: 'plank', color: 0x9a8468 })
		b.at(0, -half + 0.03, 0, 0, () => b.lathe([0, 0, 0], [[0.02, 0], [belly(0) * 0.96, 0.001]], 12, { skin: 'plank', color: 0x9a8468 }, false))
		for (const t of [0.05, 0.24, 0.7, 0.89]) b.lathe([0, (t * 2 - 1) * half, 0], [[belly(t) + 0.002, 0], [belly(t) + 0.01, 0.004], [belly(t + 0.06) + 0.01, 0.036], [belly(t + 0.06), 0.04]], 14, IRON, false)
	}, [Math.PI / 2, 0])
	b.lathe([0, belly(0.5) - 0.01, 0], [[0.022, 0], [0.018, 0.03]], 6, { skin: 'plank', color: 0xd8b884 })
}

/** Una pagnotta: gonfia, più cotta in cima e chiara nei tagli obliqui. Lunga `z`, con la base a zero. */
export function loaf(b: Builder, [x, y, z]: P, [w, h, d]: P, yaw: number, seed: number) {
	b.at(x, y, z, yaw, () => {
		const crust = [0xb8702e, 0xa86228, 0xc47e38][seed % 3]
		b.at(0, h * 0.42, 0, 0, () => b.loft([[-0.5, 0.12, 0.7], [-0.46, 0.5, 0.8], [-0.34, 0.84, 0.95], [-0.12, 1, 1], [0.12, 1, 1], [0.34, 0.84, 0.95], [0.46, 0.5, 0.8], [0.5, 0.12, 0.7]].map(([t, k, light]) => ({ y: t * d, rx: (w / 2) * k, rz: h * 0.52 * k, light })), 14, { skin: 'plaster', color: crust }, { top: true }), [Math.PI / 2, 0])
		// I tagli si aprono cuocendo: dentro la mollica resta chiara, con l'orlo sollevato.
		const cuts = d > w * 1.5 ? 4 : 3
		for (let i = 0; i < cuts; i++) {
			const at = ((i + 0.5) / cuts - 0.5) * d * 0.74
			const top = (k: number, t: number): P => {
				const [px, pz] = [k * w * 0.3, at + k * d * 0.09 + t]
				const fall = 1 - (pz / (d * 0.52)) ** 2 * 0.62 - (px / (w * 0.5)) ** 2 * 0.62
				return [px, h * 0.42 + h * 0.53 * Math.sqrt(Math.max(0.05, fall)), pz]
			}
			for (let k = 0; k < 4; k++) {
				const [a, c] = [-1 + k / 2, -0.5 + k / 2]
				const wide = (v: number) => d * 0.036 * Math.sqrt(Math.max(0, 1 - v * v)) + 0.0005
				b.leaf([top(a, -wide(a)), top(a, wide(a)), top(c, wide(c)), top(c, -wide(c))], [0, 1, 0], 'plaster', 0xf0d49c, [0, 0, 0, 0])
			}
			b.tube([top(-0.95, -d * 0.03), top(0, -d * 0.045), top(0.95, -d * 0.03)], t => 0.05 * w * Math.sin(Math.PI * (0.1 + t * 0.8)), 5, 6, { skin: 'plaster', color: 0xd89a50 })
		}
	})
}

/** Un pesce aperto e seccato al fumo: testa con l'occhio e la branchia, pinne e coda a forbice. Lungo `long` verso `z`, col muso avanti; coricato su un fianco, il dorso guarda `x`. */
export function fish(b: Builder, long: number, seed: number) {
	const [back, belly] = ([[0x8a6a3e, 0xd8b070], [0x7a7468, 0xc8c0a8], [0x94602c, 0xe0a858]] as const)[seed % 3]
	const [tall, thick] = [long * 0.13, long * 0.052]
	const body = [[-0.36, 0.2, 0.3], [-0.25, 0.42, 0.55], [-0.08, 0.84, 0.95], [0.1, 1, 1], [0.24, 0.92, 1], [0.34, 0.74, 0.86], [0.43, 0.46, 0.6], [0.49, 0.2, 0.28]]
	const wide = (t: number) => {
		const i = Math.max(1, body.findIndex(([at]) => at >= t))
		const [[a, p], [c, q]] = [body[i - 1], body[i]]
		return p + ((q - p) * (t - a)) / (c - a)
	}
	b.at(0, 0, 0, 0, () => {
		b.loft(body.map(([t, x, z]) => ({ y: t * long, rx: tall * x, rz: thick * z })), 12, { skin: 'hide', color: belly }, { top: true })
		// Il dorso scuro, a squame.
		b.loft(body.slice(0, 6).map(([t, x, z]) => ({ y: t * long, x: tall * x * 0.12, rx: tall * x * 0.92, rz: thick * z * 1.05 })), 8, { skin: 'hide', color: back }, { arc: [0.25, Math.PI - 0.25] })
	}, [Math.PI / 2, 0])
	const fin = (points: P[], color: number = back) => b.leaf(points, [0, 1, 0], 'hide', color, points.map(() => 0), points.map((_, i) => (i ? 1.1 : 0.75)))
	const l = long
	// Coda a due punte, pinna sul dorso, due sotto.
	fin([[0, 0.002, -0.33 * l], [tall * 1.15, 0.004, -0.56 * l], [tall * 0.18, 0.003, -0.46 * l], [-tall * 1.15, 0.004, -0.56 * l]])
	fin([[tall * 0.86, 0.003, 0.18 * l], [tall * 1.7, 0.004, 0.03 * l], [tall * 1.35, 0.004, -0.1 * l], [tall * 0.66, 0.003, -0.12 * l]])
	fin([[-tall * 0.88, 0.003, 0.14 * l], [-tall * 1.5, 0.004, 0.0], [-tall * 0.8, 0.003, 0.02 * l]])
	fin([[-tall * 0.5, 0.003, -0.16 * l], [-tall * 1.15, 0.004, -0.25 * l], [-tall * 0.4, 0.003, -0.24 * l]])
	for (const s of SIDES) {
		const side = (x: number, t: number, off = 1): P => [x, s * thick * wide(t) * Math.sqrt(Math.max(0, 1 - (x / (tall * wide(t))) ** 2)) * off, t * long]
		b.blob(side(tall * 0.2, 0.41, 1.02), [long * 0.02, long * 0.012, long * 0.02], 1, 0, 1, { skin: 'plain', color: 0xf0e6c8 })
		b.blob(side(tall * 0.2, 0.41, 1.32), [long * 0.011, long * 0.008, long * 0.011], 1, 0, 1, { skin: 'plain', color: 0x15100c })
		b.tube([side(tall * 0.6, 0.31, 1.03), side(tall * 0.1, 0.275, 1.05), side(-tall * 0.5, 0.32, 1.03)], () => long * 0.008, 4, 6, { skin: 'hide', color: 0x5a3a20 })
		b.tube([[0, s * thick * 0.18, 0.485 * l], side(-tall * 0.22, 0.43, 1.04)], () => long * 0.006, 4, 1, { skin: 'plain', color: 0x3a2214 })
	}
}

/** Una spiga: chicchi in fila su due lati, e le reste sottili che si aprono in punta. */
export function ear(b: Builder, from: P, to: P, r: number, color: Paint['color'], sway?: Paint['sway'], plain = false) {
	// Nei campi, dove ce ne sono a migliaia, la spiga è più semplice (`plain`); da vicino si vedono i chicchi.
	b.tube([from, to], t => r * (0.3 + 0.8 * Math.sin(Math.PI * (0.18 + t * 0.8))) * (plain ? 1 : 1 + 0.32 * Math.cos(t * 6 * Math.PI)), plain ? 3 : 4, plain ? 3 : 6, { skin: 'plain', color, sway, foot: 0.72 })
	const [dx, dy, dz] = [to[0] - from[0], to[1] - from[1], to[2] - from[2]]
	for (let k = 0; k < 4; k++) {
		const [s, c] = [Math.sin(k * 1.57 + from[0] * 40), Math.cos(k * 1.57 + from[0] * 40)]
		const at = (t: number, out: number): P => [from[0] + dx * t + s * out, from[1] + dy * t, from[2] + dz * t + c * out]
		const [low, up, tip] = [at(0.35, r * 0.6), at(0.5, r * 0.6), at(1.75, r * 2.6)]
		const bend = sway?.(to) ?? 0
		b.leaf([low, up, tip], [s, 0.8, c], 'plain', 0xf4dc98, [bend, bend, bend * 1.3], [0.85, 0.95, 1.15])
	}
}

/** Rubino, zaffiro, smeraldo, ametista, topazio e diamante. */
export const GEMS = [0xb81232, 0x1c4fb4, 0x0f8a4a, 0x7a34b0, 0xd88a1a, 0xdfeaf2]
/** Una gemma tagliata, posata sulla cintura: tavola piatta, corona e padiglione a faccette, ognuna con la sua luce, così brilla da qualunque lato. */
export function gem(b: Builder, [x, y, z]: P, size: number, color: number, cut: 'round' | 'cushion' | 'step' | 'drop' = 'round') {
	const n = cut === 'step' || cut === 'cushion' ? 8 : 12
	/** Il contorno visto da sopra. */
	const edge = (i: number, r: number, h: number, half = 0): P => {
		const a = ((i + half) / n) * TAU
		if (cut === 'step' || cut === 'cushion') {
			// Un rettangolo con gli angoli smussati.
			const [w, d, k] = cut === 'step' ? [0.72, 1, 0.3] : [0.9, 0.9, 0.42]
			const corner = ([[1, 1 - k], [1 - k, 1], [k - 1, 1], [-1, 1 - k], [-1, k - 1], [k - 1, -1], [1 - k, -1], [1, k - 1]] as const).map(([u, v]) => [u * w, v * d])
			const [[u0, v0], [u1, v1]] = [corner[((i % n) + n) % n], corner[(((i + 1) % n) + n) % n]]
			return [x + (u0 + (u1 - u0) * half) * r * size, y + h * size, z + (v0 + (v1 - v0) * half) * r * size]
		}
		const point = cut === 'drop' ? 1 + 0.55 * Math.max(0, Math.cos(a)) ** 3 : 1
		return [x + Math.sin(a) * r * size, y + h * size, z + Math.cos(a) * r * point * size]
	}
	const base = new Color(color)
	/** Una faccetta: la luce che rimbalza dentro la pietra ne accende alcune e ne lascia altre scure. */
	const facet = (points: P[], k: number) => {
		const glow = 0.45 + hash(k, color % 97, 5) ** 1.5 * 1.25
		const white = Math.max(0, glow - 1.35) * 0.5
		const [a, c, d] = points
		const middle = points.reduce((sum, p) => [sum[0] + p[0], sum[1] + p[1], sum[2] + p[2]], [0, 0, 0]).map(v => v / points.length)
		const normal = new Vector3(c[0] - a[0], c[1] - a[1], c[2] - a[2]).cross(new Vector3(d[0] - a[0], d[1] - a[1], d[2] - a[2]))
		const outward = normal.dot(new Vector3(middle[0] - x, middle[1] - y - size * 0.05, middle[2] - z)) >= 0
		b.poly(outward ? points : [...points].reverse(), { skin: 'gem', color: [base.r * glow + white, base.g * glow + white, base.b * glow + white] })
	}
	const table = Array.from({ length: n }, (_, i) => edge(i, 0.58, 0.4))
	facet([...table].reverse(), 1)
	for (let i = 0; i < n; i++) {
		const [t0, t1, g0, g1, star] = [edge(i, 0.58, 0.4), edge(i + 1, 0.58, 0.4), edge(i, 1, 0.05), edge(i + 1, 1, 0.05), edge(i, 0.83, 0.25, 0.5)]
		facet([t0, star, t1], i * 7 + 2)
		facet([t0, g0, star], i * 7 + 3)
		facet([t1, star, g1], i * 7 + 4)
		facet([g0, g1, star], i * 7 + 5)
		facet([g0, edge(i, 1, -0.03), edge(i + 1, 1, -0.03), g1], i * 7 + 6)
		const [p0, p1] = [edge(i, 0.52, -0.5), edge(i + 1, 0.52, -0.5)]
		facet([edge(i, 1, -0.03), p0, p1, edge(i + 1, 1, -0.03)], i * 7 + 7)
		facet([p0, [x, y - 0.86 * size, z], p1], i * 7 + 8)
	}
}

/** L'orlo della cesta: quanto è largo e quanto sta sopra l'origine. */
export const BRIM = { wide: 0.33, high: 0.125 }
/** Ciò che riempie una cesta è disegnato per una più fonda: qui scende fino al fondo di questa. */
const heap = (draw: (b: Builder) => void) => (b: Builder) => b.at(0, -0.12, 0, 0, () => draw(b))

/** I pezzi che si caricano. Le parti bianche prendono il colore di ciò che contengono. */
export const CARGO = {
	/** Una cesta di vimini larga e bassa, intrecciata davvero: un giro sopra e uno sotto a ogni stecca. */
	basket: (b: Builder) => {
		const [rows, ribs] = [5, 22]
		const at = (t: number) => 0.2 + 0.13 * Math.sin((t * Math.PI) / 2) ** 0.8
		const wicker = [0xb98d54, 0xa97c46, 0xc89e64]
		for (let r = 0; r < rows; r++)
			for (let i = 0; i < ribs; i++) {
				const out = (i + r) % 2 ? 0.012 : -0.008
				const [y0, y1] = [r, r + 1].map(k => -0.06 + (k / rows) * 0.18)
				const p = (k: number, y: number, t: number, push: number): P => [Math.sin((k / ribs) * TAU) * (at(t) + push), y, Math.cos((k / ribs) * TAU) * (at(t) + push)]
				const paint: Paint = { skin: 'bark', color: wicker[Math.floor(hash(i, r) * 3)], foot: (i + r) % 2 ? 0.95 : 0.6 }
				b.poly([p(i, y0, r / rows, -0.004), p(i + 0.5, y0, r / rows, out), p(i + 0.5, y1, (r + 1) / rows, out), p(i, y1, (r + 1) / rows, -0.004)], paint)
				b.poly([p(i + 0.5, y0, r / rows, out), p(i + 1, y0, r / rows, -0.004), p(i + 1, y1, (r + 1) / rows, -0.004), p(i + 0.5, y1, (r + 1) / rows, out)], paint)
			}
		// L'interno guarda in su, quindi va dal bordo al fondo; e una riga scura per ogni giro di vimini.
		b.lathe([0, -0.06, 0], [[at(1) - 0.02, 0.18], [at(0.5) - 0.02, 0.09], [0.195, 0.012], [0.004, 0.016]], 22, { skin: 'bark', color: 0x9c7748, foot: 1 }, false)
		for (let r = 1; r < rows; r++) b.lathe([0, -0.06 + (r / rows) * 0.18, 0], [[at(r / rows) - 0.017, 0.006], [at(r / rows) - 0.026, 0], [at(r / rows) - 0.017, -0.006]], 22, { skin: 'plain', color: 0x6a4a28 }, false)
		// L'orlo a treccia.
		for (const k of [0, 1]) b.tube(Array.from({ length: 13 }, (_, i): P => { const a = (i / 12) * TAU; const o = Math.cos(a * 9 + k * Math.PI) * 0.01; return [Math.sin(a) * (at(1) + o), BRIM.high + Math.sin(a * 9 + k * Math.PI) * 0.01, Math.cos(a) * (at(1) + o)] }), () => 0.018, 5, 36, { skin: 'bark', color: k ? 0xcaa062 : 0xb48850 })
	},
	/** Frutta delle isole: un ananas, un casco di banane, arance, mango e una noce di cocco. */
	fruit: heap(b => {
		// Un letto di foglie, così tra un frutto e l'altro non si vede il buio.
		for (let i = 0; i < 14; i++) {
			const a = (i / 14) * TAU
			const [s, c] = [Math.sin(a), Math.cos(a)]
			b.leaf([[0, 0.17, 0], [s * 0.2 - c * 0.06, 0.2, c * 0.2 + s * 0.06], [s * 0.345, 0.262 + (i % 3) * 0.012, c * 0.345], [s * 0.2 + c * 0.06, 0.2, c * 0.2 - s * 0.06]], [s * 0.3, 1, c * 0.3], 'plain', i % 2 ? 0x4c7a34 : 0x5f8f3e, [0, 0, 0, 0], [0.5, 0.9, 1.15, 0.9])
		}
		const orange = ([x, y, z]: P, seed: number) => {
			b.blob([x, y, z], [0.075, 0.07, 0.075], 3, 0.025, seed, { skin: 'flesh', color: seed % 2 ? 0xe67e1c : 0xee9428, foot: 0.62 })
			b.lathe([x + 0.008, y + 0.064, z + 0.008], [[0.015, 0], [0.011, 0.008], [0.004, 0.011]], 5, { skin: 'plain', color: 0x5a7030 })
		}
		for (const [i, p] of ([[0.19, 0.235, 0.13], [0.23, 0.235, -0.03], [0.06, 0.24, 0.25], [0.14, 0.33, 0.06], [-0.1, 0.235, 0.24]] as P[]).entries()) orange(p, i)
		// I mango: panciuti da un lato, verdi al picciolo e rossi dove hanno preso il sole.
		for (const [i, [x, y, z, yaw]] of ([[-0.23, 0.25, 0.1, 0.7], [-0.2, 0.25, -0.06, -0.4], [0.17, 0.25, -0.18, 1.9]] as const).entries())
			b.at(x, y, z, yaw, () => {
				b.loft([[-0.105, 0.02, 0.9], [-0.085, 0.045, 0.95], [-0.03, 0.068, 1], [0.03, 0.066, 1], [0.08, 0.044, 1], [0.105, 0.016, 1]].map(([y, r, light]) => ({ y, x: 0.012 * Math.sin(y * 20), rx: r, rz: r * 0.9, light })), 12, { skin: 'flesh', color: [0xd8a030, 0xc86a30, 0xb8a838][i] }, { top: true })
				b.loft([[-0.09, 0.041], [-0.03, 0.0695], [0.03, 0.0675], [0.075, 0.048]].map(([y, r]) => ({ y, x: 0.012 * Math.sin(y * 20), rx: r, rz: r * 0.91 })), 6, { skin: 'flesh', color: 0xc0402a }, { arc: [Math.PI - 1.1, Math.PI + 0.7] })
				b.tube([[0, 0.1, 0], [0.004, 0.125, 0]], () => 0.005, 4, 1, { skin: 'bark', color: 0x5f4a2a })
			}, [Math.PI / 2, 0.2])
		// La noce di cocco, pelosa, con i tre occhi.
		b.blob([-0.04, 0.26, -0.24], [0.098, 0.09, 0.094], 3, 0.06, 5, { skin: 'coat', color: 0x7a5232, foot: 0.6 })
		for (const [x, y] of [[-0.02, 0.012], [0.02, 0.012], [0, -0.02]]) b.blob([-0.04 + x, 0.29 + y, -0.158 - y * 0.5], [0.01, 0.01, 0.006], 0, 0, 1, { skin: 'plain', color: 0x2a1a10 })
		// L'ananas: scaglie a losanga in spirale, ognuna con la sua punta, e il ciuffo di foglie dure.
		b.at(-0.02, 0.3, -0.03, 0.4, () => {
			const at = (t: number) => 0.05 + 0.053 * Math.sin(Math.PI * (0.16 + t * 0.7)) ** 0.8
			b.loft([0, 0.12, 0.3, 0.5, 0.7, 0.88, 1].map((t, i) => ({ y: -0.03 + t * 0.25, rx: at(t) * (i % 6 ? 0.97 : 0.72), rz: at(t) * (i % 6 ? 0.97 : 0.72) })), 14, { skin: 'plain', color: 0x8a5a20 }, { top: true })
			const [rows, around] = [9, 11]
			for (let r = 0; r < rows; r++)
				for (let i = 0; i < around; i++) {
					const [t, a] = [(r + 0.5) / rows, ((i + (r % 2) / 2) / around) * TAU]
					const p = (da: number, dt: number, out: number): P => {
						const k = Math.max(0, Math.min(1, t + dt))
						return [Math.sin(a + da) * (at(k) + out), -0.03 + k * 0.25, Math.cos(a + da) * (at(k) + out)]
					}
					const [w, h] = [0.27, 0.1]
					const [tip, color] = [p(0, 0.02, 0.012), [0xd8a030, 0xc88c28, 0xe0b03c][(i + r * 2) % 3]]
					for (const [q, k, light] of [[p(-w, 0, 0), p(0, -h, 0), 0.8], [p(0, -h, 0), p(w, 0, 0), 0.9], [p(w, 0, 0), p(0, h, 0), 1.1], [p(0, h, 0), p(-w, 0, 0), 1]] as const) b.poly([q as P, k as P, tip], { skin: 'plain', color, foot: light })
					b.leaf([p(-0.05, 0.03, 0.008), p(0.05, 0.03, 0.008), p(0, 0.09, 0.019)], [Math.sin(a), 0.4, Math.cos(a)], 'plain', 0x6a4a20, [0, 0, 0])
				}
			for (let i = 0; i < 20; i++) {
				const [a, k] = [i * 2.4, i / 20]
				const [s, c] = [Math.sin(a), Math.cos(a)]
				const [r, out, up] = [0.034 * (1 - k * 0.8), 0.105 * (1 - k) + 0.012, 0.29 + k * 0.13]
				const at = (f: number): P => [s * (r + out * f * f), 0.21 + (up - 0.21) * f - f ** 3 * 0.03 * (1 - k), c * (r + out * f * f)]
				for (const [f, g, w, v] of [[0, 0.55, 0.013, 0.011], [0.55, 1, 0.011, 0.001]]) {
					const [p, q] = [at(f), at(g)]
					b.leaf([[p[0] - c * w, p[1], p[2] + s * w], [p[0] + c * w, p[1], p[2] - s * w], [q[0] + c * v, q[1], q[2] - s * v], [q[0] - c * v, q[1], q[2] + s * v]], [s, 0.5, c], 'plain', i % 3 ? 0x5c8a3e : 0x7a9e50, [0, 0, 0, 0], f ? [0.95, 0.95, 1.2, 1.2] : [0.6, 0.6, 0.95, 0.95])
				}
			}
		}, [0.42, 0.3])
		// Il casco di banane: spigoli smussati, curve tutte dallo stesso verso, punta e picciolo scuri.
		b.at(0.03, 0.315, 0.13, 0.55, () => {
			for (let i = 0; i < 6; i++) {
				const [k, row] = [((i % 3) - 1) * 0.052 + (i > 2 ? 0.024 : 0), i > 2 ? 0.034 : 0]
				const at: P[] = [[k * 0.3 - 0.13, 0.055 + row * 0.4, k * 0.5], [k * 0.3 - 0.08, 0.045 + row, k * 0.9], [0.02, 0.022 + row, k * 1.15], [0.1, 0.025 + row, k * 1.15], [0.155, 0.052 + row, k * 1.05]]
				b.tube(at, t => (t < 0.12 ? 0.011 + t * 0.09 : 0.0275 * Math.sin(Math.PI * Math.min(1, 0.32 + (t - 0.12) * 0.7)) ** 0.8), 6, 9, { skin: 'flesh', color: i % 2 ? 0xf0c42e : 0xe6b426, foot: 0.8 })
				const tip = at[4]
				b.blob([tip[0] + 0.003, tip[1] + 0.003, tip[2]], [0.011, 0.011, 0.01], 0, 0, 1, { skin: 'plain', color: 0x3c2c14 })
			}
			b.blob([-0.142, 0.064, 0], [0.026, 0.022, 0.03], 1, 0.1, 1, { skin: 'bark', color: 0x6a5a2a })
		})
	}),
	/** Cotone appena colto: batuffoli gonfi, con qualche guscio secco ancora attaccato. */
	bolls: heap(b => {
		for (let i = 0; i < 15; i++) {
			const [a, r] = [i * 2.4, 0.25 * Math.sqrt(i / 15)]
			const at: P = [Math.sin(a) * r, 0.33 - r * r * 1.6, Math.cos(a) * r]
			for (let k = 0; k < 3; k++) b.blob([at[0] + Math.sin(k * 2.1 + i) * 0.04, at[1] + (k % 2) * 0.02, at[2] + Math.cos(k * 2.1 + i) * 0.04], [0.062, 0.056, 0.062], 1, 0.35, i * 3 + k, { skin: 'cloth', color: k % 2 ? 0xe9e4d6 : 0xfbf8ef, foot: 0.72 })
			if (i % 3) continue
			const [s, c] = [Math.sin(a), Math.cos(a)]
			for (const q of [-0.6, 0, 0.6]) b.leaf([[at[0] + s * 0.05, at[1] - 0.03, at[2] + c * 0.05], [at[0] + Math.sin(a + q) * 0.09, at[1] + 0.02, at[2] + Math.cos(a + q) * 0.09], [at[0] + Math.sin(a + q) * 0.085, at[1] + 0.055, at[2] + Math.cos(a + q) * 0.085]], [s, 1, c], 'plain', 0x7a5636, [0, 0, 0], [0.7, 1, 1.1])
		}
	}),
	/** Gallette tonde e piatte, buttate alla rinfusa: bordo più cotto e i buchi della forchetta. */
	biscuits: heap(b => {
		for (let i = 0; i < 17; i++) {
			const [a, r] = [i * 2.4, 0.24 * Math.sqrt(i / 17)]
			const color = [0xd8a45a, 0xc98f46, 0xe2b36c][i % 3]
			b.at(Math.sin(a) * r, 0.27 - r * r * 1.4 + (i % 2) * 0.012, Math.cos(a) * r, a, () => {
				b.lathe([0, 0, 0], [[0.07, 0], [0.086, 0.01], [0.082, 0.028]], 12, { skin: 'plaster', color: 0xa8692e }, false)
				b.lathe([0, 0, 0], [[0.083, 0.028], [0.07, 0.036]], 12, { skin: 'plaster', color })
				for (let k = 0; k < 5; k++) b.box([k ? Math.sin(k * 1.57) * 0.035 : 0, 0.036, k ? Math.cos(k * 1.57) * 0.035 : 0], [0.01, 0.002, 0.01], { skin: 'plain', color: 0x6d431c })
			}, [0.2 + hash(i, 2) * 0.9, (hash(i, 3) - 0.5) * 0.8])
		}
	}),
	/** Minerale: sassi spaccati, a spigoli vivi. */
	rocks: heap(b => {
		for (let i = 0; i < 16; i++) {
			const [a, r, size] = [i * 2.4, 0.24 * Math.sqrt(i / 16), 0.075 + hash(i, 4) * 0.045]
			b.blob([Math.sin(a) * r, 0.27 - r * r * 1.5, Math.cos(a) * r], [size, size * 0.8, size * 0.9], 0, 0.45, i, { skin: i % 4 ? 'rock' : 'iron', color: [0xb08a72, 0x8f6a56, 0xa89a90, 0x6d5a52][i % 4], foot: 0.55 })
		}
	}),
	/** Pepite: bitorzolute, lucide, tra qualche scheggia di quarzo. */
	nuggets: heap(b => {
		for (let i = 0; i < 24; i++) {
			const [a, r, size] = [i * 2.4, 0.25 * Math.sqrt(i / 24), 0.045 + hash(i, 4) * 0.035]
			const quartz = i % 6 === 5
			b.blob([Math.sin(a) * r, 0.26 - r * r * 1.4 + hash(i, 6) * 0.02, Math.cos(a) * r], [size, size * 0.75, size * (0.8 + hash(i, 5) * 0.5)], quartz ? 0 : 1, quartz ? 0.3 : 0.5, i, quartz ? { skin: 'rock', color: 0xe8e2d8 } : { ...GOLD, foot: 0.6 })
		}
	}),
	/** Foglie secche raccolte dalla scopa. */
	litter: heap(b => {
		for (let i = 0; i < 34; i++) {
			const [a, r] = [i * 2.4, 0.27 * Math.sqrt(i / 34)]
			const [x, z, y] = [Math.sin(a) * r, Math.cos(a) * r, 0.3 - r * r * 1.5 + hash(i, 2) * 0.03]
			const turn = hash(i, 3) * TAU
			const [s, c] = [Math.sin(turn) * 0.09, Math.cos(turn) * 0.09]
			b.leaf([[x - s, y, z - c], [x + c * 0.45, y + 0.03, z - s * 0.45], [x + s, y + 0.02, z + c], [x - c * 0.45, y + 0.03, z + s * 0.45]], [hash(i, 7) - 0.5, 1, hash(i, 8) - 0.5], 'plain', [0xa8662c, 0xc08a34, 0x8a4f28][i % 3], [0, 0, 0, 0], [0.7, 1, 1.1, 0.9])
		}
	}),
	/** Un sacco pieno coricato lungo `z`: si affloscia ai capi, uno è legato con lo spago. */
	sack: (b: Builder) => {
		const o = (y: number, rx: number, rz: number, z: number, light = 1): Ring => ({ y, rx, rz, z, light })
		b.at(0, 0, 0, 0, () => {
			b.loft([o(-0.38, 0.09, 0.05, 0.07, 0.6), o(-0.34, 0.17, 0.1, 0.06, 0.85), o(-0.22, 0.2, 0.138, 0.025), o(-0.05, 0.205, 0.142, -0.005), o(0.12, 0.2, 0.138, 0), o(0.25, 0.165, 0.11, 0.035, 0.95), o(0.32, 0.085, 0.06, 0.06, 0.75), o(0.345, 0.05, 0.04, 0.066, 0.55), o(0.38, 0.075, 0.05, 0.068, 0.9), o(0.44, 0.115, 0.075, 0.075, 1.1)], 18, { skin: 'cloth', color: 0xffffff })
			b.lathe([0, 0.33, 0.066], [[0.058, 0], [0.064, 0.012], [0.058, 0.03]], 10, TWINE, false)
			for (let i = 0; i < 8; i++) b.beam([0.2, -0.26 + i * 0.065, -0.02], [0.202, -0.24 + i * 0.065, 0.02], 0.01, 0.01, { skin: 'plain', color: 0x8a7450 })
		}, [Math.PI / 2, 0])
	},
	/** Tre rotoli di stoffa tinta legati insieme, lunghi `z`. */
	bolts: (b: Builder) => {
		for (const [x, y, color] of [[-0.085, -0.05, 0x3f6fa8], [0.085, -0.05, 0xb93f4a], [0, 0.095, 0xefe6d2]] as const) {
			b.tube([[x, y, -0.48], [x, y, 0], [x, y, 0.48]], () => 0.086, 12, 2, { skin: 'cloth', color })
			for (const s of SIDES)
				for (const [i, r] of [0.084, 0.062, 0.042, 0.022].entries())
					b.poly(Array.from({ length: 10 }, (_, j): P => [x + s * Math.sin((j / 10) * TAU) * r, y + Math.cos((j / 10) * -TAU) * r, s * (0.481 + i * 0.002)]), i === 3 ? { skin: 'bark', color: PALE } : { skin: 'cloth', color, foot: i % 2 ? 0.55 : 1 })
			// Il lembo che resta libero.
			b.poly([[x + 0.03, y + 0.082, -0.47], [x + 0.03, y + 0.082, 0.47], [x + 0.088, y + 0.05, 0.47], [x + 0.088, y + 0.05, -0.47]], { skin: 'cloth', color })
		}
		for (const z of [-0.26, 0.26]) b.tube([[-0.175, -0.05, z], [-0.09, -0.145, z], [0.09, -0.145, z], [0.175, -0.05, z], [0.075, 0.15, z], [0, 0.188, z], [-0.075, 0.15, z], [-0.175, -0.05, z]], () => 0.011, 4, 21, TWINE)
		// La corda per portarli: va da una legatura all'altra lungo il fianco.
		b.tube([[0.176, -0.05, -0.26], [0.196, -0.042, -0.12], [0.2, -0.04, 0.08], [0.196, -0.04, 0.2], [0.176, -0.05, 0.26]], () => 0.011, 5, 12, TWINE)
	},
	keg,
	/** Un tronco solo, con la corteccia e il moncone di un ramo: sta in equilibrio su una spalla senza che niente resti per aria. */
	log: (b: Builder) => {
		const [r, long] = [0.115, 0.8]
		b.tube([[0, 0, -long], [0.015, 0.01, -long / 3], [-0.01, 0, long / 3], [0, 0, long]], t => r * (1 + Math.sin(t * 9 + 1) * 0.05), 14, 8, { skin: 'bark', color: 0x8a6a4a })
		for (const s of SIDES) rings(b, [0, 0, s * long], r * 1.02, s)
		b.tube([[0.03, r * 0.7, -0.42], [0.06, r * 1.55, -0.46]], () => 0.024, 6, 1, { skin: 'bark', color: 0x6e5238 })
	},
	planks: (b: Builder) => {
		for (let i = 0; i < 5; i++) b.box([(hash(i, 1) - 0.5) * 0.05, -0.1 + i * 0.046, (hash(i, 2) - 0.5) * 0.12], [0.24 + hash(i, 3) * 0.05, 0.036, 1.6], { skin: 'plank', color: [0xd2aa74, 0xc39a64, 0xdcb684][i % 3], foot: 0.85 }, 'z', true)
		for (const z of [-0.45, 0.45]) b.box([0, -0.108, z], [0.31, 0.245, 0.03], TWINE, 'x', true)
	},
	/** Un covone di grano: tanti gambi sottili stretti dalla legatura, che tornano ad aprirsi verso i piedi e verso le spighe. */
	sheaf: (b: Builder) => {
		// Dentro il fascio è pieno: un cuore di paglia, e fuori i gambi uno per uno.
		b.loft([[-0.44, 0.095, 0.5], [-0.3, 0.078, 0.7], [-0.1, 0.06, 0.8], [0.04, 0.062, 0.85], [0.2, 0.082, 0.75], [0.34, 0.1, 0.6]].map(([y, r, light]) => ({ y, rx: r, rz: r, light })), 12, { skin: 'plain', color: 0xb48a3a }, { folds: 0.08, waves: 12, top: true })
		// I gambi tagliati, visti dal piede.
		for (let i = 0; i < 26; i++) { const [a, r] = [i * 2.4, 0.092 * Math.sqrt((i + 0.4) / 26)]; b.blob([Math.sin(a) * r, -0.455 + hash(i, 9) * 0.02, Math.cos(a) * r], [0.0125, 0.012, 0.0125], 0, 0, i, { skin: 'plain', color: i % 2 ? 0xe8d08a : 0xd0ac58 }) }
		b.lathe([0, -0.445, 0], [[0.094, -0.002], [0.001, 0]], 12, { skin: 'plain', color: 0xa88440 }, false)
		const stalks = 58
		for (let i = 0; i < stalks; i++) {
			const inner = i < 14
			// Quelli in mezzo si vedono solo in cima, gli altri coprono tutto il giro.
			const [a, r] = [i * 2.39996, inner ? 0.05 * Math.sqrt(i / 14) : 0.062 + hash(i, 6) * 0.008]
			const at = (y: number, k: number, turn = 0): P => [Math.sin(a + turn) * r * k, y, Math.cos(a + turn) * r * k]
			const straw = { skin: 'plain', color: [0xd9b45a, 0xc49a44, 0xe2c26e, 0xcfa84e][i % 4] } as const
			const top = at(0.33 + hash(i, 3) * 0.11, 1.65 + hash(i, 2) * 0.35, (hash(i, 4) - 0.5) * 0.3)
			if (!inner) b.tube([at(-0.48 + hash(i, 1) * 0.04, 1.6 + hash(i, 5) * 0.12, (hash(i, 7) - 0.5) * 0.25), at(-0.22, 1.16), at(-0.055, 1), at(0.1, 1.12), top], () => 0.0085, 3, 5, { ...straw, foot: 0.7 })
			else b.tube([at(0.1, 1.1), top], () => 0.008, 3, 1, straw)
			ear(b, top, [top[0] * 1.3, top[1] + 0.15, top[2] * 1.3], 0.0185, [0xeac468, 0xdcb050, 0xe2ba5c][i % 3], undefined, i % 3 === 0)
		}
		// La legatura è di paglia ritorta: gira attorno a tutti i gambi e finisce in un nodo.
		for (const y of [-0.085, -0.055, -0.025]) b.tube(Array.from({ length: 13 }, (_, i): P => { const a = (i / 12) * TAU; return [Math.sin(a) * 0.083, y + Math.sin(a) * 0.006, Math.cos(a) * 0.083] }), t => 0.0145 + 0.002 * Math.sin(t * 70), 5, 24, { skin: 'bark', color: 0xa88448 })
		b.blob([0, -0.055, 0.096], [0.026, 0.03, 0.02], 1, 0.2, 1, { skin: 'bark', color: 0xb89050 })
		for (const s of SIDES) b.tube([[0, -0.055, 0.1], [s * 0.035, -0.09, 0.118], [s * 0.05, -0.15, 0.11]], t => 0.011 - t * 0.006, 4, 3, { skin: 'bark', color: 0xc09a58 })
	},
	/** Un fascio di canne da zucchero: fusti grossi a nodi, fitti tra due legature, e i ciuffi di foglie ancora verdi. */
	canes: (b: Builder) => {
		const canes = 17
		for (let i = 0; i < canes; i++) {
			const [a, r] = [i * 2.39996, 0.108 * Math.sqrt((i + 0.35) / canes)]
			const [s, c] = [Math.sin(a) * r, Math.cos(a) * r]
			const [low, high] = [-0.64 + hash(i, 1) * 0.07, 0.36 + hash(i, 2) * 0.1]
			// Tra le due corde i fusti stanno dritti, e si aprono solo oltre.
			const at = (y: number): P => { const k = 1 + Math.max(0, Math.abs(y + 0.07) - 0.3) * 0.55; return [s * k, y, c * k] }
			const green = [0x9aa64a, 0x8a8a3e, 0xa8964e, 0x94703e][i % 4]
			b.tube([at(low), at(-0.4), at(0.05), at(high)], () => 0.0275, 6, 4, { skin: 'plain', color: green, foot: 0.85 })
			// I nodi: un anello scuro, e sopra la cera chiara.
			for (let y = low + 0.1 + hash(i, 5) * 0.06; y < high; y += 0.15) b.lathe(at(y), [[0.028, -0.01], [0.0325, 0], [0.0285, 0.01]], 6, { skin: 'plain', color: 0x5f4a34 }, false)
			const foot = at(low)
			b.lathe([foot[0], foot[1] - 0.001, foot[2]], [[0.001, 0], [0.0265, 0.001]], 7, { skin: 'plain', color: 0xf0e8bc }, false)
			// Le foglie sono nastri: salgono dritte e poi ricadono.
			const top = at(high)
			for (let k = 0; k < 3; k++) {
				const t = a + k * 2.2
				const [x, z] = [Math.sin(t), Math.cos(t)]
				const [out, up] = [0.13 + hash(i, k + 8) * 0.1, 0.24 + hash(i, k + 11) * 0.12]
				const ribbon = (f: number): [P, number] => [[top[0] + x * out * f ** 1.6, top[1] - 0.03 + up * Math.sin(f * 2.1), top[2] + z * out * f ** 1.6], 0.018 * (1 - f ** 2) + 0.001]
				for (let j = 0; j < 4; j++) {
					const [[p, w], [q, v]] = [ribbon(j / 4), ribbon((j + 1) / 4)]
					b.leaf([[p[0] - z * w, p[1], p[2] + x * w], [p[0] + z * w, p[1], p[2] - x * w], [q[0] + z * v, q[1], q[2] - x * v], [q[0] - z * v, q[1], q[2] + x * v]], [x * 0.6, 1, z * 0.6], 'plain', [0x7fa440, 0x6c9438, 0x93b84c][(i + k) % 3], [0, 0, 0, 0], [0.7 + j * 0.12, 0.7 + j * 0.12, 0.82 + j * 0.12, 0.82 + j * 0.12])
				}
			}
		}
		for (const y of [-0.34, 0.2]) for (const k of [0, 1]) b.tube(Array.from({ length: 13 }, (_, i): P => { const a = (i / 12) * TAU; return [Math.sin(a) * 0.147, y + k * 0.024, Math.cos(a) * 0.147] }), t => 0.0125 + 0.002 * Math.sin(t * 80), 5, 24, TWINE)
	},
	/** Una cassa chiusa, legata con la corda: le cose rare viaggiano così. */
	crate: (b: Builder) => {
		b.at(0, -0.21, 0, 0, () => boxed(b, 0.5, 0.36, 0.4, true))
		for (const x of [-0.12, 0.12]) b.box([x, -0.215, 0], [0.022, 0.41, 0.445], TWINE, 'y', true)
	},
	/** Una cassetta aperta: pesci secchi in fila con la testa fuori, due pagnotte e una giara d'olio. */
	rations: (b: Builder) => {
		b.at(0, -0.21, 0, 0, () => boxed(b, 0.52, 0.27, 0.42, false))
		// Sul fondo la paglia tiene fermo tutto.
		b.box([0, -0.18, 0], [0.45, 0.13, 0.35], { skin: 'plaster', color: 0xc8a45c })
		for (let i = 0; i < 26; i++) {
			const [x, z, a] = [(hash(i, 1) - 0.5) * 0.4, (hash(i, 2) - 0.5) * 0.3, hash(i, 3) * TAU]
			b.beam([x - Math.sin(a) * 0.05, -0.045, z - Math.cos(a) * 0.05], [x + Math.sin(a) * 0.05, -0.035 + hash(i, 4) * 0.02, z + Math.cos(a) * 0.05], 0.006, 0.006, { skin: 'plain', color: i % 2 ? 0xe0c070 : 0xb89048 })
		}
		for (let i = 0; i < 4; i++) b.at(-0.185 + i * 0.062, 0.05 + (i % 2) * 0.012, 0.03, (i - 1.5) * 0.05, () => fish(b, 0.4, i), [-0.3, -1.05])
		loaf(b, [0.15, -0.02, 0.09], [0.13, 0.115, 0.21], 1.45, 0)
		loaf(b, [0.16, -0.03, -0.02], [0.11, 0.1, 0.19], 1.7, 1)
		// La giara: pancia tonda, collo stretto, due anse e il tappo di sughero.
		const clay: Paint = { skin: 'plaster', color: 0xb8623a, foot: 0.75 }
		b.lathe([0.15, -0.06, -0.12], [[0.045, 0], [0.068, 0.05], [0.074, 0.1], [0.058, 0.155], [0.03, 0.185], [0.028, 0.21], [0.038, 0.222], [0.036, 0.232]], 16, clay)
		b.lathe([0.15, 0.165, -0.12], [[0.024, 0], [0.022, 0.024]], 8, { skin: 'bark', color: 0xc8a070 })
		for (const s of SIDES) b.tube([[0.15 + s * 0.03, 0.145, -0.12], [0.15 + s * 0.068, 0.135, -0.12], [0.15 + s * 0.064, 0.075, -0.12]], () => 0.008, 5, 6, clay)
	},
	/** Lingotti di ferro grezzi su un'asse, legati. */
	ingots: (b: Builder) => stacked(b, { skin: 'iron', color: 0x9aa2a8 }),
	bullion: (b: Builder) => stacked(b, GOLD),
	/** La canna di un cannoncino, da avvitare sul parapetto. */
	gunbarrel: (b: Builder) => {
		b.at(0, 0, -0.42, 0, () => {
			const at = (r: number, t: number): [number, number] => [r * 0.42, t * 0.92]
			b.lathe([0, 0, 0], [at(0.02, -0.12), at(0.085, -0.075), at(0.06, -0.04), at(0.2, -0.015), at(0.275, 0.02), at(0.246, 0.2), at(0.27, 0.22), at(0.228, 0.25), at(0.208, 0.44), at(0.232, 0.46), at(0.196, 0.49), at(0.162, 0.86), at(0.212, 0.955), at(0.19, 1), at(0.11, 1), at(0.1, 0.93)], 16, IRON, false)
			b.lathe([0, 0, 0], [[0.01, 0.85], [0.044, 0.852]], 10, { skin: 'plain', color: 0x0e0d0d })
			b.beam([-0.17, 0.4, 0], [0.17, 0.4, 0], 0.055, 0.055, IRON)
		}, [Math.PI / 2, 0])
	},
	/** Uno scrigno aperto: gemme, collane e monete. Il coperchio ruota sul cardine di dietro, e davanti mostra la fodera. */
	chest: (b: Builder) => {
		const wood: Paint = { skin: 'plank', color: 0x7a4428, foot: 0.75 }
		const brass: Paint = { skin: 'iron', color: 0xa88440 }
		const lining: Paint = { skin: 'cloth', color: 0x7a2430 }
		b.box([0, -0.18, 0], [0.42, 0.22, 0.3], wood, 'x', true)
		for (const x of [-0.19, 0, 0.19]) b.box([x, -0.185, 0], [0.035, 0.227, 0.31], brass, 'y', true)
		b.box([0, -0.03, 0.156], [0.075, 0.075, 0.014], brass, 'y', true)
		b.box([0, -0.012, 0.164], [0.012, 0.03, 0.004], { skin: 'plain', color: 0x17110c })
		b.box([0, 0.03, 0], [0.38, 0.013, 0.26], lining)
		b.at(0, 0.043, -0.15, 0, () => {
			// Chiuso, il coperchio starebbe disteso in avanti: una volta bassa, da un capo all'altro.
			const n = 9
			const arc = (i: number, r: number): [number, number] => [0.15 - Math.cos((i / n) * Math.PI) * 0.15 * r, Math.sin((i / n) * Math.PI) * 0.075 * r + 0.006]
			const shell = (x0: number, x1: number, r: number, paint: Paint, inside = false) => {
				for (let i = 0; i < n; i++) {
					const [[z0, y0], [z1, y1]] = [arc(i, r), arc(i + 1, r)]
					const face: P[] = [[x0, y0, z0], [x1, y0, z0], [x1, y1, z1], [x0, y1, z1]]
					b.poly(inside ? face : face.reverse(), paint, [1, 0, 0])
				}
			}
			shell(-0.21, 0.21, 1, wood)
			shell(-0.195, 0.195, 0.88, lining, true)
			for (const x of [-0.19, 0, 0.19]) shell(x - 0.018, x + 0.018, 1.035, brass)
			for (const s of SIDES) {
				const cap = (r: number, x: number) => Array.from({ length: n + 1 }, (_, i): P => { const [z, y] = arc(i, r); return [x, y, z] })
				b.poly(s > 0 ? cap(1, 0.21) : cap(1, -0.21).reverse(), wood, [0, 0, 1])
				b.poly(s > 0 ? cap(0.88, 0.195).reverse() : cap(0.88, -0.195), lining, [0, 0, 1])
				// Il bordo su cui si chiude, e i cardini.
				b.box([s * 0.2025, 0, 0.15], [0.015, 0.007, 0.3], wood, 'z', true)
				b.tube([[s * 0.12 - 0.025, 0, 0], [s * 0.12 + 0.025, 0, 0]], () => 0.012, 7, 1, brass)
			}
			for (const z of [0.009, 0.291]) b.box([0, 0, z], [0.42, 0.007, 0.018], wood, 'x', true)
		}, [-1.62, 0])
		for (let i = 0; i < 30; i++) {
			const [x, z] = [(hash(i, 1) - 0.5) * 0.33, (hash(i, 2) - 0.5) * 0.21]
			const y = 0.05 + (0.05 - x * x * 1.2 - z * z * 1.6)
			if (i % 3) b.at(x, y, z, i, () => b.lathe([0, 0, 0], [[0.026, 0], [0.026, 0.007]], 10, { skin: 'iron', color: 0xe0aa3c }), [hash(i, 4) * 0.9, hash(i, 5) * 0.6])
			else b.at(x, y + 0.004, z, i * 1.3, () => gem(b, [0, 0, 0], 0.034, GEMS[(i / 3) % GEMS.length], i % 2 ? 'cushion' : 'round'), [hash(i, 6) * 0.5 - 0.25, hash(i, 7) * 0.5 - 0.25])
		}
		// Un filo di perle che scende sul davanti.
		const string: P[] = [[-0.15, 0.085, 0.02], [-0.165, 0.07, 0.13], [-0.13, -0.03, 0.17], [-0.085, -0.045, 0.17], [-0.05, 0.065, 0.14], [-0.02, 0.1, 0.02]]
		const along = path(string)
		for (let i = 0; i < 26; i++) b.blob(along(i / 25), [0.0105, 0.0105, 0.0105], 1, 0, 1, { skin: 'flesh', color: 0xf4ece0 })
	},
}

function stacked(b: Builder, paint: Paint) {
	for (const z of [-0.115, 0, 0.115]) b.box([0, -0.2, z], [0.5, 0.05, 0.112], BOARD, 'x', true)
	for (let row = 0; row < 3; row++)
		for (let i = 0; i < 4 - row; i++) ingot(b, [(i - (3 - row) / 2) * 0.125, -0.15 + row * 0.082, (hash(row, i) - 0.5) * 0.03], 0.118, 0.08, 0.36, paint)
	for (const z of SIDES) b.tube([[-0.262, -0.15, z * 0.09], [-0.2, -0.06, z * 0.09], [-0.08, 0.1, z * 0.09], [0.08, 0.1, z * 0.09], [0.2, -0.06, z * 0.09], [0.262, -0.15, z * 0.09]], () => 0.009, 4, 12, TWINE)
}
