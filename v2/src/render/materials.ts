import * as THREE from 'three'
import type { Circle } from '../sim/types'
import { FOG_CELL, type Vision } from '../sim/vision'

export type Shader = THREE.WebGLProgramParametersWithUniforms
type Patch = (shader: Shader) => void

/** Applica più modifiche allo stesso materiale. */
export function patched<T extends THREE.Material>(material: T, ...patches: Patch[]): T {
	material.onBeforeCompile = shader => patches.forEach(patch => patch(shader))
	// Senza una chiave three crederebbe uguali due materiali modificati in modo diverso.
	// Il testo, non il nome: i campi di una classe, una volta compilati, possono restare senza.
	const key = patches.map(String).join()
	material.customProgramCacheKey = () => key
	return material
}

export const SEA_NOISE = `
float seaHash(vec2 p) { p = fract(p * vec2(0.1031, 0.1030)); p += dot(p, p.yx + 33.33); return fract((p.x + p.y) * p.x); }
float seaNoise(vec2 p) {
	vec2 i = floor(p), f = fract(p);
	f = f * f * (3.0 - 2.0 * f);
	return mix(mix(seaHash(i), seaHash(i + vec2(1, 0)), f.x), mix(seaHash(i + vec2(0, 1)), seaHash(i + vec2(1, 1)), f.x), f.y);
}`

const WIND = `
attribute vec2 cloth;
uniform float uTime;
/** Le vele si gonfiano e si sgonfiano, le bandiere sventolano. x è il peso della vela, y della bandiera. */
vec3 windy(vec3 p) {
	float phase = modelMatrix[3].x * 0.3 + modelMatrix[3].z * 0.2;
	float breath = sin(uTime * 1.5 + phase) * 0.16 + sin(uTime * 2.7 + phase + p.y * 0.9) * 0.10;
	float flutter = sin(uTime * 6.0 + p.x * 2.2 + p.y * 1.4 + phase) * 0.045;
	p.z += cloth.x * (0.10 + breath + flutter);
	p.x += cloth.y * sin(uTime * 7.0 + p.z * 3.6 + phase) * 0.34;
	p.y += cloth.y * sin(uTime * 4.3 + p.z * 2.4 + phase) * 0.12;
	return p;
}`

/** In quanto mare la nebbia, lontano da ciò che si è visto, diventa piena. */
const FADE = 66
/** Le isole mai viste restano una sagoma nella foschia: si capisce dove andare. */
const OUTLINE = 0.62
const OUTLINE_FADE = 50

/** Quanta foschia torna sul mare già visto, dove adesso non guarda nessuno. */
const VEILED = 0.36
/** Attorno alle isole scoperte la foschia non torna più, e poi ricomincia piano. */
const COAST = 20
const COAST_FADE = 40

/** Quanta foschia c'è in un punto: 0 dove si vede bene, un velo sul mare già visto, 1 dove non è mai arrivato nessuno. */
export const FOG_FIELD = `
uniform sampler2D uFog;
uniform float uFogSize;
float hazeAt(vec2 p) {
	vec2 uv = p / uFogSize + 0.5;
	float beyond = length(max(abs(uv - 0.5) - 0.5, 0.0)) * uFogSize / ${FADE.toFixed(1)};
	vec4 field = texture2D(uFog, uv);
	return clamp(max(1.0 - field.r, (1.0 - field.b) * ${VEILED.toFixed(2)}) + beyond, 0.0, 1.0);
}`

/** Ogni quanto si ridisegna la nebbia, e quanto ci mette ad aprirsi. */
const REDRAW = 0.06
const OPENING = 0.5

/** Ciò che i materiali del mondo hanno in comune: il vento e la nebbia. */
export class Atmosphere {
	readonly time = { value: 0 }
	private readonly cells: Float32Array
	private readonly pixels: Uint8Array
	private readonly texture: THREE.DataTexture
	private left = 0
	private readonly outlines: Float32Array
	private readonly clear: Float32Array
	private readonly coasts: Float32Array
	private known = -1

