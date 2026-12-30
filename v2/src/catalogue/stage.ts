import * as THREE from 'three'
import { isBeast, shipLength } from '../sim/data'
import { Game } from '../sim/game'
import type { BeastId, Ship } from '../sim/types'
import { createBeastMaterials } from '../render/beastMaterial'
import { beastGeometry, GLOWS } from '../render/beastModel'
import { BeastRig } from '../render/beastRig'
import { Builder } from '../render/builder'
import { Buoys } from '../render/buoys'
import { Cast, drawBeast, drawPerson, footShade, lookOf, PACE, type Beast, type Load, type Look, type Part, type Pose } from '../render/figures'
import { March } from '../render/gait'
import { createIslandMaterials } from '../render/islandSkin'
import { Atmosphere } from '../render/materials'
import { LAMPLIGHT, Lights, sourcesOf, type Source } from '../render/lights'
import { GLOW_ORDER, glowMesh, lampMaterial, Night } from '../render/night'
import { pondMesh } from '../render/pond'
import type { SkinId } from '../render/islandSkin'
import { beamShape, beamMaterial } from '../render/islandLife'
import { lantern } from '../render/buildings'
import { hash } from '../render/voxel'
import { createShipMaterials } from '../render/shipMaterial'
import { castleHeight, COLORS, deckHeight, shipBeam, shipGeometry, shipLights, type ShipCategory } from '../render/shipModel'
import { fineModel, painted } from '../render/fine'
import { FIRE_LOOP, fireMesh, type Fire } from '../render/fireSheet'
import { Puffs } from '../render/puffs'
import { createGlowMaterial, createLandMaterials } from '../render/fineLand'
import { stowed } from '../render/wagons'
import { walkers } from './loaded'

/** Ciò che si muove: riceve il tempo e quanto ne è passato. */
export type Frame = (time: number, dt: number) => void
type Act = Partial<Omit<Pose, 'march'>> & { turn?: number; speed?: number; sat?: boolean }

/** La direzione da cui si guarda nel gioco. */
export const GAME_VIEW = new THREE.Vector3(1, Math.SQRT2 / Math.sqrt(3), 1).normalize()

/** Una persona qualunque, sempre la stessa: ciò che conta si cambia. */
export const man = (own: Partial<Look> = {}): Look => ({ ...lookOf(3), size: 1, broad: 1, skin: 0xc98f66, hair: 0x4a3020, shirt: 0x4a7098, cloth: 0x54443a, skirt: false, hat: 'straw', hatColor: 0xb5503c, bun: false, woman: false, beard: false, apron: null, vest: null, manner: 0.7, ...own })
export const woman = (own: Partial<Look> = {}) => man({ skirt: true, woman: true, hat: 'scarf', bun: true, cloth: 0x7a3f3a, shirt: 0xe6dcc6, ...own })

/** Su cosa poggia un modello: terra vera o mare. `dirt` è quanta parte del prato è battuta, da 0 a 1. */
export type Land = { top: SkinId | 'sea'; dirt?: number }
const TINTS: Partial<Record<SkinId, number>> = { grass: 0x7f9a4a, gravel: 0xc9ad86, soil: 0x8a6238, sand: 0xe2c890, rock: 0x9a948a, stone: 0xaaa397, plank: 0xa98256 }

/** Un cielo che schiarisce verso l'orizzonte. */
function heaven(shades: readonly string[]) {
	const canvas = Object.assign(document.createElement('canvas'), { width: 4, height: 256 })
	const pen = canvas.getContext('2d')!
	const fade = pen.createLinearGradient(0, 0, 0, 256)
	for (const [i, shade] of shades.entries()) fade.addColorStop(i / (shades.length - 1), shade)
	pen.fillStyle = fade
	pen.fillRect(0, 0, 4, 256)
	const sky = new THREE.CanvasTexture(canvas)
	sky.colorSpace = THREE.SRGBColorSpace
	return sky
}

/** Il cassone del carretto di Blender: fondo, altezza delle sponde, larghezza e lunghezza libere, e da dove comincia dietro. */
const CART = { floor: 0.738, side: 0.42, wide: 1.16, long: 1.62, back: -1 }

