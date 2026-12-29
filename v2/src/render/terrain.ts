import type { Blocker } from './lights'
import { distance, shoreDistance } from '../sim/path'
import type { GoodId, Biome, Island, Point, Port } from '../sim/types'
import * as buildings from './buildings'
import type { Builder } from './builder'
import * as flora from './flora'
import { blend, clamp, mix, rgb, smooth, type Rgb } from './sculpt'
import { hash, noise } from './voxel'
import { Obstacles } from './obstacles'
import { Trails } from './trails'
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
/** Quanto il pontile entra nell'isola. */
const LANDING = 5
/** Quanto è largo il piano attorno a un laghetto. */
const POOL = 7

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
/** I tre campi di un porto agricolo: verso l'interno e di lato. */
export const FIELDS: [number, number][] = [[30, -13], [30, 5], [43, -4]]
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
	/** Dove si porta ciò che si produce. Due porti vicini ne hanno uno in comune. */
	depot: Depot | null
}

/** Un magazzino: dove sta, dove guarda e lo spiazzo davanti alla porta. */
export interface Depot {
	spot: Point
	yaw: number
	yard: Point
}

/** Una strada tra due porti della stessa isola. */
export interface Road {
	ends: [Quarter, Quarter]
	path: Point[]
}

/** Due porti più vicini di così lungo la strada hanno un magazzino solo, a metà. */
const SHARED = 78
/** Quanto spazio chiede una persona attorno a sé. */
export const ELBOWS = 0.32
const DEPOT_ROOM = 5.4
/** Le strade si cercano in caselle larghe così. */
const PATCH = 12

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
	/** Come si vede a media distanza, per le piante. Senza, si semplifica il modello stesso. */
	simple?: (b: Builder) => void
	/** Sulla mappa non si vede: si salta. */
	small: boolean
	/** Raggio di ciò che ingombra ad altezza d'uomo, per le piante. Null se non ingombra affatto; senza, lo dice il modello. */
	trunk?: number | null
	/** Un campo, che ha la recinzione solo da vicino. */
	fenced?: boolean
	/** Una roccia che affiora: quanto è grande. Non ha un modello suo, la disegna il terreno. */
	crag?: number
}

/** Un tratto di sentiero battuto. */
interface Lane {
	a: Point
	b: Point
	wide: number
}

