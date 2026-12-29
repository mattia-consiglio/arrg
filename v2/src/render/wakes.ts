import * as THREE from 'three'
import { FOAM_FIELD, foam } from './foam'
import { SEA_NOISE } from './materials'

/** Distanza tra due punti della scia, e secondi prima che svanisca. */
const STEP = 0.7
const LIFE = 7
/** Quanto si aprono le onde di prua rispetto alla strada fatta: è l'angolo delle scie vere, sempre lo stesso. */
const SPREAD = 0.34
const MAX_VERTICES = 24_000
/** Punti di traverso in ogni nastro. */
const ACROSS: Record<Band, number[]> = { swell: [-1, -0.5, 0, 0.5, 1], churn: [-1, 0, 1], left: [-1, 1], right: [-1, 1] }
type Band = 'swell' | 'churn' | 'left' | 'right'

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
	/** Strada fatta fino a qui. */
	run: number
	/** Quanto stava virando, in radianti per unità di strada. */
	turn: number
}

interface Trail {
	length: number
	beam: number
	marks: Mark[]
}

const VERTEX = `
attribute vec4 aWake;
attribute vec4 aFlow;
varying vec4 vFlow;
varying vec2 vSea;
varying vec4 vWake;
void main() {
	vWake = aWake;
	vFlow = aFlow;
	vSea = position.xz;
	gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0);
}`

const FRAGMENT = `
uniform float uFade;
varying vec2 vSea;
/** Posizione attraverso il nastro, età, forza e tipo: 0 acqua smossa, 1 onda di prua, 2 onde lunghe. */
varying vec4 vWake;
/** Quanto si vedeva la nave, distanza dalla nave, lunghezza dell'onda, mezza larghezza del nastro. */
varying vec4 vFlow;
${SEA_NOISE}
${FOAM_FIELD}
void main() {
	float u = vWake.x, age = clamp(vWake.y, 0.0, 1.0), force = vWake.z;
	float rough = seaNoise(vSea * 1.3 + uTime * 0.2) - 0.5;
	float fine = seaNoise(vSea * 3.1 - uTime * 0.3) - 0.5;
	float turn = 6.2832 / max(vFlow.z, 0.5);
	vec4 color = vec4(0.0);
	if (vWake.w > 1.5) {
		// Dietro ogni nave corrono onde ferme rispetto a lei: archi di traverso, e creste oblique ai lati.
		float side = abs(u) * vFlow.w;
		float phase = turn * (vFlow.y + side * side * 0.055);
		float slant = turn * 1.35 * (vFlow.y * 0.58 + side * 1.25);
		float edge = smoothstep(0.45, 0.85, abs(u)) * (1.0 - smoothstep(0.92, 1.0, abs(u)));
		float middle = 1.0 - smoothstep(0.50, 0.95, abs(u));
		// La pendenza è quella di un'onda liscia; il rumore ne spezza solo le creste.
		vec2 slope = -sin(phase + rough * 1.3) * 0.055 * middle * vFlow.z * slopeOf(phase, vSea) - sin(slant + rough * 1.6) * 0.085 * edge * vFlow.z * slopeOf(slant, vSea);
		// Da lontano le onde sarebbero più fitte dei punti dello schermo.
		float tiny = 1.0 - smoothstep(0.7, 1.8, fwidth(phase));
		color = lightOf(slope * (0.75 + rough));
		color.a *= force * pow(1.0 - age, 1.4) * tiny * smoothstep(0.0, 0.06, age);
	} else if (vWake.w > 0.5) {
		// La cresta che si stacca dalla prua: si rompe in schiuma, poi resta solo l'onda.
		float across = u + rough * 0.7;
		float ridge = exp(-across * across * 5.0);
		float broken = 0.62 + 0.38 * cos(turn * 1.7 * vFlow.y + u * 2.4 + rough * 2.0);
		color = lightOf(slopeOf(ridge * 0.34 * vFlow.w, vSea));
		color.a *= force * (1.0 - smoothstep(0.25, 1.0, age)) * (1.0 - smoothstep(0.7, 1.0, abs(u)));
		float amount = force * ridge * (1.05 - age * 2.6) * mix(1.0, broken, smoothstep(0.02, 0.25, age));
		color = over(color, vec4(0.800, 0.910, 0.900, lace(vSea, amount) * 0.9));
	} else {
		// L'acqua rimescolata: prima bianca, poi una rete che si apre, infine una striscia liscia e chiara.
		float across = abs(u + rough * 0.35 + fine * 0.2);
		float body = 1.0 - smoothstep(0.55, 1.0, across);
		float shear = exp(-pow((across - 0.72) / 0.16, 2.0));
		color = vec4(0.075, 0.390, 0.430, body * force * 0.50 * pow(1.0 - age, 1.2));
		float amount = force * (body * (0.40 * exp(-age * 9.0) + 0.58 * (1.0 - age)) + shear * (0.52 - age * 0.7));
		// Spessa è bianca, dove si assottiglia lascia passare il colore dell'acqua.
		color = over(color, vec4(mix(vec3(0.480, 0.720, 0.740), vec3(0.820, 0.920, 0.910), clamp(0.62 + fine * 0.9 + rough * 0.7 - age, 0.0, 1.0)), lace(vSea, amount) * 0.92 * (1.0 - age * 0.6)));
	}
	gl_FragColor = vec4(color.rgb, color.a * uFade * vFlow.x);
	#include <colorspace_fragment>
}`

