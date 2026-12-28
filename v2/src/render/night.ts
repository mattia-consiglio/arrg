import * as THREE from 'three'

/** Colore della luna: la notte scurisce tutta la scena senza nasconderla. */
const MOON = new THREE.Color(0.36, 0.45, 0.78)
/** Il velo si stende dopo il mondo, le luci dopo il velo. */
const VEIL_ORDER = 900
export const GLOW_ORDER = 910

/** Un velo blu su tutto lo schermo, più scuro quando è notte e più leggero dove arriva la luce delle lampade. */
export class Night {
	readonly mesh: THREE.Mesh
	private readonly dark = { value: 0 }

	constructor(lights: THREE.Texture) {
		const material = new THREE.ShaderMaterial({
			name: 'notte',
			uniforms: { uDark: this.dark, uMoon: { value: MOON }, uLights: { value: lights } },
			vertexShader: 'varying vec2 vAt; void main() { vAt = position.xy * 0.5 + 0.5; gl_Position = vec4(position.xy, 0.0, 1.0); }',
			fragmentShader: `
			uniform float uDark;
			uniform vec3 uMoon;
			uniform sampler2D uLights;
			varying vec2 vAt;
			void main() {
				vec3 light = texture2D(uLights, vAt).rgb;
				// Vicino a una lampada l'azzurro della luna lascia il posto al colore della fiamma.
				vec3 night = uMoon * (1.0 - 0.3 * max(light.r, max(light.g, light.b))) + light;
				gl_FragColor = vec4(mix(vec3(1.0), min(night, 1.0), uDark), 1.0);
			}`,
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
		name: 'finestre accese', color: 0xffd27a, transparent: true, opacity: 0, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1,
	})

let halo: THREE.BufferGeometry | null = null

/**
 * Un alone di luce sull'acqua, che sfuma piano verso il bordo. `through` illumina anche il corpo.
 * Va steso in piano: inclinato con il mostro entrerebbe nel mare, e la luce finirebbe di netto lungo una riga.
 */
export function glowMesh(color: number, radius: number, through: boolean) {
	if (!halo) {
		halo = new THREE.RingGeometry(0.001, 1, 48, 12).rotateX(-Math.PI / 2)
		const at = halo.getAttribute('position')
		const light = Array.from({ length: at.count }, (_, i) => (1 - Math.min(1, Math.hypot(at.getX(i), at.getZ(i)))) ** 3)
		halo.setAttribute('color', new THREE.Float32BufferAttribute(light.flatMap(v => [v, v, v]), 3))
	}
	const material = new THREE.MeshBasicMaterial({
		name: "aloni sull'acqua", color, vertexColors: true, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, depthTest: !through, side: THREE.DoubleSide,
	})
	const mesh = new THREE.Mesh(halo, material)
	mesh.scale.setScalar(radius)
	mesh.renderOrder = GLOW_ORDER
	return { mesh, material }
}