const away = distance
const toLane = ({ a, b }: Lane, p: Point) => {
	const dx = b.x - a.x
	const dz = b.z - a.z
	const t = clamp(((p.x - a.x) * dx + (p.z - a.z) * dz) / (dx * dx + dz * dz || 1))
	return Math.sqrt((p.x - a.x - dx * t) ** 2 + (p.z - a.z - dz * t) ** 2)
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
/** Quanto un campo sta lontano dalla riva: lì arrivano onde e scogli. */
const SEASIDE = 3.5
const DRY: Surface = { y: -2, sand: 1, soil: 0, cliff: 0, inland: -9 }

/** La forma di un'isola e ciò che ci sta sopra, da cui nascono i modelli da vicino e da lontano. */
export class Terrain {
	readonly quarters: Quarter[]
	/** Dove si costruisce il terreno è dolce. Con `site` ci si lavora, e non crescono alberi. */
	private readonly flats: { x: number; z: number; r: number; site: boolean; port: Port | null; y?: number }[] = []
	/** Attorno ai laghetti il terreno è proprio in piano, così l'erba non copre l'acqua e i sassi restano tutti fuori. */
	private readonly pools: (Point & { y: number })[] = []
	/** Sotto le case la spiaggia si alza, così le fondamenta non restano per aria. */
	private readonly bases: (Point & { y: number })[] = []
	private readonly lanes: Lane[] = []
	/** Gli stessi sentieri, divisi per zona: il terreno guarda solo quelli vicini. */
	private readonly laneMap = new Map<string, Lane[]>()
	/** Ciò attorno a cui si gira camminando. */
	private readonly solids: { x: number; z: number; r: number }[] = []
	readonly roads: Road[] = []
	readonly depots: Depot[] = []
	/** Le strade a piedi, tra una casa e l'altra. */
	readonly trails = new Trails((x, z) => this.footing(x, z))
	/** Ciò contro cui si sbatterebbe camminando, letto dai modelli stessi. */
	readonly obstacles = new Obstacles(p => this.ground(p))
	/** Le vie di chi va a piedi: più fini delle strade, girano attorno a ogni tronco e a ogni cassa. */
	readonly walks = new Trails((x, z) => this.passage(x, z), 0.8, (a, b) => this.obstacles.clear(a, b, ELBOWS))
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
		for (const { work, site } of this.quarters) if (work === 'spring') this.pools.push({ ...site, y: this.ground(site) })
		this.bases.push(...this.quarters.flatMap(q => this.homes(q)).map(({ x, z }) => ({ x, z, y: this.ground({ x, z }) })))
		for (const quarter of this.quarters) this.pave(quarter)
		for (const quarter of this.quarters) this.obstruct(quarter)
		this.connect()
		for (const quarter of this.quarters) this.settle(quarter)
		for (const { spot, yaw } of this.depots) this.add(spot, yaw, { r: 4.8, k: 0.42 }, b => buildings.warehouse(b))
		this.plantTrees()
		this.trails.forget()
		for (const d of this.decor) this.obstacles.add(d)
	}

	private lane(a: Point, b: Point, wide: number) {
		const lane = { a, b, wide }
		this.lanes.push(lane)
		const reach = wide + 1.7
		for (let i = Math.floor((Math.min(a.x, b.x) - reach) / PATCH); i <= Math.floor((Math.max(a.x, b.x) + reach) / PATCH); i++)
			for (let j = Math.floor((Math.min(a.z, b.z) - reach) / PATCH); j <= Math.floor((Math.max(a.z, b.z) + reach) / PATCH); j++) {
				const name = `${i},${j}`
				const list = this.laneMap.get(name)
				if (list) list.push(lane)
				else this.laneMap.set(name, [lane])
			}
	}

	/** Quanto è faticoso camminare in un punto: sui sentieri si va volentieri, in acqua e attraverso le case mai. */
	private footing(x: number, z: number) {
		const { y, inland, soil, sand } = this.surface(x, z)
		if (inland < 1.4) return { y, toil: 60 }
		const p = { x, z }
		if (this.solids.some(s => away(s, p) < s.r) || this.fields.some(f => inField(f, p))) return { y, toil: 45 }
		return { y, toil: soil > 0.4 ? 0.55 : 1 + sand * 0.4 + Math.max(0, y - 9) * 0.5 }
	}

	/** Ci si può fermare qui senza stare nell'acqua o addosso a qualcosa? */
	free({ x, z }: Point) {
		return this.passage(x, z).toil < 40
	}

	private passage(x: number, z: number) {
		const { y, inland, soil, sand } = this.surface(x, z)
		const p = { x, z }
		if (inland < 1.2) return { y, toil: 60 }
		if (this.obstacles.hit(x, z, ELBOWS + 0.1)) return { y, toil: 400 }
		// Nei campi e nel laghetto non si passa.
		if (this.fields.some(f => inField(f, p)) || this.pools.some(o => away(o, p) < 6.3)) return { y, toil: 60 }
		return { y, toil: soil > 0.4 ? 0.7 : 1 + sand * 0.4 + Math.max(0, y - 9) * 0.5 }
	}

	/** Scosta un punto da case, alberi e botteghe, finché attorno c'è `room` libero. */
	skirt(p: Point, room: number): Point {
		let { x, z } = p
		for (const s of this.solids) {
			const [dx, dz] = [x - s.x, z - s.z]
			const d = Math.hypot(dx, dz)
			if (d >= s.r + room || d < 0.01) continue
			x = s.x + (dx / d) * (s.r + room)
			z = s.z + (dz / d) * (s.r + room)
		}
		return { x, z }
	}

	private obstruct(quarter: Quarter) {
		const { work, site, yaw, annex, at, port, slip } = quarter
		const block = (p: Point, r: number) => this.solids.push({ x: p.x, z: p.z, r })
		for (const home of this.homes(quarter)) block(home, 2.9)
		block(at(6, 13), 2.4)
		if (port.shipyard) block(at(slip, SLIP_SIDE), 5.6)
		if (annex) block(annex.spot, 5)
		// Attorno alle forme della fonderia si gira: dentro c'è metallo rovente.
		if (annex?.good === 'ingot') block(facing(annex.spot, yaw, -2, 5), 3.2)
		if (work === 'craft' && port.turns?.to === 'ingot') block(facing(site, yaw, -2, 5), 3.2)
		if (work === 'craft') block(site, 4.4)
		else if (work === 'spring') block(site, 5.6)
		else if (work === 'lumber') block(site, 4.6)
		else if (work === 'mine') for (const side of [-6, 0, 6]) block(facing(site, yaw, side, -4.4), side ? 5 : 5.6)
		else if (work === 'lighthouse') {
			block(site, 3)
			block(at(...MILL_AT), 3)
		} else
			for (const [inland, side] of FIELDS) this.fields.push({ middle: at(inland, side), sin: Math.sin(port.dockHeading), cos: Math.cos(port.dockHeading) })
	}

	/** Le strade tra i porti, le più corte che li uniscono tutti, e i magazzini lungo la via. */
	private connect() {
		const gate = ({ at }: Quarter) => at(18.6, 1)
		const measure = (path: Point[]) => path.reduce((sum, p, i) => sum + (i ? away(p, path[i - 1]) : 0), 0)
		const joined = new Set(this.quarters.slice(0, 1))
		while (joined.size < this.quarters.length) {
			const [a, b] = [...joined].flatMap(a => this.quarters.filter(q => !joined.has(q)).map(b => [a, b])).reduce((m, n) => (away(gate(n[0]), gate(n[1])) < away(gate(m[0]), gate(m[1])) ? n : m))
			joined.add(b)
			const path = this.trails.path(gate(a), gate(b))
			// Se tra i due c'è il mare la strada non si fa.
			if (path.some(p => this.coast(p.x, p.z).inland < 1)) continue
			this.roads.push({ ends: [a, b], path })
			for (let i = 1; i < path.length; i++) this.lane(path[i - 1], path[i], 1.05)
			this.trails.forget()
		}
		for (const { ends, path } of [...this.roads].sort((a, b) => measure(a.path) - measure(b.path))) {
			if (measure(path) > SHARED || ends.some(q => q.depot)) continue
			const depot = this.depot(path.filter((_, i) => Math.abs(measure(path.slice(0, i + 1)) / measure(path) - 0.5) < 0.2))
			if (depot) for (const end of ends) end.depot = depot
		}
		for (const quarter of this.quarters) {
			if (quarter.depot) continue
			// Da solo: lungo la sua strada appena fuori dal paese, o comunque lì vicino.
			const nearby = this.roads.flatMap(({ ends, path }) => (ends.includes(quarter) ? path.filter(p => away(p, gate(quarter)) > 14 && away(p, gate(quarter)) < 34) : []))
			const around = [[20, 14], [20, -14], [27, 15], [27, -16], [38, 14], [38, -14], [11, 14], [11, -14]].map(([inland, side]) => quarter.at(inland, side))
			quarter.depot = this.depot(nearby) ?? this.depot(around)
			if (!quarter.depot) continue
			const path = this.trails.path(gate(quarter), quarter.depot.yard)
			for (let i = 1; i < path.length; i++) this.lane(path[i - 1], path[i], 0.9)
			this.trails.forget()
		}
	}

	/** Costruisce un magazzino accanto a uno di questi punti, dove il terreno è più libero e più piano. Null se non c'è posto. */
	private depot(points: Point[]): Depot | null {
		let best: (Depot & { score: number }) | null = null
		for (const p of points)
			for (let k = 0; k < 8; k++) {
				const a = (k / 8) * Math.PI * 2
				const spot = { x: p.x + Math.sin(a) * 8.5, z: p.z + Math.cos(a) * 8.5 }
				const { inland, y } = this.surface(spot.x, spot.z)
				if (inland < DEPOT_ROOM + 2 || y > 11) continue
				if (this.solids.some(s => away(s, spot) < s.r + DEPOT_ROOM + (s.r > 4 ? 3 : 0)) || this.fields.some(f => [0, 1, 2, 3, 4, 5].some(i => inField(f, { x: spot.x + Math.sin(i) * DEPOT_ROOM, z: spot.z + Math.cos(i) * DEPOT_ROOM })))) continue
				if (this.lanes.some(lane => toLane(lane, spot) < lane.wide + 4)) continue
				const yaw = showing(a + Math.PI)
				// Meglio in piano, e con la porta proprio verso la strada.
				const turned = Math.abs(Math.atan2(Math.sin(yaw - a - Math.PI), Math.cos(yaw - a - Math.PI)))
				const score = this.steep(spot.x, spot.z, y) * 6 + turned * 2 + Math.abs(y - this.ground(p))
				if (!best || score < best.score) best = { spot, yaw, yard: facing(spot, yaw, 0, 6.2), score }
			}
		if (!best) return null
		const { spot, yaw, yard } = best
		const depot = { spot, yaw, yard }
		this.flats.push({ ...spot, r: DEPOT_ROOM + 1, site: true, port: null, y: this.ground(spot) })
		this.solids.push({ ...spot, r: 5.3 })
		this.depots.push(depot)
		const nearest = points.reduce((a, b) => (away(b, yard) < away(a, yard) ? b : a))
		this.lane(yard, nearest, 1.3)
		this.lane(spot, yard, 2.8)
		this.trails.forget()
		return depot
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
		return { port, work, at, site, yaw: showing(port.dockHeading), slip: 5, annex: null, depot: null }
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
		this.lane(at(3, 0.3), at(13, 1), 1.5)
		this.lane(at(13, 1), end, 1.4)
		if (field) {
			this.lane(at(24, 1), at(27, -4), 1)
			this.lane(at(27, -4), at(37, -4), 0.9)
		} else if (work !== 'lighthouse' && work !== 'spring') {
			this.lane(site, at(25, 2), 5)
			this.lane(site, facing(site, quarter.yaw, 0, 6), 5)
		}
		if (annex) {
			// Dal lato della strada, passando davanti ai campi e non in mezzo.
			const door = at(annex.inland - 6, annex.side)
			const bend = at(21, Math.sign(annex.side) * 13)
			this.lane(at(18.6, 1), bend, 0.9)
			this.lane(bend, door, 0.9)
			this.lane(door, annex.spot, 2)
			this.lane(annex.spot, facing(annex.spot, quarter.yaw, 0, 5), 3.4)
		}
		for (const { inland, side } of this.homes(quarter)) this.lane(at(inland, side - Math.sign(side) * 1.6), at(inland - 0.6, 0.8), 0.65)
	}

	/** Dove passa la costa vera: quanto si è dentro la terra, negativo in mare, e quanto è di roccia. */
	coast(x: number, z: number, shore = shoreDistance(this.only, { x, z })) {
		return { inland: this.inlandAt(x, z, shore), cliff: this.cliffAt({ x, z }) }
	}

	private inlandAt(x: number, z: number, shore: number) {
		return -shore + (noise(x * 0.16, z * 0.16) - 0.5) * 5 + (noise(x * 0.6 + 9, z * 0.6) - 0.5) * 0.9 - 0.5
	}

	private cliffAt(p: Point) {
		// Vicino ai moli la costa è sempre di sabbia.
		let harbour = Infinity
		for (const { port } of this.quarters) harbour = Math.min(harbour, away(port.dock, p))
		return smooth(0, 0.09, noise(p.x * 0.034 + 80, p.z * 0.034) - 1 + CLIFFS[this.island.biome]) * smooth(24, 34, harbour)
	}

	/** L'ultimo punto guardato da `relief`. La quota si chiede centinaia di volte a fotogramma: un oggetto nuovo ogni volta sarebbe tutta memoria da buttare. */
	private readonly here = { inland: 0, cliff: 0, wide: 0 }

	/** Quota di un punto del mondo. In `here` lascia quanto è dentro la costa, quanta roccia c'è e quanto è larga la spiaggia. */
	private relief(p: Point) {
		const { here } = this
		const { x, z } = p
		const shore = shoreDistance(this.only, p)
		if (shore > 6) {
			here.inland = DRY.inland
			return DRY.y
		}
		const { biome } = this.island
		const inland = (here.inland = this.inlandAt(x, z, shore))
		const cliff = (here.cliff = this.cliffAt(p))
		if (inland < 0) return Math.max(-2, inland * mix(0.42, 1.5, cliff))

		const wide = (here.wide = BEACH * mix(0.75 + noise(x * 0.05, z * 0.05 + 30) * 0.8, 0.25, cliff))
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
		for (const flat of this.flats) if (flat.y === undefined) calm = Math.min(calm, 0.1 + 0.9 * smooth(0, 1, (away(flat, p) - flat.r * 0.8) / FOOTHILLS[biome]))
		let y = beach + step * calm + rise * HEIGHT[biome] * (0.2 + hills * 0.95) * calm
		let level = 0
		for (const flat of this.flats) {
			const d = away(flat, p)
			if (d >= flat.r + 12) continue
			const t = Math.max(0, (d - flat.r) / 12)
			level = Math.max(level, 1 - t)
			let lawn = flat.y ?? 0
			if (flat.port) {
				// Il paese sale appena, dal molo verso l'interno.
				const { dock, dockHeading } = flat.port
				const back = (dock.x - x) * Math.sin(dockHeading) + (dock.z - z) * Math.cos(dockHeading) - 9
				lawn = 1.5 + 0.045 * Math.max(0, back - 8)
			}
			y = mix(Math.min(lawn, beach + 0.9 * smooth(0.5, 6, inland)), y, t * t * (3 - 2 * t))
		}
		// Dove la roccia affiora il profilo si spezza.
		const crag = Math.max(cliff * smooth(0.2, 1.5, inland), smooth(8, 13, y)) * (1 - level)
		if (crag > 0) y += crag * ((Math.abs(noise(x * 0.42, z * 0.42) * 2 - 1) - 0.4) * 1.7 + (noise(x * 1.1, z * 1.1) - 0.5) * 0.7)

		for (const pool of this.pools) {
			const d = away(pool, p)
			if (d < POOL + 4.5) y = mix(pool.y, y, smooth(POOL, POOL + 4.5, d))
		}
		for (const base of this.bases)
			if (Math.abs(base.x - x) < 6 && Math.abs(base.z - z) < 6) y = Math.max(y, Math.min(base.y - Math.max(0, away(base, p) - 3) * 0.4, inland * 0.45))
		// Sotto il pontile la spiaggia resta più bassa delle assi, e ci arriva proprio dove si sale.
		for (const { port } of this.quarters) {
			const dx = port.dock.x - x
			const dz = port.dock.z - z
			if (Math.abs(dx) > 24 || Math.abs(dz) > 24) continue
			const sin = Math.sin(port.dockHeading)
			const cos = Math.cos(port.dockHeading)
			const back = dx * sin + dz * cos - 9 - LANDING
			const aside = Math.max(0, Math.abs(dx * cos - dz * sin) - buildings.PIER.half - 0.5)
			if (back < 5 && aside < 3) y = Math.min(y, DECK - 0.5 + 0.42 * smooth(-0.9, 0.7, back) + Math.max(0, back - 0.7) * 0.2 + aside * 0.45)
		}

		return y
	}

	/** Il terreno in un punto del mondo. */
	surface(x: number, z: number): Surface {
		const p = { x, z }
		const y = this.relief(p)
		const { inland, cliff, wide } = this.here
		if (inland === DRY.inland) return DRY
		if (inland < 0) return { y, sand: 1 - cliff, soil: 0, cliff, inland }
		let soil = 0
		for (const lane of this.laneMap.get(`${Math.floor(x / PATCH)},${Math.floor(z / PATCH)}`) ?? []) {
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
	ground(p: Point) {
		return this.relief(p)
	}

	/** Quanto è ripido, da 0 in piano. */
	private steep(x: number, z: number, y: number) {
		return Math.hypot(this.surface(x + 0.8, z).y - y, this.surface(x, z + 0.8).y - y) / 0.8
	}

	/** Ciò che nasce dentro un riquadro, più quello che lo sfiora se `reach` è maggiore di zero. */
	*decorIn(x0: number, z0: number, x1: number, z1: number, reach = 0) {
		for (const d of this.decor) if (d.x >= x0 - reach && d.x < x1 + reach && d.z >= z0 - reach && d.z < z1 + reach) yield d
	}

	/** Ciò che di notte ferma la luce delle lampade: le case e gli alberi. */
	get blockers() {
		return (this.shady ??= [
			...this.quarters.flatMap(q => this.homes(q)).map(({ x, z }) => ({ x, z, floor: this.ground({ x, z }), r: 1.7, high: 3 })),
			...this.decor.filter(d => !d.small && typeof d.trunk === 'number' && d.trunk < 1).map(({ x, y, z, shade }) => ({ x, z, floor: y, r: Math.max(0.3, Math.min(1, shade.r * 0.45)), high: 4 })),
		])
	}
	private shady?: Blocker[]

	/** Mette qualcosa sul terreno. `draw` disegna attorno all'origine, già girato di `yaw`. */
	private add(at: Point, yaw: number, shade: Decor['shade'], draw: Decor['draw'], { dry = 0.35, small = false, trunk = undefined as number | undefined, fenced = false } = {}) {
		const y = this.ground(at)
		if (y >= dry) this.decor.push({ ...at, y, shade, small, trunk, fenced, draw: (b, detailed) => b.at(at.x, y, at.z, yaw, () => draw(b, detailed)) })
	}

	private plantTrees() {
		const { center, radius, biome } = this.island
		const homes = this.quarters.flatMap(q => this.homes(q))
		const busy = (p: Point) =>
			this.flats.some(f => f.site && away(p, f) < f.r + 2) ||
			// Davanti alle botteghe niente chiome: devono vedersi.
			this.quarters.some(({ annex, site }) => [annex?.spot, site].some(spot => spot && away(p, facing(spot, VIEWER, 0, 9)) < 7.5)) ||
			this.depots.some(({ spot }) => away(p, facing(spot, VIEWER, 0, 8)) < 7) ||
			homes.some(h => away(p, h) < 4.4) ||
			this.lanes.some(lane => toLane(lane, p) < lane.wide + 1.2) ||
			this.quarters.some(({ at, port, slip }) => away(p, port.dock) < 18 || away(p, at(6, 13)) < 4 || (port.shipyard && away(p, at(slip, SLIP_SIDE)) < 8))
		const stumps = this.quarters.flatMap(q => this.stumps(q))
		const trees: Point[] = []
		const shrubs: Decor[] = []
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
				if (busy(p) || stumps.some(o => away(o, p) < 1.7)) continue
				const { x, z } = p
				const s = this.surface(x, z)
				if (s.y < 0.7 || s.y > 11.5) continue
				const slope = this.steep(x, z, s.y)
				const seed = hash(cx, cz, 3)
				const put = (r: number, k: number, small: boolean, trunk: number, draw: (b: Builder, detailed: boolean) => void, simple: (b: Builder) => void) => (small ? shrubs : this.decor).push({ x, z, y: s.y, shade: { r, k }, small, trunk, draw, simple })
				if (luck < tree && slope < 0.75) {
					const coast = s.inland < 9
					const kind = coast || (biome === 'farm' && seed < 0.35) || (biome === 'rock' && seed < 0.6) ? 'palm' : biome === 'mountain' || (biome === 'forest' && noise(cx * 0.07, cz * 0.07) > 0.5) ? 'pine' : 'broad'
					put(kind === 'palm' ? 1.5 : 2.3, kind === 'palm' ? 0.3 : 0.5, false, kind === 'pine' ? 0.8 : 0.34, (b, detailed) => flora.tree(b, kind, x, s.y, z, seed, detailed), b => flora.tree(b, kind, x, s.y, z, seed, true, true))
					this.solids.push({ x, z, r: 0.9 })
					trees.push(p)
				} else if (luck >= tree && luck < shrub && slope < 0.8 && s.sand < 0.4) put(0.9, 0.4, true, 0.75, b => flora.bush(b, x, s.y, z, seed), b => flora.simpleBush(b, x, s.y, z, seed))
				else if (luck >= shrub) {
					const crag = 0.55 + seed * 0.65
					shrubs.push({ x, z, y: s.y, shade: { r: crag * 1.3, k: 0.25 }, small: true, trunk: crag * 1.15, crag, draw: () => {} })
				}
			}
		// I cespugli e i massi stanno per conto loro: mai infilati in un tronco o uno nell'altro, né davanti a una porta.
		for (const shrub of shrubs) {
			if (trees.some(o => away(o, shrub) < 1.7) || homes.some(h => away(h, shrub) < 5.6)) continue
			this.decor.push(shrub)
			trees.push(shrub)
		}
	}

	/** Molo, case, torre con la bandiera e gli edifici del mestiere. */
	private settle(quarter: Quarter) {
		const { port, at } = quarter
		const heading = port.dockHeading
		const start = at(LANDING, 0)
		this.decor.push({
			...start, y: 0, shade: { r: 0, k: 0 }, small: false, trunk: null,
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

	/** Il rettangolo più largo di un campo dove la terra è tutta buona, recinzione compresa. Si accorcia dal lato che ne ha di meno. */
	private arable(good: (x: number, z: number) => boolean) {
		const { x, z } = flora.FIELD
		const area: flora.Area = { x0: -x, x1: x, z0: -z, z1: z }
		const bad = (x0: number, x1: number, z0: number, z1: number) => {
			let count = 0
			for (let i = 0; i <= 6; i++) for (let j = 0; j <= 6; j++) if (!good(x0 + ((x1 - x0) * i) / 6, z0 + ((z1 - z0) * j) / 6)) count++
			return count
		}
		const { FURROW } = flora
		while (area.x1 - area.x0 > 1 && area.z1 - area.z0 > FURROW) {
			const [a, b, c, d] = [area.x0 - 0.9, area.x1 + 0.9, area.z0 - 0.9, area.z1 + 1.6]
			if (!bad(a, b, c, d)) break
			// Quanta terra cattiva c'è lungo ogni lato: si toglie dal peggiore.
			const sides = [bad(a, a + 1.6, c, d), bad(b - 1.6, b, c, d), bad(a, b, c, c + 1.6), bad(a, b, d - 1.6, d)]
			const worst = sides.indexOf(Math.max(...sides))
			if (worst === 0) area.x0 += 0.5
			else if (worst === 1) area.x1 -= 0.5
			else if (worst === 2) area.z0 += FURROW
			else area.z1 -= FURROW
		}
		return area
	}

	/** I ceppi attorno a una falegnameria: mai su un sentiero, contro una casa o nell'acqua. */
	stumps({ work, site }: Pick<Quarter, 'work' | 'site'>): Point[] {
		if (work !== 'lumber') return []
		const homes = this.quarters.flatMap(q => this.homes(q))
		return Array.from({ length: 16 }, (_, i) => facing(site, i * 2.4, 0, 9 + hash(i, 3) * 6)).filter(
			p => this.ground(p) > 0.8 && !this.lanes.some(lane => toLane(lane, p) < lane.wide + 0.8) && !homes.some(h => away(p, h) < 4) && !this.depots.some(({ spot }) => away(p, spot) < 5.5) && !this.pools.some(o => away(o, p) < 7.5),
		)
	}

	/** I campi di un porto agricolo. `lift` è la quota del terreno rispetto al centro. */
	plots({ port, work, at }: Pick<Quarter, 'port' | 'work' | 'at'>) {
		if (!isField(work)) return []
		const [sin, cos] = [Math.sin(port.dockHeading), Math.cos(port.dockHeading)]
		// Né contro le case: chi miete deve poterci girare attorno.
		const homes = this.quarters.flatMap(q => this.homes(q))
		return FIELDS.map(([inland, side]) => {
			const middle = at(inland, side)
			const base = this.ground(middle)
			// Dove c'è già il campo di un altro porto non si semina.
			const taken = this.fields.slice(0, this.fields.findIndex(f => away(f.middle, middle) < 0.01))
			const lift = (x: number, z: number) => {
				const p = { x: middle.x + x * cos + z * sin, z: middle.z + z * cos - x * sin }
				return taken.some(f => inField(f, p)) ? Infinity : this.ground(p) - base
			}
			const area = this.arable((x, z) => {
				const p = { x: middle.x + x * cos + z * sin, z: middle.z + z * cos - x * sin }
				return this.coast(p.x, p.z).inland > SEASIDE && !homes.some(h => away(h, p) < 3.1) && !taken.some(f => inField(f, p))
			})
			return { kind: work, middle, base, yaw: port.dockHeading, seed: hash(inland, side), lift, area }
		}).filter(({ area: { x0, x1, z0, z1 } }) => x1 - x0 > 4 && z1 - z0 > flora.FURROW * 3)
	}

	private build({ port, work, site, at, yaw }: Quarter) {
		const heading = port.dockHeading
		if (isField(work)) {
			for (const { middle, lift, area } of this.plots({ port, work, at })) {
				this.add(middle, heading, { r: 6.5, k: 0.1 }, (b, detailed) => {
					flora.field(b, work, lift, area, detailed)
					if (!detailed) return
					const { x0, x1, z0, z1 } = area
					const corner = (cx: number, cz: number): [number, number, number] => [cx, lift(cx, cz), cz]
					const edge = [corner(x0 - 0.8, z1 + 0.6), corner(x0 - 0.8, z0 - 0.6), corner(x1 + 0.8, z0 - 0.6), corner(x1 + 0.8, z1 + 0.6)]
					const middleOf = (i: number) => lift((edge[i][0] + edge[i + 1][0]) / 2, (edge[i][2] + edge[i + 1][2]) / 2)
					for (let i = 0; i < 3; i++) if (Math.max(...[edge[i][1], edge[i + 1][1], middleOf(i)].map(Math.abs)) < 0.9) buildings.fence(b, edge[i], edge[i + 1])
				}, { fenced: true })
			}
		}
		if (work === 'craft') {
			const good = port.turns?.to ?? 'cannon'
			this.add(site, yaw, { r: 5.6, k: 0.45 }, b => buildings.CRAFTS[good]?.draw(b))
			if (good === 'rum') this.add(facing(site, yaw, 7.5, 5), yaw, { r: 2, k: 0.3 }, b => buildings.barrels(b))
		}
		if (work === 'lumber') {
			this.add(site, yaw, { r: 5, k: 0.3 }, b => buildings.lumberyard(b))
			for (const [i, p] of this.stumps({ work, site }).entries()) this.add(p, 0, { r: 0.7, k: 0.3 }, b => flora.stump(b, 0, 0, 0, hash(i, 8)), { small: true, trunk: 0.5 })
		}
		if (work === 'spring') this.add(site, yaw, { r: 6, k: 0.12 }, b => buildings.spring(b))
		if (work === 'mine') this.add(site, yaw, { r: 7, k: 0.45 }, b => buildings.mine(b, port.makes?.good === 'nugget'))
		if (work === 'lighthouse') {
			this.add(site, heading, { r: 3.6, k: 0.5 }, b => buildings.lighthouse(b))
			this.add(at(...MILL_AT), DOWNWIND, { r: 3.4, k: 0.5 }, b => buildings.mill(b))
		}
	}
}
