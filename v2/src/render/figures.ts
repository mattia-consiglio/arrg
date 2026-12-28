import * as THREE from 'three'
import type { GoodId } from '../sim/types'
import { Builder, type Paint } from './builder'
import { cart, casting, ore } from './buildings'
import type { IslandMaterials } from './islandSkin'
import type { P } from './sculpt'
import { hash } from './voxel'
import { ANKLE, footAt, hipAt, hoofAt, SHIN, THIGH, TROT, type March } from './gait'

/** I corpi di chi vive sulle isole: persone, asini, carretti e gabbiani, fatti di pezzi disegnati tutti insieme. */

/** Da dove partono le gambe e le braccia. */
const HIP = 0.86
const SHOULDER = 1.36
const SIDES = [-1, 1]
/** Dalla spalla al palmo. */
const ARM = 0.6
const WHITE = 0xffffff
const WOOD: Paint = { skin: 'plank', color: 0x7a5c3c }

/** Una testa di asino o di cavallo: cambia solo quanto sono lunghe le orecchie. */
const muzzle = (ears: number) => (b: Builder) => {
	const coat: Paint = { skin: 'plaster', color: WHITE, foot: 0.8 }
	b.tube([[0, 0.02, -0.1], [0, -0.02, 0.12], [0, -0.16, 0.42]], t => 0.15 - t * 0.045, 8, 4, coat)
	b.blob([0, -0.18, 0.44], [0.11, 0.1, 0.1], 1, 0, 1, { skin: 'plaster', color: 0xe8e0d6 })
	for (const s of SIDES) {
		b.tube([[s * 0.08, 0.1, -0.02], [s * 0.14, ears * 0.62, -0.08], [s * 0.16, ears, -0.06]], t => 0.05 * Math.sin(Math.PI * (0.25 + t * 0.72)) + 0.01, 5, 4, coat)
		b.blob([s * 0.125, 0, 0.12], [0.025, 0.03, 0.03], 0, 0, 1, { skin: 'plain', color: 0x17130f })
	}
}

