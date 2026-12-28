import * as THREE from 'three'
import { SKIN, SPAN, type SkinId } from './islandSkin'
import { cloud, path, type P, type Rgb } from './sculpt'
import { hash } from './voxel'

/** Com'è fatta una superficie: materia, colore, e quanto è più scura in basso, dove la luce arriva meno. */
export interface Paint {
	skin: SkinId
	color: number | Rgb
	/** Luce ai piedi, da 0 a 1. */
	foot?: number
	/** Quanto si piega al vento un punto a una certa altezza. */
	sway?: (p: P) => number
}

/** Le ossa che muovono un punto, quattro al massimo, e quanto pesa ognuna. */
export type Rig = (p: P) => [bone: number, load: number][]

/** Una fila di punti di una stoffa: quelli dopo `edge` sono la parete interna, che non si vede. */
export interface Row {
	points: P[]
	light?: number
	rig?: Rig
	edge?: number
	/** Quanto si muove al vento. */
	sway?: number
}

/** Un anello ovale: centro, mezza larghezza, mezza profondità e quanta luce prende. */
export interface Ring {
	y: number
	x?: number
	z?: number
	rx: number
	rz: number
	light?: number
}

const shades = new Map<number, Rgb>()
const rgbOf = (color: number | Rgb): Rgb => {
	if (typeof color !== 'number') return color
	let known = shades.get(color)
	if (!known) {
		const { r, g, b } = new THREE.Color(color)
		shades.set(color, (known = [r, g, b]))
	}
	return known
}

const sub = (a: P, b: P): P => [a[0] - b[0], a[1] - b[1], a[2] - b[2]]
const cross = (a: P, b: P): P => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]
const dot = (a: P, b: P) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
const unit = (a: P): P => {
	const l = Math.hypot(...a) || 1
	return [a[0] / l, a[1] / l, a[2] / l]
}

/** Foglie e sassi portano il disegno steso verso la visuale, che non gira mai: così non si stira. */
const DRAPED = new Set<number>([SKIN.leaf, SKIN.rock])
const draped = (x: number, y: number, z: number, span: number) => [((x - z) * 0.707) / span, (y * 0.816 - (x + z) * 0.408) / span]
const SPAN_OF = Object.fromEntries(Object.entries(SKIN).map(([name, layer]) => [layer, SPAN[name as SkinId]])) as Record<number, number>

/** La palla da cui nascono chiome e massi, divisa in triangoli tutti simili. */
const balls = [0, 1, 2, 4, 7].map(detail => {
	const g = new THREE.IcosahedronGeometry(1, detail)
	const at = g.getAttribute('position')
	const points: P[] = []
	const index: number[] = []
	const seen = new Map<string, number>()
	for (let i = 0; i < at.count; i++) {
		const p: P = [at.getX(i), at.getY(i), at.getZ(i)]
		const key = p.map(v => v.toFixed(3)).join()
		if (!seen.has(key)) seen.set(key, points.push(p) - 1)
		index.push(seen.get(key)!)
	}
	return { points, index }
})

/** Costruisce modelli in unità di mondo: `x` di lato, `y` in alto, `z` verso la facciata. */
export class Builder {
	/** Con le scatole chiuse anche sotto, dove non si vede: serve a misurare cosa sta dentro a cosa. */
	static sealed = false
	readonly positions: number[] = []
	readonly normals: number[] = []
	readonly colors: number[] = []
	/** Dove si è nel disegno della materia, e quale materia è. */
	readonly skins: number[] = []
	readonly wind: number[] = []
	readonly index: number[] = []
	/** Ciò che di notte si accende: quadrati, quattro punti l'uno. */
	readonly lamps: number[] = []
	/** Luci che non si vedono: il chiarore di una brace, che la brace da sola già mostra. */
	readonly glows: number[] = []
	/** Per i vestiti: a quali ossa si tiene ogni punto, e quanto. Vale finché non cambia. */
	rig: Rig | null = null
	readonly bones: number[] = []
	readonly loads: number[] = []
	private frame: THREE.Matrix4 | null = null
	private readonly p = new THREE.Vector3()

