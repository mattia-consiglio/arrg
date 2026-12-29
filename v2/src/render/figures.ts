import { grade, graded, twin } from './lod'
import * as THREE from 'three'
import type { GoodId } from '../sim/types'
import { BODY, FIST, FORE, HANDLE, HANDS, HIP, HIPS, HOLD, HOLDS, LIP, NECK, PRESS, SHOULDER, SHOULDERS, UPPER, type Grip } from './body'
import { Builder, type Paint, type Ring } from './builder'
import { anvil, cart, casting, ore } from './buildings'
import { BRIM, CARGO, rings } from './cargo'
import { ARM, BONE, CLOTHES, DRAPE, SEAT } from './clothes'
import { BONES, type IslandMaterials } from './islandSkin'
import { mix, smooth, type P } from './sculpt'
import { hash } from './voxel'
import { gaze } from './gaze'
import { ANKLE, BALL, footAt, hipAt, hoofAt, SHIN, THIGH, TROT, type March } from './gait'

/** I corpi di chi vive sulle isole: persone, asini, carretti e gabbiani, fatti di pezzi disegnati tutti insieme. */

const SIDES = [-1, 1]
const WHITE = 0xffffff
const WOOD: Paint = { skin: 'plank', color: 0x7a5c3c }

const COAT: Paint = { skin: 'coat', color: WHITE }
const oval = (y: number, rx: number, rz: number, z = 0, light = 1): Ring => ({ y, rx, rz, z, light })

/** Una testa di asino o di cavallo, dalla nuca al muso: guance larghe, canna del naso stretta, froge e labbra. */
const muzzle = (donkey: boolean) => (b: Builder) => {
	const ears = donkey ? 0.36 : 0.2
	const dark: Paint = { skin: 'flesh', color: 0x1c1613 }
	// La testa scende in avanti: `y` va dalla nuca alle labbra, `z` verso la mascella.
	b.at(0, 0.1, -0.08, 0, () => {
		b.loft([oval(-0.04, 0.05, 0.07), oval(0.02, 0.09, 0.125, 0.01), oval(0.12, 0.104, 0.155, 0.03), oval(0.22, 0.092, 0.142, 0.03), oval(0.33, 0.068, 0.1, 0.008), oval(0.43, 0.06, 0.08, 0)], 14, COAT)
		b.loft([oval(0.42, 0.061, 0.081, 0, donkey ? 1.3 : 0.75), oval(0.5, 0.066, 0.082, 0.002, donkey ? 1.5 : 0.55), oval(0.56, 0.06, 0.07, 0.006, donkey ? 1.45 : 0.45), oval(0.595, 0.034, 0.042, 0.008, 0.4)], 14, COAT, { top: true })
		for (const s of SIDES) {
			b.blob([s * 0.093, 0.13, -0.05], [0.018, 0.026, 0.022], 1, 0, 1, { skin: 'plain', color: 0x0e0a08 })
			b.tube([[s * 0.09, 0.09, -0.065], [s * 0.106, 0.13, -0.074], [s * 0.09, 0.17, -0.062]], () => 0.012, 5, 4, COAT)
			b.blob([s * 0.05, 0.545, -0.028], [0.014, 0.022, 0.018], 1, 0, 1, dark)
			// La testiera: guanciali e anelli del morso.
			b.beam([s * 0.106, 0.04, 0.02], [s * 0.072, 0.44, 0.03], 0.012, 0.026, HARNESS)
			b.blob([s * 0.074, 0.45, 0.032], [0.012, 0.024, 0.024], 0, 0, 1, { skin: 'iron', color: 0x8a7a58 })
		}
		b.tube([[-0.02, 0.575, 0.05], [0, 0.58, 0.052], [0.02, 0.575, 0.05]], () => 0.012, 4, 2, dark)
		b.loft([oval(0.335, 0.071, 0.103, 0.008), oval(0.36, 0.069, 0.097, 0.007)], 12, HARNESS)
		b.loft([oval(0.045, 0.1, 0.142, 0.016), oval(0.072, 0.103, 0.148, 0.02)], 12, HARNESS)
	}, [2.2, 0])
	for (const s of SIDES) {
		const [x, y] = [s * 0.075, 0.13]
		const tip = donkey ? 0.05 : 0.02
		b.tube([[s * 0.055, y - 0.03, -0.09], [x, y + ears * 0.4, -0.1], [x + s * tip, y + ears, -0.075]], t => 0.012 + 0.036 * Math.sin(Math.PI * (0.22 + t * 0.72)), 7, 5, COAT)
		b.leaf([[x - s * 0.006, y + 0.03, -0.048], [x + s * 0.026, y + ears * 0.45, -0.06], [x + s * tip, y + ears * 0.88, -0.06], [x - s * 0.018, y + ears * 0.45, -0.06]], [0, 0.2, 1], 'coat', 0x6a5248, [0, 0, 0, 0])
	}
	// Il ciuffo tra le orecchie.
	for (let i = 0; i < 5; i++) b.tube([[(i - 2) * 0.016, 0.15, -0.1], [(i - 2) * 0.03, 0.13, 0.01], [(i - 2) * 0.034, donkey ? 0.08 : 0.0, 0.075 + (i % 2) * 0.012]], t => 0.022 - t * 0.016, 4, 3, MANE)
}
const HARNESS: Paint = { skin: 'hide', color: 0xb07a50 }
const MANE: Paint = { skin: 'coat', color: 0x8c7c72 }

