import * as THREE from 'three'
import { isStepWorking, isWorking } from '../sim/production'
import type { GoodId, Point, Ship } from '../sim/types'
import { climb, CRAFTS, hearth, LAMP_HEIGHT, MILL, millArms, MOLDS, pour, RAILS } from './buildings'
import { Builder } from './builder'
import { Cast } from './figures'
import type { IslandMaterials } from './islandSkin'
import { LAMPLIGHT, type Lights } from './lights'
import { GLOW_ORDER } from './night'
import type { Particles } from './particles'
import { smooth } from './sculpt'
import { MILL_AT, type Quarter, type Terrain } from './terrain'
import { Townsfolk } from './townsfolk'
import { hash } from './voxel'
import { Wagon, wagonsOf } from './wagons'
import { DOWNWIND } from './wind'

const MAX_GULLS = 40
/** Oltre questa distanza dalla visuale un porto non si anima. */
const NEAR = 110
/** Quanto una nave ferma può stare lontana dal molo per dirla ormeggiata. */
const MOORED = 24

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

/** L'ora, e se adesso si dorme. */
export interface Shift {
	hour: number
	rest: boolean
}

interface Settlement {
	quarter: Quarter
	terrain: Terrain
	folk: Townsfolk
	/** I camini delle botteghe, poi quelli delle case. */
	chimneys: { at: THREE.Vector3; job: 'work' | 'step' | null; wait: number }[]
	/** Le officine con qualcosa che si muove, e a che punto è ognuna. */
	mine: { at: THREE.Matrix4; ore: number } | null
	forge: { at: THREE.Matrix4; metal: THREE.Mesh; job: 'work' | 'step' } | null
}

const made = (draw: (b: Builder) => void) => {
	const b = new Builder()
	draw(b)
	return b.geometry()
}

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
	private readonly wagons: Wagon[] = []
	private readonly cast: Cast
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
	private readonly shade = new THREE.Color()
	private readonly up = new THREE.Vector3(0, 1, 0)
	private readonly mirror = new THREE.Matrix4().makeScale(-1, 1, 1)

	constructor(
		terrains: Terrain[],
		private readonly materials: IslandMaterials,
		private readonly particles: Particles,
	) {
		this.cast = new Cast(materials)
		this.group.add(this.cast.group)
		for (const terrain of terrains) {
			for (const quarter of terrain.quarters) this.settle(terrain, quarter, materials.solid)
			this.wagons.push(...wagonsOf(terrain))
			this.flocks.push({ center: terrain.island.center, radius: terrain.island.radius })
		}
	}

	private settle(terrain: Terrain, quarter: Quarter, material: THREE.Material) {
		const { port, work, site, yaw, annex } = quarter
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
			quarter, terrain, folk: new Townsfolk(quarter, terrain, this.materials, this.particles), chimneys,
			mine: work === 'mine' ? { at: shop(site), ore: port.makes?.good === 'nugget' ? 0xe6b840 : 0x8f7a68 } : null,
			forge: work === 'craft' && port.turns?.to === 'ingot' ? forge(site, 'work') : annex?.good === 'ingot' ? forge(annex.spot, 'step') : null,
		}
		this.settlements.push(settlement)
		this.group.add(settlement.folk.group)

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
	update(time: number, dt: number, focus: Point, visible: boolean, dark: number, { hour, rest }: Shift, ships: Ship[], knows: (p: Point) => boolean) {
		this.group.visible = visible
		if (!visible) return
		this.cast.begin()
		for (const settlement of this.settlements) {
			const { quarter, folk, chimneys, forge } = settlement
			if (forge) forge.metal.visible = false
			if (Math.hypot(quarter.site.x - focus.x, quarter.site.z - focus.z) > NEAR || !knows(quarter.site)) continue
			// Nei porti nemici si lavora sempre: del loro magazzino non si sa nulla.
			const { port } = quarter
			// Di notte si riposa: si spengono i forni e il carrello resta dentro.
			const awake = !rest
			const working = { work: awake && (port.owner === 'enemy' || isWorking(port)), step: awake && isStepWorking(port) }
			const { dock } = port
			const ship = ships.some(s => s.speed < 0.3 && s.category !== 'tower' && Math.hypot(s.x - dock.x, s.z - dock.z) < MOORED)
			folk.update(time, dt, { rest, working, ship }, this.cast)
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
		for (const wagon of this.wagons) if (Math.hypot(wagon.x - focus.x, wagon.z - focus.z) < NEAR && knows(wagon)) wagon.update(time, dt, rest, this.wagons, this.cast)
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
		this.cast.end()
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
		this.cast.put('cart', this.matrix, this.shade.setScalar(light).getHex())
		if (full > 0.02) this.cast.put('ore', this.local.makeScale(1, full, 1).setPosition(0, (1 - full) * 0.4, 0).premultiply(this.matrix), this.shade.setHex(ore).multiplyScalar(light).getHex())
	}

	/** La colata: il metallo riempie una forma alla volta, che poi si raffredda da arancione a grigia. */
	private drawForge({ at, metal }: NonNullable<Settlement['forge']>, time: number, dt: number, working: boolean) {
		metal.visible = working
		const round = CAST * MOLDS.length
		MOLDS.forEach((x, i) => {
			const age = working ? (time - i * CAST + round * 9) % round : round
			const fill = smooth(0, 0.6, age / CAST)
			this.matrix.makeScale(1, 0.15 + 0.85 * fill, 1).setPosition(x, 0.02, 5.45).premultiply(at)
			this.cast.put('casting', this.matrix, this.shade.copy(HOT).lerp(COLD, smooth(0.3, 0.85, age / round)).getHex())
			if (age < CAST * 0.6 && Math.random() < dt * 7) {
				const { x: sx, y, z } = this.place.set(x, 0.25, 4.8).applyMatrix4(at)
				this.particles.sparks(sx, y, z)
			}
		})
		if (!working) return
		const { x, y, z } = this.place.set(-2, 0.8, 2.4).applyMatrix4(at)
		if (Math.random() < dt * 5) this.particles.sparks(x, y, z)
	}

	/** Gabbiani in cerchio sopra la costa. */
	private drawGulls(time: number) {
		this.flocks.forEach(({ center, radius }, f) => {
			for (let i = 0; i < 6 && f * 6 + i < MAX_GULLS; i++) {
				const spin = time * (0.16 + i * 0.012) + i * 2.4 + f
				const orbit = 9 + i * 2
				const around = f * 2 + i * 1.05
				const x = center.x + Math.sin(around) * radius * 0.85 + Math.sin(spin * 3) * orbit
				const z = center.z + Math.cos(around) * radius * 0.85 + Math.cos(spin * 3) * orbit
				this.turn.setFromAxisAngle(this.up, spin * 3 + Math.PI / 2)
				this.matrix.compose(this.place.set(x, 13 + i * 0.8 + Math.sin(time + i) * 0.8, z), this.turn, this.one)
				this.cast.put('gull', this.matrix)
				// Battono le ali a tratti, poi planano.
				const flap = Math.sin(time * 0.6 + i * 1.7) > 0 ? Math.sin(time * 11 + i) * 0.55 : 0.18
				this.local.makeRotationZ(flap)
				this.cast.put('wing', this.local.premultiply(this.matrix))
				this.local.makeRotationZ(flap).premultiply(this.mirror)
				this.cast.put('wing', this.local.premultiply(this.matrix))
			}
		})
	}
}
