import * as THREE from 'three'
import { fold } from './beastMaterial'
import { patched, SEA_NOISE, type Atmosphere, type Shader } from './materials'
import { SURF } from './surfShader'
import { POND_COMMON, POND_VERTEX, pondColor } from './pond'
import { WIND_GLSL } from './wind'

/** Di che cosa è fatta una superficie: ogni materia ha il suo rilievo, tutti nella stessa texture a strati. */
export const SKIN = { plain: 0, grass: 1, sand: 2, rock: 3, soil: 4, plank: 5, stone: 6, tile: 7, leaf: 8, plaster: 9, bark: 10, molten: 11, block: 12, gravel: 13, cloth: 14, flesh: 15, hide: 16, iron: 17, copper: 18, coat: 19, gem: 20, gold: 21 } as const
export type SkinId = keyof typeof SKIN
/** Quante unità di mondo copre il disegno prima di ripetersi. */
export const SPAN: Record<SkinId, number> = { plain: 8, grass: 8, sand: 15, rock: 9, soil: 9, plank: 3.6, stone: 4.2, tile: 3.4, leaf: 3.4, plaster: 6, bark: 2.4, molten: 2.6, block: 2.3, gravel: 9, cloth: 0.62, flesh: 0.5, hide: 0.6, iron: 1.5, copper: 1.5, coat: 1.3, gem: 8, gold: 0.9 }

const SIZE = 256
const TAU = Math.PI * 2
const clamp = (v: number) => Math.max(0, Math.min(1, v))

type Relief = (u: number, v: number) => number

const WRAP = SIZE - 1
const fields = new Map<number, Float32Array>()

/** Rumore a quattro ottave già steso su tutta la texture: `n` caselle nella più larga. */
function fieldOf(n: number) {
	const known = fields.get(n)
	if (known) return known
	const field = new Float32Array(SIZE * SIZE)
	const ease = Float32Array.from({ length: SIZE }, (_, i) => (i / SIZE) ** 2 * (3 - (2 * i) / SIZE))
	for (let octave = 0, cells = n, k = 0.45; octave < 4 && cells <= SIZE; octave++, cells *= 2, k *= 0.55) {
		const values = Float32Array.from({ length: cells * cells }, Math.random)
		for (let y = 0; y < SIZE; y++) {
			const v = (y * cells) / SIZE
			const [low, high] = [Math.floor(v) * cells, ((Math.floor(v) + 1) % cells) * cells]
			const b = ease[Math.floor((v % 1) * SIZE)]
			for (let x = 0; x < SIZE; x++) {
				const u = (x * cells) / SIZE
				const i = Math.floor(u)
				const j = (i + 1) % cells
				const a = ease[Math.floor((u - i) * SIZE)]
				field[y * SIZE + x] += k * ((values[low + i] * (1 - a) + values[low + j] * a) * (1 - b) + (values[high + i] * (1 - a) + values[high + j] * a) * b)
			}
		}
	}
	fields.set(n, field)
	return field
}

/** Lo stesso rumore serve a più materie: ognuna lo legge spostato, così non si riconosce. */
function layered(n: number): Relief {
	const field = fieldOf(n)
	const [dx, dy] = [Math.random(), Math.random()].map(v => Math.floor(v * SIZE) + SIZE * 8)
	return (u, v) => field[((v * SIZE + dy) & WRAP) * SIZE + ((u * SIZE + dx) & WRAP)]
}

/** Pietre accostate: 0 nella fessura tra due, poi sempre più alto verso il centro. */
function cells(n: number): Relief {
	const dots = Array.from({ length: n * n }, () => [Math.random(), Math.random()])
	return (u, v) => {
		const [i, j] = [Math.floor(u * n), Math.floor(v * n)]
		let [first, second] = [9, 9]
		for (let b = -1; b <= 1; b++)
			for (let a = -1; a <= 1; a++) {
				const [x, y] = dots[fold(j + b, n) * n + fold(i + a, n)]
				const d = Math.hypot(u * n - i - a - x, v * n - j - b - y)
				if (d < first) [first, second] = [d, first]
				else if (d < second) second = d
			}
		return second - first
	}
}

/** Pareti spaccate: ogni pezzo è un piano con la sua pendenza, e vince quello che sporge di più. */
function facets(n: number): Relief {
	const all = Array.from({ length: n * n }, () => ({ x: Math.random(), y: Math.random(), high: 0.5 + Math.random() * 0.5, turn: Math.random() * TAU }))
	return (u, v) => {
		const [i, j] = [Math.floor(u * n), Math.floor(v * n)]
		let [top, next] = [-9, -9]
		for (let b = -1; b <= 1; b++)
			for (let a = -1; a <= 1; a++) {
				const { x, y, high, turn } = all[fold(j + b, n) * n + fold(i + a, n)]
				const [dx, dy] = [u * n - i - a - x, v * n - j - b - y]
				// Scende piano da un lato e di colpo dall'altro, come una lastra che affiora.
				const along = dx * Math.cos(turn) + dy * Math.sin(turn)
				const here = high - Math.max(along * 0.5, -along * 1.6, Math.abs(dy * Math.cos(turn) - dx * Math.sin(turn)) * 0.9 - 0.15) * 0.75
				if (here > top) [top, next] = [here, top]
				else if (here > next) next = here
			}
		// Dove due lastre si incontrano resta una crepa sottile.
		return clamp(top - 0.22 * Math.max(0, 1 - (top - next) * 16))
	}
}

/** Sassolini tondi sparsi: 0 dove non ce n'è. */
function pebbles(n: number, chance: number): Relief {
	const all = Array.from({ length: n * n }, () => ({ x: Math.random(), y: Math.random(), r: Math.random() < chance ? 0.16 + Math.random() ** 2 * 0.3 : 0, long: 0.65 + Math.random() * 0.35, turn: Math.random() * TAU }))
	return (u, v) => {
		const [i, j] = [Math.floor(u * n), Math.floor(v * n)]
		let high = 0
		for (let b = -1; b <= 1; b++)
			for (let a = -1; a <= 1; a++) {
				const { x, y, r, long, turn } = all[fold(j + b, n) * n + fold(i + a, n)]
				if (!r) continue
				const [dx, dy] = [u * n - i - a - x, v * n - j - b - y]
				const [s, c] = [Math.sin(turn), Math.cos(turn)]
				const inside = 1 - Math.hypot(dx * c + dy * s, (dy * c - dx * s) / long) / r
				if (inside > 0) high = Math.max(high, Math.sqrt(inside))
			}
		return high
	}
}

