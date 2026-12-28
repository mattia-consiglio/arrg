import * as THREE from 'three'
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
	attribute float point;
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
	const walk = (shader: Shader) => {
		Object.assign(shader.uniforms, uniforms)
		shader.vertexShader = shader.vertexShader
			.replace('#include <common>', `#include <common>${POSES}`)
			.replace('#include <beginnormal_vertex>', 'vec3 objectNormal = normalize(between(uNormals));')
			.replace('#include <begin_vertex>', 'vec3 transformed = uLow + between(uPlaces) * uSpan;')
	}
	const material = patched(new THREE.MeshStandardMaterial({ color: new THREE.Color().setScalar(1.45), map: skin, normalMap: bumps, roughness: 0.82, side: THREE.DoubleSide }), walk)
	const shadow = patched(new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, side: THREE.DoubleSide }), walk)
	const mesh = () => {
		const body = new THREE.Mesh(geometry, material)
		body.customDepthMaterial = shadow
		return body
	}
	/** Mette il passo al punto `turn` del giro, da 0 a 1. */
	const step = (turn: number) => void (uniforms.uStep.value = (((turn % 1) + 1) % 1) * pose)
	return { mesh, step, lasts: head.durata, speed: head.velocita }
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
