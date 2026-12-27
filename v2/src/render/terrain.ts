import { shoreDistance } from '../sim/path'
import type { GoodId, Biome, Island, Point, Port } from '../sim/types'
import * as buildings from './buildings'
import type { Builder } from './builder'
import * as flora from './flora'
import { blend, clamp, mix, rgb, smooth, type Rgb } from './sculpt'
import { hash, noise } from './voxel'
import { DOWNWIND } from './wind'

const GRASS: Record<Biome, [Rgb, Rgb]> = {
	farm: [rgb(0x7f9f3f), rgb(0x92aa4a)],
	forest: [rgb(0x55803a), rgb(0x688c40)],
	mountain: [rgb(0x688a42), rgb(0x7c954c)],
	rock: [rgb(0x7a8c50), rgb(0x8b945a)],
}
const SAND = rgb(0xe6cd9a)
const ROCK = rgb(0x837e76)
const SOIL = rgb(0x9a7b57)
/** Altezza delle colline, in unità di mondo. */
const HEIGHT: Record<Biome, number> = { farm: 3.2, forest: 5.2, mountain: 20, rock: 5.6 }
/** In quanto spazio attorno ai paesi le colline arrivano alla loro altezza. */
const FOOTHILLS: Record<Biome, number> = { farm: 16, forest: 24, mountain: 38, rock: 20 }
/** Alberi per unità quadrata, e quanto è probabile una costa di roccia. */
const TREES: Record<Biome, number> = { farm: 0.0075, forest: 0.047, mountain: 0.019, rock: 0.0075 }
const CLIFFS: Record<Biome, number> = { farm: 0.5, forest: 0.56, mountain: 0.68, rock: 0.7 }
const BEACH = 4.5
/** Lato di una casella in cui può crescere un albero. */
const PLOT = 1.6
/** Quota del ponte dei moli. */
export const DECK = 1.2

/** Cosa si fa in un porto: decide edifici, attrezzi e movimenti di chi ci lavora. */
/** `craft` è una lavorazione: l'edificio dipende dalla merce che ne esce. */
export type Work = flora.CropId | 'lumber' | 'spring' | 'mine' | 'craft' | 'lighthouse'
const isField = (work: Work): work is flora.CropId => work === 'cane' || work === 'grain' || work === 'cotton'

export function workOf({ makes, turns }: Port, biome: Biome): Work {
	const works: Partial<Record<GoodId, Work>> = { cane: 'cane', grain: 'grain', wood: 'lumber', water: 'spring', iron: 'mine', nugget: 'mine', cotton: 'cotton' }
	const own = makes && works[makes.good]
	if (own) return own
	return turns ? (turns.to === 'flour' ? 'lighthouse' : 'craft') : biome === 'rock' ? 'lighthouse' : 'craft'
}

/** Dove sta il mulino a vento del faro rispetto al molo: verso l'interno e di lato. */
export const MILL_AT: [number, number] = [20, -11]
/** Dove può stare la seconda lavorazione, dal posto migliore al peggiore. */
const ANNEXES: [number, number][] = [[29, 19], [29, -27], [22, 21], [42, 17], [44, -21], [50, 4], [20, -24]]
const ANNEX_ROOM = 6.5

/** Lo scalo del cantiere sta di lato al molo. */
export const SLIP_SIDE = -19

/** Coordinate dal molo: quanto si entra nell'isola e quanto ci si sposta di lato. */
export interface Quarter {
	port: Port
	work: Work
	at: (inland: number, side: number) => Point
	/** Centro del terreno spianato dove si lavora. */
	site: Point
	/** Dove guardano le botteghe. */
	yaw: number
	/** Quanto entra nell'isola lo scalo del cantiere: abbastanza da stare all'asciutto. */
	slip: number
	/** L'edificio della seconda lavorazione, che lavora sul posto ciò che si raccoglie. Null se il porto non può averla. */
	annex: { good: GoodId; spot: Point; inland: number; side: number } | null
}

/** Com'è il terreno in un punto: quota, sabbia, terra battuta e scogliera, da 0 a 1. */
export interface Surface {
	y: number
	sand: number
	soil: number
	cliff: number
	/** Quanto è dentro la costa: negativo in mare. */
	inland: number
}

