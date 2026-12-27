import type * as THREE from 'three'
import { MAX_LOOK_LEVEL, shipLength } from '../sim/data'
import type { BeastId, CategoryId, Owner, Ship } from '../sim/types'
import { flagCloth, sailCloth, Voxels } from './voxel'

/** Lato di un cubetto delle navi. Piccolo apposta: l'effetto pixel resta discreto. */
export const SHIP_VOXEL = 0.17

const WOOD = { hull: 0x8a5230, dark: 0x5e3620, deck: 0xc08f58, trim: 0xd9a441, mast: 0x6b4226 }
const IRON = 0x2b2d33
const LANTERN = 0xffd56b

interface Look {
	sail: number
	sailShade: number
	stripe: number
	flag: number
}

/** Torri e mostri hanno modelli propri. */
export type ShipCategory = Exclude<CategoryId, 'tower' | BeastId>

const LOOKS: Record<Owner, Record<ShipCategory, Look>> = {
	player: {
		flagship: { sail: 0xf4ead2, sailShade: 0xdccfb0, stripe: 0xc8452f, flag: 0x1c1d22 },
		cargo: { sail: 0xcfe6c4, sailShade: 0xa9cc9c, stripe: 0x3f8f6b, flag: 0x2f7d4a },
		bomb: { sail: 0xf4ead2, sailShade: 0xdccfb0, stripe: 0x3a3c44, flag: 0x2f7d4a },
		ward: { sail: 0xf4ead2, sailShade: 0xdccfb0, stripe: 0x2f5fa8, flag: 0x2f7d4a },
	},
	enemy: {
		flagship: { sail: 0xb7473c, sailShade: 0x963830, stripe: 0xe2c48b, flag: 0xe8dcc0 },
		cargo: { sail: 0xd8b26a, sailShade: 0xbb9550, stripe: 0x4d7f5c, flag: 0xe8dcc0 },
		bomb: { sail: 0x55586a, sailShade: 0x444656, stripe: 0xd06a2c, flag: 0xe8dcc0 },
		ward: { sail: 0x4b78a8, sailShade: 0x3c638c, stripe: 0xe2c48b, flag: 0xe8dcc0 },
	},
}

const HULL_WIDTH: Record<ShipCategory, number> = { flagship: 0.3, cargo: 0.38, bomb: 0.28, ward: 0.34 }

/** Metà della larghezza dello scafo in unità di mondo. */
export const shipBeam = (category: ShipCategory, level: number) =>
	(shipLength(level) * HULL_WIDTH[category] + SHIP_VOXEL) / 2

/**
 * Costruisce la nave dai suoi dati: ogni livello la allunga e aggiunge ponti,
 * alberi, vele e portelli dei cannoni. La prua guarda verso +z.
 */
