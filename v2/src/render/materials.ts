import * as THREE from 'three'
import type { Vision } from '../sim/vision'

export type Shader = THREE.WebGLProgramParametersWithUniforms
type Patch = (shader: Shader) => void

/** Applica più modifiche allo stesso materiale. */
export function patched<T extends THREE.Material>(material: T, ...patches: Patch[]): T {
	material.onBeforeCompile = shader => patches.forEach(patch => patch(shader))
	// Senza una chiave three crederebbe uguali due materiali modificati in modo diverso.
	material.customProgramCacheKey = () => patches.map(patch => patch.name).join()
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

	constructor(
		private readonly vision: Vision,
		private readonly size: number,
	) {
		const { n } = vision
		this.cells = new Float32Array(n * n * 2)
		this.pixels = new Uint8Array(n * n * 2)
		this.texture = new THREE.DataTexture(this.pixels, n, n, THREE.RGFormat)
		this.texture.magFilter = this.texture.minFilter = THREE.LinearFilter
		this.draw(1)
	}

	update(dt: number) {
		this.time.value += dt
		this.left -= dt
		if (this.left > 0) return
		this.draw(1 - Math.exp(-(REDRAW - this.left) / OPENING))
		this.left = REDRAW
	}

	private draw(share: number) {
		const { cells, pixels, vision } = this
		for (let i = 0; i < vision.explored.length; i++)
			for (const [k, on] of [[i * 2, vision.explored[i]], [i * 2 + 1, vision.watched[i]]]) {
				cells[k] += (on - cells[k]) * share
				pixels[k] = cells[k] * 255
			}
		this.texture.needsUpdate = true
	}

	readonly wind = (shader: Shader) => {
		shader.uniforms.uTime = this.time
		shader.vertexShader = shader.vertexShader
			.replace('#include <common>', `#include <common>\n${WIND}`)
			.replace('#include <begin_vertex>', 'vec3 transformed = windy(position);')
	}

	/** Il mare mai visto è coperto di nuvole, quello che non si vede adesso è spento. */
	readonly fog = (shader: Shader) => {
		Object.assign(shader.uniforms, { uFog: { value: this.texture }, uFogTime: this.time, uFogSize: { value: this.vision.n * (this.size / this.vision.n) } })
		shader.vertexShader = shader.vertexShader
			.replace('#include <common>', '#include <common>\nvarying vec2 vFogAt;')
			.replace(
				'#include <project_vertex>',
				`#include <project_vertex>
				vec4 fogAt = vec4(transformed, 1.0);
				#ifdef USE_INSTANCING
					fogAt = instanceMatrix * fogAt;
				#endif
				vFogAt = (modelMatrix * fogAt).xz;`,
			)
		const noise = shader.fragmentShader.includes('float seaNoise') ? '' : SEA_NOISE
		shader.fragmentShader = shader.fragmentShader
			.replace(
				'#include <common>',
				`#include <common>
				varying vec2 vFogAt;
				uniform sampler2D uFog;
				uniform float uFogTime;
				uniform float uFogSize;
				${noise}`,
			)
			.replace(
				'#include <opaque_fragment>',
				`vec2 puff = floor(vFogAt / 1.6) * 1.6;
				vec2 fogUv = puff / uFogSize + 0.5;
				vec2 lit = texture2D(uFog, fogUv).rg * step(0.0, fogUv.x) * step(fogUv.x, 1.0) * step(0.0, fogUv.y) * step(fogUv.y, 1.0);
				float drift = seaNoise(puff * 0.045 + vec2(uFogTime * 0.05, uFogTime * 0.03)) * 0.65
					+ seaNoise(puff * 0.14 - vec2(uFogTime * 0.07, 0.0)) * 0.35;
				float known = smoothstep(0.38, 0.62, lit.r + (drift - 0.5) * 0.5);
				float seen = smoothstep(0.25, 0.75, lit.g + (drift - 0.5) * 0.3);
				vec3 dull = mix(outgoingLight, vec3(dot(outgoingLight, vec3(0.3, 0.6, 0.1))), 0.3) * 0.68 + vec3(0.015, 0.03, 0.045);
				vec3 cloud = mix(vec3(0.13, 0.20, 0.26), vec3(0.34, 0.43, 0.49), floor(drift * 7.0) / 7.0);
				outgoingLight = mix(cloud, mix(dull, outgoingLight, seen), known);
				#include <opaque_fragment>`,
			)
	}
}
