import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { isStepWorking, isWorking, missingFor, outputOf, stepOf, type Output } from '../sim/production'
import type { GoodId, Point, Port, Ship } from '../sim/types'
import { CRAFTS, hearth, LAMP_HEIGHT, MILL, millArms } from './buildings'
import { Builder } from './builder'
import { Cast } from './figures'
import { gaze } from './gaze'
import type { IslandMaterials } from './islandSkin'
import { LAMPLIGHT, type Lights } from './lights'
import { GLOW_ORDER } from './night'
import type { Particles } from './particles'
import { pondMesh } from './pond'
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

/** Il fascio del faro: quanto arriva lontano, quanto si allarga e quanto scende verso il mare. `back` è quanto è lungo quello sul retro. */
const BEAM = { long: 84, from: 1.2, to: 25, drop: 15, back: 0.62, halo: 10 }
const BEAMLIGHT = new THREE.Color().setRGB(1, 0.86, 0.55, THREE.LinearSRGBColorSpace)

/**
 * Tre quadrati in uno, distinti dalla `z`: 0 il fascio, 1 quello tenue sul lato opposto, 2 il bagliore attorno alla lampada.
 */
export const beamShape = () => {
	const quads = [0, 1, 2].map(kind => new THREE.PlaneGeometry(2, kind === 2 ? 2 : 1).translate(0, kind === 2 ? 0 : 0.5, kind))
	return mergeGeometries(quads)
}

/**
 * Luce nell'aria, non un solido: vicino alla lampada è tutta raccolta e abbaglia, poi la stessa luce si spande su un cono
 * sempre più largo e quindi si fa tenue. I lati non hanno un bordo, si perdono nel buio.
 */
