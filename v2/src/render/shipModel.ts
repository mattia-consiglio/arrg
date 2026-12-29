import { cannonsOf, CATEGORIES, MAX_LOOK_LEVEL, shipLength } from '../sim/data'
import type { BeastId, CategoryId, FactionId, Owner, Ship } from '../sim/types'
import { SHIP_LOOKS, type Look, type Mast } from './shipLooks'
import { add, CANVAS, clamp, GLASS, IRON, mix, PLAIN, PLANKS, Shipyard, smooth, spread, unit, type Finish, type V3 } from './shipyard'
import { grading } from './lod'

/** Unità in cui sono misurati i fianchi in `shipLooks`. */
const STEP = 0.17

const WOOD = { dark: 0x5e3620, deck: 0xc08f58, mast: 0x6b4226 }
const GUN = 0x24262b
const ROPE = 0x3b2d20
const GOLD = 0xe8b440
const LANTERN = 0xffd56b
/** Vetri: di giorno scuri con il cielo che ci si specchia, di notte accesi. */
const WINDOW = 0x4a6470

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
	(shipLength(level) * CATEGORIES[category].beam + STEP) / 2

/** La bocca di un cannone rispetto al centro della nave. `side` è 1 verso +x, -1 verso -x. */
interface Muzzle {
	side: number
	x: number
	y: number
	z: number
}

/** Altezza di un piano dei castelli, e del parapetto. */
const STOREY = 0.64
const RAIL = 0.27
/** Quanto lo scafo scende sotto il pelo dell'acqua. */
const DRAUGHT = 0.75

const lookOf = (level: number) => SHIP_LOOKS[Math.max(1, Math.min(level, MAX_LOOK_LEVEL)) - 1]

/** Alberi di una categoria: una bombarda ne ha al massimo due, per lasciare posto ai mortai. */
function mastsOf(category: ShipCategory, look: Look): Mast[] {
	if (category !== 'bomb' || look.masts.length < 3) return look.masts
	const [tallest, next] = [...look.masts].sort((a, b) => b.height - a.height)
	return [{ ...next, at: 0.2 }, { ...tallest, at: 0.5 }]
}

/** Altezza del ponte sull'acqua, in unità di mondo. */
export const deckHeight = (level: number) => (lookOf(level).depth - 3) * STEP

/** Quanto il castello di poppa sta sopra il ponte. */
export const castleHeight = (level: number) => lookOf(level).stern * STOREY

/** Da quale punto della vita rimasta una nave si vede danneggiata, e poi in fiamme. */
const WORN = [0.66, 0.33]
/** 0 intatta, 1 danneggiata, 2 in fiamme. */
export const wearOf = (hp: number, maxHp: number) => WORN.filter(limit => hp <= maxHp * limit).length

/** Altezza della punta dell'albero più alto sull'acqua. */
export const shipHeight = (level: number) => deckHeight(level) + Math.max(...lookOf(level).masts.map(m => m.height)) * shipLength(level)

/**
 * Costruisce la nave dai suoi dati: ogni livello ha il suo aspetto, con ponti,
 * castelli, alberi, vele e finestre propri. La prua guarda verso +z.
 */
