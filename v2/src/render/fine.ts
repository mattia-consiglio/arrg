import * as THREE from 'three'
import tones from './fine/materie.webp'
import reliefs from './fine/rilievi.webp'
import { loadFlames } from './fireSheet'
import type { Shader } from './materials'

/**
 * I modelli leggeri ricavati da quelli in alta definizione fatti con Blender (v2/blender).
 * Ogni file ha i suoi pezzi, già in triangoli; le materie sono le stesse per tutti e stanno in una pila di immagini.
 */
interface Part {
	vertici: number
	indici: number
	lo: [number, number, number]
	hi: [number, number, number]
	grana: number
	vento: [number, number] | null
	disegno: boolean
	/** I momenti del movimento, per ciò che è vivo. L'ultimo è da fermo. */
	pose?: { quadri: number; lo: [number, number, number]; hi: [number, number, number] }
}
interface Muzzle { side: number; x: number; y: number; z: number }
/** `fuochi`: dove bruciano le fiamme simulate. Posto, giro, larghezza, profondità, altezza. */
interface Head { parti: Record<string, Part>; bocche?: Muzzle[]; fuochi?: [number, number, number, number, number, number, number][] }
export interface FineModel { parts: Record<string, THREE.BufferGeometry>; moves: Record<string, THREE.DataTexture>; head: Head }

const files = import.meta.glob<string>('./fine/**/*.bin', { query: '?url', import: 'default', eager: true })
const pending = new Map<string, Promise<FineModel>>()
const loaded = new Map<string, FineModel>()

/** I posti e le normali di ogni punto in ogni momento: una riga di figura per momento, prima tutti i posti e poi le normali. */
function moments(places: Uint16Array, sides: Int8Array, n: number, { quadri, lo, hi }: NonNullable<Part['pose']>) {
	const half = THREE.DataUtils.toHalfFloat
	const data = new Uint16Array(n * quadri * 2 * 4)
	for (let i = 0; i < n * quadri; i++)
		for (let k = 0; k < 3; k++) {
			data[i * 4 + k] = half(lo[k] + (places[i * 3 + k] / 65535) * (hi[k] - lo[k]))
			data[(n * quadri + i) * 4 + k] = half(sides[i * 3 + k] / 127)
		}
	const texture = new THREE.DataTexture(data, n, quadri * 2, THREE.RGBAFormat, THREE.HalfFloatType)
	texture.needsUpdate = true
	return texture
}

function read(data: ArrayBuffer): FineModel {
	const size = new DataView(data).getUint32(0, true)
	const head = JSON.parse(new TextDecoder().decode(new Uint8Array(data, 4, size))) as Head
	let at = 4 + size
	const take = <T extends { byteLength: number }>(make: new (data: ArrayBuffer, at: number, n: number) => T, n: number) => {
		const piece = new make(data, at, n)
		at += Math.ceil(piece.byteLength / 4) * 4
		return piece
	}
	const parts: FineModel['parts'] = {}
	const moves: FineModel['moves'] = {}
	for (const [name, { vertici: n, indici, lo, hi, grana, vento, disegno, pose }] of Object.entries(head.parti)) {
		const [places, sides, colors, grains, owned] = [take(Uint16Array, n * 3), take(Int8Array, n * 4), take(Uint8Array, n * 4), take(Int16Array, n * 2), take(Uint8Array, n)]
		const [winds, drawn] = [vento && take(Int8Array, n * 2), disegno ? take(Int16Array, n * 2) : null]
		const index = n < 65536 ? take(Uint16Array, indici) : take(Uint32Array, indici)
		if (pose) moves[name] = moments(take(Uint16Array, n * 3 * pose.quadri), take(Int8Array, n * 3 * pose.quadri), n, pose)
		const [position, color, grain, cloth, emblem] = [new Float32Array(n * 3), new Float32Array(n * 3), new Float32Array(n * 3), new Float32Array(n * 2), new Float32Array(n * 2).fill(9)]
		for (let i = 0; i < n; i++) {
			// Il cielo che manca nei posti chiusi scurisce il colore, senza mai annerirlo.
			const open = 0.34 + 0.66 * (colors[i * 4 + 3] / 255)
			for (let k = 0; k < 3; k++) {
				position[i * 3 + k] = lo[k] + (places[i * 3 + k] / 65535) * (hi[k] - lo[k])
				color[i * 3 + k] = (colors[i * 4 + k] / 255) ** 2 * open * (owned[i] ? 2 : 1)
			}
			grain[i * 3] = (grains[i * 2] / 32767) * grana
			grain[i * 3 + 1] = (grains[i * 2 + 1] / 32767) * grana
			grain[i * 3 + 2] = sides[i * 4 + 3]
			for (let k = 0; k < 2; k++) {
				if (winds) cloth[i * 2 + k] = (winds[i * 2 + k] / 127) * vento![k]
				if (drawn) emblem[i * 2 + k] = (drawn[i * 2 + k] / 32767) * 9
			}
		}
		const geometry = new THREE.BufferGeometry()
		geometry.setIndex(new THREE.BufferAttribute(index, 1))
		geometry.setAttribute('position', new THREE.BufferAttribute(position, 3))
		geometry.setAttribute('normal', new THREE.InterleavedBufferAttribute(new THREE.InterleavedBuffer(sides, 4), 3, 0, true))
		geometry.setAttribute('color', new THREE.BufferAttribute(color, 3))
		geometry.setAttribute('aGrain', new THREE.BufferAttribute(grain, 3))
		geometry.setAttribute('cloth', new THREE.BufferAttribute(cloth, 2))
		geometry.setAttribute('aEmblem', new THREE.BufferAttribute(emblem, 2))
		geometry.userData.owned = owned
		geometry.computeBoundingSphere()
		parts[name] = geometry
	}
	return { parts, moves, head }
}

