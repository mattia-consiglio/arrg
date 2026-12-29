import type { Point } from '../sim/types'

/** Oltre questo costo una casella è occupata: ci si passa solo se non c'è altra via. */
const BLOCKED = 40
/** Oltre questo c'è proprio un ostacolo solido, e lì non si comincia né si finisce. */
const WALL = 100
/** Caselle guardate al massimo per una strada: oltre, si va dritti. */
const PATIENCE = 14000
/** Se il capo di una strada cade su una casella occupata, si parte dalla casella libera più vicina, entro tanti passi. */
const NUDGE = 3

/** Un punto del terreno: quota, e quanto è faticoso passarci (1 sul prato). */
export interface Footing {
	y: number
	toil: number
}

const TURNS = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]]
const key = (i: number, j: number) => (i + 32768) * 65536 + (j + 32768)

/** Trova la strada a piedi su un'isola: gira attorno a case, alberi e campi, e preferisce i sentieri e il piano. */
export class Trails {
	private readonly cells = new Map<number, Footing>()
	private readonly known = new Map<string, Point[]>()

	/** `cell` è il lato di una casella; `clear` dice se si va dritti da un punto all'altro senza urtare niente. */
	constructor(private readonly survey: (x: number, z: number) => Footing, private readonly cell = 1.6, private readonly clear: ((a: Point, b: Point) => boolean) | null = null) {}

	private at(i: number, j: number) {
		const k = key(i, j)
		let cell = this.cells.get(k)
		if (!cell) this.cells.set(k, (cell = this.survey(i * this.cell, j * this.cell)))
		return cell
	}

	/** Guarda in anticipo il terreno entro `reach` da un punto, una fila di caselle per volta: chi poi cerca una strada lì la trova subito. */
	*learn({ x, z }: Point, reach: number) {
		const [i, j, n] = [Math.round(x / this.cell), Math.round(z / this.cell), Math.ceil(reach / this.cell)]
		for (let a = -n; a <= n; a++) {
			for (let b = -n; b <= n; b++) this.at(i + a, j + b)
			yield
		}
	}

	/** Dimentica ciò che sapeva, quando sull'isola cambia qualcosa. */
	forget() {
		this.cells.clear()
		this.known.clear()
	}

	/** I punti da `a` a `b`, estremi compresi, con le curve arrotondate. */
	path(a: Point, b: Point): Point[] {
		const [from, to] = [a, b].map(p => this.gate(p))
		const name = `${from},${to}`
		let kept = this.known.get(name)
		if (!kept) {
			kept = this.straighten(this.search(from, to))
			if (this.known.size > 400) this.known.clear()
			this.known.set(name, kept)
		}
		// Tagliando le curve o i capi si potrebbe urtare qualcosa: allora si resta più fedeli alle caselle.
		const direct = [a, ...soften(kept).slice(1, -1), b]
		if (this.free(direct)) return direct
		const whole = [a, ...kept, b]
		return [soften([a, ...kept.slice(1, -1), b]), soften(whole)].find(points => this.free(points)) ?? whole
	}

	/** La casella da cui si comincia: con le vie fini, una libera che si raggiunga dritti. */
	private gate(p: Point) {
		const [i, j] = [Math.round(p.x / this.cell), Math.round(p.z / this.cell)]
		if (!this.clear) return [i, j]
		let [best, least] = [[i, j], Infinity]
		for (let a = -NUDGE; a <= NUDGE; a++)
			for (let b = -NUDGE; b <= NUDGE; b++) {
				const cell = { x: (i + a) * this.cell, z: (j + b) * this.cell }
				const { toil } = this.at(i + a, j + b)
				const far = Math.hypot(cell.x - p.x, cell.z - p.z) + (toil < BLOCKED ? 0 : 3)
				if (far < least && toil < WALL && this.clear(p, cell)) [best, least] = [[i + a, j + b], far]
			}
		return best
	}

	private free(points: Point[]) {
		const { clear } = this
		return !clear || points.every((p, i) => !i || (clear(points[i - 1], p) && (i === points.length - 1 || clear(p, p))))
	}

	/**
	 * La strada che costa meno. Se si arriva in un punto occupato, come la punta di un molo, la si cerca all'indietro: partendo da casa
	 * si guarderebbe tutta l'isola prima di rassegnarsi a entrarci. Il costo delle caselle è lo stesso nei due versi.
	 */
	private search(from: number[], to: number[]): Point[] {
		const toil = ([i, j]: number[]) => this.at(i, j).toil
		// Le strade dei carri restano quelle di sempre: disegnano l'isola.
		return this.clear && toil(to) >= BLOCKED && toil(from) < BLOCKED ? this.seek(to, from, true).reverse() : this.seek(from, to, false)
	}