/** Da dove guarda la camera, che non gira mai. */
const VIEWER = Math.PI / 4
/** Le botteghe danno verso il molo, ma mai le spalle a chi guarda: altrimenti non si capirebbe cosa fanno. */
function showing(heading: number) {
	const off = Math.atan2(Math.sin(heading - VIEWER), Math.cos(heading - VIEWER))
	return VIEWER + clamp(off, -0.85, 0.85)
}
/** Un punto davanti a un edificio girato di `yaw`: `x` di lato, `z` verso la facciata. */
export const facing = ({ x, z }: Point, yaw: number, dx: number, dz: number): Point => ({
	x: x + Math.cos(yaw) * dx + Math.sin(yaw) * dz,
	z: z - Math.sin(yaw) * dx + Math.cos(yaw) * dz,
})

interface Decor extends Point {
	y: number
	/** Quanto terreno resta in ombra attorno, e quanto. */
	shade: { r: number; k: number }
	draw: (b: Builder, detailed: boolean) => void
	/** Sulla mappa non si vede: si salta. */
	small: boolean
}

/** Un tratto di sentiero battuto. */
interface Lane {
	a: Point
	b: Point
	wide: number
}

const away = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.z - b.z)
const toLane = ({ a, b }: Lane, p: Point) => {
	const [dx, dz] = [b.x - a.x, b.z - a.z]
	const t = clamp(((p.x - a.x) * dx + (p.z - a.z) * dz) / (dx * dx + dz * dz || 1))
	return Math.hypot(p.x - a.x - dx * t, p.z - a.z - dz * t)
}
interface Field {
	middle: Point
	sin: number
	cos: number
}
const inField = ({ middle, sin, cos }: Field, p: Point) => {
	const [dx, dz] = [p.x - middle.x, p.z - middle.z]
	return Math.abs(dx * cos - dz * sin) < flora.FIELD.x + 1.1 && Math.abs(dx * sin + dz * cos) < flora.FIELD.z + 1.1
}
const DRY: Surface = { y: -2, sand: 1, soil: 0, cliff: 0, inland: -9 }

/** La forma di un'isola e ciò che ci sta sopra, da cui nascono i modelli da vicino e da lontano. */
export class Terrain {
	readonly quarters: Quarter[]
	/** Dove si costruisce il terreno è dolce. Con `site` ci si lavora, e non crescono alberi. */
	private readonly flats: { x: number; z: number; r: number; site: boolean; port: Port }[] = []
	private readonly lanes: Lane[] = []
	private readonly fields: Field[] = []
	private readonly decor: Decor[] = []
	private readonly only: Island[]

	constructor(
		readonly island: Island,
		ports: Port[],
	) {
		this.only = [island]
		this.quarters = ports.filter(p => p.islandId === island.id).map(port => this.quarter(port))
		for (const quarter of this.quarters) while (quarter.port.shipyard && quarter.slip < 18 && this.ground(quarter.at(quarter.slip - 4, SLIP_SIDE)) < 0.5) quarter.slip++
		for (const quarter of this.quarters) this.annex(quarter)
		for (const quarter of this.quarters) this.pave(quarter)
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
		this.flats.push({ ...at(14, 0), r: 11, site: false, port })
		this.flats.push({ ...site, r: work === 'lighthouse' ? 7 : isField(work) ? 19 : 12, site: true, port })
		return { port, work, at, site, yaw: showing(port.dockHeading), slip: 5, annex: null }
	}

	/** Sceglie il posto della seconda lavorazione: all'asciutto e lontano dagli altri paesi. */
	private annex(quarter: Quarter) {
		const { step } = quarter.port
		if (!step) return
		const free = ([inland, side]: [number, number]) => {
			const p = quarter.at(inland, side)
			return this.coast(p.x, p.z).inland - ANNEX_ROOM - 1.5 - this.flats.reduce((worst, f) => (f.port === quarter.port ? worst : Math.max(worst, f.r + ANNEX_ROOM - away(f, p))), 0)
		}
		const [inland, side] = ANNEXES.find(spot => free(spot) > 0) ?? ANNEXES.reduce((a, b) => (free(b) > free(a) ? b : a))
		const spot = quarter.at(inland, side)
		quarter.annex = { good: step.to, spot, inland, side }
		this.flats.push({ ...spot, r: ANNEX_ROOM, site: true, port: quarter.port })
	}