/** Le parti. Le bianche prendono il colore di ognuno. */
const PARTS = {
	...BODY,
	...HANDS,
	// Gli attrezzi partono dalle mani, lungo `z`.
	pick: (b: Builder) => {
		b.tube([[0, 0, 0.3], [0, 0, 0.9], [0, 0, 1.58]], t => HANDLE + 0.007 * smooth(0.45, 0.8, t) + (t > 0.93 ? 0.01 : 0), 9, 12, WOOD)
		// Il ferro: un occhio grosso attorno al manico, una punta da una parte e lo scalpello dall'altra.
		const iron: Paint = { skin: 'iron', color: 0x7a858c }
		b.box([0, -0.07, 1.5], [0.085, 0.14, 0.09], iron, 'y', true)
		for (const s of SIDES) {
			const at = (t: number): [number, number] => [s * (0.05 + t * 0.35), 1.5 - t * t * 0.17]
			for (let i = 0; i < 6; i++) {
				const [[y0, z0], [y1, z1]] = [at(i / 6), at((i + 1) / 6)]
				const wide = (t: number) => (s > 0 ? 0.034 * (1 - t * 0.92) : 0.034 + t * 0.012)
				const deep = (t: number) => (s > 0 ? 0.036 * (1 - t * 0.85) : 0.036 * (1 - t * 0.82))
				const ring = (y: number, z: number, t: number): P[] => [[-wide(t), y, z - deep(t)], [wide(t), y, z - deep(t)], [wide(t), y, z + deep(t)], [-wide(t), y, z + deep(t)]]
				const [a, c] = [ring(y0, z0, i / 6), ring(y1, z1, (i + 1) / 6)]
				for (let k = 0; k < 4; k++) b.poly([a[k], a[(k + 1) % 4], c[(k + 1) % 4], c[k]], { ...iron, color: i > 3 ? 0xa8b2b8 : 0x7a858c })
			}
		}
	},
	axe: (b: Builder) => {
		b.tube([[0, 0, 0.3], [0, 0, 0.55], [0, 0, 0.8], [0, 0.015, 1.1], [0, 0, 1.42]], t => HANDLE + 0.006 * smooth(0.5, 0.8, t) + (t < 0.03 ? 0.006 : 0), 9, 14, WOOD)
		// La lama è un cuneo: grossa all'occhio, sottile e curva sul filo.
		const iron: Paint = { skin: 'iron', color: 0x8a949a }
		b.box([0, -0.06, 1.29], [0.085, 0.13, 0.15], iron, 'y', true)
		const edge = Array.from({ length: 7 }, (_, i): [number, number] => { const t = i / 6; return [-0.27 - 0.075 * Math.sin(Math.PI * t), 1.09 + t * 0.4] })
		for (const s of SIDES) {
			const back = Array.from({ length: 7 }, (_, i): P => [s * 0.036, -0.055, 1.22 + (i / 6) * 0.14])
			const mid = edge.map(([y, z], i): P => [s * 0.013, y * 0.82, z * 0.86 + back[i][2] * 0.14])
			const thin = edge.map(([y, z]): P => [0, y, z])
			for (let i = 0; i < 6; i++) {
				b.poly([back[i], back[i + 1], mid[i + 1], mid[i]], iron)
				b.poly([mid[i], mid[i + 1], thin[i + 1], thin[i]], { skin: 'iron', color: 0xdde4e8 })
			}
		}
	},
	hammer: (b: Builder) => {
		b.tube([[0, 0, 0.42], [0, 0, 1.08]], () => HANDLE, 9, 2, WOOD)
		// La mazza: due bocche smussate e l'occhio più stretto.
		b.loft([[-0.17, 0.045], [-0.155, 0.062], [-0.09, 0.062], [-0.05, 0.048], [0.05, 0.048], [0.09, 0.062], [0.155, 0.062], [0.17, 0.045]].map(([y, r]) => ({ y, rx: r, rz: r * 1.08, z: 1 })), 8, { skin: 'iron', color: 0x6a6e76 }, { top: true })
		b.blob([0, -0.168, 1], [0.044, 0.006, 0.047], 1, 0, 1, { skin: 'iron', color: 0xa8aeb4 })
	},
	scythe: (b: Builder) => {
		b.tube([[0.1, 0.35, 0.1], [0, -0.05, 0.7], [0.05, -0.5, 1.3]], () => 0.026, 7, 7, WOOD)
		// Le due impugnature e la lama: una costa grossa, il ferro largo e il filo lucido.
		for (const [x, y, z] of [[0.045, 0.2, 0.32], [0.025, 0.085, 0.49]]) b.tube([[x, y, z], [x - 0.17, y + 0.02, z + 0.02]], () => HANDLE, 9, 1, WOOD)
		const rib = (t: number, out: number): P => [0.06 - t * 0.95, -0.525 + Math.sin(t * Math.PI) * 0.012, 1.33 + Math.sin(Math.PI * (0.1 + t * 0.7)) * 0.16 - t * 0.12 - out * (1 - t * 0.9)]
		for (let i = 0; i < 9; i++) {
			const [t, u] = [i / 9, (i + 1) / 9]
			b.poly([rib(t, 0), rib(u, 0), rib(u, 0.075), rib(t, 0.075)], { skin: 'iron', color: 0x98a2a8 })
			b.poly([rib(t, 0.075), rib(u, 0.075), rib(u, 0.095), rib(t, 0.095)], { skin: 'iron', color: 0xe6ecef })
			b.beam(rib(t, 0), rib(u, 0), 0.016, 0.02, { skin: 'iron', color: 0x6a7278 })
		}
	},
	/** Una scopa di saggina: manico tondo, le legature di spago e un ventaglio di rametti sottili. */
	broom: (b: Builder) => {
		b.tube([[0, 0.3, 0.07], [0, 0, 0.275], [0, -0.52, 0.63]], () => HANDLE, 9, 3, { skin: 'plank', color: 0xb58a58 })
		b.tube([[0, -0.36, 0.52], [0, -0.48, 0.6], [0, -0.62, 0.7]], t => 0.036 + t * 0.042, 9, 3, { skin: 'plank', color: 0xb8893e })
		for (const t of [0.15, 0.45, 0.75]) b.tube([[0, -0.36 - t * 0.26, 0.52 + t * 0.18], [0, -0.385 - t * 0.26, 0.537 + t * 0.18]], () => 0.046 + t * 0.042, 9, 1, { skin: 'plain', color: 0x7a3a28 })
		for (let i = 0; i < 34; i++) {
			const side = ((i + hash(i, 5) - 0.5) / 33 - 0.5) * 0.56
			const back = ((i * 7) % 5) * 0.035 - 0.07
			const long = 0.92 + hash(i, 8) * 0.12
			b.tube([[side * 0.22, -0.56, 0.665 + back * 0.4], [side * 0.62, -0.56 - 0.22 * long, 0.665 + 0.16 * long + back * 0.8], [side, -0.56 - 0.45 * long + Math.abs(side) * 0.12, 0.665 + 0.31 * long + back * 1.4]], t => 0.013 - t * 0.006, 3, 2, { skin: 'plain', color: [0xd6ad5a, 0xb98a3c, 0xe2c070][i % 3], foot: 0.7 })
		}
	},
	/** L'annaffiatoio, con il becco in avanti. */
	can: (b: Builder) => {
		const tin: Paint = { skin: 'iron', color: 0x9aa8ae }
		b.lathe([0, -0.2, 0.62], [[0.145, 0], [0.162, 0.01], [0.162, 0.03], [0.152, 0.04], [0.132, 0.3], [0.14, 0.31], [0.14, 0.33], [0.128, 0.335], [0.12, 0.28]], 18, tin, false)
		b.lathe([0, -0.2, 0.62], [[0.01, 0.25], [0.125, 0.252]], 14, { skin: 'plain', color: 0x24424c })
		b.tube([[0, -0.12, 0.74], [0, 0.02, 0.95], [0, 0.2, 1.12]], t => 0.04 - t * 0.016, 9, 6, tin)
		b.lathe([0, 0.18, 1.12], [[0.028, 0], [0.085, 0.055], [0.088, 0.062], [0.075, 0.07]], 14, tin)
		b.tube([[0, 0.1, 0.47], [0, 0.25, 0.485], [0, 0.32, 0.535], [0, 0.32, 0.62], [0, 0.32, 0.705], [0, 0.25, 0.755], [0, 0.1, 0.77]], t => HANDLE - 0.006 * Math.abs(t * 2 - 1) ** 3, 9, 20, tin)
	},
	/** Una foglia secca. */
	dead: (b: Builder) => b.leaf([[-0.13, 0, 0], [0, 0.03, -0.07], [0.15, 0.05, 0], [0, 0.02, 0.07]], [0, 1, 0], 'plain', WHITE, [0, 0, 0, 0], [0.8, 1, 1.15, 0.95]),
	ladle: (b: Builder) => {
		b.tube([[0, 0.137, 0.15], [0, -0.45, 1.75]], () => HANDLE, 9, 1, { skin: 'iron', color: 0x5a5d63 })
		b.lathe([0, -0.6, 1.85], [[0.06, 0], [0.16, 0.12], [0.15, 0.13], [0.05, 0.06]], 8, { skin: 'iron', color: 0x5a5d63 })
	},
	rod: (b: Builder) => {
		b.tube([[0, -0.04, 0.22], [0, 0.03, 0.33], [0, 0.16, 0.534], [0, 0.22, 0.628], [0, 0.28, 0.722], [0, 0.9, 1.6], [0, 1.25, 2.9]], t => HANDLE - Math.max(0, t - 0.35) * 0.018, 9, 18, { skin: 'plank', color: 0xb08a50 })
		b.beam([0, 1.25, 2.9], [0, -2.1, 3], 0.012, 0.012, { skin: 'plain', color: 0xeae6da })
	},
	/** Le tenaglie del fabbro, chiuse su un ferro rovente. */
	tongs: (b: Builder) => {
		const iron: Paint = { skin: 'iron', color: 0x6a6e76 }
		for (const s of SIDES) b.tube([[s * 0.01, 0, -0.1], [s * 0.01, 0, 0.12], [-s * 0.006, 0, 0.42], [-s * 0.034, 0, 0.5], [-s * 0.014, 0, 0.6]], () => 0.0115, 6, 10, iron)
		b.blob([0, 0, 0.415], [0.022, 0.02, 0.022], 1, 0, 1, iron)
		b.box([0, -0.016, 0.7], [0.036, 0.034, 0.24], { skin: 'iron', color: 0x8a5040 }, 'z', true)
		b.box([0, -0.019, 0.8], [0.042, 0.04, 0.14], { skin: 'molten', color: 0xff8a30 }, 'z', true)
	},
	// I carichi: il centro è dove li tengono le mani, o la testa.
	...CARGO,
	/** Un ceppo con il pezzo da battere. */
	block: (b: Builder) => {
		b.lathe([0, -0.2, 0], [[0.43, 0], [0.38, 0.14], [0.355, 0.3], [0.36, 0.78], [0.34, 0.8]], 18, { skin: 'bark', color: 0x7a5c42, foot: 0.7 })
		b.at(0, 0.6, 0, 0, () => rings(b, [0, 0, 0], 0.34), [-Math.PI / 2, 0])
		anvil(b, [0, 0.6, 0])
	},
	/** Una porta spalancata: il buio di casa e il battente contro il muro. */
	doorway: (b: Builder) => {
		b.box([0, 0, 0.09], [0.86, 1.5, 0.02], { skin: 'plain', color: 0x14100d }, 'y')
		b.box([0.88, 0, 0.12], [0.84, 1.5, 0.06], { skin: 'plank', color: 0x6b4a2e }, 'y')
	},

	// L'asino o il cavallo, col muso verso `z`. Lo zoccolo è a zero: groppa tonda, ventre, garrese e petto profondo.
	beast: (b: Builder) => {
		b.at(0, 1.1, 0, 0, () => {
			// Coricato: `y` va dalla coda al petto, `z` verso terra.
			b.loft([oval(-0.87, 0.07, 0.09, -0.06, 0.8), oval(-0.82, 0.19, 0.21, -0.03), oval(-0.7, 0.262, 0.3, -0.01), oval(-0.52, 0.285, 0.325, -0.01), oval(-0.3, 0.268, 0.3, 0.02), oval(-0.05, 0.29, 0.315, 0.035), oval(0.2, 0.28, 0.325, 0.02), oval(0.42, 0.25, 0.345, -0.01), oval(0.6, 0.215, 0.31, -0.005), oval(0.72, 0.15, 0.22, 0.02), oval(0.775, 0.05, 0.09, 0.03, 0.85)], 18, COAT)
			// Il sottopancia e la cinghia che gira dietro alle cosce.
			b.loft([oval(0.14, 0.29, 0.336, 0.022), oval(0.21, 0.29, 0.338, 0.019)], 18, HARNESS)
		}, [Math.PI / 2, 0])
		// Il collo è più alto che largo, inarcato sopra e con la gola asciutta.
		b.at(0, 1.13, 0.44, 0, () => b.loft([oval(-0.05, 0.17, 0.3, 0.02, 0.95), oval(0.12, 0.155, 0.265, 0.01), oval(0.3, 0.12, 0.215, -0.012), oval(0.48, 0.098, 0.172, -0.022), oval(0.64, 0.088, 0.142, -0.012), oval(0.72, 0.05, 0.08, 0)], 14, COAT), [0.68, 0])
		// La criniera cade da un lato solo, a ciocche.
		for (let i = 0; i < 12; i++) {
			const t = i / 11
			const [y, z] = [1.44 + t * 0.36, 0.3 + t * 0.5]
			b.tube([[0, y, z], [0.07, y + 0.012, z + 0.02], [0.13 - t * 0.02, y - 0.12, z + 0.05], [0.142 - t * 0.03, y - 0.21 - (i % 3) * 0.03, z + 0.05]], k => 0.044 - k * 0.032, 5, 5, { ...MANE, color: i % 2 ? 0x8c7c72 : 0x74665e })
		}
		// La coda: il torso e poi i crini, lunghi fino al garretto.
		for (let i = 0; i < 9; i++) {
			const [a, r] = [i * 2.4, 0.012 + (i % 3) * 0.018]
			const [x, z] = [Math.sin(a) * r, Math.cos(a) * r]
			b.tube([[x * 0.5, 1.26, -0.83 + z * 0.4], [x, 1.18, -0.96 + z], [x * 2, 0.86, -1.03 + z * 1.6], [x * 1.7, 0.48 + (i % 4) * 0.05, -0.99 + z * 1.6]], k => 0.034 + 0.016 * Math.sin(Math.PI * k) - k * 0.026, 5, 6, { ...MANE, color: i % 2 ? 0x8c7c72 : 0x6e6059 })
		}
		// Il collare imbottito, con le stecche di legno e gli anelli, e il sellino.
		b.at(0, 1.14, 0.52, 0, () => {
			b.loft([oval(-0.02, 0.2, 0.36, 0.02, 0.8), oval(0.02, 0.268, 0.425, 0.02), oval(0.09, 0.268, 0.42, 0.018), oval(0.13, 0.19, 0.34, 0.012, 0.8)], 18, HARNESS)
			b.loft([oval(0.03, 0.282, 0.438, 0.02), oval(0.075, 0.282, 0.436, 0.02)], 18, { skin: 'plank', color: 0xd8a468 })
		}, [0.95, 0])
		b.blob([0, 1.405, 0.17], [0.15, 0.045, 0.12], 1, 0, 1, HARNESS)
		for (const s of SIDES) b.beam([s * 0.27, 1.06, 0.56], [s * 0.318, 1.02, -0.5], 0.014, 0.05, HARNESS)
	},
	muzzle: muzzle(true),
	/** Il cavallo ha le orecchie corte e il muso scuro. */
	horse: muzzle(false),
	// Le zampe hanno una giuntura: davanti il ginocchio, dietro il garretto. La parte di sopra è muscolo, quella di sotto osso e tendini.
	foreleg: (b: Builder) => b.loft([oval(-0.5, 0.03, 0.036, 0, 0.9), oval(-0.47, 0.052, 0.06), oval(-0.4, 0.048, 0.056), oval(-0.25, 0.066, 0.085, 0.004), oval(-0.08, 0.09, 0.13), oval(0.06, 0.09, 0.15), oval(0.18, 0.05, 0.09, 0, 0.95)], 10, COAT),
	haunch: (b: Builder) => b.loft([oval(-0.5, 0.03, 0.036, -0.01, 0.9), oval(-0.46, 0.05, 0.07, -0.014), oval(-0.36, 0.056, 0.078), oval(-0.2, 0.09, 0.135, 0.012), oval(-0.04, 0.112, 0.19, 0.014), oval(0.12, 0.105, 0.2, 0.01), oval(0.25, 0.05, 0.1, 0, 0.95)], 10, COAT),
	shank: (b: Builder) => {
		b.loft([oval(-0.4, 0.036, 0.04, 0.012, 0.55), oval(-0.35, 0.044, 0.05, 0.002, 0.6), oval(-0.31, 0.036, 0.042, 0, 0.7), oval(-0.18, 0.033, 0.042, 0, 0.85), oval(-0.05, 0.044, 0.052), oval(0.02, 0.045, 0.052)], 9, COAT)
		b.loft([oval(-0.475, 0.064, 0.078, 0.026), oval(-0.4, 0.045, 0.052, 0.014, 1.2)], 10, { skin: 'hide', color: 0x2e2621 }, { top: true })
	},
	/** Il carretto senza ruote: l'asse sta a zero, le stanghe vanno verso `z`. */
	wagon: (b: Builder) => {
		const boards: Paint = { skin: 'plank', color: 0x9a7048, foot: 0.75 }
		b.box([0, 0.12, 0], [1.25, 0.1, 2.1], boards, 'z', true)
		for (const s of SIDES) {
			b.box([s * 0.62, 0.2, 0], [0.07, 0.42, 2.1], boards, 'z')
			b.box([0, 0.2, s * 1.02], [1.25, 0.42, 0.07], boards)
			for (const z of [-0.95, 0, 0.95]) b.box([s * 0.67, 0.08, z], [0.08, 0.62, 0.1], { skin: 'bark', color: 0x5f4530 }, 'y')
			b.beam([s * 0.42, 0.14, 0.9], [s * 0.4, 0.36, 3.1], 0.07, 0.08, { skin: 'plank', color: 0x6d4f33 })
		}
		b.box([0, 0.62, 0.86], [1.2, 0.07, 0.34], boards)
		b.beam([-0.8, 0, 0], [0.8, 0, 0], 0.1, 0.1, { skin: 'plain', color: 0x4a4038 })
	},
	wheel: (b: Builder) => {
		const wood: Paint = { skin: 'plank', color: 0x7d5a3a }
		b.at(0, 0, 0, 0, () => {
			b.lathe([0, 0, 0], [[0.46, -0.05], [0.56, -0.05], [0.56, 0.05], [0.46, 0.05], [0.46, -0.05]], 16, wood, false)
			b.lathe([0, 0, 0], [[0.02, -0.1], [0.1, -0.1], [0.1, 0.1], [0.02, 0.1]], 8, { skin: 'plain', color: 0x4a4038 })
		}, [0, Math.PI / 2])
		for (let i = 0; i < 8; i++) {
			const a = (i / 8) * Math.PI * 2
			b.beam([0, 0, 0], [0, Math.sin(a) * 0.5, Math.cos(a) * 0.5], 0.05, 0.06, wood)
		}
	},
	cart,
	ore,
	casting,
	/** Un gabbiano: petto pieno, testa piccola con il becco giallo a punta, coda a ventaglio. */
	gull: (b: Builder) => {
		const white: Paint = { skin: 'plain', color: 0xf6f5f0, foot: 0.8 }
		b.tube([[0, 0.04, -0.5], [0, 0.01, -0.24], [0, 0, 0.06], [0, 0.05, 0.3], [0, 0.11, 0.46]], t => 0.035 + 0.115 * Math.sin(Math.PI * Math.min(1, 0.06 + t * 0.94)) ** 0.9 + 0.03 * t, 10, 9, white)
		b.blob([0, 0.13, 0.5], [0.078, 0.076, 0.1], 2, 0, 1, white)
		b.tube([[0, 0.125, 0.57], [0, 0.12, 0.66], [0, 0.092, 0.71]], t => 0.027 - t * 0.02, 6, 3, { skin: 'plain', color: 0xe8b03a })
		b.blob([0, 0.1, 0.685], [0.012, 0.012, 0.016], 0, 0, 1, { skin: 'plain', color: 0xc0392b })
		for (const s of [-1, 1]) {
			b.blob([s * 0.062, 0.15, 0.54], [0.014, 0.014, 0.014], 1, 0, 1, { skin: 'plain', color: 0x1a1a1a })
			// Le zampe, raccolte sotto la coda.
			b.tube([[s * 0.045, -0.09, -0.12], [s * 0.04, -0.075, -0.4]], t => 0.012 + t * 0.014, 4, 1, { skin: 'plain', color: 0xd9943a })
		}
		for (let i = -3; i <= 3; i++) {
			const [a, w] = [i * 0.15, 0.034]
			const [x, z] = [Math.sin(a) * 0.36, -0.42 - Math.cos(a) * 0.36]
			b.leaf([[i * 0.012, 0.05 - Math.abs(i) * 0.004, -0.38], [x - w, 0.045 - Math.abs(i) * 0.005, z + 0.04], [x, 0.045 - Math.abs(i) * 0.005, z], [x + w, 0.045 - Math.abs(i) * 0.005, z + 0.04]], [0, 1, 0], 'plain', i % 2 ? 0xf2f1ec : 0xe2e2de, [0, 0, 0, 0], [0.85, 1, 1, 1])
		}
	},
	/** Un'ala: il braccio con lo spessore, le copritrici grigie e le penne una accanto all'altra, scure in punta. */
	wing: (b: Builder) => {
		const bone: P[] = [[0.05, 0.055, 0.17], [0.34, 0.14, 0.26], [0.64, 0.17, 0.24], [0.98, 0.11, 0.12], [1.3, 0.03, -0.04]]
		const at = (t: number): P => {
			const k = Math.min(3, Math.floor(t * 4))
			return bone[k].map((v, i) => v + (bone[k + 1][i] - v) * (t * 4 - k)) as P
		}
		b.tube(bone, t => 0.036 - t * 0.026, 6, 8, { skin: 'plain', color: 0xdde2e6 })
		const FEATHERS = 17
		for (let i = 0; i < FEATHERS; i++) {
			const t = i / (FEATHERS - 1)
			const [x, y, z] = at(t)
			// Vicino al corpo guardano indietro; verso la punta si allungano in fuori.
			const turn = Math.max(0, t - 0.45) * 1.75
			const long = t < 0.5 ? 0.34 : 0.34 + Math.sin((t - 0.5) * Math.PI) * 0.12
			const [s, c] = [Math.sin(turn), Math.cos(turn)]
			const tip = (far: number, wide: number): P => [x + s * long * far + c * wide, y - 0.012 - far * 0.012 + (i % 2) * 0.004, z - c * long * far + s * wide]
			const grey = t > 0.62 ? 0xc6cdd2 : 0xd3d9dd
			b.leaf([[x, y, z], tip(0.86, -0.058), tip(0.86, 0.058)], [0, 1, 0], 'plain', grey, [0, 0, 0], [1, 0.94, 1.04])
			b.leaf([tip(0.86, -0.058), tip(1, 0), tip(0.86, 0.058)], [0, 1, 0], 'plain', t > 0.72 ? 0x2f3236 : 0xf4f4f0, [0, 0, 0])
			if (i < FEATHERS - 1) {
				const n = at((i + 1) / (FEATHERS - 1))
				b.leaf([[x, y + 0.012, z], [n[0], n[1] + 0.012, n[2]], [n[0] + s * 0.14, n[1], n[2] - c * 0.16], [x + s * 0.14, y, z - c * 0.16]], [0, 1, 0], 'plain', 0xb4bdc4, [0, 0, 0, 0])
			}
		}
	},
}
export type Part = keyof typeof PARTS
export type Garment = keyof typeof CLOTHES
/** Ciò che sta sopra la camicia: l'ombra è già la sua. */
const OVER = new Set<Garment>(['vest', 'bodice', 'apron', 'pinafore'])
/** Quanti se ne vedono insieme, al massimo. */
const MOST: Partial<Record<Part, number>> = { boot: 440, toe: 440, openL: 220, openR: 220, restL: 220, restR: 220, fistL: 220, fistR: 220, belt: 220, head: 220, hair: 220, sheaf: 200, canes: 200, foreleg: 32, haunch: 32, shank: 64, wheel: 32, beast: 16, muzzle: 16, horse: 16, wagon: 16, gull: 40, wing: 80, cart: 12, ore: 32, casting: 96, doorway: 40, dead: 240 }
const USUAL = 130
/** Quante persone si vestono insieme, al massimo: una riga di ossa ciascuna. */
const PEOPLE = 220
/** Troppo piccoli perché l'ombra si noti. */
const SHADELESS = new Set<Part>(['hair', 'bun', 'beard', 'belt', ...(Object.keys(HANDS) as Part[]), 'hammer', 'doorway', 'dead', 'fruit', 'bolls', 'biscuits', 'rocks', 'nuggets', 'litter', 'casting'])

