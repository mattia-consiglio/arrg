import * as THREE from 'three'
import { foam } from './foam'
import { GLOW_ORDER } from './night'
import { DRIFT, WIND_GLSL } from './wind'

export const SMOKE = 0
export const FLAME = 1
export const FLASH = 2

export interface Puff {
	x: number
	y: number
	z: number
	vx?: number
	vy?: number
	vz?: number
	/** Quanto in fretta l'aria lo ferma. */
	drag?: number
	/** Quanto sale da sé, in unità al secondo: il fumo caldo sale di più. */
	rise?: number
	/** Raggio quando nasce e quando svanisce. */
	from: number
	to: number
	life: number
	color?: number
	/** Quanto è fitto, da 0 a 1. */
	thick?: number
	kind?: number
	delay?: number
}

const VERTEX = `
attribute vec4 aFrom;
attribute vec4 aVel;
attribute vec4 aSize;
attribute vec4 aTint;
attribute vec2 aKind;
uniform float uTime;
varying vec2 vAt;
varying vec4 vTint;
varying vec3 vPuff;
void main() {
	float t = uTime - aFrom.w;
	float age = t / aSize.z;
	vAt = position.xy;
	vTint = aTint;
	vPuff = vec3(age, aKind);
	if (age < 0.0 || age >= 1.0) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
	// L'aria frena il getto, poi il fumo sale e se ne va con il vento.
	float k = max(aVel.w, 0.01);
	vec3 p = aFrom.xyz + aVel.xyz * (1.0 - exp(-k * t)) / k;
	p.y += aSize.w * t;
	if (aKind.x < 0.5) p.xz += ${WIND_GLSL} * ${DRIFT.toFixed(2)} * t * smoothstep(0.0, 1.0, t);
	float size = mix(aSize.x, aSize.y, aKind.x < 0.5 ? 1.0 - (1.0 - age) * (1.0 - age) : age);
	vec2 q = position.xy;
	if (aKind.x > 0.5 && aKind.x < 1.5) q = vec2(q.x, q.y * 1.7 + 0.8);
	else {
		float a = aKind.y * 6.283 + (aKind.y - 0.5) * t * 0.7;
		q = mat2(cos(a), sin(a), -sin(a), cos(a)) * q;
	}
	vAt = aKind.x < 0.5 ? q : position.xy;
	vec4 v = viewMatrix * vec4(p, 1.0);
	// Spostato verso chi guarda di quanto è grande: così il mare non lo taglia a metà.
	v.xyz += vec3(q * size, size);
	gl_Position = projectionMatrix * v;
}`

const FRAGMENT = `
uniform sampler2D uFoam;
uniform float uTime;
varying vec2 vAt;
varying vec4 vTint;
varying vec3 vPuff;
void main() {
	float age = vPuff.x, seed = vPuff.z;
	float r = length(vAt);
	vec2 drift = vec2(seed * 7.3, seed * 3.1);
	if (vPuff.y < 0.5) {
		// Fumo: una palla di riccioli illuminata dall'alto, che invecchiando si sfilaccia.
		vec2 at = vAt * 0.13 + drift;
		float big = texture2D(uFoam, at + vec2(0.0, -age * 0.05)).b;
		float small = texture2D(uFoam, at * 2.7 - vec2(0.0, age * 0.09)).b;
		float curls = big * 0.62 + small * 0.38;
		float body = 1.0 - r * r + (curls - 0.5) * 1.5;
		float alpha = smoothstep(0.10 + age * 0.55, 0.62 + age * 0.55, body) * vTint.a;
		alpha *= smoothstep(0.0, 0.05, age) * (1.0 - age * age) * (1.0 - smoothstep(0.86, 1.0, r));
		vec3 n = normalize(vec3(vAt + (vec2(small, big) - 0.5) * 1.7, sqrt(max(0.05, 1.0 - r * r))));
		float light = dot(n, normalize(vec3(-0.30, 0.82, 0.42)));
		vec3 color = vTint.rgb * mix(0.36, 1.04, smoothstep(-0.55, 0.85, light)) * (0.86 + small * 0.28);
		gl_FragColor = vec4(color * alpha, alpha);
	} else if (vPuff.y < 1.5) {
		// Fiamma: larga in basso, la punta si strappa e sale.
		float h = vAt.y * 0.5 + 0.5;
		float lick = texture2D(uFoam, vec2(vAt.x * 0.12, h * 0.16 - uTime * 0.42) + drift).b - 0.5;
		float fine = texture2D(uFoam, vec2(vAt.x * 0.30, h * 0.34 - uTime * 0.75) + drift.yx).b - 0.5;
		float x = vAt.x + (lick * 1.5 + fine * 0.6) * h;
		float wide = 0.62 * smoothstep(0.0, 0.16, h) * pow(max(0.0, 1.0 - h), 0.62);
		float heat = 1.0 - abs(x) / max(wide, 0.001) + fine * 0.7 - age * 0.5;
		float alpha = smoothstep(0.0, 0.38, heat) * smoothstep(0.0, 0.12, age) * (1.0 - smoothstep(0.55, 1.0, age));
		heat *= 1.15 - h * 0.75;
		vec3 color = mix(vec3(0.72, 0.09, 0.01), vec3(1.0, 0.36, 0.04), smoothstep(0.05, 0.45, heat));
		color = mix(color, vec3(1.0, 0.82, 0.38), smoothstep(0.42, 0.95, heat));
		gl_FragColor = vec4(color * alpha, alpha * 0.55) * vTint.a;
	} else {
		// Vampata: un nucleo bianco e raggi irregolari.
		float a = atan(vAt.y, vAt.x);
		float rays = texture2D(uFoam, vec2(a * 0.32, seed)).b;
		float light = max(0.0, 1.0 - r / (0.35 + rays * 0.75));
		light *= light * (1.0 - age);
		gl_FragColor = vec4(mix(vTint.rgb, vec3(1.0, 0.95, 0.80), light) * light * 1.6, light * 0.3) * vTint.a;
	}
	#include <colorspace_fragment>
}`

