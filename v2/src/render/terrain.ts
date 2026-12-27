import { shoreDistance } from '../sim/path'
import type { GoodId, Biome, Island, Point, Port } from '../sim/types'
import { flagCloth, hash, noise, sailCloth, type Voxels } from './voxel'

/** Lato di un cubetto delle isole. */
export const CUBE = 0.4
/** Cubetti sotto il livello del mare. */
export const SEA_LEVEL = 2

const SAND = 0xecd59a
const WET_SAND = 0xcdb27a
const ROCK = [0x8d8a86, 0x7b7975, 0x9b9892]
const SNOW = 0xf2f4f5
const WOOD = 0x6a4527
const PLANK = 0xb98550
const GRASS: Record<Biome, number[]> = {
	farm: [0x8fbf4d, 0x83b445, 0x9ac956],
	forest: [0x4f8f45, 0x468340, 0x5a9b4c],
	mountain: [0x74a552, 0x6a9a4a, 0x80b05b],
	rock: [0x7f9a62, 0x758f5a, 0x8aa56b],
}
const HEIGHT: Record<Biome, number> = { farm: 8, forest: 13, mountain: 50, rock: 14 }
const TREES: Record<Biome, number> = { farm: 0.0012, forest: 0.0075, mountain: 0.003, rock: 0.0012 }
const BEACH = 4.5

/** Cosa si fa in un porto: decide edifici, attrezzi e movimenti di chi ci lavora. */
export type Work = 'cane' | 'grain' | 'distillery' | 'sawmill' | 'spring' | 'mine' | 'arsenal' | 'lighthouse'

export function workOf({ makes, turns }: Port, biome: Biome): Work {
	if (turns) return turns.to === 'rum' ? 'distillery' : turns.to === 'flour' ? 'lighthouse' : 'arsenal'
	const works: Partial<Record<GoodId, Work>> = { cane: 'cane', grain: 'grain', wood: 'sawmill', water: 'spring', iron: 'mine', nugget: 'mine', cotton: 'grain' }
	const own = makes && works[makes.good]
	if (own) return own
	return biome === 'rock' ? 'lighthouse' : 'arsenal'
}

/** Coordinate dal molo: quanto si entra nell'isola e quanto ci si sposta di lato. */
export interface Quarter {
	port: Port
	work: Work
	at: (inland: number, side: number) => Point
	/** Centro del terreno spianato dove si lavora. */
	site: Point
}

interface Decor {
	x: number
	z: number
	/** Fin dove arriva dal suo centro, in cubetti. */
	reach: number
	/** `seed` è lo stesso in ogni riquadro, così un albero a cavallo di due non si spezza. */
	draw: (v: Voxels, x: number, h: number, z: number, seed: number) => void
	/** Da lontano è solo un blocco: metà lato, altezza e due colori. */
	far: { half: number; tall: number; color: number; top: number }
}

const cube = (v: number) => Math.floor(v / CUBE)

/** La forma di un'isola e ciò che ci sta sopra, da cui nascono i modelli da vicino e da lontano. */
export class Terrain {
	readonly quarters: Quarter[]
	private readonly flats: { x: number; z: number; r: number }[] = []
	private readonly decor: (Decor & { h: number })[] = []
	private readonly only: Island[]

	constructor(
		readonly island: Island,
		ports: Port[],
	) {
		this.only = [island]
		this.quarters = ports.filter(p => p.islandId === island.id).map(port => this.quarter(port))
		for (const quarter of this.quarters) this.settle(quarter)
		this.plantTrees()
	}

	private quarter(port: Port): Quarter {
		const sin = Math.sin(port.dockHeading)
		const cos = Math.cos(port.dockHeading)
		const at = (inland: number, side: number) => ({
			x: port.dock.x - sin * (inland + 9) + cos * side,
			z: port.dock.z - cos * (inland + 9) - sin * side,
		})
		const work = workOf(port, this.island.biome)
		const site = work === 'lighthouse' ? at(15, 0) : at(33, 0)
		this.flats.push({ ...site, r: work === 'lighthouse' ? 7 : work === 'cane' || work === 'grain' ? 21 : 13 })
		return { port, work, at, site }
	}

