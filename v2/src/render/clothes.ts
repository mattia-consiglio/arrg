import type { Builder, Paint, Rig, Ring, Row } from './builder'
import { FORE, HIP, HIPS, SHOULDER, SHOULDERS, UPPER } from './body'
import { SHIN, THIGH } from './gait'
import { mix, smooth, type P } from './sculpt'

/**
 * I vestiti di una persona di taglia 1. Ognuno è un pezzo solo di stoffa, disegnato su un corpo fermo con le gambe dritte e
 * le braccia un po' aperte; poi segue le ossa, e dove il corpo si piega la stoffa si piega con lui.
 */

/** Le ossa: a destra stanno una posizione dopo che a sinistra. Le `shoulder` portano la spalla dal petto al braccio, un quarto di giro alla volta: con una sola la manica si schiaccerebbe quando il braccio è alzato. `KNEE` e `HEM` tirano gonne e grembiuli. Da `wrist` in poi, per lato: avambraccio, mezzo polso, mano, mezzo gomito e braccio nudo. */
export const BONE = { chest: 0, shoulder: 1, arm: 7, pelvis: 9, thigh: 10, shin: 12, knee: 14, hem: 16, wrist: 18 } as const
/** Verso dove pende il braccio nel disegno, dal lato destro. */
export const ARM: P = [0.62, -0.7846, 0]
/** Altezza e profondità della gonna al ginocchio e all'orlo. */
export const DRAPE = { waist: 0.9, knee: { y: 0.45, z: 0.24 }, hem: { y: 0.17, z: 0.3 } }

const WHITE = 0xffffff
const SIDES = [-1, 1]
const flat = (color: Paint['color'] = WHITE): Paint => ({ skin: 'cloth', color })
const ring = (y: number, rx: number, rz: number, z = 0, light = 1): Ring => ({ y, rx, rz, z, light })
const side = (s: number) => (s > 0 ? 1 : 0)

/** In vita la stoffa resta nella cintura, e solo più su segue il petto. */
const waisted: Rig = ([, y]) => {
	const up = smooth(0.94, 1.14, y)
	return [[BONE.pelvis, 1 - up], [BONE.chest, up]]
}
/** Gonne e grembiuli: ogni metà segue la sua gamba, e in mezzo la stoffa resta tesa tra le due. */
const draped: Rig = ([x, y]) => {
	const right = smooth(-0.1, 0.1, x)
	const { waist, knee, hem } = DRAPE
	const [high, low] = y > knee.y ? [Math.min(1, (y - knee.y) / (waist - knee.y)), 0] : [0, Math.min(1.2, (knee.y - y) / (knee.y - hem.y))]
	const at = 1 - high - low
	return [[BONE.pelvis, high], ...[1 - right, right].flatMap((k, i): [number, number][] => (low ? [[BONE.knee + i, at * k], [BONE.hem + i, low * k]] : [[BONE.knee + i, at * k]]))]
}
/** Tra il petto e il braccio: `far` va da 0, cucito al busto, a 1, tutto braccio. */
const armed = (s: number, far: number): [number, number][] => {
	const step = Math.min(3, Math.floor(far * 4))
	const bone = (i: number) => (i ? BONE.shoulder + (i - 1) * 2 + side(s) : BONE.chest)
	return [[bone(step), step + 1 - far * 4], [bone(step + 1), far * 4 - step]]
}
const rigged = (rig: Rig, draw: (b: Builder) => void) => (b: Builder) => {
	b.rig = rig
	draw(b)
	b.rig = null
}

