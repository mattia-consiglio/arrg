import * as THREE from 'three'
import { FOAM_FIELD, foam } from './foam'
import { SEA_NOISE } from './materials'

const MAX = 64

export interface Floating {
	x: number
	z: number
	heading: number
	length: number
	/** Metà della larghezza dello scafo. */
	beam: number
	/** Da 0 ferma a 1 a tutta velocità. */
	speed: number
	/** Sfasa le onde, così le navi non si muovono tutte insieme. */
	phase: number
	/** 1 presente, 0 svanita. */
	fade: number
}

/** Quanto mare attorno allo scafo si muove con lui, e in quante parti è diviso. */
const MARGIN = 4.2
const [ACROSS, ALONG] = [30, 56]

/**
 * L'acqua spostata dalla nave: un'onda che si gonfia a prua e si apre lungo i fianchi, un cavo a
 * metà scafo, un dosso dietro la poppa. È una simulazione finta, ma ogni pezzo cresce con la velocità.
 */
const FIELD = `
/** Distanza dal bordo dello scafo, con la stessa sagoma del modello. Dentro è negativa. */
float hullDistance(vec2 p, float len, float beam) {
	float t = p.y / len + 0.5;
	float k = clamp(t, 0.0, 1.0);
	float bow = k > 0.5 ? pow(max(0.0, 1.0 - pow((k - 0.5) / 0.5, 2.1)), 0.72) : 1.0;
	float side = abs(p.x) - beam * 0.88 * bow * mix(0.72, 1.0, smoothstep(0.0, 0.2, k));
	float end = max(-t, t - 1.0) * len;
	return end > 0.0 ? length(vec2(max(0.0, side), end)) : side;
}
/** Dove passa la cresta di prua: si allontana dal fianco andando verso poppa. */
float crestAt(float s, float speed) { return 0.12 + max(0.0, s) * (0.34 - speed * 0.10); }
float crestHigh(float s, float len, float beam, float speed) {
	return speed * speed * (0.42 + beam * 0.20) * exp(-max(0.0, s) / (len * 0.42)) * smoothstep(-0.9, 0.5, s);
}
float waterHigh(vec2 p, float d, float len, float beam, float speed, float time) {
	float out2 = max(0.0, d);
	float s = len * 0.5 - p.y;
	float w = 0.34 + max(0.0, s) * 0.045;
	float off = (out2 - crestAt(s, speed)) / w;
	// Ripida verso fuori, dolce verso lo scafo.
	float high = crestHigh(s, len, beam, speed) * exp(-off * off * (off > 0.0 ? 1.5 : 0.8));
	float mid = (p.y + len * 0.05) / (len * 0.35);
	high -= speed * 0.22 * exp(-mid * mid) * exp(-out2 * 0.9);
	vec2 aft = vec2(p.x / (beam * 0.9 + 0.3), (p.y + len * 0.5 + 0.9 + speed * 0.9) / 1.0);
	high += speed * (0.20 + beam * 0.10) * exp(-dot(aft, aft));
	// Ferma, la nave dondola e manda cerchi leggeri tutto attorno.
	high += (0.055 - speed * 0.03) * sin(out2 * 3.6 - time * 2.4 + sin(p.y * 0.7 + time * 0.6)) * exp(-out2 * 0.75);
	return high * (1.0 - smoothstep(${(MARGIN - 1.6).toFixed(1)}, ${MARGIN.toFixed(1)}, max(out2, 0.0)));
}`

const VERTEX = `
attribute vec4 aPlace;
attribute vec4 aHull;
uniform float uTime;
varying vec2 vSea;
varying vec2 vAt;
varying vec4 vPlace;
varying vec4 vHull;
${FIELD}
void main() {
	vPlace = aPlace;
	vHull = aHull;
	vAt = vec2(position.x * (aHull.y + ${MARGIN.toFixed(1)}), position.y * (aHull.x * 0.5 + ${MARGIN.toFixed(1)}));
	float s = sin(aPlace.z), c = cos(aPlace.z);
	vSea = aPlace.xy + vec2(s, c) * vAt.y + vec2(c, -s) * vAt.x;
	float d = hullDistance(vAt, aHull.x, aHull.y);
	float high = d > -0.3 ? waterHigh(vAt, d, aHull.x, aHull.y, aHull.z, uTime + aHull.w) : 0.0;
	gl_Position = projectionMatrix * viewMatrix * vec4(vSea.x, 0.05 + max(0.0, high) * aPlace.w, vSea.y, 1.0);
}`