	/** Altezza in cubetti e colore della superficie, 0 dove c'è il mare. Coordinate in cubetti. */
	column(cx: number, cz: number): { top: number; color: number } {
		const p = { x: (cx + 0.5) * CUBE, z: (cz + 0.5) * CUBE }
		const shore = shoreDistance(this.only, p)
		if (shore > 2.5) return { top: 0, color: 0 }
		const { biome } = this.island
		const inland = -shore + (noise(p.x * 0.16, p.z * 0.16) - 0.5) * 5 - 0.5
		if (inland < 0) return { top: 0, color: 0 }
		if (inland <= BEACH) return { top: Math.round(2 + inland / BEACH), color: inland < 1 ? WET_SAND : SAND }
		const rise = Math.min(1, (inland - BEACH) / (biome === 'mountain' ? 34 : 18))
		let h = 4 + rise * HEIGHT[biome] * (0.25 + noise(p.x * 0.055 + 40, p.z * 0.055) * 0.95)
		for (const flat of this.flats) {
			const d = Math.hypot(p.x - flat.x, p.z - flat.z)
			if (d >= flat.r + 9) continue
			const t = Math.max(0, (d - flat.r) / 9)
			h = 6 + (h - 6) * t * t
		}
		if (biome === 'farm' || biome === 'forest') h = 4 + Math.round((h - 4) / 2) * 2
		const pick = Math.floor(hash(cx >> 1, cz >> 1) * 3)
		const bare = h > 23 || (biome === 'rock' && h > 12)
		return { top: Math.round(h), color: h > 40 ? SNOW : bare ? ROCK[pick] : GRASS[biome][pick] }
	}

	/** Quota del terreno nel mondo, dove poggiano i piedi. */
	ground(p: Point) {
		return (this.column(cube(p.x), cube(p.z)).top + 1 - SEA_LEVEL) * CUBE
	}

	/** Ciò che tocca un riquadro, in cubetti. */
	*decorIn(x0: number, z0: number, x1: number, z1: number) {
		for (const d of this.decor)
			if (d.x + d.reach >= x0 && d.x - d.reach <= x1 && d.z + d.reach >= z0 && d.z - d.reach <= z1) yield d
	}

	private add(at: Point, reach: number, draw: Decor['draw'], far: Decor['far'], minHeight = 2) {
		const x = cube(at.x)
		const z = cube(at.z)
		const h = this.column(x, z).top
		if (h >= minHeight) this.decor.push({ x, z, h, reach, draw, far })
	}

	private plantTrees() {
		const { center, radius, biome } = this.island
		const near = (p: Point) =>
			this.flats.some(f => Math.hypot(p.x - f.x, p.z - f.z) < f.r + 2) ||
			this.quarters.some(({ at, port }) => {
				const town = at(10, 0)
				return Math.hypot(p.x - town.x, p.z - town.z) < 17 || Math.hypot(p.x - port.dock.x, p.z - port.dock.z) < 18
			})
		for (let z = cube(center.z - radius); z <= cube(center.z + radius); z++)
			for (let x = cube(center.x - radius); x <= cube(center.x + radius); x++) {
				if (hash(x, z, 9) > TREES[biome]) continue
				const at = { x: (x + 0.5) * CUBE, z: (z + 0.5) * CUBE }
				if (near(at)) continue
				const { top } = this.column(x, z)
				if (top < 3 || top > 27) continue
				const isPalm = top <= 4 || biome === 'farm'
				this.add(at, 6, isPalm ? palm : pine, { half: 2, tall: 11, color: isPalm ? 0x3f8d40 : 0x2f6b3a, top: 0x4a9150 })
			}
	}

