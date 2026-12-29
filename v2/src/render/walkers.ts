import * as THREE from 'three'
import { GLOW_ORDER } from './night'
import { patched, type Shader } from './materials'

/**
 * Le persone che camminano ricavate dai modelli in alta definizione fatti con Blender (v2/blender).
 * Il passo, con le stoffe già simulate, sta in una tabella: una riga per posa, una colonna per punto.
 */
interface Head {
	punti: number
	vertici: number
	indici: number
	pose: number
	/** Quanti secondi dura un giro del passo, e quanti metri al secondo fa il piede a terra. */
	durata: number
	velocita: number
	/** C'è qualcosa di acceso (una lanterna, il ferro rovente): dove sta la luce in ogni posa. */
	luce?: [number, number, number][]
	lo: [number, number, number]
	hi: [number, number, number]
}

/** Le pose stanno su più righe: una texture non può essere larga quanto i punti. */
const WIDE = 1024

function texture(data: Uint16Array | Int8Array, points: number, poses: number, format: 'place' | 'normal') {
	const tall = Math.ceil(points / WIDE)
	const all = new Float32Array(WIDE * tall * poses * 4)
	const unit = format === 'place' ? 65535 : 127
	for (let pose = 0; pose < poses; pose++)
		for (let i = 0; i < points; i++)
			for (let k = 0; k < 3; k++) all[(pose * tall * WIDE + i) * 4 + k] = data[(pose * points + i) * 3 + k] / unit
	const map = new THREE.DataTexture(all, WIDE, tall * poses, THREE.RGBAFormat, THREE.FloatType)
	map.needsUpdate = true
	return map
}

const POSES = `
	uniform sampler2D uPlaces, uNormals;
	uniform float uStep, uPoses, uTall;
	uniform vec3 uLow, uSpan;
	attribute float point, glow;
	varying float vGlow;
	vec3 posed(sampler2D from, float pose) {
		return texelFetch(from, ivec2(int(mod(point, ${WIDE}.0)), int(mod(pose, uPoses) * uTall + floor(point / ${WIDE}.0))), 0).xyz;
	}
	vec3 between(sampler2D from) {
		float pose = floor(uStep);
		return mix(posed(from, pose), posed(from, pose + 1.0), uStep - pose);
	}`