/** L'ombra di chi sta sotto il sole quando quelle vere sono spente: una macchia sfumata ai piedi. */
export const footShade = new THREE.MeshBasicMaterial({ name: 'ombre ai piedi', color: 0x000000, vertexColors: true, transparent: true, opacity: 0.42, depthWrite: false })
footShade.visible = false
function spot() {
	const disc = new THREE.RingGeometry(0.01, 0.5, 18, 5).rotateX(-Math.PI / 2)
	const at = disc.getAttribute('position')
	disc.setAttribute('color', new THREE.Float32BufferAttribute(Array.from({ length: at.count }, (_, i) => [0, 0, 0, (1 - Math.min(1, Math.hypot(at.getX(i), at.getZ(i)) * 2)) ** 0.8]).flat(), 4))
	return disc
}


/** Quanto sono grandi, in metri, i particolari che una persona perde da lontano. */
const GRADES = [0.03, 0.08, 0.16]

const known = new Map<(b: Builder) => void, THREE.BufferGeometry>()
/** Un pezzo pronto da disegnare. Si costruisce una volta sola: la gente di ogni mare usa gli stessi modelli. */
function made(draw: (b: Builder) => void) {
	let geometry = known.get(draw)
	if (!geometry) {
		const b = new Builder()
		draw(b)
		known.set(draw, (geometry = grade(b.geometry(), GRADES)))
		geometry.computeBoundingSphere()
	}
	return geometry
}

