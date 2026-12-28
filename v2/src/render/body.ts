import type { Builder, Paint, Ring } from './builder'

/**
 * I pezzi di una persona di taglia 1, che guarda verso `z`. Busto, bacino e testa sono disegnati già al loro posto;
 * braccia e gambe partono da zero e scendono, e si mettono tra una giuntura e l'altra. Le parti bianche prendono il colore di ognuno.
 */

/** Dove si piega il corpo: anche, vita, spalle e collo. */
export const HIP = 0.86
export const SHOULDER = 1.36
export const NECK = 1.45
/** Quanto le spalle e le anche stanno di lato. */
export const SHOULDERS = 0.215
export const HIPS = 0.095
/** Dalla spalla al gomito, dal gomito al polso, e dal polso al palmo. */
export const UPPER = 0.29
export const FORE = 0.26
export const PALM = 0.07

const WHITE = 0xffffff
const SIDES = [-1, 1]
const flat = (color: Paint['color'] = WHITE): Paint => ({ skin: 'cloth', color })
const flesh = (color: Paint['color'] = WHITE): Paint => ({ skin: 'flesh', color })
const hairy = (color: Paint['color'] = WHITE): Paint => ({ skin: 'coat', color })
const hide = (color: Paint['color'] = WHITE): Paint => ({ skin: 'hide', color })
const ring = (y: number, rx: number, rz: number, z = 0, light = 1): Ring => ({ y, rx, rz, z, light })

/** Una mano: il palmo, quattro dita e il pollice in avanti. `s` è il lato; `grip` la chiude attorno a un manico lungo `x`. */
const hand = (s: number, grip: boolean) => (b: Builder) => {
	b.loft([ring(-0.105, 0.024, 0.036), ring(-0.085, 0.029, 0.046), ring(-0.04, 0.027, 0.041), ring(0.005, 0.025, 0.028), ring(0.03, 0.027, 0.03)], 8, flesh())
	for (let i = 0; i < 4; i++) {
		const z = (i - 1.5) * 0.021
		const long = 0.062 - Math.abs(i - 1.3) * 0.008
		if (grip) b.tube([[-s * 0.004, -0.09, z], [-s * 0.022, -0.128, z], [-s * 0.062, -0.12, z], [-s * 0.07, -0.082, z]], () => 0.0135, 5, 5, flesh(0xf2ebe6))
		else b.tube([[0, -0.095, z], [-s * 0.006, -0.105 - long * 0.6, z * 1.1], [-s * 0.024, -0.1 - long, z * 1.1]], t => 0.0135 - t * 0.004, 5, 3, flesh(0xf2ebe6))
	}
	if (grip) b.tube([[0, -0.04, 0.034], [-s * 0.03, -0.075, 0.056], [-s * 0.062, -0.1, 0.034]], t => 0.0165 - t * 0.004, 5, 4, flesh())
	else b.tube([[0, -0.03, 0.03], [-s * 0.008, -0.07, 0.056], [-s * 0.016, -0.108, 0.06]], t => 0.0165 - t * 0.005, 5, 3, flesh())
}

