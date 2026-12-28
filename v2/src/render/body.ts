import type { Builder, Paint, Ring } from './builder'
import { add, cross, unit, type P } from './sculpt'

/**
 * I pezzi di una persona di taglia 1, che guarda verso `z`. Busto, bacino e testa sono disegnati già al loro posto;
 * braccia e gambe partono da zero e scendono, e si mettono tra una giuntura e l'altra. Le parti bianche prendono il colore di ognuno.
 */

/** Dove si piega il corpo: anche, vita, spalle e collo. */
export const HIP = 0.86
export const SHOULDER = 1.36
export const NECK = 1.45
/** Quanto le spalle e le anche stanno di lato. */
export const SHOULDERS = 0.198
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

/** Come sta una mano: distesa, abbandonata, chiusa su un manico, con le dita piegate sotto uno spigolo, o oltre un orlo. */
export type Grip = 'open' | 'rest' | 'fist' | 'hook' | 'rim'
/** Dal polso al centro del manico stretto nel pugno: in fuori dal palmo e lungo le dita. */
export const FIST = { out: 0.04, down: 0.094 }
/** Dal polso al punto del palmo che appoggia. */
export const PRESS = { out: 0.02, down: 0.06 }
/** Dallo spigolo in basso di una cassa al polso, con il palmo sul fianco e le dita piegate sotto il fondo. */
export const HOLD = { out: 0.024, up: 0.087 }
/** Dal centro di un orlo tondo al polso, con le dita che ci passano sopra. */
export const LIP = { out: 0.042, down: 0.137 }

/**
 * Le ossa di ogni dito, dall'indice al mignolo: le tre falangi, quanto è grosso e quanto la nocca sta avanti. Non cambiano mai:
 * una mano si piega, non si allunga. In tutto è lunga 19 centimetri, metà palmo e metà dita, come quella di chi è alto un metro e 85.
 */
const FINGERS = [[0.043, 0.027, 0.022, 0.0102, 0.09], [0.047, 0.031, 0.023, 0.0105, 0.093], [0.044, 0.029, 0.022, 0.01, 0.09], [0.034, 0.021, 0.019, 0.0088, 0.083]] as const
/** Quanto si piega ogni giuntura, in gradi, e quanto cresce verso il mignolo. */
const CURLED: Record<Grip, [number, number, number, number]> = { open: [8, 12, 9, 0], rest: [15, 25, 16, 3], fist: [58, 72, 44, 0], hook: [78, 16, 2, 0], rim: [0, 44, 48, 0] }
/** Il pollice parte accanto al polso e ha una falange in meno. */
const THUMB: Record<'free' | 'fist', P[]> = {
	free: [[0.002, -0.012, 0.014], [0.006, -0.042, 0.043], [0.01, -0.066, 0.058], [0.014, -0.09, 0.066]],
	fist: [[0.002, -0.012, 0.016], [0.02, -0.036, 0.044], [0.05, -0.05, 0.053], [0.077, -0.069, 0.051]],
}
const NAIL = 0xffe2d6
const mixed = (p: P, q: P, k: number) => p.map((v, i) => v + (q[i] - v) * k) as P