/** Tutti i pezzi di tutti: ogni fotogramma si svuota e si riempie di nuovo. */
export class Cast {
	readonly group = new THREE.Group()
	private readonly parts = {} as Record<Part, THREE.InstancedMesh>
	private readonly color = new THREE.Color()
	private readonly feet = new THREE.InstancedMesh(spot(), footShade, 260)
	private readonly clothes = {} as Record<Garment, THREE.InstancedMesh>
	/** Le ossa di tutti, tre punti per osso, e quante persone sono già vestite. */
	private readonly bones = new Float32Array(PEOPLE * BONES * 12)
	private readonly skeletons = new THREE.DataTexture(this.bones, BONES * 3, PEOPLE, THREE.RGBAFormat, THREE.FloatType)
	private people = 0

	constructor({ solid, shadow, clothes }: IslandMaterials) {
		const hang = <K extends string>(into: Record<K, THREE.InstancedMesh>, name: K, geometry: THREE.BufferGeometry, most: number, look: THREE.Material, dark: THREE.Material, shades: boolean) => {
			const mesh = graded(new THREE.InstancedMesh(geometry, look, most))
			mesh.customDepthMaterial = dark
			// Chi è fuori dall'inquadratura lo si scarta uno per uno, prima di aggiungerlo.
			mesh.frustumCulled = false
			mesh.castShadow = shades
			mesh.receiveShadow = true
			mesh.count = 0
			mesh.setColorAt(0, this.color.setHex(WHITE))
			into[name] = mesh
			this.group.add(mesh)
		}
		for (const name of Object.keys(PARTS) as Part[]) hang(this.parts, name, made(PARTS[name]), MOST[name] ?? USUAL, solid, shadow, !SHADELESS.has(name))
		const worn = clothes(this.skeletons)
		for (const name of Object.keys(CLOTHES) as Garment[]) {
			const geometry = twin(made(CLOTHES[name]))
			geometry.setAttribute('aRow', new THREE.InstancedBufferAttribute(new Float32Array(PEOPLE), 1))
			hang(this.clothes, name, geometry, PEOPLE, worn.solid, worn.shadow, !OVER.has(name))
		}
		this.feet.frustumCulled = false
		this.feet.count = 0
		this.group.add(this.feet)
	}

	/** Un'ombra tonda per terra, larga `wide` e lunga `long`. */
	shade(x: number, y: number, z: number, heading: number, wide: number, long: number) {
		if (!footShade.visible || this.feet.count >= this.feet.instanceMatrix.count) return
		this.feet.setMatrixAt(this.feet.count++, spin.makeScale(wide, 1, long).premultiply(piece.makeRotationY(heading)).setPosition(x, y + 0.05, z))
	}

	begin() {
		this.feet.count = 0
		this.people = 0
		for (const mesh of [...Object.values(this.parts), ...Object.values(this.clothes)]) mesh.count = 0
	}

	put(part: Part, matrix: THREE.Matrix4, hex = WHITE) {
		const mesh = this.parts[part]
		if (mesh.count >= mesh.instanceMatrix.count || !gaze.holds(mesh.geometry, matrix)) return
		mesh.setMatrixAt(mesh.count, matrix)
		mesh.setColorAt(mesh.count++, this.color.setHex(hex))
	}

	/** Prepara una persona nuova e dice la sua riga, o -1 se non c'è più posto. */
	dress = () => (this.people < PEOPLE ? this.people++ : -1)

	/** Mette un osso: dove va, rispetto alla persona, un punto disegnato nella posa di riposo. */
	bone(row: number, bone: number, { elements: m }: THREE.Matrix4) {
		if (row < 0) return
		const at = (row * BONES + bone) * 12
		for (let r = 0; r < 3; r++) for (let c = 0; c < 4; c++) this.bones[at + r * 4 + c] = m[c * 4 + r]
	}

	/** Un vestito addosso alla persona di quella riga, che sta in `matrix`. */
	wear(garment: Garment, row: number, matrix: THREE.Matrix4, hex: number) {
		const mesh = this.clothes[garment]
		if (row < 0) return
		mesh.geometry.getAttribute('aRow').setX(mesh.count, row)
		mesh.setMatrixAt(mesh.count, matrix)
		mesh.setColorAt(mesh.count++, this.color.setHex(hex))
	}

	end() {
		this.feet.instanceMatrix.needsUpdate = true
		if (this.people) this.skeletons.needsUpdate = true
		for (const mesh of [...Object.values(this.parts), ...Object.values(this.clothes)]) {
			mesh.visible = mesh.count > 0
			if (!mesh.visible) continue
			const row = mesh.geometry.getAttribute('aRow') as THREE.InstancedBufferAttribute | undefined
			for (const attribute of [mesh.instanceMatrix, mesh.instanceColor!, ...(row ? [row] : [])]) {
				attribute.clearUpdateRanges()
				attribute.addUpdateRange(0, mesh.count * attribute.itemSize)
				attribute.needsUpdate = true
			}
		}
	}
}

/** Com'è fatta una persona: ognuno è diverso, e resta sempre uguale a se stesso. */
export interface Look {
	size: number
	broad: number
	skin: number
	hair: number
	shirt: number
	/** Pantaloni, o gonna se `skirt`. */
	cloth: number
	skirt: boolean
	hat: 'straw' | 'scarf' | null
	hatColor: number
	bun: boolean
	woman: boolean
	beard: boolean
	apron: number | null
	/** Il colore del gilè. */
	vest: number | null
	/** Da 0 a 1: quanto ondeggia camminando, e come sta fermo. */
	manner: number
}
const SKINS = [0xe2b08a, 0xc98f66, 0xa9714c, 0x7f5236, 0xd9a078]
const HAIRS = [0x2a1d16, 0x4a3020, 0x7a4e2a, 0xb08a4e, 0x9a9590, 0x5c2f1c]
const SHIRTS = [0xb5503c, 0x4a7098, 0xcfa95a, 0x627f52, 0x8c6480, 0xe6dcc6, 0x3f6a6c, 0xa86a44, 0xd9cdb4]
/** Camicie da fatica, stinte, e fazzoletti che non temono lo sporco. */
const WORN = [0x8a6a50, 0x5a6a78, 0x9a8a6c, 0x6a6a5a, 0x7a4a3c, 0xa89a80]
const KERCHIEFS = [0x6b5638, 0x7a3a30, 0x4a5560, 0x5a5248]
const TROUSERS = [0x54443a, 0x6b5a45, 0x3f4552, 0x7a6a50, 0x4a4a42]
const SKIRTS = [0x7a3f3a, 0x4a5a78, 0x6a6a42, 0x8a6a4a, 0x5a3f5a]
const pick = <T>(list: T[], luck: number) => list[Math.floor(luck * list.length) % list.length]

/** Cosa si mette per lavorare: `rough` i lavori di fatica (tronchi, banchine, reti), `mine` la galleria, `fire` la forgia e la fonderia, `field` i campi sotto il sole. */
export type Trade = 'rough' | 'mine' | 'fire' | 'field' | 'child' | null