function* layDown(owner: Owner | FactionId, category: ShipCategory, lookLevel: number) {
	const colors = COLORS[owner][category]
	const level = Math.max(1, Math.min(lookLevel, MAX_LOOK_LEVEL))
	const look = lookOf(level)
	const masts = mastsOf(category, look)
	const length = shipLength(level)
	const beam = shipBeam(category, level)
	const deck = deckHeight(level)
	const { wood, plank, trim } = look.hull
	const band = look.hull.band || colors.stripe
	const yard = new Shipyard()
	const lamps = new Shipyard()
	const big = level >= 5
	const rail = level === 1 ? 0.14 : level < 4 ? 0.2 : RAIL

	// --- Forma dello scafo. `t` va da 0 a poppa a 1 a prua ---

	/** La linea del ponte sale verso le estremità. */
	const sheer = (t: number) => length * 0.02 * (2 * t - 0.92) ** 2
	const sternEnd = (k: number) => 0.34 - k * 0.045
	const bowStart = (k: number) => 0.8 + k * 0.05
	const storeys = (t: number) => {
		let count = 0
		while (count < look.stern && t < sternEnd(count)) count++
		if (count) return count
		while (count < look.bow && t > bowStart(count)) count++
		return count
	}
	const deckAt = (t: number) => deck + sheer(t) + storeys(t) * STOREY
	const full = category === 'cargo' ? 0.7 : 0.58
	/** Mezza larghezza a una certa altezza: stretta in basso, piena al galleggiamento, un po' rientrante in alto. */
	const wide = (t: number, y: number) => {
		const h = (y + DRAUGHT) / (deck + DRAUGHT)
		const start = full - 0.14 * (1 - clamp(h))
		const bow = t > start ? Math.max(0, 1 - ((t - start) / (1 - start)) ** 2.1) ** (category === 'cargo' ? 0.58 : 0.72) : 1
		const stern = mix(0.8 - 0.25 * (1 - clamp(h * 1.6)), 1, smooth(0, 0.2, t))
		const belly = h < 0.6 ? 0.42 + 0.58 * Math.sin((clamp(h) / 0.6) * Math.PI * 0.5) ** 0.7 : 1 - (big ? 0.11 : -0.03) * smooth(0.55, 1.25, h) - Math.max(0, h - 1.25) * 0.045
		return beam * bow * stern * belly
	}
	const rake = (t: number, y: number) => (y * 0.2 + 0.1) * smooth(0.78, 1, t) - (Math.max(0, y) * 0.13 + 0.05) * smooth(0.12, 0, t)
	const hull = (t: number, y: number, side: number): V3 => [side * wide(t, y), y, (t - 0.5) * length + rake(t, y)]
	/** Verso fuori in un punto del fianco. */
	const outward = (t: number, y: number, side: number) => {
		const along = add(hull(Math.min(1, t + 0.004), y, side), hull(Math.max(0, t - 0.004), y, side), -1)
		const up = add(hull(t, y + 0.02, side), hull(t, y - 0.02, side), -1)
		const n = unit([along[1] * up[2] - along[2] * up[1], along[2] * up[0] - along[0] * up[2], along[0] * up[1] - along[1] * up[0]])
		return { n: (n[0] * side < 0 ? [-n[0], -n[1], -n[2]] : n) as V3, along: unit(along), up: unit(up) }
	}

	// Le stazioni lungo lo scafo sono più fitte a prua, e doppie dove cambia il numero di piani.
	const steps = [...Array.from({ length: look.stern }, (_, k) => sternEnd(k)), ...Array.from({ length: look.bow }, (_, k) => bowStart(k))]
	const stations = [...spread(0, 0.2, 7), ...spread(0.2, full, 9).slice(1), ...spread(0, 1, 16).slice(1).map(s => full + (1 - full) * (1 - (1 - s) ** 1.7)), ...steps.flatMap(t => [t - 0.006, t + 0.006])].sort((a, b) => a - b).filter((t, i, all) => !i || t - all[i - 1] > 1e-4)

	/** Righe dei cannoni: la prima subito sotto il ponte. Sulle barche i pezzi stanno sul parapetto. */
	const onRail = deck < 0.8
	const rowY = (row: number) => (onRail ? deck + rail + 0.02 : deck - 0.42 - row * 0.54)
	const gunRows = onRail ? 1 : look.gunRows
	const rows = category === 'cargo' ? Math.min(1, gunRows) : gunRows

	// --- Fianchi ---
	const bottom = level >= 8 ? 0x6b2c24 : WOOD.dark
	const cuts = new Set([-DRAUGHT, -0.3, 0.02, 0.16, deck - 0.1, deck])
	if (!onRail) for (let row = 0; row < gunRows; row++) for (const e of [-0.21, 0.21]) cuts.add(rowY(row) + e)
	const heights = [...cuts].filter(y => y <= deck).sort((a, b) => a - b)
	const paint = (y: number) => {
		if (y < 0.09) return bottom
		if (!onRail) for (let row = 0; row < gunRows; row++) if (Math.abs(y - rowY(row)) < 0.2) return level >= 7 ? band : row ? plank : wood
		if (y > deck - 0.1 && !big) return colors.stripe
		return level >= 7 && y > 0.2 ? wood : plank
	}
	const below = (t: number) => mix(0.62, 1, smooth(-0.2, 0.9, t))
	for (const side of [-1, 1]) {
		heights.slice(1).forEach((high, j) => {
			const low = heights[j]
			const color = paint((low + high) / 2)
			yard.sheet(stations, high - low > 0.3 ? [0, 0.5, 1] : [0, 1], (t, v) => {
				const y = mix(low, high, v)
				return hull(t, y + sheer(t) * smooth(0, deck, y), side)
			}, { color, kind: PLANKS, shade: (_, v) => below(mix(low, high, v)), grain: (t, v) => [t * length, mix(low, high, v)] }, { facing: [side, 0, 0] })
		})
		// Dal ponte in su: castelli e parapetto, con dentro la parte che si vede dal ponte.
		const topAt = (t: number) => deckAt(t) + rail
		yard.sheet(stations, spread(0, 1, 5), (t, v) => hull(t, mix(deck + sheer(t), topAt(t), v), side), {
			color: (t, v) => (mix(deck + sheer(t), topAt(t), v) > deck + sheer(t) + 0.3 ? wood : plank), kind: PLANKS, grain: (t, _, p) => [t * length, p[1]],
		}, { facing: [side, 0, 0] })
		yard.sheet(stations.filter(t => t < 0.995), [0, 1], (t, v) => {
			const y = mix(deckAt(t) - 0.04, topAt(t), v)
			const [x, , z] = hull(t, y, side)
			return [side * Math.max(0, Math.abs(x) - 0.09), y, z]
		}, { color: plank, kind: PLANKS, shade: (_, v) => mix(0.5, 0.85, v), grain: (t, _, p) => [t * length, p[1]] }, { facing: [-side, 0, 0] })
		// Capo di banda.
		yard.sheet(stations, spread(0, 1, 3), (t, v) => {
			const y = topAt(t)
			const [x, , z] = hull(t, y, side)
			const edge = Math.abs(x)
			return [side * Math.max(0, edge + mix(0.05, -0.12, smooth(0.3, 0.7, v))), y + mix(-0.05, 0.05, smooth(0, 0.33, v)) - mix(0, 0.07, smooth(0.67, 1, v)), z]
		}, { color: trim, kind: PLANKS }, { facing: [0, 1, 0] })
		// Le cinte: tavole spesse che corrono da poppa a prua.
		const wales = onRail ? [deck - 0.06] : [deck - 0.03, ...Array.from({ length: gunRows }, (_, row) => rowY(row) - 0.26)]
		for (const y of wales) yard.tube(stations.filter((_, i) => i % 2 === 0 || i === stations.length - 1).map(t => {
			const at = y + sheer(t) * smooth(0, deck, y)
			return add(hull(t, at, side), outward(Math.min(t, 0.985), at, side).n, 0.012)
		}), 0.05, y > deck - 0.1 ? trim : 0x2a1a11, { sides: 5, caps: false, kind: PLANKS })
		for (let k = 1; k <= look.stern; k++)
			yard.tube(spread(0, sternEnd(k - 1), 6).map(t => add(hull(t, deck + sheer(t) + k * STOREY, side), [side, 0, 0], 0.012)), 0.04, trim, { sides: 5, caps: false })
		if (category === 'ward')
			// Un vascello ha il fianco corazzato con piastre di ferro.
			for (let i = 0; i < Math.round(length * 0.9); i++) {
				const t = 0.14 + (i / Math.round(length * 0.9)) * 0.68
				plate(t, 0.42, side, 0.66, 0.4, 0.035, 0x7d868f, IRON)
				for (const [a, b] of [[-0.26, 0.13], [0.26, 0.13], [-0.26, -0.13], [0.26, -0.13]]) plate(t + a / length, 0.42 + b, side, 0.05, 0.05, 0.055, 0xaab2ba, IRON)
			}
	}

	/** Un riquadro appoggiato sul fianco, `off` in fuori. */
	function plate(t: number, y: number, side: number, w: number, h: number, off: number, color: number, kind = PLAIN, into = yard) {
		const { n, along, up } = outward(t, y, side)
		const c = add(hull(t, y, side), n, off)
		into.sheet([-1, 1], [-1, 1], (u, v) => add(add(c, along, (u * w) / 2), up, (v * h) / 2), { color, kind }, { facing: n })
	}
	/** Una finestra con la sua cornice, che di notte si accende. */
	const pane = (t: number, y: number, side: number, w: number, h: number) => {
		plate(t, y, side, w + 0.09, h + 0.09, 0.022, trim)
		plate(t, y, side, w, h, 0.034, WINDOW, GLASS)
		plate(t, y, side, w, h, 0.036, WINDOW, GLASS, lamps)
		plate(t, y, side, 0.025, h, 0.042, WOOD.dark)
	}

	yield
	// --- Ponti ---
	const planks = (from: number, to: number, floor: number, shadow: number) => {
		const ts = stations.filter(t => t > from + 0.004 && t < to - 0.004)
		yard.sheet([from, ...ts, Math.min(to, 0.985)], spread(-1, 1, 6), (t, u) => {
			const y = floor + sheer(t)
			return [u * Math.max(0.01, wide(t, y) - 0.06), y + (1 - u * u) * 0.05, (t - 0.5) * length + rake(t, y)]
		}, { color: WOOD.deck, kind: PLANKS, shade: (t, u) => mix(0.62, 1, smooth(1, 0.72, Math.abs(u))) * mix(1, 0.7, shadow * smooth(from + 0.07, from, t)), grain: (t, u) => [t * length, u * beam] }, { facing: [0, 1, 0] })
	}
	if (level > 1) planks(look.stern ? sternEnd(0) : 0, look.bow ? bowStart(0) : 1, deck, look.stern ? 1 : 0)
	/** La parete di un castello, con porta e finestre, e la balaustra del ponte sopra. */
	const bulkhead = (t: number, k: number, facing: number) => {
		const [low, high] = [deck + sheer(t) + (k - 1) * STOREY, deck + sheer(t) + k * STOREY]
		const at = (u: number, y: number, off = 0): V3 => [u * (wide(t, y) - 0.05), y, (t - 0.5) * length + facing * off]
		const fixed = (x: number, y: number, w: number, h: number, off: number, color: number, kind = PLAIN, into = yard) =>
			into.sheet([-1, 1], [-1, 1], (u, v) => [x + (u * w) / 2, y + (v * h) / 2, (t - 0.5) * length + facing * off], { color, kind }, { facing: [0, 0, facing] })
		yard.sheet(spread(-1, 1, 4), [low - 0.05, high], (u, y) => at(u, y), { color: wood, kind: PLANKS, shade: (_, y) => (y > high - 0.1 ? 0.75 : 1) }, { facing: [0, 0, facing] })
		const middle = (low + high) / 2
		const half = wide(t, middle)
		fixed(0, middle - 0.04, 0.4, 0.54, 0.02, trim)
		fixed(0, middle - 0.05, 0.3, 0.48, 0.03, 0x3b2113, PLANKS)
		for (let x = 0.52; x < half - 0.3; x += 0.44)
			for (const s of [-1, 1]) {
				fixed(s * x, middle + 0.04, 0.29, 0.31, 0.02, trim)
				fixed(s * x, middle + 0.04, 0.21, 0.23, 0.03, WINDOW, GLASS)
				fixed(s * x, middle + 0.04, 0.21, 0.23, 0.032, WINDOW, GLASS, lamps)
				fixed(s * x, middle + 0.04, 0.02, 0.23, 0.04, WOOD.dark)
			}
		const bar = (y: number, r: number) => yard.tube([at(-1, y, 0.01), at(0, y, 0.01), at(1, y, 0.01)], r, trim, { sides: 5, caps: false })
		bar(high, 0.045)
		bar(high + rail, 0.035)
		const posts = Math.max(4, Math.round((half * 2) / 0.24))
		for (let i = 1; i < posts; i++) {
			const [x, , z] = at((i / posts) * 2 - 1, high)
			yard.tube([[x, high, z], [x, high + rail, z]], 0.022, trim, { sides: 4, caps: false })
		}
	}
	for (let k = 1; k <= look.stern; k++) {
		planks(0, sternEnd(k - 1), deck + k * STOREY, k < look.stern ? 1 : 0)
		bulkhead(sternEnd(k - 1), k, 1)
	}
	for (let k = 1; k <= look.bow; k++) {
		planks(bowStart(k - 1), 1, deck + k * STOREY, 0)
		bulkhead(bowStart(k - 1), k, -1)
	}
	if (level === 1) {
		// La barca più piccola è aperta: si vedono il fondo, le ordinate e le panche.
		yard.sheet(stations.filter(t => t < 0.995), spread(-1, 1, 8), (t, u) => {
			// Il fondo sta sopra il pelo dell'acqua, e sale verso poppa e prua: lì il beccheggio lo abbassa di più.
			const y = mix(0.36 + 0.2 * (2 * t - 1) ** 2, deck + sheer(t), Math.abs(u) ** 2.6)
			return [u * Math.max(0.01, wide(t, y) - 0.1), y, (t - 0.5) * length + rake(t, y)]
		}, { color: WOOD.deck, kind: PLANKS, shade: (_, u) => mix(0.55, 0.85, Math.abs(u)), grain: (t, u) => [t * length, u * beam] }, { facing: [0, 1, 0] })
		for (const t of [0.16, 0.34, 0.72]) yard.box([0, deck - 0.03, (t - 0.5) * length], [wide(t, deck) * 1.86, 0.07, 0.34], 0xb98a55)
		// Lo specchio di poppa visto da dentro.
		yard.sheet(spread(-1, 1, 6), spread(0.3, deck + sheer(0) + 0.08, 2), (u, y) => {
			const [x, , z] = hull(0, y, 1)
			return [u * x, y, z + 0.22]
		}, { color: plank, kind: PLANKS, shade: (_, y) => mix(0.55, 0.9, smooth(0.3, deck, y)), grain: (u, y) => [u * beam, y] }, { facing: [0, 0, 1] })
		yard.lathe([0.4, 0.36, -length * 0.1], [0, 1, 0], [[0.13, 0], [0.17, 0.15], [0.13, 0.3]], 0x8a5a34, { kind: PLANKS })
	}

	yield
	// --- Specchio di poppa ---
	const roof = deckAt(0) + rail
	const aft = (u: number, y: number, off = 0): V3 => {
		const [x, , z] = hull(0, y, 1)
		return [u * x, y, z - off]
	}
	const crown = level >= 7 ? 0.62 : level >= 4 ? 0.2 : 0.05
	const seams = [...new Set([...heights, ...spread(deck, roof, Math.max(1, look.stern))])].sort((a, b) => a - b)
	seams.slice(1).forEach((high, j) => {
		const low = seams[j]
		yard.sheet(spread(-1, 1, 6), [low, high], (u, y) => aft(u, y), { color: high > deck ? wood : paint((low + high) / 2), kind: PLANKS, shade: (_, y) => below(y) }, { facing: [0, 0, -1], both: true })
	})
	yard.sheet(spread(-1, 1, 14), [0, 1], (u, v) => aft(u, roof + v * (0.05 + crown * (1 - u * u) ** 0.8), 0), { color: level >= 7 ? band : trim, kind: PLANKS }, { facing: [0, 0, -1], both: true })
	yard.tube(spread(-1, 1, 14).map(u => aft(u, roof + 0.05 + crown * (1 - u * u) ** 0.8, 0.01)), 0.05, trim, { sides: 5 })
	const glazed = (y: number, h: number) => {
		const half = wide(0, y)
		const n = Math.max(1, Math.round((half * 2 - 0.3) / 0.46))
		for (let i = 0; i < n; i++) {
			const x = (i - (n - 1) / 2) * 0.46
			const at = (w: number, tall: number, off: number, color: number, kind = PLAIN, into = yard) =>
				into.sheet([-1, 1], [-1, 1], (u, v) => {
					const [, yy, z] = aft(0, y + (v * tall) / 2, off)
					return [x + (u * w) / 2, yy, z]
				}, { color, kind }, { facing: [0, 0, -1] })
			at(0.38, h + 0.1, 0.02, trim)
			at(0.28, h, 0.032, WINDOW, GLASS)
			at(0.28, h, 0.034, WINDOW, GLASS, lamps)
			at(0.022, h, 0.042, WOOD.dark)
			at(0.28, 0.022, 0.043, WOOD.dark)
		}
	}
	for (let k = 0; k < look.stern; k++) {
		const y = deck + sheer(0) + (k + 0.5) * STOREY
		if (level >= 2) glazed(y, 0.32)
		yard.tube(spread(-1, 1, 6).map(u => aft(u, y - STOREY / 2, 0.02)), 0.055, trim, { sides: 5 })
		if (level >= 3) for (let t = 0.06; t < sternEnd(k) - 0.03; t += 0.62 / length) for (const s of [-1, 1]) pane(t, deck + sheer(t) + (k + 0.5) * STOREY, s, 0.24, 0.26)
	}
	if (level >= 7) glazed(deck - 0.36, 0.3)
	if (!look.stern) yard.box([0, 0.1, -length / 2 - 0.12], [0.06, deck + 0.7, 0.24], WOOD.dark)
	else yard.box([0, 0.05, -length / 2 - 0.2], [0.09, 1.1, 0.32], WOOD.dark)
	// Gallerie: torrette vetrate ai lati della poppa.
	if (look.galleries)
		for (const s of [-1, 1]) {
			const tall = Math.min(3, look.stern) * STOREY
			const base: V3 = [s * (wide(0.05, deck) + 0.02), deck - 0.5, -length * 0.45]
			yard.tube([0, 0.3, 0.5, tall + 0.5, tall + 0.75, tall + 1].map(y => add(base, [0, 1, 0], y - 0.1)), t => [0.05, 0.24, 0.33, 0.33, 0.2, 0.02][Math.round(t * 5)], t => (t > 0.7 ? trim : wood), { sides: 10, kind: PLANKS })
			for (let k = 0; k < Math.min(3, look.stern); k++) {
				const y = deck + 0.3 + k * STOREY
				yard.tube([add(base, [0, 1, 0], y - base[1] - 0.24), add(base, [0, 1, 0], y - base[1] - 0.18)], 0.38, trim, { sides: 10 })
				for (const a of [-1.1, 0, 1.1]) {
					const n: V3 = [Math.cos(a) * s, 0, Math.sin(a)]
					const c = add(add(base, [0, 1, 0], y - base[1] + 0.05), n, 0.335)
					for (const [into, off] of [[yard, 0], [lamps, 0.002]] as const)
						into.sheet([-1, 1], [-1, 1], (u, v) => add(add(c, n, off), [-n[2] * u * 0.1, v * 0.15, n[0] * u * 0.1]), { color: WINDOW, kind: GLASS }, { facing: n })
				}
			}
		}
	for (let i = 0; i < look.lanterns; i++) {
		const x = (i - (look.lanterns - 1) / 2) * beam * 0.62
		const high = roof + crown + (i === (look.lanterns - 1) / 2 ? 0.42 : 0.22)
		const z = aft(0, roof)[2] - 0.12
		const s = level >= 6 ? 1 : 0.72
		yard.tube([[x, roof, z + 0.1], [x, high - 0.15 * s, z], [x, high, z]], 0.03, GUN, { sides: 5 })
		yard.lathe([x, high, z], [0, 1, 0], [[0.09 * s, 0], [0.13 * s, 0.05 * s], [0.13 * s, 0.07 * s]], trim)
		for (const [into, r] of [[yard, 0.11], [lamps, 0.113]] as const) into.lathe([x, high + 0.07 * s, z], [0, 1, 0], [[r * s, 0], [(r + 0.03) * s, 0.2 * s], [r * s, 0.26 * s]], LANTERN, { kind: GLASS })
		yard.lathe([x, high + 0.33 * s, z], [0, 1, 0], [[0.15 * s, 0], [0.08 * s, 0.09 * s], [0.02, 0.17 * s]], trim)
	}

	yield
	// --- Cannoni ---
	// Quanti ne ha davvero, divisi tra i ponti: quelli che avanzano vanno in basso, dove stavano i pezzi più pesanti.
	// I mortai di una bombarda sparano da tutte e due le parti, quindi contano su ogni fianco.
	const mortars = category === 'bomb' ? 1 + Math.floor(level / 4) : 0
	const total = cannonsOf(category, level) - mortars
	// Sulle navi più lunghe i ponti dei cannoni corrono quasi da un capo all'altro.
	const [aftmost, run] = level >= 7 ? [0.15, 0.66] : [0.2, 0.56]
	const muzzles: Muzzle[] = []
	for (let row = 0; row < rows; row++) {
		const guns = Math.floor((total + row) / rows)
		for (let i = 0; i < guns; i++) {
			const t = aftmost + (run * (i + 0.5 + (row % 2) * 0.35)) / guns
			const y = rowY(row) + sheer(t)
			for (const s of [-1, 1]) {
				const { n } = outward(t, onRail ? deck : y, s)
				const from = onRail ? add(hull(t, deck, s), [-s * 0.16, y - deck, 0]) : hull(t, y, s)
				const size = onRail ? 0.72 : 1
				if (!onRail) {
					plate(t, y, s, 0.42, 0.4, 0.012, trim)
					plate(t, y, s, 0.33, 0.31, 0.024, 0x120b07)
					// Il portello aperto, sollevato verso l'alto.
					const { along } = outward(t, y + 0.2, s)
					const hinge = add(hull(t, y + 0.18, s), n, 0.03)
					yard.sheet([-1, 1], [0, 1], (u, v) => add(add(hinge, along, u * 0.17), [n[0], 0.45, n[2]], v * 0.27), { color: colors.stripe, kind: PLANKS }, { facing: [0, 1, 0], both: true })
				}
				const reach = 0.5 * size
				yard.tube([0, 0.1, 0.82, 0.86, 1].map(k => add(from, [n[0], 0.03, n[2]], (k - 0.12) * reach)), k => [0.1, 0.085, 0.062, 0.085, 0.082][Math.round(k * 4)] * size, GUN, { sides: 8, kind: IRON })
				const tip = add(from, [n[0], 0.03, n[2]], reach)
				muzzles.push({ side: s, x: tip[0], y: tip[1], z: tip[2] })
			}
		}
	}
	if (look.portholes)
		for (let t = 0.4; t < 0.8; t += 0.8 / length)
			for (const s of [-1, 1]) {
				const y = deck - 0.14 + sheer(t)
				const { n, along, up } = outward(t, y, s)
				const c = hull(t, y, s)
				const disc = (r: number, off: number, color: number, kind = PLAIN, into = yard) =>
					into.sheet(spread(0, 1, 8), [0, 1], (a, v) => add(add(add(c, n, off), along, Math.cos(a * Math.PI * 2) * r * v), up, Math.sin(a * Math.PI * 2) * r * v), { color, kind }, { facing: n })
				disc(0.1, 0.02, GOLD, IRON)
				disc(0.068, 0.03, WINDOW, GLASS)
				disc(0.068, 0.032, WINDOW, GLASS, lamps)
			}

	yield
	// --- Prua: tagliamare, polena e bompresso ---
	const stem = (y: number): V3 => [0, y, length / 2 + rake(1, y)]
	const nose = deck + sheer(1)
	yard.tube(spread(-DRAUGHT, nose + rail * 0.6, 8).map(y => add(stem(y), [0, 0, 1], big ? 0.05 + 0.34 * smooth(0.1, nose, y) ** 2 : 0.02)), t => mix(0.09, 0.07, t), plank, { sides: 6, kind: PLANKS })
	const sprit = length * (level === 1 ? 0.06 : 0.22)
	const heel: V3 = [0, nose + 0.08, length / 2 - 0.5]
	const spritEnd: V3 = [0, nose + 0.12 + sprit * 0.42, length / 2 + sprit]
	const onSprit = (t: number): V3 => [0, mix(heel[1], spritEnd[1], t), mix(heel[2], spritEnd[2], t)]
	yard.tube([heel, onSprit(0.5), spritEnd], t => mix(0.1, 0.045, t) * (big ? 1.15 : 0.85), WOOD.mast, { sides: 7, kind: PLANKS })
	if (big) for (const s of [-1, 1]) yard.tube([hull(0.94, nose - 0.25, s), [s * 0.16, nose - 0.12, length / 2 + 0.36], [0, nose + 0.06, length / 2 + 0.72]], 0.045, trim, { sides: 5 })
	if (look.figurehead) {
		// Una figura dorata che si sporge in avanti: corpo, testa e ali.
		const at: V3 = [0, nose - 0.18, length / 2 + 0.62]
		yard.tube([at, add(at, [0, 0.26, 0.12]), add(at, [0, 0.44, 0.26])], t => [0.15, 0.17, 0.08][Math.round(t * 2)], GOLD, { sides: 8, kind: IRON })
		yard.lathe(add(at, [0, 0.46, 0.27]), [0, 0.9, 0.4], [[0.03, 0], [0.1, 0.06], [0.1, 0.14], [0.02, 0.21]], 0xf6cf6a, { kind: IRON })
		for (const s of [-1, 1]) yard.sheet([0, 0.5, 1], [0, 1], (u, v) => [s * (0.1 + u * 0.24), at[1] + 0.32 + u * 0.22 - v * (0.3 - u * 0.1), at[2] + 0.1 - u * 0.52], { color: GOLD, kind: IRON }, { both: true })
	}

	// --- Sul ponte ---
	const waist = (at: number): V3 => [0, deck + sheer(at) + 0.05, (at - 0.5) * length]
	if (level >= 3) {
		const at = waist(category === 'bomb' ? 0.4 : 0.6)
		yard.box(add(at, [0, 0.05, 0]), [0.86, 0.1, 1.02], WOOD.dark)
		for (let i = -3; i <= 3; i++) {
			yard.box(add(at, [i * 0.11, 0.11, 0]), [0.035, 0.03, 0.9], 0x8a5c36)
			yard.box(add(at, [0, 0.115, i * 0.13]), [0.76, 0.03, 0.035], 0x8a5c36)
		}
		// L'argano, con le barre infilate.
		const cap = waist(look.stern ? sternEnd(0) + 0.07 : 0.4)
		yard.lathe(cap, [0, 1, 0], [[0.19, 0], [0.11, 0.08], [0.11, 0.24], [0.19, 0.28], [0.19, 0.36]], WOOD.mast, { kind: PLANKS })
		for (const a of [0.3, 1.35, 2.4]) yard.tube([add(cap, [Math.cos(a) * 0.4, 0.32, Math.sin(a) * 0.4]), add(cap, [-Math.cos(a) * 0.4, 0.32, -Math.sin(a) * 0.4])], 0.02, 0xa87a4a, { sides: 4 })
	}
	if (look.boat && category !== 'cargo' && category !== 'bomb') {
		const at = add(waist(0.7), [0, 0.3, 0])
		for (const z of [-0.5, 0.5]) yard.box(add(at, [0, -0.17, z]), [0.7, 0.16, 0.12], WOOD.dark)
		const shape = (t: number) => 0.34 * Math.sqrt(Math.max(0, 1 - (2 * t - 1) ** 4))
		for (const s of [-1, 1]) {
			yard.sheet(spread(0, 1, 10), [0, 0.5, 1], (t, v) => [s * shape(t) * (0.35 + 0.65 * v ** 0.6), at[1] - 0.12 + v * 0.3, at[2] + (t - 0.5) * 1.9], { color: (_, v) => (v > 0.6 ? colors.stripe : 0xc9a06a), kind: PLANKS }, { both: true, facing: [s, 0, 0] })
		}
		for (const z of [-0.45, 0.1, 0.55]) yard.box(add(at, [0, 0.07, z]), [0.6, 0.04, 0.16], WOOD.deck)
	}
	if (category === 'cargo') {
		// Il carico cresce con il livello: casse, sacchi e barili legati sul ponte.
		const stack = 1 + Math.floor(level / 4)
		const [from, to] = [0.38, 0.76]
		const n = Math.floor(((to - from) * length) / 0.62)
		for (let i = 0; i < n; i++)
			for (let k = -2; k <= 2; k++) {
				const t = from + ((i + 0.5) / n) * (to - from)
				const x = k * 0.56
				if (Math.abs(x) > wide(t, deck) - 0.42) continue
				const base = add(waist(t), [x, 0, 0])
				const high = (i * 7 + (k + 2) * 5) % (stack + 1)
				for (let h = 0; h < high; h++) {
					const what = (i * 3 + k + 2 + h) % 4
					const at = add(base, [0, h * 0.46, 0])
					if (what === 1) yard.lathe(at, [0, 1, 0], [[0.17, 0], [0.23, 0.12], [0.24, 0.23], [0.23, 0.34], [0.17, 0.46]], t2 => (Math.abs(t2 - 0.5) > 0.2 && Math.abs(t2 - 0.5) < 0.3 ? GUN : 0x8a5a34), { sides: 10, kind: PLANKS })
					else if (what === 2) yard.lathe(at, [0, 1, 0], [[0.16, 0], [0.26, 0.09], [0.25, 0.26], [0.12, 0.38], [0.08, 0.44]], 0xcdb487, { sides: 9, kind: CANVAS })
					else {
						yard.box(add(at, [0, 0.23, 0]), [0.48, 0.46, 0.5], what ? 0x8f6b3e : 0xa8743c)
						for (const e of [-0.21, 0.21]) yard.box(add(at, [e, 0.235, 0]), [0.06, 0.47, 0.53], 0x6d4826)
					}
				}
			}
	}
	for (let i = 0; i < mortars; i++) {
		const at = waist(0.76 - i * 0.13)
		const mouth = add(add(at, [0, 0.2, -0.16]), [0, 0.8, 0.6], 0.66)
		muzzles.push({ side: 0, x: mouth[0], y: mouth[1], z: mouth[2] })
		yard.lathe(at, [0, 1, 0], [[0.58, 0], [0.58, 0.12], [0.5, 0.16]], WOOD.dark, { sides: 14, kind: PLANKS })
		for (const s of [-1, 1]) yard.box(add(at, [s * 0.3, 0.3, 0]), [0.12, 0.34, 0.62], 0x4d3020)
		const up: V3 = [0, 0.8, 0.6]
		yard.tube([0, 0.12, 0.5, 0.56, 0.66].map(d => add(add(at, [0, 0.2, -0.16]), up, d)), t => [0.2, 0.25, 0.2, 0.25, 0.24][Math.round(t * 4)], GUN, { sides: 12, kind: IRON })
		yard.lathe(add(add(at, [0, 0.2, -0.16]), up, 0.665), up, [[0.17, 0], [0.16, 0.003]], 0x08080a, { sides: 12 })
	}

	yield
	// --- Vele ---
	const rope = (a: V3, b: V3, r = 0.018) => yard.tube([a, b], r, ROPE, { sides: 3, caps: false })
	/** Colore di un ferzo: `x` conta da -1 a 1 da un lato all'altro, `y` dal basso all'alto. */
	const cloth = (x: number, y: number, n: number) => {
		if (look.pattern === 'bordered' && (Math.abs(x) > 0.84 || y < 0.1)) return level === 10 ? 0xd9a63f : colors.stripe
		if (look.pattern === 'striped' && Math.floor(((x + 1) / 2) * n) % 2 === 1) return colors.stripe
		if (look.pattern === 'patched' && ((x > 0.2 && x < 0.55 && y > 0.3 && y < 0.55) || (x < -0.35 && x > -0.7 && y > 0.6 && y < 0.8))) return 0xb99a68
		return colors.sail
	}
	/** Una vela fatta di ferzi cuciti: così strisce e bordi restano netti. */
	const canvas = (at: (x: number, y: number) => V3, belly: (x: number, y: number) => number, n: number, tall: number, facing: V3, painted?: Finish['painted']) => {
		// Le vele di taglio si gonfiano di lato, quelle quadre in avanti.
		const way = facing[0] ? -1 : 1
		const edges = [...new Set([...spread(-1, 1, n), ...(look.pattern === 'bordered' ? [-0.84, 0.84] : []), ...(look.pattern === 'patched' ? [-0.7, -0.35, 0.2, 0.55] : [])])].sort((a, b) => a - b)
		const levels = [0, 0.1, 0.3, 0.55, 0.8, 1]
		edges.slice(1).forEach((right, i) => {
			const left = edges[i]
			if (right - left < 1e-3) return
			levels.slice(1).forEach((high, j) => {
				const low = levels[j]
				const color = cloth((left + right) / 2, (low + high) / 2, n)
				yard.sheet(right - left > 0.2 ? [left, (left + right) / 2, right] : [left, right], high - low > 0.15 ? [low, (low + high) / 2, high] : [low, high], at, {
					color, kind: CANVAS, cloth: (x, y) => [belly(x, y) * way, 0], painted, shade: (x, y) => 1 - 0.16 * smooth(0.86, 1, y) - 0.1 * smooth(0.86, 1, Math.abs(x)), grain: (x, y) => [x * n * 0.5, y * tall],
				}, { facing, both: true })
			})
		})
	}
	const main = masts.reduce((a, b) => (b.height > a.height ? b : a))
	const tops: V3[] = []
	for (const mast of masts) {
		yield
		const z = (mast.at - 0.5) * length
		const foot = deckAt(mast.at)
		const tip = deck + length * mast.height
		const isMain = mast === main
		const thick = 0.075 + level * 0.009
		const at = (y: number): V3 => [0, y, z - (y - foot) * 0.025]
		tops.push(at(tip))
		yard.tube([at(foot - 0.1), at(mix(foot, tip, 0.55)), at(tip + 0.12)], t => thick * mix(1, 0.42, t), WOOD.mast, { sides: 8, kind: PLANKS })
		if (mast.rig === 'square') {
			const base = foot + 0.75
			const room = tip - 0.4 - base
			// Le vele in alto sono più basse e più strette di quelle in basso.
			const weights = Array.from({ length: mast.sails }, (_, i) => 1.5 - (0.8 * i) / Math.max(1, mast.sails - 1))
			const total = weights.reduce((a, b) => a + b, 0)
			const halfAt = (s: number) => beam * 2 * (0.78 - (0.4 * s) / Math.max(2, mast.sails)) * (isMain ? 1 : 0.85)
			let y0 = base
			weights.forEach((weight, s) => {
				const tall = (room * weight) / total
				const [low, high] = [y0 + 0.06, y0 + tall - 0.09]
				const [below2, above] = [halfAt(Math.max(0, s - 0.55)), halfAt(s)]
				const ahead = at(high)[2] + thick + 0.05
				const deep = 0.16 * tall + 0.05 * above + 0.1
				const swell = (x: number, y: number) => Math.cos(x * 1.4) * Math.sin(clamp(y * 0.86 + 0.14) * Math.PI) ** 0.8
				const cloth2 = (x: number, y: number): V3 => {
					// La base della vela è scavata, tirata agli angoli dalle scotte.
					const arch = (1 - x * x) * 0.13 * tall * (1 - y) ** 2
					return [x * mix(below2, above, y) * (1 - 0.05 * Math.sin(y * Math.PI)), mix(low, high, y) + arch, ahead + deep * swell(x, y)]
				}
				yard.tube([-1, -0.5, 0, 0.5, 1].map(x => [x * (above + 0.16), high + 0.05, ahead - 0.03]), t => mix(0.055, 0.028, Math.abs(t - 0.5) * 2) * (big ? 1.15 : 0.9), WOOD.mast, { sides: 6, kind: PLANKS })
				// Il teschio è colore sulla tela della maestra, non un pezzo a parte: si muove con lei e non può staccarsene.
				const skull = isMain && s === Math.min(1, mast.sails - 1) && above > 0.8
				const size = Math.min(0.46, (0.5 * above) / tall)
				canvas(cloth2, swell, Math.max(6, Math.round(above / 0.28)), tall, [0, 0, 1], skull ? { at: (x, y) => [(x * above) / (size * tall), (y - 0.56) / size], ink: colors.flag } : undefined)
				for (const e of [-1, 1]) {
					rope([e * above, high + 0.05, ahead], at(Math.min(tip, high + 0.55)))
					if (s === 0) rope(cloth2(e, 0), [e * (wide(mast.at, deck) - 0.05), foot + rail, z - 0.6])
				}
				y0 += tall
			})
		}
		/** Una vela lungo la chiglia: per ogni altezza, da dove a dove arriva. */
		if (mast.rig === 'gaff') {
			const reach = Math.min(z + length / 2 - 0.2, length * (masts.length > 1 ? 0.3 : 0.5))
			const [low, high] = [foot + 0.62, tip - (tip - foot) * 0.16]
			const peak = (y: number) => y * reach * 0.26
			yard.tube([at(low - 0.05), [0, low - 0.05, z - reach * 0.5], [0, low, z - reach - 0.15]], t => mix(0.06, 0.035, t), WOOD.mast, { kind: PLANKS })
			yard.tube([at(high - 0.05), [0, high + peak(1) + 0.02, z - reach * 0.72]], t => mix(0.05, 0.03, t), WOOD.mast, { kind: PLANKS })
			const swell = (x: number, y: number) => Math.cos(x * 1.4) * Math.sin(clamp(y * 0.9 + 0.08) * Math.PI) ** 0.8
			canvas((x, y) => {
				const u = (1 - x) / 2
				const back = z - 0.1 - u * mix(reach, reach * 0.7, y)
				return [0.02 + swell(x, y) * 0.07 * reach, mix(low, high, y) + peak(u) * y, back]
			}, swell, 7, high - low, [1, 0, 0])
			rope([0, high + peak(1), z - reach * 0.72], at(tip))
		}
		if (mast.rig === 'lateen') {
			const reach = (tip - foot) * 0.62
			const [low, high] = [foot + 0.45, tip + 0.3]
			// L'antenna scende in avanti, la vela pende da lì verso poppa.
			const spar = (y: number): V3 => [0.1, y, z + reach * 0.55 - ((y - low) / (high - low)) * reach * 1.05]
			yard.tube([spar(low - 0.2), spar(mix(low, high, 0.5)), spar(high + 0.15)], t => mix(0.035, 0.06, Math.sin(t * Math.PI)), WOOD.mast, { kind: PLANKS })
			const swell = (x: number, y: number) => Math.cos(x * 1.4) * Math.sin(clamp(y * 0.8 + 0.15) * Math.PI) ** 0.8 * (1 - y * 0.6)
			canvas((x, y) => {
				const front = spar(mix(low, high - 0.1, y))[2] - 0.04
				const back = Math.max(-length / 2 + 0.1, mix(z - reach * 0.78, spar(high - 0.1)[2] - 0.08, y))
				return [0.14 + swell(x, y) * 0.09 * reach, mix(low, high - 0.1, y) + (1 - y) * (1 - x) * 0.06, mix(back, front, (x + 1) / 2)]
			}, swell, 7, high - low, [1, 0, 0])
		}
		if (look.nest && mast.rig === 'square') {
			// La coffa: una piattaforma tonda con il suo bordo.
			const c = at(foot + (tip - foot) * 0.6)
			const r = 0.24 + level * 0.018
			yard.lathe(c, [0, 1, 0], [[thick, -0.16], [r, 0], [r, 0.06], [0.02, 0.07]], WOOD.dark, { sides: 12, kind: PLANKS })
			yard.lathe(c, [0, 1, 0], [[r, 0.2], [r + 0.02, 0.22], [r, 0.24]], trim, { sides: 12 })
			for (let i = 0; i < 6; i++) yard.tube([add(c, [Math.cos(i * 1.05) * r, 0.04, Math.sin(i * 1.05) * r]), add(c, [Math.cos(i * 1.05) * r, 0.22, Math.sin(i * 1.05) * r])], 0.015, trim, { sides: 4, caps: false })
		}
		if (look.rigging || level >= 2)
			for (const s of [-1, 1]) {
				// Le sartie con le griselle, come una scala di corda.
				const n = level >= 7 ? 5 : look.rigging ? 4 : 2
				const high = at(foot + (tip - foot) * 0.62)
				const feet = Array.from({ length: n }, (_, i): V3 => {
					const t = mast.at - 0.012 - (i * 0.26) / length
					const y = deckAt(t) + rail
					return [s * (wide(t, y) + 0.05), y, (t - 0.5) * length]
				})
				for (const f of feet) rope(f, high, 0.02)
				if (look.rigging)
					for (let k = 1; k < 12; k++) {
						const t = k / 13
						const on = (f: V3): V3 => [mix(f[0], high[0], t), mix(f[1], high[1], t), mix(f[2], high[2], t)]
						rope(on(feet[0]), on(feet[n - 1]), 0.011)
					}
				yard.box(add(feet[n >> 1], [s * 0.03, -0.06, 0]), [0.2, 0.05, 0.26 * n + 0.1], WOOD.dark)
			}
		// Bandiera, e un pennone lungo sulle navi più grandi.
		const long = (isMain ? 1.5 : 1) * (level >= 8 && isMain ? 2 : 1)
		const deep = level >= 8 && isMain ? 0.3 : 0.44
		// La bandiera gira con il vento, quindi deve stare tutta sopra la vela più alta: l'asta sale quanto serve.
		const reach = Math.min(z + length / 2 - 0.2, length * (masts.length > 1 ? 0.3 : 0.5))
		const over = mast.rig === 'gaff' ? Math.max(0, reach * 0.19 - (tip - foot) * 0.16) + 0.1 : mast.rig === 'lateen' ? 0.45 : -0.2
		const top = tip + over + deep
		const pole = z - (tip - foot) * 0.025
		yard.tube([[0, tip, pole], [0, top + 0.08, pole]], 0.03, WOOD.mast, { sides: 5, kind: PLANKS })
		yard.sheet(spread(0, 1, 8), [0, 1], (u, v) => [0, top - v * deep * (level >= 8 && isMain ? 1 - u * 0.75 : 1), pole - 0.03 - u * long], { color: colors.flag, kind: CANVAS, cloth: u => [0, u * long] }, { both: true })
	}

	yield
	// --- Stragli e fiocchi ---
	const order = masts.map((m, i) => ({ m, top: tops[i] })).sort((a, b) => b.m.at - a.m.at)
	const fore = order[0]
	const foot = deckAt(fore.m.at)
	if (level > 1) {
		rope(spritEnd, fore.top, 0.022)
		for (let i = 1; i < order.length; i++) rope([0, mix(deckAt(order[i - 1].m.at), order[i - 1].top[1], 0.5), order[i - 1].top[2]], order[i].top, 0.022)
	}
	for (let i = 0; i < look.jibs; i++) {
		const tack = onSprit(1 - i * 0.3)
		const head: V3 = [0, mix(foot, fore.top[1], 0.92 - i * 0.14), fore.top[2] + 0.12]
		const clew: V3 = [0, tack[1] + 0.3, Math.max((fore.m.at - 0.5) * length + 0.35, tack[2] - length * 0.26)]
		const swell = (x: number, y: number) => Math.cos(x * 1.4) * (1 - y) * Math.sin(clamp(y * 0.8 + 0.2) * Math.PI)
		canvas((x, y) => {
			const front: V3 = [0, mix(tack[1] + 0.12, head[1], y), mix(tack[2] - 0.06, head[2], y)]
			const back: V3 = [0, mix(clew[1], head[1], y), mix(clew[2], head[2], y)]
			const k = (x + 1) / 2
			return [i * 0.05 + swell(x, y) * 0.42, mix(back[1], front[1], k), mix(back[2], front[2], k)]
		}, swell, 5, head[1] - tack[1], [1, 0, 0])
		rope(tack, head)
	}
	if (look.spritsail) {
		const c = onSprit(0.62)
		const half = beam * 0.72
		yard.tube([[-half - 0.1, c[1], c[2]], [0, c[1], c[2]], [half + 0.1, c[1], c[2]]], 0.04, WOOD.mast, { kind: PLANKS })
		const swell = (x: number, y: number) => Math.cos(x * 1.4) * Math.sin(clamp(y * 0.9 + 0.1) * Math.PI)
		canvas((x, y) => [x * half * mix(0.9, 1, y), c[1] - 0.06 - (1 - y) * 1.05, c[2] + 0.06 + swell(x, y) * 0.24], swell, 6, 1.05, [0, 0, 1])
	}
	if (level >= 6) yard.tube([aft(0, roof, 0.05), add(aft(0, roof, 0.05), [0, 1.5, -0.3])], 0.03, WOOD.mast, { kind: PLANKS })

	yield
	const body = yard.geometry()
	yield
	yield* grading(body, [0.08, 0.2, 0.45])
	return { body, lights: lamps.geometry(), muzzles: muzzles.sort((a, b) => a.z - b.z) }
}

