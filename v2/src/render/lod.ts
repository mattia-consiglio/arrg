import * as THREE from 'three'
import { Builder, type Span } from './builder'

/**
 * Livelli di dettaglio. Un modello resta uno solo: nella stessa geometria, dopo i suoi triangoli, se ne aggiungono altri
 * più grandi che usano gli stessi vertici. Per cambiare livello basta dire alla scheda video quale tratto disegnare:
 * niente da costruire o da caricare mentre si gioca, quindi nessuno scatto.
 */

/** Una foglia ha al massimo tanti vertici: il resto sono tronchi, rami e masse. */
const LEAF = 9

type Numbers = ArrayLike<number>

/** Per ogni vertice, a quale pezzo di superficie appartiene: due triangoli con un vertice in comune sono lo stesso pezzo. */
function piecesOf(vertices: number, index: Numbers, from: number, to: number) {
	const parent = Int32Array.from({ length: vertices }, (_, i) => i)
	const root = (i: number) => {
		while (parent[i] !== i) i = parent[i] = parent[parent[i]]
		return i
	}
	for (let i = from; i < to; i += 3) {
		const a = root(index[i])
		parent[root(index[i + 1])] = a
		parent[root(index[i + 2])] = a
	}
	return root
}

/**
 * Gli stessi triangoli, visti da lontano: i vertici che stanno nella stessa casella larga `cell` diventano uno solo, e i
 * triangoli che si schiacciano spariscono. Ogni pezzo di superficie resta per conto suo, così disegni e colori non si mescolano.
 * Assi, foglie e tegole sono già fatte di due o tre triangoli: o restano intere, o se sono piccole spariscono.
 * `flag` dice quali punti sono di una bandiera: nel modello è arrotolata sull'asta, e la apre il vento, quindi non si tocca.
 * Restituisce solo l'indice nuovo: i vertici sono quelli di prima.
 */
export function thin(positions: Numbers, normals: Numbers, index: Numbers, cell: number, flag: (vertex: number) => boolean, from = 0, to = index.length): number[] {
	let [low, high] = [Infinity, -1]
	for (let i = from; i < to; i++) {
		if (index[i] < low) low = index[i]
		if (index[i] > high) high = index[i]
	}
	if (high < 0) return []
	const local = new Int32Array(to - from)
	for (let i = from; i < to; i++) local[i - from] = index[i] - low
	const root = piecesOf(high - low + 1, local, 0, local.length)
	/** Per ogni pezzo: quanti punti ha, i suoi estremi e se è una bandiera. */
	const pieces = new Map<number, { points: number; box: THREE.Box3; flag: boolean }>()
	const point = new THREE.Vector3()
	for (let i = 0; i <= high - low; i++) {
		const name = root(i)
		let piece = pieces.get(name)
		if (!piece) pieces.set(name, (piece = { points: 0, box: new THREE.Box3(), flag: false }))
		piece.points++
		piece.box.expandByPoint(point.fromArray(positions, (i + low) * 3))
		piece.flag ||= flag(i + low)
	}
	const known = new Map<number, boolean | null>()
	/** Vero se un pezzo resta com'è, falso se sparisce, null se si semplifica. */
	const fate = (name: number) => {
		let is = known.get(name)
		if (is === undefined) {
			const { points, box, flag } = pieces.get(name)!
			const { x, y, z } = box.getSize(point)
			known.set(name, (is = flag || (points <= LEAF ? Math.max(x, y, z) >= cell * 1.6 : null)))
		}
		return is
	}
	const kept = new Map<number, number>()
	const stand = new Int32Array(high - low + 1).fill(-1)
	const corner = [Infinity, Infinity, Infinity]
	for (let v = low * 3; v < (high + 1) * 3; v++) corner[v % 3] = Math.min(corner[v % 3], positions[v])
	const at = (i: number) => {
		if (stand[i] >= 0) return stand[i]
		const v = (i + low) * 3
		// Uno spigolo resta uno spigolo: conta anche da che parte guarda la superficie.
		let key = root(i)
		for (let k = 0; k < 3; k++) key = key * 3 + (normals[v + k] > 0.5 ? 1 : normals[v + k] < -0.5 ? 2 : 0)
		for (let k = 0; k < 3; k++) key = key * 1024 + (Math.round((positions[v + k] - corner[k]) / cell) & 1023)
		let found = kept.get(key)
		if (found === undefined) kept.set(key, (found = i))
		return (stand[i] = found)
	}
	const out: number[] = []
	for (let i = 0; i < local.length; i += 3) {
		const stays = fate(root(local[i]))
		if (stays) out.push(index[from + i], index[from + i + 1], index[from + i + 2])
		if (stays !== null) continue
		const [a, b, c] = [at(local[i]), at(local[i + 1]), at(local[i + 2])]
		if (a !== b && b !== c && c !== a) out.push(a + low, b + low, c + low)
	}
	return out
}