	/** Disegna in un posto: `yaw` gira attorno alla verticale, `tilt` inclina in avanti e di lato. */
	at(x: number, y: number, z: number, yaw: number, draw: () => void, [pitch, roll] = [0, 0]) {
		const before = this.frame
		const here = new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(pitch, yaw, roll, 'YXZ')).setPosition(x, y, z)
		this.frame = before ? before.clone().multiply(here) : here
		draw()
		this.frame = before
	}

	private vertex(p: P, n: P, c: Rgb, k: number, u: number, v: number, layer: number, sway = 0, flutter = 0) {
		let [x, y, z] = p
		let [nx, ny, nz] = n
		if (this.frame) {
			;({ x, y, z } = this.p.set(x, y, z).applyMatrix4(this.frame))
			;({ x: nx, y: ny, z: nz } = this.p.set(nx, ny, nz).transformDirection(this.frame))
		}
		this.positions.push(x, y, z)
		this.normals.push(nx, ny, nz)
		this.colors.push(c[0] * k, c[1] * k, c[2] * k)
		if (DRAPED.has(layer)) this.skins.push(...draped(x, y, z, SPAN_OF[layer]), layer)
		else this.skins.push(u, v, layer)
		this.wind.push(sway, flutter)
		if (this.rig) {
			const held = this.rig([x, y, z]).filter(([, load]) => load > 0.001)
			const all = held.reduce((sum, [, load]) => sum + load, 0)
			for (let i = 0; i < 4; i++) {
				this.bones.push(held[i]?.[0] ?? 0)
				this.loads.push((held[i]?.[1] ?? 0) / all)
			}
		}
		return this.positions.length / 3 - 1
	}

	/** Un poligono piano. Il disegno corre lungo `along`, che di solito è il primo lato. */
	poly(points: P[], { skin, color, foot = 1, sway }: Paint, along: P = sub(points[1], points[0])) {
		const normal = unit(cross(sub(points[1], points[0]), sub(points[points.length - 1], points[0])))
		const a = unit(along)
		const b = cross(normal, a)
		const [layer, span, c] = [SKIN[skin], SPAN[skin], rgbOf(color)]
		const ys = points.map(p => p[1])
		const [low, high] = [Math.min(...ys), Math.max(...ys)]
		const first = points.map(p => this.vertex(p, normal, c, foot + (1 - foot) * Math.min(1, (p[1] - low) / (high - low || 1)), dot(p, a) / span, dot(p, b) / span, layer, sway?.(p)))[0]
		for (let i = 1; i < points.length - 1; i++) this.index.push(first, first + i, first + i + 1)
	}

	/** Una scatola larga `w`, alta `h`, profonda `d`, con la base centrata nel punto. `grain` è il verso delle venature. */
	box([x, y, z]: P, [w, h, d]: P, paint: Paint, grain: 'x' | 'y' | 'z' = 'x', bottom = false) {
		const [x0, x1, y1, z0, z1] = [x - w / 2, x + w / 2, y + h, z - d / 2, z + d / 2]
		const lie = (flat: P): P => (grain === 'y' ? [0, 1, 0] : flat)
		const top = { ...paint, foot: 1 }
		this.poly([[x0, y, z1], [x1, y, z1], [x1, y1, z1], [x0, y1, z1]], paint, lie([1, 0, 0]))
		this.poly([[x1, y, z0], [x0, y, z0], [x0, y1, z0], [x1, y1, z0]], paint, lie([-1, 0, 0]))
		this.poly([[x1, y, z1], [x1, y, z0], [x1, y1, z0], [x1, y1, z1]], paint, lie([0, 0, -1]))
		this.poly([[x0, y, z0], [x0, y, z1], [x0, y1, z1], [x0, y1, z0]], paint, lie([0, 0, 1]))
		this.poly([[x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [x0, y1, z0]], top, grain === 'z' ? [0, 0, 1] : [1, 0, 0])
		if (bottom || Builder.sealed) this.poly([[x0, y, z0], [x1, y, z0], [x1, y, z1], [x0, y, z1]], paint)
	}

	/** Una pietra squadrata a mano: spigoli smussati, misure mai uguali e un colore suo. */
	stone([x, y, z]: P, [w, h, d]: P, seed: number, color: Paint['color'], along: 'x' | 'z' = 'x') {
		if (along === 'z') return this.at(x, y, z, Math.PI / 2, () => this.stone([0, 0, 0], [w, h, d], seed, color))
		const r = (i: number) => hash(seed * 7.3, i, 5) - 0.5
		const [a, c, up] = [w / 2 - 0.012, d / 2 + r(1) * 0.05, h + r(2) * 0.04]
		const cut = Math.min(w, d, h) * 0.13
		const plan = [[-a + cut, c], [a - cut, c], [a, c - cut], [a, -c + cut], [a - cut, -c], [-a + cut, -c], [-a, -c + cut], [-a, c - cut]]
		const ring = (level: number, inset: number) => plan.map(([px, pz], i): P => [x + px * (1 - inset / a) + r(i + 10) * 0.03, y + level + (level ? r((i >> 1) + 20) * 0.035 : 0), z + pz * (1 - inset / c) + r(i + 30) * 0.03])
		const rings = [ring(0, 0), ring(up - cut, 0), ring(up, cut)]
		const shade = 0.86 + hash(seed, 3, 9) * 0.26
		const tint = rgbOf(color).map(v => v * shade) as Rgb
		for (let k = 0; k < 2; k++)
			for (let i = 0; i < 8; i++) {
				const j = (i + 1) % 8
				this.poly([rings[k][i], rings[k][j], rings[k + 1][j], rings[k + 1][i]], { skin: 'block', color: tint, foot: k ? 1 : 0.7 })
			}
		this.poly(rings[2], { skin: 'block', color: tint })
	}

	/** Un coppo: mezzo tubo che si allarga verso `to`, dove si vede lo spessore. `up` è verso il cielo. */
	coppo(from: P, to: P, up: P, r0: number, r1: number, seed: number, color: Paint['color']) {
		const axis = unit(sub(to, from))
		const side = cross(axis, up)
		const ends = [from, to].map((at, end) =>
			Array.from({ length: 6 }, (_, i): P => {
				const a = (i / 5) * Math.PI
				const [c, h] = [Math.cos(a) * (end ? r1 : r0), Math.sin(a) * (end ? r1 : r0) * 0.8]
				return [0, 1, 2].map(k => at[k] + side[k] * c + up[k] * h) as P
			}),
		)
		const shade = 0.82 + hash(seed, 5, 3) * 0.36
		const tint = rgbOf(color).map(v => v * shade) as Rgb
		// Tondo: la luce gira attorno al mezzo tubo, e sui fianchi, contro il vicino, fa buio.
		const base = this.positions.length / 3
		const long = Math.hypot(...sub(to, from))
		ends.forEach((ring, end) =>
			ring.forEach((p, i) => {
				const a = (i / 5) * Math.PI
				const n = [0, 1, 2].map(k => side[k] * Math.cos(a) + up[k] * (Math.sin(a) + 0.15)) as P
				this.vertex(p, unit(n), tint, 0.5 + 0.6 * Math.sin(a) ** 0.7, (end * long) / SPAN.plaster + seed * 0.37, (i * r1 * 0.6) / SPAN.plaster, SKIN.plaster)
			}),
		)
		for (let i = 0; i < 5; i++) this.index.push(base + i, base + 6 + i, base + 7 + i, base + i, base + 7 + i, base + 1 + i)
		this.poly(ends[1], { skin: 'plaster', color: tint, foot: 0.45 })
	}

	/** Un muretto di pietre vere tutto attorno a un rettangolo, a corsi sfalsati. */
	course(y: number, [w, h, d]: P, thick: number, layers: number, seed: number, color: number) {
		for (let layer = 0; layer < layers; layer++)
			for (const s of [-1, 1])
				for (const along of ['x', 'z'] as const) {
					// A ogni corso gli angoli si incrociano al contrario.
					const whole = (along === 'x') === (layer % 2 === 0)
					const long = (along === 'x' ? w : d) + (whole ? thick : -thick)
					const n = Math.max(1, Math.round(long / 0.72))
					const cuts = Array.from({ length: n + 1 }, (_, i) => (i === 0 || i === n ? i / n : (i + (hash(i, seed + s, layer + (along === 'x' ? 40 : 60)) - 0.5) * 0.4) / n))
					for (let i = 0; i < n; i++) {
						const middle = ((cuts[i] + cuts[i + 1]) / 2 - 0.5) * long
						const size: P = [(cuts[i + 1] - cuts[i]) * long, h / layers, thick]
						this.stone(along === 'x' ? [middle, y + (layer * h) / layers, (s * d) / 2] : [(s * w) / 2, y + (layer * h) / layers, middle], size, seed + i * 3 + layer * 31 + (s + 1) * 50 + (along === 'x' ? 0 : 200), color, along)
					}
				}
	}

	/**
	 * Un muro tondo di pietre vere, con lo stesso profilo di `lathe`: ogni pietra sporge dalla malta, che resta incassata
	 * e in ombra. `size` è l'altezza di un corso.
	 */
	masonry([x, y, z]: P, profile: [number, number][], { color, foot = 1 }: Pick<Paint, 'color' | 'foot'>, seed: number, size = 0.52, cap = true) {
		const deep = size * 0.26
		this.lathe([x, y, z], profile.map(([r, h]) => [r - deep, h]), 16, { skin: 'block', color: rgbOf(color).map(v => v * 0.3) as Rgb, foot }, false)
		const [low, high] = [profile[0][1], profile[profile.length - 1][1]]
		const top = profile[profile.length - 1][0] - deep
		if (cap) this.lathe([x, y + high - 0.03, z], [[top, 0], [top, 0.03]], 16, { skin: 'stone', color })
		let row = 0
		for (let k = 0; k < profile.length - 1; k++) {
			const [[r0, y0], [r1, y1]] = [profile[k], profile[k + 1]]
			const long = Math.hypot(r1 - r0, y1 - y0)
			const [out, up] = [(y1 - y0) / long, (r0 - r1) / long]
			const rows = Math.max(1, Math.round(long / size))
			for (let j = 0; j < rows; j++, row++) {
				const r = (i: number, n: number) => hash(seed * 3.1 + row * 17, i, n) - 0.5
				const around = Math.max(6, Math.round((Math.max(r0, r1) * Math.PI * 2) / (size * 1.75)))
				const cut = (i: number) => ((i % around === 0 ? 0 : r(i, 1) * 0.42) + i + (row % 2) * 0.5) / around * Math.PI * 2
				const shade = foot + (1 - foot) * ((y0 + ((y1 - y0) * (j + 0.5)) / rows - low) / (high - low))
				for (let i = 0; i < around; i++) {
					const [from, to] = [cut(i), cut(i + 1)]
					const wide = (to - from) * Math.max(r0, r1)
					const [gap, slant] = [size * 0.045, size * 0.13]
					const tint = rgbOf(color).map(v => v * shade * (0.84 + (r(i, 2) + 0.5) * 0.3)) as Rgb
					/** Un angolo della pietra: `a` e `v` da 0 a 1 sulla faccia, `inset` quanto rientra dal bordo, `lift` quanto sporge. */
					const corner = (a: number, v: number, inset: number, lift: number): P => {
						const turn = from + (to - from) * a + ((a ? -1 : 1) * inset * (to - from)) / wide
						const t = (j + v + ((v ? -1 : 1) * inset * rows) / long) / rows
						const radius = r0 + (r1 - r0) * t + out * lift
						return [x + Math.sin(turn) * radius, y + y0 + (y1 - y0) * t + up * lift, z + Math.cos(turn) * radius]
					}
					const spots = [[0, 0], [1, 0], [1, 1], [0, 1]]
					const root = spots.map(([a, v]) => corner(a, v, gap, -deep))
					// Nessuna faccia è perfettamente a filo con le altre: gli angoli sporgono ognuno a modo suo.
					const face = spots.map(([a, v], c) => corner(a, v, gap + slant * (0.7 + (r(i, c + 3) + 0.5) * 0.7), (r(i, 9) * 0.5 + r(i, c + 12) * 0.35) * size * 0.16))
					this.poly(face, { skin: 'block', color: tint })
					for (let c = 0; c < 4; c++) {
						const n = (c + 1) % 4
						const at = this.colors.length
						this.poly([root[c], root[n], face[n], face[c]], { skin: 'block', color: tint })
						// In fondo alla fessura arriva poca luce.
						for (let q = 0; q < 6; q++) this.colors[at + q] *= 0.34
					}
				}
			}
		}
	}

	/** Un solido battuto o squadrato: anelli di quattro lati con gli spigoli tagliati di `cut`, e facce piane. */
	forged(rings: { y: number; w: number; d: number; x?: number; z?: number }[], cut: number, paint: Paint) {
		const grid = rings.map(({ y, w, d, x = 0, z = 0 }) => {
			const [a, c] = [w / 2, d / 2]
			return [[-a + cut, c], [a - cut, c], [a, c - cut], [a, -c + cut], [a - cut, -c], [-a + cut, -c], [-a, -c + cut], [-a, c - cut]].map(([px, pz]): P => [x + px, y, z + pz])
		})
		for (let k = 0; k < grid.length - 1; k++) for (let i = 0; i < 8; i++) this.poly([grid[k][i], grid[k][(i + 1) % 8], grid[k + 1][(i + 1) % 8], grid[k + 1][i]], paint)
		this.poly(grid[grid.length - 1], paint)
		this.poly([...grid[0]].reverse(), paint)
	}

	/** Una trave da un punto a un altro. */
	beam(from: P, to: P, wide: number, thick: number, paint: Paint) {
		const along = sub(to, from)
		const long = Math.hypot(...along)
		const flat = Math.hypot(along[0], along[2])
		this.at(from[0], from[1], from[2], Math.atan2(along[0], along[2]), () => this.box([0, -thick / 2, long / 2], [wide, thick, long], paint, 'z', true), [-Math.atan2(along[1], flat), 0])
	}

	/** Un solido tornito: `profile` dà raggio e altezza dal basso in alto. Gli spigoli restano vivi. */
	lathe([x, y, z]: P, profile: [number, number][], sides: number, paint: Paint, cap = true) {
		const [layer, span, c] = [SKIN[paint.skin], SPAN[paint.skin], rgbOf(paint.color)]
		const foot = paint.foot ?? 1
		const high = profile[profile.length - 1][1] - profile[0][1] || 1
		const wide = Math.max(...profile.map(([r]) => r))
		const turns = Math.max(1, Math.round((wide * Math.PI * 2) / span))
		let along = 0
		for (let i = 0; i < profile.length - 1; i++) {
			const [[r0, y0], [r1, y1]] = [profile[i], profile[i + 1]]
			const length = Math.hypot(r1 - r0, y1 - y0)
			const [out, up] = [(y1 - y0) / (length || 1), (r0 - r1) / (length || 1)]
			const base = this.positions.length / 3
			for (let j = 0; j <= sides; j++) {
				const a = (j / sides) * Math.PI * 2
				const [s, k] = [Math.sin(a), Math.cos(a)]
				for (const [r, h, v] of [[r0, y0, along], [r1, y1, along + length]]) {
					const p: P = [x + s * r, y + h, z + k * r]
					this.vertex(p, [s * out, up, k * out], c, foot + (1 - foot) * ((h - profile[0][1]) / high), (j / sides) * turns, v / span, layer, paint.sway?.(p))
				}
			}
			for (let j = 0; j < sides; j++) this.index.push(base + j * 2, base + j * 2 + 2, base + j * 2 + 3, base + j * 2, base + j * 2 + 3, base + j * 2 + 1)
			along += length
		}
		const [r, h] = profile[profile.length - 1]
		if (cap && r > 0.02)
			this.poly(Array.from({ length: sides }, (_, j): P => [x + Math.sin((j / sides) * Math.PI * 2) * r, y + h, z + Math.cos((j / sides) * Math.PI * 2) * r]), { ...paint, foot: 1 }, [1, 0, 0])
	}

	/**
	 * Un solido morbido fatto di anelli ovali, dal basso in alto: corpi, teste, vestiti. `arc` lo lascia aperto, da un angolo
	 * all'altro partendo dal davanti; `upright` mette in piedi le venature; `folds` increspa la stoffa, sempre di più verso il primo anello; `shape` sposta i punti.
	 */
	loft(rings: Ring[], sides: number, paint: Paint, { arc = [0, Math.PI * 2], folds = 0, waves = 0, top = false, upright = false, shape = p => p }: { arc?: [number, number]; upright?: boolean; folds?: number; waves?: number; top?: boolean; shape?: (p: P) => P } = {}) {
		const [layer, span, c] = [SKIN[paint.skin], SPAN[paint.skin], rgbOf(paint.color)]
		/** Gli anelli elencati dall'alto in basso guarderebbero in dentro. */
		const down = rings[rings.length - 1].y < rings[0].y
		const grid = rings.map(({ y, x = 0, z = 0, rx, rz }, i) =>
			Array.from({ length: sides + 1 }, (_, j): P => {
				const a = arc[0] + (arc[1] - arc[0]) * (j / sides)
				const k = 1 + folds * Math.cos(a * waves) * (1 - i / (rings.length - 1))
				return shape([x + Math.sin(a) * rx * k, y, z + Math.cos(a) * rz * k])
			}),
		)
		const base = this.positions.length / 3
		const whole = arc[1] - arc[0] > 6.28
		grid.forEach((row, i) =>
			row.forEach((p, j) => {
				const [left, right] = whole ? [row[(j - 1 + sides) % sides], row[(j + 1) % sides]] : [row[Math.max(0, j - 1)], row[Math.min(sides, j + 1)]]
				const [up, low] = [grid[Math.min(rings.length - 1, i + 1)][j], grid[Math.max(0, i - 1)][j]]
				const n = unit(cross(sub(right, left), down ? sub(low, up) : sub(up, low)))
				// In fondo alle pieghe arriva meno luce.
				const crease = 1 + folds * 2.2 * Math.cos((arc[0] + (arc[1] - arc[0]) * (j / sides)) * waves) * (1 - i / (rings.length - 1))
				this.vertex(p, n, c, (rings[i].light ?? 1) * crease, ...(upright ? [p[1] / span, (arc[0] * 3.7 + (p[0] - p[2]) * 0.7) / span] as const : [(p[0] + p[2]) / span, p[1] / span] as const), layer, paint.sway?.(p))
			}),
		)
		const wide = sides + 1
		for (let i = 0; i < rings.length - 1; i++)
			for (let j = 0; j < sides; j++) {
				const a = base + i * wide + j
				if (down) this.index.push(a, a + wide + 1, a + 1, a, a + wide, a + wide + 1)
				else this.index.push(a, a + 1, a + wide + 1, a, a + wide + 1, a + wide)
			}
		if (!top) return
		const last = grid[grid.length - 1]
		this.poly(last.slice(0, sides), paint, [1, 0, 0])
	}

	/** Una stoffa chiusa ad anello, fila per fila dal basso in alto: ogni fila ha gli stessi punti, in senso antiorario visti dall'alto. */
	fabric(rows: Row[], paint: Paint) {
		const [layer, span, c] = [SKIN[paint.skin], SPAN[paint.skin], rgbOf(paint.color)]
		const [base, before, n] = [this.positions.length / 3, this.rig, rows[0].points.length]
		rows.forEach(({ points, light = 1, rig, edge, sway }, i) => {
			if (rig) this.rig = rig
			let long = 0
			for (let j = 0; j <= n; j++) {
				const p = points[j % n]
				const [left, right] = [points[edge !== undefined && j % n === 0 ? 0 : (j - 1 + n) % n], points[edge === j ? j : (j + 1) % n]]
				const [up, low] = [rows[Math.min(rows.length - 1, i + 1)].points[j % n], rows[Math.max(0, i - 1)].points[j % n]]
				if (j) long += Math.hypot(...sub(p, points[j - 1]))
				this.vertex(p, unit(cross(sub(right, left), sub(up, low))), c, light, long / span, p[1] / span, layer, sway)
			}
		})
		this.rig = before
		for (let i = 0; i < rows.length - 1; i++)
			for (let j = 0; j < n; j++) {
				const [edge, above] = [rows[i].edge, rows[i + 1].edge]
				if (edge !== undefined && above !== undefined && j >= edge) continue
				const a = base + i * (n + 1) + j
				this.index.push(a, a + 1, a + n + 2, a, a + n + 2, a + n + 1)
			}
	}

	/** Un tubo lungo una curva. */
	tube(points: P[], radius: (t: number) => number, sides: number, steps: number, paint: Paint) {
		const at = path(points)
		const [layer, span, c] = [SKIN[paint.skin], SPAN[paint.skin], rgbOf(paint.color)]
		const base = this.positions.length / 3
		let long = 0
		for (let i = 0; i <= steps; i++) {
			const t = i / steps
			const p = at(t)
			if (i) long += Math.hypot(...sub(p, at((i - 1) / steps)))
			const along = unit(sub(at(Math.min(1, t + 0.02)), at(Math.max(0, t - 0.02))))
			const side = unit(cross(Math.abs(along[1]) > 0.9 ? [0, 0, 1] : [0, 1, 0], along))
			const back = cross(along, side)
			const r = radius(t)
			const shade = (paint.foot ?? 1) + (1 - (paint.foot ?? 1)) * t
			for (let j = 0; j <= sides; j++) {
				const a = (j / sides) * Math.PI * 2
				const n = [0, 1, 2].map(k => side[k] * Math.cos(a) + back[k] * Math.sin(a)) as P
				const q: P = [p[0] + n[0] * r, p[1] + n[1] * r, p[2] + n[2] * r]
				this.vertex(q, n, c, shade, j / sides, long / span, layer, paint.sway?.(p))
			}
		}
		const wide = sides + 1
		for (let i = 0; i < steps; i++)
			for (let j = 0; j < sides; j++) {
				const a = base + i * wide + j
				this.index.push(a, a + 1, a + wide + 1, a, a + wide + 1, a + wide)
			}
	}

	/** Un masso, spaccato a facce, o una chioma ammaccata. Più scura sotto, come tutto ciò che si fa ombra da sé. */
	blob([x, y, z]: P, [rx, ry, rz]: P, detail: number, lumps: number, seed: number, paint: Paint) {
		const { points, index } = balls[detail]
		const [layer, span, c] = [SKIN[paint.skin], SPAN[paint.skin], rgbOf(paint.color)]
		// La roccia si rompe lungo piani: ciò che sporge oltre ognuno è tagliato via. I massi grandi hanno più facce.
		const stony = paint.skin === 'rock'
		const cuts = stony ? Array.from({ length: detail > 2 ? 34 : 13 }, (_, i) => ({ n: unit([hash(i, seed * 91, 1) - 0.5, hash(i, seed * 91, 2) - 0.35, hash(i, seed * 91, 3) - 0.5]), d: 0.62 + hash(i, seed * 91, 4) * 0.28 })) : []
		const shape = points.map((p): P => {
			const k = 1 + (cloud(p[0] * 1.7 + seed * 7.1, p[1] * 1.7 + seed * 3.3, p[2] * 1.7) - 0.5) * 2 * lumps
			p = stony ? [p[0] * k, p[1] * k, p[2] * k] : [p[0], p[1], p[2]]
			for (const { n, d } of cuts) {
				const over = dot(p, n) - d
				if (over > 0) for (let k = 0; k < 3; k++) p[k] -= n[k] * over
			}
			// Le rocce sono fatte a strati inclinati, che sporgono uno sull'altro.
			const bed = (p[1] * 2.6 + p[0] * 0.55 + p[2] * 0.3 + seed + cloud(p[0] * 2.3 + seed, p[1] * 2.3, p[2] * 2.3) * 1.3) % 1
			const swell = stony ? 0.93 + 0.13 * Math.abs(bed) ** 3 + (cloud(p[0] * 5 + seed, p[1] * 5, p[2] * 5) - 0.5) * 0.13 : k
			return [p[0] * rx * swell, p[1] * ry * swell, p[2] * rz * swell]
		})
		const normals = points.map((): P => [0, 0, 0])
		for (let i = 0; i < index.length; i += 3) {
			const [a, b, d] = [index[i], index[i + 1], index[i + 2]]
			const n = cross(sub(shape[b], shape[a]), sub(shape[d], shape[a]))
			for (const v of [a, b, d]) for (let k = 0; k < 3; k++) normals[v][k] += n[k]
		}
		const base = this.positions.length / 3
		const foot = paint.foot ?? 0.55
		shape.forEach((p, i) => {
			const q: P = [p[0] + x, p[1] + y, p[2] + z]
			// Il disegno della roccia è steso dal lato di chi guarda: su nessuna faccia in vista si stira.
			const [u, v] = stony ? [(q[0] - q[2]) * 1.1, q[1] * 1.27 - (q[0] + q[2]) * 0.64] : q
			this.vertex(q, unit(normals[i]), c, foot + (1 - foot) * (points[i][1] * 0.5 + 0.5), u / span, v / span, layer, paint.sway?.(q))
		})
		for (const i of index) this.index.push(base + i)
	}

	/** Disegna qualcosa e poi ci scava una galleria alta `top` e larga il doppio di `half`, da `deep` in avanti lungo `z`. */
	tunnel(half: number, top: number, deep: number, draw: () => void) {
		const [first, start] = [this.positions.length / 3, this.index.length]
		draw()
		const [frame, back] = [this.frame ?? new THREE.Matrix4(), (this.frame ?? new THREE.Matrix4()).clone().invert()]
		/** Da che parte è stato spinto ogni punto che stava nel vuoto: 0 se non si è mosso. */
		const pushed = new Map<number, number>()
		for (let i = first; i < this.positions.length / 3; i++) {
			const p = this.p.fromArray(this.positions, i * 3).applyMatrix4(back)
			if (Math.abs(p.x) >= half || p.y >= top || p.z <= deep) continue
			const side = Math.sign(p.x) || 1
			const up = top - p.y < half - Math.abs(p.x)
			pushed.set(i, up ? 2 : side)
			if (up) p.y = top
			else p.x = side * half
			p.applyMatrix4(frame).toArray(this.positions, i * 3)
		}
		// Un triangolo tirato da due parti chiuderebbe il passaggio.
		const kept: number[] = []
		for (let i = start; i < this.index.length; i += 3) {
			const three = this.index.slice(i, i + 3)
			if (new Set(three.map(v => pushed.get(v)).filter(Boolean)).size < 2) kept.push(...three)
		}
		this.index.length = start
		for (const v of kept) this.index.push(v)
	}

	/** Una foglia o un filo d'erba: triangoli sottili che prendono la luce da `normal`. `sway` vale per ogni punto, e così `drawn`, il punto del disegno. */
	leaf(points: P[], normal: P, skin: SkinId, color: number | Rgb, sway: number[], shade: number[] = [], drawn?: [number, number][]) {
		const c = rgbOf(color)
		const n = unit(normal)
		const base = this.positions.length / 3
		points.forEach((p, i) => {
			this.vertex(p, n, c, shade[i] ?? 1, drawn?.[i][0] ?? p[0] / SPAN[skin], drawn?.[i][1] ?? p[2] / SPAN[skin], SKIN[skin], sway[i])
		})
		for (let i = 1; i < points.length - 1; i++) this.index.push(base, base + i, base + i + 1)
	}

	/** Una bandiera: parte dall'asta e si allunga verso `z`, con i colori decisi da `color`. */
	flag([x, y, z]: P, long: number, high: number, color: (u: number, v: number) => number) {
		const [cols, rows] = [10, 6]
		for (let i = 0; i < cols; i++)
			for (let j = 0; j < rows; j++) {
				const c = rgbOf(color((i + 0.5) / cols, (j + 0.5) / rows))
				const base = this.positions.length / 3
				for (const [a, b] of [[0, 0], [1, 0], [1, 1], [0, 1]]) {
					const [u, v] = [(i + a) / cols, (j + b) / rows]
					this.vertex([x, y + v * high - u * u * 0.18, z], [0.2, 0.9, 0.4], c, 0.8 + 0.2 * Math.sin(u * 9), u, v, SKIN.plain, 0, u * long)
				}
				this.index.push(base, base + 1, base + 2, base, base + 2, base + 3)
			}
	}

	/** Un fuoco che di notte rischiara attorno, verso `z`: come `lamp`, ma senza vetro da vedere. */
	glow(at: P, w: number, h: number) {
		this.lamp(at, w, h, this.glows)
	}

	/** Un quadrato che di notte fa luce, rivolto verso `z`. */
	lamp([x, y, z]: P, w: number, h: number, into = this.lamps) {
		for (const [a, b] of [[-0.5, 0], [0.5, 0], [0.5, 1], [-0.5, 1]]) {
			this.p.set(x + a * w, y + b * h, z)
			if (this.frame) this.p.applyMatrix4(this.frame)
			into.push(this.p.x, this.p.y, this.p.z)
		}
	}

	/** Copia un modello già fatto, girato, ingrandito e con una luce un po' diversa. Vale dove il posto è girato ma non inclinato. */
	stamp(model: Builder, x: number, y: number, z: number, yaw: number, scale = 1, light = 1) {
		if (this.frame) {
			const m = this.frame.elements
			;({ x, y, z } = this.p.set(x, y, z).applyMatrix4(this.frame))
			yaw += Math.atan2(m[8], m[0])
		}
		const [s, c] = [Math.sin(yaw), Math.cos(yaw)]
		const base = this.positions.length / 3
		const { positions, normals, colors, skins, wind, index } = model
		for (let i = 0, j = 0; i < positions.length; i += 3, j += 2) {
			const px = x + (positions[i] * c + positions[i + 2] * s) * scale
			const py = y + positions[i + 1] * scale
			const pz = z + (positions[i + 2] * c - positions[i] * s) * scale
			this.positions.push(px, py, pz)
			this.normals.push(normals[i] * c + normals[i + 2] * s, normals[i + 1], normals[i + 2] * c - normals[i] * s)
			this.colors.push(colors[i] * light, colors[i + 1] * light, colors[i + 2] * light)
			const layer = skins[i + 2]
			if (DRAPED.has(layer)) this.skins.push(...draped(px, py, pz, SPAN_OF[layer]), layer)
			else this.skins.push(skins[i], skins[i + 1], layer)
			this.wind.push(wind[j] * scale, wind[j + 1])
		}
		for (const i of index) this.index.push(base + i)
		for (const [lamps, into] of [[model.lamps, this.lamps], [model.glows, this.glows]]) for (let i = 0; i < lamps.length; i += 3) into.push(x + (lamps[i] * c + lamps[i + 2] * s) * scale, y + lamps[i + 1] * scale, z + (lamps[i + 2] * c - lamps[i] * s) * scale)
	}

	geometry() {
		const geometry = new THREE.BufferGeometry()
		const put = (name: string, values: number[], n: number) => geometry.setAttribute(name, new THREE.Float32BufferAttribute(values, n))
		put('position', this.positions, 3)
		put('normal', this.normals, 3)
		put('color', this.colors, 3)
		put('aSkin', this.skins, 3)
		if (this.bones.length) {
			put('aBone', this.bones, 4)
			put('aLoad', this.loads, 4)
		} else put('aWind', this.wind, 2)
		geometry.setIndex(this.index)
		geometry.computeBoundingSphere()
		return geometry
	}

	/** I vetri accesi. In fondo ci sono anche i chiarori: fanno luce (`sourcesOf`), ma non si disegnano. */
	lampGeometry() {
		const all = [...this.lamps, ...this.glows]
		if (!all.length) return null
		const geometry = new THREE.BufferGeometry()
		geometry.setAttribute('position', new THREE.Float32BufferAttribute(all, 3))
		geometry.setIndex(Array.from({ length: all.length / 12 }, (_, i) => [0, 1, 2, 0, 2, 3].map(k => i * 4 + k)).flat())
		geometry.setDrawRange(0, this.lamps.length / 2)
		geometry.computeBoundingSphere()
		return geometry
	}
}

/** Un modello che si costruisce una volta sola. */
export function model(draw: (b: Builder) => void) {
	let known: Builder | null = null
	return () => {
		if (known) return known
		known = new Builder()
		draw(known)
		return known
	}
}
