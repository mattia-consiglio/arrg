import * as THREE from 'three'
import { PITCH, seaAt, WALL } from '../sim/chart'
import type { Circle } from '../sim/types'
import { FOG_CELL, middleOf, type Vision } from '../sim/vision'
import { WIND_GLSL } from './wind'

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

const CLOTH = `
attribute vec2 cloth;
uniform float uTime;
/** Il vento visto dalla nave. */
vec2 leeward() { return normalize((transpose(mat3(modelMatrix)) * vec3(${WIND_GLSL}, 0.0).xzy).xz); }
/** Le vele si gonfiano e si sgonfiano, le bandiere sventolano. x è il peso della vela, y la distanza dall'asta di una bandiera. */
vec3 windy(vec3 p) {
	float phase = modelMatrix[3].x * 0.3 + modelMatrix[3].z * 0.2;
	float breath = sin(uTime * 1.5 + phase) * 0.16 + sin(uTime * 2.7 + phase + p.y * 0.9) * 0.10;
	float flutter = sin(uTime * 6.0 + p.x * 2.2 + p.y * 1.4 + phase) * 0.045;
	float swell = 0.10 + breath + flutter;
	p.z += max(cloth.x, 0.0) * swell;
	// Le vele di taglio hanno peso negativo e si gonfiano di lato.
	p.x += max(-cloth.x, 0.0) * swell * 0.8;
	if (cloth.y > 0.0) {
		// Le bandiere puntano dove va il vento del mondo, comunque sia girata la nave. y è la distanza dall'asta.
		vec2 way = leeward(), across = vec2(way.y, -way.x);
		p.z += cloth.y;
		p.xz += way * cloth.y * 0.96 + across * sin(uTime * 7.0 - cloth.y * 3.6 + phase) * min(cloth.y, 1.4) * 0.24;
		p.y += sin(uTime * 4.3 - cloth.y * 2.4 + phase) * min(cloth.y, 1.4) * 0.09;
	}
	return p;
}`

/** In quanto mare la nebbia, lontano da ciò che si è visto, diventa piena. */
const FADE = 66
/** Le isole mai viste restano una sagoma nella foschia: si capisce dove andare. */
const OUTLINE = 0.62
const OUTLINE_FADE = 50
/** Anche le mura si intuiscono. */
const WALL_OUTLINE = 0.62
const WALL_FADE = 42

/** Quanta foschia torna sul mare già visto, dove adesso non guarda nessuno. */
const VEILED = 0.36
/** Attorno alle isole scoperte la foschia non torna più, e poi ricomincia piano. */
const COAST = 20
const COAST_FADE = 40

/** Quanta foschia c'è in un punto: 0 dove si vede bene, un velo sul mare già visto, 1 dove non è mai arrivato nessuno. */
export const FOG_FIELD = `
uniform sampler2D uFog;
/** Il rettangolo del mondo: l'angolo e i lati. */
uniform vec4 uFogArea;
float hazeAt(vec2 p) {
	vec2 uv = (p - uFogArea.xy) / uFogArea.zw;
	float beyond = length(max(abs(uv - 0.5) - 0.5, 0.0) * uFogArea.zw) / ${FADE.toFixed(1)};
	vec4 field = texture2D(uFog, uv);
	return clamp(max(1.0 - field.r, (1.0 - field.g) * ${VEILED.toFixed(2)}) + beyond, 0.0, 1.0);
}`

/** Ogni quanto si ridisegna la nebbia, e quanto ci mette ad aprirsi. */
const REDRAW = 0.06
const OPENING = 0.5

/** Ciò che i materiali del mondo hanno in comune: il vento e la nebbia. */
export class Atmosphere {
	readonly time = { value: 0 }
	private cells = new Float32Array(0)
	private pixels = new Uint8Array(0)
	private texture: THREE.DataTexture | null = null
	private left = 0
	private outlines = new Float32Array(0)
	private clear = new Float32Array(0)
	private coasts = new Float32Array(0)
	private known = -1
	private from = { x: 0, z: 0 }
	private nx = 0
	private nz = 0
	/** Ciò che serve a ogni shader per sapere cosa è stato esplorato. Restano gli stessi anche quando il mondo si allarga. */
	readonly uniforms = { uFog: { value: null as THREE.Texture | null }, uFogTime: this.time, uFogArea: { value: new THREE.Vector4() } }

	constructor(private readonly vision: Vision, islands: Circle[], seas: number) {
		this.stretch(islands, seas)
		this.draw(1)
	}

