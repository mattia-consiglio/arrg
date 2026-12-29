import * as THREE from 'three'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { Cast, CAST_OUT, drawPerson, loadOf, lookOf, PACE, SPREAD, type Gesture } from './figures'
import { gaze, SUN } from './gaze'
import type { IslandMaterials } from './islandSkin'
import { HIP } from './body'

const camera = new THREE.OrthographicCamera(-20, 20, 12, -12, 1, 500)
/** Guarda il punto (0, 0, 0) da un'altezza e da un lato, e dice se un punto è inquadrato. */
const look = (pitch: number, yaw: number, shadows: boolean) => {
	camera.position.set(Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch)).multiplyScalar(200)
	camera.lookAt(0, 0, 0)
	camera.updateMatrixWorld()
	const frustum = new THREE.Frustum().setFromProjectionMatrix(new THREE.Matrix4().multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse))
	gaze.at(frustum, shadows)
	return (p: THREE.Vector3) => frustum.containsPoint(p)
}

describe('che cosa è inquadrato', () => {
	afterEach(() => gaze.everywhere())

	it('non scarta mai chi si vede, né chi fa ombra dove si guarda, da qualunque parte', () => {
		const p = new THREE.Vector3()
		let [seen, shaded, spared] = [0, 0, 0]
		for (const pitch of [0.23, 0.6, 1.1]) for (let yaw = 0; yaw < 6; yaw += 0.7) for (const shadows of [true, false]) {
			const inside = look(pitch, yaw, shadows)
			for (let x = -70; x <= 70; x += 5) for (let z = -70; z <= 70; z += 5) for (const y of [0, 2, 14]) {
				const kept = gaze.meets(x, y, z, 1)
				const shows = inside(p.set(x, y, z))
				const casts = shadows && [0, 0.25, 0.5, 0.75, 1].some(t => inside(p.set(x - (SUN.x * y * t) / SUN.y, y * (1 - t), z - (SUN.z * y * t) / SUN.y)))
				if (shows || casts) expect(kept).toBe(true)
				if (shows) seen++
				else if (casts) shaded++
				if (!kept) spared++
			}
		}
		expect(seen).toBeGreaterThan(1000)
		expect(shaded).toBeGreaterThan(50)
		// E ciò che sta altrove si risparmia davvero.
		expect(spared).toBeGreaterThan(seen * 3)
	})

	it('nessuno sporge dallo spazio che gli si dà, con niente in mano, con un carico o con un attrezzo', () => {
		const plain = new THREE.MeshBasicMaterial()
		const cast = new Cast({ solid: plain, shadow: plain, clothes: () => ({ solid: plain, shadow: plain }) } as unknown as IslandMaterials)
		const middle = new THREE.Vector3()
		const at = new THREE.Vector3(0, HIP, 0)
		let far = 0
		let rod = 0
		const put = cast.put.bind(cast)
		vi.spyOn(cast, 'put').mockImplementation((part, matrix, hex) => {
			const { center, radius } = cast['parts'][part].geometry.boundingSphere!
			const out = middle.copy(center).applyMatrix4(matrix).distanceTo(at) + radius * matrix.getMaxScaleOnAxis()
			if (part === 'rod') rod = Math.max(rod, out)
			else far = Math.max(far, out)
			put(part, matrix, hex)
		})
		const march = { phase: 0.2, reach: 0.34, duty: 0.6 } as Parameters<typeof drawPerson>[2]['march']
		const goods = ['food', 'iron', 'grain', 'cane', 'flour', 'cloth', 'wood', 'plank', 'cannon', 'water', 'ration', 'ingot', 'jewel', 'tool'] as Parameters<typeof loadOf>[0][]
		for (const woman of [true, false]) for (let beat = 0; beat < 1; beat += 0.05) {
			const person = { ...lookOf(1), size: 1, broad: 1, woman }
			cast.begin()
			for (const gesture of Object.keys(PACE) as Gesture[]) drawPerson(cast, person, { x: 0, y: 0, z: 0, heading: 0, march, gesture, beat, load: null })
			cast.begin()
			for (const good of goods) drawPerson(cast, person, { x: 0, y: 0, z: 0, heading: 0, march, gesture: null, beat, load: loadOf(good) })
		}
		expect(far).toBeGreaterThan(1)
		expect(far).toBeLessThan(SPREAD)
		expect(rod).toBeLessThan(CAST_OUT)
	})
})