/** Le scie restano sul mare dove le navi sono passate, quindi seguono ogni curva. */
export class Wakes {
	readonly mesh: THREE.Mesh
	private readonly trails = new Map<number, Trail>()
	private readonly geometry = new THREE.BufferGeometry()
	private readonly positions = new THREE.BufferAttribute(new Float32Array(MAX_VERTICES * 3), 3)
	private readonly wake = new THREE.BufferAttribute(new Float32Array(MAX_VERTICES * 4), 4)
	private readonly flow = new THREE.BufferAttribute(new Float32Array(MAX_VERTICES * 4), 4)
	private readonly index = new THREE.BufferAttribute(new Uint16Array(MAX_VERTICES * 5), 1)
	private readonly uniforms = { uTime: { value: 0 }, uFade: { value: 1 }, uFoam: { value: foam() } }
	/** Le onde lunghe dietro ogni nave: sono il nastro più largo, e il più caro. */
	swell = true
	private vertices = 0
	private indices = 0

	constructor() {
		for (const attribute of [this.positions, this.wake, this.flow, this.index]) attribute.setUsage(THREE.DynamicDrawUsage)
		this.geometry.setAttribute('position', this.positions)
		this.geometry.setAttribute('aWake', this.wake)
		this.geometry.setAttribute('aFlow', this.flow)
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
		const settled = marks.at(-2)
		const last = marks.at(-1)
		// Dopo una sconfitta la nave ricompare altrove: la scia non la insegue.
		if (last && Math.hypot(last.x - x, last.z - z) > 6) marks.length = 0
		const before = marks.length > 1 ? marks[marks.length - 2] : marks[0]
		const gone = before ? Math.hypot(before.x - x, before.z - z) : 0
		const [sin, cos] = [Math.sin(heading), Math.cos(heading)]
		const bent = before && gone > 0.2 ? (sin * before.cos - cos * before.sin) / gone : (last?.turn ?? 0)
		const mark = { x, z, sin, cos, speed, time, share, run: (before?.run ?? 0) + gone, turn: bent }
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
			else if (fade > 0) for (const band of ['swell', 'churn', 'left', 'right'] as const) if (band !== 'swell' || this.swell) this.ribbon(trail, band, time)
		}
		this.geometry.setDrawRange(0, this.indices)
		this.mesh.visible = this.indices > 0
		if (!this.mesh.visible) return
		// Alla scheda video si manda solo ciò che è stato scritto, non tutto lo spazio riservato.
		for (const attribute of [this.positions, this.wake, this.flow, this.index]) {
			attribute.clearUpdateRanges()
			attribute.addUpdateRange(0, attribute === this.index ? this.indices : this.vertices * attribute.itemSize)
			attribute.needsUpdate = true
		}
	}

	private ribbon({ marks, length, beam }: Trail, band: Band, time: number) {
		const cuts = ACROSS[band]
		if (this.vertices + marks.length * cuts.length > MAX_VERTICES) return
		const side = band === 'left' ? -1 : band === 'right' ? 1 : 0
		const along = side ? length * 0.4 : band === 'churn' ? -length * 0.47 : length * 0.1
		const now = marks[marks.length - 1].run
		marks.forEach((mark, i) => {
			const age = time - mark.time
			const { sin, cos, speed, turn } = mark
			// Ogni tratto d'onda si allontana di lato rispetto a dove la nave guardava allora. In virata, dal
			// lato interno, non va oltre il centro della curva: lì le onde si accavallerebbero.
			const open = beam * 0.75 + age * speed * SPREAD
			const room = (sign: number) => (turn * sign > 0.01 ? Math.min(open, 0.8 / Math.abs(turn)) : open)
			const half = side ? 0.42 + beam * 0.12 + age * 0.17 : beam * 0.72 + age * 0.2
			const [px, pz] = [mark.x + sin * along, mark.z + cos * along]
			const force = Math.min(1, Math.max(0, (speed - 1) / 6))
			// Le onde lunghe crescono con il quadrato della velocità, come in mare.
			const wave = Math.max(0.9, speed * speed * 0.062)
			for (const across of cuts) {
				const out = band === 'swell' ? across * room(Math.sign(across)) : side * room(side) + across * half
				const squeezed = side && room(side) < open ? 0.35 : 1
				this.positions.setXYZ(this.vertices, px + cos * out, 0.045, pz - sin * out)
				this.flow.setXYZW(this.vertices, mark.share, now - mark.run, wave, band === 'swell' ? open : half)
				this.wake.setXYZW(this.vertices++, across, age / LIFE, force * squeezed, side ? 1 : band === 'swell' ? 2 : 0)
			}
			if (!i) return
			const n = cuts.length
			for (let k = 0; k < n - 1; k++) {
				const v = this.vertices - n * 2 + k
				for (const corner of [v, v + 1, v + n, v + 1, v + n + 1, v + n]) this.index.setX(this.indices++, corner)
			}
		})
	}
}
