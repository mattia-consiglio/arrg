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

	/** Vero se attorno a un punto c'è ancora nebbia, anche solo in parte. */
	foggy(x: number, z: number) {
		const { n } = this.vision
		const [i, j] = [x, z].map(v => Math.floor((v / this.size + 0.5) * n))
		for (let b = j - 1; b <= j + 1; b++)
			for (let a = i - 1; a <= i + 1; a++) if (a < 0 || b < 0 || a >= n || b >= n || this.cells[(b * n + a) * 2] < 0.99) return true
		return false
	}

	readonly wind = (shader: Shader) => {
		shader.uniforms.uTime = this.time
		shader.vertexShader = shader.vertexShader
			.replace('#include <common>', `#include <common>\n${WIND}`)
			.replace('#include <begin_vertex>', 'vec3 transformed = windy(position);')
	}

	/** Ciò che serve a ogni shader per sapere cosa è stato esplorato. */
	get uniforms() {
		return { uFog: { value: this.texture }, uFogTime: this.time, uFogSize: { value: this.vision.n * (this.size / this.vision.n) } }
	}

	/** Disegna solo ciò che sta nel mare mai visto: la rotta resta leggibile sopra le nuvole. */
	readonly unknown = (shader: Shader) => {
		Object.assign(shader.uniforms, this.uniforms)
		shader.vertexShader = shader.vertexShader
			.replace('#include <common>', '#include <common>\nvarying vec2 vFogAt;')
			.replace('#include <project_vertex>', '#include <project_vertex>\nvFogAt = (modelMatrix * instanceMatrix * vec4(transformed, 1.0)).xz;')
		shader.fragmentShader = shader.fragmentShader
			.replace('#include <common>', '#include <common>\nvarying vec2 vFogAt; uniform sampler2D uFog; uniform float uFogSize;')
			.replace('#include <opaque_fragment>', 'if (texture2D(uFog, vFogAt / uFogSize + 0.5).r > 0.6) discard;\n#include <opaque_fragment>')
	}

	/** Il mare mai visto sbiadisce verso le nuvole, che stanno in `clouds.ts`. Quello che non si vede adesso è velato. */
	readonly fog = (shader: Shader) => {
		Object.assign(shader.uniforms, this.uniforms)
		shader.vertexShader = shader.vertexShader
			.replace('#include <common>', '#include <common>\nvarying vec2 vFogAt;\nuniform sampler2D uFog;\nuniform float uFogSize;')
			.replace(
				'#include <project_vertex>',
				`#include <project_vertex>
				vec4 fogAt = vec4(transformed, 1.0);
				#ifdef USE_INSTANCING
					fogAt = instanceMatrix * fogAt;
				#endif
				fogAt = modelMatrix * fogAt;
				vFogAt = fogAt.xz;
				// Una montagna mai vista non spunta dalle nuvole: sale dal mare quando la si scopre.
				if (fogAt.y > 0.0) {
					fogAt.y *= smoothstep(0.45, 0.85, texture2D(uFog, fogAt.xz / uFogSize + 0.5).r);
					gl_Position = projectionMatrix * viewMatrix * fogAt;
				}`,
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
				vec3 dull = mix(outgoingLight, vec3(0.62, 0.74, 0.80), 0.20 + 0.16 * floor(drift * 6.0) / 6.0);
				vec3 cloud = mix(vec3(0.46, 0.60, 0.70), vec3(0.74, 0.83, 0.88), floor(drift * 7.0) / 7.0);
				outgoingLight = mix(cloud, mix(dull, outgoingLight, seen), known);
				#include <opaque_fragment>`,
			)
	}
}