export const BODY = {
	/** La camicia: rimborsa sulla cintura, si allarga sul petto e si chiude sulle spalle tonde. */
	torso: (b: Builder) => {
		b.loft(
			[ring(0.925, 0.158, 0.118, 0, 0.62), ring(0.965, 0.186, 0.14, 0.004, 0.8), ring(1.03, 0.182, 0.135, 0.004, 0.9), ring(1.14, 0.196, 0.142, 0.008), ring(1.25, 0.214, 0.146, 0.008), ring(1.33, 0.224, 0.132, 0), ring(1.378, 0.208, 0.112, -0.006), ring(1.415, 0.15, 0.09, -0.008), ring(1.445, 0.072, 0.066, -0.006)],
			14, flat(), { folds: 0.035, waves: 7 },
		)
		// Il colletto aperto, e i bottoni.
		b.loft([ring(1.405, 0.098, 0.088, 0.002, 0.8), ring(1.468, 0.092, 0.084, 0.004, 1.06)], 10, flat(), { arc: [0.45, Math.PI * 2 - 0.45] })
		for (const s of SIDES) b.leaf([[s * 0.014, 1.425, 0.098], [s * 0.088, 1.452, 0.05], [s * 0.082, 1.376, 0.124]], [s * 0.3, 0.5, 1], 'cloth', WHITE, [0, 0, 0], [1.1, 1.05, 1.12])
		for (let i = 0; i < 4; i++) b.blob([0, 1.05 + i * 0.09, 0.152 - i * 0.003], [0.009, 0.009, 0.006], 0, 0, 1, flat(0x6a5a48))
	},
	/** I calzoni fino alla cintura di cuoio, con la fibbia. */
	hips: (b: Builder) => {
		b.loft([ring(0.7, 0.1, 0.105, -0.006, 0.5), ring(0.745, 0.176, 0.15, -0.012, 0.72), ring(0.8, 0.198, 0.162, -0.014, 0.92), ring(0.87, 0.192, 0.152, -0.012), ring(0.93, 0.176, 0.136, -0.004), ring(0.945, 0.166, 0.126, -0.004, 0.9)], 18, flat(), { folds: 0.03, waves: 6 })
		// Le tasche tagliate di sbieco, e la patta.
		for (const s of SIDES) b.beam([s * 0.13, 0.905, 0.112], [s * 0.176, 0.82, 0.062], 0.014, 0.01, flat(0x8a8a8a))
		b.beam([0.012, 0.9, 0.136], [0.004, 0.79, 0.142], 0.01, 0.01, flat(0x9a9a9a))
	},
	belt: (b: Builder) => {
		b.loft([ring(0.905, 0.178, 0.138, -0.004, 0.75), ring(0.915, 0.184, 0.143, -0.004), ring(0.95, 0.182, 0.141, -0.002), ring(0.957, 0.172, 0.132, -0.002, 0.8)], 14, hide(0x4a3020))
		b.box([0, 0.908, 0.141], [0.056, 0.048, 0.012], { skin: 'plain', color: 0xc9a24e })
	},
	/** Un gilè di panno aperto davanti. */
	vest: (b: Builder) => {
		b.loft([ring(0.88, 0.206, 0.164, 0, 0.7), ring(0.97, 0.205, 0.16, 0.004), ring(1.14, 0.213, 0.16, 0.008), ring(1.25, 0.228, 0.164, 0.008), ring(1.335, 0.232, 0.146, 0), ring(1.385, 0.208, 0.124, -0.006), ring(1.425, 0.145, 0.1, -0.008), ring(1.45, 0.095, 0.083, -0.006)], 14, flat(), { arc: [0.42, Math.PI * 2 - 0.42] })
		for (const s of SIDES) b.box([s * 0.125, 1.02, 0.128], [0.062, 0.012, 0.012], flat(0x9a9a9a))
	},
	/** La testa: mascella, zigomi, naso, orecchie, occhi e bocca. */
	head: (b: Builder) => {
		b.loft([ring(1.39, 0.062, 0.06, -0.008, 0.7), ring(1.47, 0.054, 0.056, -0.004, 0.72), ring(1.54, 0.056, 0.06, 0, 0.7)], 8, flesh())
		b.loft(
			[ring(1.493, 0.03, 0.03, 0.062, 0.75), ring(1.502, 0.056, 0.058, 0.044, 0.86), ring(1.535, 0.086, 0.094, 0.02, 0.96), ring(1.585, 0.105, 0.116, 0.008), ring(1.64, 0.113, 0.124, 0.004), ring(1.69, 0.114, 0.124, 0.002), ring(1.745, 0.108, 0.12, -0.004), ring(1.795, 0.082, 0.094, -0.008), ring(1.825, 0.036, 0.042, -0.01), ring(1.831, 0.004, 0.004, -0.01)],
			14, flesh(),
		)
		// Il naso sporge a cuneo, con le narici in ombra.
		b.tube([[0, 1.676, 0.118], [0, 1.635, 0.139], [0, 1.606, 0.148]], t => 0.012 + t * 0.009, 6, 3, flesh(0xfaf2ee))
		b.blob([0, 1.603, 0.143], [0.024, 0.016, 0.02], 1, 0, 1, flesh(0xf4e6e0))
		for (const s of SIDES) {
			b.blob([s * 0.114, 1.64, -0.004], [0.014, 0.036, 0.024], 1, 0, 1, flesh(0xf4e4dc))
			b.blob([s * 0.043, 1.662, 0.109], [0.0205, 0.0135, 0.014], 1, 0, 1, { ...flesh([0.95, 1.05, 1.2]), foot: 1 })
			b.blob([s * 0.042, 1.661, 0.119], [0.0095, 0.0115, 0.007], 1, 0, 1, { ...flesh(0x1a120c), foot: 1 })
			b.tube([[s * 0.018, 1.687, 0.122], [s * 0.045, 1.695, 0.115], [s * 0.074, 1.684, 0.095]], () => 0.0068, 4, 3, flesh(0x4a3428))
		}
		b.tube([[-0.032, 1.562, 0.107], [0, 1.558, 0.121], [0.032, 1.562, 0.107]], t => 0.003 + 0.0065 * Math.sin(Math.PI * t), 5, 5, flesh(0xb06a5c))
	},
	/** Capelli corti: coprono la nuca e le tempie, e davanti si fermano alla fronte. */
	hair: (b: Builder) => {
		b.loft([ring(1.575, 0.108, 0.118, -0.012, 0.6), ring(1.62, 0.12, 0.13, -0.012, 0.8), ring(1.69, 0.124, 0.134, -0.01, 0.95), ring(1.74, 0.121, 0.132, -0.009)], 12, hairy(), { arc: [1.42, Math.PI * 2 - 1.42], folds: 0.09, waves: 13 })
		b.loft([ring(1.728, 0.117, 0.129, -0.005, 0.8), ring(1.752, 0.117, 0.131, -0.006, 0.95), ring(1.805, 0.092, 0.106, -0.01, 1.08), ring(1.838, 0.048, 0.057, -0.014, 1.12), ring(1.849, 0.016, 0.02, -0.014, 1.12)], 14, hairy(), { folds: 0.07, waves: 9, top: true })
		// Le ciocche sulla fronte vanno da una parte, e altre scendono sulla nuca.
		for (let i = 0; i < 7; i++) {
			const a = -1.25 + i * 0.4
			const at = (turn: number, r: number, y: number): [number, number, number] => [Math.sin(turn) * 0.119 * r, y, Math.cos(turn) * 0.131 * r - 0.005]
			b.tube([at(a - 0.25, 0.96, 1.79), at(a, 1.03, 1.752), at(a + 0.32, 1, 1.716 - (i % 2) * 0.012)], t => 0.026 - t * 0.018, 5, 3, hairy(i % 2 ? WHITE : 0xd4d4d4))
		}
		for (let i = 0; i < 6; i++) {
			const a = Math.PI + (i - 2.5) * 0.42
			b.tube([[Math.sin(a) * 0.119, 1.65, Math.cos(a) * 0.13 - 0.012], [Math.sin(a) * 0.121, 1.59, Math.cos(a) * 0.131 - 0.014], [Math.sin(a) * 0.106, 1.545 + (i % 2) * 0.014, Math.cos(a) * 0.12 - 0.014]], t => 0.022 - t * 0.015, 5, 3, hairy(i % 2 ? 0xe0e0e0 : 0xb8b8b8))
		}
	},
	/** Paglia intrecciata: la tesa si piega un poco, e un nastro le gira attorno. */
	straw: (b: Builder) => {
		const straw: Paint = { skin: 'plank', color: 0xe0bd76 }
		b.loft([ring(1.722, 0.3, 0.32, 0, 0.62), ring(1.74, 0.13, 0.14, 0, 0.5)], 16, { ...straw, color: 0x9a7c44 })
		b.loft([ring(1.722, 0.3, 0.32, 0, 0.92), ring(1.75, 0.215, 0.23), ring(1.766, 0.134, 0.146, 0, 0.8), ring(1.85, 0.122, 0.134, 0, 1), ring(1.885, 0.094, 0.104, 0, 1.08)], 16, straw, { top: true })
		b.loft([ring(1.768, 0.139, 0.151), ring(1.805, 0.133, 0.145)], 16, flat(0x7a3b2c))
	},
	/** Un fazzoletto annodato dietro. */
	scarf: (b: Builder) => {
		b.loft([ring(1.6, 0.112, 0.114, -0.022, 0.62), ring(1.66, 0.127, 0.136, -0.012, 0.85), ring(1.73, 0.126, 0.139, -0.006, 0.97)], 12, flat(), { arc: [1.25, Math.PI * 2 - 1.25], folds: 0.04, waves: 9 })
		b.loft([ring(1.722, 0.121, 0.135, -0.004, 0.85), ring(1.752, 0.12, 0.135, -0.005), ring(1.81, 0.094, 0.108, -0.01, 1.05), ring(1.846, 0.048, 0.057, -0.014, 1.1), ring(1.857, 0.016, 0.02, -0.014, 1.1)], 14, flat(), { folds: 0.03, waves: 6, top: true })
		b.blob([0, 1.655, -0.155], [0.028, 0.026, 0.022], 1, 0.1, 1, flat(0xe0e0e0))
		for (const s of SIDES) b.tube([[s * 0.01, 1.65, -0.16], [s * 0.035, 1.58, -0.18], [s * 0.042, 1.5, -0.172]], t => 0.012 + t * 0.014, 5, 3, flat(0xe8e8e8))
	},
	bun: (b: Builder) => {
		b.blob([0, 1.775, -0.145], [0.055, 0.052, 0.05], 2, 0.12, 3, { ...hairy(), foot: 0.7 })
		b.tube([[-0.02, 1.745, -0.13], [0, 1.735, -0.14], [0.02, 1.745, -0.13]], () => 0.016, 5, 2, hairy(0xc8c8c8))
	},
	beard: (b: Builder) => {
		b.loft([ring(1.44, 0.022, 0.024, 0.09, 0.7), ring(1.475, 0.056, 0.058, 0.064, 0.85), ring(1.515, 0.088, 0.094, 0.034, 0.95), ring(1.55, 0.1, 0.113, 0.016)], 12, hairy(), { arc: [-1.62, 1.62], folds: 0.05, waves: 11 })
		for (const s of SIDES) b.loft([ring(1.54, 0.101, 0.114, 0.014), ring(1.6, 0.114, 0.124, 0.006), ring(1.66, 0.117, 0.127, 0.003)], 4, hairy(), { arc: s < 0 ? [-1.62, -0.95] : [0.95, 1.62] })
		b.tube([[-0.052, 1.572, 0.108], [0, 1.586, 0.132], [0.052, 1.572, 0.108]], t => 0.006 + 0.01 * Math.sin(Math.PI * t), 5, 6, hairy())
	},
	/** La gonna cade a pieghe fino alle caviglie. */
	skirt: (b: Builder) => {
		b.loft([ring(0.115, 0.33, 0.31, 0, 0.62), ring(0.13, 0.335, 0.315, 0, 0.8), ring(0.4, 0.27, 0.25, 0, 0.88), ring(0.68, 0.215, 0.185, 0, 0.96), ring(0.86, 0.186, 0.148, -0.004), ring(0.94, 0.166, 0.127, -0.002)], 44, flat(), { folds: 0.075, waves: 11 })
	},
	apron: (b: Builder) => {
		b.loft([ring(0.965, 0.192, 0.15, 0.004, 0.9), ring(1.14, 0.204, 0.153, 0.008), ring(1.29, 0.218, 0.15, 0.006)], 8, flat(), { arc: [-0.62, 0.62] })
		b.loft([ring(0.945, 0.196, 0.155, 0.002, 0.7), ring(0.972, 0.196, 0.155, 0.002, 0.8)], 14, flat())
	},
	/** Il telo del grembiule, dalla vita in giù: parte da zero e si solleva con le ginocchia. */
	flap: (b: Builder) => {
		b.loft([ring(-0.6, 0.262, 0.262, 0.012, 0.85), ring(-0.32, 0.226, 0.21, 0.01, 0.95), ring(-0.08, 0.2, 0.165, 0), ring(0.02, 0.194, 0.152, 0.004)], 10, flat(), { arc: [-0.95, 0.95], folds: 0.03, waves: 9 })
		b.box([0, -0.25, 0.196], [0.15, 0.1, 0.02], flat(0xdcdcdc))
	},
	/** La manica, con la spalla tonda e rimboccata al gomito. */
	sleeve: (b: Builder) => {
		b.loft([ring(-0.315, 0.05, 0.05, 0, 0.72), ring(-0.31, 0.061, 0.061, 0, 0.9), ring(-0.265, 0.06, 0.06, 0, 1.02), ring(-0.258, 0.052, 0.053, 0, 0.72), ring(-0.215, 0.068, 0.071, 0, 0.98), ring(-0.17, 0.06, 0.064, 0, 0.84), ring(-0.1, 0.071, 0.076), ring(-0.04, 0.072, 0.078), ring(0, 0.068, 0.076), ring(0.032, 0.054, 0.06, 0, 1.03), ring(0.052, 0.03, 0.034, 0, 1.04)], 9, flat(), { folds: 0.075, waves: 5, top: true })
	},
	/** L'avambraccio nudo: grosso sotto il gomito, sottile al polso. */
	fore: (b: Builder) => b.loft([ring(-FORE - 0.012, 0.0255, 0.029), ring(-0.2, 0.029, 0.034), ring(-0.1, 0.042, 0.043), ring(-0.03, 0.043, 0.044), ring(0.03, 0.036, 0.036, 0, 0.8)], 8, flesh()),
	handL: hand(-1, false),
	handR: hand(1, false),
	fistL: hand(-1, true),
	fistR: hand(1, true),
	// Coscia, polpaccio e scarpone si muovono ognuno per conto suo.
	// I calzoni sono di tela e cadono larghi: la gamba ci balla dentro, fanno le grinze dietro al ginocchio e si ammucchiano sullo scarpone.
	thigh: (b: Builder) => {
		b.loft([ring(-0.47, 0.07, 0.074, 0.002, 0.7), ring(-0.44, 0.09, 0.096, 0.004, 0.86), ring(-0.39, 0.095, 0.103, 0.006), ring(-0.35, 0.09, 0.096, 0.002, 0.85), ring(-0.29, 0.099, 0.108, 0.002), ring(-0.16, 0.106, 0.118, -0.002), ring(-0.04, 0.11, 0.128, -0.008, 0.98), ring(0.04, 0.1, 0.118, -0.012, 0.92), ring(0.09, 0.06, 0.07, -0.01, 0.8)], 12, flat(), { folds: 0.07, waves: 5 })
	},
	shin: (b: Builder) => {
		b.loft([ring(-0.372, 0.086, 0.094, 0.004, 0.45), ring(-0.37, 0.1, 0.11, 0.006, 0.8), ring(-0.325, 0.101, 0.112, 0.004, 1.06), ring(-0.318, 0.092, 0.1, 0.002, 0.68), ring(-0.285, 0.1, 0.108, -0.002, 1.02), ring(-0.255, 0.088, 0.098, -0.004, 0.76), ring(-0.215, 0.097, 0.107, -0.01), ring(-0.12, 0.094, 0.106, -0.014), ring(-0.05, 0.088, 0.096, -0.004, 0.86), ring(-0.01, 0.094, 0.1, 0.004), ring(0.05, 0.07, 0.075, 0.004, 0.86)], 12, flat(), { folds: 0.055, waves: 4 })
	},
	/** Lo scarpone fino a dove si piegano le dita: gambale, tomaia, suola e tacco. L'origine è la caviglia. */
	boot: (b: Builder) => {
		const calf = hide(0x6b4a34)
		b.loft([ring(-0.03, 0.048, 0.06, -0.002, 0.8), ring(0.03, 0.047, 0.054, -0.004), ring(0.11, 0.054, 0.058, -0.006), ring(0.125, 0.057, 0.061, -0.006, 1.15), ring(0.125, 0.04, 0.044, -0.006, 0.4)], 10, calf, { folds: 0.03, waves: 5 })
		b.loft([ring(-0.068, 0.051, 0.094, 0.018, 0.75), ring(-0.045, 0.053, 0.096, 0.018, 0.92), ring(-0.012, 0.048, 0.084, 0.012), ring(0.022, 0.037, 0.06, 0.004, 1.05)], 12, calf, { top: true })
		b.loft([ring(-0.09, 0.052, 0.097, 0.018), ring(-0.066, 0.056, 0.1, 0.018)], 12, hide(0x33241a), { top: true })
		b.box([0, -0.09, -0.052], [0.088, 0.028, 0.052], hide(0x2a1d15))
		for (let i = 0; i < 3; i++) b.beam([-0.022, -0.004 + i * 0.013, 0.082 - i * 0.018], [0.022, -0.004 + i * 0.013, 0.082 - i * 0.018], 0.008, 0.008, flat(0xb89a6a))
	},
	/** La punta dello scarpone. L'origine è dove si piegano le dita, sulla suola. */
	toe: (b: Builder) => {
		const calf = hide(0x6b4a34)
		b.loft([ring(0.022, 0.05, 0.078, 0.004, 0.8), ring(0.045, 0.051, 0.08, 0.002, 0.95), ring(0.066, 0.044, 0.066, -0.006), ring(0.08, 0.026, 0.04, -0.014, 1.06)], 12, calf, { top: true })
		b.loft([ring(0, 0.052, 0.082, 0.002), ring(0.024, 0.055, 0.084, 0.002)], 12, hide(0x33241a), { top: true })
	},
}
