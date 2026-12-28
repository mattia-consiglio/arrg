import * as THREE from 'three'
import { Builder } from './builder'
import { flotsam, boulder, tuft } from './flora'
import type { IslandMaterials } from './islandSkin'
import { sourcesOf, type Lights } from './lights'
import { GLOW_ORDER } from './night'
import { smooth } from './sculpt'
import type { Terrain } from './terrain'
import { hash } from './voxel'

/** Un'isola è divisa in riquadri: da vicino si costruiscono solo quelli inquadrati. */
const CHUNK = 25.6
/** Quanti passi di terreno ha un riquadro da vicino e sulla mappa. */
const FINE = 32
const COARSE = 14
/** Raggio di un riquadro con ciò che sporge. */
const REACH = 30
/** Ciò che sta più sotto lo copre il mare. */
const DROWNED = -0.55

interface Model {
	group: THREE.Group
	/** Ciò che si può toccare. */
	solids: THREE.Mesh[]
	lamps: THREE.Mesh | null
}

interface Chunk {
	x: number
	z: number
	bounds: THREE.Sphere
	far: Model
	near: Model | null
	/** Da rifare: l'isola è cambiata. */
	farOld: boolean
	nearOld: boolean
}

/** Quanto lontano si preparano i riquadri che non si vedono ancora. */
const SOON = 130

/** Disegna un'isola: semplice sulla mappa, con ogni filo d'erba nel gioco. */
export class IslandMesh {
	readonly group = new THREE.Group()
	private readonly chunks: Chunk[] = []
	private built: string
	private readonly floors = new Map<string, number>()

	constructor(
		readonly terrain: Terrain,
		private readonly materials: IslandMaterials,
		private readonly lamps: THREE.Material,
	) {
		this.built = terrain.built
	}

	/** Costruisce l'isola come si vede sulla mappa, un riquadro per volta. */
	*raise() {
		const { center, radius } = this.terrain.island
		const from = (v: number) => Math.floor((v - radius - 8) / CHUNK)
		const to = (v: number) => Math.floor((v + radius + 8) / CHUNK)
		for (let z = from(center.z); z <= to(center.z); z++)
			for (let x = from(center.x); x <= to(center.x); x++) {
				const far = yield* this.build(x * CHUNK, z * CHUNK, false)
				yield
				if (!far) continue
				const middle = new THREE.Vector3((x + 0.5) * CHUNK, 6, (z + 0.5) * CHUNK)
				this.chunks.push({ x, z, bounds: new THREE.Sphere(middle, REACH), far, near: null, farOld: false, nearOld: false })
			}
	}

	/** I modelli da toccare: quello preciso se c'è già. */
	get targets() {
		return this.chunks.flatMap(({ near, far }) => (near?.group.visible ? near : far).solids)
	}

	/** Ricostruisce tutto un po' per volta, per esempio quando un porto cambia bandiera. Finché il nuovo non è pronto resta il vecchio. */
	refresh() {
		this.built = this.terrain.built
		this.work = null
		for (const chunk of this.chunks) {
			chunk.farOld = true
			chunk.nearOld = !!chunk.near
		}
	}

	private drop({ group, solids, lamps }: Model) {
		this.group.remove(group)
		for (const mesh of [...solids, lamps]) mesh?.geometry.dispose()
	}

	/** Quanti riquadri inquadrati aspettano ancora di essere costruiti. */
	waiting = 0
	/** Il riquadro che si sta costruendo, un pezzetto a fotogramma. */
	private work: { chunk: Chunk; detailed: boolean; steps: Generator<void, Model | null> } | null = null