	/** Molo, case, torre con la bandiera e gli edifici del mestiere. */
	private settle({ port, work, at, site }: Quarter) {
		const roof = () => (port.owner === 'player' ? 0x2f7f86 : 0xb0402f)
		const steps = Array.from({ length: 11 }, (_, i) => at(4 - i * 1.6, 0))
		const [sin, cos] = [Math.sin(port.dockHeading), Math.cos(port.dockHeading)]
		steps.forEach((step, i) => {
			const post = i % 2 === 0
			this.add(step, 6, (v, x, _h, z) => {
				for (let a = -2.2; a <= 2.2; a += 0.5)
					for (let b = -4; b <= 4; b += 0.5) {
						const [px, pz] = [Math.round(x + sin * a + cos * b), Math.round(z + cos * a - sin * b)]
						v.set(px, 4, pz, hash(Math.round(a * 2), i) > 0.5 ? PLANK : 0xa67443)
						if (post && Math.abs(b) === 4 && Math.abs(a) < 0.5) v.box(px, 0, pz, px, 6, pz, WOOD)
					}
			}, { half: 2, tall: 4, color: PLANK, top: PLANK }, 0)
		})

		const walls = [0xf0e2c4, 0xe3cfa6, 0xd9c39a]
		// Al centro resta libera la strada che va dal molo al posto di lavoro.
		const homes = [[9, -8], [9, 7], [15, -10], [15, 8], [21, -8], [21, 8], [15, -18]]
		homes.slice(0, work === 'lighthouse' ? 2 : 7).forEach(([inland, side], i) => {
			const wall = walls[i % 3]
			this.add(at(inland, side), 16, (v, x, h, z) => house(v, x, h, z, 5 + (i % 2), 4, 6 + (i % 3), wall, roof()), {
				half: 5, tall: 11, color: wall, get top() { return roof() },
			})
		})
		this.add(at(6, 13), 14, (v, x, h, z) => flagTower(v, x, h, z, port.owner === 'player'), {
			half: 3, tall: 24, color: 0xa9a39a, get top() { return port.owner === 'player' ? 0x1c1d22 : 0xc8402f },
		})
		if (port.shipyard)
			this.add(at(5, -19), 18, (v, x, h, z) => slipway(v, x, h, z), { half: 7, tall: 6, color: PLANK, top: WOOD })
		this.build(work, site, at)
	}

	private build(work: Work, site: Point, at: Quarter['at']) {
		if (work === 'cane' || work === 'grain') {
			for (const [inland, side] of [[30, -13], [30, 5], [43, -4]]) {
				const kind = work === 'cane' ? 1 : 0
				this.add(at(inland, side), 22, (v, x, h, z) => field(v, x, h, z, kind), {
					half: 15, tall: 2, color: 0x8b6236, top: kind ? 0x86b94a : 0xe0b440,
				})
			}
			if (work === 'grain')
				this.add(at(...MILL_AT.grain), 9, mill, { half: 4, tall: 22, color: 0xe8dcc0, top: 0x8a4a2f })
		}
		if (work === 'distillery') {
			this.add(site, 18, distillery, { half: 9, tall: 14, color: 0xb0694a, top: 0x5f4636 })
			this.add(at(27, 9), 8, barrels, { half: 3, tall: 4, color: 0x9a5f34, top: 0x9a5f34 })
		}
		if (work === 'sawmill') {
			this.add(site, 18, sawmill, { half: 8, tall: 9, color: WOOD, top: 0x8f6a3c })
			for (let i = 0; i < 16; i++) {
				const angle = i * 2.4
				const r = 9 + hash(i, 3) * 6
				this.add({ x: site.x + Math.sin(angle) * r, z: site.z + Math.cos(angle) * r }, 2, stump, { half: 1, tall: 1, color: WOOD, top: 0xd9b27c })
			}
		}
		if (work === 'spring') this.add(site, 20, spring, { half: 9, tall: 1, color: 0x4aa7c4, top: 0x4aa7c4 })
		if (work === 'mine') this.add(site, 22, mine, { half: 9, tall: 12, color: ROCK[1], top: ROCK[0] })
		if (work === 'arsenal') this.add(site, 20, arsenal, { half: 9, tall: 12, color: 0x8f8981, top: 0x4c4a4d })
		if (work === 'lighthouse') {
			this.add(site, 10, lighthouse, { half: 5, tall: 44, color: 0xf2ece0, top: 0xc8402f })
			this.add(at(...MILL_AT.lighthouse), 9, mill, { half: 4, tall: 22, color: 0xe8dcc0, top: 0x8a4a2f })
		}
	}
}

