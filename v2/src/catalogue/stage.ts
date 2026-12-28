import * as THREE from 'three'
import { isBeast } from '../sim/data'
import { Game } from '../sim/game'
import type { BeastId, Ship } from '../sim/types'
import { createBeastMaterials } from '../render/beastMaterial'
import { beastGeometry } from '../render/beastModel'
import { BeastRig } from '../render/beastRig'
import { Builder } from '../render/builder'
import { Buoys } from '../render/buoys'
import { Cast, drawBeast, drawPerson, footShade, lookOf, type Beast, type Load, type Look, type Part, type Pose } from '../render/figures'
import { March } from '../render/gait'
import { createIslandMaterials } from '../render/islandSkin'
import { Atmosphere } from '../render/materials'
import { lampMaterial } from '../render/night'
import { createShipMaterials } from '../render/shipMaterial'
import { shipGeometry, type ShipCategory } from '../render/shipModel'

/** Ciò che si muove: riceve il tempo e quanto ne è passato. */
export type Frame = (time: number, dt: number) => void
type Act = Partial<Omit<Pose, 'march'>> & { turn?: number; speed?: number; sat?: boolean }

/** La direzione da cui si guarda nel gioco. */
export const GAME_VIEW = new THREE.Vector3(1, Math.SQRT2 / Math.sqrt(3), 1).normalize()

/** Una persona qualunque, sempre la stessa: ciò che conta si cambia. */
export const man = (own: Partial<Look> = {}): Look => ({ ...lookOf(3), size: 1, broad: 1, skin: 0xc98f66, hair: 0x4a3020, shirt: 0x4a7098, cloth: 0x54443a, skirt: false, hat: 'straw', hatColor: 0xb5503c, bun: false, beard: false, apron: null, vest: null, manner: 0.7, ...own })
export const woman = (own: Partial<Look> = {}) => man({ skirt: true, hat: 'scarf', bun: true, cloth: 0x7a3f3a, shirt: 0xe6dcc6, ...own })

/** Il palco: un modello per volta, con la stessa materia e la stessa luce del gioco. */
export class Stage {
	readonly scene = new THREE.Scene()
	readonly camera = new THREE.OrthographicCamera(-1, 1, 1, -1, -400, 400)
	readonly renderer: THREE.WebGLRenderer
	private readonly sun = new THREE.DirectionalLight(0xfff0d8, 2.6)
	private readonly atmosphere: Atmosphere
	readonly materials: ReturnType<typeof createIslandMaterials>
	private readonly hulls: ReturnType<typeof createShipMaterials>
	private readonly cast: Cast
	private readonly floor: THREE.Mesh
	private readonly things = new THREE.Group()
	private frames: Frame[] = []
	private readonly trash: { dispose(): void }[] = []
	private readonly middle = new THREE.Vector3()
	private half = 1
	time = 0