/** Una manica cucita al busto: il giromanica sta fermo sul petto, la spalla fa da ponte e il resto segue il braccio. */
function sleeve(b: Builder, s: number) {
	// Centro dell'anello, quanto guarda in giù, mezza altezza e mezza profondità, luce, quanto segue il braccio.
	const down = Math.atan2(-ARM[1], ARM[0])
	const along = (t: number): [number, number] => [SHOULDERS + ARM[0] * t, SHOULDER + ARM[1] * t]
	const rows: [[number, number], number, number, number, number, number][] = [
		[[0.118, 1.262], 0.16, 0.104, 0.094, 1, 0],
		[[0.152, 1.273], 0.34, 0.104, 0.1, 1, 0.12],
		[[0.183, 1.288], 0.5, 0.096, 0.096, 1, 0.34],
		[[0.204, 1.3], 0.72, 0.086, 0.09, 1, 0.6],
		...([[0.07, 0.074, 0.083, 1, 0.84], [0.125, 0.069, 0.077, 0.96, 1], [0.153, 0.064, 0.069, 0.84, 1], [0.175, 0.07, 0.074, 1, 1], [0.196, 0.061, 0.064, 0.8, 1], [0.206, 0.055, 0.057, 0.7, 1], [0.21, 0.063, 0.065, 1.02, 1], [0.237, 0.063, 0.065, 0.95, 1], [0.24, 0.05, 0.051, 0.6, 1]] as const).map(([t, ru, rv, light, far]): (typeof rows)[number] => [along(t), down, ru, rv, light, far]),
	]
	const N = 14
	b.fabric(
		rows.map(([[x, y], tilt, ru, rv, light, far], i): Row => ({
			light,
			rig: () => armed(s, far),
			points: Array.from({ length: N }, (_, j): P => {
				const a = (j / N) * Math.PI * 2
				const fold = i > 3 && i < 9 ? 1 + 0.035 * Math.cos(a * 4 + i * 1.3) : 1
				const [u, v] = [Math.cos(a) * ru * fold, Math.sin(a) * rv * fold * s]
				return [s * (x + Math.sin(tilt) * u), y + Math.cos(tilt) * u, v - 0.002]
			}),
		})),
		flat(),
	)
}

/** I calzoni: metà per gamba, cucite davanti e dietro. Sopra il cavallo ogni metà è mezzo ovale, sotto diventa una gamba. */
function trousers(b: Builder) {
	const [CROTCH, OUT, IN] = [0.755, 10, 5]
	const knee = HIP - THIGH
	// Altezza, mezza larghezza e profondità, quanto sta indietro, luce. Sotto il cavallo la larghezza è quella di una gamba.
	const rows: [number, number, number, number, number][] = [
		[0.95, 0.168, 0.128, -0.004, 0.85], [0.93, 0.178, 0.138, -0.004, 1], [0.885, 0.19, 0.15, -0.01, 1], [0.835, 0.198, 0.16, -0.014, 1], [0.79, 0.2, 0.158, -0.012, 0.96], [0.762, 0.199, 0.15, -0.008, 0.9],
		[0.735, 0.103, 0.134, -0.006, 0.85], [0.69, 0.106, 0.126, -0.002, 0.95], [0.63, 0.103, 0.118, 0, 1], [0.56, 0.099, 0.109, 0.002, 1], [0.51, 0.094, 0.102, 0.004, 0.94], [knee + 0.02, 0.093, 0.1, 0.008, 1], [knee - 0.02, 0.09, 0.097, 0.004, 0.86], [knee - 0.07, 0.094, 0.103, -0.006, 0.98], [knee - 0.14, 0.095, 0.107, -0.012, 1],
		[knee - 0.21, 0.097, 0.107, -0.01, 1], [knee - 0.25, 0.088, 0.098, -0.004, 0.76], [knee - 0.285, 0.1, 0.108, -0.002, 1.02], [knee - 0.315, 0.091, 0.1, 0.002, 0.7], [knee - 0.335, 0.1, 0.111, 0.004, 1.05], [knee - 0.366, 0.099, 0.11, 0.006, 0.85], [knee - 0.369, 0.084, 0.092, 0.004, 0.45],
	]
	for (const s of SIDES) {
		const rig: Rig = ([x, y]) => {
			// Lungo la cucitura la stoffa resta sul bacino; ai lati e più giù segue la coscia.
			const leg = smooth(0.9, 0.68, y) * mix(smooth(0, 0.08, Math.abs(x)), 1, smooth(CROTCH + 0.005, 0.67, y))
			const low = smooth(knee + 0.075, knee - 0.075, y)
			return [[BONE.pelvis, 1 - leg], [BONE.thigh + side(s), leg * (1 - low)], [BONE.shin + side(s), leg * low]]
		}
		const built = rows.map(([y, rx, rz, z, light], i): Row => {
			const whole = y > CROTCH
			const points = Array.from({ length: OUT + IN }, (_, j): P => {
				const [out, t] = [j <= OUT, j <= OUT ? j / OUT : (j - OUT) / IN]
				if (whole) return out ? [s * Math.sin(t * Math.PI) * rx, y, z + Math.cos(t * Math.PI) * rz] : [0, y, z - rz + 2 * rz * t]
				// Sulla gamba il davanti comincia dalla cucitura interna.
				const a = out ? -0.75 + t * (Math.PI + 1.5) : Math.PI + 0.75 + t * (Math.PI - 1.5)
				const crease = 1 + 0.03 * Math.cos(a * 5 + i * 0.9)
				const across = Math.sin(a) * rx * crease
				return [s * Math.max(0.004, HIPS + (across < 0 ? across * Math.min(1, 0.088 / rx) : across)), y, z + Math.cos(a) * rz * crease]
			})
			return { points: s > 0 ? points : points, light, edge: whole ? OUT : undefined }
		})
		b.rig = rig
		const up = built.reverse()
		// Dall'altro lato i punti girano al contrario.
		b.fabric(s > 0 ? up : up.map(row => mirrored(row, OUT)), flat())
	}
	// La patta e le tasche tagliate di sbieco.
	b.rig = ([x, y]) => [[BONE.pelvis, 1 - smooth(0.9, 0.7, y) * smooth(0, 0.08, Math.abs(x))], [BONE.thigh + side(x), smooth(0.9, 0.7, y) * smooth(0, 0.08, Math.abs(x))]]
	for (const s of SIDES) b.beam([s * 0.13, 0.9, 0.103], [s * 0.172, 0.835, 0.066], 0.012, 0.008, flat(0x8a8a8a))
	b.beam([0.012, 0.9, 0.144], [0.004, 0.8, 0.146], 0.01, 0.01, flat(0x9a9a9a))
	b.rig = null
}
/** La stessa fila percorsa nell'altro verso, con il bordo aperto ancora all'inizio. */
const mirrored = ({ points, edge, ...row }: Row, out: number): Row => ({ ...row, edge, points: [...points.slice(0, out + 1).reverse(), ...points.slice(out + 1).reverse()] })