// --- Modelli ---

function palm(v: Voxels, x: number, h: number, z: number, seed: number) {
	const tall = 7 + Math.floor(seed * 4)
	for (let y = 1; y <= tall; y++) v.set(x + (y > tall * 0.6 ? 1 : 0), h + y, z, y % 2 ? 0x9a6b3c : 0x855a30)
	for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, -1], [1, -1], [-1, 1]])
		for (let i = 0; i <= 4; i++)
			v.set(x + 1 + dx * i, h + tall + (i < 2 ? 1 : i < 4 ? 0 : -1), z + dz * i, (i % 2 ? 0x4fa04a : 0x3f8d40) + sailCloth(i / 5))
	v.set(x + 1, h + tall, z + 1, 0x7a4a22)
}

function pine(v: Voxels, x: number, h: number, z: number, seed: number) {
	const tall = 9 + Math.floor(seed * 6)
	v.box(x, h + 1, z, x, h + 3, z, WOOD)
	for (let y = 3; y <= tall; y++) {
		const r = (1 - (y - 3) / (tall - 2)) * 3.4 * (y % 3 === 0 ? 1.15 : 0.8)
		for (let dz = -4; dz <= 4; dz++)
			for (let dx = -4; dx <= 4; dx++)
				if (Math.hypot(dx, dz) <= r)
					v.set(x + dx, h + y, z + dz, (y % 3 === 0 ? 0x2f6b3a : 0x3a7d45) + sailCloth((y / tall) * 0.35))
	}
}

const darker = (c: number) =>
	(((c >> 16) * 0.86) << 16) | ((((c >> 8) & 255) * 0.86) << 8) | ((c & 255) * 0.86)

function house(v: Voxels, x: number, h: number, z: number, hw: number, hd: number, tall: number, wall: number, roof: number) {
	v.box(x - hw, Math.max(0, h - 3), z - hd, x + hw, h + tall, z + hd, wall)
	for (let i = 0; i <= hd + 1; i++)
		v.box(x - hw - 1, h + tall + 1 + i, z - hd - 1 + i, x + hw + 1, h + tall + 1 + i, z + hd + 1 - i, i % 2 ? roof : darker(roof))
	for (const s of [-1, 1]) {
		v.box(x - 1, h + 1, z + s * hd, x, h + 3, z + s * hd, 0x5e3a20)
		v.box(x + hw * s, h + 3, z - 1, x + hw * s, h + 4, z, 0x7ec3d6)
	}
}

/** La bandiera si vede da lontano: dice di chi è il porto. */
function flagTower(v: Voxels, x: number, h: number, z: number, mine: boolean) {
	v.box(x - 3, 0, z - 3, x + 3, h + 12, z + 3, 0xa9a39a)
	v.box(x - 4, h + 12, z - 4, x + 4, h + 13, z + 4, 0x8f8981)
	for (let a = -4; a <= 4; a += 2)
		for (const b of [-4, 4]) {
			v.set(x + a, h + 14, z + b, 0xa9a39a)
			v.set(x + b, h + 14, z + a, 0xa9a39a)
		}
	v.box(x, h + 14, z, x, h + 25, z, WOOD)
	for (let i = 1; i <= 9; i++) {
		const cloth = flagCloth(i / 9)
		v.box(x, h + 20, z + i, x, h + 25, z + i, (mine ? 0x1c1d22 : 0xc8402f) + cloth)
		if (mine && i > 3 && i < 7) v.box(x, h + 22, z + i, x, h + 24, z + i, 0xf4ead2 + cloth)
	}
}

