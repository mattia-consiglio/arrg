import * as THREE from 'three'
import type { GoodId } from '../sim/types'
import { BODY, FORE, HIP, HIPS, NECK, PALM, SHOULDER, SHOULDERS, UPPER } from './body'
import { Builder, type Paint } from './builder'
import { cart, casting, ore } from './buildings'
import type { IslandMaterials } from './islandSkin'
import type { P } from './sculpt'
import { hash } from './voxel'
import { footAt, hipAt, hoofAt, SHIN, THIGH, TROT, type March } from './gait'

/** I corpi di chi vive sulle isole: persone, asini, carretti e gabbiani, fatti di pezzi disegnati tutti insieme. */

const SIDES = [-1, 1]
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
	...BODY,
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
const MOST: Partial<Record<Part, number>> = { thigh: 440, shin: 440, boot: 440, sleeve: 440, fore: 440, handL: 220, handR: 220, fistL: 220, fistR: 220, torso: 220, hips: 220, belt: 220, head: 220, hair: 220, sheaf: 400, hoof: 64, wheel: 32, beast: 16, muzzle: 16, horse: 16, wagon: 16, gull: 40, wing: 80, cart: 12, ore: 32, casting: 96, doorway: 40, dead: 240 }
const USUAL = 130
/** Troppo piccoli perché l'ombra si noti. */
const SHADELESS = new Set<Part>(['hair', 'bun', 'beard', 'apron', 'flap', 'vest', 'belt', 'hips', 'handL', 'handR', 'fistL', 'fistR', 'hammer', 'doorway', 'dead', 'heap', 'casting'])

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
	/** Il colore del gilè. */
	vest: number | null
	/** Da 0 a 1: quanto ondeggia camminando, e come sta fermo. */
	manner: number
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
	const tied = apron || luck(11) < 0.2
	const hat = luck(2) < (child ? 0.15 : 0.45) ? 'straw' : luck(2) < 0.72 ? 'scarf' : null
	return {
		size: child ? 0.6 + luck(3) * 0.1 : (skirt ? 0.92 : 0.97) + luck(3) * 0.12,
		broad: child ? 1.1 : 0.9 + luck(4) * 0.28,
		skin: pick(SKINS, luck(5)), hair: pick(HAIRS, luck(6)), shirt: pick(SHIRTS, luck(7)), cloth: pick(skirt ? SKIRTS : TROUSERS, luck(8)),
		skirt, hat, hatColor: pick(SHIRTS, luck(9)), bun: skirt && hat !== 'straw', beard: !skirt && !child && luck(10) < 0.45,
		apron: tied ? pick([0xd8cdb8, 0x7a5a40, 0xb8a890], luck(12)) : null,
		vest: !tied && luck(13) < (skirt ? 0.3 : 0.5) ? pick([0x4a3526, 0x5b3b32, 0x3c4a3e, 0x3d3f52, 0x6b5638], luck(14)) : null,
		manner: luck(15),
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
const pelvis = new THREE.Matrix4()
const upper = new THREE.Matrix4()
const skull = new THREE.Matrix4()
const piece = new THREE.Matrix4()
const spin = new THREE.Matrix4()
const swing = new THREE.Euler()
const foot = { z: 0, y: 0, tip: 0 }
const [root, joint, end, aim, side, front, socket, wrist] = Array.from({ length: 8 }, () => new THREE.Vector3())
const TAU = Math.PI * 2

/** Disegna una persona nella sua posa. */
export function drawPerson(cast: Cast, look: Look, { x, y, z, heading, march, gesture, beat, load }: Pose) {
	const { size, broad, manner } = look
	/** Quanto si cammina, da 0 a 1, e a che punto si è: a zero il tallone destro tocca terra. */
	const pace = march ? Math.min(1, march.reach / 0.34) : 0
	const round = (march?.phase ?? 0) * TAU
	const stride = Math.cos(round) * pace
	const running = march && march.duty < 0.5 ? 1 : 0
	const turn = beat % 1
	const wave = Math.sin(turn * TAU)
	const strike = turn < 0.68 ? turn / 0.68 : 1 - (turn - 0.68) / 0.32
	// Le spalle girano al contrario del bacino, e il busto pende appena in avanti.
	let [bend, twist] = [0.055 * pace + running * 0.13 + (load?.hold === 'arms' ? -0.06 : 0), stride * (0.13 + manner * 0.06)]
	/** Quanto ci si abbassa sulle ginocchia. */
	let sink = 0
	if (gesture === 'scythe') [bend, twist, sink] = [0.34, wave * 0.62, 0.05]
	else if (gesture === 'pick' || gesture === 'axe') [bend, sink] = [0.34 - strike * 0.32, 0.07 - strike * 0.05]
	else if (gesture === 'hammer') bend = 0.22 - strike * 0.1
	else if (gesture === 'gather') [bend, sink] = [0.68 + wave * 0.12, 0.1]
	else if (gesture === 'lift') [bend, sink] = [0.72 * Math.sin(Math.PI * turn), 0.2 * Math.sin(Math.PI * turn)]
	else if (gesture === 'broom') [bend, twist] = [0.16, wave * 0.35]
	else if (gesture === 'push') bend = 0.34
	else if (gesture === 'can') [bend, twist] = [0.12, wave * 0.3]
	else if (gesture === 'ladle') bend = 0.2 + wave * 0.06
	else if (gesture === 'wait' || gesture === 'talk') twist = wave * 0.1
	/** Fermi il peso sta ora su una gamba, ora sull'altra. */
	const rest = march && (gesture === 'wait' || gesture === 'talk') ? Math.sin(beat * 2.1 + manner * 9) : 0

	const hip = march ? hipAt(march) - sink : HIP - 0.28
	frame.makeRotationY(heading).setPosition(x, y + (hip - HIP) * size, z)
	frame.multiply(piece.makeScale(size * broad, size, size * broad))
	// A ogni passo il bacino va sopra il piede che appoggia, gira con la gamba che avanza e scende dal lato che è in aria.
	const over = march ? Math.cos(round - march.duty * Math.PI) * pace : 0
	const sway = over * (0.022 + manner * 0.016 + (look.skirt ? 0.008 : 0)) + rest * 0.03
	const roll = over * (0.05 + manner * 0.03) + rest * 0.05
	pelvis.makeRotationFromEuler(swing.set(0, -stride * (0.1 + manner * 0.05), roll, 'YXZ')).setPosition(sway, HIP, 0)
	const about = (matrix: THREE.Matrix4, height: number) => matrix.multiply(piece.makeTranslation(0, -height, 0))
	about(pelvis, HIP).premultiply(frame)
	// La schiena si raddrizza sopra il bacino: la testa quasi non dondola.
	upper.makeRotationFromEuler(swing.set(bend + Math.sin(round * 2) * 0.012 * pace, twist, sway * 0.9 - roll * 0.35, 'YXZ')).setPosition(sway, HIP, 0)
	about(upper, HIP).premultiply(frame)
	const nod = gesture === 'talk' ? Math.max(0, wave) * 0.12 : gesture === 'wait' ? Math.sin(beat * 1.3) * 0.05 : 0
	const glance = gesture === 'wait' ? Math.sin(beat * 2.7 + manner * 5) * 0.55 : 0
	skull.makeRotationFromEuler(swing.set(-bend * 0.45 + nod, -twist * 0.75 + glance, -sway * 0.6 + roll * 0.3, 'YXZ')).setPosition(0, NECK, 0)
	about(skull, NECK).premultiply(upper)

	const put = (part: Part, base: THREE.Matrix4, dx: number, dy: number, dz: number, pitch: number, yaw: number, hex: number) =>
		cast.put(part, piece.makeRotationFromEuler(swing.set(pitch, yaw, 0, 'YXZ')).setPosition(dx, dy, dz).premultiply(base), hex)
	/** Mette un pezzo disegnato dall'origine in giù tra due punti; `front` dice da che parte sta il suo davanti. */
	const bone = (part: Part, base: THREE.Matrix4, from: THREE.Vector3, to: THREE.Vector3, long: number, hex: number) => {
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

	cast.put('torso', upper, look.shirt)
	cast.put('belt', pelvis)
	cast.put('head', skull, look.skin)
	// Sotto il fazzoletto i capelli non si vedono.
	if (look.hat !== 'scarf') cast.put('hair', skull, look.hair)
	if (look.hat) cast.put(look.hat, skull, look.hat === 'scarf' ? look.hatColor : WHITE)
	if (look.bun) cast.put('bun', skull, look.hair)
	if (look.beard) cast.put('beard', skull, look.hair)
	if (look.vest !== null) cast.put('vest', upper, look.vest)
	// La stoffa segue la gamba che va avanti, un attimo dopo.
	if (look.skirt) cast.put('skirt', piece.makeRotationY(-Math.cos(round - 0.7) * pace * 0.1).multiply(spin.makeScale(1, 1, 1 + Math.abs(stride) * 0.3)).premultiply(pelvis), look.cloth)
	else cast.put('hips', pelvis, look.cloth)
	if (look.apron !== null) {
		cast.put('apron', upper, look.apron)
		put('flap', pelvis, 0, 0.945, 0, look.skirt ? -0.06 - Math.abs(stride) * 0.12 : -0.04 - pace * (0.3 + 0.12 * Math.abs(Math.sin(round))) - sink * 1.6 - (march ? 0 : 1), 0, look.apron)
	}

	for (const s of SIDES) {
		// L'anca segue il bacino, il piede resta dov'è a terra: un po' in fuori, e più vicino al centro quando si cammina.
		root.set(sway + s * HIPS, HIP + s * HIPS * roll, s * HIPS * stride * 0.1)
		let tip = 0
		const splay = s * 0.13
		front.set(splay * 0.8, 0.15, 1)
		if (march) {
			footAt(march.phase + (s < 0 ? 0.5 : 0), march, foot)
			end.set(s * (0.105 - pace * 0.04), foot.y + HIP - hip, foot.z + (gesture === 'scythe' || gesture === 'pick' || gesture === 'axe' ? s * 0.11 : 0))
			tip = foot.tip
		} else {
			end.set(s * 0.13, HIP - 0.5, 0.48)
			front.set(0, 1, 0.6)
		}
		fold(THIGH, SHIN, 1.03)
		// Sotto una gonna si vedono solo gli scarponi: il ginocchio bucherebbe la stoffa.
		if (!look.skirt) {
			bone('thigh', frame, root, joint, THIGH, look.cloth)
			bone('shin', frame, joint, end, SHIN, look.cloth)
		}
		put('boot', frame, end.x, end.y, end.z, tip, splay, WHITE)
	}

	/** Porta il palmo in un punto del busto: gomito verso il basso e in fuori, mano in linea con l'avambraccio o chiusa su un manico. */
	const reach = (s: number, px: number, py: number, pz: number, fist: boolean, out = 0.55) => {
		root.set(s * SHOULDERS, SHOULDER, 0)
		end.set(px, py, pz)
		front.set(s * out, -0.7, -0.75)
		fold(UPPER, FORE + PALM, 1.12)
		// Il polso sta poco prima del palmo.
		wrist.subVectors(joint, end).setLength(PALM)
		end.add(wrist)
		front.set(s * 0.25, 0.25, 1)
		bone('sleeve', upper, root, joint, UPPER, look.shirt)
		bone('fore', upper, joint, end, FORE, look.skin)
		root.copy(end)
		end.sub(wrist)
		bone(fist ? (s < 0 ? 'fistL' : 'fistR') : s < 0 ? 'handL' : 'handR', upper, root, end, PALM, look.skin)
	}
	/** Un braccio che pende girato di `pitch`, piegato al gomito di `crook`. */
	const hang = (s: number, pitch: number, crook: number, inward = 0, fist = false) => {
		const long = (UPPER + FORE + PALM) * (1 - crook)
		reach(s, s * (SHOULDERS + 0.045 - inward * long), SHOULDER - Math.cos(pitch) * long, -Math.sin(pitch) * long, fist, 0.35)
	}
	/** Camminando le braccia seguono le spalle con un attimo di ritardo, e in avanti il gomito si piega di più. */
	const stroll = (s: number) => {
		const back = Math.cos(round - 0.35) * pace * s
		hang(s, back * (0.42 + manner * 0.16 + running * 0.35) - 0.06, 0.01 + Math.max(0, -back) * 0.035 + running * 0.13, pace * 0.1)
	}
	if (load) {
		if (load.hold === 'head') {
			const top = look.hat === 'straw' ? 2.0 : 1.92
			put('basket', skull, 0, top, 0.01, 0, 0, WHITE)
			put(load.part, skull, 0, top, 0.01, 0, 0, load.color)
			// Una mano tiene la cesta, l'altra accompagna il passo; chi è meno sicuro usa tutte e due.
			reach(1, 0.31, 1.9, 0.03, false, 0.9)
			if (manner < 0.5) reach(-1, -0.31, 1.9, 0.03, false, 0.9)
			else stroll(-1)
			return
		}
		if (load.hold === 'shoulder') {
			// Un covone sta di traverso, il resto lungo la spalla.
			const wide = { sheaf: 0.42, keg: 0.4, sack: 0.38, planks: 0.32 }[load.part as string] ?? 0.27
			put(load.part, upper, wide, load.part === 'log' ? 1.56 : 1.6, load.part === 'sheaf' ? -0.4 : -0.08, load.part === 'sheaf' ? 1.35 : -0.08, 0, load.color)
			reach(1, 0.31, 1.52, 0.27, true, 0.8)
			return stroll(-1)
		}
		put(load.part, upper, 0, 1.0, 0.36, 0, 0, load.color)
		for (const s of SIDES) reach(s, s * 0.24, 0.93, 0.36, false)
		return
	}
	/** Un attrezzo tenuto con le mani sul manico: ogni presa è un punto dell'attrezzo. */
	const wield = (tool: Part, [ox, oy, oz]: P, angle: number, right: P, left: P | null) => {
		put(tool, upper, ox, oy, oz, angle, 0, WHITE)
		const [sin, cos] = [Math.sin(angle), Math.cos(angle)]
		for (const [s, grip] of [[1, right], [-1, left]] as const)
			if (grip) reach(s, ox + grip[0], oy + grip[1] * cos - grip[2] * sin, oz + grip[1] * sin + grip[2] * cos, true)
	}
	if (gesture === 'pick' || gesture === 'axe') wield(gesture, [0.04, SHOULDER - 0.05, 0.05], 0.75 - strike * 1.9, [0, 0, 0.58], [0, 0, 0.4])
	else if (gesture === 'hammer') {
		wield('hammer', [0.24, SHOULDER - 0.05, 0.03], 0.75 - strike * 1.25, [0, 0, 0.5], null)
		hang(-1, -0.8, 0.12, 0.2)
	} else if (gesture === 'scythe') wield('scythe', [0, SHOULDER - 0.35, 0.06], 0, [0.07, 0.22, 0.3], [0.05, 0.12, 0.44])
	else if (gesture === 'broom') wield('broom', [0, SHOULDER - 0.35, 0.16], 0, [0, 0.235, 0.116], [0, 0.004, 0.274])
	else if (gesture === 'ladle') wield('ladle', [0, SHOULDER - 0.35, 0.02], 0, [0, 0.09, 0.28], [0, 0, 0.5])
	else if (gesture === 'can') {
		wield('can', [0.16, SHOULDER - 0.28, 0], 0.42, [0, 0.32, 0.56], null)
		hang(-1, -0.15, 0.06)
	} else if (gesture === 'rod') wield('rod', [0.12, SHOULDER - 0.35, 0.08], wave * 0.05, [0, 0, 0.32], [0, 0.11, 0.46])
	else if (gesture === 'gather') for (const s of SIDES) hang(s, -0.75 + s * wave * 0.35, 0.05 + Math.max(0, s * wave) * 0.15, 0.2)
	else if (gesture === 'lift') for (const s of SIDES) hang(s, -0.35 - 0.6 * Math.sin(Math.PI * turn), 0.06, 0.1)
	else if (gesture === 'talk') {
		// Una mano racconta, l'altra sta sul fianco o segue.
		reach(1, 0.24, 1.1 + Math.max(0, wave) * 0.16, 0.3 + Math.max(0, wave) * 0.08, false)
		if (manner < 0.5) reach(-1, -0.21, 0.97, 0.05, true, 1.6)
		else reach(-1, -0.2, 1.05 + Math.max(0, -wave) * 0.12, 0.28, false)
	} else if (gesture === 'drive' || gesture === 'push') for (const s of SIDES) reach(s, s * 0.17, gesture === 'push' ? 1.03 : 1.06, gesture === 'push' ? 0.46 : 0.38, true)
	else if (gesture === 'wait' && manner > 0.6) for (const s of SIDES) reach(s, s * 0.2, 0.975, 0.04, true, 1.6)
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
