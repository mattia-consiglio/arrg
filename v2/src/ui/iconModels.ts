/**
 * Le icone sono modellini di cubetti visti in isometria, come il mondo di gioco.
 * x va verso destra in basso, y verso sinistra in basso, z in alto.
 */

/** Lato dell'immagine di un'icona, in quadretti. */
export const ICON_SIZE = 32
const GRID = 24

type Shape = (u: number, v: number) => boolean

// --- Sagome piane, in uno spazio largo e alto 24 ---

const disc =
	(cx: number, cy: number, r: number): Shape =>
	(u, v) =>
		Math.hypot(u - cx, v - cy) <= r
const rect =
	(x: number, y: number, w: number, h: number): Shape =>
	(u, v) =>
		u >= x && u < x + w && v >= y && v < y + h
/** Segmento spesso `w`. */
const line =
	(w: number, x1: number, y1: number, x2: number, y2: number): Shape =>
	(u, v) => {
		const [dx, dy] = [x2 - x1, y2 - y1]
		const t = Math.max(0, Math.min(1, ((u - x1) * dx + (v - y1) * dy) / (dx * dx + dy * dy)))
		return Math.hypot(u - x1 - dx * t, v - y1 - dy * t) <= w / 2
	}
const polygon =
	(...points: [number, number][]): Shape =>
	(u, v) => {
		let inside = false
		points.forEach(([x1, y1], i) => {
			const [x2, y2] = points[(i + 1) % points.length]
			if (y1 > v !== y2 > v && u < ((x2 - x1) * (v - y1)) / (y2 - y1) + x1) inside = !inside
		})
		return inside
	}
const any =
	(...shapes: Shape[]): Shape =>
	(u, v) =>
		shapes.some(shape => shape(u, v))
const cut =
	(shape: Shape, ...holes: Shape[]): Shape =>
	(u, v) =>
		shape(u, v) && !holes.some(hole => hole(u, v))

// --- Colori ---

const PAPER = 0xf3dfae
const PAPER_SHADE = 0xd9bd82
const RED = 0xd1452f
const WOOD = 0xa9713d
const DARK_WOOD = 0x6e4425
const STEEL = 0x9fb0ba
const DARK_STEEL = 0x55656f
const GOLD = 0xf0b72f
const DARK_GOLD = 0xb87a16
const SAIL = 0xf7efdb
const GREEN = 0x5fa541
const DARK_GREEN = 0x3c7430
const BLUE = 0x3f94c4
const DEEP_BLUE = 0x27698f
const INK = 0x33241a
const STONE = 0xd8cdb8

class Model {
	/** Per le superfici oblique: la stessa luce sui due lati, altrimenti si vedono strisce. */
	matte = false
	readonly cells = new Int32Array(GRID ** 3).fill(-1)

	fill(color: number, inside: (x: number, y: number, z: number) => boolean) {
		for (let z = 0; z < GRID; z++)
			for (let y = 0; y < GRID; y++)
				for (let x = 0; x < GRID; x++)
					if (inside(x + 0.5, y + 0.5, z + 0.5)) this.cells[(z * GRID + y) * GRID + x] = color
		return this
	}
	box(color: number, x: number, y: number, z: number, w: number, d: number, h: number) {
		return this.fill(
			color,
			(a, b, c) => a >= x && a < x + w && b >= y && b < y + d && c >= z && c < z + h,
		)
	}
	/** Una sagoma in piedi, spessa `depth`, rivolta a sinistra verso chi guarda. */
	plate(color: number, shape: Shape, y = 8, depth = 4) {
		return this.fill(color, (a, b, c) => b >= y && b < y + depth && shape(a, c))
	}
	/** Un decoro sulla faccia di una sagoma. */
	paint(color: number, shape: Shape, y = 11) {
		return this.plate(color, shape, y, 1)
	}
	/** Una sagoma sdraiata a terra. */
	slab(color: number, shape: Shape, z = 0, height = 2) {
		return this.fill(color, (a, b, c) => c >= z && c < z + height && shape(a, b))
	}
}

const arrow = any(polygon([0, 16.5], [9, 24], [9, 9]), rect(8, 14.5, 9, 4), cut(disc(16, 10.5, 8), disc(16, 10.5, 4), rect(0, 0, 16, 24)), rect(8, 2.5, 9, 4))
const star = polygon(
	...Array.from({ length: 10 }, (_, i): [number, number] => {
		const angle = Math.PI / 2 + (i * Math.PI) / 5
		const r = i % 2 ? 5.4 : 12
		return [12 + r * Math.cos(angle), 11 + r * Math.sin(angle)]
	}),
)
const heart = any(disc(6.8, 15.5, 5.6), disc(17.2, 15.5, 5.6), polygon([1.6, 13.2], [22.4, 13.2], [12, 1]), rect(8, 11, 8, 5))
const gear = cut(
	any(
		disc(12, 12, 8),
		...[0, 1, 2].map(i => {
			const [x, y] = [12.4 * Math.cos((i * Math.PI) / 3), 12.4 * Math.sin((i * Math.PI) / 3)]
			return line(4.4, 12 - x * 0.85, 12 - y * 0.85, 12 + x * 0.85, 12 + y * 0.85)
		}),
	),
	disc(12, 12, 4.4),
)
const shield = polygon([12, 24], [22, 20.5], [22, 11], [18, 4.5], [12, 0], [6, 4.5], [2, 11], [2, 20.5])
const smallShield = polygon([12, 21.4], [19.8, 18.6], [19.8, 11.6], [16.6, 6.3], [12, 2.8], [7.4, 6.3], [4.2, 11.6], [4.2, 18.6])

