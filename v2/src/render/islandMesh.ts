import * as THREE from 'three'
import { Builder } from './builder'
import { ledge, stone } from './crags'
import { BLADES, flotsam, tuft } from './flora'
import type { IslandMaterials } from './islandSkin'
import { sourcesOf, type Lights } from './lights'
import { graded, layer, thinned } from './lod'
import { GLOW_ORDER } from './night'
import { mix, smooth } from './sculpt'
import type { Surface, Terrain } from './terrain'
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
	/** Quanto spazio occupa davvero, dalle radici alla cima degli alberi. */
	box: THREE.Box3
	far: Model
	near: Model | null
	/** Da rifare: l'isola è cambiata. */
	farOld: boolean
	nearOld: boolean
	/** Da 1 al centro della visuale a meno verso i bordi: lì bastano meno dettagli. */
	weight: number
}

/** I particolari che un riquadro perde a media distanza e sulla mappa, in metri. */
const MIDDLE = 0.1
const DISTANT = 0.25
/** Dove cade l'ombra della cima dell'albero più alto: il sole sta sempre dalla stessa parte, e un riquadro alle spalle dell'ombra non serve. */
const SHADOW_FALL = new THREE.Vector3(-35, 0, -75).multiplyScalar(14 / 105)
/** Quanto conta stare ai bordi dell'inquadratura invece che al centro, dove si guarda. */
const ASIDE = 0.5

/** Quanto lontano si preparano i riquadri che non si vedono ancora. */
const SOON = 130

/** Foglie, vento e fili d'erba, che il modello della mappa non ha, sporgono di poco. */
const boxOf = ({ solids }: Model) => {
	const box = new THREE.Box3()
	for (const { geometry } of solids) {
		geometry.computeBoundingBox()
		box.union(geometry.boundingBox!)
	}
	return box.expandByScalar(2)
}