/** Una nave costruita tutta in una volta. */
export function buildShip(...of: Parameters<typeof layDown>) {
	const work = layDown(...of)
	let step = work.next()
	while (!step.done) step = work.next()
	return step.value
}

const cache = new Map<string, ReturnType<typeof buildShip>>()

type Looks = Pick<Ship, 'owner' | 'category' | 'level'> & { faction?: FactionId | null }

/** Due navi con la stessa chiave sono uguali. */
const keyOf = (ship: Looks) => `${ship.faction ?? ship.owner}-${ship.category}-${Math.min(ship.level, MAX_LOOK_LEVEL)}`

function modelOf(ship: Looks) {
	const side = ship.faction ?? ship.owner
	const level = Math.min(ship.level, MAX_LOOK_LEVEL)
	const key = keyOf(ship)
	let model = cache.get(key)
	if (!model) cache.set(key, (model = buildShip(side, ship.category as ShipCategory, level)))
	return model
}

/** Costruisce il modello di una nave un pezzo per volta: tutto insieme fermerebbe il gioco. */
export function* draftShip(ship: Looks) {
	const key = keyOf(ship)
	if (cache.has(key)) return
	const model = yield* layDown(ship.faction ?? ship.owner, ship.category as ShipCategory, Math.min(ship.level, MAX_LOOK_LEVEL))
	// Nel frattempo qualcuno può averla voluta subito.
	if (!cache.has(key)) cache.set(key, model)
}

/** Il suo modello è già pronto, senza doverlo costruire. */
export const shipBuilt = (ship: Ship) => cache.has(keyOf(ship))
export const shipGeometry = (ship: Ship) => modelOf(ship).body
/** Solo finestre e fanali: di notte si disegnano sopra il buio. */
export const shipLights = (ship: Ship) => modelOf(ship).lights

/** Il cannone che spara: `along` va da -1 a poppa a 1 a prua, e in una bordata ogni cannone spara una volta sola. */
export function muzzleOf(ship: Pick<Ship, 'owner' | 'category' | 'level'>, side: number, along: number) {
	const guns = modelOf(ship).muzzles.filter(gun => !gun.side || gun.side === side)
	const at = Math.floor(((along + 1) / 2) * guns.length)
	return guns[Math.max(0, Math.min(guns.length - 1, at))]
}