/** La carta sta in piedi piegata a fisarmonica: tre ante, una indietro, una avanti e una indietro. */
/** Lo scafo comune a tutte le icone di navi. */
const hull = (m: Model) =>
	m.fill(WOOD, (x, y, z) => z < 6 && Math.abs(y - 12) < Math.min(3.6, (24 - x) * 0.8) && x > 3 - z * 0.5)
		.fill(DARK_WOOD, (x, y, z) => z >= 4.9 && z < 6 && Math.abs(y - 12) < Math.min(2.4, (22 - x) * 0.6) && x > 2)
		.box(WOOD, 0, 9, 6, 5, 7, 2)
		.box(DARK_WOOD, 11, 11, 6, 2, 2, 18)

const speaker = (m: Model) =>
	m.plate(STEEL, any(rect(1.5, 8.5, 5, 7), (u, v) => u >= 6 && u < 12.5 && Math.abs(v - 12) < 3.4 + (u - 6) * 0.95), 8, 5)
/** Un arco di suono davanti all'altoparlante. */
const wave = (radius: number): Shape => (u, v) => Math.abs(Math.hypot(u - 12, v - 12) - radius) < 1.3 && u - 12 > Math.abs(v - 12) * 0.9

const fold = (x: number) => (x < 8 ? 12 - x * 0.6 : x < 16 ? 7.2 + (x - 8) * 0.6 : 12 - (x - 16) * 0.6)

