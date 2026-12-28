import * as THREE from 'three'
import type { Particles } from './particles'
import { GLOW_ORDER } from './night'

const MAX_BOLTS = 40
const JOINTS = 14
/** Ogni scarica è disegnata due volte: un alone largo e un filo bianco dentro. */
const LAYERS = [{ wide: 0.2, color: [0.1, 0.45, 0.7] }, { wide: 0.05, color: [0.75, 1, 1] }]

/** Scosse elettriche: saette spezzate che cambiano forma di continuo. */
export class Bolts {
	readonly mesh: THREE.Mesh
	private readonly positions = new Float32Array(MAX_BOLTS * JOINTS * 2 * LAYERS.length * 3)
	private readonly colors = new Float32Array(this.positions.length)
	private readonly geometry = new THREE.BufferGeometry()
	private count = 0
	private readonly along = new THREE.Vector3()
	private readonly side = new THREE.Vector3()

	constructor() {
		const index: number[] = []
		for (let strip = 0; strip < MAX_BOLTS * LAYERS.length; strip++)
			for (let i = 0; i < JOINTS - 1; i++) {
				const a = (strip * JOINTS + i) * 2
				index.push(a, a + 1, a + 2, a + 2, a + 1, a + 3)
			}
		this.geometry.setAttribute('position', new THREE.BufferAttribute(this.positions, 3))
		this.geometry.setAttribute('color', new THREE.BufferAttribute(this.colors, 3))
		this.geometry.setIndex(index)
		this.mesh = new THREE.Mesh(this.geometry, new THREE.MeshBasicMaterial({ name: 'scosse', vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }))
		this.mesh.frustumCulled = false
		this.mesh.renderOrder = GLOW_ORDER
	}

	clear() {
		this.count = 0
	}

	/** Una saetta tra due punti. `view` è la direzione in cui si guarda. */
	add(from: THREE.Vector3, to: THREE.Vector3, view: THREE.Vector3, power: number) {
		if (this.count >= MAX_BOLTS) return
		this.along.subVectors(to, from)
		const length = this.along.length()
		this.side.crossVectors(this.along, view).normalize()
		const bends = Array.from({ length: JOINTS }, (_, i) => (i && i < JOINTS - 1 ? (Math.random() - 0.5) * Math.min(1.8, length * 0.28) : 0))
		const lifts = bends.map(v => (v ? (Math.random() - 0.5) * Math.min(1, length * 0.16) : 0))
		LAYERS.forEach(({ wide, color }, layer) => {
			const base = (this.count * LAYERS.length + layer) * JOINTS * 2
			for (let i = 0; i < JOINTS; i++) {
				const t = i / (JOINTS - 1)
				for (const k of [0, 1]) {
					const at = (base + i * 2 + k) * 3
					const off = bends[i] + (k ? wide : -wide) * (1 - t * 0.5) * (0.6 + power * 0.6)
					this.positions[at] = from.x + this.along.x * t + this.side.x * off
					this.positions[at + 1] = from.y + this.along.y * t + this.side.y * off + lifts[i]
					this.positions[at + 2] = from.z + this.along.z * t + this.side.z * off
					for (let c = 0; c < 3; c++) this.colors[at + c] = color[c] * power
				}
			}
		})
		this.count++
	}

	flush() {
		this.mesh.visible = this.count > 0
		if (!this.count) return
		this.geometry.setDrawRange(0, this.count * LAYERS.length * (JOINTS - 1) * 6)
		this.geometry.attributes.position.needsUpdate = this.geometry.attributes.color.needsUpdate = true
	}
}

const MAX_DROPS = 12

/** Palle d'acido: una massa densa che ribolle, con vene scure, bolle e il bordo che brilla. */
export class Acid {
	readonly mesh: THREE.InstancedMesh
	private readonly uniforms = { uTime: { value: 0 } }
	private readonly place = new THREE.Object3D()
	private readonly last = new Map<number, THREE.Vector3>()
	private seen = new Set<number>()
	private n = 0