	private seek([si, sj]: number[], [ti, tj]: number[], back: boolean): Point[] {
		const start = key(si, sj)
		const goal = key(ti, tj)
		const cost = new Map([[start, 0]])
		const came = new Map<number, number>()
		const heap = new Heap()
		const left = (i: number, j: number) => {
			const [x, z] = [Math.abs(i - ti), Math.abs(j - tj)]
			return (this.clear ? 0.75 : 0.5) * (Math.max(x, z) + 0.41 * Math.min(x, z))
		}
		heap.push(start, left(si, sj))
		const done = new Set<number>()
		for (let looked = 0; heap.size && looked < PATIENCE * (this.clear ? 2 : 1); looked++) {
			const here = heap.pop()
			if (here === goal) break
			if (done.has(here)) continue
			done.add(here)
			const [i, j] = [Math.floor(here / 65536) - 32768, (here % 65536) - 32768]
			const spent = cost.get(here)!
			const { y, toil } = this.at(i, j)
			for (const [di, dj] of TURNS) {
				const next = key(i + di, j + dj)
				if (done.has(next)) continue
				const cell = this.at(i + di, j + dj)
				const long = di && dj ? 1.41 : 1
				const total = spent + long * (back ? toil : cell.toil) + (Math.abs(cell.y - y) / this.cell) ** 2 * 6 * long
				if (total >= (cost.get(next) ?? Infinity)) continue
				cost.set(next, total)
				came.set(next, here)
				heap.push(next, total + left(i + di, j + dj))
			}
		}
		const points: Point[] = []
		for (let k: number | undefined = came.has(goal) ? goal : undefined; k !== undefined; k = came.get(k)) points.push({ x: (Math.floor(k / 65536) - 32768) * this.cell, z: ((k % 65536) - 32768) * this.cell })
		return points.length ? points.reverse() : [{ x: si * this.cell, z: sj * this.cell }, { x: ti * this.cell, z: tj * this.cell }]
	}

	/** Toglie gli zigzag: tiene un punto solo dove andare dritti costerebbe di più. */
	private straighten(points: Point[]) {
		const kept = [points[0]]
		for (let i = 0; i < points.length - 1; ) {
			let j = Math.min(points.length - 1, i + 9)
			while (j > i + 1 && !this.open(points[i], points[j], points.slice(i, j + 1))) j--
			kept.push(points[(i = j)])
		}
		return kept
	}

	private open(a: Point, b: Point, along: Point[]) {
		if (this.clear && !this.clear(a, b)) return false
		const worst = Math.max(...along.map(p => this.at(Math.round(p.x / this.cell), Math.round(p.z / this.cell)).toil))
		const n = Math.ceil(Math.hypot(b.x - a.x, b.z - a.z) / (this.cell / 2))
		for (let k = 0; k <= n; k++) {
			const { toil } = this.at(Math.round((a.x + ((b.x - a.x) * k) / n) / this.cell), Math.round((a.z + ((b.z - a.z) * k) / n) / this.cell))
			if (toil > Math.max(worst, 1.3) || toil >= BLOCKED) return false
		}
		return true
	}
}

/** Smussa gli angoli di una spezzata, due volte. Gli estremi restano dove sono. */
export function soften(points: Point[]) {
	for (let round = 0; round < 2; round++) {
		const next = [points[0]]
		for (let i = 0; i < points.length - 1; i++) {
			const [a, b] = [points[i], points[i + 1]]
			const mix = (t: number) => ({ x: a.x + (b.x - a.x) * t, z: a.z + (b.z - a.z) * t })
			if (i) next.push(mix(0.25))
			if (i < points.length - 2) next.push(mix(0.75))
		}
		next.push(points[points.length - 1])
		points = next
	}
	return points
}

/** Una spezzata percorsa a distanza: dove si è dopo `s` unità, e verso dove si guarda. */
export class Course {
	readonly long: number
	private readonly marks: number[] = [0]

	constructor(readonly points: Point[]) {
		for (let i = 1; i < points.length; i++) this.marks.push(this.marks[i - 1] + Math.hypot(points[i].x - points[i - 1].x, points[i].z - points[i - 1].z))
		this.long = this.marks[this.marks.length - 1]
	}

	at(s: number) {
		const { marks, points } = this
		let [low, high] = [0, points.length - 1]
		while (high - low > 1) {
			const middle = (low + high) >> 1
			if (marks[middle] <= s) low = middle
			else high = middle
		}
		const [a, b] = [points[low], points[Math.max(high, low)]]
		const t = Math.max(0, Math.min(1, (s - marks[low]) / (marks[high] - marks[low] || 1)))
		return { x: a.x + (b.x - a.x) * t, z: a.z + (b.z - a.z) * t, heading: Math.atan2(b.x - a.x, b.z - a.z) }
	}
}

/** Coda con il più piccolo davanti. */
class Heap {
	private readonly items: { k: number; w: number }[] = []
	get size() {
		return this.items.length
	}
	push(k: number, w: number) {
		const { items } = this
		let i = items.push({ k, w }) - 1
		while (i && items[(i - 1) >> 1].w > items[i].w) {
			const up = (i - 1) >> 1
			;[items[i], items[up]] = [items[up], items[i]]
			i = up
		}
	}
	pop() {
		const { items } = this
		const top = items[0].k
		const last = items.pop()!
		if (items.length) {
			items[0] = last
			for (let i = 0; ; ) {
				const [l, r] = [i * 2 + 1, i * 2 + 2]
				let least = i
				if (l < items.length && items[l].w < items[least].w) least = l
				if (r < items.length && items[r].w < items[least].w) least = r
				if (least === i) break
				;[items[i], items[least]] = [items[least], items[i]]
				i = least
			}
		}
		return top
	}
}