const MODELS = {
	map: m => {
		m.matte = true
		const mark = (color: number, shape: Shape) =>
			m.fill(color, (x, y, z) => shape(x, z) && Math.abs(y - fold(x)) < 1)
		mark(PAPER, rect(0, 1, 24, 22))
		mark(PAPER_SHADE, rect(8, 1, 8, 22))
		mark(GREEN, any(disc(4, 17, 2.6), disc(3.4, 14.6, 2)))
		mark(DARK_WOOD, any(rect(2, 8, 2, 2), rect(5, 5, 2, 2), rect(9, 5, 3, 2), rect(13, 8, 3, 2), rect(17, 10, 2, 2)))
		mark(RED, any(line(2, 18, 13, 22.5, 19), line(2, 22.5, 13, 18, 19)))
	},
	sound: m => speaker(m).plate(GOLD, any(wave(6.5), wave(10.5)), 9, 4),
	mute: m => speaker(m).plate(RED, any(line(3, 14.5, 8, 21.5, 16), line(3, 14.5, 16, 21.5, 8)), 9, 4),
	search: m =>
		m.plate(DARK_WOOD, line(4.4, 13, 11, 21, 3), 8, 3).plate(STEEL, cut(disc(9.5, 14.5, 8), disc(9.5, 14.5, 5.2)), 8, 3).plate(SAIL, disc(9.5, 14.5, 5.2), 9, 1),
	flow: m =>
		m
			.plate(GREEN, rect(0, 14, 8, 8), 8, 3)
			.plate(GOLD, rect(16, 14, 8, 8), 8, 3)
			.plate(RED, rect(8, 1, 8, 8), 8, 3)
			.plate(DARK_WOOD, any(rect(8, 17, 8, 2.4), line(2, 4, 14, 8, 6), line(2, 20, 14, 16, 6)), 9, 1),
	center: m =>
		m.plate(RED, any(cut(any(disc(12, 12, 9.5), rect(10.4, 0, 3.2, 24), rect(0, 10.4, 24, 3.2)), disc(12, 12, 6.6)), disc(12, 12, 2.8)), 8, 2),
	port: m =>
		m.plate(
			STEEL,
			any(
				cut(disc(12, 20.5, 3.5), disc(12, 20.5, 1.4)), rect(10.4, 1, 3.2, 17), rect(6, 13, 12, 3),
				line(3.4, 2.5, 8, 5.5, 3.6), line(3.4, 5.5, 3.6, 12, 1.8), line(3.4, 12, 1.8, 18.5, 3.6), line(3.4, 18.5, 3.6, 21.5, 8),
				polygon([0, 6.5], [2, 12], [6.5, 7.5]), polygon([24, 6.5], [22, 12], [17.5, 7.5]),
			),
			8,
			2,
		),
	ship: m =>
		hull(m)
			.plate(SAIL, any(rect(4, 9, 16, 7), rect(6, 17, 12, 5)), 13, 1)
			.plate(RED, any(rect(10, 9, 4, 7), rect(10, 17, 4, 5)), 13, 1),
	ward: m =>
		hull(m)
			.plate(SAIL, any(rect(3, 8, 18, 8), rect(5, 17, 14, 5)), 13, 1)
			.plate(BLUE, any(rect(3, 11, 18, 3), rect(5, 18, 14, 2)), 13, 1)
			.box(BLUE, 5, 7, 2, 3, 1, 3)
			.box(BLUE, 11, 7, 2, 3, 1, 3)
			.box(BLUE, 17, 8, 2, 3, 1, 3),
	bomb: m =>
		hull(m)
			.plate(SAIL, rect(3, 13, 12, 8), 13, 1)
			.plate(INK, rect(3, 16, 12, 2), 13, 1)
			.fill(INK, (x, y, z) => Math.hypot(x - 18.5, y - 12, z - 9.5) < 4.4)
			.box(GOLD, 17, 11, 13, 3, 3, 2),
	settings: m => m.plate(STEEL, gear, 8, 3).paint(DARK_STEEL, cut(disc(12, 12, 6), disc(12, 12, 4.4)), 10),
	bench: m =>
		m.plate(0xcfe6ea, any(rect(9, 13, 6, 10), polygon([9, 15], [15, 15], [22, 3], [20, 0], [4, 0], [2, 3])), 7, 5)
			.paint(0x4fbf6a, polygon([6.8, 9.5], [17.2, 9.5], [20.6, 3], [19.4, 1.4], [4.6, 1.4], [3.4, 3]))
			.paint(0xd6f7c8, any(disc(9, 5, 1.6), disc(14, 7, 1.2), disc(15, 3, 1)))
			.paint(DARK_WOOD, rect(8, 21, 8, 3)),
	close: m => m.plate(RED, any(line(5, 4, 4, 20, 20), line(5, 20, 4, 4, 20))),
	food: m =>
		m.plate(0xd79a4e, disc(12, 12, 11), 7, 5)
			.paint(0xecb868, disc(12, 12, 9))
			.paint(DARK_WOOD, any(disc(8, 15, 1.5), disc(14, 17, 1.5), disc(12, 11, 1.5), disc(17, 11, 1.5), disc(7, 8, 1.5), disc(14, 5.5, 1.5))),
	water: m =>
		m.plate(BLUE, any(disc(12, 8.4, 8), polygon([12, 24], [19.2, 11.6], [4.8, 11.6])), 7, 5)
			.paint(0xc7ecfb, any(line(2, 7, 9, 8, 5.4), line(2, 8, 5.4, 11, 3.6))),
	rum: m => {
		const tube = (color: number, r: number, from: number, to: number) =>
			m.fill(color, (x, y, z) => z >= from && z < to && Math.hypot(x - 12, y - 12) < r)
		tube(0x7a3b1d, 7, 0, 14)
		tube(0x7a3b1d, 5.2, 14, 16)
		tube(0x7a3b1d, 2.8, 16, 21)
		tube(0xd9b27c, 2.4, 21, 24)
		tube(PAPER, 7.1, 4, 11)
		m.fill(RED, (x, y, z) => z >= 6 && z < 9 && Math.hypot(x - 12, y - 12) >= 6 && Math.hypot(x - 12, y - 12) < 7.1)
	},
	mood: m =>
		m.plate(GOLD, disc(12, 12, 11), 7, 5)
			.paint(INK, any(rect(7, 13, 3, 4), rect(14, 13, 3, 4), line(2.2, 6, 9, 9, 6), line(2.2, 9, 6, 15, 6), line(2.2, 15, 6, 18, 9))),
	gold: m =>
		m.plate(GOLD, disc(12, 12, 11), 7, 5)
			.paint(DARK_GOLD, cut(disc(12, 12, 9), disc(12, 12, 7.2)))
			.paint(DARK_GOLD, rect(10.5, 7.5, 3, 9)),
	life: m => m.plate(RED, heart, 7, 5).paint(0xf6a08f, any(line(2.4, 5, 15, 6, 18), line(2.4, 6, 18, 8, 18.6))),
	attack: m => {
		const sword = (flip: (u: number) => number, y: number) => {
			const turned = (shape: Shape): Shape => (u, v) => shape(flip(u), v)
			m.plate(STEEL, turned(line(3.4, 21.5, 22, 8, 8)), y, 3)
			m.plate(GOLD, turned(line(2.8, 3, 11, 11, 3)), y, 3)
			m.plate(DARK_WOOD, turned(line(3.2, 6, 6, 2, 2)), y, 3)
		}
		sword(u => 24 - u, 7)
		sword(u => u, 10)
	},
	hold: m => {
		m.box(WOOD, 2, 2, 0, 20, 20, 18)
		const edge = (v: number, from: number, to: number) => v < from + 2.5 || v > to - 2.5
		m.fill(DARK_WOOD, (x, y, z) => {
			if (x < 2 || x > 22 || y < 2 || y > 22 || z > 18) return false
			const edges = Number(edge(x, 2, 22)) + Number(edge(y, 2, 22)) + Number(edge(z, 0, 18))
			return edges > 1 || (y > 21 && line(2.6, 2, 0, 22, 18)(x, z)) || (x > 21 && line(2.6, 2, 0, 22, 18)(y, z))
		})
	},
	retreat: m => m.plate(GOLD, arrow, 8, 3),
	shop: m => {
		m.box(STONE, 3, 3, 0, 18, 16, 13)
			.box(DARK_WOOD, 12, 18, 0, 6, 1, 9)
			.box(BLUE, 5, 18, 4, 5, 1, 5)
			.box(BLUE, 20, 7, 4, 1, 8, 5)
		const awning = (x: number, y: number, z: number) => z >= 11 && y > 1 && x > 1 && Math.max(x, y) < 23 - (z - 11) * 0.8 && z < 19
		m.fill(SAIL, awning).fill(RED, (x, y, z) => awning(x, y, z) && Math.floor((x > y ? y : x) / 3) % 2 === 0)
	},
	land: m =>
		m.slab(0xe6cd8b, disc(12, 12, 9), 0, 2)
			.slab(GREEN, disc(11, 11, 6), 2, 1)
			.box(DARK_WOOD, 6, 11, 2, 2, 2, 22)
			.plate(RED, polygon([8, 23], [23, 20], [19, 16.5], [23, 12], [8, 12]), 11, 2),
	repair: m =>
		m.plate(WOOD, line(4.2, 12, 1.5, 12, 16), 8, 4)
			.plate(STEEL, polygon([2, 14], [2, 23], [15, 23], [23, 18], [23, 15.5], [15, 15], [15, 14]), 6, 8)
			.plate(DARK_STEEL, rect(2, 14, 3, 9), 6, 8),
	hull: m => m.plate(STEEL, shield, 7, 5).paint(BLUE, smallShield).paint(SAIL, any(rect(10.6, 2, 2.8, 20), rect(4, 12, 16, 2.8))),
	guns: m => {
		const barrel = (color: number, r: number, from: number, to: number) =>
			m.fill(color, (x, y, z) => y >= from && y < to && Math.hypot(x - 12, z - 12 - (y - 12) * 0.25) < r)
		m.box(WOOD, 7, 3, 3, 10, 12, 5)
		barrel(DARK_STEEL, 5, 1, 19)
		barrel(STEEL, 5.8, 19, 23)
		barrel(INK, 3, 21, 24)
		m.fill(DARK_WOOD, (x, y, z) => x >= 17 && x < 20 && Math.hypot(y - 9, z - 5) < 5)
		m.fill(GOLD, (x, y, z) => x >= 19 && x < 20 && Math.hypot(y - 9, z - 5) < 1.8)
	},
	sails: m => {
		m.box(DARK_WOOD, 11, 8, 0, 2, 2, 24).plate(WOOD, any(rect(1, 20, 22, 2), rect(1, 4, 22, 2)), 8, 2)
		m.fill(SAIL, (x, y, z) => z > 5 && z < 21 && x > 2 && x < 22 && Math.abs(y - 10 - 4 * Math.sin(((z - 5) / 16) * Math.PI)) < 1)
		m.fill(RED, (x, y, z) => z > 11 && z < 15 && x > 2 && x < 22 && y > 12.5 && y < 15)
	},
	clock: m =>
		m.plate(DARK_WOOD, disc(12, 12, 11), 7, 5)
			.paint(SAIL, disc(12, 12, 8.8))
			.paint(INK, any(rect(10.8, 11, 2.6, 7.5), rect(10.8, 10.4, 7, 2.6))),
	range: m =>
		m.slab(RED, disc(12, 12, 12), 0, 3)
			.slab(SAIL, disc(12, 12, 9), 2, 1)
			.slab(RED, disc(12, 12, 6), 2, 1)
			.slab(SAIL, disc(12, 12, 3), 2, 1)
			.box(DARK_WOOD, 11, 11, 3, 2, 2, 13)
			.box(BLUE, 11, 9, 12, 2, 6, 5),
	star: m => m.plate(GOLD, star, 7, 5),
	check: m => m.plate(GREEN, any(line(5.4, 3.5, 11, 9, 5), line(5.4, 9, 5, 20.5, 19))),
	undo: m => m.plate(STEEL, arrow, 8, 3),
	auto: m =>
		m.box(STEEL, 3, 5, 2, 18, 13, 15)
			.box(DARK_STEEL, 11, 10, 17, 2, 2, 4)
			.box(RED, 10, 9, 20, 4, 4, 3)
			.box(INK, 6, 17, 9, 4, 1, 4)
			.box(INK, 14, 17, 9, 4, 1, 4)
			.box(INK, 7, 17, 5, 10, 1, 2)
			.box(DARK_STEEL, 21, 9, 7, 2, 5, 5),
	cane: m => {
		for (const [x, y, height] of [[6, 14, 21], [12, 9, 24], [17, 16, 18]]) {
			m.fill(GREEN, (a, b, c) => c < height && Math.hypot(a - x, b - y) < 2.4)
			m.fill(0xd6dc8a, (a, b, c) => c < height && c % 6 > 4.8 && Math.hypot(a - x, b - y) < 2.4)
			m.fill(DARK_GREEN, (a, b, c) => Math.abs(b - y) < 1 && Math.abs(a - x) < 7 && Math.abs(c - height + 2 + Math.abs(a - x) * 0.7) < 1)
		}
	},
	wood: m => {
		for (const [x, z] of [[4, 0], [12.5, 0], [8.2, 7.4]]) {
			m.fill(WOOD, (a, b, c) => b < 21 && Math.hypot(a - x - 3.6, c - z - 3.8) < 3.9)
			m.fill(0xe3bd82, (a, b, c) => b >= 21 && b < 22 && Math.hypot(a - x - 3.6, c - z - 3.8) < 3.9)
			m.fill(DARK_WOOD, (a, b, c) => b >= 21 && b < 22 && Math.abs(Math.hypot(a - x - 3.6, c - z - 3.8) - 2) < 0.6)
		}
	},
	iron: m => {
		// Tre lingotti accatastati.
		for (const [x, y, z] of [[1, 3, 0], [12, 3, 0], [6.5, 3, 7]])
			m.fill(STEEL, (a, b, c) => {
				const slope = (c - z) * 0.28
				return c >= z && c < z + 7 && a > x + slope && a < x + 10 - slope && b > y + slope && b < y + 19 - slope
			})
	},
	grain: m => {
		// Un covone legato a metà.
		m.fill(0xe0b440, (x, y, z) => Math.hypot(x - 12, y - 12) < 4 + Math.abs(z - 10) * (z > 10 ? 0.55 : 0.35) && z < 20)
		m.fill(0xb98a2c, (x, y, z) => z < 14 && (x * 3 + y * 5) % 7 < 2 && Math.hypot(x - 12, y - 12) < 4 + Math.abs(z - 10) * (z > 10 ? 0.55 : 0.35))
		m.fill(0xf6d978, (x, y, z) => z >= 17 && z < 23 && (x + y * 2) % 5 < 2 && Math.hypot(x - 12, y - 12) < 9)
		m.fill(RED, (x, y, z) => z >= 9 && z < 12 && Math.hypot(x - 12, y - 12) < 5.2)
	},
	flour: m => {
		const sack = (z: number) => (z < 15 ? 8.6 - Math.abs(z - 7) * 0.16 : z < 18 ? 4 : 6)
		m.fill(0xe9dcc0, (x, y, z) => z < 21 && Math.hypot(x - 12, y - 12) < sack(z))
		m.fill(DARK_WOOD, (x, y, z) => z >= 15 && z < 17 && Math.hypot(x - 12, y - 12) < 4.6)
		m.fill(0xd9a83c, (x, y, z) => z >= 4 && z < 12 && x > y && x > 12 && Math.abs(y - 12) < 3.2 - Math.abs(z - 8) * 0.5 && Math.hypot(x - 12, y - 12) < 9)
	},
	biscuit: m => {
		for (const [z, shift] of [[0, 0], [6, 2], [12, 0]]) {
			m.box(0xd99c50, 3 + shift, 3, z, 17, 17, 4)
			m.fill(0xf0c47e, (x, y, c) => c === z + 4 && x >= 3 + shift && x < 20 + shift && y >= 3 && y < 20)
			m.fill(DARK_WOOD, (x, y, c) => c === z + 4 && (x - shift) % 5 === 1 && y % 5 === 1 && x > 4 + shift && x < 20 + shift && y > 4 && y < 20)
		}
	},
	plank: m => {
		for (const [z, turned] of [[0, 0], [5, 1], [10, 0], [15, 1]])
			for (const at of [2, 9, 16])
				if (turned) m.box(at === 9 ? 0xc9955a : 0xdcae72, 1, at, z, 22, 6, 4)
				else m.box(at === 9 ? 0xc9955a : 0xdcae72, at, 1, z, 6, 22, 4)
	},
	ingot: m => {
		for (const [x, y, z] of [[1, 3, 0], [12, 3, 0], [6.5, 3, 7]])
			m.fill(0xdfe6ea, (a, b, c) => {
				const slope = (c - z) * 0.28
				return c >= z && c < z + 7 && a > x + slope && a < x + 10 - slope && b > y + slope && b < y + 19 - slope
			})
	},
	cannon: m => {
		// Due canne di ghisa appena fuse, legate su un pallet.
		m.box(WOOD, 2, 2, 0, 20, 3, 3).box(WOOD, 2, 18, 0, 20, 3, 3)
		for (const x of [7, 17]) {
			m.fill(0x4a4f58, (a, b, c) => b < 23 && Math.hypot(a - x, c - 7.5) < (b < 4 ? 4.8 : b > 19 ? 4.6 : 3.9))
			m.fill(INK, (a, b, c) => b >= 22 && b < 24 && Math.hypot(a - x, c - 7.5) < 2.4)
		}
		m.fill(0x4a4f58, (a, b, c) => b < 23 && Math.hypot(a - 12, c - 15) < (b < 4 ? 4.8 : b > 19 ? 4.6 : 3.9)).fill(INK, (a, b, c) => b >= 22 && b < 24 && Math.hypot(a - 12, c - 15) < 2.4)
	},
	ball: m => {
		// Una piramide di palle di ghisa.
		for (const [x, y, z] of [[7, 7, 5], [17, 7, 5], [7, 17, 5], [17, 17, 5], [12, 12, 13]])
			m.fill(0x4a4f58, (a, b, c) => Math.hypot(a - x, b - y, c - z) < 5.6).fill(0x8d97a3, (a, b, c) => Math.hypot(a - x, b - y, c - z) < 5.6 && Math.hypot(a - x - 2, b - y - 2, c - z - 3.4) < 2.4)
	},
	bound: m => {
		// Ferro e legno legati stretti con la canapa.
		m.fill(STEEL, (x, y, z) => Math.hypot(x - 12, y - 12, z - 11.5) < 11.4)
		m.fill(WOOD, (x, y, z) => Math.hypot(x - 12, y - 12, z - 11.5) < 11.4 && (Math.floor(x / 5) + Math.floor(z / 6)) % 2 === 0)
		m.fill(0xe3cf9a, (x, y, z) => Math.hypot(x - 12, y - 12, z - 11.5) < 11.9 && (Math.abs(z - 11.5) < 1.6 || Math.abs(x - 12) < 1.6 || Math.abs(y - 12) < 1.6))
	},
	scrap: m => {
		// Un mucchietto di schegge, chiodi e pezzi di ferro.
		m.box(DARK_WOOD, 1, 9, 0, 21, 6, 5).box(WOOD, 8, 1, 3, 6, 21, 5).box(0xdcae72, 3, 4, 8, 16, 5, 4)
		m.fill(STEEL, (x, y, z) => Math.hypot(x - 15.5, y - 15.5, z - 9) < 6.2)
		m.fill(DARK_STEEL, (x, y, z) => z >= 11 && z < 19 && Math.hypot(x - 8, y - 9) < 2.6 - (z > 16 ? 0 : 0.8))
		m.box(DARK_STEEL, 5, 6, 18, 6, 6, 3)
	},
	ration: m => {
		// Una cassetta aperta con gallette e una bottiglia di rum.
		m.box(WOOD, 2, 2, 0, 20, 20, 10).box(DARK_WOOD, 4, 4, 8, 16, 16, 3)
		m.box(0xe5b165, 5, 5, 9, 6, 14, 5).box(0xf0c47e, 6, 6, 14, 4, 12, 1)
		m.fill(0x7a3b1d, (x, y, z) => z >= 8 && z < 16 && Math.hypot(x - 16, y - 12) < 3.6)
		m.fill(0x7a3b1d, (x, y, z) => z >= 16 && z < 21 && Math.hypot(x - 16, y - 12) < 1.6).fill(0xd9b27c, (x, y, z) => z >= 21 && z < 23 && Math.hypot(x - 16, y - 12) < 1.6)
		m.fill(RED, (x, y, z) => z >= 3 && z < 7 && (x === 21 || y === 21) && x > 1 && y > 1)
	},
	armour: m => {
		m.plate(0x2f8f6a, shield, 7, 5)
		for (let row = 0; row < 5; row++)
			for (let i = 0; i < 4; i++) m.paint(row % 2 ? 0x8fd06a : 0x54b887, cut(disc(4.5 + i * 5 + (row % 2) * 2.5, 5 + row * 4, 2.4), (u, v) => !smallShield(u, v)))
	},
	cotton: m => {
		m.fill(DARK_WOOD, (x, y, z) => z < 9 && Math.hypot(x - 12, y - 12) < 1.6 + (z > 5 ? (z - 5) * 1.6 : 0))
		for (const [x, y, z] of [[7, 12, 13], [16, 9, 13], [14, 17, 13], [12, 12, 18]]) m.fill(0xfaf7ee, (a, b, c) => Math.hypot(a - x, b - y, c - z) < 5.4)
	},
	cloth: m => {
		// Una pezza arrotolata, con il lembo che scende.
		m.fill(0xf0e4c6, (x, y, z) => x >= 1 && x < 23 && Math.hypot(y - 10, z - 8) < 7.6)
		m.fill(0xc9b88f, (x, y, z) => (x < 2 || x > 21) && Math.hypot(y - 10, z - 8) < 3)
		m.box(0xe2d3ae, 3, 16, 0, 18, 7, 2).box(0x3f8f6b, 3, 20, 0, 18, 1, 3)
	},
	nugget: m => {
		for (const [x, y, z, r2] of [[8, 9, 5, 7], [17, 14, 4, 5.5], [11, 18, 4, 5], [12, 11, 12, 5.5]])
			m.fill(0x8d8471, (a, b, c) => Math.hypot(a - x, b - y, c - z) < r2 && (a * 3 + b * 5 + c * 7) % 11 < 4).fill(0xf0b52e, (a, b, c) => Math.hypot(a - x, b - y, c - z) < r2 && (a * 3 + b * 5 + c * 7) % 11 >= 4)
	},
	bullion: m => {
		for (const [x, y, z] of [[1, 3, 0], [12, 3, 0], [6.5, 3, 7]])
			m.fill(0xffc933, (a, b, c) => {
				const slope = (c - z) * 0.28
				return c >= z && c < z + 7 && a > x + slope && a < x + 10 - slope && b > y + slope && b < y + 19 - slope
			})
	},
	jewel: m => {
		m.fill(0xffc933, (x, y, z) => z < 7 && Math.hypot(x - 12, y - 12) < 9.5 && Math.hypot(x - 12, y - 12) > 6.4)
		m.fill(0xd2335c, (x, y, z) => z >= 5 && z < 21 && Math.abs(x - 12) + Math.abs(y - 12) < (z < 13 ? (z - 4) * 1.15 : z < 16 ? 10.4 : (22 - z) * 1.7))
	},
	moon: m => {
		m.fill(0xdfe9ff, (x, y, z) => Math.hypot(x - 12, y - 12, z - 12) < 9.5).fill(0xb4c6f2, (x, y, z) => Math.hypot(x - 12, y - 12, z - 12) < 9.6 && (x + y * 2 + z * 3) % 13 < 3)
		m.fill(0x5d6a94, (x, y, z) => z < 4 && Math.hypot(x - 12, y - 12) < 8)
	},
	salt: m => {
		for (const [x, y, w, h] of [[4, 5, 8, 17], [12, 10, 9, 12], [5, 14, 7, 9]]) m.box(0xf3a9b4, x, y, 0, w, w, h).box(0xffd3d8, x + 1, y + 1, h, w - 2, w - 2, 2)
	},
	bone: m => {
		m.fill(0xf0e8d2, (x, y, z) => x > 5 && x < 19 && Math.hypot(y - 12, z - 7) < 3.6)
		for (const x of [4, 20]) for (const y of [8, 16]) m.fill(0xfaf4e2, (a, b, c) => Math.hypot(a - x, b - y, c - 7) < 4.8)
	},
	crown: m => {
		m.fill(0xffc933, (x, y, z) => {
			const far = Math.hypot(x - 12, y - 12)
			return far < 10.5 && far > 7.6 && (z < 9 || z < 9 + 8 * Math.max(0, Math.cos(Math.atan2(x - 12, y - 12) * 6)))
		})
		m.fill(0xc8323a, (x, y, z) => z >= 3 && z < 6 && Math.hypot(x - 12, y - 12) > 9.6 && Math.hypot(x - 12, y - 12) < 10.6)
	},
	lock: m =>
		m.plate(DARK_STEEL, cut(any(disc(12, 15.5, 7), rect(5, 10, 14, 6)), any(disc(12, 15.5, 3.8), rect(8.2, 8, 7.6, 8))), 5, 4)
			.plate(GOLD, rect(2.5, 0, 19, 13), 4, 7)
			.paint(INK, any(disc(12, 8, 2.4), rect(10.9, 3, 2.2, 5))),
	sea: m => {
		m.slab(DEEP_BLUE, rect(0, 0, 24, 24), 0, 3)
		m.fill(BLUE, (x, y, z) => z >= 3 && z < 7 + Math.sin(x * 0.55 + y * 0.3) * 3)
		m.fill(SAIL, (x, y, z) => z >= 7 && z < 7 + Math.sin(x * 0.55 + y * 0.3) * 3 && Math.sin(x * 0.55 + y * 0.3) > 0.72)
	},
	claw: m => {
		m.matte = true
		m.plate(0xd6553a, any(line(7, 3, 2, 10, 8), cut(disc(14, 14, 9.6), polygon([13, 14], [26, 11], [22, 26])))).plate(0xf6e3cf, any(disc(20.6, 10.6, 1.2), disc(15.6, 21, 1.2)), 7, 6)
	},
	tooth: m => {
		m.matte = true
		m.plate(0xf1ead8, polygon([3, 23], [21, 23], [16, 10], [18, 0], [8, 7])).plate(0xb9a98a, rect(2, 19, 20, 5), 7, 6)
	},
	ink: m => {
		m.fill(0x5a2a68, (x, y, z) => z < 17 && Math.hypot(x - 12, y - 12) < (z < 13 ? 10 : 10 - (z - 13) * 1.2))
		m.fill(0x2c1733, (x, y, z) => Math.hypot(x - 12, y - 12) < 5 && z >= 16 && z < 20).fill(WOOD, (x, y, z) => Math.hypot(x - 12, y - 12) < 4 && z >= 20)
	},
	glow: m => {
		m.fill(0x67d8e6, (x, y, z) => ((x - 12) / 11) ** 2 + ((y - 12) / 11) ** 2 + ((z - 8) / 15) ** 2 < 1 && z >= 8)
		m.fill(0xf49ad2, (x, y, z) => z < 9 && Math.hypot(x - 12, y - 12) < 10.5 && Math.hypot(x - 12, y - 12) > 6 && Math.sin(Math.atan2(x - 12, y - 12) * 7) > 0.1)
	},
	lamp: m => {
		m.fill(0x5d4f78, (x, y, z) => Math.hypot(x - 12, y - 12) < 3 + z * 0.3 && z < 9)
		m.fill(0xfff0a0, (x, y, z) => Math.hypot(x - 12, y - 12, z - 15) < 9)
	},
	scale: m => {
		m.matte = true
		m.plate(0x2f8f6a, any(cut(disc(12, 13, 11.5), rect(0, 13, 24, 12)), polygon([0.5, 13], [23.5, 13], [12, 25]))).paint(0x8fd06a, any(line(2, 12, 5, 12, 21), line(2, 6, 8, 9, 17), line(2, 18, 8, 15, 17)))
	},
	heart: m => {
		m.matte = true
		m.plate(0xc92f24, heart, 6, 9).plate(0xffa64a, any(line(2, 8, 17, 13, 9), line(2, 13, 9, 12, 4), line(2, 17, 17, 13, 9)), 14, 2)
	},
	tower: m =>
		m.fill(STONE, (x, y, z) => Math.hypot(x - 12, y - 12) < (z < 3 ? 10 : 8) && z < 16)
			.fill(0xb5a88f, (x, y, z) => Math.hypot(x - 12, y - 12) < 10 && z >= 14 && z < 17)
			.fill(STONE, (x, y, z) => Math.hypot(x - 12, y - 12) < 10 && Math.hypot(x - 12, y - 12) > 7 && z >= 17 && z < 20.5 && Math.sin(Math.atan2(y - 12, x - 12) * 6) > 0)
			.box(INK, 9, 17, 7, 5, 6, 4)
			.box(DARK_WOOD, 11, 11, 16, 1, 1, 8)
			.box(GREEN, 12, 11, 19, 7, 1, 5),
	store: m =>
		m.box(RED, 3, 2, 0, 17, 20, 11)
			.fill(DARK_WOOD, (x, y, z) => y > 0 && y < 24 && z >= 10 && z < 22 - Math.abs(x - 11.5) * 1.05)
			.fill(RED, (x, y, z) => y > 2 && y < 23 && z >= 10 && z < 19.5 - Math.abs(x - 11.5) * 1.05)
			.box(SAIL, 7, 21, 0, 9, 1, 9)
			.box(DARK_WOOD, 8, 21, 0, 7, 1, 8)
			.plate(SAIL, line(1.6, 8, 0, 15, 8), 21, 1),
	route: m => {
		m.slab(BLUE, rect(0, 0, 24, 24), 0, 3).slab(DEEP_BLUE, rect(0, 0, 24, 24), 0, 1)
		m.slab(SAIL, any(rect(6, 16, 3, 3), rect(11, 17, 3, 3), rect(15, 13, 3, 3), rect(16, 8, 3, 3)), 2, 1)
		for (const [x, y] of [[5, 12], [14, 3]]) {
			m.slab(0xe6cd8b, disc(x, y, 3.6), 3, 1)
			m.fill(RED, (a, b, c) => c >= 4 && c < 15 && Math.hypot(a - x, b - y) < (c < 9 ? (c - 3) * 0.6 : Math.sqrt(Math.max(0, 14 - (c - 11) ** 2))))
		}
	},
	danger: m =>
		m.plate(INK, polygon([12, 24], [24, 1], [0, 1]), 7, 5)
			.paint(GOLD, polygon([12, 20.4], [21, 2.8], [3, 2.8]))
			.paint(INK, any(rect(10.6, 8, 2.8, 7), rect(10.6, 4, 2.8, 2.6))),
	plus: m => m.plate(GREEN, any(rect(9, 2, 6, 20), rect(2, 9, 20, 6))),
} satisfies Record<string, (m: Model) => unknown>