	constructor() {
		const material = new THREE.ShaderMaterial({
			name: 'acido',
			uniforms: this.uniforms,
			transparent: true,
			vertexShader: `
				uniform float uTime;
				varying vec3 vAt;
				varying vec3 vNormalAt;
				float swell(vec3 p, float seed) {
					return sin(p.x * 5.1 + uTime * 9.0 + seed) * sin(p.y * 4.3 - uTime * 7.0 + seed) * 0.11
						+ sin(p.z * 9.0 + p.x * 6.0 - uTime * 11.0) * 0.05;
				}
				void main() {
					float seed = instanceMatrix[3].x * 0.2;
					vec3 p = position * (1.0 + swell(position, seed));
					// Dietro si allunga appena, come una goccia pesante.
					float tail = smoothstep(0.0, -1.0, position.z);
					p.xy *= 1.0 - tail * 0.3;
					p.z -= tail * (0.35 + 0.12 * sin(uTime * 14.0 + position.x * 6.0));
					vec4 at = instanceMatrix * vec4(p, 1.0);
					vAt = position;
					vNormalAt = mat3(viewMatrix) * normalize(mat3(instanceMatrix) * position);
					gl_Position = projectionMatrix * viewMatrix * at;
				}`,
			fragmentShader: `
				uniform float uTime;
				varying vec3 vAt;
				varying vec3 vNormalAt;
				void main() {
					vec3 n = normalize(vNormalAt);
					float rim = 1.0 - abs(n.z);
					vec3 q = vAt * 3.2 + vec3(0.0, -uTime * 0.8, uTime * 1.6);
					float vein = abs(sin(q.x * 1.7 + sin(q.y * 2.1 + q.z)) + sin(q.y * 1.9 + sin(q.z * 1.7)) * 0.8);
					vec3 color = mix(vec3(0.05, 0.16, 0.01), vec3(0.30, 0.66, 0.03), smoothstep(0.05, 1.25, vein));
					vec3 cell = fract(vAt * 3.5 + vec3(0.0, uTime * 0.35, 0.0)) - 0.5;
					float bubble = length(cell);
					color = mix(color, vec3(0.85, 1.0, 0.35), smoothstep(0.30, 0.25, bubble) * smoothstep(0.17, 0.23, bubble));
					color += vec3(0.62, 0.95, 0.12) * pow(rim, 3.2) * 0.9;
					float shine = pow(max(0.0, dot(n, normalize(vec3(-0.35, 0.65, 0.7)))), 34.0);
					gl_FragColor = vec4(color + vec3(0.95, 1.0, 0.8) * shine, mix(0.97, 0.8, rim));
					#include <colorspace_fragment>
				}`,
		})
		this.mesh = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 5), material, MAX_DROPS)
		this.mesh.frustumCulled = false
		this.mesh.count = 0
		this.mesh.renderOrder = GLOW_ORDER
	}

	begin(time: number) {
		this.uniforms.uTime.value = time
		this.n = 0
		this.seen = new Set()
	}

	add(id: number, x: number, y: number, z: number, size: number, particles: Particles | null) {
		this.seen.add(id)
		if (this.n >= MAX_DROPS) return
		const before = this.last.get(id)
		this.place.position.set(x, y, z)
		if (before && before.distanceToSquared(this.place.position) > 1e-6) this.place.lookAt(x * 2 - before.x, y * 2 - before.y, z * 2 - before.z)
		this.place.scale.setScalar(size)
		this.place.updateMatrix()
		this.mesh.setMatrixAt(this.n++, this.place.matrix)
		if (before) before.set(x, y, z)
		else this.last.set(id, new THREE.Vector3(x, y, z))
		particles?.drip(x, y, z, size)
	}

	end() {
		for (const id of this.last.keys()) if (!this.seen.has(id)) this.last.delete(id)
		this.mesh.count = this.n
		this.mesh.instanceMatrix.needsUpdate = true
	}
}
