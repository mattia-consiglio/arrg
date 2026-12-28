import * as THREE from 'three'
import type { Chain } from './beastRig'
import { frameAt } from './beastRig'
import { noise } from './voxel'

export type P = [number, number, number]
export type Rgb = [number, number, number]

export const mix = (a: number, b: number, t: number) => a + (b - a) * t
export const clamp = (v: number, low = 0, high = 1) => Math.max(low, Math.min(high, v))
export const smooth = (a: number, b: number, v: number) => {
	const t = clamp((v - a) / (b - a))
	return t * t * (3 - 2 * t)
}

export const add = (a: P, b: P, k = 1): P => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k]
const dot = (a: P, b: P) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
export const cross = (a: P, b: P): P => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]
export const unit = (a: P): P => {
	const l = Math.hypot(...a) || 1
	return [a[0] / l, a[1] / l, a[2] / l]
}

/** Un colore 0xRRGGBB com'è nella luce, pronto da mescolare. */
export function rgb(hex: number): Rgb {
	const { r, g, b } = new THREE.Color(hex)
	return [r, g, b]
}
export const blend = (a: Rgb, b: Rgb, t: number): Rgb => [mix(a[0], b[0], t), mix(a[1], b[1], t), mix(a[2], b[2], t)]
export const dim = (a: Rgb, k: number): Rgb => [a[0] * k, a[1] * k, a[2] * k]

/** Rumore morbido nello spazio, tra 0 e 1. */
export const cloud = (x: number, y: number, z: number) => (noise(x + z * 0.37, y + 11.3) + noise(y - 7.1, z + x * 0.41) + noise(z + 3.7, x - y * 0.33)) / 3

/** Una curva morbida che passa da tutti i punti. */
export function path(points: P[]) {
	const at = (i: number) => points[clamp(i, 0, points.length - 1)]
	return (t: number): P => {
		const s = clamp(t) * (points.length - 1)
		const i = Math.min(points.length - 2, Math.floor(s))
		const u = s - i
		const [a, b, c, d] = [at(i - 1), at(i), at(i + 1), at(i + 2)]
		return [0, 1, 2].map(k => 0.5 * (2 * b[k] + (c[k] - a[k]) * u + (2 * a[k] - 5 * b[k] + 4 * c[k] - d[k]) * u * u + (3 * b[k] - a[k] - 3 * c[k] + d[k]) * u ** 3)) as P
	}
}

/** Di che cosa è fatta una superficie: quanta grana ha la pelle, quanto è lucida e quanta luce fa da sé. */
export interface Stuff {
	grain?: number
	gloss?: number
	light?: number
}

/** Come si muove una parte: di quanto, sfasata di quanto, e a che punto dell'arto si trova. */
type Sway = [number, number, number]
const STILL: Sway = [0, 0, 0]

type Paint = (p: P) => Rgb

/** A quale osso segue un punto, da 1 in su, quanto lo segue, e quanto segue il tronco. */
type Joint = [bone: number, weight: number, trunk: number]
const LOOSE = (): Joint => [0, 0, 0]
/** Un braccio e il punto a cui è attaccato ciò che si sta scolpendo. */
interface Mount {
	arm: number
	chain: Chain
	t: number
}

/** La parte del corpo fatta di masse che si fondono una nell'altra, come creta. */
class Mass {
	readonly n: P
	readonly d: Float32Array
	readonly color: Float32Array

	constructor(
		readonly low: P,
		high: P,
		readonly cell: number,
	) {
		this.n = [0, 1, 2].map(k => Math.ceil((high[k] - low[k]) / cell) + 1) as P
		this.d = new Float32Array(this.n[0] * this.n[1] * this.n[2]).fill(1e3)
		this.color = new Float32Array(this.d.length * 3)
	}