export type IconName = keyof typeof MODELS
export const ICON_NAMES = Object.keys(MODELS) as IconName[]

const OUTLINE = 0x33241a
/** Luce dall'alto: faccia superiore, sinistra e destra. */
const LIGHT = { top: 1.18, left: 0.98, right: 0.68 }

const shade = (color: number, light: number) =>
	[16, 8, 0].reduce((sum, bit) => sum | (Math.min(255, Math.round(((color >> bit) & 255) * light)) << bit), 0)

/** I colori dell'icona riga per riga, -1 dove è trasparente. */
export function drawIcon(name: IconName) {
	const model = new Model()
	MODELS[name](model)
	return drawSolid([GRID, GRID, GRID], (x, y, z) => model.cells[(z * GRID + y) * GRID + x], ICON_SIZE, model.matte)
}

/** Un solido di cubetti visto in isometria, ridotto a un quadrato di lato `size`. `at` dà il colore, o -1 dove è vuoto. */
export function drawSolid([w, d, h]: [number, number, number], at: (x: number, y: number, z: number) => number, size: number, matte = false) {
	// Dal cubetto più lontano al più vicino, così chi sta davanti copre.
	const wide = w + d + 2
	const tall = w + d + h + 4
	const canvas = new Int32Array(wide * tall).fill(-1)
	const box = { left: wide, right: 0, top: tall, bottom: 0 }
	const put = (x: number, y: number, color: number) => {
		canvas[y * wide + x] = color
		box.left = Math.min(box.left, x)
		box.right = Math.max(box.right, x)
		box.top = Math.min(box.top, y)
		box.bottom = Math.max(box.bottom, y)
	}
	for (let z = 0; z < h; z++)
		for (let y = 0; y < d; y++)
			for (let x = 0; x < w; x++) {
				const color = at(x, y, z)
				if (color < 0) continue
				const sx = d + x - y
				const sy = h + ((x + y) >> 1) - z
				put(sx - 1, sy, shade(color, LIGHT.top))
				put(sx, sy, shade(color, LIGHT.top))
				put(sx - 1, sy + 1, shade(color, LIGHT.left))
				put(sx, sy + 1, shade(color, matte ? LIGHT.left : LIGHT.right))
			}

	// Riduce al lato dell'icona, lasciando un quadretto per il contorno.
	const room = size - 2
	const scale = Math.max((box.right - box.left + 1) / room, (box.bottom - box.top + 1) / room)
	const [midX, midY] = [(box.left + box.right + 1) / 2, (box.top + box.bottom + 1) / 2]
	const icon = new Int32Array(size ** 2).fill(-1)
	const half = size / 2
	for (let y = 1; y <= room; y++)
		for (let x = 1; x <= room; x++) {
			const sx = Math.floor(midX + (x + 0.5 - half) * scale)
			const sy = Math.floor(midY + (y + 0.5 - half) * scale)
			if (sx >= 0 && sx < wide && sy >= 0 && sy < tall) icon[y * size + x] = canvas[sy * wide + sx]
		}
	const filled = icon.slice()
	for (let y = 0; y < size; y++)
		for (let x = 0; x < size; x++) {
			const near = (dx: number, dy: number) =>
				x + dx >= 0 && x + dx < size && y + dy >= 0 && y + dy < size &&
				filled[(y + dy) * size + x + dx] >= 0
			if (!near(0, 0) && (near(1, 0) || near(-1, 0) || near(0, 1) || near(0, -1))) icon[y * size + x] = OUTLINE
		}
	return icon
}
