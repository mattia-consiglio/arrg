import * as THREE from 'three'
import type { GoodId, Point } from '../sim/types'
import { crowdOf, type Body, type Crowd, type Disc } from './crowd'
import { drawBeast, drawPerson, loadOf, lookOf, type Beast, type Cast, type Load, type Look, type Part, type Pose } from './figures'
import type { Quarter, Terrain } from './terrain'
import { Course, soften } from './trails'
import { hash } from './voxel'

const SPEED = 1.9
/** Quanto si tiene la destra, e quanto è larga la curva per tornare indietro. */
const LANE = 0.75
const BEND = 2
/** Distanza dall'animale all'asse delle ruote, e raggio delle ruote. */
const SHAFT = 2.45
const WHEEL = 0.56
/** Aria tra il centro del carretto e una casa: metà carro, più un po'. */
const ROOM = 0.7
/** Spazio da lasciare al carretto davanti. */
const GAP = 8
/** Una strada più lunga di così ha due carretti; più corta di `SHORT` non ne ha bisogno. */
const LONG = 90
const SHORT = 24
/** Quanto può stare lontano dalla strada un magazzino perché il carretto parta da lì. */
const ASIDE = 12
/** Secondi per scendere o salire, e per ogni pezzo caricato o scaricato. */
const HOP = 1.1
const HEAVE = 1.5
const COATS = { donkey: [0x8f857b, 0x7a6a5c, 0xa89a88], horse: [0x7a4a2c, 0x5a3a28, 0xb58a5a, 0xd8cbb8] }

/** Quanto posto occupa: distanza dalla bestia e mezza larghezza di ogni pezzo. */
const TRAIN: [number, number][] = [[-1.1, 0.35], [-0.35, 0.45], [0.45, 0.45], [1.4, 0.6], [2, 0.8], [2.9, 0.8]]

const goodOf = ({ port }: Quarter): GoodId => port.makes?.good ?? port.turns?.to ?? 'food'

/** Il fondo del cassone sopra l'asse. */
const FLOOR = 0.22
/** Ciò che si corica nel cassone, tre pezzi sotto e due sopra nel mezzo: quanto distano tra loro, quanto sono spessi sotto il centro e quanto sale la seconda fila. */
const LAID: Partial<Record<Part, [number, number, number]>> = { log: [0.36, 0.115, 0.22], planks: [0.36, 0.11, 0.25], sheaf: [0.34, 0.15, 0.2], canes: [0.36, 0.16, 0.28], bolts: [0.37, 0.15, 0.31], gunbarrel: [0.36, 0.12, 0.23] }
/** Dove sta ogni pezzo sul carretto, rispetto all'asse. Nessuno tocca i vicini, le sponde o il sedile. */
export function stowed({ part, color, basket }: Load): { part: Part; color: number; basket: boolean; tilt: number; at: [number, number, number] }[] {
	const laid = LAID[part]
	const spots: [number, number, number][] = basket
		? // Le ceste sono larghe: stanno sfalsate, una di qua e una di là.
			[[-0.225, FLOOR + 0.065, -0.62], [0.225, FLOOR + 0.065, -0.06], [-0.225, FLOOR + 0.065, 0.5]]
		: part === 'keg'
			? [[-0.225, FLOOR + 0.22, -0.66], [0.225, FLOOR + 0.22, -0.66], [-0.225, FLOOR + 0.22, 0.0], [0.225, FLOOR + 0.22, 0.0], [0, FLOOR + 0.615, -0.33]]
			: part === 'sack'
				? [[-0.27, FLOOR + 0.145, -0.58], [0.27, FLOOR + 0.145, -0.58], [-0.27, FLOOR + 0.145, 0.32], [0.27, FLOOR + 0.145, 0.32], [0, FLOOR + 0.41, -0.2]]
				: laid
					? [[-laid[0], FLOOR + laid[1], 0], [0, FLOOR + laid[1], 0], [laid[0], FLOOR + laid[1], 0], [-laid[0] / 2, FLOOR + laid[1] + laid[2], -0.06], [laid[0] / 2, FLOOR + laid[1] + laid[2], -0.06]]
					: [[-0.285, FLOOR + 0.215, -0.72], [0.285, FLOOR + 0.215, -0.72], [-0.285, FLOOR + 0.215, -0.2], [0.285, FLOOR + 0.215, -0.2], [0, FLOOR + 0.215, 0.34]]
	// Covoni e canne si coricano, il resto va com'è.
	return spots.map(at => ({ part, color, basket: !!basket, tilt: part === 'sheaf' || part === 'canes' ? -Math.PI / 2 : 0, at }))
}