	/** Il mondo si è allargato: la nebbia già aperta resta aperta. `seas` è quanti mari si vedono, con le loro mura. */
	stretch(islands: Circle[], seas: number) {
		const { nx, nz, bounds } = this.vision
		const old = { cells: this.cells, nx: this.nx, nz: this.nz, dx: Math.round((this.from.x - bounds.x) / FOG_CELL), dz: Math.round((this.from.z - bounds.z) / FOG_CELL) }
		Object.assign(this, { nx, nz, from: { x: bounds.x, z: bounds.z }, known: -1 })
		this.cells = new Float32Array(nx * nz * 2)
		for (let z = 0; z < old.nz; z++) this.cells.set(old.cells.subarray(z * old.nx * 2, (z + 1) * old.nx * 2), ((z + old.dz) * nx + old.dx) * 2)
		this.pixels = new Uint8Array(nx * nz * 2)
		this.outlines = new Float32Array(nx * nz)
		this.coasts = new Float32Array(nx * nz)
		this.clear = new Float32Array(nx * nz)
		const walled = (x: number, z: number) => [-WALL_FADE, WALL_FADE].some(dx => [-WALL_FADE, WALL_FADE].some(dz => seaAt({ x: x + dx, z: z + dz }) <= seas))
		for (let z = 0; z < nz; z++)
			for (let x = 0; x < nx; x++) {
				const [px, pz] = [middleOf(x, bounds.x), middleOf(z, bounds.z)]
				let land = Infinity
				for (const o of islands) land = Math.min(land, Math.hypot(px - o.x, pz - o.z) - o.r)
				/** 1 fino a `wide` metri, poi sempre meno in altri `fade`. */
				const around = (away: number, wide: number, fade: number) => Math.max(0, Math.min(1, 1 - (away - wide) / fade))
				// Le mura stanno a metà strada tra un mare e l'altro.
				const wall = Math.min(...[px, pz].map(v => Math.abs((((v / PITCH) % 1) + 1) % 1 - 0.5) * PITCH)) - WALL
				this.outlines[z * nx + x] = Math.max(around(land, 0, OUTLINE_FADE) * OUTLINE, walled(px, pz) ? around(wall, FOG_CELL, WALL_FADE) * WALL_OUTLINE : 0)
				this.coasts[z * nx + x] = around(land, COAST, COAST_FADE)
			}
		this.texture?.dispose()
		this.texture = new THREE.DataTexture(this.pixels, nx, nz, THREE.RGFormat)
		this.texture.magFilter = this.texture.minFilter = THREE.LinearFilter
		// Due canali da un byte: con un numero dispari di caselle le righe non sono multiple di quattro.
		this.texture.unpackAlignment = 1
		this.uniforms.uFog.value = this.texture
		this.uniforms.uFogArea.value.set(bounds.x, bounds.z, bounds.width, bounds.depth)
	}

	/** Quanto è limpido ogni punto: tutto ciò che si è visto, poi sempre meno allontanandosi. */
	private spread() {
		const { clear, outlines, vision, nx, nz } = this
		if (vision.known === this.known) return
		this.known = vision.known
		for (let i = 0; i < clear.length; i++) clear[i] = vision.explored[i] ? 1 : outlines[i]
		const near = FOG_CELL / FADE
		const across = near * Math.SQRT2
		// Due passate, una per verso, bastano a portare la distanza dappertutto.
		for (const step of [1, -1])
			for (let k = 0; k < clear.length; k++) {
				const i = step > 0 ? k : clear.length - 1 - k
				const x = i % nx
				const z = (i - x) / nx
				const [before, after] = [x - step >= 0 && x - step < nx, x + step >= 0 && x + step < nx]
				let best = clear[i]
				if (before) best = Math.max(best, clear[i - step] - near)
				if (z - step >= 0 && z - step < nz) {
					const up = i - step * nx
					best = Math.max(best, clear[up] - near)
					if (before) best = Math.max(best, clear[up - step] - across)
					if (after) best = Math.max(best, clear[up + step] - across)
				}
				clear[i] = best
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
		const { cells, pixels, clear, coasts } = this
		const { watched } = this.vision
		for (let i = 0; i < clear.length; i++) {
			const k = i * 2
			cells[k] += (clear[i] - cells[k]) * share
			cells[k + 1] += (Math.max(watched[i], coasts[i]) - cells[k + 1]) * share
			pixels[k] = cells[k] * 255
			pixels[k + 1] = cells[k + 1] * 255
		}
		this.texture!.needsUpdate = true
	}

	/** Vero se attorno a un punto c'è ancora nebbia, anche solo in parte. */
	foggy(x: number, z: number) {
		const { nx, nz, from } = this
		const [i, j] = [Math.floor((x - from.x) / FOG_CELL), Math.floor((z - from.z) / FOG_CELL)]
		for (let b = j - 1; b <= j + 1; b++)
			for (let a = i - 1; a <= i + 1; a++) if (a < 0 || b < 0 || a >= nx || b >= nz || this.misty(b * nx + a)) return true
		return false
	}

	private misty(i: number) {
		return this.cells[i * 2] < 0.99 || this.cells[i * 2 + 1] < 0.99
	}

	readonly wind = (shader: Shader) => {
		shader.uniforms.uTime = this.time
		shader.vertexShader = shader.vertexShader
			.replace('#include <common>', `#include <common>\n${CLOTH}`)
			.replace('#include <beginnormal_vertex>', '#include <beginnormal_vertex>\nif (cloth.y > 0.0) { vec2 way = leeward(); objectNormal = vec3(-way.y, 0.0, way.x) * sign(normal.x); }')
			.replace('#include <begin_vertex>', 'vec3 transformed = windy(position);')
	}

	/** Disegna solo ciò che sta nel mare mai visto: la rotta resta leggibile sopra le nuvole. */
	readonly unknown = (shader: Shader) => {
		Object.assign(shader.uniforms, this.uniforms)
		shader.vertexShader = shader.vertexShader
			.replace('#include <common>', '#include <common>\nvarying vec2 vFogAt;')
			.replace('#include <project_vertex>', '#include <project_vertex>\nvFogAt = (modelMatrix * instanceMatrix * vec4(transformed, 1.0)).xz;')
		shader.fragmentShader = shader.fragmentShader
			.replace('#include <common>', '#include <common>\nvarying vec2 vFogAt; uniform sampler2D uFog; uniform vec4 uFogArea;')
			.replace('#include <opaque_fragment>', 'if (texture2D(uFog, (vFogAt - uFogArea.xy) / uFogArea.zw).r > 0.8) discard;\n#include <opaque_fragment>')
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