/** Le parti. Le bianche prendono il colore di ognuno. */
const PARTS = {
	torso: (b: Builder) => {
		b.lathe([0, 0.78, 0], [[0.2, 0], [0.24, 0.12], [0.22, 0.28], [0.29, 0.5], [0.24, 0.62], [0.09, 0.68]], 9, { skin: 'plaster', color: WHITE, foot: 0.72 })
		for (const s of SIDES) b.blob([s * 0.29, SHOULDER - 0.03, 0], [0.12, 0.13, 0.13], 1, 0, 1, { skin: 'plaster', color: 0xf4f4f4 })
		b.lathe([0, 0.84, 0], [[0.255, 0], [0.255, 0.09]], 9, { skin: 'plain', color: 0x3c2a1e }, false)
	},
	head: (b: Builder) => {
		b.lathe([0, 1.42, 0], [[0.08, 0], [0.08, 0.1]], 7, { skin: 'plain', color: 0xe8e8e8 }, false)
		b.blob([0, 1.63, 0.02], [0.17, 0.2, 0.18], 1, 0, 1, { skin: 'plain', color: WHITE, foot: 0.7 })
		b.blob([0, 1.62, 0.19], [0.035, 0.045, 0.04], 0, 0, 1, { skin: 'plain', color: 0xf0f0f0 })
	},
	straw: (b: Builder) => {
		b.lathe([0, 1.7, 0], [[0.42, 0], [0.24, 0.07], [0.19, 0.09], [0.17, 0.24], [0.08, 0.28]], 11, { skin: 'plank', color: 0xe0bd76 })
		b.lathe([0, 1.78, 0], [[0.2, 0], [0.19, 0.05]], 11, { skin: 'plain', color: 0x7a3b2c }, false)
	},
	hair: (b: Builder) => b.blob([0, 1.69, -0.04], [0.19, 0.18, 0.19], 1, 0.12, 2, { skin: 'plaster', color: WHITE, foot: 0.7 }),
	scarf: (b: Builder) => {
		b.lathe([0, 1.64, 0], [[0.19, 0], [0.2, 0.06], [0.17, 0.17], [0.08, 0.24]], 10, { skin: 'plaster', color: WHITE })
		b.blob([0, 1.63, -0.2], [0.07, 0.11, 0.07], 0, 0.1, 1, { skin: 'plaster', color: 0xe8e8e8 })
	},
	bun: (b: Builder) => b.blob([0, 1.78, -0.2], [0.09, 0.09, 0.09], 1, 0.1, 3, { skin: 'plaster', color: WHITE, foot: 0.7 }),
	beard: (b: Builder) => b.blob([0, 1.52, 0.11], [0.13, 0.13, 0.09], 1, 0.15, 4, { skin: 'plaster', color: WHITE, foot: 0.7 }),
	skirt: (b: Builder) => b.lathe([0, 0.16, 0], [[0.42, 0], [0.34, 0.35], [0.22, 0.74]], 11, { skin: 'plaster', color: WHITE, foot: 0.55 }, false),
	apron: (b: Builder) => {
		b.poly([[-0.17, 0.45, 0.31], [0.17, 0.45, 0.31], [0.15, 0.9, 0.26], [-0.15, 0.9, 0.26]], { skin: 'plaster', color: WHITE, foot: 0.8 })
		b.poly([[-0.15, 0.9, 0.26], [0.15, 0.9, 0.26], [0.11, 1.26, 0.3], [-0.11, 1.26, 0.3]], { skin: 'plaster', color: WHITE })
	},
	// Le gambe hanno il ginocchio: coscia, stinco e scarpa si muovono ognuno per conto suo.
	thigh: (b: Builder) => b.tube([[0, 0.04, 0], [0, -0.2, 0.012], [0, -THIGH, 0]], t => 0.115 - t * 0.022, 7, 3, { skin: 'plaster', color: WHITE }),
	shin: (b: Builder) => {
		b.blob([0, 0, 0], [0.093, 0.09, 0.093], 1, 0, 1, { skin: 'plaster', color: WHITE })
		b.tube([[0, 0, 0], [0, -0.18, -0.014], [0, -SHIN, 0]], t => 0.09 - t * 0.02, 7, 3, { skin: 'plaster', color: WHITE })
	},
	shoe: (b: Builder) => {
		b.tube([[0, 0.09, 0], [0, -0.03, 0]], () => 0.082, 7, 2, { skin: 'plain', color: 0x5c4332 })
		b.box([0, -ANKLE / 2, 0.05], [0.15, ANKLE, 0.29], { skin: 'plain', color: 0x4f3a2c })
	},
	arm: (b: Builder) => {
		b.tube([[0, 0, 0], [0, -0.28, -0.02], [0, -0.54, 0.02]], t => 0.07 - t * 0.02, 6, 3, { skin: 'plain', color: 0xf4f4f4 })
		b.blob([0, -0.6, 0.02], [0.06, 0.08, 0.07], 0, 0, 1, { skin: 'plain', color: WHITE, foot: 0.9 })
	},
	// Gli attrezzi partono dalle mani, lungo `z`.
	pick: (b: Builder) => {
		b.beam([0, 0, 0.3], [0, 0, 1.55], 0.06, 0.06, WOOD)
		b.tube([[0, -0.38, 1.36], [0, 0, 1.52], [0, 0.38, 1.36]], t => 0.02 + 0.045 * Math.sin(Math.PI * t), 5, 6, { skin: 'plain', color: 0x59646c })
	},
	axe: (b: Builder) => {
		b.beam([0, 0, 0.3], [0, 0, 1.4], 0.06, 0.06, WOOD)
		b.poly([[0.02, -0.02, 1.18], [0.02, -0.02, 1.4], [0.02, -0.34, 1.5], [0.02, -0.34, 1.08]], { skin: 'plain', color: 0xc4ced4 })
		b.box([0, -0.06, 1.29], [0.08, 0.14, 0.18], { skin: 'plain', color: 0x6a747a }, 'y', true)
	},
	hammer: (b: Builder) => {
		b.beam([0, 0, 0.42], [0, 0, 1.05], 0.05, 0.05, WOOD)
		b.box([0, -0.15, 1], [0.13, 0.3, 0.15], { skin: 'plain', color: 0x3f4248 }, 'y', true)
	},
	scythe: (b: Builder) => {
		b.tube([[0.1, 0.35, 0.1], [0, -0.05, 0.7], [0.05, -0.5, 1.3]], () => 0.032, 5, 5, WOOD)
		b.tube([[0.05, -0.52, 1.32], [-0.35, -0.53, 1.45], [-0.85, -0.52, 1.25]], t => 0.055 * (1 - t * 0.85), 4, 7, { skin: 'plain', color: 0xd0d9de })
	},
	/** Una scopa di saggina: manico dritto, legatura rossa e un ventaglio largo di setole. */
	broom: (b: Builder) => {
		b.beam([0, 0.55, -0.1], [0, -0.5, 0.62], 0.05, 0.05, WOOD)
		b.tube([[0, -0.4, 0.55], [0, -0.52, 0.63], [0, -0.6, 0.69]], t => 0.07 + t * 0.03, 7, 3, { skin: 'plain', color: 0x9a3a2a })
		for (let i = 0; i < 15; i++) {
			const side = (i / 14 - 0.5) * 0.74
			const back = (i % 3) * 0.05 - 0.05
			b.tube([[side * 0.2, -0.55, 0.66 + back * 0.5], [side * 0.7, -0.78, 0.82 + back], [side, -1.02 + Math.abs(side) * 0.12, 0.97 + back * 1.6]], t => 0.036 - t * 0.012, 4, 3, { skin: 'plank', color: i % 2 ? 0xe0b85e : 0xc99a44, foot: 0.75 })
		}
	},
	/** L'annaffiatoio, con il becco in avanti. */
	can: (b: Builder) => {
		const tin: Paint = { skin: 'plain', color: 0x7f8f96 }
		b.lathe([0, -0.2, 0.62], [[0.15, 0], [0.16, 0.05], [0.13, 0.32], [0.04, 0.34]], 9, tin)
		b.tube([[0, -0.12, 0.74], [0, 0.02, 0.95], [0, 0.2, 1.12]], t => 0.045 - t * 0.012, 6, 4, tin)
		b.lathe([0, 0.18, 1.12], [[0.03, 0], [0.09, 0.06]], 7, tin)
		b.tube([[0, 0.1, 0.5], [0, 0.32, 0.56], [0, 0.14, 0.72]], () => 0.022, 5, 6, tin)
	},
	/** Una foglia secca. */
	dead: (b: Builder) => b.leaf([[-0.13, 0, 0], [0, 0.03, -0.07], [0.15, 0.05, 0], [0, 0.02, 0.07]], [0, 1, 0], 'plain', WHITE, [0, 0, 0, 0], [0.8, 1, 1.15, 0.95]),
	ladle: (b: Builder) => {
		b.beam([0, 0.1, 0.25], [0, -0.45, 1.75], 0.045, 0.045, { skin: 'plain', color: 0x4a4d53 })
		b.lathe([0, -0.6, 1.85], [[0.06, 0], [0.16, 0.12], [0.15, 0.13], [0.05, 0.06]], 8, { skin: 'plain', color: 0x4a4d53 })
	},
	rod: (b: Builder) => {
		b.tube([[0, 0, 0.3], [0, 0.9, 1.6], [0, 1.25, 2.9]], t => 0.03 - t * 0.02, 4, 6, { skin: 'plank', color: 0xb08a50 })
		b.beam([0, 1.25, 2.9], [0, -2.1, 3], 0.012, 0.012, { skin: 'plain', color: 0xeae6da })
	},
	// I carichi: il centro è dove li tengono le mani, o la testa.
	basket: (b: Builder) => b.lathe([0, -0.06, 0], [[0.2, 0], [0.33, 0.24], [0.36, 0.26], [0.34, 0.3]], 10, { skin: 'plank', color: 0xa98050, foot: 0.6 }, false),
	heap: (b: Builder) => {
		for (let i = 0; i < 7; i++) b.blob([Math.sin(i * 2.4) * (i ? 0.17 : 0), i ? 0.22 : 0.29, Math.cos(i * 2.4) * (i ? 0.17 : 0)], [0.12, 0.11, 0.12], 0, 0.2, i, { skin: 'plaster', color: WHITE, foot: 0.6 })
	},
	sack: (b: Builder) => b.blob([0, 0, 0], [0.27, 0.22, 0.42], 1, 0.2, 5, { skin: 'plaster', color: WHITE, foot: 0.7 }),
	crate: (b: Builder) => {
		b.box([0, -0.2, 0], [0.5, 0.4, 0.42], { skin: 'plank', color: WHITE, foot: 0.75 }, 'x', true)
		for (const y of [-0.21, 0.15]) b.box([0, y, 0], [0.54, 0.07, 0.46], { skin: 'plank', color: 0xb8a48c }, 'x', true)
	},
	keg: (b: Builder) => {
		b.at(0, 0, 0, 0, () => {
			b.lathe([0, -0.38, 0], [[0.02, 0], [0.2, 0], [0.26, 0.24], [0.26, 0.5], [0.2, 0.76], [0.02, 0.76]], 10, { skin: 'plank', color: WHITE })
			for (const y of [-0.22, 0.16]) b.lathe([0, y, 0], [[0.262, 0], [0.265, 0.06]], 10, { skin: 'plain', color: 0x4a4a4c }, false)
		}, [Math.PI / 2, 0])
	},
	log: (b: Builder) => {
		b.tube([[0, 0, -1.15], [0, 0, 0], [0, 0, 1.15]], () => 0.14, 7, 1, { skin: 'bark', color: 0x8a6a4a })
		for (const s of SIDES) b.blob([0, 0, s * 1.15], [0.13, 0.13, 0.02], 0, 0, 1, { skin: 'plain', color: 0xe0b983, foot: 1 })
	},
	planks: (b: Builder) => {
		for (let i = 0; i < 3; i++) b.box([0.02 * i, -0.1 + i * 0.08, 0], [0.34, 0.06, 2.3], { skin: 'plank', color: i % 2 ? 0xd2aa74 : 0xc39a64 }, 'z', true)
	},
	/** Un covone: spighe o canne legate in mezzo. */
	sheaf: (b: Builder) => {
		for (let i = 0; i < 12; i++) {
			const [a, r] = [i * 2.4, 0.05 + (i % 4) * 0.04]
			const [x, z] = [Math.sin(a) * r, Math.cos(a) * r]
			b.leaf([[x * 2.2 - 0.04, -0.5, z * 2.2], [x * 2.2 + 0.04, -0.5, z * 2.2], [x + 0.03, 0, z], [x * 3 + 0.05, 0.62, z * 3], [x * 3 - 0.05, 0.62, z * 3], [x - 0.03, 0, z]], [Math.sin(a), 0.6, Math.cos(a)], 'plain', WHITE, [0, 0, 0, 0, 0, 0], [0.55, 0.55, 0.75, 1.15, 1.15, 0.75])
		}
		b.lathe([0, -0.05, 0], [[0.17, 0], [0.17, 0.08]], 8, { skin: 'plain', color: 0x8a6a3a }, false)
	},
	/** Un ceppo con il pezzo da battere. */
	block: (b: Builder) => {
		b.lathe([0, -0.2, 0], [[0.42, 0], [0.36, 0.3], [0.36, 0.8], [0.02, 0.81]], 9, { skin: 'bark', color: 0x7a5c42, foot: 0.7 })
		b.box([0, 0.61, 0], [0.8, 0.14, 0.3], { skin: 'plain', color: 0x4a4e55 })
	},
	/** Una porta spalancata: il buio di casa e il battente contro il muro. */
	doorway: (b: Builder) => {
		b.box([0, 0, 0.09], [0.86, 1.5, 0.02], { skin: 'plain', color: 0x14100d }, 'y')
		b.box([0.88, 0, 0.12], [0.84, 1.5, 0.06], { skin: 'plank', color: 0x6b4a2e }, 'y')
	},

	// L'asino, col muso verso `z`. Lo zoccolo è a zero.
	beast: (b: Builder) => {
		const coat: Paint = { skin: 'plaster', color: WHITE, foot: 0.62 }
		b.tube([[0, 1.02, -0.72], [0, 1.06, -0.3], [0, 1.02, 0.25], [0, 1.1, 0.62]], t => 0.2 + 0.13 * Math.sin(Math.PI * Math.min(1, t * 0.95 + 0.05)) ** 0.6, 10, 8, coat)
		b.blob([0, 1.02, -0.66], [0.27, 0.3, 0.26], 1, 0, 1, coat)
		b.tube([[0, 1.12, 0.52], [0, 1.42, 0.82], [0, 1.66, 0.98]], t => 0.21 - t * 0.07, 8, 5, coat)
		b.tube([[0, 1.0, -0.86], [0, 0.72, -1.02], [0, 0.42, -1]], t => 0.045 - t * 0.015, 5, 4, coat)
		b.blob([0, 0.4, -1], [0.06, 0.14, 0.06], 0, 0.1, 1, { skin: 'plaster', color: 0x6a5f58 })
		for (let i = 0; i < 6; i++) b.blob([0, 1.34 + i * 0.075, 0.55 + i * 0.075], [0.035, 0.09, 0.07], 0, 0.1, i, { skin: 'plaster', color: 0x5a4c44 })
		// Il collare e i finimenti.
		b.at(0, 1.22, 0.62, 0, () => b.lathe([0, 0, 0], [[0.27, -0.05], [0.3, 0.02], [0.26, 0.08]], 10, { skin: 'plain', color: 0x6b3f2a }, false), [0.7, 0])
		b.lathe([0, 1.05, -0.12], [[0.02, 0.3], [0.36, 0.3], [0.37, -0.02]], 10, { skin: 'plain', color: 0x8a5a3a }, false)
	},
	muzzle: muzzle(0.48),
	/** Il cavallo ha le orecchie corte. */
	horse: muzzle(0.26),
	hoof: (b: Builder) => {
		b.tube([[0, 0, 0], [0, -0.42, 0.03], [0, -0.84, 0]], t => 0.105 - t * 0.055, 6, 4, { skin: 'plaster', color: WHITE, foot: 0.8 })
		b.lathe([0, -0.95, 0.01], [[0.075, 0], [0.06, 0.13]], 7, { skin: 'plain', color: 0x3a302a })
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
	gull: (b: Builder) => {
		b.tube([[0, 0.02, -0.5], [0, 0, -0.1], [0, 0.03, 0.28], [0, 0.1, 0.48]], t => 0.04 + 0.13 * Math.sin(Math.PI * Math.min(1, t * 1.1)) ** 0.8, 7, 6, { skin: 'plain', color: 0xf6f5f0 })
		b.blob([0, 0.12, 0.5], [0.09, 0.09, 0.11], 1, 0, 1, { skin: 'plain', color: 0xffffff })
		b.lathe([0, 0.11, 0.58], [[0.035, 0], [0.01, 0.02]], 5, { skin: 'plain', color: 0xe8a13a })
		b.leaf([[-0.05, 0.03, -0.42], [0.05, 0.03, -0.42], [0.17, 0.02, -0.74], [-0.17, 0.02, -0.74]], [0, 1, 0], 'plain', 0xe6e6e2, [0, 0, 0, 0])
	},
	wing: (b: Builder) => {
		const flat = (points: P[], color: number) => b.leaf(points, [0, 1, 0], 'plain', color, points.map(() => 0))
		flat([[0.04, 0.05, 0.2], [0.62, 0.17, 0.26], [0.62, 0.15, -0.06], [0.04, 0.05, -0.16]], 0xdfe3e6)
		flat([[0.62, 0.17, 0.26], [1.2, 0.06, 0.02], [1.12, 0.05, -0.14], [0.62, 0.15, -0.06]], 0xccd2d7)
		flat([[1.2, 0.06, 0.02], [1.52, -0.04, -0.24], [1.12, 0.05, -0.14]], 0x33363b)
	},
}
export type Part = keyof typeof PARTS
/** Quanti se ne vedono insieme, al massimo. */
const MOST: Partial<Record<Part, number>> = { thigh: 440, shin: 440, shoe: 440, arm: 440, torso: 220, head: 220, sheaf: 400, hoof: 64, wheel: 32, beast: 16, muzzle: 16, horse: 16, wagon: 16, gull: 40, wing: 80, cart: 12, ore: 32, casting: 96, doorway: 40, dead: 240 }
const USUAL = 130
/** Troppo piccoli perché l'ombra si noti. */
const SHADELESS = new Set<Part>(['hair', 'bun', 'beard', 'apron', 'hammer', 'doorway', 'dead', 'heap', 'casting'])

const made = (draw: (b: Builder) => void) => {
	const b = new Builder()
	draw(b)
	return b.geometry()
}

/** Tutti i pezzi di tutti: ogni fotogramma si svuota e si riempie di nuovo. */
export class Cast {
	readonly group = new THREE.Group()
	private readonly parts = {} as Record<Part, THREE.InstancedMesh>
	private readonly color = new THREE.Color()

	constructor({ solid, shadow }: IslandMaterials) {
		for (const name of Object.keys(PARTS) as Part[]) {
			const mesh = new THREE.InstancedMesh(made(PARTS[name]), solid, MOST[name] ?? USUAL)
			mesh.customDepthMaterial = shadow
			mesh.frustumCulled = false
			mesh.castShadow = !SHADELESS.has(name)
			mesh.receiveShadow = true
			mesh.count = 0
			mesh.setColorAt(0, this.color.setHex(WHITE))
			this.parts[name] = mesh
			this.group.add(mesh)
		}
	}

	begin() {
		for (const mesh of Object.values(this.parts)) mesh.count = 0
	}

	put(part: Part, matrix: THREE.Matrix4, hex = WHITE) {
		const mesh = this.parts[part]
		if (mesh.count >= mesh.instanceMatrix.count) return
		mesh.setMatrixAt(mesh.count, matrix)
		mesh.setColorAt(mesh.count++, this.color.setHex(hex))
	}

	end() {
		for (const mesh of Object.values(this.parts)) {
			mesh.visible = mesh.count > 0
			if (!mesh.visible) continue
			for (const attribute of [mesh.instanceMatrix, mesh.instanceColor!]) {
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
	beard: boolean
	apron: number | null
}
const SKINS = [0xe2b08a, 0xc98f66, 0xa9714c, 0x7f5236, 0xd9a078]
const HAIRS = [0x2a1d16, 0x4a3020, 0x7a4e2a, 0xb08a4e, 0x9a9590, 0x5c2f1c]
const SHIRTS = [0xb5503c, 0x4a7098, 0xcfa95a, 0x627f52, 0x8c6480, 0xe6dcc6, 0x3f6a6c, 0xa86a44, 0xd9cdb4]
const TROUSERS = [0x54443a, 0x6b5a45, 0x3f4552, 0x7a6a50, 0x4a4a42]
const SKIRTS = [0x7a3f3a, 0x4a5a78, 0x6a6a42, 0x8a6a4a, 0x5a3f5a]
const pick = <T>(list: T[], luck: number) => list[Math.floor(luck * list.length) % list.length]

export function lookOf(seed: number, { child = false, apron = false } = {}): Look {
	const luck = (k: number) => hash(seed, k, 77)
	const skirt = luck(1) < 0.42
	const hat = luck(2) < (child ? 0.15 : 0.45) ? 'straw' : luck(2) < 0.72 ? 'scarf' : null
	return {
		size: child ? 0.6 + luck(3) * 0.1 : (skirt ? 0.92 : 0.97) + luck(3) * 0.12,
		broad: child ? 1.1 : 0.9 + luck(4) * 0.28,
		skin: pick(SKINS, luck(5)), hair: pick(HAIRS, luck(6)), shirt: pick(SHIRTS, luck(7)), cloth: pick(skirt ? SKIRTS : TROUSERS, luck(8)),
		skirt, hat, hatColor: pick(SHIRTS, luck(9)), bun: skirt && hat !== 'straw', beard: !skirt && !child && luck(10) < 0.45,
		apron: apron || luck(11) < 0.2 ? pick([0xd8cdb8, 0x7a5a40, 0xb8a890], luck(12)) : null,
	}
}

/** Come si porta un carico: in testa, in spalla o tra le braccia. */
export interface Load {
	part: Part
	color: number
	hold: 'head' | 'shoulder' | 'arms'
}
const inBasket = (color: number): Load => ({ part: 'heap', color, hold: 'head' })
const LOADS: Partial<Record<GoodId, Load>> = {
	food: inBasket(0xe0b440), iron: inBasket(0x8f7a68), nugget: inBasket(0xe0b040), cotton: inBasket(0xf6f3ea), biscuit: inBasket(0xd79a4e),
	grain: { part: 'sheaf', color: 0xe3b64c, hold: 'shoulder' }, cane: { part: 'sheaf', color: 0x8fb04a, hold: 'shoulder' },
	flour: { part: 'sack', color: 0xf3ead6, hold: 'shoulder' }, ration: { part: 'crate', color: 0xb5763f, hold: 'arms' }, cloth: { part: 'sack', color: 0x6f8fb8, hold: 'shoulder' },
	water: { part: 'keg', color: 0x6f94a0, hold: 'shoulder' }, rum: { part: 'keg', color: 0x9a5a34, hold: 'shoulder' },
	wood: { part: 'log', color: WHITE, hold: 'shoulder' }, plank: { part: 'planks', color: WHITE, hold: 'shoulder' },
	ingot: { part: 'crate', color: 0xb8c0c6, hold: 'arms' }, cannon: { part: 'crate', color: 0x8a8d92, hold: 'arms' }, bullion: { part: 'crate', color: 0xf0c860, hold: 'arms' }, jewel: { part: 'crate', color: 0xc26a80, hold: 'arms' },
}
/** Come si porta a mano una merce. Quelle rare stanno in una cassa. */
export const loadOf = (good: GoodId): Load => LOADS[good] ?? { part: 'crate', color: 0xb5763f, hold: 'arms' }

export type Gesture = 'pick' | 'axe' | 'hammer' | 'scythe' | 'broom' | 'ladle' | 'can' | 'push' | 'rod' | 'gather' | 'lift' | 'talk' | 'wait' | 'drive'
/** Quante volte al secondo si ripete ogni gesto. */
export const PACE: Record<Gesture, number> = { pick: 0.75, axe: 0.85, hammer: 1.6, scythe: 0.62, broom: 0.8, ladle: 0.3, can: 0.4, push: 0.5, rod: 0.12, gather: 0.7, lift: 0.5, talk: 0.35, wait: 0.15, drive: 0.5 }

export interface Pose extends THREE.Vector3Like {
	heading: number
	/** Il passo: null se sta seduto. */
	march: March | null
	gesture: Gesture | null
	/** A che punto è il gesto, in giri. */
	beat: number
	load: Load | null
}

const frame = new THREE.Matrix4()
const upper = new THREE.Matrix4()
const piece = new THREE.Matrix4()
const spin = new THREE.Matrix4()
const swing = new THREE.Euler()
const foot = { z: 0, y: 0, tip: 0 }

/** Disegna una persona nella sua posa. */
export function drawPerson(cast: Cast, look: Look, { x, y, z, heading, march, gesture, beat, load }: Pose) {
	// Le braccia vanno al contrario delle gambe.
	const step = march ? Math.cos(march.phase * Math.PI * 2) * march.reach * 2.2 : 0
	const turn = beat % 1
	// La vita si piega in avanti, le gambe restano a terra.
	let [bend, twist] = [march ? 0.05 * march.reach + (march.duty < 0.5 ? 0.14 : 0) : 0, step * 0.12]
	const strike = turn < 0.68 ? turn / 0.68 : 1 - (turn - 0.68) / 0.32
	const wave = Math.sin(turn * Math.PI * 2)
	if (gesture === 'scythe') [bend, twist] = [0.34, wave * 0.62]
	else if (gesture === 'pick' || gesture === 'axe') bend = 0.34 - strike * 0.32
	else if (gesture === 'hammer') bend = 0.22 - strike * 0.1
	else if (gesture === 'gather') bend = 0.75 + wave * 0.18
	else if (gesture === 'lift') bend = 0.95 * Math.sin(Math.PI * turn)
	else if (gesture === 'broom') [bend, twist] = [0.16, wave * 0.35]
	else if (gesture === 'push') bend = 0.38
	else if (gesture === 'can') [bend, twist] = [0.12, wave * 0.3]
	else if (gesture === 'ladle') bend = 0.2 + wave * 0.06
	else if (gesture === 'wait' || gesture === 'talk') twist = wave * 0.12

	const { size, broad } = look
	const hip = march ? hipAt(march) : HIP - 0.28
	frame.makeRotationY(heading).setPosition(x, y + (hip - HIP) * size, z)
	frame.multiply(piece.makeScale(size * broad, size, size * broad))
	upper.copy(frame).multiply(piece.makeTranslation(0, HIP, 0)).multiply(spin.makeRotationFromEuler(swing.set(bend, twist, 0, 'YXZ'))).multiply(piece.makeTranslation(0, -HIP, 0))
	cast.put('torso', upper, look.shirt)
	cast.put('head', upper, look.skin)
	cast.put('hair', upper, look.hair)
	if (look.hat) cast.put(look.hat, upper, look.hat === 'scarf' ? look.hatColor : WHITE)
	if (look.bun) cast.put('bun', upper, look.hair)
	if (look.beard) cast.put('beard', upper, look.hair)
	if (look.apron !== null) cast.put('apron', upper, look.apron)
	if (look.skirt) {
		// La stoffa segue la gamba che va avanti.
		piece.makeRotationFromEuler(swing.set(-Math.abs(step) * 0.07, step * 0.16, 0, 'YXZ'))
		cast.put('skirt', piece.setPosition(0, 0.01, 0).premultiply(frame), look.cloth)
	}

	const limb = (part: Part, base: THREE.Matrix4, dx: number, dy: number, dz: number, pitch: number, yaw: number, hex: number, roll = 0) =>
		cast.put(part, piece.makeRotationFromEuler(swing.set(pitch, yaw, roll, 'YXZ')).setPosition(dx, dy, dz).premultiply(base), hex)
	for (const s of SIDES) {
		let [thigh, shin, tip] = [1.32, 0.2, 0]
		if (march) {
			footAt(march.phase + (s < 0 ? 0.5 : 0), march, foot)
			const down = hip - foot.y
			const far = Math.min(THIGH + SHIN - 0.002, Math.hypot(foot.z, down))
			// Il ginocchio si piega in avanti quanto serve perché la caviglia arrivi lì.
			thigh = Math.atan2(foot.z, down) + Math.acos((THIGH ** 2 + far ** 2 - SHIN ** 2) / (2 * THIGH * far))
			shin = Math.atan2(foot.z - Math.sin(thigh) * THIGH, down - Math.cos(thigh) * THIGH)
			tip = foot.tip
		}
		const knee = [HIP - Math.cos(thigh) * THIGH, Math.sin(thigh) * THIGH]
		// Sotto una gonna si vedono solo le scarpe: il ginocchio bucherebbe la stoffa.
		if (!look.skirt) {
			limb('thigh', frame, s * 0.12, HIP, 0, -thigh, 0, look.cloth)
			limb('shin', frame, s * 0.12, knee[0], knee[1], -shin, 0, look.cloth)
		}
		limb('shoe', frame, s * 0.12, knee[0] - Math.cos(shin) * SHIN, knee[1] + Math.sin(shin) * SHIN, tip, 0, WHITE)
	}

	const arms = (left: number, right: number, inward = 0) => {
		limb('arm', upper, -0.33, SHOULDER, 0, left, inward, look.skin)
		limb('arm', upper, 0.33, SHOULDER, 0, right, -inward, look.skin)
	}
	if (load) {
		if (load.hold === 'head') {
			limb('basket', upper, 0, look.hat === 'straw' ? 2.02 : 1.93, 0.02, 0, 0, WHITE)
			limb(load.part, upper, 0, look.hat === 'straw' ? 2.02 : 1.93, 0.02, 0, 0, load.color)
			return arms(-2.85, -2.85)
		}
		if (load.hold === 'shoulder') {
			// Un covone sta di traverso, il resto lungo la spalla.
			limb(load.part, upper, 0.3, 1.62, -0.05, load.part === 'sheaf' ? 1.35 : -0.08, 0, load.color)
			return arms(step * 0.45, -2.5, 0.1)
		}
		limb(load.part, upper, 0, 1.06, 0.46, 0, 0, load.color)
		return arms(-1.05, -1.05, 0.22)
	}
	/** Porta una mano in un punto: il braccio punta lì, e si accorcia o si allunga di poco perché le dita ci arrivino. */
	const reach = (s: number, px: number, py: number, pz: number) => {
		const [dx, dy, dz] = [px - s * 0.33, py - SHOULDER, pz]
		const far = Math.hypot(dx, dy, dz)
		piece.makeRotationFromEuler(swing.set(-Math.acos(-dy / far), Math.atan2(dx, dz), 0, 'YXZ'))
		cast.put('arm', piece.multiply(spin.makeScale(1, Math.max(0.7, Math.min(1.25, far / ARM)), 1)).setPosition(s * 0.33, SHOULDER, 0).premultiply(upper), look.skin)
	}
	/** Un attrezzo tenuto con le mani sul manico: ogni presa è un punto dell'attrezzo. */
	const wield = (tool: Part, [ox, oy, oz]: P, angle: number, right: [number, number, number], left: [number, number, number] | null) => {
		limb(tool, upper, ox, oy, oz, angle, 0, WHITE)
		const [sin, cos] = [Math.sin(angle), Math.cos(angle)]
		for (const [s, grip] of [[1, right], [-1, left]] as const)
			if (grip) reach(s, ox + grip[0], oy + grip[1] * cos - grip[2] * sin, oz + grip[1] * sin + grip[2] * cos)
	}
	const other = (pitch: number) => limb('arm', upper, -0.33, SHOULDER, 0, pitch, 0.15, look.skin)
	if (gesture === 'pick' || gesture === 'axe') wield(gesture, [0.04, SHOULDER - 0.05, 0.05], 0.75 - strike * 1.9, [0, 0, 0.62], [0, 0, 0.42])
	else if (gesture === 'hammer') {
		wield('hammer', [0.28, SHOULDER - 0.05, 0.05], 0.75 - strike * 1.25, [0, 0, 0.5], null)
		other(-0.9)
	} else if (gesture === 'scythe') wield('scythe', [0, SHOULDER - 0.35, 0.06], 0, [0.07, 0.22, 0.3], [0.05, 0.12, 0.44])
	else if (gesture === 'broom') wield('broom', [0, SHOULDER - 0.35, 0.16], 0, [0, 0.235, 0.116], [0, 0.004, 0.274])
	else if (gesture === 'ladle') wield('ladle', [0, SHOULDER - 0.35, 0.02], 0, [0, 0.09, 0.28], [0, 0, 0.52])
	else if (gesture === 'can') {
		wield('can', [0.16, SHOULDER - 0.28, 0], 0.42, [0, 0.32, 0.56], null)
		other(-0.2)
	} else if (gesture === 'rod') wield('rod', [0.12, SHOULDER - 0.35, 0.08], wave * 0.05, [0, 0, 0.32], [0, 0.11, 0.46])
	 else if (gesture === 'gather') arms(-0.75 + wave * 0.4, -0.75 - wave * 0.4, 0.1)
	else if (gesture === 'lift') arms(-0.6 - 0.5 * Math.sin(Math.PI * turn), -0.6 - 0.5 * Math.sin(Math.PI * turn), 0.15)
	else if (gesture === 'talk') arms(-0.25, -0.5 - Math.max(0, wave) * 0.8, 0.2)
	else if (gesture === 'drive' || gesture === 'push') arms(-0.95, -0.95, 0.15)
	else arms(-step * 0.62, step * 0.62)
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
	// La testa segue il passo, e da fermo ogni tanto si abbassa.
	const nod = (1 - gait) * Math.max(0, Math.sin(time * 0.3 + coat)) * 0.5
	cast.put(horse ? 'horse' : 'muzzle', piece.makeRotationX(Math.sin(trot * Math.PI * 4) * 0.05 * gait + nod).setPosition(0, 1.7 - nod * 0.1, 1.02).premultiply(frame), coat)
	for (const [sx, sz, turn] of HOOVES) {
		const { lean, long } = hoofAt(trot + turn, 0.94, gait)
		cast.put('hoof', piece.makeRotationX(-lean).multiply(spin.makeScale(1, long, 1)).setPosition(sx, 0.94, sz).premultiply(frame), coat)
	}
}
/** Dove sono attaccate le zampe, e l'ordine in cui si alzano: dietro, davanti, poi l'altro lato. */
const HOOVES = [[-0.16, 0.5, 0.25], [0.16, 0.5, 0.75], [-0.17, -0.62, 0], [0.17, -0.62, 0.5]]
