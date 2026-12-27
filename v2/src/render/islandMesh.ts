import * as THREE from 'three'
import { CUBE, SEA_LEVEL, type Terrain } from './terrain'
import { hash, Voxels } from './voxel'

/** Un'isola è divisa in riquadri di questi cubetti: da vicino si costruiscono solo quelli inquadrati. */
const CHUNK = 64
/** Da lontano un cubetto ne vale quattro. */
const COARSE = 4
const TALL = 92
/** Raggio di un riquadro con gli alberi che sporgono. */
const REACH = 30

interface Chunk {
	x: number
	z: number
	bounds: THREE.Sphere
	far: THREE.Mesh
	near: THREE.Mesh | null
}

/** Disegna un'isola con pochi cubetti grossi sulla mappa e con quelli piccoli nel gioco. */
export class IslandMesh {
	readonly group = new THREE.Group()
	private readonly chunks: Chunk[] = []

	constructor(
		readonly terrain: Terrain,
		private readonly material: THREE.Material,
	) {
		const { center, radius } = terrain.island
		const from = (v: number) => Math.floor((v - radius - 8) / CUBE / CHUNK)
		const to = (v: number) => Math.floor((v + radius + 8) / CUBE / CHUNK)
		for (let z = from(center.z); z <= to(center.z); z++)
			for (let x = from(center.x); x <= to(center.x); x++) {
				const geometry = this.coarse(x * CHUNK, z * CHUNK)
				if (!geometry) continue
				const middle = new THREE.Vector3((x + 0.5) * CHUNK * CUBE, 6, (z + 0.5) * CHUNK * CUBE)
				this.chunks.push({ x, z, bounds: new THREE.Sphere(middle, REACH), far: this.place(geometry, x, z), near: null })
			}
	}

	private place(geometry: THREE.BufferGeometry, x: number, z: number) {
		const mesh = new THREE.Mesh(geometry, this.material)
		mesh.position.set(x * CHUNK * CUBE, 0, z * CHUNK * CUBE)
		mesh.castShadow = mesh.receiveShadow = true
		mesh.updateMatrixWorld()
		mesh.userData.islandId = this.terrain.island.id
		this.group.add(mesh)
		return mesh
	}

	/** I modelli da toccare: quello preciso se c'è già. */
	get targets() {
		return this.chunks.map(({ near, far }) => (near?.visible ? near : far))
	}

	/** Ricostruisce tutto, per esempio quando un porto cambia bandiera. */
	refresh() {
		for (const chunk of this.chunks) {
			this.drop(chunk)
			chunk.far.geometry.dispose()
			chunk.far.geometry = this.coarse(chunk.x * CHUNK, chunk.z * CHUNK)!
		}
	}

	private drop(chunk: Chunk) {
		if (!chunk.near) return
		this.group.remove(chunk.near)
		chunk.near.geometry.dispose()
		chunk.near = null
	}

	/** Costruisce al massimo `budget` riquadri tra quelli inquadrati e restituisce quanti ne ha fatti. */
	update(frustum: THREE.Frustum, focus: THREE.Vector3, detailed: boolean, budget: number) {
		let built = 0
		const waiting: Chunk[] = []
		for (const chunk of this.chunks) {
			const seen = detailed && frustum.intersectsSphere(chunk.bounds)
			if (seen && !chunk.near) waiting.push(chunk)
			// Quelli lontani si buttano: la memoria di un telefono è poca.
			if (chunk.near && chunk.bounds.center.distanceTo(focus) > 260) this.drop(chunk)
		}
		waiting.sort((a, b) => a.bounds.center.distanceTo(focus) - b.bounds.center.distanceTo(focus))
		for (const chunk of waiting.slice(0, budget)) {
			chunk.near = this.place(this.fine(chunk.x * CHUNK, chunk.z * CHUNK), chunk.x, chunk.z)
			built++
		}
		for (const { far, near } of this.chunks) {
			far.visible = !detailed || !near
			if (near) near.visible = detailed
		}
		return built
	}

	private fine(x0: number, z0: number) {
		const side = CHUNK + 2
		const v = new Voxels(side, TALL, side)
		const columns = Array.from({ length: side * side }, (_, i) =>
			this.terrain.column(x0 - 1 + (i % side), z0 - 1 + Math.floor(i / side)),
		)
		const top = (x: number, z: number) =>
			x < 0 || z < 0 || x >= side || z >= side ? 0 : columns[z * side + x].top
		for (let z = 0; z < side; z++)
			for (let x = 0; x < side; x++) {
				const column = columns[z * side + x]
				if (!column.top) continue
				// Sotto il vicino più basso i cubetti sarebbero nascosti.
				const from = Math.min(column.top - 1, top(x + 1, z), top(x, z + 1), top(x - 1, z), top(x, z - 1))
				for (let y = Math.max(0, from); y <= column.top; y++) v.set(x, y, z, layer(y, column.top, column.color))
			}
		for (const d of this.terrain.decorIn(x0 - 1, z0 - 1, x0 + CHUNK, z0 + CHUNK))
			d.draw(v, d.x - x0 + 1, d.h, d.z - z0 + 1, hash(d.x, d.z, 3))
		return v.toGeometry(CUBE, { x: 1, y: SEA_LEVEL, z: 1 }, { jitter: 0.035, fixed: true, margin: 1 })
	}

	/** null se nel riquadro c'è solo mare. */
	private coarse(x0: number, z0: number) {
		const n = CHUNK / COARSE
		const side = n + 2
		const v = new Voxels(side, Math.ceil(TALL / COARSE), side)
		let land = false
		for (let z = 0; z < side; z++)
			for (let x = 0; x < side; x++) {
				const { top, color } = this.terrain.column(x0 + (x - 0.5) * COARSE, z0 + (z - 0.5) * COARSE)
				if (!top) continue
				land = true
				for (let y = 0; y <= Math.round(top / COARSE); y++) v.set(x, y, z, color)
			}
		for (const { x, z, h, reach, far } of this.terrain.decorIn(x0 - COARSE, z0 - COARSE, x0 + CHUNK + COARSE, z0 + CHUNK + COARSE)) {
			land ||= reach > 0 && x >= x0 && z >= z0 && x < x0 + CHUNK && z < z0 + CHUNK
			const at = (value: number) => Math.floor(value / COARSE) + 1
			const base = Math.round(h / COARSE)
			const roof = base + Math.max(1, Math.round(far.tall / COARSE))
			for (let cz = at(z - z0 - far.half); cz <= at(z - z0 + far.half); cz++)
				for (let cx = at(x - x0 - far.half); cx <= at(x - x0 + far.half); cx++)
					for (let y = base; y <= roof; y++) v.set(cx, y, cz, y === roof ? far.top : far.color)
		}
		return land ? v.toGeometry(CUBE * COARSE, { x: 1, y: SEA_LEVEL / COARSE, z: 1 }, { fixed: true, margin: 1 }) : null
	}
}

/** Sotto l'erba c'è terra a strati. */
const layer = (y: number, top: number, color: number) =>
	y === top || top <= 5 || y === top - 1 ? color : y % 4 ? 0x9a7a52 : 0x8a6c47