export const beamMaterial = () =>
	new THREE.ShaderMaterial({
		name: 'faro',
		uniforms: { uPower: { value: 0 }, uTime: { value: 0 } },
		vertexShader: `
		varying vec2 vAt;
		varying float vToward;
		varying float vKind;
		const float FROM = ${BEAM.from.toFixed(1)}, TO = ${BEAM.to.toFixed(1)}, BACK = ${BEAM.back.toFixed(2)};
		void main() {
			vKind = position.z;
			vec4 lamp = modelViewMatrix * vec4(0.0, 0.0, 0.0, 1.0);
			float way = vKind < 0.5 ? 1.0 : -BACK;
			vec4 end = modelViewMatrix * vec4(0.0, ${(-BEAM.drop).toFixed(1)} * abs(way), ${BEAM.long.toFixed(1)} * way, 1.0);
			vec3 along = end.xyz - lamp.xyz;
			vToward = normalize(along).z;
			if (vKind > 1.5) {
				// Il bagliore guarda sempre chi gioca, un po' davanti alla torre perché il tetto non lo tagli.
				vAt = position.xy;
				gl_Position = projectionMatrix * (lamp + vec4(position.xy * ${BEAM.halo.toFixed(1)}, 4.0, 0.0));
				return;
			}
			vec2 side = normalize(vec2(-along.y, along.x));
			float t = position.y;
			// In metri dall'asse: la larghezza cambia, e solo così la luce resta dritta su tutto il quadrato.
			vAt = vec2(position.x * mix(FROM, TO * abs(way), t), t);
			vec4 at = mix(lamp, end, t);
			at.xy += side * vAt.x;
			// Il foglio di luce resta parallelo al mare: dritto davanti a chi guarda, il lato basso finirebbe sott'acqua e si vedrebbe il taglio.
			vec3 up = (viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz;
			at.z -= side.y * vAt.x * up.y / up.z;
			gl_Position = projectionMatrix * at;
		}`,
		fragmentShader: `
		uniform float uPower, uTime;
		varying vec2 vAt;
		varying float vToward;
		varying float vKind;
		const float FROM = ${BEAM.from.toFixed(1)}, TO = ${BEAM.to.toFixed(1)}, LONG = ${BEAM.long.toFixed(1)}, BACK = ${BEAM.back.toFixed(2)};
		float dot3(vec2 p) { vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
		float noise(vec2 p) {
			vec2 i = floor(p), f = fract(p);
			f = f * f * (3.0 - 2.0 * f);
			return mix(mix(dot3(i), dot3(i + vec2(1, 0)), f.x), mix(dot3(i + vec2(0, 1)), dot3(i + vec2(1, 1)), f.x), f.y);
		}
		void main() {
			float light, warm;
			if (vKind > 1.5) {
				float r = length(vAt), rim = max(0.0, 1.0 - r);
				light = (exp(-r * r * 60.0) * 0.9 + rim * rim * rim * 0.34) * (1.0 + 0.35 * abs(vToward));
				warm = r * 1.6;
			} else {
				bool back = vKind > 0.5;
				float t = vAt.y, size = back ? BACK : 1.0;
				float x = vAt.x / mix(FROM, TO * size, t);
				float rim = max(0.0, 1.0 - x * x);
				// Una campana morbida, con il centro appena più vivo: nessun punto in cui il cono "finisce".
				float body = exp(-x * x * 6.0) * rim * rim;
				float core = exp(-x * x * 60.0) * exp(-t * 5.0);
				// Raggi sottili dalle lenti, larghi e stretti, che si sciolgono con la distanza.
				float rays = mix(0.55 + 0.9 * noise(vec2(x * 9.0 + 20.0, uTime * 0.25)), 1.0, smoothstep(0.1, 0.75, t));
				// La luce si divide su un cono sempre più largo, e l'aria si beve il resto.
				float far = 1.0 / (1.0 + t * 4.2) * pow(1.0 - t, 1.15) * smoothstep(0.0, 0.012, t);
				// L'umidità nell'aria: grandi velature lente, che si notano appena.
				vec2 at = vec2(vAt.x, t * LONG * size);
				float veil = noise(at * vec2(0.13, 0.06) + vec2(uTime * 0.2, -uTime * 0.35)) * 0.65 + noise(at * vec2(0.34, 0.15) - vec2(uTime * 0.3, uTime * 0.5)) * 0.35;
				float air = mix(1.0, 0.55 + 0.9 * veil, smoothstep(0.05, 0.5, t));
				light = (body * rays * air * 1.25 + core * 0.8) * far * (back ? 0.38 : 1.0) * (1.0 + 0.5 * max(vToward, 0.0));
				warm = t * 2.2;
			}
			light = 1.0 - exp(-light * uPower * 1.3);
			// Bianca e calda alla lampada, dorata subito dopo, e lontano prende il colore freddo della notte.
			vec3 tint = mix(mix(vec3(1.0, 0.95, 0.80), vec3(1.0, 0.83, 0.52), smoothstep(0.0, 0.5, warm)), vec3(0.80, 0.86, 0.92), smoothstep(0.6, 2.0, warm) * (vKind > 1.5 ? 0.0 : 1.0));
			// Un nulla di grana, perché una sfumatura così lunga non si veda a gradini.
			light = max(0.0, light + (dot3(gl_FragCoord.xy) - 0.5) / 255.0 * step(0.001, light));
			gl_FragColor = vec4(tint * light, 1.0);
		}`,
		blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcColorFactor,
		transparent: true, depthWrite: false, side: THREE.DoubleSide,
	})

/** Ha di che lavorare: ciò che il porto produce da sé arriva a poco a poco, quindi non manca mai davvero. */
const supplied = (port: Port, output: Output | null) => {
	const missing = missingFor(port, output)
	return !missing || missing === port.makes?.good
}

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
}

const made = (draw: (b: Builder) => void) => {
	const b = new Builder()
	draw(b)
	return b.geometry()
}

