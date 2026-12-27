import * as THREE from 'three'

const DURATION = 0.55
const LINES = 4
const CUBES = 9
const MAX = 4

const WATER = [0xf2fbf8, 0xbfe6e6, 0x7cc6cf].map(hex => new THREE.Color(hex))
/** Quanto si schiarisce o scurisce il colore toccato, dalla punta alla coda. */
const TINTS = [1.4, 1, 0.65]

interface Mark {
	at: THREE.Vector3
	age: number
	size: number
	colors: THREE.Color[]
}

/** Quattro linee che scendono lungo un imbuto verso il punto toccato, assottigliandosi. */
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
					// La testa corre verso la punta dell'imbuto e la coda la segue, accorciandosi.
					const along = 1 - t + (i / CUBES) * 0.55 * (1 - t * 0.6)
					const reach = 4.6 * along ** 1.25
					// La parete è quasi dritta vicino alla punta e si apre in alto.
					const height = 4.2 * along ** 0.8
					const thick = (0.85 - (i / CUBES) * 0.55) * (1 - t * 0.7) * size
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
