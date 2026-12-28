import * as THREE from 'three'

export type V3 = [number, number, number]
export const mix = (a: number, b: number, t: number) => a + (b - a) * t
export const clamp = (v: number, low = 0, high = 1) => Math.max(low, Math.min(high, v))
export const smooth = (a: number, b: number, v: number) => {
	const t = clamp((v - a) / (b - a))
	return t * t * (3 - 2 * t)
}
export const add = (a: V3, b: V3, k = 1): V3 => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k]
const cross = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]
const dot = (a: V3, b: V3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
export const unit = (a: V3): V3 => {
	const l = Math.hypot(...a) || 1
	return [a[0] / l, a[1] / l, a[2] / l]
}

/** Di che cosa è fatta una superficie: decide la grana che le disegna sopra il materiale delle navi. */
export const PLAIN = 0
export const PLANKS = 1
export const CANVAS = 2
export const IRON = 3
export const GLASS = 4

export interface Finish {
	/** Colore 0xRRGGBB, anche diverso da punto a punto. */
	color: number | ((u: number, v: number) => number)
	/** Quanto è scuro un punto: serve a dare ombra agli angoli chiusi. */
	shade?: (u: number, v: number) => number
	kind?: number
	/** Come il vento muove la stoffa: peso della vela, e distanza dall'asta di una bandiera. La vela si gonfia in avanti, con un peso negativo di lato. */
	cloth?: (u: number, v: number) => [number, number]
	/** Il disegno dipinto sulla stoffa: dove cade ogni punto, con il centro in 0 e il bordo a circa 1, e di che colore è. */
	painted?: { at: (u: number, v: number) => [number, number]; ink: number }
	/** Posto sulle assi: lungo e di traverso, in unità di mondo. Senza, vale la distanza percorsa. */
	grain?: (u: number, v: number, p: V3) => [number, number]
}

/** Lontano da ogni disegno. */
const NOWHERE: [number, number] = [9, 9]

/** Costruisce superfici lisce, tutte in un solo modello. */
export class Shipyard {
	private readonly positions: number[] = []
	private readonly normals: number[] = []
	private readonly colors: number[] = []
	private readonly cloths: number[] = []
	private readonly grains: number[] = []
	private readonly emblems: number[] = []
	private readonly inks: number[] = []
	private readonly index: number[] = []
	private readonly tint = new THREE.Color()

	private vertex(p: V3, n: V3, hex: number, shade: number, cloth: [number, number], grain: [number, number], kind: number, emblem = NOWHERE, ink = 0) {
		this.positions.push(...p)
		this.normals.push(...n)
		this.tint.setHex(hex)
		this.colors.push(this.tint.r * shade, this.tint.g * shade, this.tint.b * shade)
		this.cloths.push(...cloth)
		this.grains.push(...grain, kind)
		this.emblems.push(...emblem)
		this.inks.push((ink >> 16) & 255, (ink >> 8) & 255, ink & 255, 255)
	}

	/** Un foglio curvo. `us` e `vs` sono i punti in cui è diviso, `facing` da che parte guarda, `both` lo rende visibile da due lati. */
	sheet(us: number[], vs: number[], at: (u: number, v: number) => V3, { color, shade = () => 1, kind = PLAIN, cloth = () => [0, 0], painted, grain }: Finish, { facing, both = false }: { facing?: V3; both?: boolean } = {}) {
		const points = vs.map(v => us.map(u => at(u, v)))
		const e = 1e-3
		const normalAt = (u: number, v: number): V3 => {
			const [u0, u1] = [Math.max(us[0], u - e), Math.min(us[us.length - 1], u + e)]
			const [v0, v1] = [Math.max(vs[0], v - e), Math.min(vs[vs.length - 1], v + e)]
			const n = cross(add(at(u1, v), at(u0, v), -1), add(at(u, v1), at(u, v0), -1))
			if (Math.hypot(...n) > 1e-12) return unit(n)
			// Dove il foglio si chiude in un punto vale la direzione poco più in là, verso il centro.
			const [cu, cv] = [mix(u, us[us.length >> 1], 0.05), mix(v, (vs[0] + vs[vs.length - 1]) / 2, 0.05)]
			return Math.abs(cu - u) + Math.abs(cv - v) < 1e-9 ? [0, 1, 0] : normalAt(cu, cv)
		}
		const middle = normalAt(us[us.length >> 1], vs[vs.length >> 1])
		const first = facing && dot(middle, facing) < 0 ? -1 : 1
		// Distanze percorse lungo il foglio: tengono le assi della stessa larghezza anche dove si stringe.
		const run = us.map(() => 0)
		const rise = vs.map(() => 0)
		const [mi, mj] = [us.length >> 1, vs.length >> 1]
		for (let i = 1; i < us.length; i++) run[i] = run[i - 1] + Math.hypot(...add(points[mj][i], points[mj][i - 1], -1))
		for (let j = 1; j < vs.length; j++) rise[j] = rise[j - 1] + Math.hypot(...add(points[j][mi], points[j - 1][mi], -1))
		for (const side of both ? [first, -first] : [first]) {
			const base = this.positions.length / 3
			vs.forEach((v, j) =>
				us.forEach((u, i) => {
					const n = normalAt(u, v)
					this.vertex(points[j][i], [n[0] * side, n[1] * side, n[2] * side], typeof color === 'function' ? color(u, v) : color, shade(u, v), cloth(u, v), grain ? grain(u, v, points[j][i]) : [run[i], rise[j]], kind, painted?.at(u, v), painted?.ink)
				}),
			)
			const w = us.length
			for (let j = 0; j < vs.length - 1; j++)
				for (let i = 0; i < w - 1; i++) {
					const [a, b, c, d] = [base + j * w + i, base + j * w + i + 1, base + (j + 1) * w + i + 1, base + (j + 1) * w + i]
					if (side > 0) this.index.push(a, b, c, a, c, d)
					else this.index.push(a, c, b, a, d, c)
				}
		}
	}

	/** Un palo, una cima o una canna: un tubo che passa da tutti i punti. */
	tube(points: V3[], radius: number | ((t: number) => number), color: number | ((t: number) => number), { sides = 6, kind = PLAIN, caps = true, cloth = [0, 0] as [number, number] } = {}) {
		const r = typeof radius === 'function' ? radius : () => radius
		const tint = typeof color === 'function' ? color : () => color
		const n = points.length
		const base = this.positions.length / 3
		let run = 0
		points.forEach((p, i) => {
			const along = unit(add(points[Math.min(n - 1, i + 1)], points[Math.max(0, i - 1)], -1))
			const s = unit(cross(Math.abs(along[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0], along))
			const up = cross(along, s)
			if (i) run += Math.hypot(...add(p, points[i - 1], -1))
			const t = i / (n - 1)
			for (let k = 0; k <= sides; k++) {
				const a = (k / sides) * Math.PI * 2
				const out = add([s[0] * Math.cos(a), s[1] * Math.cos(a), s[2] * Math.cos(a)], up, Math.sin(a))
				this.vertex(add(p, out, r(t)), out, tint(t), 1, cloth, [run, a * r(t)], kind)
			}
		})
		const w = sides + 1
		for (let i = 0; i < n - 1; i++)
			for (let k = 0; k < sides; k++) {
				const a = base + i * w + k
				this.index.push(a, a + 1, a + 1 + w, a, a + 1 + w, a + w)
			}
		if (!caps) return
		for (const [end, sign] of [[0, -1], [n - 1, 1]]) {
			const along = unit(add(points[Math.min(n - 1, end + 1)], points[Math.max(0, end - 1)], -1))
			const c = this.positions.length / 3
			const nn: V3 = [along[0] * sign, along[1] * sign, along[2] * sign]
			this.vertex(points[end], nn, tint(end ? 1 : 0), 1, cloth, [0, 0], kind)
			for (let k = 0; k <= sides; k++) {
				const at = (base + end * w + k) * 3
				this.vertex([this.positions[at], this.positions[at + 1], this.positions[at + 2]], nn, tint(end ? 1 : 0), 1, cloth, [0, 0], kind)
			}
			for (let k = 0; k < sides; k++) this.index.push(c, ...(sign > 0 ? [c + 1 + k, c + 2 + k] : [c + 2 + k, c + 1 + k]))
		}
	}

	/** Una cassa, orientata come la nave. */
	box(center: V3, size: V3, color: number, kind = PLANKS, shade = 1) {
		const half: V3 = [size[0] / 2, size[1] / 2, size[2] / 2]
		for (let axis = 0; axis < 3; axis++)
			for (const sign of [-1, 1]) {
				if (axis === 1 && sign < 0) continue
				const [a, b] = [(axis + 1) % 3, (axis + 2) % 3]
				const n: V3 = [0, 0, 0]
				n[axis] = sign
				const base = this.positions.length / 3
				for (const [i, j] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
					const p: V3 = [...center]
					p[axis] += half[axis] * sign
					p[a] += half[a] * i
					p[b] += half[b] * j
					// Le facce verso il basso della cassa prendono meno luce.
					const low = axis === 1 ? 1 : p[1] < center[1] ? 0.72 : 1
					this.vertex(p, n, color, shade * low, [0, 0], b === 1 ? [p[a], p[b]] : a === 1 ? [p[b], p[a]] : [p[2], p[0]], kind)
				}
				if (sign > 0) this.index.push(base, base + 1, base + 2, base, base + 2, base + 3)
				else this.index.push(base, base + 2, base + 1, base, base + 3, base + 2)
			}
	}

	/** Una forma che gira attorno a un asse: barili, fanali, sfere. `profile` dà raggio e posto lungo l'asse. */
	lathe(center: V3, axis: V3, profile: [number, number][], color: number | ((t: number) => number), { sides = 8, kind = PLAIN } = {}) {
		this.tube(profile.map(([, along]) => add(center, axis, along)), t => profile[Math.round(t * (profile.length - 1))][0], color, { sides, kind })
	}

	geometry() {
		const geometry = new THREE.BufferGeometry()
		const put = (name: string, values: number[], n: number) => geometry.setAttribute(name, new THREE.Float32BufferAttribute(values, n))
		put('position', this.positions, 3)
		put('normal', this.normals, 3)
		put('color', this.colors, 3)
		put('cloth', this.cloths, 2)
		put('aGrain', this.grains, 3)
		put('aEmblem', this.emblems, 2)
		geometry.setAttribute('aInk', new THREE.Uint8BufferAttribute(this.inks, 4, true))
		geometry.setIndex(this.index)
		geometry.computeBoundingSphere()
		return geometry
	}
}

/** Numeri distribuiti tra due estremi, compresi. */
export const spread = (from: number, to: number, n: number) => Array.from({ length: n + 1 }, (_, i) => from + ((to - from) * i) / n)