/** Fin dove arriva un paese, dal suo centro: lì si guarda che cosa ingombra prima di farci abitare qualcuno. */
const VILLAGE = 34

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
	private readonly up = new THREE.Vector3(0, 1, 0)
	private readonly mirror = new THREE.Matrix4().makeScale(-1, 1, 1)

	constructor(
		private readonly terrains: Terrain[],
		private readonly materials: IslandMaterials,
		private readonly particles: Particles,
	) {
		this.cast = new Cast(materials)
		this.group.add(this.cast.group)
	}

	/** Popola le isole un paese per volta: tutti insieme fermerebbero il gioco per un attimo. */
	*raise() {
		for (const terrain of this.terrains) {
			for (const quarter of terrain.quarters) {
				yield* terrain.obstacles.survey(quarter.site, VILLAGE)
				yield
				this.settle(terrain, quarter, this.materials.solid)
				yield
			}
			// Solo adesso che ogni paese ha messo i suoi ingombri.
			for (const { site } of terrain.quarters) yield* terrain.walks.learn(site, VILLAGE)
			this.wagons.push(...wagonsOf(terrain))
			this.flocks.push({ center: terrain.island.center, radius: terrain.island.radius })
			yield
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
		const settlement: Settlement = {
			quarter, terrain, folk: new Townsfolk(quarter, terrain, this.materials, this.particles), chimneys,
		}
		this.settlements.push(settlement)
		this.group.add(settlement.folk.group)

		if (work === 'spring') {
			const water = pondMesh(this.materials)
			water.applyMatrix4(shop(site))
			this.group.add(water)
		}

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
			const mesh = new THREE.Mesh(beamShape(), this.beam)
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
			const { quarter, folk, chimneys } = settlement
			folk.castShade()
			if (Math.hypot(quarter.site.x - focus.x, quarter.site.z - focus.z) > NEAR || !knows(quarter.site)) continue
			// Nei porti nemici si lavora sempre: del loro magazzino non si sa nulla. Un magazzino pieno non ferma nessuno: si vede dal pannello.
			const { port } = quarter
			// Di notte si riposa: si spengono i forni e il carrello resta dentro.
			const awake = !rest
			const working = { work: awake && (port.owner === 'enemy' || supplied(port, outputOf(port))), step: awake && port.levels.step > 0 && supplied(port, stepOf(port)) }
			const { dock } = port
			const ship = ships.some(s => s.speed < 0.3 && s.category !== 'tower' && Math.hypot(s.x - dock.x, s.z - dock.z) < MOORED)
			folk.update(time, dt, { rest, working, ship }, this.cast)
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
			mesh.castShadow = gaze.shades(mesh)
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

	/** Il paese di un porto, con chi ci abita: serve a chi deve inquadrarlo. */
	settlement(portId: number) {
		return this.settlements.find(s => s.quarter.port.id === portId)
	}

	private floor(p: Point) {
		return Math.max(...this.terrains.map(terrain => terrain.ground(p)))
	}

	/** Persone, carretti, alberi e case fermano la luce delle lampade. */
	private block(lights: Lights, focus: Point, reach: number) {
		for (const terrain of this.terrains) for (const blocker of terrain.blockers) if (Math.hypot(blocker.x - focus.x, blocker.z - focus.z) < reach) lights.block(blocker)
		for (const { folk, quarter } of this.settlements) {
			if (Math.hypot(quarter.site.x - focus.x, quarter.site.z - focus.z) > NEAR) continue
			for (const { hidden, x, y, z, look } of folk.people) if (!hidden) lights.block({ x, z, floor: y, r: (look.skirt ? 0.3 : 0.24) * look.size, high: 1.8 * look.size })
		}
		for (const { discs, x, z } of this.wagons) {
			if (Math.hypot(x - focus.x, z - focus.z) > NEAR) continue
			const floor = this.terrains[0] ? this.floor({ x, z }) : 0
			discs.slice(1, 6).forEach(({ x, z, core }) => lights.block({ x, z, floor, r: core * 0.7, high: 1.4 }))
		}
	}

	/** La luce del faro: ferma attorno alla torre, e una striscia che corre sull'acqua sotto il fascio. */
	shine(lights: Lights, power: number, focus: Point, reach: number) {
		if (!this.group.visible) return
		if (lights.casting) this.block(lights, focus, reach)
		for (const { mesh, ground } of this.beams) {
			if (!mesh.visible) continue
			const { x, y, z } = mesh.position
			lights.add({ x, y, z, floor: ground, reach: 17, color: LAMPLIGHT, power: power * 0.6, vague: true })
			const [sin, cos] = [Math.sin(mesh.rotation.y), Math.cos(mesh.rotation.y)]
			// Sull'acqua il fascio lascia un chiarore largo che cresce dove il cono la tocca; dietro la torre, appena un'ombra di luce.
			for (let i = 0; i < 6; i++) {
				const t = (i + 1.2) / 6.2
				const far = BEAM.long * t
				lights.add({ x: x + sin * far, y: 0, z: z + cos * far, floor: 0, reach: 8 + 16 * t, color: BEAMLIGHT, vague: true, power: power * 0.15 * Math.sin(Math.PI * (0.05 + t * 0.85)) })
			}
			lights.add({ x: x - sin * 30, y: 0, z: z - cos * 30, floor: 0, reach: 15, color: BEAMLIGHT, vague: true, power: power * 0.05 })
		}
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