/** Millisecondi spesi a costruire in questo fotogramma, da tutte le isole. */
export const building = { spent: 0 }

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
				const chunk = { x, z, weight: 1 }
				const far = yield* this.build(chunk, false)
				yield
				if (!far) continue
				const middle = new THREE.Vector3((x + 0.5) * CHUNK, 6, (z + 0.5) * CHUNK)
				this.chunks.push(Object.assign(chunk, { bounds: new THREE.Sphere(middle, REACH), box: boxOf(far), far, near: null, farOld: false, nearOld: false }))
			}
	}

	/** I modelli da toccare: quello preciso se c'è già. */
	get targets() {
		return this.chunks.flatMap(({ near, far }) => (near?.group.visible ? near : far).solids)
	}

	/** Ricostruisce tutto un po' per volta, per esempio quando un porto cambia bandiera. Finché il nuovo non è pronto resta il vecchio. */
	refresh() {
		this.built = this.terrain.built
		this.terrain.obstacles.refresh()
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

	private readonly around = new THREE.Box3()

	/** Costruisce i riquadri inquadrati fino all'istante `until`; con `whole` ne finisce comunque uno. `sight` è quanto è lontano il bordo dell'inquadratura. `knows` dice dove si è già stati. */
	update(frustum: THREE.Frustum, focus: THREE.Vector3, detailed: boolean, until: number, whole: boolean, sight: number, knows: (p: THREE.Vector3) => boolean) {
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
			return chunk ? { chunk, detailed: !!near, steps: this.build(chunk, !!near) } : null
		}
		const began = performance.now()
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
			else Object.assign(chunk, { far: value, box: boxOf(value!), farOld: false })
			this.work = null
			if (waiting.includes(chunk) && near) this.waiting--
		}
		building.spent += performance.now() - began
		for (const chunk of this.chunks) {
			const { far, near, bounds } = chunk
			chunk.weight = 1 - ASIDE * smooth(0.25, 1, away(chunk) / sight)
			// Chi sta fuori dall'inquadratura conta solo se la sua ombra ci arriva dentro.
			const casts = frustum.intersectsBox(chunk.box) || frustum.intersectsBox(this.around.copy(chunk.box).translate(SHADOW_FALL))
			for (const model of [far, near]) for (const mesh of model?.solids ?? []) mesh.castShadow = casts
			// Nascosto, non si deve nemmeno guardare che cosa contiene.
			far.group.visible = casts && (!detailed || !near)
			if (!near) continue
			near.group.visible = casts && detailed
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
	private *build(chunk: Pick<Chunk, 'x' | 'z' | 'weight'>, detailed: boolean): Generator<void, Model | null> {
		const [x0, z0] = [chunk.x * CHUNK, chunk.z * CHUNK]
		const things = new Builder()
		/** Le stesse cose a media distanza: i triangoli di `things`, ma meno, e piante con meno foglie. */
		const middle: number[] = []
		/** Le piante semplici, che hanno vertici loro. */
		const plants = new Builder()
		let news = false
		for (const d of [...this.terrain.decorIn(x0, z0, x0 + CHUNK, z0 + CHUNK)]) {
			if (!detailed && d.small) continue
			if (detailed) {
				const from = things.index.length
				d.draw(things, true)
				news = this.terrain.obstacles.learn(d, things, from) || news
				yield
				if (d.simple) d.simple(plants)
				else for (const i of thinned(things, MIDDLE, from)) middle.push(i)
			} else {
				const whole = new Builder()
				d.draw(whole, false)
				// Da lontano i campi non hanno la recinzione: quelli si guardano da vicino.
				if (!d.fenced) news = this.terrain.obstacles.learn(d, whole, 0) || news
				yield
				things.append(whole, d.simple || d.fenced ? whole.index : thinned(whole, DISTANT))
			}
			yield
		}
		if (news) this.terrain.walks.forget()
		const ground = yield* this.ground(x0, z0, detailed ? FINE : COARSE, detailed ? things : null, middle)
		if (!ground && !things.index.length) return null

		yield
		const full = things.index.length
		if (plants.index.length) things.append(plants, plants.index)
		const model = things.index.length ? things.geometry() : null
		if (model && detailed) layer(model, things.index.slice(0, full), [{ cell: MIDDLE, index: middle.concat(things.index.slice(full)) }])
		yield
		const group = new THREE.Group()
		const solids: THREE.Mesh[] = []
		const place = (geometry: THREE.BufferGeometry, material: THREE.Material) => {
			const mesh = graded(new THREE.Mesh(geometry, material), () => chunk.weight)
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
		// Un pezzo di isola non si sposta mai: non serve ricontrollarlo a ogni fotogramma.
		group.updateMatrixWorld = () => {}
		this.group.add(group)
		return { group, solids, lamps }
	}

	/** Dà alle rocce la pelle del punto da cui escono: sabbia, erba e luce del terreno al piede, roccia viva appena sopra. */
	private root({ positions, normals: faces }: Builder, points: Surface[], side: number, x0: number, z0: number, cell: number) {
		const [normals, colors, kinds]: number[][] = [[], [], []]
		const slope = new THREE.Vector3()
		for (let n = 0; n < positions.length; n += 3) {
			const [x, y, z] = [positions[n], positions[n + 1], positions[n + 2]]
			// Il terreno si legge dai punti già calcolati.
			const [u, v] = [Math.max(0, Math.min(side - 1.001, (x - x0) / cell)), Math.max(0, Math.min(side - 1.001, (z - z0) / cell))]
			const [i, j] = [Math.floor(u), Math.floor(v)]
			const [a, b, c, d] = [points[j * side + i], points[j * side + i + 1], points[(j + 1) * side + i], points[(j + 1) * side + i + 1]]
			const read = (key: keyof Surface) => mix(mix(a[key], b[key], u - i), mix(c[key], d[key], u - i), v - j)
			const ground = { y: read('y'), sand: read('sand'), soil: read('soil'), cliff: read('cliff'), inland: read('inland') }
			slope.set(a.y - b.y + c.y - d.y, cell * 2, a.y - c.y + b.y - d.y).normalize()
			const out = y - ground.y
			const bare = smooth(0.02, 0.3, out)
			const rock = mix(Math.max(ground.cliff * smooth(0.98, 0.8, slope.y), smooth(0.86, 0.68, slope.y)), 1, bare)
			slope.lerp(this.face.fromArray(faces, n), smooth(-0.05, 0.22, out)).normalize()
			normals.push(slope.x, slope.y, slope.z)
			colors.push(...this.terrain.tint(x, z, ground, rock))
			// Contro il terreno arriva poca luce.
			kinds.push(ground.sand * (1 - bare), rock, ground.soil * (1 - bare), 0.72 + 0.28 * smooth(0, 0.5, out))
		}
		return { normals, colors, kinds }
	}
	private readonly face = new THREE.Vector3()

	/** La pelle del terreno, e se c'è `litter` anche l'erba, i sassi e ciò che porta il mare. In `middle` va ciò che se ne vede a media distanza: i fiori. */
	private *ground(x0: number, z0: number, steps: number, litter: Builder | null, middle: number[]): Generator<void, THREE.BufferGeometry | null> {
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
		/** Le rocce che affiorano: fanno parte del terreno, con la sua stessa pelle. */
		const crags = new Builder()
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
					covered ||= away < (d.crag ? 0.5 : 0.85)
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
					if (luck < 0.26) {
						const from = litter.index.length + BLADES
						tuft(litter, lx, ly(), lz, seed)
						for (let k = from; k < litter.index.length; k++) middle.push(litter.index[k])
					}
				} else if (here.sand > 0.8 && here.y > 0.35 && luck < 0.045) flotsam(litter, lx, ly(), lz, seed)
				else if (here.cliff > 0.45 && here.inland > -1.6 && here.inland < 4) {
					// Gli scogli escono dalla scarpata verso il mare; attorno, i sassi che se ne sono staccati.
					const shore = Math.abs(here.inland - 0.2) < 1.8
					if (luck < (shore ? 0.05 : 0.022)) ledge(crags, lx, ly() - 0.1, lz, Math.atan2(normal.x, normal.z), seed, 0.75 + seed * 1.1)
					else if (here.inland > 0.4 && luck < (shore ? 0.17 : 0.06)) stone(crags, lx, ly() - 0.06, lz, seed, 0.3 + seed * 0.6)
				}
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
		if (litter)
			for (const d of terrain.decorIn(x0, z0, x0 + CHUNK, z0 + CHUNK)) {
				if (!d.crag) continue
				const luck = hash(d.x, d.z, 31)
				ledge(crags, d.x, d.y - 0.1, d.z, luck * 7, luck, d.crag)
				// L'erba ci cresce contro.
				for (let i = 0; i < 9; i++) {
					const [a, r] = [i * 0.7 + luck, d.crag * (1.15 + hash(i, luck * 99) * 0.5)]
					const [x, z] = [d.x + Math.sin(a) * r, d.z + Math.cos(a) * r]
					const { y, sand, soil } = terrain.surface(x, z)
					if (sand < 0.3 && soil < 0.3) tuft(litter, x, y, z, hash(i, luck * 99, 2))
				}
			}
		yield
		const geometry = new THREE.BufferGeometry()
		const skin = this.root(crags, points, side, x0 - cell, z0 - cell, cell)
		const put = (name: string, land: Float32Array, rocks: number[], size: number) => {
			const all = new Float32Array(land.length + rocks.length)
			all.set(land)
			all.set(rocks, land.length)
			geometry.setAttribute(name, new THREE.BufferAttribute(all, size))
		}
		put('position', positions, crags.positions, 3)
		put('normal', normals, skin.normals, 3)
		put('color', colors, skin.colors, 3)
		put('aGround', kinds, skin.kinds, 4)
		if (litter) {
			const crag = (i: number) => wide * wide + i
			layer(geometry, index.concat(crags.index.map(crag)), [{ cell: MIDDLE, index: index.concat(thinned(crags, MIDDLE).map(crag)) }])
		} else geometry.setIndex(index)
		geometry.computeBoundingSphere()
		return geometry
	}
}
