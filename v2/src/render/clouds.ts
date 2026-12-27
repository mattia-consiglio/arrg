import * as THREE from 'three'
import type { Atmosphere } from './materials'

/** Altezza a cui può arrivare la nebbia, e quella delle velature più in alto. */
export const FOG_TOP = 12
const TOP = FOG_TOP
export const VEILS = 5
/** Lato di un cubetto di nuvola da vicino. Sulla mappa raddoppia finché non è di nuovo leggibile. */
const PUFF = 1.6
/** Caselle attraversate al massimo da un raggio: quello più inclinato ne tocca meno di venti. */
const STEPS = 20
const NOISE = 128
/** Lo schermo è diviso in riquadri: si disegnano solo quelli dove c'è nebbia. */
const COLUMNS = 24
const ROWS = 14
/** Oltre questa altezza visibile i riquadri sono più grandi delle caselle di nebbia, e si disegnano tutti. */
const WIDE = 130

/** Rumore che si ripete senza giunte, a quattro scale. */
function noiseTexture() {
	const grid = (n: number) => Array.from({ length: n * n }, Math.random)
	const octaves = [8, 16, 32, 64].map(n => ({ n, values: grid(n) }))
	const raw = new Float32Array(NOISE * NOISE)
	for (let y = 0; y < NOISE; y++)
		for (let x = 0; x < NOISE; x++)
			octaves.forEach(({ n, values }, k) => {
				const [u, v] = [(x / NOISE) * n, (y / NOISE) * n]
				const [i, j] = [Math.floor(u), Math.floor(v)]
				const ease = (t: number) => t * t * (3 - 2 * t)
				const [a, b] = [ease(u - i), ease(v - j)]
				const at = (p: number, q: number) => values[(q % n) * n + (p % n)]
				raw[y * NOISE + x] += ((at(i, j) * (1 - a) + at(i + 1, j) * a) * (1 - b) + (at(i, j + 1) * (1 - a) + at(i + 1, j + 1) * a) * b) * 0.55 ** k
			})
	const [low, high] = raw.reduce(([l, h], v) => [Math.min(l, v), Math.max(h, v)], [Infinity, -Infinity])
	const texture = new THREE.DataTexture(Uint8Array.from(raw, v => ((v - low) / (high - low)) * 255), NOISE, NOISE, THREE.RedFormat)
	texture.wrapS = texture.wrapT = THREE.RepeatWrapping
	texture.magFilter = texture.minFilter = THREE.LinearFilter
	texture.needsUpdate = true
	return texture
}

export const fogUniforms = (atmosphere: Atmosphere) => ({ ...atmosphere.uniforms, uNoise: { value: noiseTexture() }, uPuff: { value: PUFF } })
/** Da lontano i cubetti raddoppiano, altrimenti non si vedrebbero. */
export const puffFor = (span: number) => PUFF * 2 ** Math.max(0, Math.round(Math.log2(span / 210)))

const VERTEX = `
uniform mat4 uFromScreen;
uniform vec3 uDown;
varying vec2 vTop;
void main() {
	// Dove il raggio di questo punto dello schermo entra nello strato di nebbia.
	vec4 start = uFromScreen * vec4(position.xy, -1.0, 1.0);
	vTop = start.xz + uDown.xz * (start.y - ${TOP.toFixed(1)});
	gl_Position = vec4(position.xy, 0.0, 1.0);
}`

