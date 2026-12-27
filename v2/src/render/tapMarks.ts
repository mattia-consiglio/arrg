import * as THREE from 'three'

const DURATION = 0.55
const LINES = 4
const CUBES = 6
const MAX = 4

const WATER = [0xf2fbf8, 0xbfe6e6, 0x7cc6cf]
const EARTH = [0xe3c48a, 0xb58550, 0x7d5632]

interface Mark {
	at: THREE.Vector3
	age: number
	size: number
	colors: number[]
}

/** Quattro linee che corrono dall'esterno verso il punto toccato, assottigliandosi. */
export class TapMarks {
	readonly mesh: THREE.InstancedMesh
	private marks: Mark[] = []
	private readonly matrix = new THREE.Matrix4()
	private readonly color = new THREE.Color()

	constructor() {
		this.mesh = new THREE.InstancedMesh(
			new THREE.BoxGeometry(1, 0.3, 1),
			// Si vede anche dietro a case e alberi.
			new THREE.MeshBasicMaterial({ depthTest: false, transparent: true }),
			MAX * LINES * CUBES,
		)
		this.mesh.setColorAt(0, this.color)
		this.mesh.frustumCulled = false
		this.mesh.renderOrder = 5
	}

	add(at: THREE.Vector3, size: number, land: boolean) {
		this.marks = [...this.marks.slice(1 - MAX), { at, size, age: 0, colors: land ? EARTH : WATER }]
	}

	update(dt: number) {
		this.marks = this.marks.filter(mark => (mark.age += dt) < DURATION)
		let n = 0
		for (const { at, age, size, colors } of this.marks)
			for (let line = 0; line < LINES; line++) {
				const angle = (line / LINES) * Math.PI * 2
				for (let i = 0; i < CUBES; i++) {
					const t = Math.min(1, age / DURATION)
					// La linea corre verso il centro, si accorcia e si assottiglia, più sottile in coda.
					const reach = (4.2 * (1 - t) ** 1.6 + 0.5 + i * 0.5 * (1 - t * 0.7)) * size
					const thick = (1 - i * 0.12) * (1 - t * 0.8) * size
					this.matrix.makeScale(thick, thick, thick)
					this.matrix.setPosition(at.x + Math.sin(angle) * reach, at.y + 0.1, at.z + Math.cos(angle) * reach)
					this.mesh.setMatrixAt(n, this.matrix)
					this.mesh.setColorAt(n++, this.color.setHex(colors[i >> 1]))
				}
			}
		this.mesh.count = n
		this.mesh.instanceMatrix.needsUpdate = true
		this.mesh.instanceColor!.needsUpdate = true
	}
}
