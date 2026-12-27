import * as THREE from 'three'
import { isStepWorking, isWorking } from '../sim/production'
import type { GoodId, Point } from '../sim/types'
import { cart, casting, climb, CRAFTS, hearth, LAMP_HEIGHT, MILL, millArms, MOLDS, ore, pour, RAILS } from './buildings'
import { Builder } from './builder'
import type { IslandMaterials } from './islandSkin'
import { LAMPLIGHT, type Lights } from './lights'
import { GLOW_ORDER } from './night'
import type { Particles } from './particles'
import { smooth, type P } from './sculpt'
import { DECK, facing, MILL_AT, SLIP_SIDE, type Quarter, type Terrain, type Work } from './terrain'
import { hash } from './voxel'
import { DOWNWIND } from './wind'

const MAX = 260
const MAX_GULLS = 40
const MAX_SHOPS = 12
/** Oltre questa distanza dalla visuale un porto non si anima. */
const NEAR = 110
const WALK = 2.6
/** Altezza del terreno da cui in su si cammina all'asciutto. */
const DRY = 0.6
const SHIRTS = [0xb5503c, 0x4a7098, 0xcfa95a, 0x627f52, 0x8c6480, 0xe6dcc6]
const TROUSERS = [0x54443a, 0x6b5a45, 0x3f4552]
/** Da dove partono le gambe e le braccia. */
const HIP = 0.86
const SHOULDER = 1.36
const LOAD: Partial<Record<GoodId, number>> = { food: 0xe0b440, water: 0x4aa7c4, rum: 0x8a4424, cane: 0x7fae45, wood: 0xb98550, iron: 0x8d9aa6, grain: 0xe0b440, flour: 0xf3ead6, biscuit: 0xd79a4e, plank: 0xc99a5c, ingot: 0xc4cdd4, cannon: 0x3a3d44, ration: 0xb5763f, cotton: 0xf6f3ea, cloth: 0xe6dcc6, nugget: 0xe0b040, bullion: 0xf5c840, jewel: 0xc23a5a }

/** Il fascio del faro: quanto arriva lontano, quanto si allarga e quanto scende verso il mare. */
const BEAM = { long: 72, from: 1.1, to: 11, drop: 15 }
const BEAMLIGHT = new THREE.Color().setRGB(1, 0.86, 0.55, THREE.LinearSRGBColorSpace)

/**
 * Un raggio pieno di luce. È un quadrato solo, steso lungo il fascio e girato verso chi guarda:
 * in ogni punto conta quanta aria illuminata si attraversa, tanta al centro e niente ai lati.
 */
const beamMaterial = () =>
	new THREE.ShaderMaterial({
		name: 'faro',
		uniforms: { uPower: { value: 0 }, uTime: { value: 0 } },
		vertexShader: `
		varying vec2 vAt;
		varying float vToward;
		void main() {
			vec4 lamp = modelViewMatrix * vec4(0.0, 0.0, 0.0, 1.0);
			vec4 end = modelViewMatrix * vec4(0.0, ${(-BEAM.drop).toFixed(1)}, ${BEAM.long.toFixed(1)}, 1.0);
			vec3 along = end.xyz - lamp.xyz;
			vToward = normalize(along).z;
			vec2 side = normalize(vec2(-along.y, along.x));
			float t = position.y;
			vAt = vec2(position.x, t);
			vec4 at = mix(lamp, end, t);
			at.xy += side * position.x * mix(${BEAM.from.toFixed(1)}, ${BEAM.to.toFixed(1)}, t);
			gl_Position = projectionMatrix * at;
		}`,
		fragmentShader: `
		uniform float uPower, uTime;
		varying vec2 vAt;
		varying float vToward;
		void main() {
			float t = vAt.y;
			float round = max(0.0, 1.0 - vAt.x * vAt.x);
			// Un cuore più vivo dentro una luce larga che si perde piano.
			float body = round * round * 0.75 + exp(-vAt.x * vAt.x * 16.0) * 0.35 * (1.0 - t);
			// La stessa luce si spande sempre di più, e in fondo l'aria se la mangia.
			float far = pow(1.0 - t, 1.4) / (0.75 + t * 1.5) * smoothstep(0.0, 0.02, t);
			// Un po' di foschia che passa nel raggio.
			float mist = 0.9 + 0.1 * sin(t * 17.0 - uTime * 0.9 + vAt.x * 2.0) * sin(t * 7.0 + uTime * 0.6);
			// Quando punta verso chi guarda abbaglia di più.
			float light = body * far * mist * uPower * (1.0 + 0.5 * max(vToward, 0.0));
			gl_FragColor = vec4(vec3(1.0, 0.88, 0.60) * min(light, 0.85), 1.0);
		}`,
		blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcColorFactor,
		transparent: true, depthWrite: false, side: THREE.DoubleSide,
	})