/** La forma della nebbia, uguale per chi la disegna in un modo o nell'altro. */
export const FOG_SHAPE = `
uniform sampler2D uFog;
uniform sampler2D uNoise;
uniform float uFogTime;
uniform float uFogSize;
uniform float uPuff;

// Dentro i cicli si legge sempre il primo livello della texture: con texture2D Direct3D srotola
// tutto il ciclo, e su Windows la compilazione può bloccare la scheda video.
float explored(vec2 p) {
	vec2 uv = p / uFogSize + 0.5;
	vec2 inside = step(vec2(0.0), uv) * step(uv, vec2(1.0));
	return textureLod(uFog, uv, 0.0).r * inside.x * inside.y;
}

/** Banchi larghi che scorrono piano, con sbuffi piccoli sopra. */
float billow(vec2 p) {
	// Da lontano i banchi crescono insieme ai cubetti, altrimenti sarebbero rumore.
	p *= 1.6 / uPuff;
	return textureLod(uNoise, p / 210.0 + vec2(uFogTime * 0.0016, uFogTime * 0.0009), 0.0).r * 0.68
		+ textureLod(uNoise, p / 74.0 - vec2(uFogTime * 0.0031, 0.0), 0.0).r * 0.32;
}

/** Quanto è alta la colonna di nebbia in una casella, 0 se il mare è già stato visto. */
float heightAt(vec2 cell) {
	vec2 p = (cell + 0.5) * uPuff;
	float known = explored(p);
	if (known > 0.99) return 0.0;
	float n = billow(p);
	float unknown = 1.0 - smoothstep(0.12, 0.80, known + (n - 0.5) * 0.4);
	float shape = smoothstep(0.22, 0.78, n);
	float h = unknown * (2.4 + ${(TOP - 2.4).toFixed(1)} * shape);
	return floor(h / 1.2) * 1.2;
}

/** Velature sottili sopra i banchi, che scorrono in un altro verso. */
float veilAt(vec2 p) {
	vec2 q = (floor(p / (uPuff * 2.0)) + 0.5) * uPuff * 2.0;
	float n = textureLod(uNoise, q * 1.6 / uPuff * vec2(0.0042, 0.0085) + vec2(-uFogTime * 0.0045, uFogTime * 0.0012), 0.0).r;
	return step(0.60, n) * (1.0 - smoothstep(0.05, 0.35, explored(q)));
}`

const FRAGMENT = `
uniform vec3 uDown;
uniform mat4 uToScreen;
varying vec2 vTop;
${FOG_SHAPE}

void main() {
	vec2 way = uDown.xz;
	// Sul mare tutto esplorato non c'è nulla da cercare.
	if (min(explored(vTop), min(explored(vTop + way * ${(TOP / 2).toFixed(1)}), explored(vTop + way * ${TOP.toFixed(1)}))) > 0.98) discard;

	vec2 cell = floor(vTop / uPuff);
	vec2 side = sign(way);
	vec2 pace = uPuff / max(abs(way), vec2(1e-5));
	vec2 next = ((cell + max(side, 0.0)) * uPuff - vTop) / (way + (1.0 - abs(side)) * 1e-5);
	if (side.x == 0.0) next.x = 1e9;
	if (side.y == 0.0) next.y = 1e9;
	float fall = 0.0, h = 0.0, light = -1.0;
	for (int i = 0; i < ${STEPS}; i++) {
		h = heightAt(cell);
		float leave = min(next.x, next.y);
		if (h > 0.0 && ${TOP.toFixed(1)} - fall <= h) {
			// Faccia di lato: una è in luce e l'altra in ombra, più scure verso il basso.
			light = (light == -1.0 || light > 0.5 ? 0.80 : 0.62);
			break;
		}
		if (h > 0.0 && ${TOP.toFixed(1)} - leave <= h) { fall = ${TOP.toFixed(1)} - h; light = 1.0; break; }
		if (leave >= ${TOP.toFixed(1)}) discard;
		fall = leave;
		if (next.x < next.y) { cell.x += side.x; next.x += pace.x; light = 0.9; }
		else { cell.y += side.y; next.y += pace.y; light = 0.1; }
	}
	if (light < 0.2) discard;

	vec2 at = vTop + way * fall;
	float y = ${TOP.toFixed(1)} - fall;
	// Gli strati bassi sono azzurrini, quelli alti quasi bianchi.
	float level = clamp(y / ${TOP.toFixed(1)}, 0.0, 1.0);
	vec3 color = mix(vec3(0.40, 0.56, 0.69), vec3(0.94, 0.965, 0.98), smoothstep(0.0, 0.95, level));
	color *= light;
	if (light == 1.0) {
		// Ombra dei banchi più alti, dalla parte del sole.
		float above = max(heightAt(cell + vec2(1.0, 1.0)) - h - 1.0, heightAt(cell + vec2(1.0, 3.0)) - h - 2.4);
		color *= 1.0 - 0.22 * clamp(above / 2.4, 0.0, 1.0);
	}
	color *= 1.0 - 0.10 * veilAt(at + vec2(3.0, 6.0));
	color = mix(color, vec3(1.0), 0.42 * veilAt(vTop - way * ${VEILS.toFixed(1)}));
	gl_FragColor = vec4(color, 1.0);
	#include <colorspace_fragment>
	vec4 clip = uToScreen * vec4(at.x, y, at.y, 1.0);
	gl_FragDepth = clamp(clip.z / clip.w * 0.5 + 0.5, 0.0, 1.0);
}`