/** Il palco: un modello per volta, con la stessa materia e la stessa luce del gioco. */
export class Stage {
	readonly scene = new THREE.Scene()
	readonly camera = new THREE.OrthographicCamera(-1, 1, 1, -1, -400, 400)
	readonly renderer: THREE.WebGLRenderer
	private readonly sun = new THREE.DirectionalLight(0xfff0d8, 2.6)
	private readonly glare = new THREE.HemisphereLight(0xcfe4ff, 0x6a6a44, 1.5)
	/** Una fiamma vera, per chi è fatto con Blender: di notte modella pelle e stoffe e butta ombre. */
	private readonly flame = new THREE.PointLight(0xff9a48, 0, 0, 1.5)
	private burning: { x: number; y: number; z: number; power: number; carried?: boolean } | null = null
	private glowing: ((dark: number) => void) | null = null
	private readonly atmosphere: Atmosphere
	readonly materials: ReturnType<typeof createIslandMaterials>
	private readonly hulls: ReturnType<typeof createShipMaterials>
	/** Le pelli delle navi fatte con Blender: si preparano la prima volta che servono. */
	private fineHulls: ReturnType<typeof createShipMaterials> | null = null
	private fineSkins: ReturnType<typeof createLandMaterials> | null = null
	private readonly cast: Cast
	private readonly lights = new Lights()
	private readonly veil = new Night(this.lights.map.texture)
	private readonly lamp = lampMaterial()
	/** I vetri fatti con Blender: ogni punto ha il suo chiarore, più forte davanti al lume che sta dentro. */
	private readonly inner = Object.assign(lampMaterial(), { vertexColors: true, color: new THREE.Color(0xffffff) })
	/** Le luci di ogni modello, e chi ne ferma il chiarore. */
	private panes: { mesh: THREE.Object3D; sources: Source[] }[] = []
	/** Ciò che splende sui mostri, e il chiarore che mandano attorno. */
	private glares: { material: THREE.Material; share: number; at?: THREE.Object3D; color?: THREE.Color }[] = []
	private people: { x: number; z: number; size: number }[] = []
	private buoys: Buoys[] = []
	/** Quanto è notte, da 0 a 1. */
	dark = 0
	/** Di notte le botteghe lasciano spegnere forni e camini, e li riaccendono di primissima mattina. */
	dawn = false
	private hearths: { always: boolean; lit: THREE.Object3D[]; cold: THREE.Object3D; glow: { mesh: THREE.Object3D; sources: Source[] } }[] = []
	private readonly sky = { day: heaven(['#4f93c4', '#9cc8dc', '#e4eede']), night: heaven(['#1d2740', '#33425c', '#55667c']), dawn: heaven(['#34466b', '#8a7288', '#e0a07a']) }
	/** La lanterna posata accanto a chi non ha luci sue: rischiara tutto il modello. */
	private helper: { x: number; z: number; reach: number } | null = null
	land: Land = { top: 'grass' }
	private readonly things = new THREE.Group()
	private frames: Frame[] = []
	private readonly trash: { dispose(): void }[] = []
	private readonly middle = new THREE.Vector3()
	private half = 1
	time = 0
	/** Quanti secondi dura un giro dell'animazione, prima che ricominci: null se il modello sta fermo. */
	loop: number | null = null

