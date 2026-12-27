import * as THREE from 'three'

/** Quanto la stoffa si muove al vento, da 0 a 1. Si somma al colore di un cubetto. */
export const sailCloth = (weight: number) => Math.round(weight * 15) * 0x1000000
export const flagCloth = (weight: number) => Math.round(weight * 15) * 0x10000000

/**
 * Griglia di cubetti colorati. 0 è vuoto, altrimenti il colore 0xRRGGBB.
 * Gli otto bit più alti dicono se il cubetto è stoffa.
 */
export class Voxels {
	private readonly cells: Uint32Array

	constructor(
		readonly w: number,
		readonly h: number,
		readonly d: number,
	) {
		this.cells = new Uint32Array(w * h * d)
	}

	inside(x: number, y: number, z: number) {
		return x >= 0 && y >= 0 && z >= 0 && x < this.w && y < this.h && z < this.d
	}

	get(x: number, y: number, z: number) {
		return this.inside(x, y, z) ? this.cells[(y * this.d + z) * this.w + x] : 0
	}

	set(x: number, y: number, z: number, color: number) {
		x = Math.round(x)
		y = Math.round(y)
		z = Math.round(z)
		if (this.inside(x, y, z)) this.cells[(y * this.d + z) * this.w + x] = color
	}

	box(x0: number, y0: number, z0: number, x1: number, y1: number, z1: number, color: number) {
		for (let y = y0; y <= y1; y++)
			for (let z = z0; z <= z1; z++) for (let x = x0; x <= x1; x++) this.set(x, y, z, color)
	}

	/**
	 * Un solo modello con le sole facce visibili: migliaia di cubetti diventano
	 * un'unica chiamata di disegno. Un modello `fixed` non ruota mai, quindi perde
	 * anche le facce rivolte lontano dalla visuale: circa metà dei triangoli.
	 * I cubetti nel bordo `margin` servono solo ai vicini e non si disegnano.
	 * Con `only` si tengono soltanto i cubetti di certi colori.
	 */
	toGeometry(
		size: number,
		origin: THREE.Vector3Like,
		{ jitter = 0.05, fixed = false, margin = 0, only = null as number[] | null } = {},
	): THREE.BufferGeometry {
		const faces = FACES.filter(({ normal: [x, y, z] }) => y >= 0 && (!fixed || (x >= 0 && z >= 0)))
		const positions: number[] = []
		const normals: number[] = []
		const colors: number[] = []
		const cloth: number[] = []
		const indices: number[] = []
		const color = new THREE.Color()

		for (let y = 0; y < this.h; y++)
			for (let z = margin; z < this.d - margin; z++)
				for (let x = margin; x < this.w - margin; x++) {
					const c = this.cells[(y * this.d + z) * this.w + x]
					if (!c || (only && !only.includes(c & 0xffffff))) continue
					const grain = 1 + (hash(x, y, z) - 0.5) * 2 * jitter
					for (const face of faces) {
						const [nx, ny, nz] = face.normal
						if (this.get(x + nx, y + ny, z + nz)) continue
						const base = positions.length / 3
						for (const [cx, cy, cz] of face.corners) {
							positions.push(
								(x + cx - origin.x) * size,
								(y + cy - origin.y) * size,
								(z + cz - origin.z) * size,
							)
							normals.push(nx, ny, nz)
							const shade = grain * this.occlusion(x, y, z, face.normal, [cx, cy, cz])
							color.setHex(c & 0xffffff).multiplyScalar(shade)
							colors.push(color.r, color.g, color.b)
							cloth.push(...this.clothAt(x + cx, y + cy, z + cz))
						}
						indices.push(base, base + 1, base + 2, base, base + 2, base + 3)
					}
				}

		const geometry = new THREE.BufferGeometry()
		geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
		geometry.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3))
		geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3))
		geometry.setAttribute('cloth', new THREE.Float32BufferAttribute(cloth, 2))
		geometry.setIndex(indices)
		geometry.computeBoundingSphere()
		return geometry
	}

	/**
	 * Movimento di un vertice: la media dei cubetti che lo toccano, così due cubetti
	 * vicini non si staccano mai e la stoffa resta attaccata al legno.
	 */
	private clothAt(x: number, y: number, z: number): [number, number] {
		let sail = 0
		let flag = 0
		let solid = 0
		for (let i = 0; i < 8; i++) {
			const c = this.get(x - (i & 1), y - ((i >> 1) & 1), z - (i >> 2))
			if (!c) continue
			solid++
			sail += (c >>> 24) & 15
			flag += c >>> 28
		}
		return [sail / solid / 15, flag / solid / 15]
	}

	/** Scurisce gli angoli chiusi: dà volume senza costare nulla mentre si gioca. */
	private occlusion(x: number, y: number, z: number, [nx, ny, nz]: Vec, [cx, cy, cz]: Vec) {
		x += nx
		y += ny
		z += nz
		const dx = cx * 2 - 1
		const dy = cy * 2 - 1
		const dz = cz * 2 - 1
		const full = (ax: number, ay: number, az: number) => (this.get(x + ax, y + ay, z + az) ? 1 : 0)
		const around = nx
			? full(0, dy, 0) + full(0, 0, dz) + full(0, dy, dz)
			: ny
				? full(dx, 0, 0) + full(0, 0, dz) + full(dx, 0, dz)
				: full(dx, 0, 0) + full(0, dy, 0) + full(dx, dy, 0)
		return 1 - 0.11 * around
	}
}

type Vec = [number, number, number]

const FACES: { normal: Vec; corners: Vec[] }[] = [
	{ normal: [1, 0, 0], corners: [[1, 0, 0], [1, 1, 0], [1, 1, 1], [1, 0, 1]] },
	{ normal: [-1, 0, 0], corners: [[0, 0, 1], [0, 1, 1], [0, 1, 0], [0, 0, 0]] },
	{ normal: [0, 1, 0], corners: [[0, 1, 1], [1, 1, 1], [1, 1, 0], [0, 1, 0]] },
	{ normal: [0, -1, 0], corners: [[0, 0, 0], [1, 0, 0], [1, 0, 1], [0, 0, 1]] },
	{ normal: [0, 0, 1], corners: [[0, 0, 1], [1, 0, 1], [1, 1, 1], [0, 1, 1]] },
	{ normal: [0, 0, -1], corners: [[1, 0, 0], [0, 0, 0], [0, 1, 0], [1, 1, 0]] },
]

/** Numero pseudo-casuale fisso tra 0 e 1 per una coordinata. */
export function hash(x: number, y: number, z = 0) {
	let h = Math.imul(x | 0, 374761393) ^ Math.imul(y | 0, 668265263) ^ Math.imul(z | 0, 2147483647)
	h = Math.imul(h ^ (h >>> 13), 1274126177)
	return ((h ^ (h >>> 16)) >>> 0) / 4294967296
}

/** Rumore morbido tra 0 e 1. */
export function noise(x: number, y: number) {
	const ix = Math.floor(x)
	const iy = Math.floor(y)
	const fx = x - ix
	const fy = y - iy
	const sx = fx * fx * (3 - 2 * fx)
	const sy = fy * fy * (3 - 2 * fy)
	const top = hash(ix, iy) * (1 - sx) + hash(ix + 1, iy) * sx
	const bottom = hash(ix, iy + 1) * (1 - sx) + hash(ix + 1, iy + 1) * sx
	return top * (1 - sy) + bottom * sy
}