/** La nebbia sul mare mai visto: colonne di cubetti di altezze diverse, disegnate cercando per ogni punto dello schermo la prima che si incontra. */
export class Clouds {
	readonly mesh: THREE.Mesh
	private readonly uniforms

	private readonly geometry = new THREE.PlaneGeometry(2, 2, COLUMNS, ROWS)
	private readonly tiles = Array.from(this.geometry.getIndex()!.array)
	private readonly corner = new THREE.Vector3()

	constructor(private readonly atmosphere: Atmosphere) {
		this.uniforms = {
			...fogUniforms(atmosphere),
			uDown: { value: new THREE.Vector3() },
			uFromScreen: { value: new THREE.Matrix4() },
			uToScreen: { value: new THREE.Matrix4() },
		}
		this.mesh = new THREE.Mesh(
			this.geometry,
			new THREE.ShaderMaterial({ name: 'nebbia', uniforms: this.uniforms, vertexShader: VERTEX, fragmentShader: FRAGMENT }),
		)
		this.mesh.frustumCulled = false
		// Per prima: ciò che sta sotto la nebbia non va nemmeno disegnato.
		this.mesh.renderOrder = -10
	}

	/** Falso per le schede video lente: resta il velo piatto sul mare. */
	enabled = true

	/** `span` è quanto mare si vede in altezza. */
	update(camera: THREE.OrthographicCamera, span: number) {
		if (!this.enabled) {
			this.mesh.visible = false
			return
		}
		const { uDown, uFromScreen, uToScreen, uPuff } = this.uniforms
		camera.getWorldDirection(uDown.value)
		uDown.value.divideScalar(-uDown.value.y)
		uToScreen.value.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse)
		uFromScreen.value.copy(uToScreen.value).invert()
		uPuff.value = puffFor(span)
		this.pickTiles(uDown.value, span > WIDE)
	}

	/** Dove il mare è già tutto visto non si calcola nulla. */
	private pickTiles(down: THREE.Vector3, everywhere: boolean) {
		const index = this.geometry.getIndex()!
		const corners = this.geometry.getAttribute('position')
		const foggy = Array.from({ length: corners.count }, (_, i) => {
			if (everywhere) return true
			const { x, y, z } = this.corner.set(corners.getX(i), corners.getY(i), -1).applyMatrix4(this.uniforms.uFromScreen.value)
			return [0, TOP / 2, TOP].some(depth => {
				const fall = y - TOP + depth
				return this.atmosphere.foggy(x + down.x * fall, z + down.z * fall)
			})
		})
		let n = 0
		for (let i = 0; i < this.tiles.length; i += 6) {
			const tile = this.tiles.slice(i, i + 6)
			if (tile.some(corner => foggy[corner])) for (const corner of tile) index.setX(n++, corner)
		}
		index.needsUpdate = true
		this.geometry.setDrawRange(0, n)
		this.mesh.visible = n > 0
	}
}