/** Il giro di un carretto: va tenendo la destra, si gira in fondo con una curva larga e torna. */
function circuit(terrain: Terrain, path: Point[]) {
	const line = new Course(path)
	const [from, to] = [BEND * 1.6, line.long - BEND * 1.6]
	const lane = (s: number, back: boolean) => {
		const { x, z, heading } = line.at(s)
		const side = back ? -LANE : LANE
		return terrain.skirt({ x: x - Math.cos(heading) * side, z: z + Math.sin(heading) * side }, ROOM)
	}
	const steps = Math.max(2, Math.round((to - from) / 1.6))
	const there = Array.from({ length: steps + 1 }, (_, i) => lane(from + ((to - from) * i) / steps, false))
	const home = Array.from({ length: steps + 1 }, (_, i) => lane(to - ((to - from) * i) / steps, true))
	/** La curva in fondo, a goccia: si allarga a destra e rientra da sinistra. */
	const turn = (s: number, way: number) => {
		const { x, z, heading } = line.at(s)
		const [sin, cos] = [Math.sin(heading) * way, Math.cos(heading) * way]
		return [[1.2, 1.3], [2.6, 2], [4.2, 1.3], [4.8, 0], [4.2, -1.3], [2.6, -2], [1.2, -1.3]].map(([ahead, right]) => ({
			x: x + (sin * ahead * 0.8 - cos * right) * (BEND / 2), z: z + (cos * ahead * 0.8 + sin * right) * (BEND / 2),
		}))
	}
	const loop = [...there, ...turn(to, 1), ...home, ...turn(from, -1)]
	const course = new Course(soften([...loop, loop[0]]))
	const far = new Course(there).long
	// Ci si ferma dove finisce la strada, prima della curva.
	return { course, stops: [far - 0.5, far + (course.long - 2 * far) / 2 + far - 0.5] }
}

/** Una sosta: da quanti secondi, cosa si scarica e cosa si carica. */
interface Halt {
	spent: number
	from: Load
	to: Load
}

/** Un carretto tirato da un asino o da un cavallo, che fa la spola tra due porti. */
export class Wagon implements Body {
	x = 0
	z = 0
	private walked = 0
	private gait = 0
	private rolled = 0
	private halted: Halt | null = null
	/** Da 0 seduto a guidare a 1 in piedi accanto al carro. */
	private down = 0
	private load: Load
	private count: number
	hidden = false
	seen = -Infinity
	stuck = 0
	readonly push = 0
	/** Il muso, il corpo, le stanghe, il carro e chi è sceso. */
	readonly discs: Disc[] = [...TRAIN.map(([, core]) => ({ x: 0, z: 0, r: core + 0.05, core })), { x: 0, z: 0, r: 0, core: 0 }]
	private readonly crowd: Crowd
	private readonly beast: Beast
	private readonly look: Look
	private readonly driver = { x: 0, y: 0, z: 0, heading: 0, march: null, gesture: 'drive', beat: 0, load: null } as Pose & Point & { y: number }
	private readonly frame = new THREE.Matrix4()
	private readonly piece = new THREE.Matrix4()
	private readonly tilt = new THREE.Euler()