/**
 * Sbuffi di fumo e lingue di fuoco: dischi morbidi rivolti verso chi guarda. Si scrivono una volta sola,
 * quando nascono; tutto il movimento lo calcola la scheda grafica.
 */
class Layer {
	readonly mesh: THREE.Mesh
	private readonly geometry = new THREE.InstancedBufferGeometry()
	private readonly parts: Record<'aFrom' | 'aVel' | 'aSize' | 'aTint' | 'aKind', THREE.InstancedBufferAttribute>
	private readonly tint = new THREE.Color()
	private next = 0
	private until = -1

	constructor(private readonly most: number, order: number, private readonly time: { value: number }) {
		const make = (n: number) => new THREE.InstancedBufferAttribute(new Float32Array(most * n), n).setUsage(THREE.DynamicDrawUsage) as THREE.InstancedBufferAttribute
		this.parts = { aFrom: make(4), aVel: make(4), aSize: make(4), aTint: make(4), aKind: make(2) }
		this.geometry.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3))
		this.geometry.setIndex([0, 1, 2, 0, 2, 3])
		for (const [name, part] of Object.entries(this.parts)) this.geometry.setAttribute(name, part)
		for (let i = 0; i < most; i++) this.parts.aFrom.setW(i, -1e4)
		this.geometry.instanceCount = most
		this.mesh = new THREE.Mesh(
			this.geometry,
			new THREE.ShaderMaterial({
				name: 'fumo e fuoco', vertexShader: VERTEX, fragmentShader: FRAGMENT, uniforms: { uTime: time, uFoam: { value: foam() } },
				transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
			}),
		)
		this.mesh.renderOrder = order
		this.mesh.frustumCulled = false
		this.mesh.visible = false
	}

	add({ x, y, z, vx = 0, vy = 0, vz = 0, drag = 0, rise = 0, from, to, life, color = 0xffffff, thick = 1, kind = SMOKE, delay = 0 }: Puff) {
		const i = this.next
		this.next = (i + 1) % this.most
		const born = this.time.value + delay
		const { aFrom, aVel, aSize, aTint, aKind } = this.parts
		aFrom.setXYZW(i, x, y, z, born)
		aVel.setXYZW(i, vx, vy, vz, drag)
		aSize.setXYZW(i, from, to, life, rise)
		this.tint.setHex(color)
		aTint.setXYZW(i, this.tint.r, this.tint.g, this.tint.b, thick)
		aKind.setXY(i, kind, Math.random())
		for (const part of Object.values(this.parts)) part.needsUpdate = true
		this.until = Math.max(this.until, born + life)
	}

	update() {
		this.mesh.visible = this.time.value < this.until
	}
}

/** Il fumo prende il buio della notte, il fuoco no. */
export class Puffs {
	private readonly time = { value: 0 }
	private readonly smoke = new Layer(640, GLOW_ORDER - 20, this.time)
	private readonly fire = new Layer(320, GLOW_ORDER + 5, this.time)
	readonly meshes = [this.smoke.mesh, this.fire.mesh]

	add(puff: Puff) {
		;(puff.kind ? this.fire : this.smoke).add(puff)
	}

	update(dt: number) {
		this.time.value += dt
		this.smoke.update()
		this.fire.update()
	}
}