/** I livelli semplici di qualcosa che è ancora in costruzione, dal triangolo `from` in poi. */
export const thinned = ({ positions, normals, index, wind }: Builder, cell: number, from = 0) => thin(positions, normals, index, cell, i => wind[i * 2 + 1] > 0, from)

/**
 * Una pianta con meno foglie, ma più grandi: da lontano la chioma è piena uguale. Ne resta una ogni `every`, larga `grow` volte tanto.
 * `light` la schiarisce: le foglie grandi si coprono di più a vicenda.
 */
export function sparse(whole: Builder, every: number, grow: number, light: number) {
	const { positions, normals, colors, skins, wind, index } = whole
	const count = positions.length / 3
	const root = piecesOf(count, index, 0, index.length)
	const pieces = new Map<number, number[]>()
	for (let i = 0; i < count; i++) {
		const list = pieces.get(root(i))
		if (list) list.push(i)
		else pieces.set(root(i), [i])
	}
	const made = new Builder()
	const moved = new Map<number, number>()
	const copy = (i: number, middle: number[] | null) => {
		moved.set(i, made.positions.length / 3)
		for (let k = 0; k < 3; k++) {
			const v = positions[i * 3 + k]
			made.positions.push(middle ? middle[k] + (v - middle[k]) * grow : v)
			made.normals.push(normals[i * 3 + k])
			made.colors.push(colors[i * 3 + k] * light)
			made.skins.push(skins[i * 3 + k])
		}
		made.wind.push(wind[i * 2], wind[i * 2 + 1])
	}
	const solid = new Set<number>()
	let n = 0
	for (const [name, list] of pieces) {
		if (list.length > LEAF) {
			solid.add(name)
			for (const i of list) copy(i, null)
			continue
		}
		if (list.length < 3 || n++ % every) continue
		const middle = [0, 1, 2].map(k => list.reduce((sum, i) => sum + positions[i * 3 + k], 0) / list.length)
		// Una foglia dentellata diventa un rombo.
		const rim = list.length > 4 ? [0, 1, 2, 3].map(k => list[Math.floor((k * list.length) / 4)]) : list
		const first = made.positions.length / 3
		for (const i of rim) copy(i, middle)
		for (let k = 1; k < rim.length - 1; k++) made.index.push(first, first + k, first + k + 1)
	}
	for (let i = 0; i < index.length; i += 3) if (solid.has(root(index[i]))) made.index.push(moved.get(index[i])!, moved.get(index[i + 1])!, moved.get(index[i + 2])!)
	return made
}

/** Un livello: quanto sono grandi i particolari che ha perso, in metri, e dove stanno i suoi triangoli. */
export interface Grade extends Span {
	cell: number
}

const grades = new WeakMap<THREE.BufferGeometry, Grade[]>()

/** Aggiunge in fondo all'indice di una geometria i livelli già pronti, dal più fine al più semplice. */
export function layer(geometry: THREE.BufferGeometry, full: ArrayLike<number>, coarser: { cell: number; index: ArrayLike<number> }[]) {
	const all = new Uint32Array(full.length + coarser.reduce((sum, { index }) => sum + index.length, 0))
	all.set(full)
	const list: Grade[] = [{ cell: 0, start: 0, count: full.length }]
	let start = full.length
	for (const { cell, index } of coarser) {
		all.set(index, start)
		list.push({ cell, start, count: index.length })
		start += index.length
	}
	geometry.setIndex(new THREE.BufferAttribute(all, 1))
	// Chi non sa niente dei livelli disegna il modello intero.
	geometry.setDrawRange(0, full.length)
	grades.set(geometry, list)
	return geometry
}