	constructor(private readonly terrain: Terrain, private readonly ends: [Quarter, Quarter], private readonly course: Course, private readonly stops: number[], private at: number, seed: number) {
		const horse = hash(seed, 1) < 0.45
		const coats = COATS[horse ? 'horse' : 'donkey']
		this.beast = { horse, coat: coats[Math.floor(hash(seed, 2) * coats.length)], size: horse ? 1.14 : 0.96 }
		this.look = lookOf(seed, 'rough')
		this.load = loadOf(goodOf(ends[at < stops[0] ? 0 : 1]))
		this.count = stowed(this.load).length
		Object.assign(this, this.spot(0))
		this.crowd = crowdOf(terrain)
		this.crowd.join(this)
		this.trace()
	}

	private trace() {
		TRAIN.forEach(([behind], i) => Object.assign(this.discs[i], this.spot(behind * this.beast.size)))
	}

	/** La strada davanti è libera? Se c'è qualcuno la bestia si ferma e aspetta. */
	private open(far: number) {
		return TRAIN.slice(0, 2).every(([behind], i) => this.crowd.free(this, this.discs[i], this.spot(behind * this.beast.size - far)))
	}

	private spot(behind: number) {
		const { x, z } = this.course.at((this.at - behind + this.course.long) % this.course.long)
		return { x, z }
	}

	update(time: number, dt: number, rest: boolean, others: Wagon[], cast: Cast) {
		// Tra porti di bandiere diverse non si commercia.
		const [a, b] = this.ends
		const closed = rest || a.port.owner !== b.port.owner
		let speed = 0
		this.crowd.mark(time, [this])
		if (this.halted === null) {
			const { long } = this.course
			const ahead = others.some(o => o !== this && o.course === this.course && (o.at - this.at + long) % long < GAP)
			const gap = (s: number) => (s - this.at + long) % long || long
			const next = gap(this.stops[0]) < gap(this.stops[1]) ? 0 : 1
			const stop = gap(this.stops[next])
			if (!ahead) speed = SPEED * Math.min(1, 0.25 + stop / 3)
			if (this.open(dt * speed)) this.stuck = 0
			else {
				speed = 0
				this.stuck += dt
			}
			if (speed && stop <= dt * speed + 1e-3) {
				this.at = this.stops[next]
				this.halted = { spent: 0, from: this.load, to: loadOf(goodOf(this.ends[1 - next])) }
			} else this.at = (this.at + dt * speed) % long
		} else this.halted = this.serve(this.halted, dt, closed)
		this.trace()
		this.walked += dt * speed
		this.rolled += (dt * speed) / WHEEL
		this.gait += (speed / SPEED - this.gait) * Math.min(1, dt * 5)
		this.draw(time, dt, cast)
	}

	/** Alla fermata: si scende, si scarica un pezzo per volta, si carica la merce del posto e si risale. Di notte si resta lì. */
	private serve({ spent, from, to }: Halt, dt: number, closed: boolean): Halt | null {
		const [out, into] = [from, to].map(load => stowed(load).length)
		const unloaded = HOP + out * HEAVE
		const loaded = unloaded + into * HEAVE
		spent += dt
		const empty = spent >= unloaded
		this.load = empty ? to : from
		this.count = empty ? Math.min(into, Math.floor((spent - unloaded) / HEAVE)) : Math.min(out, out - Math.floor((spent - HOP) / HEAVE))
		this.down = Math.min(1, spent / HOP) * (1 - Math.max(0, Math.min(1, (spent - loaded) / HOP)))
		return spent > loaded + HOP && !closed ? null : { spent, from, to }
	}