/**
 * Erba in piedi, vista da una camera che non gira mai: ogni filo nasce scuro in basso, si piega e schiarisce in punta,
 * e copre quelli dietro. `v` va verso il fondo della scena. Il prato sembra alto senza un triangolo in più.
 */
function blades(count: number): Relief {
	const field = new Float32Array(SIZE * SIZE).fill(0.1)
	const clumps = layered(4)
	const all = Array.from({ length: count }, () => {
		const [x, y] = [Math.random() * SIZE, Math.random() * SIZE]
		// Ciuffi alti e radure basse.
		const lush = clamp((clumps(x / SIZE, y / SIZE) - 0.3) * 2.4)
		return { x, y, high: (9 + Math.random() * 12) * (0.6 + lush * 0.9), lean: (Math.random() - 0.45) * 15, wide: 1.1 + Math.random() * 1.1, tone: 0.72 + Math.random() * 0.28 + lush * 0.1 }
	})
	const copies = all.flatMap(o => [-SIZE, 0, SIZE].map(d => ({ ...o, y: o.y + d }))).filter(o => o.y > -40 && o.y < SIZE + 4)
	// Dal fondo verso chi guarda: i fili davanti coprono gli altri.
	for (const { x, y, high, lean, wide, tone } of copies.sort((a, b) => b.y - a.y))
		for (let k = 0; k < high; k++) {
			const row = Math.round(y + k)
			if (row < 0 || row >= SIZE) continue
			const t = k / high
			const middle = x + lean * t * t
			const half = wide * (1 - t * t * 0.85)
			for (let px = Math.ceil(middle - half); px <= middle + half; px++) field[row * SIZE + (px & WRAP)] = clamp(tone * (0.16 + 0.78 * t ** 0.8) + ((px - middle) / half) * 0.07)
		}
	return (u, v) => field[(Math.floor(v * SIZE) & WRAP) * SIZE + (Math.floor(u * SIZE) & WRAP)]
}

/** Un rametto fitto di foglioline: puntano verso `v`, ognuna con la sua nervatura, e coprono quelle dietro lasciando il buio in mezzo. */
function leaflets(count: number): Relief {
	const field = new Float32Array(SIZE * SIZE).fill(0.04)
	const all = Array.from({ length: count }, (_, i) => ({ x: Math.random() * SIZE, y: (1 - i / count) * SIZE, turn: (Math.random() - 0.5) * 2.1, long: 13 + Math.random() * 9, tone: 0.62 + Math.random() * 0.38 }))
	for (const { x, y, turn, long, tone } of all) {
		const [s, c] = [Math.sin(turn), Math.cos(turn)]
		for (let dy = -long; dy <= long; dy++)
			for (let dx = -long; dx <= long; dx++) {
				const along = (dx * s + dy * c) / long
				if (along < 0 || along > 1) continue
				const half = Math.sin(Math.PI * along ** 0.75) * long * 0.27
				const across = Math.abs(dx * c - dy * s)
				if (across > half) continue
				const rib = across < 0.7 ? 0.14 : 0
				const edge = across > half - 1.1 ? 0.2 : 0
				field[((Math.round(y + dy) + SIZE) & WRAP) * SIZE + ((Math.round(x + dx) + SIZE) & WRAP)] = clamp(tone * (0.3 + along * 0.66) + rib - edge)
			}
	}
	return (u, v) => field[(Math.floor(v * SIZE) & WRAP) * SIZE + (Math.floor(u * SIZE) & WRAP)]
}