/** Le giunture delle quattro dita, dalla nocca alla punta, e quanto sono grosse. */
export function fingersOf(s: number, grip: Grip) {
	const [first, second, third, more] = CURLED[grip]
	return FINGERS.map(([a, c, d, r, knuckle], i) => {
		const z = (1.5 - i) * 0.0212
		const fan = (1.5 - i) * (grip === 'open' ? 0.07 : grip === 'rest' ? 0.03 : 0)
		let [bend, x, y, across] = [0, 0, -knuckle, z]
		const joints: P[] = [[0, -knuckle + 0.014, z * 0.94], [0, -knuckle, z]]
		for (const [long, turn] of [[a, first], [c, second], [d, third]]) {
			bend += ((turn + more * i) * Math.PI) / 180
			x -= s * Math.sin(bend) * long
			y -= Math.cos(bend) * long
			across += fan * Math.cos(bend) * long
			joints.push([x, y, across])
		}
		return { joints, r }
	})
}
/** Le dita di una mano: il palmo è tutt'uno con l'avambraccio, in `clothes.ts`. L'origine è il polso, le dita vanno in giù e il palmo guarda verso il corpo; `s` è il lato, e il pollice sta davanti. Un manico nel pugno corre lungo `z`. */
const hand = (s: number, grip: Grip) => (b: Builder) => {
	/** Un dito tondo in punta, con le nocche appena più grosse e l'unghia sul dorso dell'ultima falange. `back` dice da che parte sta il dorso all'inizio. */
	const digit = (joints: P[], r: number, back: P) => {
		const bones = joints.slice(1).map((q, i) => unit(add(q, joints[i], -1)))
		// Il dito si piega attorno a un asse solo: da lì viene il dorso di ogni falange, senza torcersi.
		const hinge = unit(cross(bones[0], back))
		const backs = bones.map(d => unit(cross(hinge, d)))
		const last = bones.length - 1
		const rows: { at: P; along: P; back: P; k: number }[] = []
		for (const [i, along] of bones.entries()) {
			const joint = i ? { along: unit(add(bones[i - 1], along)), back: unit(add(backs[i - 1], backs[i])) } : { along, back: backs[0] }
			rows.push({ at: joints[i], ...joint, k: i ? 1.04 : 0.95 })
			if (i === last) rows.push({ at: mixed(joints[i], joints[i + 1], 0.45), along, back: backs[i], k: 0.98 })
		}
		for (const [t, k] of [[0.78, 0.86], [0.94, 0.58], [1, 0.12]]) rows.push({ at: mixed(joints[last], joints[last + 1], t), along: bones[last], back: backs[last], k })
		b.fabric(rows.map(({ at, along, back, k }, i) => {
			const wide = cross(along, back)
			return { light: i ? 1 : 0.8, points: Array.from({ length: 7 }, (_, j): P => {
				const [c, w] = [Math.cos((j / 7) * Math.PI * 2) * r * k * 0.94, Math.sin((j / 7) * Math.PI * 2) * r * k]
				return at.map((v, n) => v + back[n] * c + wide[n] * w) as P
			}) }
		}), flesh(0xf8f0ec))
		const [base, along, up] = [mixed(joints[last], joints[last + 1], 0.42), bones[last], backs[last]]
		const [wide, long] = [cross(along, up), Math.hypot(...add(joints[last + 1], joints[last], -1))]
		const nail = (k: number, w: number, high: number) => base.map((v, n) => v + along[n] * k * long + wide[n] * w * r + up[n] * high * r) as P
		for (const w of [-1, 1]) {
			const quad = [nail(0, 0, 0.95), nail(0, w * 0.58, 0.76), nail(0.5, w * 0.5, 0.6), nail(0.5, 0, 0.76)]
			b.leaf(quad, up, 'flesh', NAIL, [0, 0, 0, 0])
		}
	}
	for (const { joints, r } of fingersOf(s, grip)) digit(joints, r, [s, 0, 0])
	const thumb = THUMB[grip === 'fist' ? 'fist' : 'free'].map(([x, y, z]): P => [-s * x, y, z])
	digit(thumb, 0.0122, grip === 'fist' ? [-s * 0.5, 0.8, 0.3] : [s * 0.55, 0.25, 0.79])
}

export const BODY = {
	belt: (b: Builder) => {
		b.loft([ring(0.905, 0.178, 0.138, -0.004, 0.75), ring(0.915, 0.184, 0.143, -0.004), ring(0.95, 0.182, 0.141, -0.002), ring(0.957, 0.172, 0.132, -0.002, 0.8)], 14, hide(0x4a3020))
		b.box([0, 0.908, 0.141], [0.056, 0.048, 0.012], { skin: 'plain', color: 0xc9a24e })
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
	openL: hand(-1, 'open'),
	openR: hand(1, 'open'),
	fistL: hand(-1, 'fist'),
	fistR: hand(1, 'fist'),
	restL: hand(-1, 'rest'),
	restR: hand(1, 'rest'),
	rimL: hand(-1, 'rim'),
	rimR: hand(1, 'rim'),
	hookL: hand(-1, 'hook'),
	hookR: hand(1, 'hook'),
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