/** Uno scafo in costruzione: chiglia, costole e puntelli. */
function slipway(v: Voxels, x: number, h: number, z: number) {
	for (let i = -13; i <= 13; i++) {
		if (i % 3 === 0) v.box(x - 7, h + 1, z + i, x + 7, h + 1, z + i, 0x8a5f38)
		v.set(x, h + 2, z + i, WOOD)
		const beam = Math.round(5.4 * Math.sqrt(Math.max(0, 1 - (i / 14) ** 2)))
		if (i % 3) continue
		for (const s of [-1, 1]) {
			for (let a = 0; a <= beam; a++) v.set(x + s * a, h + 2 + Math.floor((a / 5.4) ** 2 * 2), z + i, PLANK)
			v.box(x + s * beam, h + 3, z + i, x + s * beam, h + 8, z + i, PLANK)
		}
	}
	// Il fasciame arriva a metà: la nave è ancora da finire.
	for (let i = -13; i <= 0; i++) {
		const beam = Math.round(5.4 * Math.sqrt(Math.max(0, 1 - (i / 14) ** 2)))
		for (const s of [-1, 1]) v.box(x + s * beam, h + 3, z + i, x + s * beam, h + 6, z + i, 0xa67443)
	}
}

/** Terra arata a strisce, con canna da zucchero o grano che ondeggia. */
function field(v: Voxels, x: number, h: number, z: number, kind: number) {
	const tall = kind ? 4 : 2
	for (let dz = -13; dz <= 13; dz++)
		for (let dx = -18; dx <= 18; dx++) {
			v.set(x + dx, h, z + dz, dz % 4 === 0 ? 0x7a5530 : 0x8b6236)
			if (dz % 4 === 0 || hash(dx, dz, 2) > 0.86) continue
			for (let y = 1; y <= tall; y++)
				v.set(x + dx, h + y, z + dz, (kind ? (y > 2 ? 0x9ccc55 : 0x5f9b3a) : y === 2 ? 0xf0c54a : 0xcf9f35) + sailCloth((y / tall) * 0.5))
		}
}

/** Il mulino. Le pale girano, quindi le disegna `IslandLife`. */
/** Dove sta il mulino a vento rispetto al molo: verso l'interno e di lato. */
export const MILL_AT: Record<'grain' | 'lighthouse', [number, number]> = { grain: [33, 17], lighthouse: [20, -11] }
export const MILL_HEIGHT = 17
function mill(v: Voxels, x: number, h: number, z: number) {
	for (let y = 1; y <= 18; y++) {
		const r = 5.4 - y * 0.12
		for (let dz = -6; dz <= 6; dz++) for (let dx = -6; dx <= 6; dx++) if (Math.hypot(dx, dz) <= r) v.set(x + dx, h + y, z + dz, 0xe8dcc0)
	}
	for (let y = 0; y <= 5; y++) {
		const r = 5 - y
		for (let dz = -6; dz <= 6; dz++) for (let dx = -6; dx <= 6; dx++) if (Math.hypot(dx, dz) <= r) v.set(x + dx, h + 19 + y, z + dz, 0x8a4a2f)
	}
	v.box(x - 1, h + 1, z + 5, x + 1, h + 4, z + 5, 0x5e3a20)
}