	/** Cambia quando un edificio nuovo va disegnato. */
	get built() {
		return this.quarters.map(({ port }) => (port.levels.step > 0 ? 1 : 0)).join('')
	}

	/** Le case, con la porta verso la strada che va dal molo al posto di lavoro. */
	homes({ port, work, at }: Quarter) {
		const spots = [[9, -8], [9, 7], [15.4, -9], [15.4, 8], [21.8, -8], [21.8, 8], [15.4, -17]]
		return spots.slice(0, work === 'lighthouse' ? 2 : port.shipyard ? 6 : 7).map(([inland, side], i) => ({
			...at(inland, side), inland, side, seed: port.id * 5 + i, yaw: port.dockHeading - (Math.sign(side) * Math.PI) / 2 + (hash(port.id, i) - 0.5) * 0.3,
		}))
	}

	/** I sentieri: la strada, un vialetto per ogni casa e lo spiazzo del lavoro. */
	private pave(quarter: Quarter) {
		const { at, work, site, annex } = quarter
		const field = isField(work)
		const end = work === 'lighthouse' ? at(12.5, 0) : field ? at(24, 1) : at(28, 1)
		this.lanes.push({ a: at(3, 0.3), b: at(13, 1), wide: 1.5 }, { a: at(13, 1), b: end, wide: 1.4 })
		if (field) this.lanes.push({ a: at(24, 1), b: at(27, -4), wide: 1 }, { a: at(27, -4), b: at(37, -4), wide: 0.9 })
		else if (work !== 'lighthouse' && work !== 'spring') this.lanes.push({ a: site, b: at(25, 2), wide: 5 }, { a: site, b: facing(site, quarter.yaw, 0, 6), wide: 5 })
		if (annex) {
			// Dal lato della strada, passando davanti ai campi e non in mezzo.
			const door = at(annex.inland - 6, annex.side)
			const bend = at(21, Math.sign(annex.side) * 13)
			this.lanes.push({ a: at(18.6, 1), b: bend, wide: 0.9 }, { a: bend, b: door, wide: 0.9 }, { a: door, b: annex.spot, wide: 2 }, { a: annex.spot, b: facing(annex.spot, quarter.yaw, 0, 5), wide: 3.4 })
		}
		for (const { inland, side } of this.homes(quarter)) this.lanes.push({ a: at(inland, side - Math.sign(side) * 1.6), b: at(inland - 0.6, 0.8), wide: 0.65 })
	}

	/** Dove passa la costa vera: quanto si è dentro la terra, negativo in mare, e quanto è di roccia. */
	coast(x: number, z: number, shore = shoreDistance(this.only, { x, z })) {
		const inland = -shore + (noise(x * 0.16, z * 0.16) - 0.5) * 5 + (noise(x * 0.6 + 9, z * 0.6) - 0.5) * 0.9 - 0.5
		// Vicino ai moli la costa è sempre di sabbia.
		const harbour = Math.min(...this.quarters.map(q => away(q.port.dock, { x, z })))
		const cliff = smooth(0, 0.09, noise(x * 0.034 + 80, z * 0.034) - 1 + CLIFFS[this.island.biome]) * smooth(24, 34, harbour)
		return { inland, cliff, harbour }
	}