	/** Visita le caselle attorno a una forma, e ne aggiorna distanza e colore. */
	private stamp(low: P, high: P, soft: number, shape: (p: P) => number, paint: Paint, carve: boolean) {
		const { n, cell, d, color } = this
		const reach = soft + cell * 3
		const from = [0, 1, 2].map(k => Math.max(0, Math.floor((low[k] - reach - this.low[k]) / cell)))
		const to = [0, 1, 2].map(k => Math.min(n[k] - 1, Math.ceil((high[k] + reach - this.low[k]) / cell)))
		for (let y = from[1]; y <= to[1]; y++)
			for (let z = from[2]; z <= to[2]; z++)
				for (let x = from[0]; x <= to[0]; x++) {
					const i = (y * n[2] + z) * n[0] + x
					const p: P = [this.low[0] + x * cell, this.low[1] + y * cell, this.low[2] + z * cell]
					const near = shape(p)
					const old = d[i]
					// Quanto conta la forma nuova: vicino al confine si fondono.
					const h = carve ? clamp(0.5 - (old + near) / (2 * soft)) : clamp(0.5 + (old - near) / (2 * soft))
					d[i] = carve ? mix(old, -near, h) + soft * h * (1 - h) : old > 500 ? near : mix(old, near, h) - soft * h * (1 - h)
					if (h <= 0 || Math.abs(d[i]) > cell * 3) {
						if (h > 0.5) color.set(paint(p), i * 3)
						continue
					}
					const c = paint(p)
					for (let k = 0; k < 3; k++) color[i * 3 + k] = mix(color[i * 3 + k], c[k], h)
				}
	}

	/** Un uovo. Con `carve` scava invece di aggiungere. */
	egg(center: P, [rx, ry, rz]: P, paint: Paint | Rgb, soft = 2, carve = false) {
		const shape = ([x, y, z]: P) => {
			const [a, b, c] = [(x - center[0]) / rx, (y - center[1]) / ry, (z - center[2]) / rz]
			const k = Math.hypot(a, b, c)
			return k < 0.001 ? -Math.min(rx, ry, rz) : (k * (k - 1)) / Math.hypot(a / rx, b / ry, c / rz)
		}
		this.stamp(add(center, [-rx, -ry, -rz]), add(center, [rx, ry, rz]), soft, shape, typeof paint === 'function' ? paint : () => paint, carve)
		return this
	}

	/** Una forma allungata lungo una curva. */
	tube(at: (t: number) => P, radius: (t: number) => number, paint: Paint | Rgb, soft = 2, steps = 16, carve = false) {
		const points = Array.from({ length: steps + 1 }, (_, i) => ({ p: at(i / steps), r: radius(i / steps) }))
		const edge = (k: number, side: number) => points.reduce((m, { p, r }) => (side < 0 ? Math.min(m, p[k] - r) : Math.max(m, p[k] + r)), side * -1e3)
		const shape = (p: P) => {
			let near = 1e3
			for (let i = 0; i < steps; i++) {
				const [a, b] = [points[i], points[i + 1]]
				const along = add(b.p, a.p, -1)
				const off = add(p, a.p, -1)
				const t = clamp(dot(off, along) / (dot(along, along) || 1))
				near = Math.min(near, Math.hypot(off[0] - along[0] * t, off[1] - along[1] * t, off[2] - along[2] * t) - mix(a.r, b.r, t))
			}
			return near
		}
		this.stamp([edge(0, -1), edge(1, -1), edge(2, -1)], [edge(0, 1), edge(1, 1), edge(2, 1)], soft, shape, typeof paint === 'function' ? paint : () => paint, carve)
		return this
	}

	/** Distanza dalla superficie in un punto qualsiasi. */
	at(p: P) {
		const { n, low, cell, d } = this
		const s = [0, 1, 2].map(k => clamp((p[k] - low[k]) / cell, 0, n[k] - 1.001))
		const i = s.map(Math.floor)
		const [u, v, w] = s.map((value, k) => value - i[k])
		const g = (x: number, y: number, z: number) => d[((i[1] + y) * n[2] + i[2] + z) * n[0] + i[0] + x]
		return mix(
			mix(mix(g(0, 0, 0), g(1, 0, 0), u), mix(g(0, 0, 1), g(1, 0, 1), u), w),
			mix(mix(g(0, 1, 0), g(1, 1, 0), u), mix(g(0, 1, 1), g(1, 1, 1), u), w),
			v,
		)
	}
}

