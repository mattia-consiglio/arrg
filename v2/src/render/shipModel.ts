import type * as THREE from 'three'
import { CATEGORIES, MAX_LOOK_LEVEL, shipLength } from '../sim/data'
import type { BeastId, CategoryId, FactionId, Owner, Ship } from '../sim/types'
import { SHIP_LOOKS, type Look, type Mast } from './shipLooks'
import { flagCloth, sailCloth, Voxels } from './voxel'

/** Lato di un cubetto delle navi. Piccolo apposta: l'effetto pixel resta discreto. */
export const SHIP_VOXEL = 0.17

const WOOD = { dark: 0x5e3620, deck: 0xc08f58, mast: 0x6b4226 }
const IRON = 0x2b2d33
const LANTERN = 0xffd56b
/** Vetri: di giorno ambra, di notte accesi. */
const WINDOW = 0xe9b85c

interface Colors {
	sail: number
	sailShade: number
	stripe: number
	flag: number
}

/** Torri e mostri hanno modelli propri. */
export type ShipCategory = Exclude<CategoryId, 'tower' | BeastId>

const NAVY = { sail: 0xe8eef4, sailShade: 0xc6d2de, stripe: 0x2f5fa8, flag: 0x2f5fa8 }
const BUCCANEERS = { sail: 0x8a3a5a, sailShade: 0x6e2c47, stripe: 0xe2c48b, flag: 0x1c1d22 }

const COLORS: Record<Owner | FactionId, Record<ShipCategory, Colors>> = {
	navy: { boss: NAVY, flagship: NAVY, cargo: NAVY, bomb: { ...NAVY, stripe: 0x46505e }, ward: { ...NAVY, stripe: 0xd9a63f } },
	bucs: { boss: BUCCANEERS, flagship: BUCCANEERS, cargo: BUCCANEERS, bomb: { ...BUCCANEERS, stripe: 0xd06a2c }, ward: { ...BUCCANEERS, stripe: 0x4d7f5c } },
	player: {
		boss: { sail: 0x26242c, sailShade: 0x1b1a20, stripe: 0xd9a63f, flag: 0xa3262f },
		flagship: { sail: 0xf4ead2, sailShade: 0xdccfb0, stripe: 0xc8452f, flag: 0x1c1d22 },
		cargo: { sail: 0xcfe6c4, sailShade: 0xa9cc9c, stripe: 0x3f8f6b, flag: 0x2f7d4a },
		bomb: { sail: 0xf4ead2, sailShade: 0xdccfb0, stripe: 0x3a3c44, flag: 0x2f7d4a },
		ward: { sail: 0xf4ead2, sailShade: 0xdccfb0, stripe: 0x2f5fa8, flag: 0x2f7d4a },
	},
	enemy: {
		boss: { sail: 0x26242c, sailShade: 0x1b1a20, stripe: 0xd9a63f, flag: 0xa3262f },
		flagship: { sail: 0xb7473c, sailShade: 0x963830, stripe: 0xe2c48b, flag: 0xe8dcc0 },
		cargo: { sail: 0xd8b26a, sailShade: 0xbb9550, stripe: 0x4d7f5c, flag: 0xe8dcc0 },
		bomb: { sail: 0x55586a, sailShade: 0x444656, stripe: 0xd06a2c, flag: 0xe8dcc0 },
		ward: { sail: 0x4b78a8, sailShade: 0x3c638c, stripe: 0xe2c48b, flag: 0xe8dcc0 },
	},
}


/** Metà della larghezza dello scafo in unità di mondo. */
export const shipBeam = (category: ShipCategory, level: number) =>
	(shipLength(level) * CATEGORIES[category].beam + SHIP_VOXEL) / 2

/** La bocca di un cannone rispetto al centro della nave. `side` è 1 verso +x, -1 verso -x. */
interface Muzzle {
	side: number
	x: number
	y: number
	z: number
}

/** Altezza di un piano dei castelli, in cubetti. */
const STOREY = 4

const lookOf = (level: number) => SHIP_LOOKS[Math.max(1, Math.min(level, MAX_LOOK_LEVEL)) - 1]

/** Alberi di una categoria: una bombarda ne ha al massimo due, per lasciare posto ai mortai. */
function mastsOf(category: ShipCategory, look: Look): Mast[] {
	if (category !== 'bomb' || look.masts.length < 3) return look.masts
	const [tallest, next] = [...look.masts].sort((a, b) => b.height - a.height)
	return [{ ...next, at: 0.2 }, { ...tallest, at: 0.5 }]
}

