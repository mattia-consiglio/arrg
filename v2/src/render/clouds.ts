import * as THREE from 'three'
import { FOG_FIELD, type Atmosphere } from './materials'

/** Altezza a cui può arrivare la nebbia. */
const TOP = 13
/** Velature trasparenti una sopra l'altra: sono loro a dare spessore. Sul telefono meno, per non scaldarlo. */
const LAYERS = matchMedia('(pointer: coarse)').matches ? 6 : 9
/** Con meno veli ognuno copre di più, così la nebbia è fitta uguale. */
const VEIL = 1 - 0.58 ** (9 / LAYERS)
const NOISE = 256
/** Lo schermo è diviso in riquadri: si disegnano solo quelli dove c'è nebbia. */
const COLUMNS = 24
const ROWS = 14
/** Oltre questa altezza visibile i riquadri sono più grandi delle caselle di nebbia, e si disegnano tutti. */
const WIDE = 130

/** Rumore che si ripete senza giunte. Nel secondo canale c'è la luce: chiaro dove il banco guarda il sole. */
function noiseTexture() {
	const octaves = [4, 8, 16, 32, 64, 128].map(n => ({ n, values: Array.from({ length: n * n }, Math.random) }))
	const raw = new Float32Array(NOISE * NOISE)
	const ease = (t: number) => t * t * (3 - 2 * t)
	for (let y = 0; y < NOISE; y++)
		for (let x = 0; x < NOISE; x++)
			octaves.forEach(({ n, values }, k) => {
				const [u, v] = [(x / NOISE) * n, (y / NOISE) * n]
				const [i, j] = [Math.floor(u), Math.floor(v)]
				const [a, b] = [ease(u - i), ease(v - j)]
				const at = (p: number, q: number) => values[(q % n) * n + (p % n)]
				raw[y * NOISE + x] += ((at(i, j) * (1 - a) + at(i + 1, j) * a) * (1 - b) + (at(i, j + 1) * (1 - a) + at(i + 1, j + 1) * a) * b) * 0.55 ** k
			})
	const [low, high] = raw.reduce(([l, h], v) => [Math.min(l, v), Math.max(h, v)], [Infinity, -Infinity])
	const height = (x: number, y: number) => (raw[(y % NOISE) * NOISE + (x % NOISE)] - low) / (high - low)
	const pixels = new Uint8Array(NOISE * NOISE * 2)
	for (let y = 0; y < NOISE; y++)
		for (let x = 0; x < NOISE; x++) {
			const here = height(x, y)
			const sunward = (height(x + 3, y + 6) + height(x + 6, y + 12)) / 2
			pixels.set([here * 255, Math.max(0, Math.min(1, 0.5 + (here - sunward) * 1.6)) * 255], (y * NOISE + x) * 2)
		}
	const texture = new THREE.DataTexture(pixels, NOISE, NOISE, THREE.RGFormat)
	texture.wrapS = texture.wrapT = THREE.RepeatWrapping
	texture.magFilter = THREE.LinearFilter
	// Da lontano i dettagli si fondono da soli invece di sfarfallare.
	texture.minFilter = THREE.LinearMipmapLinearFilter
	texture.generateMipmaps = true
	texture.needsUpdate = true
	return texture
}

const VERTEX = `
attribute float aLayer;
uniform mat4 uFromScreen;
uniform mat4 uToScreen;
uniform vec3 uDown;
varying vec2 vAt;
varying float vLayer;
void main() {
	// Il punto di questo strato che sta sotto questo punto dello schermo.
	vec4 start = uFromScreen * vec4(position.xy, -1.0, 1.0);
	float y = aLayer * ${TOP.toFixed(1)};
	vAt = start.xz + uDown.xz * (start.y - y);
	vLayer = aLayer;
	gl_Position = uToScreen * vec4(vAt.x, y, vAt.y, 1.0);
}`