/** Avambraccio, polso e palmo: un pezzo solo. L'origine è il polso, le dita vanno in giù. */
export function forearm(b: Builder, s: number) {
	b.loft(
		[ring(-0.094, 0.005, 0.03, 0, 0.9), ring(-0.091, 0.0105, 0.037), ring(-0.082, 0.014, 0.0415), ring(-0.07, 0.0152, 0.0425), ring(-0.05, 0.0165, 0.041), ring(-0.032, 0.018, 0.037), ring(-0.016, 0.0195, 0.032), ring(0, 0.0205, 0.029), ring(0.014, 0.021, 0.0285), ring(0.03, 0.0225, 0.029), ring(0.05, 0.026, 0.0315), ring(0.08, 0.031, 0.036), ring(0.15, 0.041, 0.042), ring(FORE - 0.055, 0.0425, 0.044), ring(FORE - 0.03, 0.042, 0.043), ring(FORE - 0.012, 0.041, 0.042), ring(FORE + 0.012, 0.041, 0.042), ring(FORE + 0.03, 0.042, 0.043), ring(FORE + 0.06, 0.043, 0.044), ring(FORE + 0.12, 0.042, 0.043, 0, 0.7)],
		12, { skin: 'flesh', color: WHITE }, { shape: ([x, y, z]) => {
			// Alla base del pollice il palmo è più pieno, e un po' anche dal lato del mignolo.
			const full = Math.exp(-(((y + 0.036) / 0.026) ** 2))
			const [thumb, little] = [smooth(0, 0.03, z) * full, smooth(0, -0.03, z) * full]
			// E verso le dita è piatto, con i bordi pieni.
			const flat = 1 + 0.35 * smooth(-0.03, -0.075, y) * Math.min(1, Math.abs(z) / 0.04)
			return [x * flat - s * (x * s < 0 ? 1 : 0.2) * (0.009 * thumb + 0.004 * little), y, z + 0.007 * thumb]
		} },
	)
}
/** Dal braccio, dentro la manica, al palmo: un pezzo solo di pelle, che al gomito e al polso si piega senza staccarsi. L'origine è il polso, le dita vanno in giù. */
function bareArm(b: Builder, s: number) {
	const bone = (i: number) => BONE.wrist + i * 2 + side(s)
	b.rig = ([, y]) => {
		if (y > 0.13) {
			const up = smooth(FORE - 0.045, FORE + 0.045, y) * 2
			return up < 1 ? [[bone(0), 1 - up], [bone(3), up]] : [[bone(3), 2 - up], [bone(4), up - 1]]
		}
		const far = smooth(0.05, -0.034, y) * 2
		return far < 1 ? [[bone(0), 1 - far], [bone(1), far]] : [[bone(1), 2 - far], [bone(2), far - 1]]
	}
	forearm(b, s)
	b.rig = null
}