const cubes = (level: number) => Math.round(shipLength(level) / SHIP_VOXEL)

/** Altezza del ponte sull'acqua, in unità di mondo. */
export const deckHeight = (level: number) => lookOf(level).depth * SHIP_VOXEL

/** Altezza della punta dell'albero più alto sull'acqua, in unità di mondo. */
export function shipHeight(level: number) {
	const { depth, masts } = lookOf(level)
	return (depth + Math.max(...masts.map(m => m.height)) * cubes(level)) * SHIP_VOXEL
}

/**
 * Costruisce la nave dai suoi dati: ogni livello ha il suo aspetto, con ponti,
 * castelli, alberi, vele e finestre propri. La prua guarda verso +z.
 */
export function buildShipVoxels(owner: Owner | FactionId, category: ShipCategory, lookLevel: number) {
	const colors = COLORS[owner][category]
	const level = Math.max(1, Math.min(lookLevel, MAX_LOOK_LEVEL))
	const look = lookOf(level)
	const masts = mastsOf(category, look)
	const length = cubes(level)
	const beam = Math.round((length * CATEGORIES[category].beam) / 2) * 2 + 1
	const { depth } = look
	const mastTop = Math.round(length * Math.max(...masts.map(m => m.height)))
	const bowsprit = Math.round(length * (level === 1 ? 0.06 : 0.2))
	const v = new Voxels(beam + 26, depth + Math.max(mastTop, look.stern * STOREY) + 26, length + bowsprit + 8)
	const cx = Math.floor(v.w / 2)
	const { wood, plank, trim } = look.hull
	const band = look.hull.band || colors.stripe

	/** Piani sopra il ponte: a gradini, più corti salendo. */
	const storeys = (z: number) => {
		const t = z / (length - 1)
		let count = 0
		while (count < look.stern && t < 0.34 - count * 0.045) count++
		if (count) return count
		while (count < look.bow && t > 0.8 + count * 0.05 && t < 0.95) count++
		return count
	}
	const top = (z: number) => depth + storeys(Math.max(0, Math.min(length - 1, z))) * STOREY
	const halfWidth = (z: number, y: number) => {
		const t = z / (length - 1)
		const bow = t > 0.6 ? Math.sqrt(Math.max(0, 1 - ((t - 0.6) / 0.4) ** 2)) : 1
		const stern = t < 0.15 ? 0.78 + (t / 0.15) * 0.22 : 1
		const flare = 0.5 + 0.5 * Math.sqrt(Math.min(1, y / (Math.min(depth, 12) * 0.7)))
		// Sopra il ponte i castelli si stringono un po' a ogni piano.
		const lean = 1 - Math.max(0, y - depth) * 0.009
		return ((beam - 1) / 2) * bow * stern * flare * lean
	}
	const edgeAt = (z: number, y: number) => Math.round(halfWidth(z, y))
	/** Riga dei cannoni: la prima subito sotto il ponte. */
	const rowY = (row: number) => Math.max(depth - 4, 5) - row * 4
	const rows = category === 'cargo' ? Math.min(1, look.gunRows) : look.gunRows

	// Scafo e castelli.
	for (let z = 0; z < length; z++) {
		const high = top(z)
		for (let y = 0; y <= high + 1; y++) {
			const edge = edgeAt(z, y)
			for (let x = -edge; x <= edge; x++) {
				const outer = Math.abs(x) >= edge - 0.5 || z === 0 || halfWidth(z + 1, y) < Math.abs(x) - 0.5
				if (y > high) {
					// Il parapetto: pieno sulle barche, a colonnine sulle navi grandi.
					if (outer && (level < 5 || z % 3 !== 1)) v.set(cx + x, y, z, trim)
					continue
				}
				const wall = y > depth && top(z + 1) < y
				let color = y === high ? ((z + (x >> 2) * 3) % 5 === 0 ? 0xb07f4b : WOOD.deck) : wood
				if (outer || wall) {
					color = y % 3 === 0 ? plank : wood
					if (y < 4) color = level >= 8 ? 0x6e2f28 : WOOD.dark
					const up = y - depth
					if (up > 0 && up % STOREY === 0) color = trim
					if (y === depth) color = trim
					for (let row = 0; row < look.gunRows; row++) if (y === rowY(row) + 2 || (level >= 7 && y === rowY(row) - 1)) color = band
					if (level < 7 && y === depth - 1) color = colors.stripe
				}
				v.set(cx + x, y, z, color)
			}
		}
	}
	// La barca più piccola è aperta: si vedono le panche.
	if (level === 1)
		for (let z = 5; z < length - 9; z++) {
			const edge = edgeAt(z, depth) - 2
			for (let x = -edge; x <= edge; x++) {
				v.set(cx + x, depth, z, 0)
				v.set(cx + x, depth - 1, z, z % 8 < 2 ? WOOD.deck : WOOD.dark)
			}
		}

	// Portelli aperti e bocche dei cannoni, sfalsati tra una fila e l'altra.
	const guns = 2 + Math.floor(level * 0.75) + (category === 'bomb' ? 1 : 0)
	const muzzles: Muzzle[] = []
	for (let row = 0; row < rows; row++)
		for (let i = 0; i < guns; i++) {
			const z = Math.round(length * (0.2 + (0.56 * (i + 0.5 + (row % 2) * 0.35)) / guns))
			const y = rowY(row)
			if (y < 1) continue
			const edge = edgeAt(z, y)
			for (const s of [-1, 1]) {
				v.box(cx + s * edge, y, z, cx + s * edge, y + 1, z + 1, 0x1c120b)
				if (level >= 5) v.box(cx + s * edge + s, y + 2, z, cx + s * edge + s, y + 2, z + 1, colors.stripe)
				const [a, b] = [cx + s * (edge + 1), cx + s * (edge + (level >= 5 ? 3 : 2))]
				v.box(Math.min(a, b), y, z, Math.max(a, b), y, z, IRON)
				muzzles.push({ side: s, x: b + (s > 0 ? 1 : 0), y: y + 0.5, z: z + 0.5 })
			}
		}
	if (look.portholes)
		for (let z = Math.round(length * 0.22); z < length * 0.82; z += 5) {
			const y = depth - 1
			for (const s of [-1, 1]) {
				v.set(cx + s * edgeAt(z, y), y, z, WINDOW)
				v.set(cx + s * edgeAt(z + 1, y), y, z + 1, trim)
			}
		}

	// Finestre dei castelli: specchio di poppa, fianchi e pareti verso il ponte.
	const middle = Math.floor(length / 2)
	for (let k = 0; k < look.stern; k++) {
		const y = depth + k * STOREY + 2
		for (let x = -edgeAt(0, y) + 2; x <= edgeAt(0, y) - 2; x++) if (Math.abs(x) % 3 !== 1 || level < 5) v.box(cx + x, y, 0, cx + x, y + 1, 0, x % 2 && level < 5 ? wood : WINDOW)
		for (let z = 3; z < middle && top(z) > y; z += 4)
			for (const s of [-1, 1]) v.box(cx + s * edgeAt(z, y), y, z, cx + s * edgeAt(z, y), y + 1, z, WINDOW)
	}
	if (level >= 3)
		for (let z = 1; z < length - 1; z++)
			for (let y = depth + 2; y < top(z); y += STOREY) {
				if (top(z + 1) >= y) continue
				// Una porta al centro e finestre ai lati.
				v.box(cx, y - 1, z, cx, y + 1, z, WOOD.dark)
				for (const x of [3, 6, 9]) if (x < edgeAt(z, y) - 1) for (const s of [-1, 1]) v.set(cx + s * x, y, z, WINDOW)
			}
	if (look.galleries)
		for (let k = 0; k < Math.min(3, look.stern); k++) {
			const y = depth + k * STOREY - 2
			for (const s of [-1, 1])
				for (let z = 0; z < 9; z++) {
					const x = cx + s * (edgeAt(z, y) + 1)
					v.set(x, y, z, trim)
					v.box(x, y + 1, z, x, y + 2, z, z % 3 === 1 ? WINDOW : wood)
					v.set(x, y + 3, z, trim)
				}
		}
	// Coronamento e fanali.
	const roof = top(0)
	if (level >= 7) {
		const half = edgeAt(0, roof)
		for (let x = -half; x <= half; x++) v.box(cx + x, roof + 1, 0, cx + x, roof + 2 + Math.round((1 - (x / half) ** 2) * 3), 0, x % 3 ? trim : band)
	}
	for (let i = 0; i < look.lanterns; i++) {
		const x = cx + Math.round((i - (look.lanterns - 1) / 2) * beam * 0.26)
		const tall = roof + (level >= 7 ? 6 : 3)
		v.box(x, roof + 1, 1, x, tall, 1, IRON)
		v.box(x, tall + 1, 1, x, tall + (level >= 6 ? 2 : 1), level >= 6 ? 2 : 1, LANTERN)
		if (level >= 6) v.set(x, tall + 3, 1, trim)
	}

	// Bompresso, polena e tagliamare.
	const sprit = (i: number) => depth + 2 + Math.round(i * 0.42)
	for (let i = 0; i < bowsprit; i++) v.box(cx, sprit(i), length - 2 + i, cx, sprit(i) + 1, length - 2 + i, WOOD.mast)
	if (level >= 5) for (let i = 0; i < 5; i++) v.box(cx, depth - 5 + i, length - 1 + i, cx, depth - 1, length - 1 + i, i % 2 ? trim : wood)
	if (look.figurehead) {
		v.box(cx - 1, depth - 3, length + 2, cx + 1, depth + 1, length + 4, 0xf0c04a)
		v.box(cx, depth + 2, length + 3, cx, depth + 3, length + 5, 0xffe08a)
	}

	// Ponte: grate, lancia, carico o mortai.
	const waist = Math.round(length * 0.56)
	if (level >= 3) for (let z = -3; z <= 3; z++) for (let x = -2; x <= 2; x++) v.set(cx + x, depth + (Math.abs(x) === 2 || Math.abs(z) === 3 ? 1 : 0), waist + z, (x + z) % 2 ? 0x3a2415 : WOOD.dark)
	if (look.boat && category !== 'cargo' && category !== 'bomb')
		for (let z = -6; z <= 6; z++) {
			const half = Math.round(2.4 * Math.sqrt(1 - (z / 7) ** 2))
			for (let x = -half; x <= half; x++) v.box(cx + x, depth + 2, waist + 7 + z, cx + x, depth + (Math.abs(x) === half || Math.abs(z) === 6 ? 4 : 2), waist + 7 + z, Math.abs(x) === half ? colors.stripe : WOOD.deck)
		}
	if (category === 'cargo') {
		const [from, to] = [Math.round(length * 0.37), Math.round(length * 0.76)]
		const stack = 1 + Math.floor(level / 4)
		for (let z = from, i = 0; z < to; z += 4, i++)
			for (let x = -edgeAt(z, depth) + 3, k = 0; x < edgeAt(z, depth) - 4; x += 4, k++) {
				const high = ((i * 7 + k * 5) % (stack + 1)) * 3
				if (high) v.box(cx + x, depth + 1, z, cx + x + 2, depth + high, z + 2, [0xa8743c, 0x8c9a5a, 0xc9a86a, 0x7a5636][(i * 3 + k) % 4])
			}
	}
	if (category === 'bomb')
		for (let i = 0; i < 1 + Math.floor(level / 4); i++) {
			const z = Math.round(length * (0.74 - i * 0.12))
			v.box(cx - 3, depth + 1, z - 1, cx + 3, depth + 1, z + 5, WOOD.dark)
			v.box(cx - 2, depth + 2, z, cx + 2, depth + 4, z + 4, IRON)
			v.box(cx - 1, depth + 5, z + 2, cx + 1, depth + 7, z + 4, 0x16171b)
			v.set(cx, depth + 7, z + 3, 0)
		}
	// Un vascello ha il fianco corazzato con piastre di ferro.
	if (category === 'ward')
		for (let z = Math.round(length * 0.18); z < length * 0.8; z++)
			for (const s of [-1, 1]) for (const y of [4, 5]) v.set(cx + s * edgeAt(z, y), y, z, z % 6 === 0 ? 0x9aa3ad : 0x6f7983)

	/** Colore di un punto della vela: `u` va da un lato all'altro tra -1 e 1, `t` dal basso all'alto tra 0 e 1. */
	const cloth = (x: number, y: number, u: number, t: number) => {
		if (look.pattern === 'bordered' && (Math.abs(u) > 0.86 || t < 0.12)) return level === 10 ? 0xd9a63f : colors.stripe
		if (look.pattern === 'striped' && Math.floor(Math.abs(x) / 3) % 2 === 1) return colors.stripe
		if (look.pattern === 'patched' && ((x > 2 && x < 7 && y > 5 && y < 10) || (x > 8 && y > 13 && y < 17))) return 0xb99a68
		return Math.abs(x) % 5 === 4 ? colors.sailShade : colors.sail
	}
	/** Una vela triangolare o a trapezio lungo la chiglia: per ogni altezza, da dove a dove arriva. */
	const foreAft = (y0: number, y1: number, span: (t: number) => [number, number], side = 0) => {
		for (let y = y0; y <= y1; y++) {
			const t = (y - y0) / Math.max(1, y1 - y0)
			const [from, to] = span(t).map(Math.round)
			for (let z = from; z <= to; z++) {
				const u = to > from ? ((z - from) / (to - from)) * 2 - 1 : 0
				const billow = Math.sin(t * Math.PI) * Math.cos(u * 1.35)
				v.set(cx + side + Math.round(billow * 2.4), y, z, cloth(z - from, y - y0, u, t) + sailCloth(Math.max(0, billow)))
			}
		}
	}
	const rope = (a: [number, number, number], b: [number, number, number]) => {
		const steps = Math.max(...a.map((c, i) => Math.abs(b[i] - c)))
		for (let i = 0; i <= steps; i++) {
			const [x, y, z] = a.map((c, k) => Math.round(c + ((b[k] - c) * i) / steps))
			if (!v.get(x, y, z)) v.set(x, y, z, 0x4a3626)
		}
	}

	const main = masts.reduce((a, b) => (b.height > a.height ? b : a))
	for (const mast of masts) {
		const z = Math.round(length * mast.at)
		const foot = top(z)
		const tip = depth + Math.round(length * mast.height)
		const isMain = mast === main
		v.box(cx, foot, z, cx + (level >= 5 ? 1 : 0), tip, z, WOOD.mast)
		if (mast.rig === 'square') {
			const base = foot + 5
			const room = tip - 3 - base
			// Le vele in alto sono più basse e più strette di quelle in basso.
			const weights = Array.from({ length: mast.sails }, (_, i) => 1.5 - (0.8 * i) / Math.max(1, mast.sails - 1))
			const total = weights.reduce((a, b) => a + b, 0)
			let y0 = base
			weights.forEach((weight, s) => {
				const tall = Math.max(4, Math.floor((room * weight) / total) - 1)
				const wide = Math.round(beam * (0.78 - (0.4 * s) / Math.max(2, mast.sails)) * (isMain ? 1 : 0.85))
				v.box(cx - wide - 1, y0 + tall, z, cx + wide + 1, y0 + tall, z, WOOD.mast)
				for (let y = 0; y < tall; y++) {
					const t = y / tall
					const billow = Math.sin(((y + 0.5) / tall) * Math.PI)
					for (let x = -wide; x <= wide; x++) {
						const curve = Math.cos((x / (wide + 1)) * 1.35)
						const out = 1 + Math.round(billow * curve * (2 + level * 0.2))
						let color = cloth(x, y, x / wide, t)
						if (isMain && s === Math.min(1, mast.sails - 1) && isEmblem(x, y - Math.floor(tall / 2), tall, wide)) color = colors.flag
						v.set(cx + x, y0 + y, z + out, color + sailCloth(billow * curve))
					}
				}
				y0 += tall + 1
			})
		}
		if (mast.rig === 'gaff') {
			const reach = Math.min(z - 2, Math.round(length * (masts.length > 1 ? 0.29 : 0.5)))
			const [low, high] = [foot + 4, tip - 7]
			v.box(cx, low - 1, z - reach - 1, cx, low - 1, z, WOOD.mast)
			foreAft(low, high, t => [z - reach + t * reach * 0.42 , z - 1])
			for (let i = 0; i <= reach * 0.62; i++) v.set(cx, high + 1 + Math.round(i * 0.35), z - i, WOOD.mast)
		}
		if (mast.rig === 'lateen') {
			const reach = Math.round((tip - foot) * 0.62)
			const low = foot + 4
			const high = tip + 2
			// L'antenna scende in avanti, la vela pende da lì verso poppa.
			const yard = (y: number) => z + reach * 0.55 - ((y - low) / (high - low)) * reach * 1.05
			for (let y = low - 1; y <= high; y++) v.box(cx, y, Math.round(yard(y)), cx, y, Math.round(yard(y)) + 1, WOOD.mast)
			foreAft(low, high - 2, t => [Math.max(1, z - reach * (0.75 - t * 0.2)), yard(low + t * (high - 2 - low)) - 1])
		}
		if (look.nest && mast.rig === 'square') {
			const y = foot + Math.round((tip - foot) * 0.6)
			for (let x = -2; x <= 3; x++) for (let k = -3; k <= 0; k++) {
				v.set(cx + x, y, z + k, WOOD.dark)
				if (x === -2 || x === 3 || k === -3) v.set(cx + x, y + 1, z + k, trim)
			}
		}
		if (look.rigging)
			for (const s of [-1, 1])
				for (const k of level >= 7 ? [-5, -1, 3] : [-4, 1]) {
					const edge = edgeAt(Math.max(0, z + k), foot)
					rope([cx + s * edge, foot + 1, z + k], [cx, foot + Math.round((tip - foot) * 0.62), z - 1])
				}
		const flag = (isMain ? 9 : 6) + (level >= 8 && isMain ? 9 : 0)
		const deep = level >= 8 && isMain ? 2 : 3
		for (let i = 1; i <= flag; i++) for (let y = 0; y < deep; y++) v.set(cx, tip - y, z - i, colors.flag + flagCloth(i / flag))
	}

	// Fiocchi, tesi tra il primo albero e la punta del bompresso.
	const fore = masts.reduce((a, b) => (b.at > a.at ? b : a))
	const foreZ = Math.round(length * fore.at)
	const foreTip = depth + Math.round(length * fore.height)
	for (let i = 0; i < look.jibs; i++) {
		const far = length - 3 + bowsprit * (1 - i * 0.34)
		const near = Math.max(foreZ + 4, far - length * 0.24)
		const low = sprit(Math.max(0, far - length)) + 2
		const high = Math.round(low + (foreTip - low) * (0.82 - i * 0.12))
		foreAft(low, high, t => [near - (near - foreZ - 3) * t, far - (far - foreZ - 4) * t], i % 2)
	}
	if (look.spritsail) {
		const z = length + Math.round(bowsprit * 0.55)
		const y = sprit(z - length)
		const wide = Math.round(beam * 0.36)
		v.box(cx - wide - 1, y, z, cx + wide + 1, y, z, WOOD.mast)
		for (let k = 1; k <= 7; k++) for (let x = -wide; x <= wide; x++) v.set(cx + x, y - k, z + (k > 1 && k < 6 ? 1 : 0), cloth(x, k, x / wide, 1 - k / 7) + sailCloth(0.3))
	}
	// La nave regina porta anche un lungo stendardo a poppa.
	if (level >= 6) {
		const pole = roof + (level >= 7 ? 5 : 1)
		for (let i = 0; i < 9; i++) v.set(cx, pole + i, 0, WOOD.mast)
	}
	const center = { x: cx + 0.5, y: 3.5, z: length / 2 }
	const toWorld = ({ side, x, y, z }: Muzzle): Muzzle => ({
		side, x: (x - center.x) * SHIP_VOXEL, y: (y - center.y) * SHIP_VOXEL, z: (z - center.z) * SHIP_VOXEL,
	})
	return { v, center, muzzles: muzzles.map(toWorld).sort((a, b) => a.z - b.z) }
}

