import * as THREE from 'three'
import { FOAM_FIELD, foam } from './foam'

const MAX = 32
const LIFE = 2.6

const VERTEX = `
attribute vec4 aSpot;
attribute float aPower;
uniform float uTime;
varying vec2 vSea;
varying vec2 vAt;
varying float vAge;
varying float vPower;
void main() {
	vAge = (uTime - aSpot.z) / ${LIFE.toFixed(1)};
	vPower = aPower;
	vAt = position.xy * (3.2 + aPower * 3.4);
	vSea = aSpot.xy + vAt;
	float far = length(vAt);
	// L'acqua spinta via si alza davvero, in un anello che si allarga.
	float ring = (far - (0.5 + vAge * (4.2 + aPower * 3.0))) / 0.55;
	float high = exp(-ring * ring) * aPower * 0.55 * max(0.0, 1.0 - vAge * 1.7);
	gl_Position = projectionMatrix * viewMatrix * vec4(vSea.x, 0.06 + high, vSea.y, 1.0);
}`

const FRAGMENT = `
varying vec2 vSea;
varying vec2 vAt;
varying float vAge;
varying float vPower;
${FOAM_FIELD}
void main() {
	float far = length(vAt);
	float front = 0.5 + vAge * (4.2 + vPower * 3.0);
	float ring = (far - front) / (0.42 + vAge * 0.9);
	float crest = exp(-ring * ring);
	float left = 1.0 - vAge;
	vec4 color = lightOf(slopeOf(crest * 0.55 * vPower * left, vSea));
	// Dentro l'anello l'acqua ribolle bianca, poi la schiuma si apre e sparisce.
	float inside = 1.0 - smoothstep(front * 0.55, front, far);
	float amount = max(crest * (1.0 - vAge * 1.9), inside * (1.05 - vAge * 1.15)) * min(1.0, 0.6 + vPower * 0.4);
	color = over(color, vec4(0.150, 0.500, 0.530, inside * left * 0.4));
	color = over(color, vec4(0.820, 0.920, 0.910, lace(vSea, max(0.0, amount)) * 0.94));
	color.a *= smoothstep(0.0, 0.25, left) * (1.0 - smoothstep(0.85, 1.0, far / (3.2 + vPower * 3.4)));
	gl_FragColor = color;
	#include <colorspace_fragment>
}`

/** I segni che un colpo lascia sull'acqua: un anello che si alza e si allarga, e la schiuma che ribolle in mezzo. */
export class Splashes {
	readonly mesh: THREE.Mesh
	private readonly geometry = new THREE.InstancedBufferGeometry()
	private readonly spot = new THREE.InstancedBufferAttribute(new Float32Array(MAX * 4).fill(-1e3), 4)
	private readonly power = new THREE.InstancedBufferAttribute(new Float32Array(MAX), 1)
	private readonly time = { value: 0 }
	private next = 0
	private last = -1e3

	constructor() {
		const grid = new THREE.PlaneGeometry(2, 2, 24, 24)
		this.geometry.setAttribute('position', grid.getAttribute('position'))
		this.geometry.setIndex(grid.getIndex())
		this.geometry.setAttribute('aSpot', this.spot)
		this.geometry.setAttribute('aPower', this.power)
		this.geometry.instanceCount = MAX
		this.mesh = new THREE.Mesh(
			this.geometry,
			new THREE.ShaderMaterial({ name: 'colpi sull\'acqua', vertexShader: VERTEX, fragmentShader: FRAGMENT, uniforms: { uTime: this.time, uFoam: { value: foam() } }, transparent: true, depthWrite: false, side: THREE.DoubleSide }),
		)
		this.mesh.frustumCulled = false
		this.mesh.visible = false
	}

	add(x: number, z: number, power: number) {
		this.spot.setXYZW(this.next, x, z, this.time.value, 0)
		this.power.setX(this.next, power)
		this.next = (this.next + 1) % MAX
		this.last = this.time.value
		this.spot.needsUpdate = this.power.needsUpdate = true
	}

	update(time: number) {
		this.time.value = time
		this.mesh.visible = time - this.last < LIFE
		// Gli anelli finiti si chiudono in un punto, così non costano nulla.
		if (!this.mesh.visible) return
		for (let i = 0; i < MAX; i++) if (this.power.getX(i) && time - this.spot.getZ(i) > LIFE) {
			this.spot.setXYZW(i, 1e5, 1e5, time, 0)
			this.power.setX(i, 0)
			this.spot.needsUpdate = this.power.needsUpdate = true
		}
	}
}