/** Un gesto ripetuto: quante volte al secondo, e quanto si alza l'attrezzo. */
interface Gesture {
	pace: number
	swing: number
	/** Colore della testa dell'attrezzo. */
	tool: number
	/** Schegge che saltano a ogni colpo. */
	chips: number | null
}
const HOE: Gesture = { pace: 0.7, swing: 1.5, tool: 0x9fb0ba, chips: 0x8b6236 }
const AXE: Gesture = { pace: 1, swing: 1.9, tool: 0xd4dde2, chips: 0xe3bd82 }
const PICK: Gesture = { pace: 0.9, swing: 1.9, tool: 0x55656f, chips: 0xb9c6cf }
const HAMMER: Gesture = { pace: 1.7, swing: 1.2, tool: 0x3a3c42, chips: null }

interface Worker {
	/** Fermo in un punto con un attrezzo, oppure avanti e indietro con un carico. */
	gesture: Gesture | null
	path: Point[]
	load: number
	shirt: number
	phase: number
	/** Per chi lavora: si ferma quando si ferma quella produzione. Null per chi passeggia. */
	job: 'work' | 'step' | null
}

/** L'ora, e se adesso si dorme. */
export interface Shift {
	hour: number
	rest: boolean
}

interface Settlement {
	quarter: Quarter
	terrain: Terrain
	workers: Worker[]
	/** I camini delle botteghe, poi quelli delle case. */
	chimneys: { at: THREE.Vector3; job: 'work' | 'step' | null; wait: number }[]
	/** Le officine con qualcosa che si muove, e a che punto è ognuna. */
	mine: { at: THREE.Matrix4; ore: number } | null
	forge: { at: THREE.Matrix4; metal: THREE.Mesh; job: 'work' | 'step' } | null
}

/** Chi lavora sul posto, per mestiere. Nei campi i punti sono rispetto al molo (verso l'interno, di lato), altrove rispetto alla facciata (in avanti, di lato). */
const CREWS: Partial<Record<Work, { gesture: Gesture; spots: [number, number][] }>> = {
	cane: { gesture: HOE, spots: [[26, -17], [30, -9], [27, 2], [32, 8], [41, -8], [44, 0]] },
	grain: { gesture: HOE, spots: [[26, -17], [30, -9], [27, 2], [32, 8], [41, -8], [44, 0]] },
	cotton: { gesture: HOE, spots: [[26, -17], [30, -9], [27, 2], [32, 8], [41, -8], [44, 0]] },
	craft: { gesture: HAMMER, spots: [[6.6, 5], [6.4, -4], [7.4, 0]] },
	lumber: { gesture: AXE, spots: [[7, 7], [-8, -7], [-11, 4], [3, -11], [5.6, -1.2]] },
	mine: { gesture: PICK, spots: [[9, 3.6], [8, -4.6], [5.5, 8.6], [10.6, 0]] },
}

const made = (draw: (b: Builder) => void) => {
	const b = new Builder()
	draw(b)
	return b.geometry()
}

