import * as THREE from 'three'

const DURATION = 0.5
const LINES = 4
const CUBES = 10
const MAX = 4

const WATER = [0xf2fbf8, 0xbfe6e6, 0x7cc6cf].map(hex => new THREE.Color(hex))
/** Quanto si schiarisce o scurisce il colore toccato, dalla parte larga alla punta. */
const TINTS = [1.4, 1, 0.65]

interface Mark {
	at: THREE.Vector3
	age: number
	size: number
	colors: THREE.Color[]
}

/** Quattro gocce raso terra, larghe fuori e con la punta verso il punto toccato: si stringono fino a sparirci dentro. */
export class TapMarks {
	readonly mesh: THREE.InstancedMesh
	private marks: Mark[] = []
	private readonly matrix = new THREE.Matrix4()

	constructor() {
		this.mesh = new THREE.InstancedMesh(
			new THREE.BoxGeometry(1, 1, 1),
			// Si vede anche dietro a case e alberi.
			new THREE.MeshBasicMaterial({ depthTest: false, transparent: true }),
			MAX * LINES * CUBES,
		)
		this.mesh.setColorAt(0, WATER[0])
		this.mesh.frustumCulled = false
		this.mesh.renderOrder = 5
	}

	/** `ground` è il colore toccato sull'isola, null in mare. */
	add(at: THREE.Vector3, size: number, ground: THREE.Color | null) {
		const colors = ground ? TINTS.map(tint => ground.clone().multiplyScalar(tint)) : WATER
		this.marks = [...this.marks.slice(1 - MAX), { at, size, age: 0, colors }]
	}

	update(dt: number) {
		this.marks = this.marks.filter(mark => (mark.age += dt) < DURATION)
		let n = 0
		for (const { at, age, size, colors } of this.marks)
			for (let line = 0; line < LINES; line++) {
				const angle = (line / LINES) * Math.PI * 2
				for (let i = 0; i < CUBES; i++) {
					const t = Math.min(1, age / DURATION)
					// La goccia arriva al punto e lì si accorcia: la punta è già al centro, la parte larga la raggiunge.
					const left = 1 - t * t * (3 - 2 * t)
					const wide = 1 - i / (CUBES - 1)
					const reach = (0.35 + wide * 2.1) * left
					const height = 0.2 + wide * wide * 0.7 * left
					const thick = (0.14 + 0.72 * wide ** 1.3) * left * size
					this.matrix.makeScale(thick, thick, thick)
					this.matrix.setPosition(
						at.x + Math.sin(angle) * reach * size,
						at.y + height * size,
						at.z + Math.cos(angle) * reach * size,
					)
					this.mesh.setMatrixAt(n, this.matrix)
					this.mesh.setColorAt(n++, colors[Math.floor((i / CUBES) * colors.length)])
				}
			}
		this.mesh.count = n
		this.mesh.instanceMatrix.needsUpdate = true
		this.mesh.instanceColor!.needsUpdate = true
	}
}