	/** Il terreno in un punto del mondo. */
	surface(x: number, z: number): Surface {
		const p = { x, z }
		const shore = shoreDistance(this.only, p)
		if (shore > 6) return DRY
		const { biome } = this.island
		const { inland, cliff, harbour } = this.coast(x, z, shore)
		if (inland < 0) return { y: Math.max(-2, inland * mix(0.42, 1.5, cliff)), sand: 1 - cliff, soil: 0, cliff, inland }

		const wide = BEACH * mix(0.75 + noise(x * 0.05, z * 0.05 + 30) * 0.8, 0.25, cliff)
		// La sabbia sale piano, poi un gradino di duna dove comincia l'erba.
		const beach = 0.24 * Math.min(inland, wide) + 0.45 * smooth(0, 2.2, inland - wide)
		const step = cliff * (1.3 + noise(x * 0.12, z * 0.12) * 2) * smooth(0, 1.6, inland)
		const rise = clamp((inland - wide) / (biome === 'mountain' ? 34 : 18))
		let hills = noise(x * 0.055 + 40, z * 0.055) * 0.72 + noise(x * 0.14, z * 0.14 + 20) * 0.2 + noise(x * 0.36, z * 0.36) * 0.08
		// Le montagne hanno creste, non cupole.
		if (biome === 'mountain') hills = mix(hills, 1 - Math.abs(noise(x * 0.062 + 40, z * 0.062) * 2 - 1), 0.42 * rise)
		// I paesi stanno ai piedi delle colline, che cominciano a salire piano solo più in là:
		// un pianoro ritagliato in mezzo a un pendio sembrerebbe una cava.
		let calm = 1
		for (const flat of this.flats) calm = Math.min(calm, 0.1 + 0.9 * smooth(0, 1, (away(flat, p) - flat.r * 0.8) / FOOTHILLS[biome]))
		let y = beach + step * calm + rise * HEIGHT[biome] * (0.2 + hills * 0.95) * calm
		let level = 0
		for (const flat of this.flats) {
			const d = away(flat, p)
			if (d >= flat.r + 12) continue
			const t = Math.max(0, (d - flat.r) / 12)
			level = Math.max(level, 1 - t)
			// Il paese sale appena, dal molo verso l'interno.
			const { dock, dockHeading } = flat.port
			const back = (dock.x - x) * Math.sin(dockHeading) + (dock.z - z) * Math.cos(dockHeading) - 9
			const lawn = 1.5 + 0.045 * Math.max(0, back - 8)
			y = mix(Math.min(lawn, beach + 0.9 * smooth(0.5, 6, inland)), y, t * t * (3 - 2 * t))
		}
		// Dove la roccia affiora il profilo si spezza.
		const crag = Math.max(cliff * smooth(0.2, 1.5, inland), smooth(8, 13, y)) * (1 - level)
		if (crag > 0) y += crag * ((Math.abs(noise(x * 0.42, z * 0.42) * 2 - 1) - 0.4) * 1.7 + (noise(x * 1.1, z * 1.1) - 0.5) * 0.7)

		let soil = 0
		if (harbour < 60)
			for (const lane of this.lanes) {
				const d = toLane(lane, p)
				if (d < lane.wide + 1.5) soil = Math.max(soil, 1 - smooth(lane.wide * 0.55, lane.wide + 0.9, d + (noise(x * 0.8, z * 0.8) - 0.5) * 1.4))
			}
		return { y, sand: (1 - smooth(wide - 0.7, wide + 1, inland)) * (1 - cliff), soil, cliff: cliff * (1 - smooth(5, 9, inland)), inland }
	}

	/** Colore del terreno visto da lontano. Il rilievo e i bordi netti li aggiunge il materiale. */
	tint(x: number, z: number, { sand, soil }: Surface, rock: number): Rgb {
		const [low, high] = GRASS[this.island.biome]
		return blend(blend(blend(blend(low, high, noise(x * 0.09, z * 0.09)), SAND, sand), SOIL, soil), ROCK, rock)
	}

	/** Quota del terreno nel mondo, dove poggiano i piedi. */
	ground({ x, z }: Point) {
		return this.surface(x, z).y
	}

	/** Quanto è ripido, da 0 in piano. */
	private steep(x: number, z: number, y: number) {
		return Math.hypot(this.surface(x + 0.8, z).y - y, this.surface(x, z + 0.8).y - y) / 0.8
	}

	/** Ciò che nasce dentro un riquadro, più quello che lo sfiora se `reach` è maggiore di zero. */
	*decorIn(x0: number, z0: number, x1: number, z1: number, reach = 0) {
		for (const d of this.decor) if (d.x >= x0 - reach && d.x < x1 + reach && d.z >= z0 - reach && d.z < z1 + reach) yield d
	}