/** Un teschio stilizzato, ridotto o assente se la vela è troppo piccola. */
function isEmblem(x: number, y: number, tall: number, wide: number) {
	const rows = ['.###.', '#####', '#.#.#', '#####', '.#.#.']
	if (tall < 8 || wide < 5) return false
	return rows[2 - y]?.[x + 2] === '#'
}

const cache = new Map<string, { body: THREE.BufferGeometry; lights: THREE.BufferGeometry; muzzles: Muzzle[] }>()

function modelOf(ship: Pick<Ship, 'owner' | 'category' | 'level'> & { faction?: FactionId | null }) {
	const side = ship.faction ?? ship.owner
	const level = Math.min(ship.level, MAX_LOOK_LEVEL)
	const key = `${side}-${ship.category}-${level}`
	let model = cache.get(key)
	if (!model) {
		const { v, center, muzzles } = buildShipVoxels(side, ship.category as ShipCategory, level)
		model = {
			muzzles,
			body: v.toGeometry(SHIP_VOXEL, center),
			lights: v.toGeometry(SHIP_VOXEL, center, { jitter: 0, only: [LANTERN, WINDOW] }),
		}
		cache.set(key, model)
	}
	return model
}

export const shipGeometry = (ship: Ship) => modelOf(ship).body
/** Solo finestre e fanali: di notte si disegnano sopra il buio. */
export const shipLights = (ship: Ship) => modelOf(ship).lights

/** Il cannone che spara: `along` va da -1 a poppa a 1 a prua, `turn` alterna le file di ponti. */
export function muzzleOf(ship: Ship, side: number, along: number, turn: number) {
	const guns = modelOf(ship).muzzles.filter(gun => gun.side === side)
	const at = Math.round(((along + 1) / 2) * (guns.length - 1)) + (turn % 2)
	return guns[Math.max(0, Math.min(guns.length - 1, at))]
}