	constructor(canvas: HTMLCanvasElement) {
		this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, preserveDrawingBuffer: true })
		this.renderer.shadowMap.enabled = true
		this.renderer.shadowMap.type = THREE.PCFSoftShadowMap
		this.renderer.toneMapping = THREE.ACESFilmicToneMapping
		const { sun, scene } = this
		sun.castShadow = true
		sun.shadow.mapSize.set(2048, 2048)
		sun.shadow.normalBias = 0.02
		this.flame.castShadow = true
		this.flame.shadow.mapSize.set(1024, 1024)
		this.flame.shadow.normalBias = 0.012
		this.flame.shadow.radius = 5
		this.flame.shadow.camera.near = 0.12
		this.flame.visible = false
		scene.add(sun, sun.target, this.glare, this.flame, this.things)
		this.atmosphere = new Atmosphere(new Game(3).vision, [], 1)
		// Qui non c'è nebbia: si vede tutto.
		Object.assign(this.atmosphere, { fog: () => {} })
		this.materials = createIslandMaterials(this.atmosphere)
		this.hulls = createShipMaterials(this.atmosphere)
		this.cast = new Cast(this.materials)
		scene.add(this.cast.group)
		scene.add(this.veil.mesh, this.lights.haze)
	}

	/** Toglie il modello di prima e mette quello nuovo, inquadrato. */
	show(make: (stage: Stage) => Frame | void) {
		this.things.clear()
		for (const old of this.trash.splice(0)) old.dispose()
		this.frames = []
		this.panes = []
		this.hearths = []
		this.glares = []
		this.people = []
		this.helper = null
		this.burning = null
		this.glowing = null
		this.buoys = []
		this.land = { top: 'grass' }
		this.loop = null
		const frame = make(this)
		if (frame) this.frames.push(frame)
		this.time = 0
		this.tick(0.55)
		this.settle(this.fit())
	}

	/** Una zolla di terra, o di mare, su cui poggia il modello: così si capisce dov'è il suolo e dove comincia il cielo. */
	private settle({ x, z, foot, low }: { x: number; z: number; foot: number; low: number }) {
		const { top, dirt = 0 } = this.land
		// Accanto a una persona l'erba del gioco sarebbe a quadretti enormi: una zolla piccola si disegna più grande e si rimpicciolisce.
		const real = Math.max(foot * 1.03 + 0.25, this.burning ? 1.15 : 0)
		const wide = top === 'sea' ? real : Math.max(real, 3.4)
		const deep = Math.max(0.25, wide * 0.2)
		const n = 56
		const rim = (k: number, y: number, rough = 0.05) => Array.from({ length: n }, (_, i): [number, number, number] => {
			const a = (i / n) * Math.PI * 2
			const r = wide * k * (1 + rough * (Math.sin(a * 3 + 1) * 0.5 + Math.sin(a * 7) * 0.3 + (hash(i, 3) - 0.5) * 0.5))
			return [Math.sin(a) * r, y, Math.cos(a) * r]
		})
		const b = new Builder()
		if (top === 'sea') {
			const water = new THREE.MeshPhongMaterial({ color: 0x1f6f86, transparent: true, opacity: 0.84, shininess: 90, specular: 0x88aabb })
			const sea = new THREE.Mesh(new THREE.CylinderGeometry(wide * 1.12, wide * 1.12, Math.max(1.4, wide * 0.2), 64).translate(0, -Math.max(1.4, wide * 0.2) / 2, 0), water)
			sea.receiveShadow = true
			this.trash.push(sea.geometry, water)
			sea.position.set(x, 0, z)
			this.things.add(sea)
		} else {
			const lip = Math.min(0.16, deep * 0.3)
			const rings = [rim(1, 0), rim(1.005, -lip), rim(0.98, -lip * 1.4), rim(0.95, -deep * 0.65, 0.07), rim(0.84, -deep, 0.09)]
			b.poly(rings[0], { skin: top, color: TINTS[top] ?? 0x9a948a }, [1, 0, 0])
			for (let k = 0; k < rings.length - 1; k++)
				for (let i = 0; i < n; i++) {
					const j = (i + 1) % n
					b.poly([rings[k + 1][i], rings[k + 1][j], rings[k][j], rings[k][i]], { skin: k || top === 'gravel' ? 'soil' : top, color: k ? [0x6a4a2e, 0x7a5636, 0x8a6442][k - 1] : TINTS[top] ?? 0x9a948a, foot: k ? 0.85 : 0.7 }, [1, 0, 0])
				}
			if (dirt) b.poly(rim(dirt, 0.012 * wide / real, 0.09), { skin: 'gravel', color: TINTS.gravel! }, [1, 0, 0])
			const ground = new THREE.Mesh(b.geometry(), this.materials.solid)
			ground.receiveShadow = true
			ground.scale.setScalar(real / wide)
			ground.position.set(x, low, z)
			this.trash.push(ground.geometry)
			this.things.add(ground)
			// Chi non ha una luce sua di notte ne trova una accanto, posata per terra.
			if (!this.panes.length) {
				const r = foot + 0.1
				this.helper = { x, z, reach: Math.max(3, foot * 2.2) }
				if (this.burning?.carried) this.helper.reach = 3
				else if (this.burning) this.lamppost(x + Math.max(0.8, foot * 0.8), z - Math.max(0.55, foot * 0.55), low)
				else {
				const lamp = this.prop(b => {
					lantern(b, [0, 0.05, 0])
					b.lamp([0, 0.09, 0.1], 0.16, 0.2)
					b.at(0, 0, 0, Math.PI / 2, () => b.lamp([0, 0.09, 0.1], 0.16, 0.2))
				}, x - r * 0.42, z + r * 0.9, 0, low)
				lamp.scale.setScalar(Math.min(1, 0.4 + foot * 0.2))
				}
			}
		}
		this.half = Math.max(this.half, real * (top === 'sea' ? 1.1 : this.burning ? 0.92 : 1.04))
		this.reframe()
	}

	/** Un palo con la lanterna appesa accanto a chi cammina: la luce viene dall'altezza del petto. */
	private lamppost(x: number, z: number, low: number) {
		const wood = { skin: 'plank', color: 0x6a4e34 } as const
		this.prop(b => {
			b.beam([0, 0, 0], [0, 1.95, 0], 0.07, 0.07, wood)
			b.beam([0, 1.5, 0], [-0.17, 1.82, 0], 0.035, 0.035, wood)
			b.beam([0.06, 1.84, 0], [-0.32, 1.84, 0], 0.05, 0.05, wood)
		}, x, z, 0, low)
		const lamp = this.prop(b => {
			lantern(b, [0, 0, 0])
			b.lamp([0, 0.04, 0.1], 0.16, 0.2)
			b.at(0, 0, 0, Math.PI / 2, () => b.lamp([0, 0.04, 0.1], 0.16, 0.2))
		}, x - 0.27, z, 0, low + 1.47)
		lamp.scale.setScalar(0.6)
		// La luce nasce qui dentro: il vetro e la gabbia non la fermano.
		lamp.castShadow = false
		Object.assign(this.burning!, { x: x - 0.27, y: low + 1.54, z })
	}

	private reframe() {
		const wide = this.half * 2.2
		Object.assign(this.sun.shadow.camera, { left: -wide, right: wide, top: wide, bottom: -wide, near: -300, far: 300 })
		this.sun.shadow.camera.updateProjectionMatrix()
	}

	/** Manda avanti il tempo, o indietro se `dt` è negativo. */
	tick(dt: number) {
		this.time += dt
		// Tornando prima dell'inizio si ricomincia dalla fine del giro, che è uguale.
		if (this.time < 0) this.time += this.loop ?? -this.time
		this.atmosphere.time.value += dt
		this.cast.begin()
		for (const frame of this.frames) frame(this.time, dt)
		this.cast.end()
	}

	/** Centra ciò che si vede dal lato da cui si guarda nel gioco, a filo dei bordi. Dice quanto il modello è largo per terra. */
	private fit() {
		const shade = new THREE.Box2()
		let low = Infinity
		const [lens, at, point] = [new THREE.Matrix4(), new THREE.Matrix4(), new THREE.Vector3()]
		this.scene.updateMatrixWorld(true)
		this.middle.set(0, 0, 0)
		this.look(GAME_VIEW, 1)
		lens.copy(this.camera.matrixWorldInverse)
		const box = new THREE.Box3()
		for (const top of [this.things, this.cast.group])
			top.traverse(o => {
				const mesh = o as THREE.InstancedMesh
				if (!mesh.isMesh || !mesh.visible || mesh.material === footShade || mesh.userData.far) return
				const points = mesh.geometry.getAttribute('position')
				const step = Math.max(1, Math.floor(points.count / 1500))
				for (let i = 0; i < (mesh.isInstancedMesh ? mesh.count : 1); i++) {
					at.copy(mesh.matrixWorld)
					if (mesh.isInstancedMesh) {
						mesh.getMatrixAt(i, at)
						at.premultiply(mesh.matrixWorld)
					}
					for (let k = 0; k < points.count; k += step) {
						point.fromBufferAttribute(points, k).applyMatrix4(at)
						// Le fondamenta sotto terra e la lenza sott'acqua non contano.
						if (point.y < (this.land.top === 'sea' ? -2 : -0.15)) continue
						low = Math.min(low, point.y)
						shade.expandByPoint(new THREE.Vector2(point.x, point.z))
						box.expandByPoint(point.applyMatrix4(lens))
					}
				}
			})
		box.getCenter(this.middle).applyMatrix4(this.camera.matrixWorld)
		this.half = (Math.max(box.max.x - box.min.x, box.max.y - box.min.y) / 2) * 1.1
		this.sun.target.position.copy(this.middle)
		this.sun.position.set(3, 10, 6.5).add(this.middle)
		const center = shade.getCenter(new THREE.Vector2())
		const size = shade.getSize(new THREE.Vector2())
		// Una pianta quadrata tiene gli spigoli sulla zolla, una lunga e stretta le punte.
		return { x: center.x, z: center.y, foot: Math.max(0.2, Math.hypot(size.x, size.y) / 2), low: low > 0.08 && low < Infinity ? low : 0 }
	}

	/** Guarda il modello da una direzione, ingrandito `zoom` volte e spostato di `pan` metà quadro. */
	look(from: THREE.Vector3, zoom: number, pan = { x: 0, y: 0 }) {
		const { camera, middle } = this
		camera.position.copy(from).multiplyScalar(20).add(middle)
		camera.lookAt(middle)
		const { width, height } = this.renderer.domElement
		const half = this.half / zoom
		const [w, h] = [half * Math.max(1, width / height), half * Math.max(1, height / width)]
		Object.assign(camera, { left: -w - pan.x * half, right: w - pan.x * half, top: h + pan.y * half, bottom: -h + pan.y * half })
		camera.updateProjectionMatrix()
		camera.updateMatrixWorld()
	}

	size(width: number, height: number, ratio = 1) {
		this.renderer.setPixelRatio(ratio)
		this.renderer.setSize(width, height, false)
	}

	render() {
		const { dark, lights } = this
		this.lamp.opacity = this.inner.opacity = dark
		this.scene.background = this.dawn ? this.sky.dawn : dark ? this.sky.night : this.sky.day
		this.veil.update(dark)
		lights.begin()
		for (const { always, lit, cold, glow } of this.hearths) {
			const burns = always || !dark || this.dawn
			for (const part of lit) part.visible = burns
			cold.visible = !burns
			if (dark && burns) lights.addSources(glow.sources, glow.mesh.matrixWorld, 0, dark, this.time)
		}
		for (const { material, share } of this.glares) material.opacity = dark * share
		if (dark) {
			for (const { at, color, share } of this.glares) if (at && color) lights.add({ x: at.position.x, y: at.position.y, z: at.position.z, floor: 0, reach: 14, color, power: dark * share * 1.3 })
			for (const { mesh, sources } of this.panes) lights.addSources(sources, mesh.matrixWorld, 0, dark, this.time)
			if (this.helper) lights.add({ ...this.helper, y: 1.2, floor: 0, color: LAMPLIGHT, vague: true, power: dark * 0.55 })
			for (const { x, z, size } of this.people) lights.block({ x, z, floor: 0, r: 0.24 * size, high: 1.8 * size })
			for (const buoys of this.buoys) buoys.shine(lights, dark, { x: 0, z: 0 }, 99)
		}
		const { flame, burning } = this
		flame.visible = dark > 0 && !!burning
		this.glowing?.(dark)
		if (flame.visible) {
			flame.position.copy(burning!)
			flame.intensity = burning!.power * dark * (0.95 + 0.05 * Math.sin(this.time * 5.3) * Math.sin(this.time * 3.1))
		}
		this.sun.intensity = 2.6 * (flame.visible ? 1 - 0.72 * dark : 1)
		this.glare.intensity = 1.5 * (flame.visible ? 1 - 0.3 * dark : 1)
		lights.render(this.renderer, this.camera)
		this.renderer.render(this.scene, this.camera)
	}

	get triangles() {
		return this.renderer.info.render.triangles
	}

	add(mesh: THREE.Mesh, x = 0, z = 0, yaw = 0, y = 0) {
		mesh.castShadow = mesh.receiveShadow = true
		mesh.position.set(x, y, z)
		mesh.rotation.y = yaw
		this.things.add(mesh)
		return mesh
	}

	/** Un modello delle isole. */
	prop(draw: (b: Builder) => void, x = 0, z = 0, yaw = 0, y = 0) {
		const b = new Builder()
		draw(b)
		const geometry = b.geometry()
		// Le fondamenta, che nel gioco spariscono nel terreno, qui non devono spuntare sotto la zolla.
		const points = geometry.getAttribute('position')
		for (let i = 0; this.land.top !== 'sea' && i < points.count; i++) if (points.getY(i) + y < -0.2) points.setY(i, -0.2 - y)
		this.trash.push(geometry)
		const mesh = this.add(new THREE.Mesh(geometry, this.materials.solid), x, z, yaw, y)
		const panes = b.lampGeometry()
		if (panes) this.glow(mesh, panes)
		return mesh
	}

	/** I vetri di un modello, che di notte si accendono e fanno luce attorno. Con `casts` falso si vedono soltanto: è una stanza rischiarata da dentro. */
	private glow(mesh: THREE.Mesh, panes: THREE.BufferGeometry, material = this.lamp, casts = true) {
		const lit = new THREE.Mesh(panes, material)
		lit.renderOrder = GLOW_ORDER
		mesh.add(lit)
		if (casts) this.panes.push({ mesh: lit, sources: sourcesOf(panes) })
	}

	/** Lo specchio d'acqua della fonte, lo stesso del gioco. */
	pond(yaw = 0) {
		const water = pondMesh(this.materials)
		water.rotation.y = yaw
		this.things.add(water)
	}

	/** Un pezzo di quelli che si disegnano in tante copie. */
	part(name: Part, y = 0, color?: number, x = 0, z = 0, turn = { x: 0, y: 0 }) {
		const at = new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(turn.x, turn.y, 0, 'YXZ')).setPosition(x, y, z)
		this.frames.push(() => this.cast.put(name, at, color))
	}

	mirrored(name: Part, y: number) {
		const at = new THREE.Matrix4().makeScale(-1, 1, 1).setPosition(0, y, 0)
		this.frames.push(() => this.cast.put(name, at))
	}

	/** Una persona che fa qualcosa, sul posto. */
	person(look: Look, { turn = 0, speed = 0, sat = false, x = 0, y = 0, z = 0, ...pose }: Act = {}) {
		const march = new March()
		for (let i = 0; i < 90; i++) march.step(speed / 60, 1 / 60, look.size)
		this.people.push({ x, z, size: look.size })
		// Un giro del passo è lungo mezzo metro più quello che si fa in mezzo secondo.
		const walk = speed ? (0.5 + (0.5 * speed) / look.size) / (speed / look.size) : Infinity
		this.loop ??= pose.gesture ? 1 / PACE[pose.gesture] : speed ? walk : null
		this.frames.push((time, dt) => {
			// Il passo è già regolare: per tornare indietro basta riavvolgerlo.
			if (dt < 0) march.phase = (((march.phase + dt / walk) % 1) + 1) % 1
			for (let i = 0, n = Math.ceil(dt * 60); i < n; i++) march.step((speed * dt) / n, dt / n, look.size)
			drawPerson(this.cast, look, { gesture: null, load: null, ...pose, x, y, z, heading: Math.PI / 4 + turn, march: sat ? null : march, beat: pose.gesture ? time * PACE[pose.gesture] : 0 })
		})
	}

	/** Una persona fatta con Blender, che cammina sul posto. */
	walker(name: string, yaw = Math.PI / 4, y = 0, z = 0) {
		const walker = walkers.get(name)
		if (!walker) return
		this.people.push({ x: 0, z: 0, size: 0.95 })
		const { flame } = walker
		const burning = (this.burning = { x: 0, y: 1.5, z: 0, power: flame ? 3.2 : 5, carried: !!flame })
		this.glowing = walker.night
		this.loop = walker.lasts
		this.add(walker.mesh(), 0, z, yaw, y)
		const at = new THREE.Vector3()
		this.frames.push(time => {
			walker.step(time / walker.lasts)
			if (flame) Object.assign(burning, { x: flame(time / walker.lasts, at).applyAxisAngle(THREE.Object3D.DEFAULT_UP, yaw).x, y: at.y + 0.05, z: at.z })
		})
	}

	beast(beast: Beast, x = 0, z = 0, heading = 0, speed = 1.1) {
		if (speed) this.loop ??= 1 / speed
		this.frames.push(time => drawBeast(this.cast, beast, { x, y: 0, z }, heading, 0, time * speed, speed ? 1 : 0, time))
	}

	/** Un carretto carico, senza la bestia. */
	wagon(load: Load | null, x = 0, z = 0) {
		this.part('wagon', 0.56, undefined, x, z)
		for (const s of [-1, 1]) this.part('wheel', 0.56, undefined, x + s * 0.76, z)
		if (!load) return
		for (const { part, color, basket, tilt, at } of stowed(load)) {
			const [px, py, pz] = [x + at[0], 0.56 + at[1], z + at[2]]
			if (basket) this.part('basket', py, undefined, px, pz)
			this.part(part, py, color, px, pz, { x: tilt, y: 0 })
		}
	}

	/** Il fascio del faro, che di notte gira come nel gioco. */
	beam(high: number) {
		const light = beamMaterial()
		const mesh = new THREE.Mesh(beamShape(), light)
		mesh.frustumCulled = false
		mesh.renderOrder = GLOW_ORDER
		mesh.position.y = high
		mesh.userData.far = true
		this.trash.push(mesh.geometry, light)
		this.things.add(mesh)
		this.frames.push(time => {
			mesh.rotation.y = time * 0.35
			light.uniforms.uPower.value = this.dark * 1.15
			light.uniforms.uTime.value = time
			mesh.visible = this.dark > 0
		})
	}

	/** Una boa, che di notte si accende. `lit` la tiene accesa anche di giorno. */
	buoy(lit = 0) {
		const light = lampMaterial()
		const buoys = new Buoys([{ id: 1, owner: 'player', dock: { x: 0, z: 0 }, dockHeading: 0 } as never], [], this.materials.tower, light)
		buoys['spots'].splice(1)
		Object.assign(buoys['spots'][0], { x: 0, z: 0 })
		this.land = { top: 'sea' }
		this.buoys.push(buoys)
		this.frames.push(time => {
			light.opacity = Math.max(lit, this.dark)
			buoys.update(time * 0.6, true)
		})
		buoys.update(0, true)
		this.things.add(buoys.group)
	}

	tower(geometry: THREE.BufferGeometry) {
		this.add(new THREE.Mesh(geometry, this.materials.tower))
	}

	ship(category: ShipCategory, level: number, wear = 0, owner: 'player' | 'enemy' = 'player', faction: 'navy' | 'bucs' | null = null) {
		this.land = { top: 'sea' }
		const ship = { category, level, owner, faction } as Ship
		const mesh = this.add(new THREE.Mesh(shipGeometry(ship), this.hulls[wear].solid), 0, 0, 0.35)
		this.glow(mesh, shipLights(ship))
		mesh.customDepthMaterial = this.hulls[wear].shadow
	}

	/** Una nave ricavata dal modello in alta definizione fatto con Blender. */
	fineShip(category: ShipCategory, level: number, wear = 0, owner: 'player' | 'enemy' = 'player', faction: 'navy' | 'bucs' | null = null) {
		this.land = { top: 'sea' }
		const model = fineModel(`navi/${category}${level}`)
		if (!model) return
		const { sail, stripe, flag } = COLORS[faction ?? owner][category]
		const hulls = (this.fineHulls ??= createShipMaterials(this.atmosphere, true))
		const geometry = painted(model.parts.corpo, [sail, stripe, flag])
		this.trash.push(geometry)
		const mesh = this.add(new THREE.Mesh(geometry, hulls[wear].solid), 0, 0, 0.35)
		if (model.parts.luci) this.glow(mesh, model.parts.luci)
		mesh.customDepthMaterial = hulls[wear].shadow
		if (wear) this.ablaze(mesh, category, level, wear)
	}

	/** Le fiamme simulate, appoggiate a un modello. */
	private fires(on: THREE.Object3D, fires: Fire[]) {
		const time = { value: 0 }
		const mesh = fireMesh(fires, time)
		this.trash.push(mesh.geometry, mesh.material)
		on.add(mesh)
		this.loop ??= FIRE_LOOP
		this.frames.push(now => void (time.value = now))
		return mesh
	}

	/** Una nave colpita: fumo grigio se è danneggiata, fuoco e fumo nero se è messa molto male. */
	private ablaze(ship: THREE.Mesh, category: ShipCategory, level: number, wear: number) {
		const [length, beam] = [shipLength(level), shipBeam(category, level)]
		const size = Math.max(0.6, Math.min(1.25, length / 14))
		// Gli stessi focolai del gioco.
		const spots = [[0.06, 0.3], [-0.26, -0.2], [0.27, -0.2]].slice(0, wear === 2 ? 3 : 1)
			.map(([along, across]) => new THREE.Vector3(across * beam, deckHeight(level) + (along < -0.16 ? castleHeight(level) : 0) + 0.02, along * length))
		if (wear === 2) {
			this.fires(ship, spots.map(({ x, y, z }) => ({ x, y, z, wide: 1.7 * size, tall: 1.5 * size, kind: 'blaze' as const })))
			for (const spot of spots) {
				const halo = glowMesh(0xff7a2a, 2.2 * size, false)
				halo.mesh.position.copy(spot).y += 0.05
				ship.add(halo.mesh)
				this.trash.push(halo.material)
				const at = new THREE.Object3D()
				at.position.copy(spot).applyAxisAngle(new THREE.Vector3(0, 1, 0), ship.rotation.y)
				at.position.y += 0.6 * size
				this.glares.push({ material: halo.material, share: 0.2, at, color: new THREE.Color(0xff9a4a) })
				this.glares.push({ material: halo.material, share: 0.35 })
			}
		}
		const puffs = new Puffs()
		ship.updateMatrixWorld()
		const sources = spots.map(spot => spot.clone().applyMatrix4(ship.matrixWorld))
		for (const mesh of puffs.meshes) {
			this.scene.add(mesh)
			this.trash.push({ dispose: () => (this.scene.remove(mesh), mesh.geometry.dispose(), (mesh.material as THREE.Material).dispose()) })
		}
		let owed = 0
		const breathe = (dt: number) => {
			for (owed += dt * (wear === 2 ? 4 : 2.4); owed > 1; owed--)
				for (const { x, y, z } of sources) {
					const r = () => Math.random() * 2 - 1
					puffs.add({ x: x + r() * 0.3, y: y + (wear === 2 ? 1.3 : 0.2) * size, z: z + r() * 0.3, vx: r() * 0.3, vy: 0.6, vz: r() * 0.3, drag: 1, rise: wear === 2 ? 1.5 : 1, from: 0.3 * size, to: (wear === 2 ? 1.5 : 0.9) * size, life: (wear === 2 ? 3 : 2.2) + Math.random(), color: wear === 2 ? [0x2b2826, 0x3a3634, 0x54504d][Math.floor(Math.random() * 3)] : 0x8f8a84, thick: wear === 2 ? 0.72 : 0.36 })
				}
			puffs.update(dt)
		}
		// Il fumo si trova già alto quando si apre la scheda.
		for (let i = 0; i < 40; i++) breathe(0.1)
		this.frames.push((_, dt) => breathe(Math.max(0, dt)))
	}

	/** Una cosa delle isole ricavata dal modello in alta definizione fatto con Blender. */
	fine(name: string, x = 0, z = 0, yaw = 0, size = 1) {
		const model = fineModel(name)
		if (!model) return
		const skins = (this.fineSkins ??= createLandMaterials(this.atmosphere))
		const mesh = this.add(new THREE.Mesh(model.parts.corpo, skins.solid), x, z, yaw)
		mesh.scale.setScalar(size)
		if (model.parts.luci) this.glow(mesh, model.parts.luci, this.inner)
		if (model.parts.dentro) this.glow(mesh, model.parts.dentro, this.inner, false)
		const { brace } = model.parts
		if (brace) {
			const embers = new THREE.Mesh(brace, skins.solid)
			const glow = new THREE.Mesh(brace, this.inner)
			glow.renderOrder = GLOW_ORDER
			// Le stesse braci da spente: cenere, più chiara dove il fuoco era più vivo.
			const ash = brace.clone()
			const tint = ash.getAttribute('color') as THREE.BufferAttribute
			for (let i = 0; i < tint.count; i++) {
				const gray = 0.03 + 0.16 * tint.getY(i)
				tint.setXYZ(i, gray, gray * 0.95, gray * 0.9)
			}
			const cold = new THREE.Mesh(ash, skins.solid)
			this.trash.push(ash)
			mesh.add(embers, glow, cold)
			const flames = model.head.fuochi && this.fires(mesh, model.head.fuochi.map(([px, py, pz, , wide, , tall]) => ({ x: px, y: py, z: pz, wide, tall, kind: 'hearth' as const })))
			// Le botteghe di notte spengono; il braciere del varco invece guida le navi.
			this.hearths.push({ always: name.startsWith('mare/'), lit: flames ? [embers, glow, flames] : [embers, glow], cold, glow: { mesh: glow, sources: sourcesOf(brace) } })
		}
		mesh.customDepthMaterial = skins.shadow
		return mesh
	}

	/** Il carretto di Blender con una merce sopra: quanti pezzi ci stanno lo dicono le loro misure. Le merci basse si impilano o, se sono aperte, posano su `below`. */
	fineCart(good: string, below?: string) {
		if (!this.fine('merci/carretto')) return
		this.stow(good, below ? this.stow(below, CART.floor, 1) : CART.floor, below ? 1 : 9)
	}

	/** Riempie il cassone di una merce da `floor` in su, finché supera le sponde. Torna quanto è alto lo strato. */
	private stow(good: string, floor: number, layers: number) {
		const piece = fineModel(good)?.parts.corpo
		if (!piece) return floor
		piece.computeBoundingBox()
		const { min, max } = piece.boundingBox as THREE.Box3
		const [wide, tall, long] = [max.x - min.x + 0.02, max.y - min.y, max.z - min.z + 0.02]
		const [across, rows] = [Math.max(1, Math.floor(CART.wide / wide)), Math.max(1, Math.floor(CART.long / long))]
		const high = Math.min(layers, Math.ceil(CART.side / tall))
		for (let i = 0; i < across * rows * high; i++) {
			const [column, row, layer] = [i % across, Math.floor(i / across) % rows, Math.floor(i / (across * rows))]
			const x = (column + 0.5 - across / 2) * Math.min(CART.wide / across, wide * 1.2)
			const z = CART.back + (row + 0.5) * (CART.long / rows)
			const mesh = this.fine(good, x - (min.x + max.x) / 2, z - (min.z + max.z) / 2)
			if (mesh) mesh.position.y += floor + layer * tall - min.y
		}
		return floor + high * tall
	}

	/** Una bestia fatta con Blender, che cammina sul posto. `stride` è quanta strada fa in un passo intero. */
	fineBeast(name: string, stride: number, speed = 1.1, x = 0, z = 0, yaw = 0) {
		const model = fineModel(name)
		if (!model) return
		const step = { value: new THREE.Vector2(0, speed ? 1 : 0) }
		const skins = createLandMaterials(this.atmosphere, { moves: model.moves.corpo, step })
		this.trash.push(skins.solid, skins.shadow)
		const mesh = this.add(new THREE.Mesh(model.parts.corpo, skins.solid), x, z, yaw)
		mesh.customDepthMaterial = skins.shadow
		this.burning ??= { x: 0, y: 1.5, z: 0, power: 9 }
		if (speed) this.loop ??= stride / speed
		this.frames.push(time => void (step.value.x = (time * speed) / stride))
	}

	/** Un uccello fatto con Blender: batte le ali a tratti, poi plana. */
	fineBird(name: string, y: number, size: number) {
		const model = fineModel(name)
		if (!model) return
		const step = { value: new THREE.Vector2(0, 1) }
		const skins = createLandMaterials(this.atmosphere, { moves: model.moves.corpo, step })
		this.trash.push(skins.solid, skins.shadow)
		const mesh = this.add(new THREE.Mesh(model.parts.corpo, skins.solid), 0, 0, 0)
		mesh.position.y = y
		mesh.scale.setScalar(size)
		mesh.customDepthMaterial = skins.shadow
		this.loop = 4
		this.frames.push(time => {
			const turn = (time % 4) / 4
			step.value.set(time * 2.5, THREE.MathUtils.smoothstep(turn, 0, 0.08) * (1 - THREE.MathUtils.smoothstep(turn, 0.6, 0.7)))
			mesh.position.y = y + Math.sin(turn * Math.PI * 2) * 0.06 * size
		})
	}

	/** Un mostro fatto con Blender: ogni suo gesto sta nella figura dei movimenti, e le sue luci lo seguono. */
	fineMonster(name: string, kind: BeastId, loop: number) {
		this.land = { top: 'sea' }
		const model = fineModel(name)
		if (!model) return
		const step = { value: new THREE.Vector2(0, 1) }
		const skins = createLandMaterials(this.atmosphere, { moves: model.moves.corpo, step })
		this.trash.push(skins.solid, skins.shadow)
		const mesh = this.add(new THREE.Mesh(model.parts.corpo, skins.solid), 0, 0, 0.35)
		mesh.customDepthMaterial = skins.shadow
		mesh.frustumCulled = false
		if (model.parts.luci) {
			const material = createGlowMaterial({ moves: model.moves.luci, step })
			const lit = new THREE.Mesh(model.parts.luci, material)
			lit.renderOrder = GLOW_ORDER
			lit.frustumCulled = false
			mesh.add(lit)
			this.trash.push(material)
			this.glares.push({ material, share: 1 })
		}
		if (kind === 'jelly') {
			// Di notte la medusa fa luce con i suoi tessuti: le strisce lilla molto, i tentacoli chiari meno, il resto quasi niente (gli stessi pesi di `brilla` in unity.py).
			const tint = model.parts.corpo.getAttribute('color')
			const light = new Float32Array(tint.count * 3)
			for (let i = 0; i < tint.count; i++) {
				const g = tint.getY(i) ** 2
				const weight = THREE.MathUtils.clamp((g - 0.02) / 0.09, 0.05, 1) * THREE.MathUtils.mapLinear(THREE.MathUtils.clamp(g, 0.15, 0.25), 0.15, 0.25, 1, 0.34)
				light.set([0.1 * weight, 0.5 * weight, weight], i * 3)
			}
			const veil = model.parts.corpo.clone().setAttribute('color', new THREE.BufferAttribute(light, 3))
			const material = createGlowMaterial({ moves: model.moves.corpo, step })
			material.blending = THREE.AdditiveBlending
			const lit = new THREE.Mesh(veil, material)
			lit.renderOrder = GLOW_ORDER
			lit.frustumCulled = false
			mesh.add(lit)
			this.trash.push(material, veil)
			this.glares.push({ material, share: 0.65 })
		}
		const color = GLOWS[kind]
		if (color) {
			const halo = glowMesh(color, kind === 'jelly' ? 7 : 6, kind === 'jelly')
			halo.mesh.position.set(0, 0.03, 0)
			if (kind === 'angler') halo.mesh.position.set(Math.sin(0.35) * 5, 0.03, Math.cos(0.35) * 5)
			this.scene.add(halo.mesh)
			this.trash.push({ dispose: () => (this.scene.remove(halo.mesh), halo.material.dispose()) })
			this.glares.push({ material: halo.material, share: 0.45, at: halo.mesh, color: halo.material.color })
		}
		this.loop = loop
		this.frames.push(time => void (step.value.x = time / loop))
	}

	/** Un mostro a riposo, con le sue braccia che si muovono. */
	monster(kind: BeastId) {
		if (!isBeast(kind)) return
		this.land = { top: 'sea' }
		const rig = new BeastRig(kind)
		const hide = createBeastMaterials(this.atmosphere, kind, 0, rig)
		const mesh = this.add(new THREE.Mesh(beastGeometry(kind), hide.solid), 0, 0, 0.35)
		mesh.customDepthMaterial = hide.shadow
		mesh.frustumCulled = false
		this.trash.push(rig, hide.solid, hide.sunken, hide.shadow)
		this.loop = 4
		const ship = { id: 1, category: kind, level: 1, x: 0, z: 0, heading: 0, assault: null } as unknown as Ship
		this.frames.push((time, dt) => {
			hide.uniforms.uStroke.value = time * 1.6
			rig.update(Math.max(0, dt), time, ship, null, mesh)
		})
	}
}