/** Il modello, se è già arrivato. */
export const fineModel = (name: string) => loaded.get(name)
export function loadFine(name: string) {
	let model = pending.get(name)
	if (!model) {
		model = Promise.all([fetch(files[`./fine/${name}.bin`]).then(r => r.arrayBuffer()), materials]).then(async ([data]) => {
			const model = read(data)
			if (model.head.fuochi || name.startsWith('navi/')) await loadFlames()
			loaded.set(name, model)
			return model
		})
		pending.set(name, model)
	}
	return model
}

/** La stessa forma con i colori di un padrone: vele, fascia e bandiera. */
export function painted(geometry: THREE.BufferGeometry, colors: number[]) {
	const copy = new THREE.BufferGeometry()
	copy.setIndex(geometry.index)
	for (const [name, attribute] of Object.entries(geometry.attributes)) copy.setAttribute(name, attribute)
	const owned = geometry.userData.owned as Uint8Array
	const paint = geometry.getAttribute('color').clone()
	const inks = colors.map(c => new THREE.Color(c))
	for (let i = 0; i < owned.length; i++) if (owned[i]) paint.setXYZ(i, paint.getX(i) * inks[owned[i] - 1].r, paint.getY(i) * inks[owned[i] - 1].g, paint.getZ(i) * inks[owned[i] - 1].b)
	copy.setAttribute('color', paint)
	const flag = colors[2]
	const ink = new Uint8Array(owned.length * 4)
	for (let i = 0; i < owned.length; i++) ink.set([flag >> 16, (flag >> 8) & 255, flag & 255, 255], i * 4)
	copy.setAttribute('aInk', new THREE.BufferAttribute(ink, 4, true))
	copy.boundingSphere = geometry.boundingSphere
	return copy
}

const pile = { uTones: { value: null as THREE.Texture | null }, uReliefs: { value: null as THREE.Texture | null } }
async function stacked(url: string) {
	const picture = new Image()
	picture.src = url
	await picture.decode()
	const count = picture.height / picture.width
	// Sui telefoni basta metà: un quarto della memoria, e da lontano non si nota.
	const side = matchMedia('(pointer: coarse)').matches ? picture.width / 2 : picture.width
	const pen = Object.assign(document.createElement('canvas'), { width: side, height: side }).getContext('2d', { willReadFrequently: true })!
	const data = new Uint8Array(side * side * 4 * count)
	for (let i = 0; i < count; i++) {
		pen.drawImage(picture, 0, i * picture.width, picture.width, picture.width, 0, 0, side, side)
		data.set(pen.getImageData(0, 0, side, side).data, i * side * side * 4)
	}
	const texture = new THREE.DataArrayTexture(data, side, side, count)
	texture.wrapS = texture.wrapT = THREE.RepeatWrapping
	texture.magFilter = THREE.LinearFilter
	texture.minFilter = THREE.LinearMipmapLinearFilter
	texture.generateMipmaps = true
	texture.anisotropy = 4
	texture.needsUpdate = true
	return texture
}
const materials = typeof document === 'undefined' ? Promise.resolve() : Promise.all([stacked(tones), stacked(reliefs)]).then(([a, b]) => {
	pile.uTones.value = a
	pile.uReliefs.value = b
})

/** Quanta superficie copre un giro di ogni materia: vedi v2/blender/comune/tessere.py. */
const SPANS = [[1, 1], [4.8, 2.4], [1, 1], [1.6, 1.6], [2, 2], [12.566, 6.2832], [2, 2], [1, 1],
	// Rametti, fronda, erba, scorze; poi muro, conci, roccia, intonaco, coppi, paglia, pelo, terra, sabbia, prato, squame, crine, ciuffo di pino, mattoni, pelle bagnata.
	[1, 1], [1, 1], [1, 1], [1, 1], [1, 1], [1.2, 1.2], [1, 1], [2.4, 2.4], [2.4, 2.4], [3.2, 3.2], [3.6, 3.6], [1.7, 1.9], [1.6, 1.6], [0.5, 0.5], [2.2, 2.2], [3.2, 3.2], [1.6, 1.6], [2, 2], [1, 1], [1, 1], [1.8, 1.8], [1.6, 1.6]]

/** Legno, tela, ferro, vetro, corda e doratura, presi dalla pila. `aGrain.z` dice quale. */
export const pictured = (shader: Shader) => {
	Object.assign(shader.uniforms, pile)
	shader.fragmentShader = shader.fragmentShader
		.replace(
			'#include <common>',
			`#include <common>
			uniform mediump sampler2DArray uTones, uReliefs;
			const vec2 SPANS[${SPANS.length}] = vec2[](${SPANS.map(([a, b]) => `vec2(${a.toFixed(4)}, ${b.toFixed(4)})`).join(', ')});`,
		)
}