export function lookOf(seed: number, trade: Trade = null): Look {
	const luck = (k: number) => hash(seed, k, 77)
	const child = trade === 'child'
	// Dove si scava, si batte il ferro o si sollevano pesi si portano i pantaloni.
	const heavy = trade === 'rough' || trade === 'mine' || trade === 'fire'
	const skirt = !heavy && luck(1) < (child ? 0.4 : 0.55)
	const tied = trade === 'fire' || (!heavy && !child && luck(11) < 0.25)
	// Al buio della galleria e accanto al fuoco niente cappelli di paglia: un fazzoletto, o niente.
	const hat = trade === 'field' ? 'straw' : trade === 'mine' ? 'scarf' : trade === 'fire' ? (luck(2) < 0.5 ? 'scarf' : null) : luck(2) < (child ? 0.15 : 0.45) ? 'straw' : luck(2) < 0.72 ? 'scarf' : null
	const beard = !skirt && !child && luck(10) < (heavy ? 0.7 : 0.45)
	return {
		size: child ? 0.6 + luck(3) * 0.1 : (skirt ? 0.92 : 0.97) + luck(3) * 0.12,
		broad: child ? 1.1 : (heavy ? 1 : 0.9) + luck(4) * (heavy ? 0.18 : 0.28),
		skin: pick(SKINS, luck(5)), hair: pick(HAIRS, luck(6)), shirt: pick(heavy ? WORN : SHIRTS, luck(7)), cloth: pick(skirt ? SKIRTS : TROUSERS, luck(8)),
		skirt, hat, hatColor: pick(heavy ? KERCHIEFS : SHIRTS, luck(9)), bun: skirt && hat !== 'straw', beard,
		// Anche con i pantaloni: chi ha il fazzoletto e niente barba è una donna.
		woman: !child && (skirt || (hat === 'scarf' && !beard)),
		apron: tied ? (trade === 'fire' ? pick([0x6a4a34, 0x5a3c2a, 0x7a5a40], luck(12)) : pick([0xd8cdb8, 0x7a5a40, 0xb8a890], luck(12))) : null,
		vest: !tied && !child && luck(13) < (skirt ? 0.3 : heavy ? 0.7 : 0.5) ? pick([0x4a3526, 0x5b3b32, 0x3c4a3e, 0x3d3f52, 0x6b5638], luck(14)) : null,
		manner: luck(15),
	}
}

/** Come si porta un carico: in testa, in spalla o tra le braccia. */
export interface Load {
	part: Part
	color: number
	hold: 'head' | 'shoulder' | 'arms'
	/** Sta in una cesta. */
	basket?: boolean
}
const inBasket = (part: Part): Load => ({ part, color: WHITE, hold: 'head', basket: true })
const onShoulder = (part: Part, color = WHITE): Load => ({ part, color, hold: 'shoulder' })
const inArms = (part: Part): Load => ({ part, color: WHITE, hold: 'arms' })
const LOADS: Partial<Record<GoodId, Load>> = {
	food: inBasket('fruit'), iron: inBasket('rocks'), nugget: inBasket('nuggets'), cotton: inBasket('bolls'), biscuit: inBasket('biscuits'),
	grain: onShoulder('sheaf'), cane: onShoulder('canes'), flour: onShoulder('sack', 0xf0e6d0), cloth: onShoulder('bolts'), wood: onShoulder('log'), plank: onShoulder('planks'), cannon: onShoulder('gunbarrel'),
	water: onShoulder('keg', 0xb89a74), rum: onShoulder('keg', 0x8f4f2c),
	ration: inArms('rations'), ingot: inArms('ingots'), bullion: inArms('bullion'), jewel: inArms('chest'),
}
/** Le foglie che si portano via dopo aver spazzato. */
export const LITTER = inBasket('litter')
/** Come si porta a mano una merce. Quelle rare stanno in una cassa. */
export const loadOf = (good: GoodId): Load => LOADS[good] ?? inArms('crate')

export type Gesture = 'pick' | 'axe' | 'hammer' | 'scythe' | 'broom' | 'ladle' | 'can' | 'push' | 'rod' | 'gather' | 'lift' | 'talk' | 'wait' | 'drive'
/** Quante volte al secondo si ripete ogni gesto. */
export const PACE: Record<Gesture, number> = { pick: 0.75, axe: 0.85, hammer: 0.95, scythe: 0.62, broom: 0.8, ladle: 0.3, can: 0.4, push: 0.5, rod: 0.12, gather: 0.7, lift: 0.5, talk: 0.35, wait: 0.15, drive: 0.5 }

export interface Pose extends THREE.Vector3Like {
	heading: number
	/** Il passo: null se sta seduto. */
	march: March | null
	gesture: Gesture | null
	/** A che punto è il gesto, in giri. */
	beat: number
	load: Load | null
}

/** Come sta un carico in spalla, e come lo regge il braccio, che gli gira attorno da fuori: mai attraverso. `grips.test.ts` lo misura. */
interface Shouldered {
	/** Di lato, in alto, indietro, e quanto pende in avanti. */
	at: [number, number, number, number]
	/** Dove posa la mano: distanza dal centro, da che parte del giro (0 in cima, positivo in fuori) e quanto avanti. */
	hand: [number, number, number]
	/** Dove sporge il gomito. */
	pole: P
	/** I pesi veri si reggono a due mani: dove posa l'altra, che passa davanti al petto. */
	other?: [number, number, number]
}
export const SHOULDERED: Partial<Record<Part, Shouldered>> = {
	sheaf: { at: [0.235, 1.525, -0.05, -1.85], hand: [0.088, 1, 0.24], pole: [1, -0.9, 0.2] },
	canes: { at: [0.275, 1.575, -0.05, -1.8], hand: [0.11, 1.25, 0.24], pole: [1, -0.5, -0.1] },
	sack: { at: [0.34, 1.56, -0.06, 0.02], hand: [0.2, 1.57, 0.08], pole: [1, -0.5, -0.1] },
	keg: { at: [0.34, 1.62, 0, -0.06], hand: [0.202, 1.57, 0.08], pole: [1, -0.2, 0.1], other: [0.198, -1.85, 0.16] },
	bolts: { at: [0.31, 1.6, -0.06, -0.1], hand: [0.176, 1.75, 0.1], pole: [1, -0.6, 0] },
	log: { at: [0.27, 1.53, -0.06, -0.08], hand: [0.105, 1.4, 0.24], pole: [1, -0.2, 0.1], other: [0.12, -1.9, 0.3] },
	planks: { at: [0.3, 1.54, -0.06, -0.08], hand: [0.155, 1.4, 0.16], pole: [1, -0.3, 0], other: [0.155, -1.7, 0.3] },
	gunbarrel: { at: [0.31, 1.54, -0.04, -0.12], hand: [0.08, 1.4, 0.08], pole: [1, -0.9, 0.2] },
}
/** Ciò che si porta tra le braccia: metà larghezza, e quanto il fondo sta sotto l'origine. Le mani lo reggono da lì. */
const CRADLED: Partial<Record<Part, [number, number]>> = { rations: [0.263, 0.187], ingots: [0.255, 0.202], bullion: [0.255, 0.202], chest: [0.212, 0.187], crate: [0.254, 0.188] }
/** A che altezza sta il fondo di ciò che si porta tra le braccia, in metri. */
const CRADLE = 0.97
/** L'incudine davanti al fabbro: quanto è alta e quanto è avanti, in metri. */
export const ANVIL = { high: 0.945, ahead: 0.98 }
/** L'orlo del carrello della miniera, visto da chi spinge: quanto è avanti e quanto è alto, in metri. */
export const RIM = { ahead: 0.665, high: 1.005 }

const frame = new THREE.Matrix4()
const pelvis = new THREE.Matrix4()
const upper = new THREE.Matrix4()
const skull = new THREE.Matrix4()
const piece = new THREE.Matrix4()
const spin = new THREE.Matrix4()
const swing = new THREE.Euler()
const foot = { z: 0, y: 0, tip: 0, bend: 0 }
const [root, joint, end, aim, side, front, socket, wrist, palm, nail, away, shaft] = Array.from({ length: 12 }, () => new THREE.Vector3())
/** Bacino e busto rispetto alla persona, e il giro contrario. */
const [hipsAt, chestAt, headAt, inward, tool] = Array.from({ length: 5 }, () => new THREE.Matrix4())
const [lean, part, half] = [new THREE.Quaternion(), new THREE.Quaternion(), new THREE.Quaternion()]
const joining = new THREE.Vector3()
const palmAt = new THREE.Matrix4()
const FLAT = new THREE.Quaternion()
const ARMS = [-1, 1].map(s => new THREE.Vector3(ARM[0] * s, ARM[1], 0))
const TAU = Math.PI * 2
const reach = new THREE.Vector3()
const half3 = new THREE.Vector3()
/** Per ogni quarto di spalla: il centro della stoffa a riposo, dalla giuntura; e con il braccio alzato quanto sta in dentro e sotto la giuntura, e quanto più avanti lungo il braccio. */
const CAP = [[-0.029, -0.078, 0.045, 0.08, 0], [-0.004, -0.066, 0.012, 0.022, 0], [0.03, -0.057, 0, 0, 0.045]] as const
/** Lo stesso con il braccio che pende: quanto in dentro e quanto sotto la giuntura. */
const HUNG = [[0.05, 0.09], [0.034, 0.072], [0.016, 0.02]] as const

/** Mette un pezzo disegnato dall'origine in giù tra due punti; `front` dice da che parte sta il suo davanti. */
const bone = (cast: Cast, part: Part, base: THREE.Matrix4, from: THREE.Vector3, to: THREE.Vector3, long: number, hex: number) => {
	aim.subVectors(from, to)
	const real = aim.length()
	aim.divideScalar(real || 1)
	side.crossVectors(aim, front).normalize()
	socket.crossVectors(side, aim)
	cast.put(part, piece.makeBasis(side, aim.multiplyScalar(real / long), socket).setPosition(from).premultiply(base), hex)
}
/** Trova la giuntura in mezzo tra `root` ed `end`, piegata verso `front`; se `end` è troppo lontano lo avvicina. */
const fold = (first: number, second: number, slack = 1.0) => {
	aim.subVectors(end, root)
	const far = aim.length() || 1e-3
	aim.divideScalar(far)
	const reach = Math.max(Math.abs(first - second) + 0.02, Math.min(first + second - 0.002, far))
	if (far > (first + second) * slack) end.copy(root).addScaledVector(aim, (first + second) * slack)
	const along = (first * first + reach * reach - second * second) / (2 * reach)
	socket.copy(front).addScaledVector(aim, -front.dot(aim)).normalize()
	joint.copy(root).addScaledVector(aim, along).addScaledVector(socket, Math.sqrt(Math.max(0, first * first - along * along)))
}

/** Una matrice che porta un osso disegnato fermo in `rest` dove serve: comincia in `from` e punta a `to`. */
const limb = (from: THREE.Vector3, to: THREE.Vector3, long: number, [x, y, z]: P) => {
	aim.subVectors(from, to)
	const real = aim.length()
	aim.divideScalar(real || 1)
	side.crossVectors(aim, front).normalize()
	socket.crossVectors(side, aim)
	return piece.makeBasis(side, aim.multiplyScalar(real / long), socket).setPosition(from).multiply(spin.makeTranslation(-x, -y, -z))
}
/** Il gomito sta giù, in fuori e indietro. */
const LOW: P = [0.55, -0.7, -0.75]