/** Le parti di chi abita le isole. Le bianche prendono il colore di ognuno. */
const BODY = {
	torso: (b: Builder) => {
		b.lathe([0, 0.78, 0], [[0.2, 0], [0.24, 0.12], [0.22, 0.28], [0.29, 0.5], [0.24, 0.62], [0.09, 0.68]], 9, { skin: 'plaster', color: 0xffffff, foot: 0.72 })
		for (const s of [-1, 1]) b.blob([s * 0.29, SHOULDER - 0.03, 0], [0.12, 0.13, 0.13], 1, 0, 1, { skin: 'plaster', color: 0xf4f4f4 })
	},
	head: (b: Builder) => {
		b.lathe([0, 0.84, 0], [[0.255, 0], [0.255, 0.09]], 9, { skin: 'plain', color: 0x3c2a1e }, false)
		b.lathe([0, 1.42, 0], [[0.08, 0], [0.08, 0.1]], 7, { skin: 'plain', color: 0xb98058 }, false)
		b.blob([0, 1.63, 0.02], [0.17, 0.2, 0.18], 1, 0, 1, { skin: 'plain', color: 0xc98f66, foot: 0.7 })
		b.blob([0, 1.62, 0.19], [0.035, 0.045, 0.04], 0, 0, 1, { skin: 'plain', color: 0xc08258 })
		// Il cappello di paglia, con la tesa che scende un po'.
		b.lathe([0, 1.7, 0], [[0.42, 0], [0.24, 0.07], [0.19, 0.09], [0.17, 0.24], [0.08, 0.28]], 11, { skin: 'plank', color: 0xe0bd76 })
		b.lathe([0, 1.78, 0], [[0.2, 0], [0.19, 0.05]], 11, { skin: 'plain', color: 0x7a3b2c }, false)
	},
	leg: (b: Builder) => {
		b.tube([[0, 0, 0], [0, -0.4, 0.02], [0, -0.72, 0]], t => 0.115 - t * 0.035, 7, 3, { skin: 'plaster', color: 0xffffff })
		b.box([0, -HIP, 0.05], [0.15, 0.15, 0.29], { skin: 'plain', color: 0x59463a })
	},
	arm: (b: Builder) => {
		b.tube([[0, 0, 0], [0, -0.28, -0.02], [0, -0.54, 0.02]], t => 0.07 - t * 0.02, 6, 3, { skin: 'plain', color: 0xc08860 })
		b.blob([0, -0.6, 0.02], [0.06, 0.08, 0.07], 0, 0, 1, { skin: 'plain', color: 0xc98f66, foot: 0.9 })
	},
	// Il manico parte dalle mani: ruotandolo si alza e si abbassa.
	tool: (b: Builder) => {
		b.beam([0, 0, 0.3], [0, 0, 1.58], 0.06, 0.06, { skin: 'plank', color: 0x7a5c3c })
		b.box([0, -0.2, 1.46], [0.12, 0.3, 0.2], { skin: 'plain', color: 0xffffff }, 'y', true)
	},
	load: (b: Builder) => {
		for (let i = 0; i < 7; i++) b.blob([Math.sin(i * 2.4) * (i ? 0.17 : 0), i ? 0.22 : 0.29, Math.cos(i * 2.4) * (i ? 0.17 : 0)], [0.12, 0.11, 0.12], 0, 0.2, i, { skin: 'plaster', color: 0xffffff, foot: 0.6 })
	},
	basket: (b: Builder) => {
		b.lathe([0, -0.06, 0], [[0.2, 0], [0.33, 0.24], [0.36, 0.26], [0.34, 0.3]], 10, { skin: 'plank', color: 0xa98050, foot: 0.6 }, false)
	},
	gull: (b: Builder) => {
		b.tube([[0, 0.02, -0.5], [0, 0, -0.1], [0, 0.03, 0.28], [0, 0.1, 0.48]], t => 0.04 + 0.13 * Math.sin(Math.PI * Math.min(1, t * 1.1)) ** 0.8, 7, 6, { skin: 'plain', color: 0xf6f5f0 })
		b.blob([0, 0.12, 0.5], [0.09, 0.09, 0.11], 1, 0, 1, { skin: 'plain', color: 0xffffff })
		b.lathe([0, 0.11, 0.58], [[0.035, 0], [0.01, 0.02]], 5, { skin: 'plain', color: 0xe8a13a })
		b.leaf([[-0.05, 0.03, -0.42], [0.05, 0.03, -0.42], [0.17, 0.02, -0.74], [-0.17, 0.02, -0.74]], [0, 1, 0], 'plain', 0xe6e6e2, [0, 0, 0, 0])
	},
	cart,
	ore,
	casting,
	wing: (b: Builder) => {
		const flat = (points: P[], color: number) => b.leaf(points, [0, 1, 0], 'plain', color, points.map(() => 0))
		flat([[0.04, 0.05, 0.2], [0.62, 0.17, 0.26], [0.62, 0.15, -0.06], [0.04, 0.05, -0.16]], 0xdfe3e6)
		flat([[0.62, 0.17, 0.26], [1.2, 0.06, 0.02], [1.12, 0.05, -0.14], [0.62, 0.15, -0.06]], 0xccd2d7)
		flat([[1.2, 0.06, 0.02], [1.52, -0.04, -0.24], [1.12, 0.05, -0.14]], 0x33363b)
	},
}
type Part = keyof typeof BODY

/** Dalla miniera il carrello esce pieno, si svuota in fondo ai binari e torna dentro: secondi per ogni parte. */
const TRIP = { inside: 3, out: 7, empty: 3.5, back: 6 }
/** Ogni quanti secondi si riempie una forma, e in quanto si raffredda. */
const CAST = 5
const HOT = new THREE.Color(0xffa838)
const COLD = new THREE.Color(0xaab4bc)
/** Le ore in cui si cucina: a pranzo e a cena. */
const MEALS = [[11.5, 13.5], [18, 20]]

export function merge(parts: THREE.BufferGeometry[]) {
	const merged = new THREE.BufferGeometry()
	for (const name of ['position', 'normal', 'color']) {
		const all = parts.flatMap(p => Array.from(p.getAttribute(name).array))
		merged.setAttribute(name, new THREE.Float32BufferAttribute(all, 3))
	}
	return merged
}

