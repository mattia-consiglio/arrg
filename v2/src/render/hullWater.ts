import * as THREE from 'three'
import { SEA_NOISE } from './water'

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

const VERTEX = `
attribute vec4 aPlace;
attribute vec4 aHull;
varying vec2 vSea;
varying vec4 vPlace;
varying vec4 vHull;
void main() {
	vPlace = aPlace;
	vHull = aHull;
	// Spazio per la scia dietro e per le onde ai lati.
	float side = position.x * (aHull.y + 2.5 + aHull.x * 0.9 * aHull.z);
	float along = position.y > 0.0 ? aHull.x * 0.5 + 3.0 : -aHull.x * (0.5 + 1.5 * aHull.z) - 3.0;
	float s = sin(aPlace.z), c = cos(aPlace.z);
	vSea = aPlace.xy + vec2(s, c) * along + vec2(c, -s) * side;
	gl_Position = projectionMatrix * viewMatrix * vec4(vSea.x, 0.05, vSea.y, 1.0);
}`

const FRAGMENT = `
uniform float uTime;
varying vec2 vSea;
varying vec4 vPlace;
varying vec4 vHull;
${SEA_NOISE}

/** Punto del mare visto dalla nave: x di lato, y in avanti. */
vec2 toShip(vec2 sea) {
	vec2 d = sea - vPlace.xy;
	float s = sin(vPlace.z), c = cos(vPlace.z);
	return vec2(dot(d, vec2(c, -s)), dot(d, vec2(s, c)));
}

/** Distanza dal bordo dello scafo, con la stessa sagoma del modello. */
float hullDistance(vec2 p) {
	float t = p.y / vHull.x + 0.5;
	float k = clamp(t, 0.0, 1.0);
	float bow = k > 0.6 ? sqrt(max(0.0, 1.0 - pow((k - 0.6) / 0.4, 2.0))) : 1.0;
	float stern = k < 0.15 ? 0.78 + k / 0.15 * 0.22 : 1.0;
	float side = max(0.0, abs(p.x) - vHull.y * 0.9 * bow * stern);
	return length(vec2(side, max(max(-t, t - 1.0), 0.0) * vHull.x));
}

void main() {
	vec2 tile = (floor(vSea / 0.25) + 0.5) * 0.25;
	vec2 p = toShip(tile);
	float len = vHull.x, beam = vHull.y, speed = vHull.z, time = uTime + vHull.w;
	float away = hullDistance(p);
	// L'acqua scorre verso poppa quando la nave avanza.
	float churn = seaNoise(vec2(p.x * 1.7, p.y * 1.1 + time * (0.4 + speed * 5.0)));
	float fine = seaNoise(vec2(p.x * 3.4 - time * 0.5, p.y * 2.6 + time * speed * 7.0));
	float bowSide = smoothstep(0.05, 0.5, p.y / len);
	float behind = max(0.0, -0.5 * len - p.y);

	// Acqua scura a contatto con lo scafo.
	vec4 color = vec4(0.008, 0.070, 0.130, 0.62 * (1.0 - smoothstep(0.0, 1.5, away)));

	// Riflesso: lo scafo capovolto verso chi guarda, spezzato dalle increspature.
	float wobble = (seaNoise(vec2(tile.x - tile.y, (tile.x + tile.y) * 2.2 - time * 1.4)) - 0.5) * 0.9;
	float mirror = 0.0;
	for (int i = 1; i <= 5; i++) {
		float reach = float(i) * 0.2 * (beam * 0.5 + 1.5);
		vec2 from = tile - vec2(0.7071) * reach + vec2(0.7071, -0.7071) * wobble * reach * 0.5;
		if (hullDistance(toShip(from)) <= 0.0) mirror = max(mirror, 1.0 - float(i) * 0.12);
	}
	color = mix(color, vec4(0.090, 0.060, 0.045, 0.62), mirror * step(0.2, churn));

	// Cerchi di increspature che si allontanano.
	float rings = step(0.8, sin(away * 4.2 - time * 2.2 + churn * 2.0)) * step(away, 2.4) * step(0.42, fine) * (1.0 - speed * 0.7);
	color = mix(color, vec4(0.160, 0.470, 0.560, 0.7), rings);

	// Scia bianca a poppa, che si allarga e si sfalda.
	float spread = beam * 0.75 + behind * 0.12;
	float trail = step(0.001, behind) * step(abs(p.x), spread + (fine - 0.5)) *
		step(0.22 + behind / (len * 1.5 * max(speed, 0.05)) * 0.75, churn * 0.6 + fine * 0.5);
	// Due baffi che si aprono dalla prua.
	float back = 0.46 * len - p.y;
	float arm = abs(abs(p.x) - 0.25 - back * 0.42 - (churn - 0.5) * 0.5);
	float bowWave = step(0.0, back) * step(arm, (0.30 + back * 0.03) * speed) * step(back / (len * 1.7) * 0.9, fine + 0.12);

	// Schiuma lungo tutto il bordo: respira da ferma, monta a prua in velocità.
	float lap = 0.42 + 0.16 * sin(time * 1.7 + p.y * 0.9) + speed * (0.35 + 0.9 * bowSide);
	float edge = step(away + churn * 0.75, lap + 0.18);
	float froth = step(away + fine * 1.5, lap + 0.45);

	float moving = step(0.12, speed);
	color = mix(color, vec4(0.420, 0.720, 0.740, 0.8), max(froth, moving * max(trail, bowWave)));
	color = mix(color, vec4(0.840, 0.940, 0.920, 0.95), max(edge, moving * max(trail * step(0.5, fine), bowWave * step(0.42, fine))));

	gl_FragColor = vec4(color.rgb, color.a * vPlace.w);
	#include <colorspace_fragment>
}`

/** L'acqua intorno agli scafi: schiuma, onde, scia e riflesso, tutto in un'unica chiamata di disegno. */
export class HullWater {
	readonly mesh: THREE.Mesh
	private readonly geometry = new THREE.InstancedBufferGeometry()
	private readonly place = new THREE.InstancedBufferAttribute(new Float32Array(MAX * 4), 4)
	private readonly hull = new THREE.InstancedBufferAttribute(new Float32Array(MAX * 4), 4)
	private readonly time = { value: 0 }
	private count = 0

	constructor() {
		const quad = new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0])
		this.geometry.setAttribute('position', new THREE.BufferAttribute(quad, 3))
		this.geometry.setIndex([0, 1, 2, 0, 2, 3])
		this.geometry.setAttribute('aPlace', this.place.setUsage(THREE.DynamicDrawUsage))
		this.geometry.setAttribute('aHull', this.hull.setUsage(THREE.DynamicDrawUsage))
		const material = new THREE.ShaderMaterial({
			vertexShader: VERTEX,
			fragmentShader: FRAGMENT,
			uniforms: { uTime: this.time },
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
