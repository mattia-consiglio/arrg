import * as THREE from 'three'
import { atomicAdd, atomicStore, attribute, cos, faceDirection, Fn, If, instancedArray, instanceIndex, normalGeometry, positionGeometry, renderGroup, select, sin, storage, transformNormalToView, uint, uniform, uniformArray, vec3, vec4 } from 'three/tsl'
import { BundleGroup, IndirectStorageBufferAttribute, MeshPhongNodeMaterial, StorageBufferAttribute, type Node } from 'three/webgpu'
import type { Cluster } from './clusters'
import type { Engine } from './engines'

/** WebGPU sfruttato a fondo: ciò che WebGL non sa fare. */

/** Il livello di ciò che si vede solo dal sole: la visuale non lo disegna, l'ombra sì. */
const SUNNY = 1

/** I comandi per disegnare questi oggetti si registrano una volta sola. `still`: nessuno di loro si muove. */
export function recorded(scene: THREE.Scene, still: boolean) {
	const group = new BundleGroup()
	;(group as unknown as { static: boolean }).static = still
	for (const thing of scene.children.filter(c => (c as THREE.Mesh).isMesh)) {
		thing.frustumCulled = false
		group.add(thing)
	}
	scene.add(group)
}

/** Persone con le pose già pronte sulla scheda video. Restituisce ciò che va fatto prima di ogni fotogramma: dire a che punto sono. */
export function walkedByCard(scene: THREE.Scene, baked: Map<THREE.InstancedMesh, Float32Array[]>) {
	const stride = uniform(0, 'uint').setGroup(renderGroup)
	for (const [mesh, poses] of baked) {
		const { count } = mesh
		const all = new Float32Array(poses.length * count * 16)
		poses.forEach((pose, i) => all.set(pose, i * count * 16))
		const tints = new Float32Array(count * 4)
		for (let i = 0; i < count; i++) tints.set(mesh.instanceColor!.array.subarray(i * 3, i * 3 + 3), i * 4)
		const material = new MeshPhongNodeMaterial({ side: THREE.DoubleSide, shadowSide: THREE.DoubleSide, shininess: 34, specular: 0x6f7f86 })
		const pose = storage(new StorageBufferAttribute(all, 16), 'mat4').element(stride.mul(count).add(instanceIndex)).toVar()
		material.positionNode = pose.mul(vec4(positionGeometry, 1)).xyz
		material.normalNode = transformNormalToView(pose.mul(vec4(normalGeometry, 0)).xyz).toVarying().mul(faceDirection)
		material.colorNode = (attribute('color', 'vec3') as Node<'vec3'>).mul(instancedArray(tints, 'vec4').element(instanceIndex).xyz.toVarying())
		const walker = Object.assign(new THREE.Mesh(mesh.geometry, material), { count, castShadow: mesh.castShadow, receiveShadow: true })
		mesh.removeFromParent()
		scene.add(walker)
	}
	recorded(scene, false)
	const { length } = [...baked.values()][0]
	return (n: number) => void (stride.value = n % length)
}

type Sphere = Node<'vec4'>
/** Una visuale, come la vede un calcolo sulla scheda video: dice se una palla è inquadrata. */
function gate() {
	const planes = uniformArray(Array.from({ length: 6 }, () => new THREE.Vector4()), 'vec4')
	const [frustum, matrix] = [new THREE.Frustum(), new THREE.Matrix4()]
	return {
		look(camera: THREE.Camera) {
			camera.updateMatrixWorld()
			frustum.setFromProjectionMatrix(matrix.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse), camera.coordinateSystem)
			frustum.planes.forEach(({ normal, constant }, i) => (planes.array![i] as THREE.Vector4).set(normal.x, normal.y, normal.z, constant))
		},
		sees(ball: Sphere) {
			const inside = (i: number) => {
				const plane = planes.element(i) as unknown as Sphere
				return plane.xyz.dot(ball.xyz).add(plane.w).greaterThanEqual(ball.w.negate())
			}
			return [1, 2, 3, 4, 5].reduce((all, i) => all.and(inside(i)) as typeof all, inside(0))
		},
	}
}

/** Le due visuali di una scena: quella di chi gioca e quella del sole. Vanno aggiornate prima di ogni fotogramma. */
function gates(camera: THREE.Camera, sun: THREE.DirectionalLight) {
	const [mine, suns] = [gate(), gate()]
	sun.shadow.camera.layers.set(SUNNY)
	const look = () => {
		mine.look(camera)
		sun.updateMatrixWorld()
		sun.target.updateMatrixWorld()
		sun.shadow.updateMatrices(sun)
		suns.look(sun.shadow.camera)
	}
	return { mine, suns, look }
}