/** Abitanti, mulini, fumo, gabbiani e faro: si capisce da lontano cosa fa ogni porto, e se è fermo. */
export class IslandLife {
	readonly group = new THREE.Group()
	private readonly settlements: Settlement[] = []
	private readonly people: Record<Part, THREE.InstancedMesh>
	private readonly flocks: { center: Point; radius: number }[] = []
	private readonly blades: { mesh: THREE.Mesh; settlement: Settlement; job: 'work' | 'step' }[] = []
	/** Il fascio del faro: di giorno è spento, di notte taglia il buio. */
	private readonly beam = beamMaterial()
	private readonly beams: { mesh: THREE.Mesh; dock: Point; ground: number }[] = []
	private readonly matrix = new THREE.Matrix4()
	private readonly local = new THREE.Matrix4()
	private readonly turn = new THREE.Quaternion()
	private readonly place = new THREE.Vector3()
	private readonly one = new THREE.Vector3(1, 1, 1)
	private readonly color = new THREE.Color()
	private readonly shade = new THREE.Color()
	private readonly up = new THREE.Vector3(0, 1, 0)
	private readonly count: Record<Part, number> = { torso: 0, head: 0, leg: 0, arm: 0, tool: 0, load: 0, basket: 0, gull: 0, wing: 0, cart: 0, ore: 0, casting: 0 }
	private readonly mirror = new THREE.Matrix4().makeScale(-1, 1, 1)

	constructor(
		terrains: Terrain[],
		{ solid }: IslandMaterials,
		private readonly particles: Particles,
	) {
		const crowd = (part: Part, max: number) => {
			const mesh = new THREE.InstancedMesh(made(BODY[part]), solid, max)
			mesh.frustumCulled = false
			mesh.castShadow = mesh.receiveShadow = true
			mesh.count = 0
			mesh.setColorAt(0, this.color.setHex(0xffffff))
			this.group.add(mesh)
			return mesh
		}
		this.people = {
			torso: crowd('torso', MAX), head: crowd('head', MAX), leg: crowd('leg', MAX * 2), arm: crowd('arm', MAX * 2),
			tool: crowd('tool', MAX), load: crowd('load', MAX), basket: crowd('basket', MAX), gull: crowd('gull', MAX_GULLS), wing: crowd('wing', MAX_GULLS * 2),
			cart: crowd('cart', MAX_SHOPS), ore: crowd('ore', MAX_SHOPS), casting: crowd('casting', MAX_SHOPS * MOLDS.length),
		}
		for (const terrain of terrains) {
			for (const quarter of terrain.quarters) this.settle(terrain, quarter, solid)
			this.flocks.push({ center: terrain.island.center, radius: terrain.island.radius })
		}
	}