/** Lo stesso modello, livelli compresi, per chi deve aggiungerci numeri suoi: i vertici restano quelli, non si copiano. */
export function twin(geometry: THREE.BufferGeometry) {
	const copy = new THREE.BufferGeometry()
	for (const [name, attribute] of Object.entries(geometry.attributes)) copy.setAttribute(name, attribute)
	copy.setIndex(geometry.getIndex())
	const list = grades.get(geometry)
	if (list) {
		copy.setDrawRange(0, list[0].count)
		grades.set(copy, list)
	}
	copy.boundingSphere = geometry.boundingSphere?.clone() ?? null
	return copy
}

/** Prepara i livelli semplici di un modello, una volta sola: ognuno perde i particolari più piccoli di `cells` metri, e ciò che sta `inside`. */
export function grade(geometry: THREE.BufferGeometry, cells: number[], inside: Span[] = []) {
	for (const _ of grading(geometry, cells, inside)) void _
	return geometry
}

/** Lo stesso, un livello per volta: chi chiama decide quanti farne prima di tornare al gioco. */
export function* grading(geometry: THREE.BufferGeometry, cells: number[], inside: Span[] = []) {
	if (grades.has(geometry)) return
	const at = geometry.getAttribute('position').array
	const normals = geometry.getAttribute('normal').array
	const full = geometry.getIndex()?.array ?? Uint32Array.from({ length: at.length / 3 }, (_, i) => i)
	const wind = geometry.getAttribute('aWind') ?? geometry.getAttribute('cloth')
	const flag = (i: number) => !!wind && wind.getY(i) > 0
	const outer = inside.length ? Uint32Array.from(full).filter((_, i) => !inside.some(({ start, count }) => i >= start && i < start + count)) : full
	const coarser: { cell: number; index: number[] }[] = []
	for (const cell of cells) {
		coarser.push({ cell, index: thin(at, normals, outer, cell, flag) })
		yield
	}
	layer(geometry, full, coarser)
}

/** Quanti dettagli mostrare adesso. Lo decide la visuale a ogni fotogramma, e lo leggono tutti i modelli a livelli. */
export const lod = {
	/** Punti dello schermo per ogni metro di mondo. */
	grain: Infinity,
	/** Quanti punti può essere grande un particolare prima che valga la pena disegnarlo. */
	slack: 0,
	/** Quante volte tanto lo è al bordo dell'inquadratura, dove si guarda meno. */
	edge: 2,
	/** Lo stesso per le ombre, in metri: sono sfumate, e i particolari non si vedrebbero comunque. */
	shade: 0,
}

/** Il livello più semplice che perde solo particolari più piccoli di `limit` metri. */
const pick = (list: Grade[], limit: number) => list.reduce((best, g) => (g.cell <= limit ? g : best))

/** Un modello che si semplifica da sé quando sullo schermo è piccolo. `near` da 0 a 1 dice quanto è al centro dell'attenzione. */
export function graded<T extends THREE.Mesh>(mesh: T, near: () => number = () => 1): T {
	const choose = (geometry: THREE.BufferGeometry, limit: number) => {
		const list = grades.get(geometry)
		if (!list) return
		const { start, count } = pick(list, limit / mesh.matrixWorld.getMaxScaleOnAxis())
		geometry.setDrawRange(start, count)
	}
	const whole = (geometry: THREE.BufferGeometry) => {
		const list = grades.get(geometry)
		if (list) geometry.setDrawRange(0, list[0].count)
	}
	mesh.onBeforeRender = (_, __, ___, geometry) => choose(geometry, lod.slack / (lod.grain * near()))
	mesh.onAfterRender = (_, __, ___, geometry) => whole(geometry)
	mesh.onBeforeShadow = (_, __, ___, ____, geometry) => choose(geometry, Math.max(lod.shade, lod.slack / (lod.grain * near())))
	mesh.onAfterShadow = (_, __, ___, ____, geometry) => whole(geometry)
	return mesh
}
