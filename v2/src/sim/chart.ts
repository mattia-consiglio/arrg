import type { Point } from './types'

/**
 * Dove sta ogni mare nell'unica mappa del mondo. I mari sono quadrati uguali, uno accanto all'altro, che si
 * avvolgono a chiocciola attorno al primo: ognuno confina con quello prima, e quasi sempre con uno più vecchio.
 */

/** Distanza tra i centri di due mari vicini: un multiplo delle caselle di nebbia. */
export const PITCH = 1200
const HALF = PITCH / 2
/** Metà dello spessore delle mura tra due mari. */
export const WALL = 5
/** Metà della larghezza di un varco. */
export const GATE = 24
/** Dove stanno i varchi lungo ogni lato, contando dal suo centro: tutti alla stessa distanza, anche girato l'angolo. */
export const GATE_GAP = PITCH / 3
export const GATES = [-GATE_GAP, 0, GATE_GAP]
/** Il varco più vicino a un punto del lato. */
export const gateBy = (along: number) => GATE_GAP * Math.max(-1, Math.min(1, Math.round(along / GATE_GAP)))
/** I mari della campagna si vedono sulla mappa fin dall'inizio, anche chiusi. */
const SHOWN = 3
/** Quanti numeri ha ogni mare per i suoi porti, le sue isole e i suoi covi. */
export const PORTS_EACH = 10
export const ISLANDS_EACH = 4
export const LAIRS_EACH = 20

/** Il numero nel mondo di qualcosa che in ogni mare si conta da 1. Nel primo mare è lo stesso. */
export const idIn = (sea: number, id: number, each: number) => (sea - 1) * each + id
/** Quanti mari ha il mondo quando ne sono aperti `open`: c'è sempre anche il prossimo. */
export const seasShown = (open: number) => Math.max(SHOWN, open + 1)

interface Cell {
	cx: number
	cz: number
}
const cells: Cell[] = [{ cx: 0, cz: 0 }]
const numbers = new Map([['0,0', 1]])

/** Un passo a est, uno a sud, due a ovest, due a nord, tre a est e così via. */
function unroll(done: () => boolean) {
	const steps: Cell[] = [{ cx: 1, cz: 0 }, { cx: 0, cz: 1 }, { cx: -1, cz: 0 }, { cx: 0, cz: -1 }]
	let at = cells[0]
	let count = 1
	for (let side = 0; !done(); side++)
		for (let i = 0; i <= side >> 1; i++) {
			at = { cx: at.cx + steps[side % 4].cx, cz: at.cz + steps[side % 4].cz }
			if (++count <= cells.length) continue
			cells.push(at)
			numbers.set(`${at.cx},${at.cz}`, count)
		}
}

const cellOf = (sea: number) => {
	if (cells.length < sea) unroll(() => cells.length >= sea)
	return cells[sea - 1]
}

function numberOf({ cx, cz }: Cell) {
	const key = `${cx},${cz}`
	if (!numbers.has(key)) unroll(() => numbers.has(key))
	return numbers.get(key)!
}

/** Il centro di un mare. */
export function originOf(sea: number): Point {
	const { cx, cz } = cellOf(sea)
	return { x: cx * PITCH, z: cz * PITCH }
}

/** In quale mare si trova un punto, aperto o no. */
export const seaAt = (p: Point) => numberOf({ cx: Math.round(p.x / PITCH), cz: Math.round(p.z / PITCH) })

/** Le quattro direzioni di un mare, con il mare che c'è oltre. */
export function sidesOf(sea: number) {
	const { cx, cz } = cellOf(sea)
	return [[1, 0], [0, 1], [-1, 0], [0, -1]].map(([dx, dz]) => ({ dx, dz, beyond: numberOf({ cx: cx + dx, cz: cz + dz }) }))
}

export interface Bounds {
	x: number
	z: number
	/** Lati del rettangolo. */
	width: number
	depth: number
}

/** Il rettangolo che contiene i mari da `from` a `count`. */
export function boundsOf(count: number, from = 1): Bounds {
	const all = Array.from({ length: count - from + 1 }, (_, i) => originOf(from + i))
	const xs = all.map(p => p.x)
	const zs = all.map(p => p.z)
	const [x, z] = [Math.min(...xs) - HALF, Math.min(...zs) - HALF]
	return { x, z, width: Math.max(...xs) + HALF - x, depth: Math.max(...zs) + HALF - z }
}

export const moved = <T extends Point>(p: T, by: Point): T => ({ ...p, x: p.x + by.x, z: p.z + by.z })

/** Metri d'acqua fino alle mura, negativi dentro. `open` dice se i varchi verso un altro mare si possono passare. */
export function wallDistance(p: Point, open: (from: number, to: number) => boolean) {
	const sea = seaAt(p)
	const o = originOf(sea)
	const [x, z] = [p.x - o.x, p.z - o.z]
	let best = Infinity
	for (const { dx, dz, beyond } of sidesOf(sea)) {
		const out = Math.max(0, HALF - WALL - (x * dx + z * dz))
		if (out >= best) continue
		// Gli assi scambiati bastano a dire quanto si è lontani dal centro del lato: i varchi sono simmetrici.
		const across = Math.abs(x * dz + z * dx)
		const along = Math.abs(across - gateBy(across))
		const depth = x * dx + z * dz - (HALF - WALL)
		if (!open(sea, beyond)) best = Math.min(best, -depth)
		else if (along < GATE) best = Math.min(best, Math.hypot(out, GATE - along))
		else best = Math.min(best, out || -Math.min(depth, along - GATE))
	}
	return best
}