	private settle(terrain: Terrain, quarter: Quarter, material: THREE.Material) {
		const { port, work, site, yaw, annex } = quarter
		/** Dove la costa rientra il posto finirebbe in mare: si va verso l'interno finché c'è terra. */
		const at = (inland: number, side: number) => {
			let spot = quarter.at(inland, side)
			for (let more = 1; more < 24 && terrain.ground(spot) < DRY; more++) spot = quarter.at(inland + more, side)
			return spot
		}
		const seed = port.id * 7.3
		const crew = CREWS[work]
		const field = work === 'cane' || work === 'grain' || work === 'cotton'
		const spot = (ahead: number, side: number) => (field ? at(ahead, side) : facing(site, yaw, side, ahead))
		const workers: Worker[] = (crew?.spots ?? []).map(([inland, side], i) => ({
			gesture: crew!.gesture,
			// Ogni tanto si sposta di qualche passo.
			path: [spot(inland, side), spot(inland + 1.6, side + 1.2), spot(inland + 0.6, side - 1.2)],
			load: 0,
			shirt: SHIRTS[(i + port.id) % SHIRTS.length],
			phase: seed + i * 2.17,
			job: 'work',
		}))
		if (port.shipyard)
			for (const [i, [inland, side]] of [[-2, 3], [2, -3], [4, 2]].entries())
				workers.push({ gesture: HAMMER, path: [at(quarter.slip + inland, SLIP_SIDE + side)], load: 0, shirt: SHIRTS[(i + 3) % 6], phase: seed + i * 1.3, job: null })
		// I portatori vanno dal posto di lavoro alla punta del molo, e tornano a mani vuote.
		const good = port.makes?.good ?? port.turns?.to
		const street = at(22, 2)
		// Se la bottega non guarda il molo si gira attorno, dal lato più vicino alla strada.
		const [left, right] = [-9.5, 9.5].map(x => facing(site, yaw, x, 0))
		const corner = Math.hypot(left.x - street.x, left.z - street.z) < Math.hypot(right.x - street.x, right.z - street.z) ? left : right
		const front = facing(site, yaw, 0, 8)
		const turned = Math.cos(yaw - port.dockHeading) < 0.3
		const start = field || work === 'lighthouse' ? [at(24, 2)] : turned ? [front, corner, street] : [front, street]
		const lanes = [...start, at(13, 1.6), quarter.at(2, 0.6), quarter.at(-5, 0.5)]
		if (good)
			for (let i = 0; i < 4; i++)
				workers.push({ gesture: null, path: lanes, load: LOAD[good] ?? 0x8a5f38, shirt: SHIRTS[(i * 2 + port.id) % 6], phase: seed + i * 7.9, job: 'work' })
		if (annex && port.step) {
			// La materia prima va dal posto di lavoro alla seconda lavorazione, e da lì il prodotto va al molo.
			const s = Math.sign(annex.side)
			const door = at(annex.inland - 6, annex.side - s)
			const bend = at(21, s * 13)
			const raw = Object.keys(port.step.from)[0] as GoodId
			const own = raw === good ? street : quarter.at(-4, -0.6)
			const paths: [Point[], GoodId][] = [
				[raw === good ? [own, bend, door] : [own, quarter.at(2, -0.6), at(13, 1), bend, door], raw],
				[[door, bend, at(13, 1.6), quarter.at(2, 0.6), quarter.at(-5, 0.5)], annex.good],
			]
			for (const [k, [path, cargo]] of paths.entries())
				for (let i = 0; i < 2; i++) workers.push({ gesture: null, path, load: LOAD[cargo] ?? 0x8a5f38, shirt: SHIRTS[(i + k * 3 + port.id) % 6], phase: seed + 3 + k * 5.3 + i * 8.7, job: 'step' })
			for (const [i, side] of [-3, 3].entries())
				workers.push({ gesture: HAMMER, path: [facing(annex.spot, yaw, side, 6.4)], load: 0, shirt: SHIRTS[(i + 2 + port.id) % 6], phase: seed + i * 3.1, job: 'step' })
		}
		// Chi passeggia per il paese c'è sempre.
		for (let i = 0; i < 2; i++)
			workers.push({
				gesture: null,
				path: [at(4, 4 + i * 2), at(12, 3), at(12, -5 - i * 2), at(4, -5)],
				load: 0,
				shirt: SHIRTS[(i + 1 + port.id) % 6],
				phase: seed + i * 11,
				job: null,
			})
		const base = terrain.ground(site)
		const chimneys: Settlement['chimneys'] = []
		const vent = (made: GoodId, spot: Point, job: 'work' | 'step') => {
			const smoke = CRAFTS[made]?.smoke
			if (smoke) chimneys.push({ job, wait: 0, at: new THREE.Vector3(...smoke).applyAxisAngle(this.up, yaw).add({ x: spot.x, y: terrain.ground(spot), z: spot.z }) })
		}
		if (work === 'craft') vent(port.turns?.to ?? 'cannon', site, 'work')
		if (annex) vent(annex.good, annex.spot, 'step')
		for (const home of terrain.homes(quarter)) {
			const y = terrain.ground(home)
			if (y >= 0.35) chimneys.push({ job: null, wait: hash(home.seed, 4), at: new THREE.Vector3(...hearth(home.seed)).applyAxisAngle(this.up, home.yaw).add({ x: home.x, y, z: home.z }) })
		}
		const shop = (spot: Point) => new THREE.Matrix4().makeRotationY(yaw).setPosition(spot.x, terrain.ground(spot), spot.z)
		const forge = (spot: Point, job: 'work' | 'step') => {
			const metal = new THREE.Mesh(made(pour), material)
			metal.applyMatrix4(shop(spot))
			this.group.add(metal)
			return { at: shop(spot), metal, job }
		}
		const settlement: Settlement = {
			quarter, terrain, workers, chimneys,
			mine: work === 'mine' ? { at: shop(site), ore: port.makes?.good === 'nugget' ? 0xe6b840 : 0x8f7a68 } : null,
			forge: work === 'craft' && port.turns?.to === 'ingot' ? forge(site, 'work') : annex?.good === 'ingot' ? forge(annex.spot, 'step') : null,
		}
		this.settlements.push(settlement)

		const wind = (mill: Point, job: 'work' | 'step') => {
			const yaw = DOWNWIND
			const mesh = new THREE.Mesh(made(millArms), material)
			mesh.position.set(mill.x + Math.sin(yaw) * MILL.out, terrain.ground(mill) + MILL.hub, mill.z + Math.cos(yaw) * MILL.out)
			mesh.rotation.y = yaw
			mesh.receiveShadow = true
			mesh.castShadow = true
			this.group.add(mesh)
			this.blades.push({ mesh, settlement, job })
		}
		if (work === 'lighthouse') wind(quarter.at(...MILL_AT), 'work')
		if (annex?.good === 'flour') wind(annex.spot, 'step')
		if (work === 'lighthouse') {
			const mesh = new THREE.Mesh(new THREE.PlaneGeometry(2, 1, 1, 1).translate(0, 0.5, 0), this.beam)
			mesh.frustumCulled = false
			mesh.renderOrder = GLOW_ORDER
			mesh.position.set(site.x, base + LAMP_HEIGHT, site.z)
			this.group.add(mesh)
			this.beams.push({ mesh, dock: port.dock, ground: base })
		}
	}