	/** Mette qualcosa sul terreno. `draw` disegna attorno all'origine, già girato di `yaw`. */
	private add(at: Point, yaw: number, shade: Decor['shade'], draw: Decor['draw'], { dry = 0.35, small = false } = {}) {
		const y = this.ground(at)
		if (y >= dry) this.decor.push({ ...at, y, shade, small, draw: (b, detailed) => b.at(at.x, y, at.z, yaw, () => draw(b, detailed)) })
	}

	private plantTrees() {
		const { center, radius, biome } = this.island
		const homes = this.quarters.flatMap(q => this.homes(q))
		const busy = (p: Point) =>
			this.flats.some(f => f.site && away(p, f) < f.r + 2) ||
			// Davanti alle botteghe niente chiome: devono vedersi.
			this.quarters.some(({ annex, site }) => [annex?.spot, site].some(spot => spot && away(p, facing(spot, VIEWER, 0, 9)) < 7.5)) ||
			homes.some(h => away(p, h) < 4.4) ||
			this.lanes.some(lane => toLane(lane, p) < lane.wide + 1.2) ||
			this.quarters.some(({ at, port, slip }) => away(p, port.dock) < 18 || away(p, at(6, 13)) < 4 || (port.shipyard && away(p, at(slip, SLIP_SIDE)) < 8))
		const n = Math.ceil(radius / PLOT)
		for (let j = -n; j <= n; j++)
			for (let i = -n; i <= n; i++) {
				const [cx, cz] = [Math.round(center.x / PLOT) + i, Math.round(center.z / PLOT) + j]
				const luck = hash(cx, cz, 9)
				// I boschi hanno radure e macchie fitte.
				const wood = 0.25 + 1.5 * smooth(0.3, 0.65, noise(cx * 0.11, cz * 0.11 + 60))
				const chance = TREES[biome] * PLOT * PLOT
				const [tree, shrub] = [chance * wood, chance * wood + 0.02]
				if (luck > shrub + 0.012) continue
				const p = { x: (cx + hash(cx, cz, 1)) * PLOT, z: (cz + hash(cx, cz, 2)) * PLOT }
				if (busy(p)) continue
				const { x, z } = p
				const s = this.surface(x, z)
				if (s.y < 0.7 || s.y > 11.5) continue
				const slope = this.steep(x, z, s.y)
				const seed = hash(cx, cz, 3)
				const put = (r: number, k: number, small: boolean, draw: (b: Builder, detailed: boolean) => void) => this.decor.push({ x, z, y: s.y, shade: { r, k }, small, draw })
				if (luck < tree && slope < 0.75) {
					const coast = s.inland < 9
					const kind = coast || (biome === 'farm' && seed < 0.35) || (biome === 'rock' && seed < 0.6) ? 'palm' : biome === 'mountain' || (biome === 'forest' && noise(cx * 0.07, cz * 0.07) > 0.5) ? 'pine' : 'broad'
					put(kind === 'palm' ? 1.5 : 2.3, kind === 'palm' ? 0.3 : 0.5, false, (b, detailed) => flora.tree(b, kind, x, s.y, z, seed, detailed))
				} else if (luck >= tree && luck < shrub && slope < 0.8 && s.sand < 0.4) put(0.9, 0.4, true, b => flora.bush(b, x, s.y, z, seed))
				else if (luck >= shrub) put(1.1, 0.4, true, b => flora.boulder(b, x, s.y, z, seed))
			}
	}