const FRAGMENT = `
varying vec2 vSea;
varying vec2 vAt;
varying vec4 vPlace;
varying vec4 vHull;
${SEA_NOISE}
${FOAM_FIELD}
${FIELD}

/** Punto del mare visto dalla nave: x di lato, y in avanti. */
vec2 toShip(vec2 sea) {
	vec2 d = sea - vPlace.xy;
	float s = sin(vPlace.z), c = cos(vPlace.z);
	return vec2(dot(d, vec2(c, -s)), dot(d, vec2(s, c)));
}

void main() {
	float len = vHull.x, beam = vHull.y, speed = vHull.z, time = uTime + vHull.w;
	// L'acqua smossa increspa ogni contorno.
	vec2 rough = vec2(seaNoise(vSea * 1.7 + time * 0.7), seaNoise(vSea * 1.7 + 9.0 - time * 0.6)) - 0.5;
	vec2 p = vAt + rough * (0.18 + speed * 0.35);
	float d = hullDistance(p, len, beam);
	float away = max(0.0, d);
	float s = len * 0.5 - p.y;
	float high = waterHigh(p, d, len, beam, speed, time) + rough.x * 0.10 * speed * exp(-away * 0.8);

	// Acqua scura a contatto con lo scafo.
	vec4 color = vec4(0.006, 0.055, 0.110, 0.60 * exp(-away * 1.3));

	// Riflesso: lo scafo capovolto verso chi guarda, spezzato dalle increspature.
	float mirror = 0.0;
	for (int i = 1; i <= 5; i++) {
		float reach = float(i) * 0.2 * (beam * 0.6 + 1.6);
		vec2 from = vSea - vec2(0.7071) * reach + vec2(0.7071, -0.7071) * rough.y * reach * 0.8;
		if (hullDistance(toShip(from), len, beam) <= 0.0) mirror = max(mirror, 1.0 - float(i) * 0.14);
	}
	color = mix(color, vec4(0.070, 0.050, 0.040, 0.58), mirror * (1.0 - speed * 0.45));

	// L'onda prende la luce, e dov'è sottile la lascia passare.
	color = over(color, vec4(0.020, 0.300, 0.350, clamp(high * 0.9, 0.0, 0.6)));
	color = over(color, lightOf(slopeOf(high, vSea)));

	// Schiuma: sulla cresta di prua, lungo il fianco e nel ribollire dietro la poppa.
	float top = crestHigh(s, len, beam, speed);
	float off = (away - crestAt(s, speed)) / (0.30 + max(0.0, s) * 0.05);
	float crest = smoothstep(0.05, 0.45, top) * exp(-off * off * 1.3) * smoothstep(-0.4, 0.3, s) * (1.0 - smoothstep(len * 0.45, len, s) * 0.6);
	// Tra la cresta e lo scafo l'acqua che ricade lascia un velo di bolle.
	float inside = step(away, crestAt(s, speed)) * smoothstep(0.0, 1.0, s) * speed * 0.45;
	float lap = (0.62 + 0.12 * sin(time * 1.7 + p.y * 0.9)) * exp(-away * (4.2 - speed * 1.6)) + speed * 0.30 * exp(-away * 1.9);
	vec2 aft = vec2(p.x / (beam * 0.95 + 0.2), (p.y + len * 0.5 + 0.9) / 1.9);
	float boil = speed * 1.05 * exp(-dot(aft, aft) * 1.1) * step(p.y, -len * 0.5 + 0.6);
	float amount = max(max(crest * 1.05, inside), max(lap, boil));
	float bubbles = lace(vSea, amount);
	color = over(color, vec4(0.150, 0.500, 0.530, clamp(amount * 0.55 - 0.05, 0.0, 0.5)));
	color = over(color, vec4(vec3(0.800, 0.910, 0.900) * (0.84 + 0.3 * clamp(high, 0.0, 0.7)), bubbles * 0.94));

	float shape = smoothstep(-0.55, -0.25, d);
	vec2 rim = abs(vAt) / vec2(beam + ${MARGIN.toFixed(1)}, len * 0.5 + ${MARGIN.toFixed(1)});
	shape *= 1.0 - smoothstep(0.86, 1.0, max(rim.x, rim.y));
	gl_FragColor = vec4(color.rgb, color.a * vPlace.w * shape);
	#include <colorspace_fragment>
}`

/** L'acqua intorno agli scafi: onde, schiuma e riflesso, tutto in un'unica chiamata di disegno. */
export class HullWater {
	readonly mesh: THREE.Mesh
	private readonly geometry = new THREE.InstancedBufferGeometry()
	private readonly place = new THREE.InstancedBufferAttribute(new Float32Array(MAX * 4), 4)
	private readonly hull = new THREE.InstancedBufferAttribute(new Float32Array(MAX * 4), 4)
	private readonly time = { value: 0 }
	private count = 0

	constructor() {
		const grid = new THREE.PlaneGeometry(2, 2, ACROSS, ALONG)
		this.geometry.setAttribute('position', grid.getAttribute('position'))
		this.geometry.setIndex(grid.getIndex())
		this.geometry.setAttribute('aPlace', this.place.setUsage(THREE.DynamicDrawUsage))
		this.geometry.setAttribute('aHull', this.hull.setUsage(THREE.DynamicDrawUsage))
		const material = new THREE.ShaderMaterial({
			name: 'acqua attorno agli scafi',
			vertexShader: VERTEX,
			fragmentShader: FRAGMENT,
			uniforms: { uTime: this.time, uFoam: { value: foam() } },
			transparent: true,
			depthWrite: false,
			side: THREE.DoubleSide,
		})
		this.mesh = new THREE.Mesh(this.geometry, material)
		this.mesh.frustumCulled = false
	}

	begin(time: number) {
		this.time.value = time
		this.count = 0
	}

	add({ x, z, heading, length, beam, speed, phase, fade }: Floating) {
		if (this.count >= MAX || fade <= 0) return
		this.place.setXYZW(this.count, x, z, heading, fade)
		this.hull.setXYZW(this.count++, length, beam, Math.min(1, speed), phase)
	}

	end() {
		this.geometry.instanceCount = this.count
		this.place.needsUpdate = this.hull.needsUpdate = true
		this.mesh.visible = this.count > 0
	}
}