/** Il busto di una donna: il seno tende la stoffa davanti, che tra i due lati resta un po' tesa e sotto ricade, e la vita è più stretta. */
const figure = ([x, y, z]: P): P => {
	const waist = 1 - 0.075 * Math.exp(-(((y - 1.07) / 0.055) ** 2))
	const up = y - 1.225
	const swell = Math.exp(-((up / (up > 0 ? 0.095 : 0.062)) ** 2)) * SIDES.reduce((sum, s) => sum + Math.exp(-(((x - s * 0.08) / 0.066) ** 2)), 0)
	return [x * waist, y, z * waist + 0.056 * swell * smooth(0.02, 0.1, z)]
}
/** Un busto da donna ha bisogno di più anelli e più lati, per essere tondo. */
const shaped = (woman: boolean, rings: Ring[], sides: number) => {
	if (!woman) return { rings, sides }
	const between = (a: Ring, b: Ring, k: number) => ring(mix(a.y, b.y, k), mix(a.rx, b.rx, k), mix(a.rz, b.rz, k), mix(a.z ?? 0, b.z ?? 0, k), mix(a.light ?? 1, b.light ?? 1, k))
	const fine = rings.flatMap((r, i) => {
		const next = rings[i + 1]
		if (!next || next.y < 1.1 || r.y > 1.33) return [r]
		const n = Math.max(1, Math.round((next.y - r.y) / 0.03))
		return Array.from({ length: n }, (_, k) => between(r, next, k / n))
	})
	return { rings: fine, sides: Math.round(sides * 1.6), shape: figure }
}