	/** Molo, case, torre con la bandiera e gli edifici del mestiere. */
	private settle(quarter: Quarter) {
		const { port, at } = quarter
		const heading = port.dockHeading
		const start = at(5, 0)
		this.decor.push({
			...start, y: 0, shade: { r: 0, k: 0 }, small: false,
			draw: b => b.at(start.x, 0, start.z, heading, () => buildings.pier(b, DECK)),
		})
		for (const home of this.homes(quarter)) {
			this.add(home, home.yaw, { r: 3.4, k: 0.5 }, b => buildings.house(b, home.seed, port.owner))
		}
		this.add(at(6, 13), heading, { r: 2.6, k: 0.5 }, b => buildings.watchtower(b))
		const mast = at(6, 13)
		this.add(mast, 0, { r: 0, k: 0 }, b => buildings.ensign(b, [0, 7.7, 0.05], 3.7, 2.1, port.owner))
		if (port.shipyard) this.add(at(quarter.slip, SLIP_SIDE), heading, { r: 4, k: 0.35 }, b => buildings.slipway(b))
		this.build(quarter)
		const { annex } = quarter
		if (!annex) return
		// Le pale di un mulino stanno sempre sottovento.
		this.add(annex.spot, annex.good === 'flour' ? DOWNWIND : quarter.yaw, { r: 5.4, k: 0.35 }, b => {
			if (port.levels.step > 0) buildings.CRAFTS[annex.good]?.draw(b)
			else if (port.owner === 'player') buildings.plot(b)
		})
	}

	private build({ port, work, site, at, yaw }: Quarter) {
		const heading = port.dockHeading
		const [sin, cos] = [Math.sin(heading), Math.cos(heading)]
		if (isField(work)) {
			for (const [inland, side] of [[30, -13], [30, 5], [43, -4]]) {
				const middle = at(inland, side)
				const base = this.ground(middle)
				const taken = this.fields.slice()
				this.fields.push({ middle, sin, cos })
				// Dove c'è già il campo di un altro porto non si semina.
				const lift = (x: number, z: number) => {
					const p = { x: middle.x + x * cos + z * sin, z: middle.z + z * cos - x * sin }
					return taken.some(f => inField(f, p)) ? Infinity : this.ground(p) - base
				}
				this.add(middle, heading, { r: 6.5, k: 0.1 }, (b, detailed) => {
					flora.field(b, work, hash(inland, side), lift, detailed)
					if (!detailed) return
					const { x, z } = flora.FIELD
					const corner = (cx: number, cz: number): [number, number, number] => [cx, lift(cx, cz), cz]
					const edge = [corner(-x - 0.6, z + 0.6), corner(-x - 0.6, -z - 0.6), corner(x + 0.6, -z - 0.6), corner(x + 0.6, z + 0.6)]
					const middleOf = (i: number) => lift((edge[i][0] + edge[i + 1][0]) / 2, (edge[i][2] + edge[i + 1][2]) / 2)
					for (let i = 0; i < 3; i++) if (Math.max(...[edge[i][1], edge[i + 1][1], middleOf(i)].map(Math.abs)) < 0.9) buildings.fence(b, edge[i], edge[i + 1])
				})
			}
		}
		if (work === 'craft') {
			const good = port.turns?.to ?? 'cannon'
			this.add(site, yaw, { r: 5.6, k: 0.45 }, b => buildings.CRAFTS[good]?.draw(b))
			if (good === 'rum') this.add(facing(site, yaw, 7.5, 5), yaw, { r: 2, k: 0.3 }, b => buildings.barrels(b))
		}
		if (work === 'lumber') {
			this.add(site, yaw, { r: 5, k: 0.3 }, b => buildings.lumberyard(b))
			for (let i = 0; i < 16; i++) {
				const angle = i * 2.4
				const r = 9 + hash(i, 3) * 6
				const p = { x: site.x + Math.sin(angle) * r, z: site.z + Math.cos(angle) * r }
				this.add(p, 0, { r: 0.7, k: 0.3 }, b => flora.stump(b, 0, 0, 0, hash(i, 8)), { small: true })
			}
		}
		if (work === 'spring') this.add(site, yaw, { r: 6, k: 0.12 }, b => buildings.spring(b))
		if (work === 'mine') this.add(site, yaw, { r: 7, k: 0.45 }, b => buildings.mine(b, port.makes?.good === 'nugget'))
		if (work === 'lighthouse') {
			this.add(site, heading, { r: 3.6, k: 0.5 }, b => buildings.lighthouse(b))
			this.add(at(...MILL_AT), DOWNWIND, { r: 3.4, k: 0.5 }, b => buildings.mill(b))
		}
	}
}