	constructor(canvas: HTMLCanvasElement) {
		this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, preserveDrawingBuffer: true })
		this.renderer.shadowMap.enabled = true
		this.renderer.shadowMap.type = THREE.PCFSoftShadowMap
		this.renderer.toneMapping = THREE.ACESFilmicToneMapping
		const { sun, scene } = this
		scene.background = new THREE.Color(0x7f9a5a)
		sun.castShadow = true
		sun.shadow.mapSize.set(2048, 2048)
		sun.shadow.normalBias = 0.02
		scene.add(sun, sun.target, new THREE.HemisphereLight(0xcfe4ff, 0x6a6a44, 1.5), this.things)
		this.atmosphere = new Atmosphere(new Game(3).vision, [], 1)
		// Qui non c'è nebbia: si vede tutto.
		Object.assign(this.atmosphere, { fog: () => {} })
		this.materials = createIslandMaterials(this.atmosphere)
		this.hulls = createShipMaterials(this.atmosphere)
		this.cast = new Cast(this.materials)
		scene.add(this.cast.group)
		this.floor = new THREE.Mesh(new THREE.PlaneGeometry(900, 900).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0x7d9a4e, roughness: 1 }))
		this.floor.receiveShadow = true
		scene.add(this.floor)
	}

	/** Toglie il modello di prima e mette quello nuovo, inquadrato. */
	show(make: (stage: Stage) => Frame | void) {
		this.things.clear()
		for (const old of this.trash.splice(0)) old.dispose()
		this.frames = []
		this.floor.visible = true
		this.floor.position.y = 0
		const frame = make(this)
		if (frame) this.frames.push(frame)
		this.time = 0
		this.tick(0.55)
		this.fit()
	}

	tick(dt: number) {
		this.time += dt
		this.atmosphere.time.value += dt
		this.cast.begin()
		for (const frame of this.frames) frame(this.time, dt)
		this.cast.end()
	}

	/** Centra ciò che si vede dal lato da cui si guarda nel gioco, a filo dei bordi. */
	private fit() {
		const [lens, at, point] = [new THREE.Matrix4(), new THREE.Matrix4(), new THREE.Vector3()]
		this.scene.updateMatrixWorld(true)
		this.middle.set(0, 0, 0)
		this.look(GAME_VIEW, 1)
		lens.copy(this.camera.matrixWorldInverse)
		const box = new THREE.Box3()
		for (const top of [this.things, this.cast.group])
			top.traverse(o => {
				const mesh = o as THREE.InstancedMesh
				if (!mesh.isMesh || !mesh.visible || mesh.userData.floor || mesh.material === footShade) return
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
						if (point.y > (this.floor.visible ? -0.15 : -2)) box.expandByPoint(point.applyMatrix4(lens))
					}
				}
			})
		box.getCenter(this.middle).applyMatrix4(this.camera.matrixWorld)
		this.half = (Math.max(box.max.x - box.min.x, box.max.y - box.min.y) / 2) * 1.1
		const wide = this.half * 2.2
		Object.assign(this.sun.shadow.camera, { left: -wide, right: wide, top: wide, bottom: -wide, near: -300, far: 300 })
		this.sun.shadow.camera.updateProjectionMatrix()
		this.sun.target.position.copy(this.middle)
		this.sun.position.set(3, 10, 6.5).add(this.middle)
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
		this.trash.push(geometry)
		return this.add(new THREE.Mesh(geometry, this.materials.solid), x, z, yaw, y)
	}

	/** Terreno vero sotto una composizione: erba, e una piazzola di terra battuta. */
	ground(long: number, wide: number, dirt = 0) {
		// Il prato attorno sta appena più in basso, così i due piani non si toccano.
		this.floor.position.y = -0.39
		const flat = this.prop(b => {
			b.box([0, -0.4, 0], [long, 0.4, wide], { skin: 'grass', color: 0x7f9a4a })
			if (dirt) b.poly(Array.from({ length: 26 }, (_, i): [number, number, number] => [Math.sin(i * -0.2417) * dirt * (long / wide), 0.02, Math.cos(i * -0.2417) * dirt]).reverse(), { skin: 'gravel', color: 0xc9ad86 })
		})
		flat.userData.floor = true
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
		this.frames.push((time, dt) => {
			for (let i = 0, n = Math.ceil(dt * 60); i < n; i++) march.step((speed * dt) / n, dt / n, look.size)
			drawPerson(this.cast, look, { gesture: null, load: null, ...pose, x, y, z, heading: Math.PI / 4 + turn, march: sat ? null : march, beat: pose.gesture ? time * 0.75 : 0 })
		})
	}

	beast(beast: Beast, x = 0, z = 0, heading = 0, speed = 1.1) {
		this.frames.push(time => drawBeast(this.cast, beast, { x, y: 0, z }, heading, 0, time * speed, speed ? 1 : 0, time))
	}

	/** Un carretto carico, senza la bestia. */
	wagon(load: Load | null, x = 0, z = 0) {
		this.part('wagon', 0.56, undefined, x, z)
		for (const s of [-1, 1]) this.part('wheel', 0.56, undefined, x + s * 0.76, z)
		if (!load) return
		const long = load.hold === 'shoulder' && load.part !== 'keg'
		const flat = load.part === 'sheaf' || load.part === 'canes' ? -Math.PI / 2 : 0
		const slots = long ? [[-0.4, 0.32, 0], [0, 0.32, 0], [0.4, 0.32, 0], [-0.2, 0.56, 0], [0.2, 0.56, 0]] : [[-0.3, 0.4, -0.7], [0.3, 0.4, -0.7], [-0.3, 0.4, -0.08], [0.3, 0.4, -0.08], [0, 0.4, 0.5]]
		for (const [sx, sy, sz] of slots) {
			if (load.basket) this.part('basket', 0.4 + sy, undefined, x + sx, z + sz)
			this.part(load.part, 0.56 + sy - (load.basket ? 0.16 : 0), load.color, x + sx, z + sz, { x: flat, y: 0 })
		}
	}

	buoy(night: number) {
		const light = lampMaterial()
		light.opacity = night
		const buoys = new Buoys([{ id: 1, owner: 'player', dock: { x: 0, z: 0 }, dockHeading: 0 } as never], [], this.materials.tower, light)
		buoys['spots'].splice(1)
		Object.assign(buoys['spots'][0], { x: 0, z: 0 })
		buoys.update(0, true)
		this.things.add(buoys.group)
	}

	tower(geometry: THREE.BufferGeometry) {
		this.add(new THREE.Mesh(geometry, this.materials.tower))
	}

	ship(category: ShipCategory, level: number, wear = 0, owner: 'player' | 'enemy' = 'player', faction: 'navy' | 'bucs' | null = null) {
		this.sea()
		const mesh = this.add(new THREE.Mesh(shipGeometry({ category, level, owner, faction } as Ship), this.hulls[wear].solid), 0, 0, 0.35)
		mesh.customDepthMaterial = this.hulls[wear].shadow
	}

	/** Un mostro a riposo, con le sue braccia che si muovono. */
	monster(kind: BeastId) {
		if (!isBeast(kind)) return
		this.sea()
		const rig = new BeastRig(kind)
		const hide = createBeastMaterials(this.atmosphere, kind, 0, rig)
		const mesh = this.add(new THREE.Mesh(beastGeometry(kind), hide.solid), 0, 0, 0.35)
		mesh.customDepthMaterial = hide.shadow
		mesh.frustumCulled = false
		this.trash.push(rig, hide.solid, hide.sunken, hide.shadow)
		const ship = { id: 1, category: kind, level: 1, x: 0, z: 0, heading: 0, assault: null } as unknown as Ship
		this.frames.push((time, dt) => {
			hide.uniforms.uStroke.value = time * 1.6
			rig.update(dt, time, ship, null, mesh)
		})
	}

	/** Al posto del prato, acqua piatta. */
	private sea() {
		this.floor.visible = false
		const water = new THREE.Mesh(new THREE.PlaneGeometry(900, 900).rotateX(-Math.PI / 2), new THREE.MeshPhongMaterial({ color: 0x1f6f86, transparent: true, opacity: 0.82, shininess: 90, specular: 0x88aabb }))
		water.receiveShadow = true
		water.userData.floor = true
		this.trash.push(water.geometry, water.material)
		this.things.add(water)
	}
}
