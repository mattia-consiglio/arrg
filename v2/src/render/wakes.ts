import * as THREE from 'three'
import { SEA_NOISE } from './materials'

/** Distanza tra due punti della scia, e secondi prima che svanisca. */
const STEP = 0.7
const LIFE = 5
/** Quanto si aprono le onde di prua rispetto alla strada fatta. */
const SPREAD = 0.34
const MAX_VERTICES = 16_000

/** Un punto dove la nave è passata: la direzione è quella di allora, non quella di adesso. */
interface Mark {
	x: number
	z: number
	sin: number
	cos: number
	speed: number
	time: number
	/** Quanto si vedeva allora la nave: nella nebbia la scia è più tenue. */
	share: number
}

interface Trail {
	length: number
	beam: number
	marks: Mark[]
}

const VERTEX = `
attribute vec4 aWake;
attribute float aShare;
varying float vShare;
varying vec2 vSea;
varying vec4 vWake;
void main() {
	vWake = aWake;
	vShare = aShare;
	vSea = position.xz;
	gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0);
}`

const FRAGMENT = `
uniform float uTime;
uniform float uFade;
varying vec2 vSea;
/** Posizione attraverso il nastro, età, forza e 1 se è un'onda di prua. */
varying vec4 vWake;
varying float vShare;
${SEA_NOISE}
void main() {
	// Riporta i valori al centro del quadretto di mare, così anche i bordi sono a quadretti.
	vec2 tile = (floor(vSea / 0.25) + 0.5) * 0.25;
	vec2 gap = tile - vSea, dx = dFdx(vSea), dy = dFdy(vSea);
	float area = dx.x * dy.y - dx.y * dy.x;
	vec2 pixels = vec2(gap.x * dy.y - gap.y * dy.x, dx.x * gap.y - dx.y * gap.x) / area;
	vec2 at = vWake.xy + dFdx(vWake.xy) * pixels.x + dFdy(vWake.xy) * pixels.y;

	float coarse = seaNoise(tile * 1.1 + uTime * 0.15);
	float fine = seaNoise(tile * 2.9 - uTime * 0.25);
	float foam = coarse * 0.55 + fine * 0.55;
	float worn = at.y + (1.0 - vWake.z) * 0.6;
	float edge = 1.0 - abs(at.x);
	float limit = mix(0.24 + worn * 0.8, 0.12 + worn * 0.85, vWake.w);
	if (edge < fine * 0.55 || foam < limit) discard;
	bool crest = foam > limit + 0.2;
	vec4 color = crest ? vec4(0.840, 0.940, 0.920, 0.95) : vec4(0.420, 0.720, 0.740, 0.75);
	gl_FragColor = vec4(color.rgb, color.a * uFade * vShare);
	#include <colorspace_fragment>
}`

/** Le scie restano sul mare dove le navi sono passate, quindi seguono ogni curva. */
export class Wakes {
	readonly mesh: THREE.Mesh
	private readonly trails = new Map<number, Trail>()
	private readonly geometry = new THREE.BufferGeometry()
	private readonly positions = new THREE.BufferAttribute(new Float32Array(MAX_VERTICES * 3), 3)
	private readonly wake = new THREE.BufferAttribute(new Float32Array(MAX_VERTICES * 4), 4)
	private readonly share = new THREE.BufferAttribute(new Float32Array(MAX_VERTICES), 1)
	private readonly index = new THREE.BufferAttribute(new Uint16Array(MAX_VERTICES * 3), 1)
	private readonly uniforms = { uTime: { value: 0 }, uFade: { value: 1 } }
	private vertices = 0
	private indices = 0

	constructor() {
		for (const attribute of [this.positions, this.wake, this.share, this.index]) attribute.setUsage(THREE.DynamicDrawUsage)
		this.geometry.setAttribute('position', this.positions)
		this.geometry.setAttribute('aWake', this.wake)
		this.geometry.setAttribute('aShare', this.share)
		this.geometry.setIndex(this.index)
		this.mesh = new THREE.Mesh(
			this.geometry,
			new THREE.ShaderMaterial({
				name: 'scie',
				vertexShader: VERTEX,
				fragmentShader: FRAGMENT,
				uniforms: this.uniforms,
				transparent: true,
				depthWrite: false,
				side: THREE.DoubleSide,
			}),
		)
		this.mesh.frustumCulled = false
	}

	/** Segna dove si trova una nave in questo momento. */
	follow(id: number, x: number, z: number, heading: number, speed: number, length: number, beam: number, time: number, share: number) {
		let trail = this.trails.get(id)
		if (!trail) this.trails.set(id, (trail = { length, beam, marks: [] }))
		Object.assign(trail, { length, beam })
		const { marks } = trail
		const mark = { x, z, sin: Math.sin(heading), cos: Math.cos(heading), speed, time, share }
		const settled = marks.at(-2)
		const last = marks.at(-1)
		// Dopo una sconfitta la nave ricompare altrove: la scia non la insegue.
		if (last && Math.hypot(last.x - x, last.z - z) > 6) marks.length = 0
		// L'ultimo punto accompagna la nave, e si ferma quando è abbastanza lontano dal precedente.
		if (settled && Math.hypot(settled.x - x, settled.z - z) < STEP) marks[marks.length - 1] = mark
		else marks.push(mark)
	}

	update(time: number, fade: number) {
		this.vertices = this.indices = 0
		this.uniforms.uTime.value = time
		this.uniforms.uFade.value = fade
		for (const [id, trail] of this.trails) {
			while (trail.marks.length && time - trail.marks[0].time > LIFE) trail.marks.shift()
			if (!trail.marks.length) this.trails.delete(id)
			else if (fade > 0) for (const side of [-1, 0, 1]) this.ribbon(trail, side, time)
		}
		this.geometry.setDrawRange(0, this.indices)
		this.positions.needsUpdate = this.wake.needsUpdate = this.share.needsUpdate = this.index.needsUpdate = true
		this.mesh.visible = this.indices > 0
	}

	/** `side` 0 è l'acqua smossa a poppa, -1 e 1 sono le due onde di prua. */
	private ribbon({ marks, length, beam }: Trail, side: number, time: number) {
		if (this.vertices + marks.length * 2 > MAX_VERTICES) return
		marks.forEach((mark, i) => {
			const age = time - mark.time
			const { sin, cos, speed } = mark
			const along = side ? length * 0.36 : -length * 0.46
			// Ogni tratto d'onda si allontana di lato rispetto a dove la nave guardava allora.
			const out = side * (beam * 0.7 + age * speed * SPREAD)
			const half = side ? 0.3 + age * 0.13 : beam * 0.8 + age * 0.22
			const x = mark.x + sin * along + cos * out
			const z = mark.z + cos * along - sin * out
			const strength = Math.min(1, Math.max(0, (speed - 1) / 6))
			for (const across of [-1, 1]) {
				this.positions.setXYZ(this.vertices, x + cos * across * half, 0.045, z - sin * across * half)
				this.share.setX(this.vertices, mark.share)
				this.wake.setXYZW(this.vertices++, across, age / LIFE, strength, side ? 1 : 0)
			}
			if (!i) return
			const v = this.vertices - 4
			for (const corner of [v, v + 1, v + 2, v + 1, v + 3, v + 2]) this.index.setX(this.indices++, corner)
		})
	}
}