// Niente cicli né profondità scritta a mano: Direct3D, cioè Chrome su Windows, non li digerisce.
const FRAGMENT = `
${FOG_FIELD}
uniform sampler2D uNoise;
uniform float uFogTime;
varying vec2 vAt;
varying float vLayer;
void main() {
	float haze = hazeAt(vAt);
	// Gli strati alti scorrono un po' più in fretta: la nebbia si sfilaccia invece di muoversi in blocco.
	vec2 wind = vec2(uFogTime, uFogTime * 0.55) * (0.7 + vLayer);
	vec2 banks = texture2D(uNoise, (vAt + wind * 0.55) / 270.0).rg;
	vec2 wisps = texture2D(uNoise, (vAt + (banks - 0.5) * 16.0 + wind * vec2(1.1, -0.5)) / 88.0).rg;
	float body = banks.r * 0.62 + wisps.r * 0.38;
	float top = smoothstep(0.08, 0.85, haze) * (0.12 + 1.25 * smoothstep(0.22, 0.82, body));
	float thick = smoothstep(0.0, 0.42, top - vLayer);
	float light = clamp(banks.g * 0.5 + wisps.g * 0.5 + (vLayer - 0.35) * 0.35, 0.0, 1.0);
	vec3 color = mix(vec3(0.42, 0.55, 0.66), vec3(0.93, 0.955, 0.97), smoothstep(0.22, 0.72, light));
	gl_FragColor = vec4(color, thick * ${VEIL.toFixed(3)});
	#include <colorspace_fragment>
}`

/** La nebbia sul mare mai visto: velature morbide sovrapposte, più fitte dove i banchi sono alti. */
export class Clouds {
	readonly mesh: THREE.Mesh
	/** Falso per le schede video lente: resta il velo piatto sul mare. */
	enabled = true
	private readonly uniforms
	private readonly geometry = new THREE.InstancedBufferGeometry()
	private readonly tiles: number[]
	/** Per ogni angolo delle caselle, 1 se lì c'è nebbia. */
	private readonly foggy: Uint8Array
	private readonly corner = new THREE.Vector3()

	constructor(private readonly atmosphere: Atmosphere) {
		const plane = new THREE.PlaneGeometry(2, 2, COLUMNS, ROWS)
		this.tiles = Array.from(plane.getIndex()!.array)
		this.foggy = new Uint8Array(plane.getAttribute('position').count)
		this.geometry.setAttribute('position', plane.getAttribute('position'))
		this.geometry.setIndex(plane.getIndex())
		// Dal basso verso l'alto, così ogni velo si stende su quelli sotto.
		const layers = Float32Array.from({ length: LAYERS }, (_, i) => (i + 0.5) / LAYERS)
		this.geometry.setAttribute('aLayer', new THREE.InstancedBufferAttribute(layers, 1))
		this.geometry.instanceCount = LAYERS
		this.uniforms = {
			...atmosphere.uniforms,
			uNoise: { value: noiseTexture() },
			uDown: { value: new THREE.Vector3() },
			uFromScreen: { value: new THREE.Matrix4() },
			uToScreen: { value: new THREE.Matrix4() },
		}
		this.mesh = new THREE.Mesh(
			this.geometry,
			new THREE.ShaderMaterial({
				name: 'nebbia', uniforms: this.uniforms, vertexShader: VERTEX, fragmentShader: FRAGMENT, transparent: true, depthWrite: false,
			}),
		)
		this.mesh.frustumCulled = false
		this.mesh.renderOrder = 1
	}

	/** `span` è quanto mare si vede in altezza. */
	update(camera: THREE.OrthographicCamera, span: number) {
		this.mesh.visible = this.enabled
		if (!this.enabled) return
		const { uDown, uFromScreen, uToScreen } = this.uniforms
		camera.getWorldDirection(uDown.value)
		uDown.value.divideScalar(-uDown.value.y)
		uToScreen.value.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse)
		uFromScreen.value.copy(uToScreen.value).invert()
		this.pickTiles(uDown.value, span > WIDE)
	}

	/** Dove il mare è già tutto visto non si calcola nulla. */
	private pickTiles(down: THREE.Vector3, everywhere: boolean) {
		const index = this.geometry.getIndex()!
		const corners = this.geometry.getAttribute('position')
		for (let i = 0; i < corners.count; i++) {
			this.foggy[i] = 1
			if (everywhere) continue
			const { x, y, z } = this.corner.set(corners.getX(i), corners.getY(i), -1).applyMatrix4(this.uniforms.uFromScreen.value)
			this.foggy[i] = 0
			for (let height = 0; height <= TOP && !this.foggy[i]; height += TOP / 2) this.foggy[i] = Number(this.atmosphere.foggy(x + down.x * (y - height), z + down.z * (y - height)))
		}
		let n = 0
		for (let i = 0; i < this.tiles.length; i += 6) {
			let any = 0
			for (let k = i; k < i + 6; k++) any |= this.foggy[this.tiles[k]]
			if (any) for (let k = i; k < i + 6; k++) index.setX(n++, this.tiles[k])
		}
		index.needsUpdate = true
		this.geometry.setDrawRange(0, n)
		this.mesh.visible = n > 0
	}
}
