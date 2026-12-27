import * as THREE from 'three'

/** Colore della luna: la notte scurisce tutta la scena senza nasconderla. */
const MOON = new THREE.Color(0.36, 0.45, 0.78)
/** Il velo si stende dopo il mondo, le luci dopo il velo. */
const VEIL_ORDER = 900
export const GLOW_ORDER = 910

/** Un velo blu su tutto lo schermo, più scuro quando è notte. */
export class Night {
	readonly mesh: THREE.Mesh
	private readonly dark = { value: 0 }

	constructor() {
		const material = new THREE.ShaderMaterial({
			name: 'notte',
			uniforms: { uDark: this.dark, uMoon: { value: MOON } },
			vertexShader: 'void main() { gl_Position = vec4(position.xy, 0.0, 1.0); }',
			fragmentShader: 'uniform float uDark; uniform vec3 uMoon; void main() { gl_FragColor = vec4(mix(vec3(1.0), uMoon, uDark), 1.0); }',
			blending: THREE.MultiplyBlending,
			premultipliedAlpha: true,
			transparent: true,
			depthTest: false,
			depthWrite: false,
		})
		this.mesh = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), material)
		this.mesh.frustumCulled = false
		this.mesh.renderOrder = VEIL_ORDER
	}

	update(dark: number) {
		this.dark.value = dark
		this.mesh.visible = dark > 0.01
	}
}

/** Per ciò che di notte fa luce da sé: si disegna sopra il velo, un filo davanti al suo modello. */
export const lampMaterial = () =>
	new THREE.MeshBasicMaterial({
		color: 0xffd27a, transparent: true, opacity: 0, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1,
	})

let halo: THREE.BufferGeometry | null = null

/** Un alone di luce sull'acqua, a gradini come il resto del mondo. `through` illumina anche il corpo. */
export function glowMesh(color: number, radius: number, through: boolean) {
	if (!halo) {
		const rings = [1, 0.72, 0.46, 0.24]
		halo = new THREE.BufferGeometry()
		const positions: number[] = []
		for (const r of rings)
			for (let i = 0; i < 24; i++) {
				const [a, b] = [i, i + 1].map(k => (k / 24) * Math.PI * 2)
				positions.push(0, 0, 0, Math.sin(a) * r, 0, Math.cos(a) * r, Math.sin(b) * r, 0, Math.cos(b) * r)
			}
		halo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
	}
	const material = new THREE.MeshBasicMaterial({
		color, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, depthTest: !through, side: THREE.DoubleSide,
	})
	const mesh = new THREE.Mesh(halo, material)
	mesh.scale.setScalar(radius)
	mesh.position.y = 0.5
	mesh.renderOrder = GLOW_ORDER
	return { mesh, material }
}