/** Un modello fatto di superfici continue. Origine in mezzo e sul pelo dell'acqua: `x` di lato, `z` in avanti. */
export class Sculpture {
	private readonly positions: number[] = []
	private readonly normals: number[] = []
	private readonly colors: number[] = []
	/** Grana, lucido e luce propria di ogni punto. */
	private readonly stuff: number[] = []
	private readonly sway: number[] = []
	private readonly index: number[] = []
	/** Braccio, osso, quanto lo segue e quanto segue il tronco. */
	private readonly rig: number[] = []
	/** Posto lungo il braccio e distanza dal suo asse. */
	private readonly curve: number[] = []
	private joint: (p: P) => Joint = LOOSE
	private mount: Mount | null = null

	/** Tutto ciò che si scolpisce dentro `build` segue le ossa. */
	jointed(joint: (p: P) => Joint, build: () => void) {
		const before = this.joint
		this.joint = joint
		build()
		this.joint = before
	}

	/** Ciò che si scolpisce dentro `build` sta attaccato a un braccio: `x` di lato, `y` sul dorso, `z` verso la punta. */
	mounted(arm: number, chain: Chain, t: number, build: () => void) {
		this.mount = { arm, chain, t }
		build()
		this.mount = null
	}

	/** Un braccio che si può muovere: la pelle segue una catena di punti. */
	tentacle(arm: number, chain: Chain, radius: (t: number, back: number) => number, color: (t: number, back: number) => Rgb, { sides = 14, steps = 64, ...stuff }: Stuff & { sides?: number; steps?: number } = {}) {
		const first = this.positions.length / 3
		const length = chain.points.slice(1).reduce((sum, p, i) => sum + Math.hypot(...add(p, chain.points[i], -1)), 0)
		for (let j = 0; j <= steps; j++) {
			const t = j / steps
			const slope = (radius(Math.min(1, t + 0.01), 0) - radius(Math.max(0, t - 0.01), 0)) / (0.02 * length)
			for (let i = 0; i < sides; i++) {
				const a = (i / sides) * Math.PI * 2
				const [s, c] = [-Math.sin(a), Math.cos(a)]
				const r = radius(t, c)
				this.mount = { arm, chain, t }
				this.point([s * r, c * r, 0], unit([s, c, -slope]), color(t, c), stuff, STILL)
			}
		}
		this.mount = null
		for (let j = 0; j < steps; j++)
			for (let i = 0; i < sides; i++) {
				const [a, b] = [first + j * sides + i, first + j * sides + ((i + 1) % sides)]
				this.index.push(a, b, b + sides, a, b + sides, a + sides)
			}
	}

	private point(p: P, normal: P, color: Rgb, { grain = 1, gloss = 0.5, light = 0 }: Stuff, sway: Sway) {
		const { mount } = this
		if (mount) {
			const { at, side, back, ahead } = frameAt(mount.chain, mount.t)
			this.positions.push(...add(add(add(at, side, p[0]), back, p[1]), ahead, p[2]))
			this.curve.push(mount.t, ...p)
		} else {
			this.positions.push(...p)
			this.curve.push(0, 0, 0, 0)
		}
		this.rig.push(mount ? mount.arm + 1 : 0, ...this.joint(p))
		this.normals.push(...normal)
		this.colors.push(...color)
		this.stuff.push(grain, gloss, light)
		this.sway.push(...sway)
		return this.positions.length / 3 - 1
	}