/** Altezza di ogni materia, da 0 a 1. */
const RELIEFS: Record<SkinId, () => Relief> = {
	plain: () => {
		const grain = layered(16)
		return (u, v) => 0.6 + (grain(u, v) - 0.5) * 0.25
	},
	grass: () => blades(3600),
	sand: () => {
		const [bend, grain, dunes] = [layered(4), layered(64), layered(8)]
		return (u, v) => 0.5 + 0.13 * Math.sin((v * 17 + bend(u, v) * 3.2) * TAU) * dunes(u, v) + (grain(u, v) - 0.5) * 0.22 + (dunes(u, v) - 0.5) * 0.5
	},
	rock: () => {
		// Scaglie spaccate una sull'altra, con le crepe dove si incontrano, ruvide da vicino.
		const [slabs, flakes, rough, grit] = [facets(5), facets(13), layered(8), layered(32)]
		return (u, v) => {
			const shift = (rough(u, v) - 0.5) * 0.05
			const [x, y] = [fold(u + shift, 1), fold(v - shift, 1)]
			return clamp(slabs(x, y) * 0.55 + flakes(x, y) * 0.3 + (rough(u, v) - 0.5) * 0.3 + (grit(u, v) - 0.5) * 0.34 + 0.05)
		}
	},
	soil: () => {
		// Terra battuta: liscia e ondulata, con la grana fine, qualche sassolino, buchetti e crepe sottili.
		const [rough, dents, fine, grit, stones, crumbs, cracks] = [layered(4), layered(16), layered(32), layered(64), pebbles(30, 0.1), pebbles(64, 0.2), layered(8)]
		return (u, v) => {
			const crack = Math.max(0, 1 - Math.abs(cracks(u, v) - 0.5) * 46) * Math.max(0, rough(v, u) - 0.42) * 0.8
			const hollow = Math.max(0, dents(u, v) - 0.58) * 0.9
			return clamp(0.3 + (rough(u, v) - 0.5) * 0.5 + (fine(u, v) - 0.5) * 0.3 + (grit(u, v) - 0.5) * 0.22 - crack - hollow + stones(u, v) * 0.34 + crumbs(u, v) * 0.14)
		}
	},
	gravel: () => {
		const [clods, rough] = [cells(26), layered(8)]
		return (u, v) => Math.min(1, clods(u, v) * 1.8) * 0.4 + rough(u, v) * 0.6
	},
	plank: () => {
		const boards = 8
		const [fibre, knots] = [layered(4), layered(4)]
		const tone = Array.from({ length: boards }, Math.random)
		return (u, v) => {
			const row = Math.floor(v * boards)
			const across = v * boards - row
			const gap = Math.min(1, Math.min(across, 1 - across) * 9)
			// La venatura corre lungo l'asse e gira attorno ai nodi.
			const line = Math.sin((across * 3.2 + fibre(u, fold(v * 3 + tone[row], 1)) * 5 + knots(u, v) * 2) * TAU)
			return gap * (0.56 + tone[row] * 0.22 + line * 0.13)
		}
	},
	stone: () => {
		// Pietre squadrate a mano: file storte, pezzi di lunghezza diversa, spigoli mangiati e malta incassata.
		const rows = 8
		const [rough, chips, grit] = [layered(8), layered(16), layered(64)]
		const cuts = Array.from({ length: rows }, () => Array.from({ length: 5 }, (_, i) => (i + (Math.random() - 0.5) * 0.5) / 5))
		const stones = Array.from({ length: rows * 5 }, () => ({ tone: Math.random(), lean: (Math.random() - 0.5) * 0.35, tilt: (Math.random() - 0.5) * 0.3 }))
		return (u, v) => {
			const y = fold(v + (rough(u, v) - 0.5) * 0.028, 1) * rows
			const row = Math.min(rows - 1, Math.floor(y))
			const across = y - row
			const line = cuts[row]
			const at = fold(u + (rough(v, u) - 0.5) * 0.03, 1)
			let i = line.findIndex((cut, k) => at >= cut && at < (line[k + 1] ?? line[0] + 1))
			if (i < 0) i = 4
			const from = at < line[0] ? line[4] - 1 : line[i]
			const to = from === line[4] - 1 ? line[0] : (line[i + 1] ?? line[0] + 1)
			// Distanza dal bordo in metà altezze di fila, con gli angoli arrotondati.
			const [left, right] = [(at - from) * rows * 1.1, (to - at) * rows * 1.1]
			const [dx, dy] = [Math.max(0, 0.3 - Math.min(left, right)), Math.max(0, 0.3 - Math.min(across, 1 - across))]
			const inside = 0.3 - Math.hypot(dx, dy) - 0.035 - (chips(u, v) - 0.5) * 0.13
			if (inside <= 0) return 0.1 + (grit(u, v) - 0.5) * 0.22
			const { tone, lean, tilt } = stones[row * 5 + i]
			const face = 0.5 + tone * 0.24 + ((at - from) / (to - from) - 0.5) * lean + (across - 0.5) * tilt
			return clamp(0.12 + Math.min(1, inside * 7) * (face - 0.1 + (chips(u, v) - 0.5) * 0.42 + (grit(u, v) - 0.5) * 0.3))
		}
	},
	block: () => {
		// Una pietra sola, senza fughe: scalpellata, con pori, scheggiature e qualche vena.
		const [slabs, rough, veins, grit] = [facets(9), layered(8), layered(4), layered(64)]
		return (u, v) => {
			const pit = Math.max(0, grit(v, u) - 0.62) * 1.6
			const vein = Math.max(0, 1 - Math.abs(veins(u, v) - 0.5) * 34) * 0.16
			return clamp(0.34 + slabs(u, v) * 0.3 + (rough(u, v) - 0.5) * 0.42 + (grit(u, v) - 0.5) * 0.4 - pit - vein)
		}
	},
	tile: () => {
		// Coppi veri: bombati, stretti in alto e larghi in basso, dove il bordo tondo copre la fila sotto e le fa ombra.
		const [rows, n] = [8, 9]
		const [rough, chips, grit] = [layered(16), layered(8), layered(64)]
		const all = Array.from({ length: rows * n }, () => ({ tone: Math.random(), slip: (Math.random() - 0.5) * 0.16, broken: Math.random() < 0.12 }))
		const high = (u: number, v: number, row: number) => {
			const x = u * n + (fold(row, rows) % 2) * 0.5
			const { tone, slip, broken } = all[fold(row, rows) * n + fold(Math.floor(x), n)]
			const across = (x - Math.floor(x) - 0.5) * 2
			const down = 1 - (v * rows - row)
			const wide = 0.84 + down * 0.14
			const bulge = 1 - (across / wide) ** 2
			// Il bordo in basso è tondo, un po' storto, e a volte scheggiato.
			const end = 1.1 + slip - across * across * 0.16 - (chips(u, v) - 0.5) * 0.14 - (broken ? 0.16 * Math.max(0, across + 0.3) : 0)
			if (bulge <= 0 || down > end) return null
			return 0.24 + Math.sqrt(bulge) * 0.36 + down * 0.2 + (tone - 0.5) * 0.12 + (rough(u, v) - 0.5) * 0.14 + (grit(u, v) - 0.5) * 0.13 - Math.max(0, down - end + 0.09) * 1.6
		}
		return (u, v) => {
			const row = Math.min(rows - 1, Math.floor(v * rows))
			// La fila sopra sporge su questa: se c'è, è lei che si vede.
			const over = high(u, v, row + 1)
			if (over !== null) return over
			const here = high(u, v, row)
			if (here === null) return 0.06
			return here * (0.5 + 0.5 * Math.min(1, (1 - v * rows + row < 0.2 ? (1 - v * rows + row) / 0.2 : 1)))
		}
	},
	cloth: () => {
		// Tela grossa: trama e ordito che si incrociano, grinze morbide e qualche filo più spesso.
		const [rumple, slack, fuzz] = [layered(4), layered(8), layered(64)]
		const threads = 44
		return (u, v) => {
			const [x, y] = [u * threads, v * threads]
			const over = (Math.floor(x) + Math.floor(y)) % 2
			const weave = over ? Math.sin(Math.PI * (x % 1)) : Math.sin(Math.PI * (y % 1))
			const wrinkle = 1 - Math.abs(Math.sin((rumple(u, v) * 2.6 + v * 2) * TAU))
			return clamp(0.5 + (rumple(u, v) - 0.5) * 0.5 + (slack(u, v) - 0.5) * 0.4 - wrinkle ** 6 * 0.2 + (weave - 0.6) * 0.17 + (fuzz(u, v) - 0.5) * 0.2)
		}
	},
	flesh: () => {
		const [tone, pores] = [layered(4), layered(64)]
		return (u, v) => 0.6 + (tone(u, v) - 0.5) * 0.3 + (pores(u, v) - 0.5) * 0.16
	},
	hide: () => {
		// Cuoio vissuto: grana a scaglie minute, pieghe d'uso e graffi chiari.
		const [grain, worn, crease] = [cells(30), layered(8), layered(4)]
		return (u, v) => clamp(0.42 + Math.min(1, grain(u, v) * 2.4) * 0.2 + (worn(u, v) - 0.5) * 0.6 - Math.max(0, 1 - Math.abs(crease(u, v) - 0.5) * 30) * 0.22)
	},
	iron: () => {
		// Ferro colato in terra: buccia ruvida, soffiature, colpi e ruggine a chiazze.
		const [cast, grit, dents, holes] = [layered(16), layered(64), layered(8), pebbles(26, 0.16)]
		return (u, v) => clamp(0.52 + (cast(u, v) - 0.5) * 0.5 + (grit(u, v) - 0.5) * 0.5 + (dents(u, v) - 0.5) * 0.3 - holes(u, v) * 0.3)
	},
	copper: () => {
		// Rame battuto: ogni colpo di martello lascia una conchetta.
		const [blows, stain] = [cells(17), layered(8)]
		return (u, v) => clamp(0.72 - Math.min(1, blows(u, v) * 1.5) * 0.3 + (stain(u, v) - 0.5) * 0.35)
	},
	coat: () => {
		// Pelo corto, steso tutto dallo stesso verso.
		const [lie, tone, fine] = [layered(32), layered(4), layered(64)]
		return (u, v) => clamp(0.55 + (lie(u, fold(v * 0.25, 1)) - 0.5) * 0.35 + (fine(u, fold(v * 0.25, 1)) - 0.5) * 0.4 + (tone(u, v) - 0.5) * 0.3)
	},
	/** Le pietre preziose sono lisce: le faccette le fa la forma. */
	gem: () => () => 0.62,
	/** Oro colato in uno stampo: pelle liscia, appena ondulata. */
	gold: () => {
		const [flow, skin] = [layered(4), layered(16)]
		return (u, v) => clamp(0.62 + (flow(u, v) - 0.5) * 0.4 + (skin(u, v) - 0.5) * 0.08)
	},
	leaf: () => leaflets(900),
	plaster: () => {
		// Calce data a mano: gobbe larghe, le passate della cazzuola, la grana della sabbia. Le crepe sono rare, corte e sottili.
		const [humps, strokes, sand, cracks, where] = [layered(4), layered(16), layered(64), layered(8), layered(4)]
		return (u, v) => {
			const crack = Math.max(0, 1 - Math.abs(cracks(u, v) - 0.5) * 70) * Math.max(0, where(v, u) - 0.66) * 1.3
			return clamp(0.62 + (humps(u, v) - 0.5) * 0.42 + (strokes(fold(u * 0.5, 1), v) - 0.5) * 0.16 + (sand(u, v) - 0.5) * 0.12 - crack)
		}
	},
	molten: () => {
		const [flow, crust] = [layered(4), layered(8)]
		return (u, v) => clamp(0.62 + (flow(u, v) - 0.5) * 0.9 - (Math.abs(crust(u, v) - 0.5) < 0.05 ? 0.3 : 0))
	},
	bark: () => {
		const [rough, long] = [layered(8), layered(8)]
		return (u, v) => 0.5 + 0.28 * Math.sin((u * 9 + long(u, fold(v * 2, 1)) * 1.6) * TAU) + (rough(u, v) - 0.5) * 0.5
	},
}

