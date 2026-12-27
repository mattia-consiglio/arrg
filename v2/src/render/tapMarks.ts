import * as THREE from 'three'

const DURATION = 0.55
const LINES = 4
const STEPS = 18
const MAX = 4
/** L'imbuto: quanto è largo in cima, quanto è alto, e quanto è grossa ogni linea. */
const WIDE = 2.7
const HIGH = 1.9
const THICK = 0.34

const FOAM = new THREE.Color(0xf2fbf8)

interface Mark {
	at: THREE.Vector3
	age: number
	size: number
	color: THREE.Color
}

/** Quattro linee piatte che scendono curvandosi verso il punto toccato, come le pareti di un imbuto, e ci scivolano dentro. */
export class TapMarks {
	readonly mesh: THREE.Mesh
	private marks: Mark[] = []
	private readonly geometry = new THREE.BufferGeometry()
	private readonly position = new THREE.BufferAttribute(new Float32Array(MAX * LINES * (STEPS + 1) * 6), 3)
	private readonly color = new THREE.BufferAttribute(new Float32Array(MAX * LINES * (STEPS + 1) * 6), 3)

	constructor() {
		const index: number[] = []
		for (let line = 0; line < MAX * LINES; line++)
			for (let i = 0; i < STEPS; i++) {
				const a = (line * (STEPS + 1) + i) * 2
				index.push(a, a + 1, a + 2, a + 1, a + 3, a + 2)
			}
		this.geometry.setAttribute('position', this.position.setUsage(THREE.DynamicDrawUsage))
		this.geometry.setAttribute('color', this.color.setUsage(THREE.DynamicDrawUsage))
		this.geometry.setIndex(index)
		// Si vede anche dietro a case e alberi.
		this.mesh = new THREE.Mesh(this.geometry, new THREE.MeshBasicMaterial({ name: 'puntatore', vertexColors: true, depthTest: false, transparent: true, side: THREE.DoubleSide }))
		this.mesh.frustumCulled = false
		this.mesh.renderOrder = 5
	}

	/** `ground` è il colore toccato sull'isola, null in mare. */
	add(at: THREE.Vector3, size: number, ground: THREE.Color | null) {
		const color = ground ? ground.clone().multiplyScalar(1.5).lerp(FOAM, 0.25) : FOAM
		this.marks = [...this.marks.slice(1 - MAX), { at, size, age: 0, color }]
	}

	/** `view` è la direzione in cui si guarda: le linee le mostrano sempre la faccia. */
	update(dt: number, view: THREE.Vector3) {
		this.marks = this.marks.filter(mark => (mark.age += dt) < DURATION)
		const [here, next, side] = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()]
		let n = 0
		for (const { at, age, size, color } of this.marks) {
			const t = age / DURATION
			// La punta è già al centro, il capo largo scivola giù e la raggiunge.
			const left = 1 - t * t * (3 - 2 * t)
			for (let line = 0; line < LINES; line++) {
				const angle = (line / LINES) * Math.PI * 2
				/** Un punto della parete: ripida vicino al centro, sempre più distesa verso l'orlo. */
				const wall = (s: number, into: THREE.Vector3) => {
					const reach = WIDE * s ** 1.9 * size
					return into.set(at.x + Math.sin(angle) * reach, at.y + (0.05 + HIGH * (1 - Math.max(0, 1 - s) ** 1.7)) * size, at.z + Math.cos(angle) * reach)
				}
				for (let i = 0; i <= STEPS; i++) {
					const s = (i / STEPS) * left
					wall(s, here)
					side.subVectors(wall(s + 0.02, next), here).cross(view).normalize()
					// Sottile in punta, piena verso l'orlo, con il capo arrotondato.
					const end = Math.min(1, (1 - i / STEPS) * 6)
					const half = (THICK / 2) * size * (0.25 + 0.75 * s) * Math.sqrt(end) * Math.min(1, left * 3)
					for (const k of [-half, half]) {
						this.position.setXYZ(n, here.x + side.x * k, here.y + side.y * k, here.z + side.z * k)
						this.color.setXYZ(n++, color.r, color.g, color.b)
					}
				}
			}
		}
		this.geometry.setDrawRange(0, this.marks.length * LINES * STEPS * 6)
		this.mesh.visible = n > 0
		this.position.needsUpdate = this.color.needsUpdate = true
	}
}