	/** `dark` è quanto è notte. `knows` dice se un punto è già stato esplorato: nella nebbia non si vede nessuno. */
	update(time: number, dt: number, focus: Point, visible: boolean, dark: number, { hour, rest }: Shift, knows: (p: Point) => boolean) {
		this.group.visible = visible
		if (!visible) return
		for (const part of Object.keys(this.count) as Part[]) this.count[part] = 0
		for (const settlement of this.settlements) {
			const { quarter, workers, chimneys, forge } = settlement
			if (forge) forge.metal.visible = false
			if (Math.hypot(quarter.site.x - focus.x, quarter.site.z - focus.z) > NEAR || !knows(quarter.site)) continue
			// Nei porti nemici si lavora sempre: del loro magazzino non si sa nulla.
			const { port } = quarter
			// Di notte si riposa: si spengono i forni e il carrello resta dentro.
			const awake = !rest
			const working = { work: awake && (port.owner === 'enemy' || isWorking(port)), step: awake && isStepWorking(port) }
			for (const worker of workers) if (worker.job !== 'step' || port.levels.step) this.drawWorker(worker, settlement, time, dt, !worker.job || working[worker.job])
			if (settlement.mine) this.drawCart(settlement.mine, quarter.port.id, time, working.work)
			if (forge && (forge.job === 'work' || port.levels.step)) this.drawForge(forge, time, dt, working[forge.job])
			// In casa il fuoco è acceso tutta la notte, e di giorno solo per cucinare.
			const cooking = !awake || MEALS.some(([from, to]) => hour > from && hour < to)
			for (const chimney of chimneys) {
				chimney.wait -= dt
				const { at: { x, y, z }, job } = chimney
				if (chimney.wait > 0 || !(job ? working[job] : cooking)) continue
				chimney.wait = job ? 0.3 : 0.4 + Math.random() * 0.25
				if (job) this.particles.chimney(x, y, z, 1.7, 0x6d6762, 0.62)
				else this.particles.chimney(x, y, z, 0.8, 0x98948e, 0.22)
			}
		}
		for (const { mesh, settlement, job } of this.blades) {
			const { port } = settlement.quarter
			mesh.visible = job === 'work' || port.levels.step > 0
			// Il vento non si ferma mai. Senza grano, o di notte, le pale girano a vuoto più piano.
			const busy = !rest && (job === 'work' ? isWorking(port) : isStepWorking(port))
			mesh.rotation.z -= dt * (busy ? 0.9 : 0.35) * (1 + 0.18 * Math.sin(time * 0.55 + mesh.position.x * 0.05))
		}
		this.beam.uniforms.uPower.value = dark * 1.15
		this.beam.uniforms.uTime.value = time
		for (const { mesh, dock } of this.beams) {
			mesh.visible = dark > 0.01 && knows(dock)
			mesh.rotation.y = time * 0.7
		}
		this.drawGulls(time)
		for (const [name, mesh] of Object.entries(this.people)) {
			mesh.count = this.count[name as Part]
			mesh.instanceMatrix.needsUpdate = true
			mesh.instanceColor!.needsUpdate = true
		}
	}

	/** La luce del faro: ferma attorno alla torre, e una striscia che corre sull'acqua sotto il fascio. */
	shine(lights: Lights, power: number) {
		if (!this.group.visible) return
		for (const { mesh, ground } of this.beams) {
			if (!mesh.visible) continue
			const { x, y, z } = mesh.position
			lights.add({ x, y, z, floor: ground, reach: 17, color: LAMPLIGHT, power: power * 0.6 })
			const [sin, cos] = [Math.sin(mesh.rotation.y), Math.cos(mesh.rotation.y)]
			for (let i = 0; i < 6; i++) {
				const t = (i + 1.2) / 6.2
				const far = BEAM.long * t
				lights.add({ x: x + sin * far, y: 0, z: z + cos * far, floor: 0, reach: 7 + 9 * t, color: BEAMLIGHT, power: power * 0.42 * Math.sin(Math.PI * (0.12 + t * 0.8)) })
			}
		}
	}

	/** Una parte del corpo attaccata a chi si sta disegnando: dove, e quanto è girata in avanti. */
	private limb(part: Part, x: number, y: number, z: number, pitch: number, hex = 0xffffff) {
		this.local.makeRotationX(pitch).setPosition(x, y, z).premultiply(this.matrix)
		this.put(part, this.local, hex)
	}