/** Quanto è larga una persona attorno alla vita, con tutto ciò che può avere in mano o in testa. */
export const SPREAD = 2.6
/** Chi pesca ha una canna lunga. */
export const CAST_OUT = 5

/** Disegna una persona nella sua posa, se si vede. */
export function drawPerson(cast: Cast, look: Look, { x, y, z, heading, march, gesture, beat, load }: Pose) {
	const { size, broad, manner } = look
	if (!gaze.meets(x, y + HIP * size, z, (gesture === 'rod' ? CAST_OUT : SPREAD) * size)) return
	/** Quanto si cammina, da 0 a 1, e a che punto si è: a zero il tallone destro tocca terra. */
	const pace = march ? Math.min(1, march.reach / 0.34) : 0
	const round = (march?.phase ?? 0) * TAU
	const stride = Math.cos(round) * pace
	const running = march && march.duty < 0.5 ? 1 : 0
	const turn = beat % 1
	const wave = Math.sin(turn * TAU)
	// Ogni colpo arriva quando il giro finisce: su piano, un attimo fermi, e giù sempre più in fretta. `trail` è il ferro, che resta un po' indietro.
	const swingUp = turn < 0.6 ? smooth(0, 1, turn / 0.6) : turn < 0.7 ? 1 : 1 - ((turn - 0.7) / 0.3) ** 2
	const beatUp = turn < 0.1 ? 0.16 * Math.sin((turn / 0.1) * Math.PI * 0.5) : turn < 0.22 ? 0.16 : turn < 0.66 ? mix(0.16, 1, smooth(0, 1, (turn - 0.22) / 0.44)) : turn < 0.74 ? 1 : 1 - ((turn - 0.74) / 0.26) ** 2.2
	const trail = (up: number, from: number) => (turn < from ? up ** 1.35 : 1 - (1 - up) ** 1.6)
	// Le spalle girano al contrario del bacino, e il busto pende appena in avanti.
	let [bend, twist] = [0.055 * pace + running * 0.13 + (load?.hold === 'arms' ? -0.06 : 0), stride * (0.13 + manner * 0.06)]
	/** Quanto ci si abbassa sulle ginocchia. */
	let sink = 0
	if (gesture === 'scythe') [bend, twist, sink] = [0.34, wave * 0.62, 0.05]
	else if (gesture === 'pick' || gesture === 'axe') [bend, twist, sink] = [0.56 - swingUp * 0.64, -0.1 + swingUp * 0.16, 0.12 - swingUp * 0.1]
	else if (gesture === 'hammer') [bend, twist, sink] = [0.3 - beatUp * 0.2, -0.14 + beatUp * 0.46, 0.05 - beatUp * 0.035]
	else if (gesture === 'gather') [bend, sink] = [0.68 + wave * 0.12, 0.1]
	else if (gesture === 'lift') [bend, sink] = [0.72 * Math.sin(Math.PI * turn), 0.2 * Math.sin(Math.PI * turn)]
	else if (gesture === 'broom') [bend, twist] = [0.16, wave * 0.35]
	else if (gesture === 'push') [bend, twist] = [0.42, stride * 0.06]
	else if (gesture === 'can') [bend, twist] = [0.12, wave * 0.3]
	else if (gesture === 'ladle') bend = 0.2 + wave * 0.06
	else if (gesture === 'wait' || gesture === 'talk') twist = wave * 0.1
	/** Fermi il peso sta ora su una gamba, ora sull'altra. */
	const rest = march && (gesture === 'wait' || gesture === 'talk') ? Math.sin(beat * 2.1 + manner * 9) : 0

	if (march) cast.shade(x, y, z, heading, (look.skirt ? 1.05 : 0.9) * size, 0.95 * size)
	const hip = march ? hipAt(march) - sink : HIP - 0.28
	frame.makeRotationY(heading).setPosition(x, y + (hip - HIP) * size, z)
	frame.multiply(piece.makeScale(size * broad, size, size * broad))
	// A ogni passo il bacino va sopra il piede che appoggia, gira con la gamba che avanza e scende dal lato che è in aria.
	const over = march ? Math.cos(round - march.duty * Math.PI) * pace : 0
	const sway = over * (0.022 + manner * 0.016 + (look.skirt ? 0.008 : 0)) + rest * 0.03
	const roll = over * (0.05 + manner * 0.03) + rest * 0.05
	const about = (matrix: THREE.Matrix4, height: number) => matrix.multiply(piece.makeTranslation(0, -height, 0))
	about(hipsAt.makeRotationFromEuler(swing.set(0, -stride * (0.1 + manner * 0.05), roll, 'YXZ')).setPosition(sway, HIP, 0), HIP)
	// La schiena si raddrizza sopra il bacino: la testa quasi non dondola.
	about(chestAt.makeRotationFromEuler(swing.set(bend + Math.sin(round * 2) * 0.012 * pace, twist, sway * 0.9 - roll * 0.35, 'YXZ')).setPosition(sway, HIP, 0), HIP)
	const nod = gesture === 'talk' ? Math.max(0, wave) * 0.12 : gesture === 'wait' ? Math.sin(beat * 1.3) * 0.05 : gesture === 'push' ? 0.05 : 0
	const glance = gesture === 'wait' ? Math.sin(beat * 2.7 + manner * 5) * 0.55 : 0
	about(headAt.makeRotationFromEuler(swing.set(-bend * 0.45 + nod, -twist * 0.75 + glance, -sway * 0.6 + roll * 0.3, 'YXZ')).setPosition(0, NECK, 0), NECK)
	pelvis.multiplyMatrices(frame, hipsAt)
	upper.multiplyMatrices(frame, chestAt)
	skull.multiplyMatrices(upper, headAt)
	inward.copy(chestAt).invert()

	const put = (part: Part, base: THREE.Matrix4, dx: number, dy: number, dz: number, pitch: number, yaw: number, hex: number) =>
		cast.put(part, piece.makeRotationFromEuler(swing.set(pitch, yaw, 0, 'YXZ')).setPosition(dx, dy, dz).premultiply(base), hex)
	cast.put('belt', pelvis)
	cast.put('head', skull, look.skin)
	// Sotto il fazzoletto i capelli non si vedono.
	if (look.hat !== 'scarf') cast.put('hair', skull, look.hair)
	// Chi porta una cesta in testa tiene il cappello di paglia sulla schiena.
	if (look.hat === 'straw' && load?.hold === 'head') put('straw', upper, 0, 1.12 - 1.72 * Math.cos(1.4), -0.19 + 1.72 * Math.sin(1.4), -1.4, 0, WHITE)
	else if (look.hat) cast.put(look.hat, skull, look.hat === 'scarf' ? look.hatColor : WHITE)
	if (look.bun) cast.put('bun', skull, look.hair)
	if (look.beard) cast.put('beard', skull, look.hair)

	const row = cast.dress()
	cast.bone(row, BONE.chest, chestAt)
	cast.bone(row, BONE.pelvis, hipsAt)
	cast.wear('arms', row, frame, look.skin)
	cast.wear(look.woman ? 'blouse' : 'shirt', row, frame, look.shirt)
	cast.wear(look.skirt ? 'skirt' : 'trousers', row, frame, look.cloth)
	if (look.vest !== null) cast.wear(look.woman ? 'bodice' : 'vest', row, frame, look.vest)
	if (look.apron !== null) cast.wear(look.woman ? 'pinafore' : 'apron', row, frame, look.apron)

	for (const [i, s] of SIDES.entries()) {
		// L'anca segue il bacino, il piede resta dov'è a terra: un po' in fuori, e più vicino al centro quando si cammina.
		root.set(sway + s * HIPS, HIP + s * HIPS * roll, s * HIPS * stride * 0.1)
		let [tip, curl] = [0, 0]
		const splay = s * 0.13
		front.set(splay * 0.8, 0.15, 1)
		if (march) {
			footAt(march.phase + (s < 0 ? 0.5 : 0), march, foot)
			end.set(s * (0.105 - pace * 0.03), foot.y + HIP - hip, foot.z + (gesture === 'scythe' || gesture === 'pick' || gesture === 'axe' ? s * 0.11 : gesture === 'hammer' ? -s * 0.09 : 0))
			;[tip, curl] = [foot.tip, foot.bend]
		} else {
			end.set(s * 0.13, HIP - 0.5, 0.48)
			front.set(0, 1, 0.6)
		}
		fold(THIGH, SHIN, 1.03)
		if (look.skirt || look.apron !== null) {
			// Le ginocchia e gli stinchi spingono la stoffa da dentro: davanti arriva almeno fin dove arrivano loro, e dietro anche.
			const push = (bone: number, { y: at, z: deep }: { y: number; z: number }, ahead: number, behind: number, pitch: number, dy: number, dz: number) => {
				const [far, near] = [Math.max(deep * 0.88, ahead), Math.min(-deep * 0.88, behind)]
				const k = (far - near) / (2 * deep)
				const wide = 1 - Math.max(0, k - 1) * 0.18
				piece.makeRotationX(pitch).setPosition((joint.x - s * 0.095) * 0.6, at + dy, dz + (far + near) / 2).multiply(spin.makeScale(wide, 1, k))
				cast.bone(row, bone + i, piece.multiply(spin.makeTranslation(0, -at, 0)))
			}
			if (march) {
				const knee = joint.z + 0.14
				push(BONE.knee, DRAPE.knee, knee, joint.z - 0.14, 0, 0, 0)
				push(BONE.hem, DRAPE.hem, Math.max(knee - 0.05, end.z + 0.15), Math.min(joint.z - 0.13, end.z - 0.14), 0, 0, 0)
			} else {
				push(BONE.knee, DRAPE.knee, 0, 0, -1.1, joint.y - DRAPE.knee.y - 0.02, joint.z + 0.02)
				push(BONE.hem, DRAPE.hem, 0, 0, -0.25, end.y - DRAPE.hem.y + 0.08, end.z - 0.02)
			}
		}
		// Sotto una gonna si vedono solo gli scarponi.
		if (!look.skirt) {
			cast.bone(row, BONE.thigh + i, limb(root, joint, THIGH, [s * HIPS, HIP, 0]))
			cast.bone(row, BONE.shin + i, limb(joint, end, SHIN, [s * HIPS, SEAT.knee, 0]))
		}
		// Il piede si piega dove si piegano le dita.
		piece.makeRotationFromEuler(swing.set(tip, splay, 0, 'YXZ')).setPosition(end.x, end.y, end.z).premultiply(frame)
		cast.put('boot', piece)
		cast.put('toe', piece.multiply(spin.makeRotationX(-curl).setPosition(0, -ANKLE, BALL)))
	}

	/** Dal polso, che sta in `palm`, trova gomito e spalla: la spalla sale con il braccio e va avanti con lui. `pole` è dove sporge il gomito. */
	const bent = (s: number, [px, py, pz]: P) => {
		aim.set(palm.x - s * SHOULDERS, palm.y - SHOULDER, palm.z)
		const far = aim.length() || 1
		const lift = smooth(0.1, 1, aim.y / far)
		root.set(s * (SHOULDERS - 0.03 * lift), SHOULDER + 0.07 * lift, 0.05 * Math.max(0, aim.z / far) * smooth(0.35, 0.6, far))
		end.copy(palm)
		front.set(s * px, py, pz)
		fold(UPPER, FORE, 1.12)
	}
	/** Disegna braccio e mano: `away` è il verso del dorso, `nail` quello delle dita. */
	const arm = (s: number, grip: Grip, pole: P) => {
		const hold = HOLDS[`${grip}${s < 0 ? 'L' : 'R'}`]
		palm.addScaledVector(away, hold.out).addScaledVector(nail, hold.down)
		bent(s, pole)
		const i = s > 0 ? 1 : 0
		lean.setFromUnitVectors(ARMS[i], aim.subVectors(joint, root).normalize())
		// La spalla gira un quarto alla volta, così la manica resta larga anche con il braccio alzato. Quando sale, il centro della stoffa segue l'osso: dal petto alla spalla e poi dentro il braccio.
		const raised = smooth(-0.45, 0.5, aim.y)
		const hung = smooth(-0.45, -0.85, aim.y)
		reach.copy(aim)
		for (let k = 1; k <= 4; k++) {
			part.slerpQuaternions(FLAT, lean, mix(k / 4, (k / 4) ** 0.7, raised))
			joining.set(s * SHOULDERS, SHOULDER, 0).lerp(root, k / 4)
			if (k < 4) {
				const [ox, oy, inside, under, along] = CAP[k - 1]
				// Con il braccio giù la spalla resta raccolta contro il busto, invece di gonfiarsi in fuori.
				const [closer, lower] = HUNG[k - 1]
				aim.set(root.x - s * mix(closer, inside, raised), root.y - mix(lower, under, raised), root.z).addScaledVector(reach, along).sub(half3.set(s * ox, oy, 0).applyQuaternion(part))
				joining.lerp(aim, Math.max(raised, hung))
			}
			cast.bone(row, BONE.shoulder + (k - 1) * 2 + i, piece.makeRotationFromQuaternion(part).setPosition(joining).multiply(spin.makeTranslation(-s * SHOULDERS, -SHOULDER, 0)).premultiply(chestAt))
		}
		side.copy(away).multiplyScalar(s)
		aim.copy(nail).negate()
		socket.crossVectors(side, aim)
		palmAt.makeBasis(side, aim, socket)
		// Il polso si piega in tre passi, dall'avambraccio alla mano, e la pelle gli va dietro.
		side.subVectors(joint, end)
		const long = side.length()
		lean.setFromUnitVectors(aim, side.divideScalar(long))
		for (let k = 0; k < 3; k++) {
			piece.makeRotationFromQuaternion(part.slerpQuaternions(lean, FLAT, k / 2)).multiply(palmAt)
			if (!k) piece.scale(socket.set(1, long / FORE, 1))
			cast.bone(row, BONE.wrist + k * 2 + i, piece.setPosition(end).premultiply(chestAt))
		}
		// E il gomito in due, fino al braccio dentro la manica.
		part.setFromUnitVectors(side, aim.subVectors(root, joint).normalize())
		for (let k = 1; k < 3; k++) {
			half.slerpQuaternions(FLAT, part, k / 2).multiply(lean)
			piece.makeRotationFromQuaternion(half).multiply(palmAt).setPosition(joint).multiply(spin.makeTranslation(0, -FORE, 0))
			cast.bone(row, BONE.wrist + 4 + k * 2 + i, piece.premultiply(chestAt))
		}
		cast.put(`${grip}${s < 0 ? 'L' : 'R'}`, piece.copy(palmAt).setPosition(end).premultiply(upper), look.skin)
	}
	/** Appoggia il palmo su un punto del busto: `out` è la faccia che tocca, `fingers` dove puntano le dita. */
	const press = (s: number, at: THREE.Vector3Like, out: THREE.Vector3Like, fingers: THREE.Vector3Like, grip: Grip = 'open', pole = LOW) => {
		away.copy(out).normalize()
		nail.copy(fingers).addScaledVector(away, -away.dot(fingers)).normalize()
		palm.copy(at).addScaledVector(away, PRESS.out).addScaledVector(nail, -PRESS.down)
		arm(s, grip, pole)
	}
	/** Chiude il pugno attorno a un manico che passa in `at` lungo `along`, dalla parte del pollice: la mano gira con il manico, e il polso cade dalla parte del gomito. */
	const grasp = (s: number, at: THREE.Vector3Like, along: THREE.Vector3Like, pole = LOW) => {
		shaft.copy(along).normalize()
		palm.copy(at)
		bent(s, pole)
		nail.subVectors(palm, joint)
		nail.addScaledVector(shaft, -shaft.dot(nail)).normalize()
		away.crossVectors(shaft, nail).multiplyScalar(s)
		palm.addScaledVector(away, FIST.out).addScaledVector(nail, -FIST.down)
		arm(s, 'fist', pole)
	}
	/** Un braccio che pende girato di `pitch`, piegato al gomito di `crook`; la mano segue morbida, con un attimo di ritardo. */
	const hang = (s: number, pitch: number, crook: number, inwards = 0, flex = 0) => {
		const long = (UPPER + FORE) * (1 - crook)
		palm.set(s * (SHOULDERS + (look.skirt ? 0.085 : 0.05) - inwards * long), SHOULDER - Math.cos(pitch) * long, -Math.sin(pitch) * long)
		bent(s, [0.35, -0.7, -0.75])
		nail.subVectors(end, joint).normalize()
		nail.z += flex
		nail.x -= s * 0.12
		nail.normalize()
		away.set(s, 0, 0.12).addScaledVector(nail, -nail.x * s - nail.z * 0.12).normalize()
		arm(s, 'rest', [0.35, -0.7, -0.75])
	}
	/** Camminando le braccia seguono le spalle con un attimo di ritardo, e in avanti il gomito si piega di più. */
	const stroll = (s: number) => {
		const back = Math.cos(round - 0.35) * pace * s
		hang(s, back * (0.42 + manner * 0.16 + running * 0.35) - 0.06, 0.012 + Math.max(0, -back) * 0.04 + running * 0.13, pace * (look.skirt ? 0 : 0.05), 0.12 + Math.cos(round - 1.3) * pace * s * 0.22)
	}
	/** Un punto fermo rispetto ai piedi, in metri, visto dal busto. */
	const fixed = (px: number, high: number, ahead: number) => aim.set(px, high / size - (hip - HIP), ahead / (size * broad)).applyMatrix4(inward).clone()
	const akimbo = (s: number) => press(s, { x: s * (look.vest !== null ? 0.212 : 0.192), y: 0.965, z: 0.02 }, { x: s, y: 0.12, z: 0.12 }, { x: 0, y: -0.5, z: 0.86 }, 'open', [1, 0.1, -0.55])

	if (load) {
		if (load.hold === 'head') {
			const top = 1.9
			if (load.basket) put('basket', skull, 0, top, 0.01, 0, 0, WHITE)
			put(load.part, skull, 0, top, 0.01, 0, 0, load.color)
			// La mano tiene la cesta dall'orlo: il palmo fuori, le dita sopra. Il gomito sta in fuori e l'avambraccio sale. Chi è meno sicuro usa tutte e due le mani.
			const steady = (s: number) => {
				away.set(0.978 * s, 0, 0.208)
				nail.set(away.x * 0.3, 1, away.z * 0.3).normalize()
				palm.copy(away).multiplyScalar(BRIM.wide).add(wrist.set(0, top + BRIM.high, 0.01))
				// Il dorso guarda in fuori, a squadra con le dita.
				away.addScaledVector(nail, -away.dot(nail)).normalize()
				palm.addScaledVector(away, LIP.out).addScaledVector(nail, -LIP.down).applyMatrix4(headAt)
				for (const way of [away, nail]) way.transformDirection(headAt)
				arm(s, 'basket', [1, 0.1, 0.35])
			}
			steady(1)
			if (manner < 0.5) steady(-1)
			else stroll(-1)
			return
		}
		if (load.hold === 'shoulder') {
			// Poggia sulla spalla, accanto al collo; il braccio gira attorno al carico e la mano aperta lo tiene da sopra.
			const { at: [wide, high, back, pitch], hand: [r, around, ahead], pole, other } = (SHOULDERED[load.part] ?? SHOULDERED.log)!
			put(load.part, upper, wide, high, back, pitch, 0, load.color)
			const grip = load.part as Grip
			const upright = load.part === 'sheaf' || load.part === 'canes'
			const [uy, uz] = upright ? [-Math.cos(pitch), -Math.sin(pitch)] : [-Math.sin(pitch), Math.cos(pitch)]
			const centre = { x: wide, y: high + uy * ahead, z: back + uz * ahead }
			const [sin, cos] = [Math.sin(around), Math.cos(around)]
			press(1, { x: wide + sin * r, y: centre.y + cos * r, z: centre.z }, { x: sin, y: cos, z: 0 }, { x: -cos, y: sin, z: 0.3 }, grip, pole)
			if (!other) return stroll(-1)
			const [far, turned, on] = other
			const [a, c] = [Math.sin(turned), Math.cos(turned)]
			return press(-1, { x: wide + a * far, y: high + uy * on + c * far, z: back + uz * on }, { x: a, y: c, z: 0 }, { x: c, y: -a, z: 0.6 }, grip, [0.5, -1, 0.25])
		}
		// Lo scrigno sta un po' più avanti: il coperchio aperto non deve toccare il petto.
		const ahead = (load.part === 'chest' ? 0.43 : 0.37) + (look.woman ? 0.05 : 0)
		const [wide, deep] = CRADLED[load.part] ?? CRADLED.crate!
		put(load.part, upper, 0, CRADLE + deep, ahead, 0, 0, load.color)
		// Il palmo sta sul fianco e le dita, piegate alle nocche, reggono il fondo da sotto.
		for (const s of SIDES) {
			palm.set(s * (wide + HOLD.out), CRADLE + HOLD.up, ahead - 0.04)
			away.set(s, 0, 0)
			nail.set(0, -1, 0.22).normalize()
			arm(s, load.part as Grip, [1, 0, -0.15])
		}
		return
	}
	/** Un attrezzo messo in `at`, girato di `pitch` e `yaw` rispetto al busto; ogni mano stringe un punto del manico, sempre lo stesso. */
	const wield = (part: Part, [ox, oy, oz]: P, [pitch, yaw]: [number, number], grips: [s: number, at: P, along?: P, pole?: P][], base = upper) => {
		tool.makeRotationFromEuler(swing.set(pitch, yaw, 0, 'YXZ')).setPosition(ox, oy, oz)
		cast.put(part, piece.multiplyMatrices(base, tool), WHITE)
		if (base === frame) tool.premultiply(inward)
		for (const [s, at, along = [0, 0, 1], pole] of grips) grasp(s, wrist.fromArray(at).applyMatrix4(tool), aim.fromArray(along).transformDirection(tool).clone(), pole)
	}
	if (gesture === 'pick' || gesture === 'axe') {
		// Le mani non lasciano mai la presa: una in fondo al manico, l'altra a metà. Salgono insieme sopra la testa e tornano giù insieme.
		const [tail, high] = [0.42, 0.7]
		const angle = 0.34 - trail(swingUp, 0.65) * 2.6
		const [mx, my, mz] = [0.02 + swingUp * 0.05, mix(1.0, 1.7, swingUp), mix(0.37, 0.3, swingUp) + 0.1 * Math.sin(Math.PI * swingUp)]
		const middle = (tail + high) / 2
		const pole: P = [mix(0.7, 0.9, swingUp), mix(-0.7, -0.35, swingUp), mix(-0.6, 0.35, swingUp)]
		wield(gesture, [mx, my + Math.sin(angle) * middle, mz - Math.cos(angle) * middle], [angle, 0], [[1, [0, 0, high], undefined, pole], [-1, [0, 0, tail], undefined, pole]])
	} else if (gesture === 'hammer') {
		// Una mano tiene il ferro sull'incudine con le tenaglie, l'altra alza la mazza fin sopra la spalla e la lascia cadere.
		const [angle, yaw, grip] = [0.04 - trail(beatUp, 0.7) * 2.15, mix(-0.3, 0.12, beatUp), 0.52]
		const d = [Math.sin(yaw) * Math.cos(angle), -Math.sin(angle), Math.cos(yaw) * Math.cos(angle)]
		// In fondo al colpo la bocca della mazza è ferma sul ferro, in mezzo all'incudine, per chiunque la batta.
		const [face, ahead] = [ANVIL.high / size + HIP - hip, ANVIL.ahead / (size * broad)]
		const blow = [-d[0] * (1 - grip), face + 0.21 - d[1] * (1 - grip), ahead - d[2] * (1 - grip)]
		const at = [mix(blow[0], 0.4, beatUp), mix(blow[1], 1.62, beatUp), mix(blow[2], 0.2, beatUp) + 0.08 * Math.sin(Math.PI * beatUp)]
		wield('hammer', [at[0] - d[0] * grip, at[1] - d[1] * grip, at[2] - d[2] * grip], [angle, yaw], [[1, [0, 0, grip], undefined, [mix(0.6, 0.9, beatUp), -0.7, mix(-0.75, -0.2, beatUp)]]], frame)
		const slant = 0.32
		wield('tongs', [-Math.sin(slant) * 0.78, face + 0.022, ahead - Math.cos(slant) * 0.78], [0, slant], [[-1, [0, 0, 0], undefined, [0.7, -0.7, -0.5]]], frame)
	} else if (gesture === 'scythe') wield('scythe', [0, SHOULDER - 0.35, -0.04], [0, 0], [[1, [-0.055, 0.2118, 0.3318], [-0.17, 0.02, 0.02]], [-1, [-0.09, 0.0985, 0.5035], [0.17, -0.02, -0.02]]])
	else if (gesture === 'broom') wield('broom', [0, SHOULDER - 0.35, 0.16], [0, 0], [[1, [0, 0.235, 0.1144], [0, 0.3, -0.205]], [-1, [0, 0, 0.275], [0, 0.3, -0.205]]])
	else if (gesture === 'ladle') wield('ladle', [0, SHOULDER - 0.35, 0.02], [0, 0], [[1, [0, 0.1187, 0.2], [0, -0.587, 1.6]], [-1, [0, 0.027, 0.45], [0, -0.587, 1.6]]])
	else if (gesture === 'can') {
		wield('can', [0.16, SHOULDER - 0.28, -0.22], [0.42, 0], [[1, [0, 0.32, 0.62]]])
		hang(-1, -0.15, 0.06)
	} else if (gesture === 'rod') wield('rod', [0.04, SHOULDER - 0.35, -0.06], [wave * 0.05, 0], [[1, [0, 0.03, 0.33], [0, 0.13, 0.204]], [-1, [0, 0.16, 0.534], [0, 0.13, 0.204]]])
	else if (gesture === 'gather') for (const s of SIDES) hang(s, -0.75 + s * wave * 0.35, 0.05 + Math.max(0, s * wave) * 0.15, 0.2)
	else if (gesture === 'lift') for (const s of SIDES) hang(s, -0.35 - 0.6 * Math.sin(Math.PI * turn), 0.06, 0.1)
	else if (gesture === 'talk') {
		// Una mano racconta, l'altra sta sul fianco o segue.
		const tell = (s: number, up: number) => press(s, { x: s * 0.25, y: 1.1 + up * 0.14, z: 0.31 + up * 0.06 }, { x: s * 0.5, y: -0.75, z: 0.2 }, { x: s * 0.1, y: 0.35, z: 0.9 }, 'rest')
		tell(1, Math.max(0, wave))
		if (manner < 0.5) akimbo(-1)
		else tell(-1, Math.max(0, -wave) * 0.8 - 0.3)
	} else if (gesture === 'push') {
		// Le dita agganciano l'orlo del carrello, che sta fermo rispetto ai piedi e non al busto che dondola.
		const [up, fore] = [aim.set(0, 1, 0).transformDirection(inward).clone(), aim.set(0, 0, 1).transformDirection(inward).clone()]
		for (const s of SIDES) press(s, fixed(s * 0.18, RIM.high, RIM.ahead), up, fore, 'push', [0.8, -0.6, -0.3])
	} else if (gesture === 'drive') for (const s of SIDES) grasp(s, { x: s * 0.13, y: 1.06, z: 0.38 }, { x: 0, y: 1, z: 0.35 })
	else if (gesture === 'wait' && manner > 0.6) for (const s of SIDES) akimbo(s)
	else for (const s of SIDES) stroll(s)
}