	/** Le masse fuse, avvolte in una pelle sola. Dove due masse si incontrano la pelle è più scura. */
	mass(low: P, high: P, cell: number, shape: (m: Mass) => void, stuff: Stuff = {}) {
		const m = new Mass(low, high, cell)
		shape(m)
		const { n, d } = m
		const [nx, ny, nz] = n
		const cellOf = new Int32Array(d.length).fill(-1)
		const at = (x: number, y: number, z: number) => (y * nz + z) * nx + x
		for (let y = 0; y < ny - 1; y++)
			for (let z = 0; z < nz - 1; z++)
				for (let x = 0; x < nx - 1; x++) {
					let inside = 0
					for (let k = 0; k < 8; k++) if (d[at(x + (k & 1), y + ((k >> 1) & 1), z + (k >> 2))] < 0) inside++
					if (!inside || inside === 8) continue
					// Il punto sta in mezzo a dove la superficie taglia gli spigoli della casella.
					let cuts = 0
					const sum: P = [0, 0, 0]
					for (let a = 0; a < 8; a++)
						for (const bit of [1, 2, 4]) {
							if (a & bit) continue
							const b = a | bit
							const [da, db] = [a, b].map(k => d[at(x + (k & 1), y + ((k >> 1) & 1), z + (k >> 2))])
							if (da < 0 === db < 0) continue
							const t = da / (da - db)
							sum[0] += (a & 1) + (bit === 1 ? t : 0)
							sum[1] += ((a >> 1) & 1) + (bit === 2 ? t : 0)
							sum[2] += (a >> 2) + (bit === 4 ? t : 0)
							cuts++
						}
					const p: P = [low[0] + (x + sum[0] / cuts) * cell, low[1] + (y + sum[1] / cuts) * cell, low[2] + (z + sum[2] / cuts) * cell]
					const e = cell * 0.8
					const normal = unit([m.at(add(p, [e, 0, 0])) - m.at(add(p, [-e, 0, 0])), m.at(add(p, [0, e, 0])) - m.at(add(p, [0, -e, 0])), m.at(add(p, [0, 0, e])) - m.at(add(p, [0, 0, -e]))])
					// Se poco sopra la pelle c'è già altro corpo, lì arriva meno luce.
					const open = clamp(0.35 + 0.65 * clamp(m.at(add(p, normal, cell * 2.5)) / (cell * 2.5)) * clamp(0.25 + (0.75 * m.at(add(p, normal, cell * 6))) / (cell * 6)))
					const i = at(x, y, z) * 3
					cellOf[at(x, y, z)] = this.point(p, normal, dim([m.color[i], m.color[i + 1], m.color[i + 2]], open), stuff, STILL)
				}
		const quad = (a: number, b: number, c: number, e: number, flip: boolean) => {
			if (a < 0 || b < 0 || c < 0 || e < 0) return
			if (flip) this.index.push(a, c, b, a, e, c)
			else this.index.push(a, b, c, a, c, e)
		}
		for (let y = 1; y < ny - 1; y++)
			for (let z = 1; z < nz - 1; z++)
				for (let x = 1; x < nx - 1; x++) {
					const here = d[at(x, y, z)] < 0
					if (here !== d[at(x + 1, y, z)] < 0) quad(cellOf[at(x, y - 1, z - 1)], cellOf[at(x, y, z - 1)], cellOf[at(x, y, z)], cellOf[at(x, y - 1, z)], !here)
					if (here !== d[at(x, y + 1, z)] < 0) quad(cellOf[at(x - 1, y, z - 1)], cellOf[at(x - 1, y, z)], cellOf[at(x, y, z)], cellOf[at(x, y, z - 1)], !here)
					if (here !== d[at(x, y, z + 1)] < 0) quad(cellOf[at(x - 1, y - 1, z)], cellOf[at(x, y - 1, z)], cellOf[at(x, y, z)], cellOf[at(x - 1, y, z)], !here)
				}
	}

	/** Un foglio di `cols` per `rows` riquadri. Con `wrap` le colonne si richiudono ad anello. */
	private sheet(cols: number, rows: number, wrap: boolean, at: (u: number, v: number) => P, color: (u: number, v: number) => Rgb, stuff: Stuff | ((v: number) => Stuff), sway: (u: number, v: number) => Sway) {
		const wide = wrap ? cols : cols + 1
		const points: P[] = []
		for (let j = 0; j <= rows; j++) for (let i = 0; i < wide; i++) points.push(at(i / cols, j / rows))
		const get = (i: number, j: number) => points[clamp(j, 0, rows) * wide + (wrap ? (i + cols) % cols : clamp(i, 0, cols))]
		const first = this.positions.length / 3
		for (let j = 0; j <= rows; j++)
			for (let i = 0; i < wide; i++) {
				const normal = unit(cross(add(get(i + 1, j), get(i - 1, j), -1), add(get(i, j + 1), get(i, j - 1), -1)))
				this.point(get(i, j), normal, color(i / cols, j / rows), typeof stuff === 'function' ? stuff(j / rows) : stuff, sway(i / cols, j / rows))
			}
		for (let j = 0; j < rows; j++)
			for (let i = 0; i < cols; i++) {
				const [a, b] = [first + j * wide + i, first + j * wide + (wrap ? (i + 1) % cols : i + 1)]
				this.index.push(a, b, b + wide, a, b + wide, a + wide)
			}
	}