	private put(part: Part, matrix: THREE.Matrix4, hex = 0xffffff) {
		const n = this.count[part]++
		this.people[part].setMatrixAt(n, matrix)
		this.people[part].setColorAt(n, this.color.setHex(hex))
	}

	/** Il carrello della miniera: di notte, o se non si scava, aspetta dentro al buio. */
	private drawCart({ at, ore }: NonNullable<Settlement['mine']>, seed: number, time: number, working: boolean) {
		const { inside, out, empty, back } = TRIP
		let t = working ? (time + seed * 3.7) % (inside + out + empty + back) : 0
		const long = RAILS.out - 1.3 - RAILS.in
		let [gone, full, tip] = [0, 1, 0]
		if ((t -= inside) > 0) gone = smooth(0, 1, t / out)
		if ((t -= out) > 0) {
			// Si ribalta di lato, e il minerale rotola giù.
			tip = smooth(0, 0.25, t / empty) * (1 - smooth(0.7, 1, t / empty))
			full = 1 - smooth(0.2, 0.5, t / empty)
		}
		if ((t -= empty) > 0) gone = 1 - smooth(0, 1, t / back)
		const z = RAILS.in + long * gone
		// Ogni giunto dei binari è un sobbalzo.
		const jolt = gone > 0 && gone < 1 ? Math.abs(Math.sin(z * 4.4)) * 0.025 : 0
		this.matrix.makeRotationZ(tip * 0.75).setPosition(tip * -0.35, 0.16 + climb(z) + jolt + tip * 0.3, z).premultiply(at)
		// Nella galleria la luce cala.
		const light = smooth(-1.6, 1.9, z)
		this.put('cart', this.matrix, this.shade.setScalar(light).getHex())
		if (full > 0.02) this.put('ore', this.local.makeScale(1, full, 1).setPosition(0, (1 - full) * 0.4, 0).premultiply(this.matrix), this.shade.setHex(ore).multiplyScalar(light).getHex())
	}

	/** La colata: il metallo riempie una forma alla volta, che poi si raffredda da arancione a grigia. */
	private drawForge({ at, metal }: NonNullable<Settlement['forge']>, time: number, dt: number, working: boolean) {
		metal.visible = working
		const round = CAST * MOLDS.length
		MOLDS.forEach((x, i) => {
			const age = working ? (time - i * CAST + round * 9) % round : round
			const fill = smooth(0, 0.6, age / CAST)
			this.matrix.makeScale(1, 0.15 + 0.85 * fill, 1).setPosition(x, 0.02, 5.45).premultiply(at)
			this.put('casting', this.matrix, this.shade.copy(HOT).lerp(COLD, smooth(0.3, 0.85, age / round)).getHex())
			if (age < CAST * 0.6 && Math.random() < dt * 7) {
				const { x: sx, y, z } = this.place.set(x, 0.25, 4.8).applyMatrix4(at)
				this.particles.sparks(sx, y, z)
			}
		})
		if (!working) return
		const { x, y, z } = this.place.set(-2, 0.8, 2.4).applyMatrix4(at)
		if (Math.random() < dt * 5) this.particles.sparks(x, y, z)
	}

	/** Dove si poggiano i piedi: il ponte del molo, oppure il terreno. */
	private footing({ quarter, terrain }: Settlement, p: Point) {
		const { dock, dockHeading } = quarter.port
		const [sin, cos] = [Math.sin(dockHeading), Math.cos(dockHeading)]
		const [dx, dz] = [p.x - dock.x, p.z - dock.z]
		const inland = -(dx * sin + dz * cos) - 9
		const ground = terrain.ground(p)
		return inland < 5 && Math.abs(dx * cos - dz * sin) < 1.8 ? Math.max(ground, DECK) : ground
	}