	private draw(time: number, dt: number, cast: Cast) {
		const { terrain, frame, piece, tilt, beast, driver } = this
		const head = this.spot(0)
		const axle = this.spot(SHAFT * beast.size)
		Object.assign(this, head)
		const [dx, dz] = [head.x - axle.x, head.z - axle.z]
		const heading = Math.atan2(dx, dz)
		const [front, back] = [terrain.ground(head), terrain.ground(axle)]
		const long = Math.hypot(dx, dz) || 1
		const pitch = -Math.atan2(front - back, long)
		const nose = this.spot(-0.8)
		drawBeast(cast, beast, { ...head, y: front }, Math.atan2(nose.x - axle.x, nose.z - axle.z), pitch, this.walked, this.gait, time)

		frame.makeRotationFromEuler(tilt.set(pitch, heading, 0, 'YXZ')).setPosition(axle.x, back + WHEEL + Math.abs(Math.sin(this.walked * 1.7)) * 0.015 * this.gait, axle.z)
		cast.put('wagon', frame)
		for (const s of [-1, 1]) cast.put('wheel', piece.makeRotationX(this.rolled).setPosition(s * 0.76, 0, 0).premultiply(frame))
		for (const { part, color, basket, tilt: lie, at } of stowed(this.load).slice(0, this.count)) {
			piece.makeRotationX(lie).setPosition(...at).premultiply(frame)
			if (basket) cast.put('basket', piece)
			cast.put(part, piece, color)
		}

		// Chi guida sta seduto davanti; alla fermata scende di lato e fa i carichi, poi risale.
		const { down } = this
		const [seat, floor] = [new THREE.Vector3(0, 0.3, 0.72).applyMatrix4(frame), new THREE.Vector3(1.75, 0, -0.35).applyMatrix4(frame)]
		floor.y = terrain.ground(floor)
		const rise = Math.sin(Math.PI * down) * 0.5
		seat.lerp(floor, down)
		Object.assign(this.discs[TRAIN.length], { x: seat.x, z: seat.z, r: down > 0.3 ? 0.4 : 0, core: down > 0.3 ? 0.36 : 0 })
		Object.assign(driver, { x: seat.x, y: seat.y + rise, z: seat.z })
		driver.heading = heading - (Math.PI / 2) * down
		driver.gesture = down > 0.5 ? 'lift' : 'drive'
		driver.beat = down === 1 ? driver.beat + dt / HEAVE : 0
		drawPerson(cast, this.look, driver)
	}
}

/** I carretti di un'isola: uno o due per ogni strada tra due porti, o tra il paese e un magazzino lontano. */
export function wagonsOf(terrain: Terrain): Wagon[] {
	const gate = ({ at }: Quarter) => at(18.6, 1)
	/** Dalla porta di un magazzino all'altra, restando sulla strada. Se uno è lontano dalla via si va da un paese all'altro. */
	const between = (path: Point[], a: Point, b: Point) => {
		const nearest = (p: Point) => path.reduce((best, q, i) => (Math.hypot(q.x - p.x, q.z - p.z) < Math.hypot(path[best].x - p.x, path[best].z - p.z) ? i : best), 0)
		const [i, j] = [nearest(a), nearest(b)]
		const far = (p: Point, i: number) => Math.hypot(path[i].x - p.x, path[i].z - p.z) > ASIDE
		if (i >= j || far(a, i) || far(b, j)) return path
		return [a, ...path.slice(i + 1, j), b]
	}
	const trips: { ends: [Quarter, Quarter]; path: Point[] }[] = terrain.roads.map(({ ends, path }) => {
		const [a, b] = ends
		return { ends, path: !a.depot || !b.depot || a.depot === b.depot ? path : between(path, a.depot.yard, b.depot.yard) }
	})
	for (const quarter of terrain.quarters) if (quarter.depot && !terrain.roads.some(r => r.ends.includes(quarter))) trips.push({ ends: [quarter, quarter], path: terrain.trails.path(gate(quarter), quarter.depot.yard) })
	return trips.flatMap(({ ends, path }, i) => {
		if (new Course(path).long < SHORT) return []
		const { course, stops } = circuit(terrain, path)
		const seed = ends[0].port.id * 13 + i
		return Array.from({ length: course.long / 2 > LONG ? 2 : 1 }, (_, k) => new Wagon(terrain, ends, course, stops, ((0.2 + k * 0.5) * course.long) % course.long, seed + k * 7))
	})
}