	constructor(
		private readonly vision: Vision,
		private readonly size: number,
		islands: Circle[],
	) {
		const { n } = vision
		this.cells = new Float32Array(n * n * 4)
		this.pixels = new Uint8Array(n * n * 4)
		this.texture = new THREE.DataTexture(this.pixels, n, n, THREE.RGBAFormat)
		this.texture.magFilter = this.texture.minFilter = THREE.LinearFilter
		const at = (i: number) => (i + 0.5) * FOG_CELL - size / 2
		/** 1 sulle isole, poi sempre meno in mare: `wide` è fin dove resta pieno, `fade` in quanto finisce. */
		const around = (wide: number, fade: number) =>
			Float32Array.from({ length: n * n }, (_, i) =>
				Math.max(0, ...islands.map(o => Math.min(1, 1 - (Math.hypot(at(i % n) - o.x, at(Math.floor(i / n)) - o.z) - o.r - wide) / fade))),
			)
		this.outlines = around(0, OUTLINE_FADE).map(share => share * OUTLINE)
		this.coasts = around(COAST, COAST_FADE)
		this.clear = new Float32Array(n * n)
		this.draw(1)
	}

	/** Quanto è limpido ogni punto: tutto ciò che si è visto, poi sempre meno allontanandosi. */
	private spread() {
		const { clear, outlines, vision } = this
		const { n, explored } = vision
		const known = explored.reduce((sum, on) => sum + on, 0)
		if (known === this.known) return
		this.known = known
		for (let i = 0; i < clear.length; i++) clear[i] = explored[i] ? 1 : outlines[i]
		const near = FOG_CELL / FADE
		const from = (i: number, x: number, z: number, loss: number) => {
			if (x >= 0 && z >= 0 && x < n && z < n) clear[i] = Math.max(clear[i], clear[z * n + x] - loss)
		}
		// Due passate, una per verso, bastano a portare la distanza dappertutto.
		for (const step of [1, -1])
			for (let k = 0; k < clear.length; k++) {
				const i = step > 0 ? k : clear.length - 1 - k
				const [x, z] = [i % n, Math.floor(i / n)]
				from(i, x - step, z, near)
				from(i, x, z - step, near)
				from(i, x - step, z - step, near * Math.SQRT2)
				from(i, x + step, z - step, near * Math.SQRT2)
			}
	}

	update(dt: number) {
		this.time.value += dt
		this.left -= dt
		if (this.left > 0) return
		this.draw(1 - Math.exp(-(REDRAW - this.left) / OPENING))
		this.left = REDRAW
	}

	private draw(share: number) {
		this.spread()
		const { cells, pixels, clear, coasts, vision } = this
		for (let i = 0; i < vision.explored.length; i++)
			for (const [k, on] of [[i * 4, clear[i]], [i * 4 + 1, vision.watched[i]], [i * 4 + 2, Math.max(vision.watched[i], coasts[i])]]) {
				cells[k] += (on - cells[k]) * share
				pixels[k] = cells[k] * 255
			}
		this.texture.needsUpdate = true
	}

	/** Vero se attorno a un punto c'è ancora nebbia, anche solo in parte. */
	foggy(x: number, z: number) {
		const { n } = this.vision
		const [i, j] = [x, z].map(v => Math.floor((v / this.size + 0.5) * n))
		for (let b = j - 1; b <= j + 1; b++)
			for (let a = i - 1; a <= i + 1; a++) if (a < 0 || b < 0 || a >= n || b >= n || this.misty(b * n + a)) return true
		return false
	}

	private misty(i: number) {
		return this.cells[i * 4] < 0.99 || this.cells[i * 4 + 2] < 0.99
	}

	readonly wind = (shader: Shader) => {
		shader.uniforms.uTime = this.time
		shader.vertexShader = shader.vertexShader
			.replace('#include <common>', `#include <common>\n${WIND}`)
			.replace('#include <begin_vertex>', 'vec3 transformed = windy(position);')
	}