let known: THREE.DataArrayTexture | null = null

/** Pendenza nei due versi, altezza e macchie larghe di ogni materia. */
function reliefTexture() {
	if (known) return known
	const names = Object.keys(SKIN) as SkinId[]
	const data = new Uint8Array(SIZE * SIZE * 4 * names.length)
	const byte = (v: number) => clamp(v) * 255
	const blotch = layered(4)
	const stains = Float32Array.from({ length: SIZE * SIZE }, (_, i) => blotch((i % SIZE) / SIZE, Math.floor(i / SIZE) / SIZE))
	for (const name of names) {
		const shape = RELIEFS[name]()
		const height = Float32Array.from({ length: SIZE * SIZE }, (_, i) => shape((i % SIZE) / SIZE, Math.floor(i / SIZE) / SIZE))
		const at = (x: number, y: number) => height[(y & (SIZE - 1)) * SIZE + (x & (SIZE - 1))]
		for (let y = 0; y < SIZE; y++)
			for (let x = 0; x < SIZE; x++)
				data.set(
					[byte(0.5 + (at(x + 1, y) - at(x - 1, y)) * 0.9), byte(0.5 + (at(x, y + 1) - at(x, y - 1)) * 0.9), byte(at(x, y)), byte(0.5 + (stains[y * SIZE + x] - 0.5) * 1.7)],
					((SKIN[name] * SIZE + y) * SIZE + x) * 4,
				)
	}
	known = new THREE.DataArrayTexture(data, SIZE, SIZE, names.length)
	known.format = THREE.RGBAFormat
	known.wrapS = known.wrapT = THREE.RepeatWrapping
	// Ci si può avvicinare molto: da vicino i puntini si fondono invece di diventare quadretti.
	known.magFilter = THREE.LinearFilter
	// La camera è quasi sempre alla stessa distanza: sfumare anche tra due grandezze costa il doppio e non si vede.
	known.minFilter = THREE.LinearMipmapNearestFilter
	known.generateMipmaps = true
	known.needsUpdate = true
	return known
}

/** Le piante si piegano a folate. Le bandiere nascono arrotolate sull'asta: `aWind.y` è quanto un punto ne dista una volta spiegate, sempre sottovento. */
const BREEZE = `
attribute vec2 aWind;
uniform float uTime;
vec3 breezy(vec3 p) {
	vec3 root = (modelMatrix * vec4(p, 1.0)).xyz;
	float gust = 0.55 + 0.45 * sin(uTime * 0.55 + root.x * 0.05 + root.z * 0.035);
	float bend = sin(uTime * 1.6 + root.x * 0.45 + root.z * 0.3) + 0.5 * sin(uTime * 3.7 + root.x * 1.3 - root.z * 0.9);
	// Il vento è del mondo: chi è girato lo sente dalla parte giusta.
	vec3 blow = vec3(${WIND_GLSL}, 0.0).xzy * mat3(modelMatrix);
	vec3 aside = vec3(-blow.z, 0.0, blow.x);
	p += (blow * (0.5 + bend * 0.6) + aside * bend * 0.4) * aWind.x * gust;
	p.y -= aWind.x * gust * abs(bend) * 0.12;
	float loose = aWind.y / 3.4;
	p += blow * aWind.y * (1.0 - loose * 0.06);
	p += aside * loose * sin(uTime * 6.5 - loose * 7.0 + root.x * 0.7) * 0.4;
	p.y += loose * sin(uTime * 4.1 - loose * 5.0 + root.z * 0.7) * 0.1;
	return p;
}`

/** Ossa di una persona, e quanti punti dell'immagine occupa ognuna: le tre righe della sua matrice. */
export const BONES = 28
/**
 * I vestiti: un pezzo solo di stoffa che segue fino a quattro ossa. Le ossa di tutti stanno in un'immagine, una riga a persona;
 * `aRow` dice quale. Le normali si girano con i cofattori, così restano giuste anche dove la stoffa si allarga.
 */