	/**
	 * Un arto: un tubo lungo una curva. `side` è l'asse attorno a cui si piega: decide da che parte sta il dorso.
	 * Il colore riceve il punto lungo l'arto e quanto si guarda il dorso, da 1 al ventre, -1.
	 */
	limb(
		at: (t: number) => P,
		radius: (t: number, back: number) => number,
		color: (t: number, back: number) => Rgb,
		{ side = [1, 0, 0] as P, sides = 12, steps = 32, sway = () => STILL, ...stuff }: Stuff & { side?: P; sides?: number; steps?: number; sway?: (t: number) => Sway } = {},
	) {
		const frame = this.frame(at, side)
		this.sheet(
			sides,
			steps,
			true,
			(u, v) => {
				const { s, back } = frame(v)
				const a = u * Math.PI * 2
				const r = radius(v, Math.cos(a))
				return add(add(at(v), s, -Math.sin(a) * r), back, Math.cos(a) * r)
			},
			(u, v) => color(v, Math.cos(u * Math.PI * 2)),
			stuff,
			(_, v) => sway(v),
		)
	}

	/** Orientamento di un arto in un punto: il fianco e il dorso. */
	frame(at: (t: number) => P, side: P) {
		return (t: number) => {
			const along = unit(add(at(Math.min(1, t + 0.01)), at(Math.max(0, t - 0.01)), -1))
			const s = unit(add(side, along, -dot(side, along)))
			return { along, s, back: cross(along, s) }
		}
	}