/**
 * Modelli fermi, a gruppetti: la scheda video decide quali sono inquadrati, e i comandi per disegnarli sono già registrati.
 * Restituisce ciò che va fatto prima di ogni fotogramma.
 */
export function culledByCard(scene: THREE.Scene, camera: THREE.Camera, sun: THREE.DirectionalLight, models: { geometry: THREE.BufferGeometry; material: THREE.Material; clusters: Cluster[] }[]) {
	const { mine, suns, look } = gates(camera, sun)
	const all = models.flatMap(m => m.clusters)
	const balls = instancedArray(new Float32Array(all.flatMap(({ centre, r }) => [centre.x, centre.y, centre.z, r])), 'vec4')
	const group = new BundleGroup()
	const passes = ([[mine, false], [suns, true]] as const).map(([side, sunny]) => {
		const commands = new IndirectStorageBufferAttribute(new Uint32Array(all.flatMap(({ start, count }) => [count, 1, start, 0, 0])), 1)
		let first = 0
		for (const { geometry, material, clusters } of models) {
			const own = new THREE.BufferGeometry()
			for (const [name, values] of Object.entries(geometry.attributes)) own.setAttribute(name, values)
			own.setIndex(geometry.getIndex())
			own.setIndirect(commands, clusters.map((_, i) => (first + i) * 20))
			first += clusters.length
			const mesh = new THREE.Mesh(own, material)
			mesh.frustumCulled = false
			mesh.castShadow = sunny
			mesh.receiveShadow = !sunny
			if (sunny) mesh.layers.set(SUNNY)
			group.add(mesh)
		}
		const list = storage(commands, 'uint')
		return Fn(() => {
			list.element(instanceIndex.mul(5).add(1)).assign(select(side.sees(balls.element(instanceIndex)), uint(1), uint(0)))
		})().compute(all.length)
	})
	scene.add(group)
	return (engine: Engine) => {
		look()
		for (const pass of passes) engine.compute!(pass)
	}
}

/** Tante copie dello stesso modello, ferme: la scheda video tiene l'elenco di quelle inquadrate. `spots`: x, y, z e giro di ognuna. */
export function crowdByCard(scene: THREE.Scene, camera: THREE.Camera, sun: THREE.DirectionalLight, models: { geometry: THREE.BufferGeometry; spots: number[] }[]) {
	const { mine, suns, look } = gates(camera, sun)
	const passes = models.flatMap(({ geometry, spots }) => {
		geometry.computeBoundingSphere()
		const { center, radius } = geometry.boundingSphere!
		// La palla attorno all'asse: vale comunque sia girata la pianta.
		const reach = radius + Math.hypot(center.x, center.z)
		const total = spots.length / 4
		const places = instancedArray(new Float32Array(spots), 'vec4')
		return ([[mine, false], [suns, true]] as const).flatMap(([side, sunny]) => {
			const seen = instancedArray(total, 'uint')
			const command = new IndirectStorageBufferAttribute(new Uint32Array([geometry.getIndex()!.count, 0, 0, 0, 0]), 1)
			const slots = storage(command, 'uint').toAtomic()
			const own = new THREE.BufferGeometry()
			for (const [name, values] of Object.entries(geometry.attributes)) own.setAttribute(name, values)
			own.setIndex(geometry.getIndex())
			own.setIndirect(command)
			const material = new MeshPhongNodeMaterial({ side: THREE.DoubleSide, shadowSide: THREE.DoubleSide, shininess: 34, specular: 0x6f7f86 })
			material.colorNode = attribute('color', 'vec3') as Node<'vec3'>
			const place = places.element(seen.element(instanceIndex))
			const turned = (v: Node<'vec3'>) => {
				const [s, c] = [sin(place.w), cos(place.w)]
				return vec3(v.x.mul(c).add(v.z.mul(s)), v.y, v.z.mul(c).sub(v.x.mul(s)))
			}
			material.positionNode = turned(positionGeometry).add(place.xyz)
			material.normalNode = transformNormalToView(turned(normalGeometry)).toVarying().mul(faceDirection)
			const mesh = new THREE.Mesh(own, material)
			mesh.frustumCulled = false
			mesh.castShadow = sunny
			mesh.receiveShadow = !sunny
			if (sunny) mesh.layers.set(SUNNY)
			scene.add(mesh)
			const empty = Fn(() => {
				atomicStore(slots.element(1), uint(0))
			})().compute(1)
			const fill = Fn(() => {
				const spot = places.element(instanceIndex)
				const ball = vec4(spot.x, spot.y.add(center.y), spot.z, reach)
				If(side.sees(ball), () => {
					seen.element(atomicAdd(slots.element(1), uint(1))).assign(instanceIndex)
				})
			})().compute(total)
			return [empty, fill]
		})
	})
	return (engine: Engine) => {
		look()
		for (const pass of passes) engine.compute!(pass)
	}
}