const DRESS = `
attribute vec4 aBone;
attribute vec4 aLoad;
attribute float aRow;
uniform highp sampler2D uBones;
void wear(out vec4 a, out vec4 b, out vec4 c) {
	a = b = c = vec4(0.0);
	int row = int(aRow + 0.5);
	ivec4 at = ivec4(aBone + 0.5) * 3;
	#define HOLD(k) if (aLoad.k > 0.0) { a += texelFetch(uBones, ivec2(at.k, row), 0) * aLoad.k; b += texelFetch(uBones, ivec2(at.k + 1, row), 0) * aLoad.k; c += texelFetch(uBones, ivec2(at.k + 2, row), 0) * aLoad.k; }
	HOLD(x) HOLD(y) HOLD(z) HOLD(w)
}`

const LUMINOUS = { shininess: 34, specular: 0x6f7f86 }

/**
 * I materiali di tutto ciò che sta sulle isole. Con gli effetti ridotti three non definisce
 * `USE_SHADOWMAP`: lì gli shader saltano anche i conti più pesanti, per i telefoni lenti.
 */
export function createIslandMaterials(atmosphere: Atmosphere) {
	const uniforms = { uTime: atmosphere.time, uRelief: { value: reliefTexture() } }
	const share = (shader: Shader) => void Object.assign(shader.uniforms, uniforms)

	const ground = (shader: Shader) => {
		share(shader)
		shader.vertexShader = shader.vertexShader
			.replace('#include <common>', '#include <common>\nattribute vec4 aGround;\nvarying vec4 vGround;\nvarying vec3 vAt;\nvarying vec3 vUp;')
			.replace('#include <begin_vertex>', '#include <begin_vertex>\nvGround = aGround;\nvAt = (modelMatrix * vec4(position, 1.0)).xyz;\nvUp = normal;')
		const at = (name: SkinId, uv: string) => `texture(uRelief, vec3(${uv} / ${SPAN[name].toFixed(1)}, ${SKIN[name].toFixed(1)}))`
		// Dentro un `if` la grafica non sa quanto è lontano il punto: le pendenze si calcolano fuori.
		const inside = (name: SkinId, axes: string) => {
			const span = SPAN[name].toFixed(1)
			return `textureGrad(uRelief, vec3(vAt.${axes} / ${span}, ${SKIN[name].toFixed(1)}), alongX.${axes} / ${span}, alongY.${axes} / ${span})`
		}
		shader.fragmentShader = shader.fragmentShader
			.replace(
				'#include <common>',
				`#include <common>
				precision highp sampler2DArray;
				/** Quanta sabbia, roccia e terra battuta c'è, e quanta luce arriva tra le cose appoggiate. */
				varying vec4 vGround;
				varying vec3 vAt;
				varying vec3 vUp;
				uniform float uTime;
				uniform mat3 normalMatrix;
				uniform sampler2DArray uRelief;
				${SEA_NOISE}
				${SURF}`,
			)
			.replace(
				'#include <color_fragment>',
				`#include <color_fragment>
				vec3 up = normalize(vUp);
				// L'erba è disegnata in piedi, nel verso di chi guarda: a destra e verso il fondo della scena.
				vec2 stand = vec2(vAt.x - vAt.z, -vAt.x - vAt.z) * 0.7071;
				vec4 meadow = ${at('grass', 'stand')};
				float patchy = texture(uRelief, vec3(vAt.zx / 27.0, 0.0)).a - 0.5;
				float broad = texture(uRelief, vec3(vAt.xz / 71.0, 0.0)).a - 0.5;
				// Ogni materia si legge solo dove c'è: su un prato la roccia non costa niente.
				vec3 alongX = dFdx(vAt), alongY = dFdy(vAt);
				vec4 beach = vec4(0.5), earth = vec4(0.5), cliff = vec4(0.5);
				vec3 crag = vec3(0.0);
				if (vGround.x > 0.02 || vAt.y < 1.4) beach = ${inside('sand', 'xz')};
				if (vGround.z > 0.02) earth = ${inside('soil', 'xz')};
				vec4 chips = vec4(0.5);
				if (vGround.y > 0.02 || vAt.y > 11.5) {
				#ifdef USE_SHADOWMAP
					vec3 facing = pow(abs(up), vec3(3.0));
					facing /= facing.x + facing.y + facing.z;
					vec4 cliffX = ${inside('rock', 'zy')};
					vec4 cliffY = ${inside('rock', 'xz')};
					vec4 cliffZ = ${inside('rock', 'xy')};
					cliff = cliffX * facing.x + cliffY * facing.y + cliffZ * facing.z;
					crag = vec3(0.0, cliffX.y - 0.5, cliffX.x - 0.5) * facing.x + vec3(cliffY.x - 0.5, 0.0, cliffY.y - 0.5) * facing.y + vec3(cliffZ.x - 0.5, cliffZ.y - 0.5, 0.0) * facing.z;
					// Da vicino la roccia ha pori, scheggiature e vene: la stessa grana della pietra lavorata, più fitta.
					chips = facing.y > 0.5 ? ${inside('block', 'xz')} : facing.x > facing.z ? ${inside('block', 'zy')} : ${inside('block', 'xy')};
					cliff.b = clamp((cliff.b - 0.5) * 1.35 + 0.5 + (chips.b - 0.45) * 0.95, 0.0, 1.0);
				#else
					// Effetti ridotti: un solo disegno, visto dal lato a cui la parete è rivolta di più.
					vec3 facing = abs(up);
					if (facing.y > 0.72) { cliff = ${inside('rock', 'xz')}; crag = vec3(cliff.x - 0.5, 0.0, cliff.y - 0.5); }
					else if (facing.x > facing.z) { cliff = ${inside('rock', 'zy')}; crag = vec3(0.0, cliff.y - 0.5, cliff.x - 0.5); }
					else { cliff = ${inside('rock', 'xy')}; crag = vec3(cliff.x - 0.5, cliff.y - 0.5, 0.0); }
				#endif
				}
				float ragged = (meadow.b - 0.45) * 0.8 + patchy * 0.7;
				// I confini sono frastagliati: un ciuffo qui, un sasso là.
				// Dove arriva la spuma l'erba non cresce, nemmeno tra gli scogli.
				float sandy = smoothstep(0.38, 0.62, vGround.x + smoothstep(1.4, 0.7, vAt.y) + ragged * 0.55);
				float rocky = smoothstep(0.40, 0.58, vGround.y + (cliff.b - 0.5) * 0.55 - (meadow.b - 0.45) * 0.45 + broad * 0.25);
				float bare = smoothstep(0.34, 0.66, vGround.z + mix(ragged * 0.6, (earth.b - 0.5) * 0.5 + patchy * 0.3, max(sandy, rocky)));
				float snowy = smoothstep(16.5, 18.5, vAt.y + (cliff.b - 0.5) * 5.0 + broad * 4.0) * smoothstep(0.45, 0.72, up.y);

				// Scura e fredda alla radice, chiara e calda in punta.
				vec3 grass = diffuseColor.rgb * mix(vec3(0.40, 0.50, 0.42), vec3(1.34, 1.27, 0.98), smoothstep(0.1, 0.88, meadow.b + 0.3 * max(smoothstep(0.1, 0.5, vGround.x), smoothstep(0.15, 0.6, vGround.z) * 0.6)));
				grass = mix(grass, grass * vec3(1.36, 1.12, 0.70), smoothstep(0.0, 0.34, broad + patchy * 0.5));
				grass *= 1.0 - 0.3 * smoothstep(0.02, 0.32, -broad + patchy * 0.4);
				#ifdef USE_SHADOWMAP
				// Le folate piegano i fili e ne mostrano il lato chiaro.
				float gust = texture(uRelief, vec3(vAt.xz / 33.0 - vec2(${WIND_GLSL}) * uTime * 0.045, 0.0)).a;
				grass *= 0.93 + 0.3 * smoothstep(0.55, 0.85, gust) * meadow.b;
				#endif
				vec3 dry = vec3(0.800, 0.610, 0.330) * (0.72 + beach.b * 0.5) * (0.93 + (beach.a - 0.5) * 0.35);
				// Terra battuta: chiara e polverosa dove si passa, scura e umida verso l'erba, con i sassolini grigi.
				vec3 clay = mix(vec3(0.235, 0.140, 0.072), vec3(0.430, 0.292, 0.168), smoothstep(0.55, 1.0, vGround.z + patchy * 0.5 + (earth.a - 0.5) * 0.35)) * (0.62 + earth.b * 0.9);
				clay = mix(clay, vec3(0.36, 0.33, 0.28) * (0.4 + earth.b * 0.85), smoothstep(0.56, 0.68, earth.b) * 0.75);
				float strata = 0.92 + 0.16 * sin(vAt.y * 3.1 + (cliff.a - 0.5) * 9.0);
				vec3 stone = mix(vec3(0.255, 0.238, 0.215), vec3(0.150, 0.150, 0.155), smoothstep(0.35, 0.7, cliff.a)) * (0.42 + cliff.b * 1.25) * strata;
				// Licheni a macchie, chiari e gialli, e una fascia scura di alghe dove arriva il mare.
				stone = mix(stone, mix(vec3(0.36, 0.36, 0.30), vec3(0.40, 0.31, 0.10), step(0.5, chips.a)) * (0.5 + cliff.b), 0.6 * smoothstep(0.60, 0.72, cliff.a * 0.5 + chips.b * 0.6 + patchy * 0.3) * smoothstep(1.2, 2.2, vAt.y));
				stone = mix(stone, vec3(0.062, 0.072, 0.042) * (0.5 + cliff.b), 0.8 * smoothstep(1.0, 0.45, vAt.y + (cliff.b - 0.5) * 0.7));
				// Sul piano, tra i sassi, cresce il muschio.
				stone = mix(stone, diffuseColor.rgb * 0.62, 0.55 * smoothstep(0.55, 0.85, up.y) * smoothstep(0.55, 0.40, cliff.b) * step(vAt.y, 14.0));

				diffuseColor.rgb = mix(grass, dry, sandy);
				diffuseColor.rgb = mix(diffuseColor.rgb, clay, bare * (1.0 - sandy * 0.6));
				diffuseColor.rgb = mix(diffuseColor.rgb, stone, rocky);
				diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.70, 0.75, 0.82) * (0.88 + cliff.b * 0.2), snowy);

				// La battigia: l'onda sale di slancio, si ritira e lascia la sabbia scura, lucida e con un po' di schiuma.
				float wet = 0.0, froth = 0.0;
				if (vAt.y < 1.2) {
					float turn = surfTurn(vAt.xz, uTime);
					float swell = surfSize(vAt.xz, floor(turn));
					turn = fract(turn);
					float reach = 0.05 + surfRun(turn) * (0.12 + 0.42 * swell) + (beach.a - 0.5) * 0.07;
					float highest = 0.10 + 0.46 * swell;
					wet = 1.0 - smoothstep(0.0, 0.16, vAt.y - max(reach, mix(highest, 0.10, turn)) - (beach.a - 0.5) * 0.12);
					diffuseColor.rgb *= 1.0 - wet * vec3(0.44, 0.39, 0.33);
					float film = smoothstep(0.0, 0.16, reach - vAt.y);
					diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.200, 0.520, 0.500), film * 0.55);
					// Un orlo bianco davanti, e dietro la rete di bolle che si disfa.
					float lip = smoothstep(0.075, 0.0, abs(reach - vAt.y - 0.03)) * (1.0 - smoothstep(0.35, 0.95, turn));
					froth = max(lip, surfLace(vAt.xz, (1.0 - turn) * 0.8) * smoothstep(0.0, 0.05, reach - vAt.y));
					diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.80, 0.91, 0.90), froth * 0.85);
				}
				diffuseColor.rgb *= vGround.w;`,
			)
			.replace('#include <specularmap_fragment>', 'float specularStrength = ((0.05 + snowy * 0.1) * (1.0 - rocky * 0.8) + wet * 0.9) * (1.0 - froth);')
			.replace(
				'#include <normal_fragment_maps>',
				`vec2 blade = (meadow.xy - 0.5) * 1.1;
				vec2 flatSlope = vec2(blade.x - blade.y, -blade.x - blade.y) * 0.7071 * (1.0 - sandy) + (beach.xy - 0.5) * 1.1 * sandy;
				flatSlope = mix(flatSlope, (earth.xy - 0.5) * 1.8, bare * (1.0 - sandy)) * (1.0 - snowy * 0.8);
				vec3 rough = vec3(flatSlope.x, 0.0, flatSlope.y) * (1.0 - rocky);
				rough += (crag * 4.2 + vec3(chips.x - 0.5, 0.0, chips.y - 0.5) * 1.5) * rocky;
				normal = normalize(normal - normalMatrix * rough);`,
			)
	}

	const sway = (shader: Shader) => {
		share(shader)
		shader.vertexShader = shader.vertexShader
			.replace('#include <common>', `#include <common>\n${BREEZE}`)
			.replace('#include <begin_vertex>', 'vec3 transformed = breezy(position);')
	}
	const solid = (shader: Shader) => {
		sway(shader)
		surface(shader)
	}
	/** Per i vestiti: la stoffa segue le ossa invece del vento. */
	const dress = (bones: THREE.Texture, lit: boolean) => (shader: Shader) => {
		share(shader)
		shader.uniforms.uBones = { value: bones }
		const posed = 'vec3 transformed = vec3(dot(rowA, vec4(position, 1.0)), dot(rowB, vec4(position, 1.0)), dot(rowC, vec4(position, 1.0)));'
		const rows = 'vec4 rowA, rowB, rowC;\nwear(rowA, rowB, rowC);'
		shader.vertexShader = shader.vertexShader
			.replace('#include <common>', `#include <common>\n${DRESS}`)
			.replace('#include <beginnormal_vertex>', lit ? `${rows}\nvec3 objectNormal = vec3(dot(cross(rowB.xyz, rowC.xyz), normal), dot(cross(rowC.xyz, rowA.xyz), normal), dot(cross(rowA.xyz, rowB.xyz), normal));` : '#include <beginnormal_vertex>')
			.replace('#include <begin_vertex>', `${lit ? '' : rows}\n${posed}`)
		if (lit) surface(shader)
	}
	const surface = (shader: Shader) => {
		shader.vertexShader = shader.vertexShader
			.replace('#include <common>', '#include <common>\nattribute vec3 aSkin;\nvarying vec3 vSkin;')
			.replace('#include <project_vertex>', 'vSkin = aSkin;\n#include <project_vertex>')
		shader.fragmentShader = shader.fragmentShader
			.replace('#include <common>', '#include <common>\nprecision highp sampler2DArray;\nvarying vec3 vSkin;\nuniform float uTime;\nuniform sampler2DArray uRelief;')
			.replace(
				'#include <color_fragment>',
				`#include <color_fragment>
				float layer = floor(vSkin.z + 0.5);
				float molten = step(abs(layer - ${SKIN.molten.toFixed(1)}), 0.5), rocky = step(abs(layer - ${SKIN.rock.toFixed(1)}), 0.5);
				vec4 relief = texture(uRelief, vec3(vSkin.x, vSkin.y - molten * uTime * 0.35, layer));
				// La pietra lavorata ha anche una grana fine, che da vicino si stringe invece di sgranarsi in quadretti.
				float hewn = step(abs(layer - ${SKIN.stone.toFixed(1)}), 0.5) + step(abs(layer - ${SKIN.block.toFixed(1)}), 0.5);
				vec2 skinX = dFdx(vSkin.xy), skinY = dFdy(vSkin.xy);
				if (hewn > 0.5) {
					vec4 fine = textureGrad(uRelief, vec3(vSkin.yx * 3.7 + 0.31, ${SKIN.block.toFixed(1)}), skinX.yx * 3.7, skinY.yx * 3.7);
					relief.xyz += (fine.yxz - vec3(0.5, 0.5, 0.56)) * vec3(0.55, 0.55, 0.5);
					// Mai un grigio solo: pietre brune e pietre fredde, un velo di licheni sulle parti alte e umido nelle fughe.
					float hue = relief.a + (fine.a - 0.5) * 0.5;
					diffuseColor.rgb *= mix(vec3(1.12, 1.0, 0.84), vec3(0.88, 0.96, 1.05), smoothstep(0.25, 0.75, hue));
					diffuseColor.rgb = mix(diffuseColor.rgb, vec3(dot(diffuseColor.rgb, vec3(0.34))) * vec3(0.98, 1.06, 0.72), 0.45 * smoothstep(0.62, 0.8, fine.a + (fine.b - 0.5) * 0.5));
					diffuseColor.rgb *= mix(vec3(0.7, 0.62, 0.54), vec3(1.0), smoothstep(0.08, 0.36, relief.b));
				}
				if (rocky > 0.5) {
					// La roccia naturale: la stessa grana, crepe più scure, licheni in alto e alghe al pelo dell'acqua.
					vec4 fine = textureGrad(uRelief, vec3(vSkin.yx * 3.1 + 0.17, ${SKIN.block.toFixed(1)}), skinX.yx * 3.1, skinY.yx * 3.1);
					relief.xyz += (fine.yxz - vec3(0.5, 0.5, 0.45)) * vec3(0.8, 0.8, 0.6);
					diffuseColor.rgb = mix(diffuseColor.rgb, mix(vec3(0.42, 0.42, 0.35), vec3(0.46, 0.36, 0.12), step(0.52, fine.a)), 0.5 * smoothstep(0.60, 0.72, relief.a * 0.55 + fine.b * 0.6));
				}
				if (abs(layer - ${SKIN.tile.toFixed(1)}) < 0.5) {
					// Ogni coppo ha la sua cottura: chiari, scuri, e qualcuno dove la tinta è venuta via e torna fuori la terracotta.
					vec2 grid = vec2(vSkin.x * 9.0, vSkin.y * 8.0);
					grid.x += mod(floor(grid.y), 2.0) * 0.5;
					vec2 one = floor(grid);
					float luck = fract(sin(dot(one, vec2(12.99, 78.23))) * 437.58), age = fract(luck * 57.3);
					vec4 fine = textureGrad(uRelief, vec3(vSkin.yx * 2.9 + luck, ${SKIN.block.toFixed(1)}), skinX.yx * 2.9, skinY.yx * 2.9);
					relief.xyz += (fine.yxz - vec3(0.5, 0.5, 0.56)) * vec3(0.4, 0.4, 0.42);
					float tint = dot(diffuseColor.rgb, vec3(0.4, 0.4, 0.2));
					diffuseColor.rgb *= 0.74 + luck * 0.5;
					diffuseColor.rgb = mix(diffuseColor.rgb, tint * vec3(2.5, 0.98, 0.52), clamp(smoothstep(0.93, 0.97, age) * 0.85 + smoothstep(0.7, 0.86, fine.b + age * 0.12) * 0.6, 0.0, 0.85));
					diffuseColor.rgb = mix(diffuseColor.rgb, tint * vec3(0.95, 1.12, 0.62), 0.5 * smoothstep(0.6, 0.8, relief.a + (fine.a - 0.5) * 0.4));
					diffuseColor.rgb *= mix(0.55, 1.0, smoothstep(0.1, 0.34, relief.b));
				}
				float woven = step(abs(layer - ${SKIN.cloth.toFixed(1)}), 0.5), fleshy = step(abs(layer - ${SKIN.flesh.toFixed(1)}), 0.5), furry = step(abs(layer - ${SKIN.coat.toFixed(1)}), 0.5);
				float jewel = step(abs(layer - ${SKIN.gem.toFixed(1)}), 0.5);
				float wooden = step(abs(layer - ${SKIN.plank.toFixed(1)}), 0.5) + step(abs(layer - ${SKIN.bark.toFixed(1)}), 0.5);
				float leather = step(abs(layer - ${SKIN.hide.toFixed(1)}), 0.5), iron = step(abs(layer - ${SKIN.iron.toFixed(1)}), 0.5), copper = step(abs(layer - ${SKIN.copper.toFixed(1)}), 0.5), golden = step(abs(layer - ${SKIN.gold.toFixed(1)}), 0.5);
				if (layer > ${(SKIN.cloth - 0.5).toFixed(1)}) {
					// Stoffa scolorita dove sporge, pelle appena arrossata, ferro con la ruggine, rame con il verde nelle conche.
					diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * 0.82 + 0.05, woven * smoothstep(0.45, 0.8, relief.a) * 0.7);
					diffuseColor.rgb *= mix(vec3(1.0), mix(vec3(1.06, 0.93, 0.88), vec3(0.98, 1.0, 1.0), relief.a), fleshy);
					diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.20, 0.085, 0.035), iron * 0.5 * smoothstep(0.5, 0.78, relief.a * 0.75 + (0.62 - relief.b) * 0.8));
					diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.20, 0.36, 0.27), copper * 0.5 * smoothstep(0.55, 0.4, diffuseColor.g / max(diffuseColor.r, 0.01)) * smoothstep(0.62, 0.85, relief.a + (0.6 - relief.b) * 0.5));
					diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(0.42, 0.34, 0.32), copper * 0.7 * smoothstep(0.45, 0.2, relief.a));
				}
				// L'oro vive di riflessi: chiaro dove guarda il cielo, bruno e caldo dove guarda la terra.
				diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * mix(vec3(0.42, 0.27, 0.12), vec3(1.3, 1.22, 1.1), smoothstep(0.05, 0.95, normalize(vNormal).y * 0.5 + 0.5 + (relief.x + relief.y - 1.0) * 1.4 + (relief.b - 0.62) * 0.8)), golden);
				// Ogni fronda è un rametto disegnato foglia per foglia, buio in mezzo. Non è mai lucida come plastica.
				float leafy = step(abs(layer - ${SKIN.leaf.toFixed(1)}), 0.5) + step(abs(layer - ${SKIN.grass.toFixed(1)}), 0.5);
				diffuseColor.rgb *= mix(0.36 + relief.b * 1.08, 0.2 + relief.b * 1.5, leafy) * (0.86 + relief.a * 0.28);
				// La pietra non è mai di un colore solo: chiara dove sporge, bruna e umida nelle fessure.
				diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * mix(vec3(0.62, 0.55, 0.48), vec3(1.22, 1.18, 1.10), smoothstep(0.25, 0.75, relief.b + (relief.a - 0.5) * 0.6)), rocky);`,
			)
			.replace('#include <specularmap_fragment>', 'float specularStrength = (0.03 + relief.b * relief.b * 0.34) * (1.0 - max(max(max(rocky, hewn), max(max(leafy, wooden), woven)), max(fleshy * 0.75, furry * 0.7)) * 0.96) * (1.0 - leather * 0.55) * (1.0 + iron * 0.5 + copper * 3.4 + golden * 3.8 + jewel * 7.0) * (1.0 - molten);')
			// Le foglie sono piatte ma prendono la luce come la chioma intera: la normale non si gira mai.
			.replace('#include <normal_fragment_begin>', `vec3 normal = normalize(vNormal);
				#ifdef USE_SHADOWMAP
				// Le rocce hanno spigoli: la luce segue la faccia vera, non quella arrotondata.
				vec3 face = normalize(cross(dFdx(vViewPosition), dFdy(vViewPosition)));
				normal = normalize(mix(normal, face, rocky * 0.7));
				#endif
				vec3 nonPerturbedNormal = normal;`)
			.replace(
				'#include <normal_fragment_maps>',
				`#ifdef USE_SHADOWMAP
				vec3 across = dFdx(-vViewPosition), down = dFdy(-vViewPosition);
				vec2 du = skinX, dv = skinY;
				vec3 sideA = cross(down, normal), sideB = cross(normal, across);
				vec3 tangent = sideA * du.x + sideB * dv.x, bitangent = sideA * du.y + sideB * dv.y;
				float longest = max(dot(tangent, tangent), dot(bitangent, bitangent));
				if (longest > 0.0) normal = normalize(normal - (tangent * (relief.x - 0.5) + bitangent * (relief.y - 0.5)) * inversesqrt(longest) * (2.0 + max(rocky, hewn) * 1.2 - leafy * 1.5));
				#endif`,
			)
			.replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance += (molten * 0.9 + jewel * 0.22) * diffuseColor.rgb;')
	}
	const pond = (shader: Shader) => {
		share(shader)
		shader.vertexShader = shader.vertexShader
			.replace('#include <common>', `#include <common>\n${POND_VERTEX.common}`)
			.replace('#include <begin_vertex>', `#include <begin_vertex>\n${POND_VERTEX.begin}`)
		shader.fragmentShader = shader.fragmentShader
			.replace('#include <common>', `#include <common>\nprecision highp sampler2DArray;\nuniform float uTime;\nuniform mat3 normalMatrix;\nuniform sampler2DArray uRelief;\n${SEA_NOISE}\n${POND_COMMON}`)
			.replace('#include <color_fragment>', `#include <color_fragment>\n${pondColor()}`)
			.replace('#include <specularmap_fragment>', 'float specularStrength = smoothstep(0.05, 0.2, lap);')
			.replace('#include <normal_fragment_maps>', 'normal = normalize(normal - normalMatrix * vec3(slope.x, 0.0, slope.y) * 0.55);')
	}
	const phong = (name: string, side: THREE.Side) => new THREE.MeshPhongMaterial({ name, vertexColors: true, side, shadowSide: side, ...LUMINOUS })
	return {
		ground: patched(phong('isole', THREE.FrontSide), ground, atmosphere.fog),
		solid: patched(phong('cose sulle isole', THREE.DoubleSide), solid, atmosphere.fog),
		pond: patched(new THREE.MeshPhongMaterial({ name: 'laghetto', shininess: 160, specular: 0xfff2d8 }), pond, atmosphere.fog),
		/** Le torri scoperte non svaniscono nella nebbia. */
		tower: patched(phong('torri', THREE.DoubleSide), solid),
		shadow: patched(new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, side: THREE.DoubleSide }), sway),
		/** I vestiti di un gruppo di persone, che leggono le loro ossa da `bones`. */
		clothes: (bones: THREE.Texture) => ({
			solid: patched(phong('vestiti', THREE.DoubleSide), dress(bones, true), atmosphere.fog),
			shadow: patched(new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, side: THREE.DoubleSide }), dress(bones, false)),
		}),
	}
}
export type IslandMaterials = ReturnType<typeof createIslandMaterials>