async function loadWalker({ color, relief, table }: Record<'color' | 'relief' | 'table', string>) {
	const image = async (url: string) => {
		const map = await new THREE.TextureLoader().loadAsync(url)
		map.anisotropy = 4
		return map
	}
	const [skin, bumps, data] = await Promise.all([image(color), image(relief), fetch(table).then(r => r.arrayBuffer())])
	skin.colorSpace = THREE.SRGBColorSpace
	const size = new DataView(data).getUint32(0, true)
	const head = JSON.parse(new TextDecoder().decode(new Uint8Array(data, 4, size))) as Head
	const { punti, vertici, indici, pose } = head
	let at = 4 + size
	const words = (n: number) => new Uint16Array(data, (at += n * 2) - n * 2, n)
	const [point, uv, index, places] = [words(vertici), words(vertici * 2), words(indici), words(pose * punti * 3)]
	const normals = new Int8Array(data, at, pose * punti * 3)
	const glow = new Float32Array(vertici)
	if (head.luce) glow.set(new Uint8Array(data, at + pose * punti * 3, vertici))

	const [low, high] = [new THREE.Vector3(...head.lo), new THREE.Vector3(...head.hi)]
	const span = high.clone().sub(low)
	// La prima posa resta anche nella geometria: serve a chi misura il modello per inquadrarlo.
	const first = new Float32Array(vertici * 3)
	for (let i = 0; i < vertici; i++) for (let k = 0; k < 3; k++) first[i * 3 + k] = low.getComponent(k) + (places[point[i] * 3 + k] / 65535) * span.getComponent(k)
	const geometry = new THREE.BufferGeometry()
	geometry.setAttribute('position', new THREE.BufferAttribute(first, 3))
	geometry.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(vertici * 3), 3))
	geometry.setAttribute('uv', new THREE.BufferAttribute(uv, 2, true))
	geometry.setAttribute('point', new THREE.BufferAttribute(new Float32Array(point), 1))
	geometry.setAttribute('glow', new THREE.BufferAttribute(glow, 1))
	geometry.setIndex(new THREE.BufferAttribute(index, 1))
	geometry.boundingBox = new THREE.Box3(low, high)
	geometry.boundingSphere = geometry.boundingBox.getBoundingSphere(new THREE.Sphere())

	const uniforms = {
		uPlaces: { value: texture(places, punti, pose, 'place') },
		uNormals: { value: texture(normals, punti, pose, 'normal') },
		uStep: { value: 0 },
		uPoses: { value: pose },
		uTall: { value: Math.ceil(punti / WIDE) },
		uLow: { value: low },
		uSpan: { value: span },
	}
	const uGlow = { value: 1.3 }
	const lit = (shader: Shader) => {
		shader.uniforms.uGlow = uGlow
		shader.fragmentShader = shader.fragmentShader
			.replace('#include <common>', '#include <common>\nuniform float uGlow;\nvarying float vGlow;')
			// Ciò che è acceso ha il suo colore: la luce che manda lo farebbe diventare bianco.
			.replace('#include <opaque_fragment>', 'outgoingLight = mix(outgoingLight, diffuseColor.rgb * uGlow, step(0.5, vGlow));\n#include <opaque_fragment>')
	}
	/** Ciò che fa luce non può farsi ombra da solo. */
	const clear = (shader: Shader) => void (shader.vertexShader = shader.vertexShader.replace('* uSpan;', '* uSpan * (1.0 - glow);'))
	const walk = (shader: Shader) => {
		Object.assign(shader.uniforms, uniforms)
		shader.vertexShader = shader.vertexShader
			.replace('#include <common>', `#include <common>${POSES}`)
			.replace('#include <beginnormal_vertex>', 'vec3 objectNormal = normalize(between(uNormals));')
			.replace('#include <begin_vertex>', 'vec3 transformed = uLow + between(uPlaces) * uSpan;\n vGlow = glow;')
	}
	const material = patched(new THREE.MeshStandardMaterial({ color: new THREE.Color().setScalar(1.45), map: skin, normalMap: bumps, roughness: 0.82, side: THREE.DoubleSide }), walk, lit)
	const shadow = patched(new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, side: THREE.DoubleSide }), walk, clear)
	// Di notte ciò che è acceso si ridisegna sopra il velo blu, che altrimenti gli toglierebbe il caldo.
	const burning = [...index].filter((_, i) => glow[index[i - (i % 3)]] > 0.5)
	const ember = patched(new THREE.MeshBasicMaterial({
		map: skin, transparent: true, opacity: 0, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1,
	}), walk)
	const embers = geometry.clone().setIndex(burning)
	const mesh = () => {
		const body = new THREE.Mesh(geometry, material)
		body.customDepthMaterial = shadow
		if (burning.length) {
			const lit = new THREE.Mesh(embers, ember)
			lit.renderOrder = GLOW_ORDER
			body.add(lit)
		}
		return body
	}
	/** Mette il passo al punto `turn` del giro, da 0 a 1. */
	const step = (turn: number) => void (uniforms.uStep.value = (((turn % 1) + 1) % 1) * pose)
	/** Dov'è la luce che porta, nel punto `turn` del giro. */
	const flame = head.luce && ((turn: number, to: THREE.Vector3) => {
		const at = (((turn % 1) + 1) % 1) * pose
		const [a, b] = [head.luce![Math.floor(at) % pose], head.luce![Math.ceil(at) % pose]]
		return to.fromArray(a).lerp(new THREE.Vector3(...b), at % 1)
	})
	/** Di notte ciò che è acceso spicca di più. */
	const night = (dark: number) => void (ember.opacity = dark)
	return { mesh, step, flame, night, lasts: head.durata, speed: head.velocita }
}
export type Walker = Awaited<ReturnType<typeof loadWalker>>

/** Una cartella per persona: colore, rilievo e tabella del movimento. */
const files = import.meta.glob<string>('./people/*/*.{webp,bin}', { query: '?url', import: 'default', eager: true })
const coming = new Map<string, Promise<Walker>>()
/** Ogni persona si carica una volta sola, quando serve. */
export function walker(name: string) {
	const file = (what: string) => files[`./people/${name}/${what}`]
	if (!coming.has(name)) coming.set(name, loadWalker({ color: file('colore.webp'), relief: file('rilievo.webp'), table: file('passo.bin') }))
	return coming.get(name)!
}