export function buildShipVoxels(owner: Owner, category: ShipCategory, lookLevel: number) {
	const look = LOOKS[owner][category]
	const level = Math.min(lookLevel, MAX_LOOK_LEVEL)
	const length = Math.round(shipLength(level) / SHIP_VOXEL)
	const beam = Math.round((length * HULL_WIDTH[category]) / 2) * 2 + 1
	const depth = 6 + Math.round(level * 0.6)
	const masts = category === 'bomb' ? 1 + (level > 5 ? 1 : 0) : level >= 6 ? 3 : level >= 2 ? 2 : 1
	const mastHeight = Math.round(length * 0.72)
	const bowsprit = Math.round(length * 0.16)
	const v = new Voxels(beam + 24, depth + mastHeight + 24, length + bowsprit + 4)
	const cx = Math.floor(v.w / 2)

	const halfWidth = (z: number, y: number) => {
		const t = z / (length - 1)
		const bow = t > 0.6 ? Math.sqrt(Math.max(0, 1 - ((t - 0.6) / 0.4) ** 2)) : 1
		const stern = t < 0.15 ? 0.78 + (t / 0.15) * 0.22 : 1
		const flare = 0.5 + 0.5 * Math.sqrt(Math.min(1, y / (depth * 0.7)))
		return ((beam - 1) / 2) * bow * stern * flare
	}
	/** Altezza del bordo: sale a poppa e a prua. */
	const rail = (z: number) => {
		const t = z / (length - 1)
		const stern = t < 0.26 ? 3 + Math.round(level * 0.45) : 0
		const bow = t > 0.8 ? 2 + (level > 4 ? 1 : 0) : 0
		return depth + stern + bow
	}

	for (let z = 0; z < length; z++) {
		const top = rail(z)
		for (let y = 0; y <= top + 1; y++) {
			const half = halfWidth(z, y)
			const edge = Math.round(half)
			for (let x = -edge; x <= edge; x++) {
				const side = Math.abs(x) >= edge - 0.5 || z === 0 || halfWidth(z + 1, y) < Math.abs(x) - 0.5
				if (y > top) {
					if (side) v.set(cx + x, y, z, WOOD.trim)
					continue
				}
				let color = y === top ? WOOD.deck : WOOD.hull
				if (side) {
					// Sotto e appena sopra il pelo dell'acqua il legno è bagnato.
					color = y < 4 ? WOOD.dark : (y + z * 0) % 3 === 0 ? 0x7a4729 : WOOD.hull
					if (y === depth - 1 || y === depth - 2) color = look.stripe
				} else if (y === top && z % 4 === 0) color = 0xb07f4b
				v.set(cx + x, y, z, color)
			}
		}
	}

	// Portelli e bocche dei cannoni.
	const guns = 2 + Math.floor(level * 0.7) + (category === 'bomb' ? 1 : 0)
	const rows = level >= 7 && category !== 'cargo' ? 2 : 1
	for (let row = 0; row < rows; row++)
		for (let i = 0; i < guns; i++) {
			const z = Math.round(length * (0.28 + (0.46 * (i + 0.5)) / guns))
			const y = depth - 4 - row * 3
			if (y < 2) continue
			const edge = Math.round(halfWidth(z, y))
			for (const s of [-1, 1]) {
				v.box(cx + s * edge, y, z, cx + s * edge, y + 1, z + 1, 0x24160d)
				v.box(Math.min(cx + s * (edge + 1), cx + s * (edge + 2)), y, z, Math.max(cx + s * (edge + 1), cx + s * (edge + 2)), y, z, IRON)
			}
		}

	// Finestre e lanterna di poppa.
	for (let x = -Math.floor(beam * 0.25); x <= beam * 0.25; x += 2) v.set(cx + x, depth + 1, 0, LANTERN)
	v.box(cx, rail(0) + 2, 1, cx, rail(0) + 3, 1, WOOD.mast)
	v.set(cx, rail(0) + 4, 1, LANTERN)

	// Bompresso.
	for (let i = 0; i < bowsprit; i++)
		v.box(cx, depth + 2 + Math.round(i * 0.45), length - 2 + i, cx, depth + 3 + Math.round(i * 0.45), length - 2 + i, WOOD.mast)

	// Carico in vista sul ponte delle navi mercantili.
	if (category === 'cargo')
		for (let i = 0; i < 4 + level; i++) {
			const z = Math.round(length * 0.34 + ((i * 5) % Math.round(length * 0.36)))
			const x = cx + (i % 2 ? 1 : -1) * (2 + (i % 3)) - 1
			v.box(x, depth + 1, z, x + 2, depth + 2 + (i % 2), z + 2, i % 3 ? 0xa8743c : 0x8c9a5a)
		}
	if (category === 'bomb') {
		const z = Math.round(length * 0.68)
		v.box(cx - 2, depth + 1, z, cx + 2, depth + 3, z + 4, IRON)
		v.box(cx - 1, depth + 4, z + 2, cx + 1, depth + 5, z + 4, 0x16171b)
	}

	for (let m = 0; m < masts; m++) {
		const at = masts === 1 ? 0.52 : 0.24 + (0.5 * m) / (masts - 1)
		const z = Math.round(length * at)
		const main = masts === 1 || m === (masts === 3 ? 1 : 1)
		const height = Math.round(mastHeight * (main ? 1 : 0.82))
		const foot = depth
		v.box(cx, foot, z, cx + (level > 4 ? 1 : 0), foot + height, z, WOOD.mast)
		const sails = level >= 5 ? 3 : 2
		const room = height - 7
		for (let s = 0; s < sails; s++) {
			const tall = Math.floor(room / sails) - 1
			const y0 = foot + 6 + s * (tall + 1)
			const wide = Math.round(beam * (0.72 - s * 0.14) * (main ? 1 : 0.86))
			v.box(cx - wide - 1, y0 + tall, z, cx + wide + 1, y0 + tall, z, WOOD.mast)
			for (let y = 0; y < tall; y++) {
				const billow = Math.sin(((y + 0.5) / tall) * Math.PI)
				for (let x = -wide; x <= wide; x++) {
					const curve = Math.cos((x / (wide + 1)) * 1.35)
					const out = 1 + Math.round(billow * curve * (2 + level * 0.18))
					const seam = Math.abs(x) % 5 === 4
					let color = seam || y === 0 ? look.sailShade : look.sail
					if (main && s === sails - 2 && isEmblem(x, y - Math.floor(tall / 2), tall, wide)) color = look.flag
					v.set(cx + x, y0 + y, z + out, color + sailCloth(billow * curve))
				}
			}
		}
		const tip = foot + height
		const flag = 6 + (main ? 3 : 0)
		for (let i = 1; i <= flag; i++)
			for (let y = 0; y < 3; y++) v.set(cx, tip - y, z - i, look.flag + flagCloth(i / flag))
	}
	return { v, center: { x: cx + 0.5, y: 3.5, z: length / 2 } }
}

/** Un teschio stilizzato, ridotto o assente se la vela è troppo piccola. */
function isEmblem(x: number, y: number, tall: number, wide: number) {
	const rows = ['.###.', '#####', '#.#.#', '#####', '.#.#.']
	if (tall < 8 || wide < 5) return false
	return rows[2 - y]?.[x + 2] === '#'
}

const cache = new Map<string, THREE.BufferGeometry>()

export function shipGeometry(ship: Ship) {
	const level = Math.min(ship.level, MAX_LOOK_LEVEL)
	const key = `${ship.owner}-${ship.category}-${level}`
	let geometry = cache.get(key)
	if (!geometry) {
		const { v, center } = buildShipVoxels(ship.owner, ship.category as ShipCategory, level)
		geometry = v.toGeometry(SHIP_VOXEL, center)
		cache.set(key, geometry)
	}
	return geometry
}