/** Una bestia da tiro: `walked` muove le zampe, `pitch` la inclina in salita. */
export interface Beast {
	horse: boolean
	coat: number
	size: number
}
export function drawBeast(cast: Cast, { horse, coat, size }: Beast, { x, y, z }: THREE.Vector3Like, heading: number, pitch: number, walked: number, gait: number, time: number) {
	const trot = walked / (TROT * size)
	frame.makeRotationFromEuler(swing.set(pitch, heading, 0, 'YXZ')).setPosition(x, y + (Math.cos(trot * Math.PI * 4) - 1) * 0.012 * gait, z).multiply(piece.makeScale(size, size, size))
	cast.put('beast', frame, coat)
	cast.shade(x, y, z, heading, 1.1 * size, 2.6 * size)
	// La testa segue il passo, e da fermo ogni tanto si abbassa.
	const nod = (1 - gait) * Math.max(0, Math.sin(time * 0.3 + coat)) * 0.5
	cast.put(horse ? 'horse' : 'muzzle', piece.makeRotationX(Math.sin(trot * Math.PI * 4) * 0.05 * gait + nod).setPosition(0, 1.7 - nod * 0.1, 1.02).premultiply(frame), coat)
	for (const [sx, sz, turn] of HOOVES) {
		const { lean, long } = hoofAt(trot + turn, CROUP, gait)
		// Lo zoccolo dov'è al suo passo, e in mezzo la giuntura: davanti si piega in avanti, dietro all'indietro.
		root.set(sx, CROUP, sz)
		end.set(sx, CROUP - Math.cos(lean) * long * (CROUP - 0.012), sz + Math.sin(lean) * long * CROUP)
		front.set(0, 0, sz > 0 ? 1 : -1)
		fold(CANNON, CANNON)
		front.set(0, 0, 1)
		bone(cast, sz > 0 ? 'foreleg' : 'haunch', frame, root, joint, CANNON, coat)
		bone(cast, 'shank', frame, joint, end, CANNON, coat)
	}
}
/** Dove sono attaccate le zampe, e l'ordine in cui si alzano: dietro, davanti, poi l'altro lato. */
const CROUP = 0.94
/** Metà zampa. */
const CANNON = 0.476
const HOOVES = [[-0.16, 0.5, 0.25], [0.16, 0.5, 0.75], [-0.17, -0.62, 0], [0.17, -0.62, 0.5]]