/** La camicia: rimborsa sulla cintura, si allarga sul petto e copre le spalle con le maniche cucite. */
const shirt = (woman: boolean) => (b: Builder) => {
	b.rig = waisted
	const { shape, sides, rings } = shaped(woman, [ring(0.925, 0.158, 0.118, 0, 0.62), ring(0.965, 0.186, 0.14, 0.004, 0.8), ring(1.0, 0.187, 0.141, 0.004, 0.88), ring(1.04, 0.183, 0.137, 0.004, 0.94), ring(1.09, 0.187, 0.139, 0.006), ring(1.14, 0.193, 0.143, 0.008), ring(1.24, 0.197, 0.147, 0.008), ring(1.31, 0.192, 0.135, 0.002), ring(1.36, 0.18, 0.118, -0.004), ring(1.4, 0.146, 0.097, -0.008), ring(1.428, 0.104, 0.08, -0.007), ring(1.445, 0.072, 0.066, -0.006)], 18)
	b.loft(rings, sides, flat(), { folds: 0.035, waves: 7, shape })
	// Il colletto aperto, e i bottoni.
	b.loft([ring(1.405, 0.098, 0.088, 0.002, 0.8), ring(1.468, 0.092, 0.084, 0.004, 1.06)], 10, flat(), { arc: [0.45, Math.PI * 2 - 0.45] })
	for (const s of SIDES) b.leaf([[s * 0.014, 1.425, 0.098], [s * 0.088, 1.452, 0.05], [s * 0.082, 1.376, 0.124]], [s * 0.3, 0.5, 1], 'cloth', WHITE, [0, 0, 0], [1.1, 1.05, 1.12])
	for (let i = 0; i < 4; i++) {
		const at: P = [0, 1.05 + i * 0.09, 0.153 - i * 0.004]
		b.blob(woman ? figure(at) : at, [0.009, 0.009, 0.006], 0, 0, 1, flat(0x6a5a48))
	}
	b.rig = null
	for (const s of SIDES) sleeve(b, s)
}
/** Un gilè di panno aperto davanti. */
const vest = (woman: boolean) => rigged(waisted, b => {
	const { shape, sides, rings } = shaped(woman, [ring(0.88, 0.208, 0.166, -0.004, 0.7), ring(0.97, 0.206, 0.161, 0.004), ring(1.05, 0.203, 0.157, 0.006), ring(1.14, 0.208, 0.16, 0.008), ring(1.25, 0.212, 0.163, 0.008), ring(1.32, 0.202, 0.149, 0.002), ring(1.375, 0.184, 0.13, -0.004), ring(1.42, 0.138, 0.103, -0.008), ring(1.45, 0.095, 0.083, -0.006)], 16)
	b.loft(rings, sides, flat(), { arc: [0.42, Math.PI * 2 - 0.42], shape })
	for (const s of SIDES) b.box([s * 0.125, 1.02, 0.128], [0.062, 0.012, 0.012], flat(0x9a9a9a))
})
/** Il grembiule: la pettorina, e il telo che scende fin sotto le ginocchia. */
const apron = (woman: boolean) => (b: Builder) => {
	b.rig = waisted
	const { shape, sides, rings } = shaped(woman, [ring(0.965, 0.193, 0.15, 0.004, 0.9), ring(1.05, 0.194, 0.15, 0.006), ring(1.14, 0.2, 0.154, 0.008), ring(1.29, 0.2, 0.153, 0.006)], 8)
	b.loft(rings, sides, flat(), { arc: [-0.62, 0.62], shape })
	b.loft([ring(0.945, 0.196, 0.155, 0.002, 0.7), ring(0.972, 0.196, 0.155, 0.002, 0.8)], 14, flat())
	b.rig = draped
	b.loft([ring(0.34, 0.292, 0.285, 0.006, 0.85), ring(0.45, 0.272, 0.262, 0.006, 0.9), ring(0.56, 0.25, 0.235, 0.006, 0.93), ring(0.68, 0.228, 0.205, 0.006, 0.96), ring(0.8, 0.208, 0.177, 0.004), ring(0.965, 0.194, 0.152, 0.004)], 14, flat(), { arc: [-0.95, 0.95], folds: 0.03, waves: 9 })
	// La tasca è cucita sul telo e ne segue la curva.
	b.loft([ring(0.66, 0.24, 0.217, 0.006, 0.8), ring(0.67, 0.242, 0.22, 0.006), ring(0.775, 0.226, 0.194, 0.006), ring(0.785, 0.226, 0.194, 0.006, 1.15), ring(0.786, 0.214, 0.18, 0.006, 0.6)], 5, flat(0xdcdcdc), { arc: [-0.34, 0.34] })
	b.rig = null
}

export const CLOTHES = {
	arms: (b: Builder) => {
		for (const s of SIDES) bareArm(b, s)
	},
	shirt: shirt(false),
	blouse: shirt(true),
	trousers,
	vest: vest(false),
	bodice: vest(true),
	/** La gonna cade a pieghe fino alle caviglie, e le gambe la spingono. */
	skirt: rigged(draped, b => {
		const { knee, hem } = DRAPE
		b.loft([ring(hem.y, 0.315, hem.z, 0, 0.62), ring(hem.y + 0.014, 0.32, hem.z + 0.004, 0, 0.8), ring(0.25, 0.3, 0.284, 0, 0.84), ring(0.35, 0.277, 0.262, 0, 0.87), ring(knee.y, 0.256, knee.z, 0, 0.9), ring(0.56, 0.235, 0.215, 0, 0.93), ring(0.68, 0.214, 0.188, 0, 0.96), ring(0.78, 0.2, 0.166, -0.002), ring(0.87, 0.186, 0.148, -0.004), ring(0.95, 0.164, 0.126, -0.002)], 44, flat(), { folds: 0.075, waves: 11 })
	}),
	apron: apron(false),
	pinafore: apron(true),
}
/** Dove sta la spalla nel disegno, e dove finisce la manica. */
export const SLEEVE = { x: SHOULDERS, y: SHOULDER, long: UPPER }
export const SEAT = { knee: HIP - THIGH, ankle: HIP - THIGH - SHIN }