	/** Costruisce i riquadri inquadrati fino all'istante `until`; con `whole` ne finisce comunque uno. `knows` dice dove si è già stati. */
	update(frustum: THREE.Frustum, focus: THREE.Vector3, detailed: boolean, until: number, whole: boolean, knows: (p: THREE.Vector3) => boolean) {
		// Una lavorazione appena costruita prende il posto del lotto vuoto.
		if (this.built !== this.terrain.built) this.refresh()
		const away = (chunk: Chunk) => chunk.bounds.center.distanceTo(focus)
		const waiting: Chunk[] = []
		for (const chunk of this.chunks) {
			if (detailed && (!chunk.near || chunk.nearOld) && frustum.intersectsSphere(chunk.bounds)) waiting.push(chunk)
			// Quelli lontani si buttano: la memoria di un telefono è poca.
			if (chunk.near && away(chunk) > 260) {
				this.drop(chunk.near)
				chunk.near = null
				chunk.nearOld = false
			}
		}
		this.waiting = waiting.length
		const next = () => {
			const close = waiting.filter(c => !c.near || c.nearOld).sort((a, b) => away(a) - away(b))[0]
			// Senza altro da fare si preparano quelli attorno, prima che entrino nell'inquadratura.
			const soon = () => (detailed ? this.chunks.filter(c => !c.near && away(c) < SOON).sort((a, b) => away(a) - away(b))[0] : undefined)
			const near = close ?? soon()
			const chunk = near ?? this.chunks.find(c => c.farOld)
			return chunk ? { chunk, detailed: !!near, steps: this.build(chunk.x * CHUNK, chunk.z * CHUNK, !!near) } : null
		}
		while (performance.now() < until || (whole && this.waiting === waiting.length)) {
			this.work ??= next()
			if (!this.work) break
			const { chunk, steps } = this.work
			const { done, value } = steps.next()
			if (!done) continue
			const near = this.work.detailed
			const old = near ? chunk.near : chunk.far
			if (old) this.drop(old)
			if (near) Object.assign(chunk, { near: value, nearOld: false })
			else Object.assign(chunk, { far: value, farOld: false })
			this.work = null
			if (waiting.includes(chunk) && near) this.waiting--
		}
		for (const { far, near, bounds } of this.chunks) {
			far.group.visible = !detailed || !near
			if (!near) continue
			near.group.visible = detailed
			// Le finestre accese non devono tradire un'isola mai vista.
			if (near.lamps) near.lamps.visible = this.lamps.visible && knows(bounds.center)
		}
	}

	/** Accende le finestre e le lanterne dei riquadri inquadrati. */
	shine(lights: Lights, frustum: THREE.Frustum, power: number, time: number) {
		const ground = (x: number, z: number) => Math.max(0.1, this.floorAt(x, z))
		for (const { near, bounds } of this.chunks) if (near?.group.visible && near.lamps?.visible && frustum.intersectsSphere(bounds)) lights.addSources(sourcesOf(near.lamps.geometry), null, ground, power, time)
	}

	/** Quota del terreno. Le lampade non si spostano: si misura una volta sola. */
	private floorAt(x: number, z: number) {
		const key = `${x.toFixed(1)},${z.toFixed(1)}`
		let y = this.floors.get(key)
		if (y === undefined) this.floors.set(key, (y = this.terrain.ground({ x, z })))
		return y
	}

	/** Si ferma spesso, così il gioco non aspetta. null se nel riquadro c'è solo mare. */
	private *build(x0: number, z0: number, detailed: boolean): Generator<void, Model | null> {
		const things = new Builder()
		for (const d of [...this.terrain.decorIn(x0, z0, x0 + CHUNK, z0 + CHUNK)]) {
			if (!detailed && d.small) continue
			d.draw(things, detailed)
			yield
		}
		const ground = yield* this.ground(x0, z0, detailed ? FINE : COARSE, detailed ? things : null)
		if (!ground && !things.index.length) return null

		yield
		const model = things.index.length ? things.geometry() : null
		yield
		const group = new THREE.Group()
		const solids: THREE.Mesh[] = []
		const place = (geometry: THREE.BufferGeometry, material: THREE.Material) => {
			const mesh = new THREE.Mesh(geometry, material)
			mesh.castShadow = mesh.receiveShadow = true
			mesh.userData.islandId = this.terrain.island.id
			solids.push(mesh)
			group.add(mesh)
			return mesh
		}
		// Il terreno si disegna dopo: sotto case e alberi non si calcola nemmeno.
		if (ground) place(ground, this.materials.ground).renderOrder = 1
		if (model) place(model, this.materials.solid).customDepthMaterial = this.materials.shadow
		const lights = detailed ? things.lampGeometry() : null
		const lamps = lights && new THREE.Mesh(lights, this.lamps)
		if (lamps) {
			lamps.renderOrder = GLOW_ORDER
			group.add(lamps)
		}
		group.updateMatrixWorld()
		this.group.add(group)
		return { group, solids, lamps }
	}

