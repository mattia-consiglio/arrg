import type { Builder, Paint, Ring } from './builder'
import type { P } from './sculpt'
import { hash } from './voxel'

/** Le merci come si vedono a mano, sui carretti e davanti alle botteghe: ognuna si riconosce per com'è fatta, non per il colore. */

const TAU = Math.PI * 2
const SIDES = [-1, 1]
const BOARD: Paint = { skin: 'plank', color: 0xb58a5a }
const IRON: Paint = { skin: 'iron', color: 0x55575c }
const TWINE: Paint = { skin: 'bark', color: 0xc8a870 }
export const GOLD: Paint = { skin: 'copper', color: 0xf0b63a }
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
	b.box([0, 0.02, 0], [w - thick * 2.2, h - 0.05, d - thick * 2.2], { skin: 'plain', color: 0x1c130c })
	if (!lid) return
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
		for (let i = 0; i < 4; i++) b.at(x, y + r * 0.185, z, (r % 2) * (Math.PI / 2) + (hash(r, i) - 0.5) * 0.05, () => ingot(b, [(i - 1.5) * 0.29, 0, 0], 0.25, 0.18, 1.1, paint))
}

/** Un barile di doghe, coricato lungo `z` e centrato: due cerchi per parte e i fondi incassati. */
function keg(b: Builder) {
	const [half, staves] = [0.31, 14]
	const belly = (t: number) => 0.205 * (0.8 + 0.2 * Math.sin(Math.PI * t))
	b.at(0, 0, 0, 0, () => {
		for (let i = 0; i < staves; i++) {
			const tone = 0.82 + hash(i, 21) * 0.36
			b.loft([0, 0.25, 0.5, 0.75, 1].map(t => ({ y: (t * 2 - 1) * half, rx: belly(t), rz: belly(t), light: tone })), 1, { skin: 'plank', color: 0xffffff }, { arc: [(i / staves) * TAU + 0.02, ((i + 1) / staves) * TAU - 0.02] })
		}
		b.lathe([0, 0, 0], [[belly(0) * 0.96, -half + 0.03], [belly(0.5) * 0.95, 0], [belly(1) * 0.96, half - 0.03]], 12, { skin: 'plank', color: 0x9a8468 })
		b.at(0, -half + 0.03, 0, 0, () => b.lathe([0, 0, 0], [[0.02, 0], [belly(0) * 0.96, 0.001]], 12, { skin: 'plank', color: 0x9a8468 }, false))
		for (const t of [0.05, 0.24, 0.7, 0.89]) b.lathe([0, (t * 2 - 1) * half, 0], [[belly(t) + 0.002, 0], [belly(t) + 0.01, 0.004], [belly(t + 0.06) + 0.01, 0.036], [belly(t + 0.06), 0.04]], 14, IRON, false)
	}, [Math.PI / 2, 0])
	b.lathe([0, belly(0.5) - 0.01, 0], [[0.022, 0], [0.018, 0.03]], 6, { skin: 'plank', color: 0xd8b884 })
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

/** I pezzi che si caricano. Le parti bianche prendono il colore di ciò che contengono. */
export const CARGO = {
	/** Una cesta di vimini, intrecciata davvero: un giro sopra e uno sotto a ogni stecca. */
	basket: (b: Builder) => {
		const [rows, ribs] = [7, 20]
		const at = (t: number) => 0.2 + 0.15 * Math.sin((t * Math.PI) / 2.2) ** 0.9
		const wicker = [0xb98d54, 0xa97c46, 0xc89e64]
		for (let r = 0; r < rows; r++)
			for (let i = 0; i < ribs; i++) {
				const out = (i + r) % 2 ? 0.012 : -0.008
				const [y0, y1] = [r, r + 1].map(k => -0.06 + (k / rows) * 0.3)
				const p = (k: number, y: number, t: number, push: number): P => [Math.sin((k / ribs) * TAU) * (at(t) + push), y, Math.cos((k / ribs) * TAU) * (at(t) + push)]
				const paint: Paint = { skin: 'bark', color: wicker[Math.floor(hash(i, r) * 3)], foot: (i + r) % 2 ? 0.95 : 0.6 }
				b.poly([p(i, y0, r / rows, -0.004), p(i + 0.5, y0, r / rows, out), p(i + 0.5, y1, (r + 1) / rows, out), p(i, y1, (r + 1) / rows, -0.004)], paint)
				b.poly([p(i + 0.5, y0, r / rows, out), p(i + 1, y0, r / rows, -0.004), p(i + 1, y1, (r + 1) / rows, -0.004), p(i + 0.5, y1, (r + 1) / rows, out)], paint)
			}
		b.lathe([0, -0.06, 0], [[0.2, 0], [0.195, 0.01], [at(0.5) - 0.02, 0.15], [at(1) - 0.02, 0.3]], 14, { skin: 'bark', color: 0x6e4f2c, foot: 0.5 }, false)
		// L'orlo a treccia.
		for (const k of [0, 1]) b.tube(Array.from({ length: 13 }, (_, i): P => { const a = (i / 12) * TAU; const o = Math.cos(a * 9 + k * Math.PI) * 0.01; return [Math.sin(a) * (at(1) + o), 0.245 + Math.sin(a * 9 + k * Math.PI) * 0.01, Math.cos(a) * (at(1) + o)] }), () => 0.018, 5, 36, { skin: 'bark', color: k ? 0xcaa062 : 0xb48850 })
	},
	/** Frutta delle isole: un ananas, un casco di banane, arance e mango. */
	fruit: (b: Builder) => {
		for (let i = 0; i < 9; i++) {
			const [a, r] = [i * 2.4 + 0.6, 0.1 + 0.15 * Math.sqrt(i / 9)]
			const mango = i % 3 === 1
			b.blob([Math.sin(a) * r, 0.2 + 0.05 * (1 - i / 9), Math.cos(a) * r], mango ? [0.07, 0.06, 0.09] : [0.075, 0.072, 0.075], 2, 0.04, i, { skin: 'flesh', color: mango ? [0xc8502e, 0xb8a03a][i % 2] : 0xe8892a, foot: 0.65 })
		}
		b.at(-0.08, 0.27, -0.1, 0.4, () => {
			b.loft([[-0.02, 0.05], [0.02, 0.085], [0.09, 0.1], [0.17, 0.088], [0.23, 0.05]].map(([y, r]) => ({ y, rx: r, rz: r })), 14, { skin: 'plain', color: 0xc08a2c }, { top: true })
			// Le squame, a spirale, e il ciuffo.
			for (let i = 0; i < 34; i++) {
				const [t, a] = [i / 34, i * 2.4]
				const r = 0.052 + 0.05 * Math.sin(Math.PI * (0.12 + t * 0.78))
				b.blob([Math.sin(a) * r, 0.0 + t * 0.215, Math.cos(a) * r], [0.017, 0.014, 0.017], 0, 0, i, { skin: 'plain', color: i % 3 ? 0xd9a23c : 0x9c7a2a })
			}
			for (let i = 0; i < 11; i++) {
				const [a, out, up] = [i * 2.4, 0.03 + (i % 4) * 0.028, 0.42 - (i % 4) * 0.035]
				const [s, c] = [Math.sin(a), Math.cos(a)]
				b.leaf([[s * 0.01 - c * 0.018, 0.22, c * 0.01 + s * 0.018], [s * 0.01 + c * 0.018, 0.22, c * 0.01 - s * 0.018], [s * out, up, c * out]], [s, 0.4, c], 'plain', i % 2 ? 0x5a8a3a : 0x47752f, [0, 0, 0], [0.7, 0.7, 1.15])
			}
		}, [0.5, 0.35])
		for (let i = 0; i < 5; i++) {
			const s = (i - 2) * 0.045
			b.tube([[0.1 + s * 0.6, 0.3, 0.02], [0.11 + s, 0.36 - Math.abs(s) * 0.2, 0.14], [0.1 + s * 1.3, 0.29, 0.26], [0.09 + s * 1.35, 0.27, 0.285]], t => 0.008 + 0.026 * Math.sin(Math.PI * Math.min(1, 0.12 + t * 0.92)) ** 0.7, 6, 6, { skin: 'flesh', color: i % 2 ? 0xf0c83a : 0xe4b930, foot: 0.85 })
		}
		b.blob([0.1, 0.3, 0.01], [0.03, 0.022, 0.025], 1, 0, 1, { skin: 'bark', color: 0x5f5a2a })
	},
	/** Cotone appena colto: batuffoli gonfi, con qualche guscio secco ancora attaccato. */
	bolls: (b: Builder) => {
		for (let i = 0; i < 15; i++) {
			const [a, r] = [i * 2.4, 0.25 * Math.sqrt(i / 15)]
			const at: P = [Math.sin(a) * r, 0.33 - r * r * 1.6, Math.cos(a) * r]
			for (let k = 0; k < 3; k++) b.blob([at[0] + Math.sin(k * 2.1 + i) * 0.04, at[1] + (k % 2) * 0.02, at[2] + Math.cos(k * 2.1 + i) * 0.04], [0.062, 0.056, 0.062], 1, 0.35, i * 3 + k, { skin: 'cloth', color: k % 2 ? 0xe9e4d6 : 0xfbf8ef, foot: 0.72 })
			if (i % 3) continue
			const [s, c] = [Math.sin(a), Math.cos(a)]
			for (const q of [-0.6, 0, 0.6]) b.leaf([[at[0] + s * 0.05, at[1] - 0.03, at[2] + c * 0.05], [at[0] + Math.sin(a + q) * 0.09, at[1] + 0.02, at[2] + Math.cos(a + q) * 0.09], [at[0] + Math.sin(a + q) * 0.085, at[1] + 0.055, at[2] + Math.cos(a + q) * 0.085]], [s, 1, c], 'plain', 0x7a5636, [0, 0, 0], [0.7, 1, 1.1])
		}
	},
	/** Gallette tonde e piatte, buttate alla rinfusa: bordo più cotto e i buchi della forchetta. */
	biscuits: (b: Builder) => {
		for (let i = 0; i < 17; i++) {
			const [a, r] = [i * 2.4, 0.24 * Math.sqrt(i / 17)]
			const color = [0xd8a45a, 0xc98f46, 0xe2b36c][i % 3]
			b.at(Math.sin(a) * r, 0.27 - r * r * 1.4 + (i % 2) * 0.012, Math.cos(a) * r, a, () => {
				b.lathe([0, 0, 0], [[0.07, 0], [0.086, 0.01], [0.082, 0.028]], 12, { skin: 'plaster', color: 0xa8692e }, false)
				b.lathe([0, 0, 0], [[0.083, 0.028], [0.07, 0.036]], 12, { skin: 'plaster', color })
				for (let k = 0; k < 5; k++) b.box([k ? Math.sin(k * 1.57) * 0.035 : 0, 0.036, k ? Math.cos(k * 1.57) * 0.035 : 0], [0.01, 0.002, 0.01], { skin: 'plain', color: 0x6d431c })
			}, [0.2 + hash(i, 2) * 0.9, (hash(i, 3) - 0.5) * 0.8])
		}
	},
	/** Minerale: sassi spaccati, a spigoli vivi. */
	rocks: (b: Builder) => {
		for (let i = 0; i < 16; i++) {
			const [a, r, size] = [i * 2.4, 0.24 * Math.sqrt(i / 16), 0.075 + hash(i, 4) * 0.045]
			b.blob([Math.sin(a) * r, 0.27 - r * r * 1.5, Math.cos(a) * r], [size, size * 0.8, size * 0.9], 0, 0.45, i, { skin: i % 4 ? 'rock' : 'iron', color: [0xb08a72, 0x8f6a56, 0xa89a90, 0x6d5a52][i % 4], foot: 0.55 })
		}
	},
	/** Pepite: bitorzolute, lucide, tra qualche scheggia di quarzo. */
	nuggets: (b: Builder) => {
		for (let i = 0; i < 24; i++) {
			const [a, r, size] = [i * 2.4, 0.25 * Math.sqrt(i / 24), 0.045 + hash(i, 4) * 0.035]
			const quartz = i % 6 === 5
			b.blob([Math.sin(a) * r, 0.26 - r * r * 1.4 + hash(i, 6) * 0.02, Math.cos(a) * r], [size, size * 0.75, size * (0.8 + hash(i, 5) * 0.5)], quartz ? 0 : 1, quartz ? 0.3 : 0.5, i, quartz ? { skin: 'rock', color: 0xe8e2d8 } : { ...GOLD, foot: 0.6 })
		}
	},
	/** Foglie secche raccolte dalla scopa. */
	litter: (b: Builder) => {
		for (let i = 0; i < 34; i++) {
			const [a, r] = [i * 2.4, 0.27 * Math.sqrt(i / 34)]
			const [x, z, y] = [Math.sin(a) * r, Math.cos(a) * r, 0.3 - r * r * 1.5 + hash(i, 2) * 0.03]
			const turn = hash(i, 3) * TAU
			const [s, c] = [Math.sin(turn) * 0.09, Math.cos(turn) * 0.09]
			b.leaf([[x - s, y, z - c], [x + c * 0.45, y + 0.03, z - s * 0.45], [x + s, y + 0.02, z + c], [x - c * 0.45, y + 0.03, z + s * 0.45]], [hash(i, 7) - 0.5, 1, hash(i, 8) - 0.5], 'plain', [0xa8662c, 0xc08a34, 0x8a4f28][i % 3], [0, 0, 0, 0], [0.7, 1, 1.1, 0.9])
		}
	},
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
	},
	keg,
	/** Due tronchetti, uno più grosso. */
	log: (b: Builder) => {
		for (const [x, y, r, long, seed] of [[0, 0, 0.115, 0.8, 1], [0.13, 0.12, 0.07, 0.7, 2]] as const) {
			b.tube([[x, y, -long], [x + 0.015, y + 0.01, -long / 3], [x - 0.01, y, long / 3], [x, y, long]], t => r * (1 + Math.sin(t * 9 + seed) * 0.05), 10, 6, { skin: 'bark', color: seed > 1 ? 0x7a5c3e : 0x8a6a4a })
			for (const s of SIDES) rings(b, [x, y, s * long], r * 1.02, s)
			b.tube([[x + r * 0.7, y, long * 0.2], [x + r * 1.5, y + 0.04, long * 0.25]], () => 0.022, 5, 1, { skin: 'bark', color: 0x6e5238 })
		}
	},
	planks: (b: Builder) => {
		for (let i = 0; i < 5; i++) b.box([(hash(i, 1) - 0.5) * 0.05, -0.1 + i * 0.046, (hash(i, 2) - 0.5) * 0.12], [0.24 + hash(i, 3) * 0.05, 0.036, 1.6], { skin: 'plank', color: [0xd2aa74, 0xc39a64, 0xdcb684][i % 3], foot: 0.85 }, 'z', true)
		for (const z of [-0.45, 0.45]) b.box([0, -0.108, z], [0.31, 0.245, 0.03], TWINE, 'x', true)
	},
	/** Un covone di grano: gambi sottili stretti in mezzo e le spighe che ricadono. */
	sheaf: (b: Builder) => {
		for (let i = 0; i < 30; i++) {
			const [a, r] = [i * 2.4, 0.085 * Math.sqrt((i + 0.5) / 30)]
			const [s, c] = [Math.sin(a), Math.cos(a)]
			const [low, up] = [1.4 + hash(i, 1) * 0.6, 1.5 + hash(i, 2) * 0.8]
			const top: P = [s * r * up * 1.35, 0.34 + hash(i, 3) * 0.1, c * r * up * 1.35]
			b.tube([[s * r * low, -0.48, c * r * low], [s * r, -0.05, c * r], top], () => 0.009, 3, 3, { skin: 'plain', color: [0xd9b45a, 0xc9a048, 0xe2c26e][i % 3], foot: 0.65 })
			ear(b, top, [top[0] * 1.35 + s * 0.03, top[1] + 0.16 - r * 0.4, top[2] * 1.35 + c * 0.03], 0.017, i % 2 ? 0xeac468 : 0xdcb050)
		}
		b.lathe([0, -0.09, 0], [[0.098, 0], [0.108, 0.02], [0.108, 0.05], [0.098, 0.07]], 12, { skin: 'bark', color: 0x9a7a40 }, false)
	},
	/** Un fascio di canne da zucchero: fusti grossi a nodi, e il ciuffo di foglie ancora verde. */
	canes: (b: Builder) => {
		for (let i = 0; i < 10; i++) {
			const [a, r] = [i * 2.4, 0.115 * Math.sqrt((i + 0.3) / 10)]
			const [s, c] = [Math.sin(a) * r, Math.cos(a) * r]
			const [low, high] = [-0.62 + hash(i, 1) * 0.08, 0.4 + hash(i, 2) * 0.12]
			const at = (y: number): P => [s * (1 + Math.abs(y) * 0.3), y, c * (1 + Math.abs(y) * 0.3)]
			b.tube([at(low), at(0), at(high)], () => 0.031, 6, 2, { skin: 'plain', color: [0x9aa64a, 0x8a8a3e, 0xa8964e][i % 3], foot: 0.85 })
			for (let y = low + 0.13; y < high; y += 0.17) b.lathe(at(y), [[0.032, -0.008], [0.037, 0], [0.032, 0.008]], 6, { skin: 'plain', color: 0x5f4a34 }, false)
			b.blob(at(low), [0.03, 0.004, 0.03], 0, 0, 1, { skin: 'plain', color: 0xe8dfae })
			const top = at(high)
			for (let k = 0; k < 2; k++) {
				const t = a + k * 2.6
				const [x, z] = [Math.sin(t), Math.cos(t)]
				const mid: P = [top[0] + x * 0.09, top[1] + 0.2, top[2] + z * 0.09]
				b.leaf([[top[0] - z * 0.016, top[1], top[2] + x * 0.016], [top[0] + z * 0.016, top[1], top[2] - x * 0.016], [mid[0] + z * 0.018, mid[1], mid[2] - x * 0.018], [mid[0] - z * 0.018, mid[1], mid[2] + x * 0.018]], [x, 0.5, z], 'plain', 0x7fa440, [0, 0, 0, 0], [0.7, 0.7, 1, 1])
				b.leaf([[mid[0] - z * 0.018, mid[1], mid[2] + x * 0.018], [mid[0] + z * 0.018, mid[1], mid[2] - x * 0.018], [mid[0] + x * 0.2, mid[1] + 0.03, mid[2] + z * 0.2]], [x * 0.3, 1, z * 0.3], 'plain', 0x93b84c, [0, 0, 0], [0.9, 0.9, 1.15])
			}
		}
		for (const y of [-0.34, 0.2]) b.lathe([0, y, 0], [[0.142, 0], [0.15, 0.015], [0.142, 0.04]], 12, TWINE, false)
	},
	/** Una cassa chiusa, legata con la corda: le cose rare viaggiano così. */
	crate: (b: Builder) => {
		b.at(0, -0.21, 0, 0, () => boxed(b, 0.5, 0.36, 0.4, true))
		for (const x of [-0.12, 0.12]) b.box([x, -0.215, 0], [0.022, 0.41, 0.445], TWINE, 'y', true)
	},
	/** Una cassetta aperta: pesce secco, un prosciutto e una pagnotta. */
	rations: (b: Builder) => {
		b.at(0, -0.21, 0, 0, () => boxed(b, 0.52, 0.27, 0.42, false))
		for (let i = 0; i < 4; i++)
			b.at(-0.17 + i * 0.075, 0.07, 0.03, 0.12 * (i - 1.5), () => {
				b.loft([{ y: -0.15, rx: 0.02, rz: 0.012 }, { y: -0.08, rx: 0.045, rz: 0.022 }, { y: 0.03, rx: 0.05, rz: 0.026 }, { y: 0.1, rx: 0.03, rz: 0.018 }, { y: 0.13, rx: 0.012, rz: 0.008 }], 8, { skin: 'hide', color: i % 2 ? 0xc9a878 : 0xb4a894 })
				b.poly([[0, 0.12, 0.004], [0.05, 0.19, 0.004], [0, 0.17, 0.004], [-0.05, 0.19, 0.004]], { skin: 'hide', color: 0x8f7a5c })
			}, [Math.PI / 2 - 0.25, 0])
		b.at(0.16, 0.08, -0.05, 0.5, () => {
			b.loft([{ y: -0.12, rx: 0.05, rz: 0.045 }, { y: -0.05, rx: 0.085, rz: 0.075 }, { y: 0.04, rx: 0.07, rz: 0.062 }, { y: 0.1, rx: 0.028, rz: 0.028 }, { y: 0.12, rx: 0.018, rz: 0.018 }], 12, { skin: 'flesh', color: 0x9a4a30 })
			b.tube([[0, 0.11, 0], [0, 0.19, 0]], () => 0.013, 6, 1, { skin: 'plain', color: 0xece2cc })
		}, [1.2, 0.3])
		b.blob([0.14, 0.09, 0.13], [0.1, 0.06, 0.065], 2, 0.08, 4, { skin: 'plaster', color: 0xc08a48, foot: 0.7 })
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
	/** Uno scrigno aperto: gemme, collane e monete. */
	chest: (b: Builder) => {
		const wood: Paint = { skin: 'plank', color: 0x7a4428, foot: 0.75 }
		b.box([0, -0.18, 0], [0.42, 0.22, 0.3], wood, 'x', true)
		for (const x of [-0.19, 0, 0.19]) b.box([x, -0.185, 0], [0.035, 0.235, 0.31], GOLD, 'y', true)
		b.box([0, 0, 0.152], [0.07, 0.07, 0.02], GOLD, 'y', true)
		b.box([0, 0.03, 0], [0.38, 0.012, 0.26], { skin: 'plain', color: 0x2a1610 })
		// Il coperchio bombato, rovesciato all'indietro.
		b.at(0, 0.04, -0.15, 0, () => {
			b.at(-0.21, 0, 0, Math.PI / 2, () => b.tube([[0, 0.13, 0], [0, 0.13, 0.42]], () => 0.13, 14, 1, wood))
			for (const x of [-0.19, 0, 0.19]) b.at(x - 0.018, 0, 0, Math.PI / 2, () => b.tube([[0, 0.13, 0], [0, 0.13, 0.036]], () => 0.136, 14, 1, GOLD))
		}, [-0.25, 0])
		for (let i = 0; i < 26; i++) {
			const [x, z] = [(hash(i, 1) - 0.5) * 0.34, (hash(i, 2) - 0.5) * 0.22]
			const y = 0.05 + (0.05 - x * x * 1.2 - z * z * 1.6)
			if (i % 2) b.at(x, y, z, i, () => b.lathe([0, 0, 0], [[0.026, 0], [0.026, 0.008]], 8, GOLD), [hash(i, 4) * 0.9, hash(i, 5) * 0.6])
			else b.lathe([x, y - 0.01, z], [[0.004, 0], [0.026, 0.026], [0.018, 0.04]], 6, { skin: 'copper', color: [0xe02858, 0x2a8ad8, 0x28b060, 0xe8e4f4][(i / 2) % 4] })
		}
		b.tube([[-0.14, 0.09, 0.02], [-0.17, 0.05, 0.14], [-0.12, -0.05, 0.17], [-0.07, 0.04, 0.155], [-0.03, 0.1, 0.03]], t => 0.009 + 0.005 * Math.sin(t * 90), 5, 40, { skin: 'plain', color: 0xf2ece0 })
	},
}

function stacked(b: Builder, paint: Paint) {
	for (const z of SIDES) b.box([0, -0.2, z * 0.12], [0.5, 0.05, 0.08], BOARD, 'x', true)
	for (let row = 0; row < 3; row++)
		for (let i = 0; i < 4 - row; i++) ingot(b, [(i - (3 - row) / 2) * 0.125, -0.15 + row * 0.082, (hash(row, i) - 0.5) * 0.03], 0.118, 0.08, 0.36, paint)
	for (const z of SIDES) b.tube([[-0.262, -0.15, z * 0.09], [-0.2, -0.06, z * 0.09], [-0.08, 0.1, z * 0.09], [0.08, 0.1, z * 0.09], [0.2, -0.06, z * 0.09], [0.262, -0.15, z * 0.09]], () => 0.009, 4, 12, TWINE)
}