/** Bocca dei camini rispetto al centro dell'edificio, in cubetti: da lì esce il fumo. */
export const CHIMNEY = { x: -7, y: 26, z: -4 }
function chimney(v: Voxels, x: number, h: number, z: number, color: number) {
	const { x: dx, y: dy, z: dz } = CHIMNEY
	v.box(x + dx - 2, h + 1, z + dz - 2, x + dx + 2, h + dy - 2, z + dz + 2, color)
	v.box(x + dx - 3, h + dy - 3, z + dz - 3, x + dx + 3, h + dy - 2, z + dz + 3, darker(color))
	v.box(x + dx - 1, h + dy - 2, z + dz - 1, x + dx + 1, h + dy - 2, z + dz + 1, 0x26272c)
}

function distillery(v: Voxels, x: number, h: number, z: number) {
	house(v, x, h, z, 10, 6, 9, 0xb0694a, 0x5f4636)
	chimney(v, x, h, z, 0x9b5238)
	// Alambicchi di rame accanto alla porta.
	for (const dx of [4, 9])
		for (let y = 1; y <= 7; y++)
			for (let a = -3; a <= 3; a++)
				for (let b = -3; b <= 3; b++)
					if (Math.hypot(a, b) <= (y < 5 ? 2.6 : 7.4 - y)) v.set(x + dx + a, h + y, z + 11 + b, y === 5 ? 0xe7a066 : 0xc97b45)
}

function barrels(v: Voxels, x: number, h: number, z: number) {
	for (const [dx, y, dz] of [[-5, 1, 0], [0, 1, 0], [5, 1, 0], [-5, 1, 5], [0, 1, 5], [-2, 5, 0]]) {
		v.box(x + dx - 1, h + y, z + dz - 1, x + dx + 1, h + y + 3, z + dz + 1, 0x9a5f34)
		v.box(x + dx - 1, h + y + 1, z + dz - 1, x + dx + 1, h + y + 1, z + dz + 1, 0x3a3c42)
	}
}

function log(v: Voxels, x: number, y: number, z: number, half: number) {
	v.box(x - half, y, z, x + half, y + 1, z + 1, 0x7a5230)
	v.box(x + half, y, z, x + half, y + 1, z + 1, 0xe3bd82)
}

function sawmill(v: Voxels, x: number, h: number, z: number) {
	for (const dx of [-9, 0, 9]) for (const dz of [-6, 6]) v.box(x + dx, h + 1, z + dz, x + dx, h + 8, z + dz, WOOD)
	for (let i = 0; i <= 7; i++) v.box(x - 11, h + 9 + (i >> 1), z - 8 + i, x + 11, h + 9 + (i >> 1), z + 8 - i, i % 2 ? 0x8f6a3c : 0x7f5d34)
	// Il banco con la sega e il tronco da tagliare.
	v.box(x - 6, h + 1, z + 8, x + 6, h + 2, z + 10, 0x8a5f38)
	log(v, x, h + 3, z + 8, 5)
	for (const [dz, y] of [[13, 1], [16, 1], [19, 1], [14, 3], [17, 3], [16, 5]]) log(v, x - 2, h + y, z + dz, 6)
}

function stump(v: Voxels, x: number, h: number, z: number) {
	v.box(x, h + 1, z, x + 1, h + 2, z + 1, WOOD)
	v.box(x, h + 2, z, x + 1, h + 2, z + 1, 0xd9b27c)
}

/** Una pozza di acqua dolce con il pozzo e la ruota per tirarla su. */
function spring(v: Voxels, x: number, h: number, z: number) {
	for (let dz = -14; dz <= 14; dz++)
		for (let dx = -16; dx <= 16; dx++) {
			const d = Math.hypot(dx * 0.85, dz) + (noise(dx * 0.3 + 9, dz * 0.3) - 0.5) * 3
			if (d > 13) continue
			v.set(x + dx, h, z + dz, d > 11 ? 0xa9a39a : d > 7 ? 0x63bfd0 : 0x3f9fc0)
		}
	v.box(x + 11, h + 1, z + 5, x + 17, h + 3, z + 11, 0xa9a39a)
	v.box(x + 13, h + 3, z + 7, x + 15, h + 3, z + 9, 0x3f9fc0)
	for (const dx of [11, 17]) v.box(x + dx, h + 4, z + 8, x + dx, h + 9, z + 8, WOOD)
	v.box(x + 10, h + 10, z + 5, x + 18, h + 10, z + 11, 0x8a4a2f)
	v.box(x + 12, h + 11, z + 6, x + 16, h + 11, z + 10, 0x9c5a3a)
}

