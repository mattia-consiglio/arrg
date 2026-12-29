import * as THREE from 'three'

/** Un gruppetto di triangoli vicini: dove sta, e quale tratto dell'indice disegnarne. */
export interface Cluster {
	centre: THREE.Vector3
	r: number
	start: number
	count: number
}

/** Lato della casella che un gruppetto riempie, in metri, e quanti triangoli può avere al massimo. */
const CELL = 7
const MOST = 3000

/** Rimette in ordine i triangoli di una geometria perché quelli vicini stiano vicini anche nell'indice. Sono gli stessi triangoli. */
export function clustered(geometry: THREE.BufferGeometry): Cluster[] {
	const at = geometry.getAttribute('position').array
	const { count } = geometry.drawRange
	const all = geometry.getIndex()!.array
	const index = all.subarray(0, Math.min(count, all.length)) as Uint32Array
	const cells = new Map<number, number[]>()
	for (let i = 0; i < index.length; i += 3) {
		const [a, b, c] = [index[i] * 3, index[i + 1] * 3, index[i + 2] * 3]
		const x = Math.floor((at[a] + at[b] + at[c]) / 3 / CELL)
		const z = Math.floor((at[a + 2] + at[b + 2] + at[c + 2]) / 3 / CELL)
		const key = (x + 4096) * 8192 + z + 4096
		const list = cells.get(key)
		if (list) list.push(i)
		else cells.set(key, [i])
	}
	const sorted = new Uint32Array(index.length)
	const clusters: Cluster[] = []
	const point = new THREE.Vector3()
	let n = 0
	for (const key of [...cells.keys()].sort((a, b) => a - b)) {
		const list = cells.get(key)!
		for (let from = 0; from < list.length; from += MOST) {
			const start = n
			const box = new THREE.Box3()
			for (const i of list.slice(from, from + MOST))
				for (let k = 0; k < 3; k++) {
					sorted[n++] = index[i + k]
					box.expandByPoint(point.fromArray(at, index[i + k] * 3))
				}
			const { center: centre, radius: r } = box.getBoundingSphere(new THREE.Sphere())
			clusters.push({ centre, r, start, count: n - start })
		}
	}
	geometry.setIndex(new THREE.BufferAttribute(sorted, 1))
	geometry.setDrawRange(0, Infinity)
	return clusters
}

interface MultiDraw {
	multiDrawElementsWEBGL(mode: number, counts: Int32Array, from: number, type: number, offsets: Int32Array, start: number, draws: number): void
}

/** WebGL a fondo: il processore sceglie i gruppetti inquadrati, e tutti i tratti partono con un comando solo. */
export function culledMesh(geometry: THREE.BufferGeometry, material: THREE.Material, clusters: Cluster[]) {
	const mesh = new THREE.Mesh(geometry, material)
	const [counts, offsets] = [new Int32Array(clusters.length), new Int32Array(clusters.length)]
	const [frustum, matrix, sphere] = [new THREE.Frustum(), new THREE.Matrix4(), new THREE.Sphere()]
	let runs = 0
	const choose = (camera: THREE.Camera) => {
		frustum.setFromProjectionMatrix(matrix.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse))
		runs = 0
		let end = -1
		for (const { centre, r, start, count } of clusters) {
			sphere.center.copy(centre)
			sphere.radius = r
			if (!frustum.intersectsSphere(sphere)) continue
			// Due gruppetti di fila sono un tratto solo.
			if (start === end) counts[runs - 1] += count
			else {
				counts[runs] = count
				offsets[runs++] = start * 4
			}
			end = start + count
		}
		// Il primo tratto lo disegna three.js, che intanto prepara tutto.
		geometry.setDrawRange(runs ? offsets[0] / 4 : 0, runs ? counts[0] : 0)
	}
	const rest = (renderer: THREE.WebGLRenderer) => {
		geometry.setDrawRange(0, Infinity)
		if (runs < 2) return
		const gl = renderer.getContext() as WebGL2RenderingContext
		const many = renderer.extensions.get('WEBGL_multi_draw') as MultiDraw | null
		if (many) many.multiDrawElementsWEBGL(gl.TRIANGLES, counts, 1, gl.UNSIGNED_INT, offsets, 1, runs - 1)
		else for (let i = 1; i < runs; i++) gl.drawElements(gl.TRIANGLES, counts[i], gl.UNSIGNED_INT, offsets[i])
	}
	mesh.onBeforeRender = (_, __, camera) => choose(camera)
	mesh.onBeforeShadow = (_, __, ___, camera) => choose(camera)
	mesh.onAfterRender = mesh.onAfterShadow = renderer => rest(renderer)
	return mesh
}