	/** Una palla, anche schiacciata. Il colore dipende da quanto il punto guarda verso `look`. */
	ball(center: P, [rx, ry, rz]: P, color: Rgb | ((toward: number) => Rgb), { look = [0, 0, 1] as P, res = 10, sway = STILL, ...stuff }: Stuff & { look?: P; res?: number; sway?: Sway } = {}) {
		// I poli stanno sulla direzione dello sguardo: così la pupilla è tonda.
		const pole = unit(look)
		const a = unit(cross(Math.abs(pole[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0], pole))
		const b = cross(pole, a)
		const dir = (u: number, v: number): P => {
			const [s, c] = [Math.sin(v * Math.PI), Math.cos(v * Math.PI)]
			const t = u * Math.PI * 2
			return add(add([pole[0] * -c, pole[1] * -c, pole[2] * -c], a, Math.cos(t) * s), b, Math.sin(t) * s)
		}
		this.sheet(
			res * 2, res, true,
			(u, v) => {
				const [x, y, z] = dir(u, clamp(v, 0.002, 0.998))
				return [center[0] + x * rx, center[1] + y * ry, center[2] + z * rz]
			},
			(_, v) => (typeof color === 'function' ? color(-Math.cos(v * Math.PI)) : color),
			stuff,
			() => sway,
		)
	}

	/** Un occhio lucido: bianco, iride, pupilla e un bordo scuro. */
	eye(center: P, r: number, look: P, iris: number, { white = 0xe9e2cc, slit = 0, light = 0, sway = STILL }: { white?: number; slit?: number; light?: number; sway?: Sway } = {}) {
		const [w, i, dark] = [rgb(white), rgb(iris), rgb(0x07080a)]
		const iris2 = blend(i, dark, 0.55)
		this.ball(center, [r, r, r], t => (t > 0.93 ? dark : t > 0.68 ? blend(iris2, i, smooth(0.68, 0.9, t)) : t > 0.6 ? dark : dim(w, 0.55 + 0.45 * t)), { look, res: 18, grain: 0, gloss: 2.2, light, sway })
		const l = unit(look)
		if (slit) this.ball(add(center, l, r * 0.62), [r * 0.16, r * slit, r * 0.42], dark, { grain: 0, gloss: 2, look: l, res: 6, sway })
		// Il riflesso della luce, piccolo e netto.
		this.ball(add(add(center, l, r * 0.86), [-0.28 * r, 0.42 * r, 0], 1), [r * 0.15, r * 0.15, r * 0.15], [1, 1, 1], { grain: 0, light: 0.6, res: 4, sway })
	}

	/** Un dente, uno sprone o un corno. */
	spike(from: P, to: P, r: number, color: Rgb, { bend = [0, 0, 0] as P, tip = color, ...stuff }: Stuff & { bend?: P; tip?: Rgb } = {}) {
		const middle = add([(from[0] + to[0]) / 2, (from[1] + to[1]) / 2, (from[2] + to[2]) / 2], bend)
		this.limb(path([from, middle, to]), t => r * (1 - t) ** 0.8 + 0.02, t => blend(color, tip, t), { side: [0.31, 0.2, 0.93], sides: 7, steps: 7, grain: 0.15, gloss: 0.9, ...stuff })
	}

	/** Una pinna: una vela tesa tra la base e il bordo, con i raggi in rilievo. */
	fin(
		base: (t: number) => P,
		edge: (t: number) => P,
		thick: number,
		color: (t: number, out: number) => Rgb,
		{ rays = 0, wave = 0, normal = [1, 0, 0] as P, steps = 24, sway = () => STILL, ...stuff }: Stuff & { rays?: number; wave?: number; normal?: P; steps?: number; sway?: (t: number, out: number) => Sway } = {},
	) {
		for (const s of [1, -1])
			this.sheet(
				steps, 8, false,
				(u, v) => {
					const t = s > 0 ? u : 1 - u
					const [a, b] = [base(t), edge(t)]
					const ray = rays ? 0.55 + 0.45 * Math.cos(t * rays * Math.PI * 2) : 1
					const off = s * thick * (1 - v * 0.92) * ray + wave * v * Math.sin(t * 19)
					return add([mix(a[0], b[0], v), mix(a[1], b[1], v), mix(a[2], b[2], v)], normal, off)
				},
				(u, v) => {
					const t = s > 0 ? u : 1 - u
					return dim(color(t, v), rays ? 0.72 + 0.28 * Math.cos(t * rays * Math.PI * 2) : 1)
				},
				{ grain: 0.5, gloss: 0.3, ...stuff },
				(u, v) => sway(s > 0 ? u : 1 - u, v),
			)
	}

	/** Una ventosa: un anello rialzato con il fondo scuro. */
	sucker(center: P, out: P, r: number, rim: Rgb, sway: Sway) {
		const n = unit(out)
		const a = unit(cross(Math.abs(n[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0], n))
		const b = cross(n, a)
		const profile = [[1, -0.3], [1, 0.3], [0.72, 0.42], [0.45, 0.1], [0.05, 0.02]]
		this.sheet(
			9, profile.length - 1, true,
			(u, v) => {
				const [wide, high] = profile[Math.round(v * (profile.length - 1))]
				const t = u * Math.PI * 2
				return add(add(add(center, n, high * r), a, Math.cos(t) * wide * r), b, Math.sin(t) * wide * r)
			},
			(_, v) => (v > 0.6 ? dim(rim, 0.35) : rim),
			{ grain: 0, gloss: 1.1 },
			() => sway,
		)
	}

	/** Una superficie che gira attorno all'asse verticale, come una campana. */
	bell(at: (angle: number, v: number) => P, color: (angle: number, v: number) => Rgb, { cols = 96, rows = 28, ...stuff }: Stuff & { cols?: number; rows?: number } = {}, light: (v: number) => number = () => stuff.light ?? 0) {
		this.sheet(cols, rows, true, (u, v) => at(u * Math.PI * 2, v), (u, v) => color(u * Math.PI * 2, v), v => ({ ...stuff, light: light(v) }), () => STILL)
	}

	/** `size` è quanto è grande un'unità del modello nel mondo, `lift` di quanto si alza dall'acqua. */
	geometry(size: number, lift = 0) {
		const geometry = new THREE.BufferGeometry()
		const put = (name: string, values: number[], n: number) => geometry.setAttribute(name, new THREE.Float32BufferAttribute(values, n))
		put('position', this.positions.map((v, i) => v * size + (i % 3 === 1 ? lift : 0)), 3)
		put('normal', this.normals, 3)
		put('color', this.colors, 3)
		put('aStuff', this.stuff, 3)
		put('aSway', this.sway.map((v, i) => (i % 3 ? v : v * size)), 3)
		put('aRig', this.rig, 4)
		put('aCurve', this.curve.map((v, i) => (i % 4 ? v * size : v)), 4)
		geometry.setIndex(this.index)
		geometry.computeBoundingSphere()
		return geometry
	}
}