	/** La pelle del terreno, e se c'è `litter` anche l'erba, i sassi e ciò che porta il mare. */
	private *ground(x0: number, z0: number, steps: number, litter: Builder | null): Generator<void, THREE.BufferGeometry | null> {
		const { terrain } = this
		const cell = CHUNK / steps
		// Un giro di punti in più, per pendenze che combaciano con il riquadro accanto.
		const side = steps + 3
		const points: ReturnType<Terrain['surface']>[] = []
		for (let j = 0; j < side; j++) {
			for (let i = 0; i < side; i++) points.push(terrain.surface(x0 + (i - 1) * cell, z0 + (j - 1) * cell))
			yield
		}
		if (points.every(p => p.y < DROWNED)) return null
		const shades = [...terrain.decorIn(x0, z0, x0 + CHUNK, z0 + CHUNK, 8)].filter(d => d.shade.r)
		const wide = steps + 1
		const positions = new Float32Array(wide * wide * 3)
		const normals = new Float32Array(wide * wide * 3)
		const colors = new Float32Array(wide * wide * 3)
		const kinds = new Float32Array(wide * wide * 4)
		const normal = new THREE.Vector3()
		for (let j = 0; j < wide; j++) {
			yield
			for (let i = 0; i < wide; i++) {
				const at = (j + 1) * side + i + 1
				const here = points[at]
				const n = j * wide + i
				const [x, z] = [x0 + i * cell, z0 + j * cell]
				normal.set(points[at - 1].y - points[at + 1].y, cell * 2, points[at - side].y - points[at + side].y).normalize()
				const rock = here.y < 0 ? here.cliff : Math.max(here.cliff * smooth(0.98, 0.8, normal.y), smooth(0.86, 0.68, normal.y))
				let light = 1
				let covered = false
				for (const d of shades) {
					const away = Math.hypot(d.x - x, d.z - z) / d.shade.r
					covered ||= away < 0.85
					if (away < 1.35) light *= 1 - d.shade.k * smooth(1.35, 0.5, away)
				}
				// Nelle conche arriva meno luce.
				light *= 1 - Math.max(0, Math.min(0.35, ((points[at - 1].y + points[at + 1].y + points[at - side].y + points[at + side].y) / 4 - here.y) * 0.5 / cell))
				positions.set([x, here.y, z], n * 3)
				normals.set([normal.x, normal.y, normal.z], n * 3)
				colors.set(terrain.tint(x, z, here, rock), n * 3)
				kinds.set([here.sand, rock, here.soil, light], n * 4)
				if (!litter || covered || i === steps || j === steps) continue
				const luck = hash(Math.round(x / cell), Math.round(z / cell), 21)
				const seed = hash(Math.round(x / cell), Math.round(z / cell), 22)
				const [lx, lz] = [x + (seed - 0.5) * cell * 0.9, z + (hash(Math.round(x / cell), Math.round(z / cell), 23) - 0.5) * cell * 0.9]
				const ly = () => terrain.surface(lx, lz).y
				if (here.sand < 0.3 && here.soil < 0.3 && rock < 0.3 && here.y < 12 && here.y > 0.6) {
					if (luck < 0.26) tuft(litter, lx, ly(), lz, seed)
				} else if (here.sand > 0.8 && here.y > 0.35 && luck < 0.045) flotsam(litter, lx, ly(), lz, seed)
				else if (here.cliff > 0.45 && Math.abs(here.inland - 0.3) < 1.6 && luck < 0.2) boulder(litter, lx, ly() - 0.15, lz, seed, 1.3)
			}
		}
		const index: number[] = []
		for (let j = 0; j < steps; j++)
			for (let i = 0; i < steps; i++) {
				const a = j * wide + i
				const corners = [a, a + 1, a + wide, a + wide + 1]
				if (corners.every(c => positions[c * 3 + 1] < DROWNED)) continue
				// La diagonale segue la piega più dolce, così le creste non fanno i denti.
				if (Math.abs(positions[a * 3 + 1] - positions[(a + wide + 1) * 3 + 1]) < Math.abs(positions[(a + 1) * 3 + 1] - positions[(a + wide) * 3 + 1])) index.push(a, a + wide, a + wide + 1, a, a + wide + 1, a + 1)
				else index.push(a, a + wide, a + 1, a + 1, a + wide, a + wide + 1)
			}
		if (!index.length) return null
		const geometry = new THREE.BufferGeometry()
		geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3))
		geometry.setAttribute('normal', new THREE.BufferAttribute(normals, 3))
		geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3))
		geometry.setAttribute('aGround', new THREE.BufferAttribute(kinds, 4))
		geometry.setIndex(index)
		geometry.computeBoundingSphere()
		return geometry
	}
}