	private drawWorker({ gesture, path, load, shirt, phase }: Worker, home: Settlement, time: number, dt: number, active: boolean) {
		if (this.count.torso >= MAX) return
		let at: Point
		let heading: number
		/** Quanto sono aperte le gambe, da -1 a 1. */
		let stride = 0
		let carrying = false
		const clock = time + phase * 3
		if (gesture) {
			const stay = 9
			const turn = Math.floor(clock / stay)
			const [a, b] = [path[turn % path.length], path[(turn + 1) % path.length]]
			// Negli ultimi istanti cammina verso il punto dopo.
			const walk = active && path.length > 1 ? Math.max(0, ((clock % stay) - (stay - 1.4)) / 1.4) : 0
			at = { x: a.x + (b.x - a.x) * walk, z: a.z + (b.z - a.z) * walk }
			heading = walk ? Math.atan2(b.x - a.x, b.z - a.z) : phase + turn * 1.9
			stride = walk ? Math.sin(clock * 9) : 0
		} else if (!active) {
			// Senza lavoro si aspetta seduti all'ombra delle case.
			at = { x: path[1].x + Math.sin(phase * 5) * 2.4, z: path[1].z + Math.cos(phase * 5) * 2.4 }
			heading = phase
		} else {
			const lengths = path.slice(1).map((p, i) => Math.hypot(p.x - path[i].x, p.z - path[i].z))
			const total = lengths.reduce((a, b) => a + b, 0)
			const round = (clock * WALK) % (total * 2)
			const back = round > total
			let left = back ? total * 2 - round : round
			let i = 0
			while (i < lengths.length - 1 && left > lengths[i]) left -= lengths[i++]
			const [a, b] = [path[i], path[i + 1]]
			const t = Math.min(1, left / lengths[i])
			// Chi va e chi torna tiene ciascuno la sua destra.
			const [dx, dz] = [(b.x - a.x) / lengths[i], (b.z - a.z) / lengths[i]]
			const lane = back ? -0.6 : 0.6
			at = { x: a.x + (b.x - a.x) * t - dz * lane, z: a.z + (b.z - a.z) * t + dx * lane }
			heading = Math.atan2(dx, dz) + (back ? Math.PI : 0)
			stride = Math.sin(clock * 7)
			carrying = load > 0 && !back
		}
		const ground = this.footing(home, at)
		this.turn.setFromAxisAngle(this.up, heading)
		// Il corpo è più basso quando le gambe sono aperte.
		this.matrix.compose(this.place.set(at.x, ground + 0.02 - Math.abs(stride) * 0.05, at.z), this.turn, this.one)
		this.put('torso', this.matrix, shirt)
		this.put('head', this.matrix)
		const cloth = TROUSERS[Math.floor(phase * 3) % TROUSERS.length]
		for (const s of [-1, 1]) this.limb('leg', s * 0.12, HIP, 0, s * stride * 0.6, cloth)
		// Chi porta un carico lo tiene sulla testa con le mani, chi cammina dondola le braccia.
		if (carrying) {
			this.limb('basket', 0, 2.05, 0.02, 0)
			this.limb('load', 0, 2.05, 0.02, 0, load)
		}
		if (!gesture) {
			for (const s of [-1, 1]) this.limb('arm', s * 0.33, SHOULDER, 0, carrying ? -2.85 : -s * stride * 0.5)
			return
		}
		// L'attrezzo sale piano e scende di colpo.
		const beat = (clock * gesture.pace) % 1
		const lift = active ? (beat < 0.7 ? beat / 0.7 : 1 - (beat - 0.7) / 0.3) : 0
		const angle = 0.95 - lift * gesture.swing
		this.limb('tool', 0.1, SHOULDER - 0.05, 0.05, angle, gesture.tool)
		for (const s of [-1, 1]) this.limb('arm', s * 0.27, SHOULDER, 0, angle - Math.PI / 2)
		if (active && gesture.chips !== null && beat < dt * gesture.pace)
			for (let i = 0; i < 3; i++)
				this.particles.add({
					x: at.x + Math.sin(heading) * 1.2, y: ground + 0.3, z: at.z + Math.cos(heading) * 1.2,
					vx: (Math.random() - 0.5) * 3, vy: 2 + Math.random() * 1.5, vz: (Math.random() - 0.5) * 3,
					gravity: 12, size: 0.17, life: 0.45, color: gesture.chips,
				})
	}

	/** Gabbiani in cerchio sopra la costa. */
	private drawGulls(time: number) {
		this.flocks.forEach(({ center, radius }, f) => {
			for (let i = 0; i < 6 && this.count.gull < MAX_GULLS; i++) {
				const spin = time * (0.16 + i * 0.012) + i * 2.4 + f
				const orbit = 9 + i * 2
				const around = f * 2 + i * 1.05
				const x = center.x + Math.sin(around) * radius * 0.85 + Math.sin(spin * 3) * orbit
				const z = center.z + Math.cos(around) * radius * 0.85 + Math.cos(spin * 3) * orbit
				this.turn.setFromAxisAngle(this.up, spin * 3 + Math.PI / 2)
				this.matrix.compose(this.place.set(x, 13 + i * 0.8 + Math.sin(time + i) * 0.8, z), this.turn, this.one)
				this.put('gull', this.matrix)
				// Battono le ali a tratti, poi planano.
				const flap = Math.sin(time * 0.6 + i * 1.7) > 0 ? Math.sin(time * 11 + i) * 0.55 : 0.18
				this.local.makeRotationZ(flap)
				this.put('wing', this.local.premultiply(this.matrix))
				this.local.makeRotationZ(flap).premultiply(this.mirror)
				this.put('wing', this.local.premultiply(this.matrix))
			}
		})
	}
}