/** Un'altura con la galleria, i binari e i mucchi di minerale. */
function mine(v: Voxels, x: number, h: number, z: number) {
	for (let dz = -16; dz <= 4; dz++)
		for (let dx = -16; dx <= 16; dx++) {
			const tall = Math.round((1 - Math.hypot(dx / 16, (dz + 6) / 11) + (noise(dx * 0.25, dz * 0.25) - 0.5) * 0.4) * 22)
			for (let y = 1; y <= tall; y++) v.set(x + dx, h + y, z + dz, ROCK[Math.floor(hash(dx >> 1, y >> 1, dz >> 1) * 3)])
		}
	v.box(x - 4, h + 1, z - 2, x + 4, h + 9, z + 5, 0)
	v.box(x - 4, h + 1, z - 2, x + 4, h + 9, z - 1, 0x1f1d1c)
	for (const dx of [-5, 5]) v.box(x + dx, h + 1, z, x + dx, h + 10, z + 5, WOOD)
	v.box(x - 5, h + 10, z, x + 5, h + 11, z + 5, 0x7a5230)
	for (let dz = 0; dz <= 20; dz++) {
		if (dz % 3 === 0) v.box(x - 2, h, z + dz, x + 2, h, z + dz, WOOD)
		for (const dx of [-1, 1]) v.set(x + dx, h + 1, z + dz, 0x9fb0ba)
	}
	for (const [dx, dz] of [[9, 11], [-10, 13]])
		for (let y = 1; y <= 4; y++)
			for (let a = -5; a <= 5; a++)
				for (let b = -5; b <= 5; b++)
					if (Math.hypot(a, b) <= 5.5 - y) v.set(x + dx + a, h + y, z + dz + b, hash(a, b, y) > 0.6 ? 0xb9c6cf : 0x6d7780)
}

/** Fonderia con una fila di cannoni pronti. */
function arsenal(v: Voxels, x: number, h: number, z: number) {
	house(v, x, h, z, 10, 6, 8, 0x9b958c, 0x4c4a4d)
	chimney(v, x, h, z, 0x7b7975)
	v.box(x - 2, h + 1, z + 6, x + 2, h + 4, z + 6, 0xff8a2a)
	for (const dx of [-10, -4, 4, 10]) {
		v.box(x + dx - 1, h + 1, z + 12, x + dx + 1, h + 2, z + 14, WOOD)
		v.box(x + dx, h + 3, z + 11, x + dx, h + 3, z + 17, 0x26272c)
	}
	for (const [dx, y, dz] of [[14, 1, 4], [15, 1, 4], [14, 1, 5], [15, 1, 5], [14, 2, 4]]) v.set(x + dx, h + y, z + dz, 0x26272c)
}

export const LAMP_HEIGHT = 38
function lighthouse(v: Voxels, x: number, h: number, z: number) {
	for (let y = -2; y <= 42; y++) {
		const lamp = y >= 36 && y < 40
		const r = y > 39 ? 43 - y : lamp ? 2.2 : y === 35 ? 5 : 5 - y * 0.055
		const color = y > 39 ? 0xc8402f : lamp ? 0xffe9a0 : y === 35 ? 0x8f8981 : Math.floor((y + 2) / 7) % 2 ? 0xc8402f : 0xf2ece0
		for (let dz = -5; dz <= 5; dz++) for (let dx = -5; dx <= 5; dx++) if (Math.hypot(dx, dz) <= r) v.set(x + dx, h + y, z + dz, color)
	}
	v.box(x - 1, h + 1, z + 4, x + 1, h + 4, z + 5, 0x5e3a20)
}