	/** Ciò che serve a ogni shader per sapere cosa è stato esplorato. */
	get uniforms() {
		return { uFog: { value: this.texture }, uFogTime: this.time, uFogSize: { value: this.vision.n * FOG_CELL } }
	}

	/** Disegna solo ciò che sta nel mare mai visto: la rotta resta leggibile sopra le nuvole. */
	readonly unknown = (shader: Shader) => {
		Object.assign(shader.uniforms, this.uniforms)
		shader.vertexShader = shader.vertexShader
			.replace('#include <common>', '#include <common>\nvarying vec2 vFogAt;')
			.replace('#include <project_vertex>', '#include <project_vertex>\nvFogAt = (modelMatrix * instanceMatrix * vec4(transformed, 1.0)).xz;')
		shader.fragmentShader = shader.fragmentShader
			.replace('#include <common>', '#include <common>\nvarying vec2 vFogAt; uniform sampler2D uFog; uniform float uFogSize;')
			.replace('#include <opaque_fragment>', 'if (texture2D(uFog, vFogAt / uFogSize + 0.5).r > 0.8) discard;\n#include <opaque_fragment>')
	}

	/** Le navi sfumano dove finisce la vista, invece di comparire dal nulla. */
	readonly fading = (shader: Shader) => {
		Object.assign(shader.uniforms, this.uniforms)
		shader.vertexShader = shader.vertexShader
			.replace('#include <common>', '#include <common>\nvarying vec2 vFogAt;')
			.replace('#include <project_vertex>', '#include <project_vertex>\nvFogAt = (modelMatrix * vec4(transformed, 1.0)).xz;')
		shader.fragmentShader = shader.fragmentShader
			.replace('#include <common>', '#include <common>\nvarying vec2 vFogAt; uniform sampler2D uFog; uniform float uFogSize;')
			.replace(
				'#include <clipping_planes_fragment>',
				`#include <clipping_planes_fragment>
				float grain = fract(52.9829189 * fract(dot(floor(gl_FragCoord.xy), vec2(0.06711056, 0.00583715))));
				if (grain > 0.08 + 1.4 * texture2D(uFog, vFogAt / uFogSize + 0.5).g) discard;`,
			)
	}

	/** Il mare mai visto sbiadisce verso le nuvole, che stanno in `clouds.ts`. */
	readonly fog = (shader: Shader) => {
		Object.assign(shader.uniforms, this.uniforms)
		shader.vertexShader = shader.vertexShader
			.replace('#include <common>', '#include <common>\nvarying vec2 vFogAt;')
			.replace(
				'#include <project_vertex>',
				`#include <project_vertex>
				vec4 fogAt = vec4(transformed, 1.0);
				#ifdef USE_INSTANCING
					fogAt = instanceMatrix * fogAt;
				#endif
				fogAt = modelMatrix * fogAt;
				vFogAt = fogAt.xz;`,
			)
		const noise = shader.fragmentShader.includes('float seaNoise') ? '' : SEA_NOISE
		shader.fragmentShader = shader.fragmentShader
			.replace(
				'#include <common>',
				`#include <common>
				varying vec2 vFogAt;
				uniform float uFogTime;
				${FOG_FIELD}
				${noise}`,
			)
			.replace(
				'#include <opaque_fragment>',
				`float haze = hazeAt(vFogAt);
				if (haze > 0.0) {
					float drift = seaNoise(vFogAt * 0.03 + vec2(uFogTime * 0.05, uFogTime * 0.03)) * 0.6
						+ seaNoise(vFogAt * 0.09 - vec2(uFogTime * 0.07, 0.0)) * 0.4;
					float dim = smoothstep(0.0, 0.8, haze + (drift - 0.5) * 0.5 * smoothstep(0.0, 0.3, haze));
					outgoingLight = mix(outgoingLight, mix(vec3(0.36, 0.52, 0.64), vec3(0.62, 0.74, 0.82), drift), dim * 0.96);
				}
				#include <opaque_fragment>`,
			)
	}
}
