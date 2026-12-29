import type { Builder, Paint } from './builder'
import { bars, boxed, fish, gem, GEMS, GOLD, ingot, loaf, rings } from './cargo'
import { bush, flowers } from './flora'
import { POND } from './pond'
import type { GoodId } from '../sim/types'
import { SPAN } from './islandSkin'
import type { P } from './sculpt'
import { hash } from './voxel'

/** Case, moli, torri e botteghe. La facciata guarda verso `z`, il terreno sta a zero. */

const TAU = Math.PI * 2
const SIDES = [-1, 1]
const TIMBER: Paint = { skin: 'bark', color: 0x5f4530 }
const PLANK: Paint = { skin: 'plank', color: 0xb58a5a }
const OLD_PLANK: Paint = { skin: 'plank', color: 0x8d6d4a }
const STONE: Paint = { skin: 'stone', color: 0xaaa397, foot: 0.62 }
const IRON: Paint = { skin: 'iron', color: 0x45474c }
const COPPER: Paint = { skin: 'copper', color: 0xc8733f }
const GLASS: Paint = { skin: 'plain', color: 0x32505c }
const SOOTY: Paint = { skin: 'plain', color: 0x0e0d0d }
const THATCH = 0x9a7c48
/** Quanto le fondamenta scendono sotto il terreno, per le case in pendenza. */
const ROOTS = 1.7

export const ROOFS = { player: 0x3c7478, enemy: 0x9a4a38 }
const FLAGS = { player: 0x202126, enemy: 0xb93527 }
type Side = keyof typeof ROOFS

/** Una bandiera che sventola: quella del giocatore ha un teschio. */
export function ensign(b: Builder, at: P, long: number, high: number, side: Side) {
	b.flag(at, long, high, (u, v) => {
		const skull = Math.hypot((u - 0.5) * 1.7, v - 0.58) < 0.24 || (Math.abs(u - 0.5) < 0.09 && v > 0.22 && v < 0.45)
		const eyes = Math.abs(Math.abs(u - 0.5) - 0.07) < 0.045 && Math.abs(v - 0.58) < 0.09
		if (side === 'player') return skull && !eyes ? 0xeee4cc : FLAGS.player
		return Math.abs(v - 0.5) < 0.12 ? 0xe2c98f : FLAGS.enemy
	})
}

/** Tetto a due falde con il colmo lungo `x`: tavole sotto, coppi sopra, e i timpani chiusi. */
function gable(b: Builder, w: number, d: number, y: number, rise: number, roof: Paint, wall: Paint, over = 0.38) {
	const slope = rise / (d / 2)
	const [x, z, low, thick] = [w / 2 + over * 0.8, d / 2 + over, y - over * slope, 0.16]
	const top = y + rise
	for (const s of SIDES) {
		const edge = (k: number, h: number): P => [k * x, h, s * z]
		const ridge = (k: number, h: number): P => [k * x, h, 0]
		// Visto da davanti il primo lato va da sinistra a destra, dietro al contrario.
		b.poly([edge(-s, low + thick), edge(s, low + thick), ridge(s, top + thick), ridge(-s, top + thick)], { ...roof, foot: 1.12 })
		b.poly([edge(-s, low), edge(s, low), edge(s, low + thick), edge(-s, low + thick)], OLD_PLANK)
		b.poly([edge(s, low), edge(-s, low), ridge(-s, top), ridge(s, top)], { ...OLD_PLANK, color: 0x4a3827 })
		for (const k of SIDES) {
			const board: P[] = [[k * x, low, s * z], [k * x, low + thick, s * z], [k * x, top + thick, 0], [k * x, top, 0]]
			b.poly(k * s > 0 ? board.reverse() : board, OLD_PLANK, [0, slope, -s])
		}
	}
	if (roof.skin === 'tile') {
		// Il disegno dei coppi lo fa la superficie; sul bordo e sul colmo sono veri, uno per uno.
		const long = Math.hypot(1, slope)
		const step = SPAN.tile / 9
		for (const s of SIDES) {
			const up: P = [0, 1 / long, (s * slope) / long]
			for (let k = Math.ceil(-x / step); (k + 1) * step <= x + 0.02; k++) {
				const at = (k + 0.5) * step
				const down = 0.05 + hash(k, s + 3, 2) * 0.05
				const from = 0.34
				b.coppo([at, low + thick + from * slope, s * (z - from)], [at, low + thick - down * slope, s * (z + down)], up, step * 0.42, step * 0.5, k * 5 + s, roof.color)
			}
		}
		const n = Math.round((x * 2) / 0.42)
		for (let i = 0; i < n; i++) {
			const [a, c] = [i, i + 1.12].map(k => -x + (k / n) * x * 2)
			b.coppo([a, top + thick - 0.05, 0], [c, top + thick - 0.01, 0], [0, 1, 0], 0.15, 0.19, i * 7 + 1, roof.color)
		}
	} else shingles(b, x, z, top + thick, slope, roof)
	for (const k of SIDES) {
		const face: P[] = [[(k * w) / 2, y, (k * d) / 2], [(k * w) / 2, y, (-k * d) / 2], [(k * w) / 2, top, 0]]
		b.poly(face, { ...wall, foot: 1 })
	}
}

/** Scandole di legno spaccate a mano, una sopra l'altra dalla gronda al colmo: larghezze, tinte e lunghezze diverse, qualcuna appena storta. */
function shingles(b: Builder, x: number, z: number, top: number, slope: number, roof: Paint) {
	const long = Math.hypot(1, slope)
	const rows = Math.max(3, Math.round((z * long) / 0.46))
	const step = z / rows
	const tones = [roof.color as number, 0x8a6e42, 0xa88a56, 0x7a6444, 0x948058, 0x84764e]
	for (const s of SIDES) {
		/** Un punto della falda: quanto è lontano dal colmo e quanto sporge dalle tavole. */
		const at = (px: number, q: number, h: number): P => [px, top - q * slope + h / long, s * (q + (h * slope) / long)]
		for (let r = rows; r > 0; r--) {
			let from = -x - (r % 2) * 0.16
			for (let i = 0; from < x; i++) {
				const luck = (k: number) => hash(i + r * 31, k, s + 5)
				const wide = 0.27 + luck(1) * 0.2
				const [x0, x1] = [Math.max(-x, from) + 0.008, Math.min(x, from + wide) - 0.008]
				from += wide
				if (x1 - x0 < 0.05) continue
				const [low, high] = [r * step + 0.05 + (luck(2) - 0.4) * 0.07, Math.max(0, (r - 1.35) * step)]
				const [thick, lift, skew] = [0.045 + luck(3) * 0.02, 0.035 + luck(4) ** 4 * 0.05, (luck(5) - 0.5) * 0.03]
				const paint: Paint = { skin: 'plank', color: tones[Math.floor(luck(6) * tones.length)], foot: 0.92 }
				const [a, c, d, e] = [at(x0, low + skew, lift + thick), at(x1, low - skew, lift + thick), at(x1, high, thick * 0.7), at(x0, high, thick * 0.7)]
				const [f, g] = [at(x0, low + skew, 0.004), at(x1, low - skew, 0.004)]
				const face = (points: P[], tint: Paint, along?: P) => b.poly(s > 0 ? points : points.reverse(), tint, along)
				// La faccia, lo spessore davanti e i due fianchi. La venatura scende con la falda.
				face([a, c, d, e], paint, [0, -slope, s])
				face([f, g, c, a], { ...paint, foot: 0.55 }, [1, 0, 0])
				face([g, at(x1, high, 0), d, c], { ...paint, foot: 0.6 }, [0, -slope, s])
				face([at(x0, high, 0), f, a, e], { ...paint, foot: 0.6 }, [0, -slope, s])
			}
		}
	}
	// Sul colmo due assi a spiovente, a pezzi.
	const n = Math.max(2, Math.round((x * 2) / 1.1))
	for (let i = 0; i < n; i++)
		for (const s of SIDES) {
			const [x0, x1] = [-x + ((x * 2) / n) * i + 0.006, -x + ((x * 2) / n) * (i + 1) - 0.006]
			const [h, w] = [0.12 + (hash(i, 3) - 0.5) * 0.02, 0.24]
			const cap: P[] = [[x0, top - w * slope + h, s * w], [x1, top - w * slope + h, s * w], [x1, top + h, 0], [x0, top + h, 0]]
			const rim: P[] = [[x0, top - w * slope + h - 0.05, s * w], [x1, top - w * slope + h - 0.05, s * w], cap[1], cap[0]]
			for (const [points, foot] of [[cap, 1], [rim, 0.6]] as const) b.poly(s > 0 ? points : [...points].reverse(), { skin: 'plank', color: tones[i % 3], foot }, [1, 0, 0])
		}
}

/** Una finestra con telaio, vetri e scuri; di notte si accende. */
function pane(b: Builder, w: number, h: number, shutters: number | null) {
	b.box([0, -0.07, 0.03], [w + 0.2, 0.09, 0.2], TIMBER)
	b.box([0, h, 0.02], [w + 0.16, 0.08, 0.12], TIMBER)
	b.poly([[-w / 2, 0, 0.03], [w / 2, 0, 0.03], [w / 2, h, 0.03], [-w / 2, h, 0.03]], GLASS)
	b.box([0, 0, 0.03], [0.05, h, 0.05], TIMBER, 'y')
	b.box([0, h * 0.48, 0.03], [w, 0.05, 0.05], TIMBER)
	if (shutters !== null) for (const s of SIDES) b.box([s * (w * 0.76 + 0.03), -0.02, 0.05], [w * 0.5, h + 0.04, 0.06], { skin: 'plank', color: shutters }, 'y')
	// Lastre grandi non se ne sapevano fare: una vetrina è una griglia di vetri piccoli.
	if (w > 1.5) {
		for (let i = 1; i < 6; i++) if (i !== 3) b.box([(i / 6 - 0.5) * w, 0, 0.07], [0.035, h, 0.05], TIMBER, 'y')
		for (const v of [0.24, 0.74]) b.box([0, h * v, 0.07], [w, 0.035, 0.05], TIMBER)
		for (const s of SIDES) b.box([s * (w / 2 + 0.04), -0.02, 0.02], [0.1, h + 0.06, 0.12], TIMBER, 'y')
	}
	for (const s of SIDES) for (const v of [0.02, 0.54]) b.lamp([s * w * 0.26, v * h, 0.07], w * 0.42, h * 0.42)
}

/** Una feritoia: due spallette, soglia e architrave di pietra attorno a un taglio stretto e buio. Il muro è a `z` zero. */
export function loophole(b: Builder, high: number, seed: number, lit: boolean) {
	b.poly([[-0.1, 0, 0.05], [0.1, 0, 0.05], [0.1, high, 0.05], [-0.1, high, 0.05]], { skin: 'plain', color: 0x121315 })
	for (const s of SIDES) b.stone([s * 0.155, -0.02, 0], [0.17, high + 0.04, 0.24], seed + s, 0xb3ab9d)
	b.stone([0, -0.18, 0.01], [0.56, 0.17, 0.26], seed + 5, 0xaaa397)
	b.stone([0, high, 0.01], [0.56, 0.2, 0.26], seed + 7, 0xaaa397)
	if (lit) b.lamp([0, 0.06, 0.07], 0.12, high - 0.12)
}

function door(b: Builder, w: number, h: number) {
	b.box([0, 0, 0.02], [w, h, 0.08], { skin: 'plank', color: 0x6b4a2e }, 'y')
	for (const s of SIDES) b.box([s * (w / 2 + 0.05), 0, 0.03], [0.12, h + 0.1, 0.14], TIMBER, 'y')
	b.box([0, h, 0.03], [w + 0.3, 0.13, 0.16], TIMBER)
	for (const y of [0.2, 0.72]) b.box([0, h * y, 0.07], [w * 0.9, 0.05, 0.03], IRON)
	for (const s of SIDES) b.stone([s * (w + 0.35) * 0.25, -0.3, 0.32], [(w + 0.35) / 2, 0.35, 0.55], w * 40 + s, 0xaaa397)
}

/** Una lanterna appesa: gabbia di ferro, cappello con l'anello e dentro il vetro, che di giorno è spento e di notte si accende. */
export function lantern(b: Builder, [x, y, z]: P) {
	b.lathe([x, y - 0.05, z], [[0.08, 0], [0.15, 0.02], [0.15, 0.05]], 10, IRON)
	b.lathe([x, y, z], [[0.1, 0], [0.115, 0.08], [0.115, 0.26], [0.09, 0.32]], 10, { skin: 'plain', color: 0x86a0a0, foot: 0.75 }, false)
	b.lathe([x, y, z], [[0.05, 0], [0.05, 0.07], [0.015, 0.08], [0.012, 0.14]], 6, { skin: 'copper', color: 0xd8a850 })
	for (let i = 0; i < 6; i++) {
		const a = (i / 6) * TAU + 0.4
		b.beam([x + Math.sin(a) * 0.132, y - 0.01, z + Math.cos(a) * 0.132], [x + Math.sin(a) * 0.132, y + 0.34, z + Math.cos(a) * 0.132], 0.016, 0.016, IRON)
	}
	b.lathe([x, y + 0.16, z], [[0.13, 0], [0.142, 0.008], [0.13, 0.018]], 10, IRON, false)
	b.lathe([x, y + 0.32, z], [[0.19, 0], [0.19, 0.02], [0.08, 0.12], [0.045, 0.14], [0.045, 0.18], [0.07, 0.19], [0.01, 0.23]], 10, IRON)
	b.tube([[x - 0.04, y + 0.53, z], [x, y + 0.6, z], [x + 0.04, y + 0.53, z]], () => 0.01, 4, 5, IRON)
}

/** Botte in piedi, con i cerchi di ferro. */
export function cask(b: Builder, [x, y, z]: P, size = 1) {
	const r = 0.34 * size
	const tall = 0.82 * size
	const belly = (t: number) => r * (0.8 + 0.22 * Math.sin(Math.PI * (0.06 + t * 0.88)))
	// Doghe una accanto all'altra, ognuna del suo colore; i fondi stanno incassati.
	const staves = 14
	for (let i = 0; i < staves; i++) {
		const [a0, a1] = [(i / staves) * TAU + 0.012, ((i + 1) / staves) * TAU - 0.012]
		const tone = 0.8 + hash(i, size * 10 + x * 3) * 0.42
		b.at(x, y, z, 0, () => b.loft([0, 0.25, 0.5, 0.75, 1].map(t => ({ y: t * tall, rx: belly(t), rz: belly(t), light: tone * (0.62 + t * 0.38) })), 1, { skin: 'plank', color: 0x9a693c }, { arc: [a0, a1], upright: true }))
	}
	b.lathe([x, y, z], [[belly(0.05) * 0.97, 0.03 * size], [belly(0.5) * 0.965, tall * 0.5], [belly(0.95) * 0.97, tall * 0.94]], 12, { skin: 'plank', color: 0x5a3c22, foot: 0.7 })
	for (const t of [0.06, 0.27, 0.7, 0.9]) b.lathe([x, y + t * tall, z], [[belly(t) + 0.006, 0], [belly(t) + 0.016, 0.004], [belly(t + 0.07) + 0.016, 0.055 * size], [belly(t + 0.07) + 0.004, 0.06 * size]], 14, IRON, false)
	b.blob([x + Math.sin(0.8) * belly(0.5), y + tall * 0.5, z + Math.cos(0.8) * belly(0.5)], [0.035, 0.035, 0.035], 0, 0, 1, { skin: 'plank', color: 0xc9a064 })
}

export function crate(b: Builder, [x, y, z]: P, size = 0.7, yaw = 0) {
	b.at(x, y, z, yaw, () => {
		boxed(b, size, size * 0.94, size, true)
	})
}

/** Le misure di una casa del villaggio, e da che parte sta la porta. */
function measures(seed: number) {
	return { w: 3.9 + hash(seed, 1) * 0.7, d: 3.3 + hash(seed, 2) * 0.5, tall: 2.35 + hash(seed, 3) * 0.75, off: seed % 2 ? -0.8 : 0.8 }
}
/** La bocca del comignolo di una casa: da lì esce il fumo. */
export function hearth(seed: number): P {
	const { d, tall, off } = measures(seed)
	return [-off * 1.5, tall + d * 0.54 + 0.6, -d * 0.22]
}

/** Dove una casa ha le sue piante: i fiori sotto la finestra, oppure il cespuglio di fianco. Da dove si annaffia e verso dove. */
export function garden(seed: number): { stand: [number, number]; face: [number, number] } {
	const { w, d, off } = measures(seed)
	return seed % 3 === 2 ? { stand: [-off * 1.15, d / 2 + 1.35], face: [-off * 1.15, d / 2] } : { stand: [w / 2 + 1.1, 1.1 - d / 2 + 0.7], face: [w / 2 + 0.5, 0.5 - d / 2] }
}

/** La porta di una casa: quanto sta di lato e quanto in avanti. */
export function doorstep(seed: number): [number, number] {
	const { d, off } = measures(seed)
	return [off, d / 2]
}

/** Il magazzino dell'isola: un fienile di assi su una base di pietra, il portone spalancato e la merce sotto gli occhi di tutti. */
export function warehouse(b: Builder) {
	const [w, d, tall] = [8.4, 5.6, 3.6]
	const boards: Paint = { skin: 'plank', color: 0x9a6b45, foot: 0.62 }
	const inside: Paint = { skin: 'plank', color: 0x2c1f16 }
	const gate = 1.55
	b.box([0, -ROOTS, -0.4], [w + 0.3, ROOTS + 0.22, d + 0.3], STONE)
	// Le pareti hanno uno spessore: dal portone si vede dentro.
	b.box([0, 0.2, -0.4 - d / 2 + 0.1], [w, tall - 0.2, 0.2], boards, 'y')
	for (const s of SIDES) {
		b.box([s * (w / 2 - 0.1), 0.2, -0.4], [0.2, tall - 0.2, d], boards, 'y')
		b.box([s * (gate + (w / 2 - gate) / 2), 0.2, d / 2 - 0.5], [w / 2 - gate, tall - 0.2, 0.2], boards, 'y')
		// I battenti aperti contro la facciata, con la croce di rinforzo.
		b.box([s * (gate + 0.86), 0.25, d / 2 - 0.34], [1.6, 2.7, 0.1], { skin: 'plank', color: 0x7d4a30 }, 'y')
		b.beam([s * (gate + 0.14), 0.4, d / 2 - 0.25], [s * (gate + 1.58), 2.8, d / 2 - 0.25], 0.14, 0.08, TIMBER)
		for (const y of [0.4, 2.75]) b.box([s * (gate + 0.86), y, d / 2 - 0.26], [1.6, 0.14, 0.08], TIMBER)
		for (const z of [-0.4 - d / 2 + 0.15, d / 2 - 0.5]) b.box([s * (w / 2 - 0.05), 0.1, z], [0.32, tall - 0.1, 0.32], TIMBER, 'y')
		b.box([s * (gate + 0.02), 0.1, d / 2 - 0.45], [0.24, 3, 0.3], TIMBER, 'y')
	}
	b.box([0, 3, d / 2 - 0.45], [gate * 2 + 0.4, 0.28, 0.32], TIMBER)
	b.box([0, 3.2, d / 2 - 0.5], [gate * 2, tall - 3.2, 0.2], boards, 'y')
	b.box([0, 0.2, -0.4], [w - 0.3, 0.04, d - 0.3], inside, 'z')
	for (const [x, z, k] of [[-1.1, -1.4, 0.9], [-0.1, -1.7, 1], [1, -1.3, 0.85], [-0.6, -1.6, 0.7]] as P[]) crate(b, [x, x === -0.6 ? 1.15 : 0.24, z], k, x)
	b.at(0, 0, -0.4, 0, () => gable(b, w, d, tall, 2.3, { skin: 'tile', color: 0x7a5a48 }, boards, 0.6))
	// La finestra del fienile, con l'argano per issare i sacchi.
	b.at(w / 2, tall + 0.35, -0.4, Math.PI / 2, () => pane(b, 0.8, 0.8, null))
	b.at(-w / 2, tall + 0.35, -0.4, -Math.PI / 2, () => pane(b, 0.8, 0.8, null))
	lantern(b, [gate + 0.05, 2.3, d / 2 - 0.02])
	for (let k = 0; k < 4; k++) b.at(gate + 0.05, 2.35, d / 2 - 0.1, (k * Math.PI) / 2, () => b.lamp([0, 0, 0.13], 0.2, 0.3))
	// Fuori, ciò che aspetta di entrare.
	for (const [x, z, k] of [[-3.6, 3.7, 0.95], [-2.7, 3.9, 0.8], [3.2, 3.6, 1]] as P[]) crate(b, [x, 0, z], k, x * 0.3)
	crate(b, [-3.3, 0.95, 3.75], 0.7, 0.5)
	for (const [i, x] of [4.1, 4.5, 4.3].entries()) sack(b, [x, i > 1 ? 0.42 : 0, 3.4 + (i % 2) * 0.62 + (i > 1 ? 0.3 : 0)], i)
	cask(b, [-4.6, 0, 3.3], 1.1)
	cask(b, [-4.7, 0, 2.4], 1.1)
}

/** Una casa del villaggio: zoccolo di pietra, intonaco con i travi a vista e tetto di coppi. */
export function house(b: Builder, seed: number, side: Side) {
	const { w, d, tall, off } = measures(seed)
	const wall: Paint = { skin: 'plaster', color: [0xeadcbd, 0xe2cba0, 0xd9b48c, 0xe6e0d0][seed % 4], foot: 0.68 }
	const shutters = [0x4c7a78, 0x8a4a38, 0x5c7048, 0x4a6488][(seed >> 1) % 4]
	b.box([0, -ROOTS, 0], [w + 0.1, ROOTS + 0.36, d + 0.1], STONE)
	b.course(-0.12, [w + 0.02, 0.5, d + 0.02], 0.22, 1, w * 10 + d, 0xaaa397)
	b.box([0, 0.38, 0], [w, tall - 0.38, d], wall)
	for (const sx of SIDES) for (const sz of SIDES) b.box([(sx * w) / 2, 0.38, (sz * d) / 2], [0.2, tall - 0.38, 0.2], TIMBER, 'y')
	for (const s of SIDES) {
		b.box([0, tall - 0.16, (s * d) / 2], [w, 0.17, 0.12], TIMBER)
		b.box([(s * w) / 2, tall - 0.16, 0], [0.12, 0.17, d], TIMBER, 'z')
	}
	gable(b, w, d, tall, d * 0.44, { skin: 'tile', color: ROOFS[side] }, wall)
	// Un trave in piedi nel timpano, e la finestrella del solaio.
	for (const s of SIDES)
		b.at((s * w) / 2, tall + 0.18, 0, (s * Math.PI) / 2, () => pane(b, 0.42, 0.46, null))
	b.at(off, 0.38, d / 2, 0, () => door(b, 0.86, 1.5))
	b.at(-off * 1.15, 1.02, d / 2, 0, () => pane(b, 0.7, 0.8, shutters))
	for (const x of [-1.1, 1.1]) b.at(x, 1.02, -d / 2, Math.PI, () => pane(b, 0.66, 0.78, shutters))
	for (const s of SIDES) b.at((s * w) / 2, 1.02, 0.1, (s * Math.PI) / 2, () => pane(b, 0.66, 0.78, shutters))
	const flue = hearth(seed)
	const [fx, fy, fz] = flue
	// Il comignolo è fatto a mano: due pietre per corso, incrociate a quello sotto, e in cima una corona più larga.
	const [root, layers] = [tall + 0.45, Math.round((fy - tall - 0.57) / 0.24)]
	b.box([fx, tall, fz], [0.46, fy - tall - 0.12, 0.46], { ...STONE, color: 0x6d6257 })
	for (let i = 0; i < layers; i++) {
		const [y, h, lie] = [root + (i * (fy - 0.12 - root)) / layers, (fy - 0.12 - root) / layers, i % 2 ? 'x' : 'z'] as const
		for (const s of SIDES) b.stone(lie === 'x' ? [fx, y, fz + s * 0.145] : [fx + s * 0.145, y, fz], [0.58, h + 0.01, 0.29], seed * 9 + i * 2 + s, 0x9d8d7c, lie)
	}
	// La canna è vuota: quattro spallette attorno al buio.
	b.box([fx, fy - 0.1, fz], [0.4, 0.02, 0.4], SOOTY)
	for (const s of SIDES) {
		b.stone([fx + s * 0.28, fy - 0.12, fz], [0.74, 0.26, 0.18], seed + s, 0xaaa397, 'z')
		b.stone([fx, fy - 0.12, fz + s * 0.28], [0.4, 0.25, 0.18], seed + s + 9, 0xaaa397)
	}
	// Qualcosa accanto alla porta: ogni casa ha la sua vita.
	const beside = -Math.sign(off) * (w / 2 - 0.2)
	if (seed % 3 === 0) {
		cask(b, [beside, 0, d / 2 + 0.5])
		cask(b, [beside - Math.sign(beside) * 0.75, 0, d / 2 + 0.45], 0.85)
	} else if (seed % 3 === 1) {
		crate(b, [beside, 0, d / 2 + 0.55], 0.7, 0.2)
		crate(b, [beside - 0.05, 0.7, d / 2 + 0.5], 0.45, 0.7)
	} else {
		b.box([-off * 1.15, 0.72, d / 2 + 0.16], [0.95, 0.2, 0.24], OLD_PLANK)
		for (let i = 0; i < 6; i++) flowers(b, -off * 1.15 - 0.38 + i * 0.152, 0.9, d / 2 + 0.16 + (i % 2) * 0.04, hash(seed, i, 7), 0.62)
	}
	bush(b, w / 2 + 0.5, 0, -d / 2 + 0.5, hash(seed, 9), 0.6)
}

/** Un merlo: due pietre sotto e una sopra, un po' più stretta. */
export function merlon(b: Builder, [w, h, d]: P, seed: number) {
	for (const s of SIDES) b.stone([s * w * 0.25, 0, 0], [w / 2, h * 0.52, d], seed * 3 + s, 0xa69f93)
	b.stone([0, h * 0.52, 0], [w * 0.96, h * 0.48, d * 0.96], seed * 3 + 40, 0xb3ab9d)
}

/** Un cerchio di merli. */
function merlons(b: Builder, y: number, r: number, n: number, size: P) {
	for (let i = 0; i < n; i++) {
		const a = (i / n) * TAU
		b.at(Math.sin(a) * r, y, Math.cos(a) * r, a, () => merlon(b, size, i))
	}
}

/** La torre del porto. La bandiera si vede da lontano: dice di chi è. */
export function watchtower(b: Builder) {
	b.masonry([0, -ROOTS, 0], [[1.9, 0], [1.75, ROOTS + 0.5], [1.6, ROOTS + 0.6], [1.42, 6.3], [1.78, 6.8], [1.78, 7.15]], { ...STONE, foot: 0.55 }, 2, 0.44, false)
	merlons(b, 5.42, 1.62, 9, [0.62, 0.62, 0.36])
	b.lathe([0, 5.3, 0], [[1.7, 0], [1.7, 0.16]], 14, OLD_PLANK)
	b.at(0, 0.1, 1.76, 0, () => door(b, 0.8, 1.5))
	for (const [a, y] of [[0.8, 2.6], [2.4, 3.4], [-0.6, 3.8], [1.6, 4.1]])
		b.at(Math.sin(a) * (1.61 - y * 0.045), y, Math.cos(a) * (1.61 - y * 0.045), a, () => loophole(b, 0.7, a * 10, true))
	b.lathe([0, 5.4, 0], [[0.1, 0], [0.06, 4.5]], 7, TIMBER)
	b.blob([0, 9.95, 0], [0.13, 0.13, 0.13], 0, 0, 1, { skin: 'plain', color: 0xd8b25a })
}

/** Lunghezza e metà larghezza del pontile, e i suoi pali: di lato, in cima, e quanto lontano dalla riva. */
export const PIER = { long: 17.8, half: 1.62 }
export const pierPosts = (deck: number): P[] =>
	Array.from({ length: 6 }, (_, i) => SIDES.map((s): P => [s * (PIER.half - 0.02), deck + 0.62 + hash(i, s + 2) * 0.16, 0.5 + i * 3.1])).flat()

/** Il pontile, con le assi messe a mano, i pali, le corde e due lanterne. Va verso il mare lungo `z`. */
export function pier(b: Builder, deck: number) {
	const { long, half } = PIER
	for (const s of SIDES) b.box([s * half * 0.62, deck - 0.36, long / 2], [0.26, 0.26, long], { ...OLD_PLANK, color: 0x5c4630 }, 'z', true)
	for (let i = 0, z = 0.2; z < long; i++, z += 0.44) {
		const [w, turn] = [half * 2 + (hash(i, 1) - 0.5) * 0.3, (hash(i, 2) - 0.5) * 0.05]
		b.at((hash(i, 3) - 0.5) * 0.12, deck - 0.1, z, turn, () => b.box([0, 0, 0], [w, 0.1 + hash(i, 5) * 0.025, 0.4], { skin: 'plank', color: [0xa98256, 0x9c764c, 0xb68f62, 0x8f6f4c][Math.floor(hash(i, 4) * 4)] }))
	}
	const posts = pierPosts(deck).map(([x, top, z]): P => {
		b.lathe([x, -1.6, z], [[0.21, 0], [0.19, top + 1.5], [0.12, top + 1.6]], 8, { skin: 'bark', color: 0x6a5039, foot: 0.45 })
		b.lathe([x, deck + 0.28, z], [[0.24, 0], [0.25, 0.07], [0.24, 0.16]], 8, { skin: 'plain', color: 0xcbb68c }, false)
		return [x, deck + 0.42, z]
	})
	const ROPE: Paint = { skin: 'plain', color: 0xc2ab7c }
	for (let i = 2; i < posts.length; i++) {
		const [from, to] = [posts[i - 2], posts[i]]
		b.tube([from, [from[0], from[1] - 0.34, (from[2] + to[2]) / 2], to], () => 0.035, 4, 6, ROPE)
	}
	for (const s of SIDES) {
		const [x, z] = [s * (half - 0.02), long - 0.35]
		b.lathe([x, deck, z], [[0.07, 0], [0.05, 1.9]], 6, TIMBER)
		lantern(b, [x, deck + 1.97, z])
		for (let k = 0; k < 4; k++) b.at(x, deck + 1.97, z, (k * Math.PI) / 2, () => b.lamp([0, 0, 0.12], 0.2, 0.26))
	}
	cask(b, [-half + 0.55, deck, 2.4], 0.9)
	crate(b, [half - 0.6, deck, 3.4], 0.62, 0.3)
	b.lathe([half - 0.6, deck, 8.2], [[0.3, 0], [0.32, 0.08], [0.24, 0.2]], 9, ROPE)
}

/** Uno scafo in costruzione sullo scalo: chiglia, costole, fasciame a metà e puntelli. */
export function slipway(b: Builder) {
	const half = 5.4
	const beam = (z: number) => 2.15 * Math.sqrt(Math.max(0, 1 - (z / (half + 0.3)) ** 2))
	for (let z = -5; z <= 5; z += 1.25) b.box([0, -0.25, z], [5.6, 0.4, 0.36], TIMBER)
	b.beam([0, 0.42, -half], [0, 0.42, half], 0.3, 0.42, OLD_PLANK)
	b.tube([[0, 0.4, half - 0.1], [0, 1.4, half + 0.5], [0, 3.3, half + 0.9]], () => 0.17, 6, 5, OLD_PLANK)
	b.tube([[0, 0.4, -half + 0.1], [0, 1.6, -half - 0.1], [0, 3.1, -half - 0.3]], () => 0.17, 6, 5, OLD_PLANK)
	const rib = (z: number, s: number): P[] => [[0, 0.62, z], [s * beam(z) * 0.72, 0.85, z], [s * beam(z) * 1.02, 1.75, z], [s * beam(z), 2.9, z]]
	for (let z = -4.6; z <= 4.7; z += 0.92) for (const s of SIDES) b.tube(rib(z, s), () => 0.085, 5, 6, PLANK)
	// Il fasciame arriva a metà: la nave è ancora da finire.
	for (const s of SIDES)
		for (const [t, from, to] of [[1, -5, 5], [1.35, -5, 4.4], [1.7, -5, 2.6], [2.05, -5, 0.6], [2.4, -5, -1.2]]) {
			const points: P[] = Array.from({ length: 6 }, (_, i) => {
				const z = from + ((to - from) * i) / 5
				return [s * (beam(z) * Math.min(1.04, 0.62 + t * 0.24) + 0.08), t, z]
			})
			for (let i = 0; i < 5; i++) b.beam(points[i], points[i + 1], 0.09, 0.33, { ...PLANK, color: i % 2 ? 0xb98f5e : 0xa87f50 })
		}
	for (const s of SIDES) for (const z of [-3, 0, 3]) b.beam([s * 3.6, -0.1, z], [s * beam(z), 1.8, z], 0.16, 0.16, TIMBER)
	logs(b, [4.6, 0, -2.6], 0.4, 3, 3.2)
}

/** Una catasta di tronchi scortecciati. */
function logs(b: Builder, [x, y, z]: P, yaw: number, wide: number, long: number) {
	b.at(x, y, z, yaw, () => {
		for (let row = 0, k = 0; row < wide; row++)
			for (let i = 0; i < wide - row; i++, k++) {
				const r = 0.27 + hash(k, wide) * 0.05
				const p: P = [(i - (wide - row - 1) / 2) * 0.6, 0.27 + row * 0.5, (hash(k, 4) - 0.5) * 0.35]
				b.tube([[p[0], p[1], p[2] - long / 2], [p[0], p[1], p[2]], [p[0], p[1], p[2] + long / 2]], t => r * (1 + Math.sin(t * 8 + k) * 0.04), 10, 5, { skin: 'bark', color: [0x7d5e40, 0x6e5238, 0x876a4c][k % 3], foot: 0.85 })
				for (const s of SIDES) rings(b, [p[0], p[1], p[2] + (s * long) / 2], r, s)
			}
	})
}

/** Quanto è alto il perno delle pale, e quanto sporge dal centro della torre. */
export const MILL = { hub: 6.6, out: 2.35 }
/** Un mulino a vento di pietra e intonaco. Le pale girano, quindi le disegna `IslandLife`. */
export function mill(b: Builder) {
	{
		const wall: Paint = { skin: 'plaster', color: 0xe8dfca, foot: 0.62 }
		b.masonry([0, -ROOTS, 0], [[2.4, 0], [2.3, ROOTS + 0.9]], STONE, 5, 0.44)
		b.lathe([0, 0.9, 0], [[2.18, 0], [1.6, 5.1]], 14, wall)
		b.lathe([0, 6, 0], [[1.95, -0.12], [1.9, 0.1], [1.2, 1.1], [0.05, 2]], 14, { skin: 'tile', color: 0x86503a })
		b.at(0, 0, 2.2, 0, () => door(b, 0.95, 1.7))
		for (const [a, y] of [[1.4, 2.4], [-1.3, 3.6], [0.05, 4]]) {
			const r = 2.18 - ((y - 0.5) / 5.1) * 0.58
			b.at(Math.sin(a) * r, y, Math.cos(a) * r, a, () => pane(b, 0.5, 0.65, null))
		}
		b.beam([0, MILL.hub, 0.6], [0, MILL.hub, MILL.out], 0.3, 0.3, TIMBER)
		for (const [i, [x, y, z]] of ([[2.55, 0, 1], [3.15, 0, 0.5], [2.7, 0, 0.1], [2.85, 0.5, 0.6]] as P[]).entries()) sack(b, [x, y, z], i, 0xd8c59a)
	}
}

/** Pale a traliccio con la tela stesa dietro, attorno al perno: davanti si vedono le stecche. */
export function millArms(b: Builder) {
	for (let i = 0; i < 4; i++)
		b.at(0, 0, 0, 0, () => {
			b.box([0, 0, 0], [0.15, 4.7, 0.13], TIMBER, 'y', true)
			for (let k = 0; k < 7; k++) b.box([0.52, 1 + k * 0.58, 0], [1.05, 0.06, 0.06], TIMBER, 'x', true)
			b.box([1.02, 0.95, 0], [0.06, 3.65, 0.06], TIMBER, 'y')
			for (const s of SIDES) {
				const at = 0.005 * s - 0.045
				const sheet: P[] = [[0.08, 1, at], [1, 1, at], [1, 4.5, at], [0.08, 4.5, at]]
				b.poly(s > 0 ? sheet : sheet.reverse(), { skin: 'cloth', color: 0xe9dfc6 })
			}
		}, [0, (i * Math.PI) / 2])
	b.lathe([0, 0, 0], [[0.05, -0.2], [0.28, -0.1], [0.28, 0.1], [0.05, 0.2]], 8, OLD_PLANK)
}

/** La bocca di una ciminiera: un orlo di mattoni e dentro il vuoto, nero di fuliggine. */
function mouth(b: Builder, [x, y, z]: P, out: number, inside: number) {
	b.lathe([x, y, z], [[out, 0], [inside, 0.04]], 16, { ...STONE, color: 0x6f645b }, false)
	b.lathe([x, y, z], [[inside, 0.04], [inside * 0.96, -0.5]], 16, { skin: 'stone', color: 0x3a3230 }, false)
	b.lathe([x, y - 0.5, z], [[inside, 0], [inside, 0.01]], 16, SOOTY)
}

/** Bocca del camino rispetto al centro della bottega: da lì esce il fumo. */
const CHIMNEY = { x: -3, y: 9.6, z: -1.5 }
function smokestack(b: Builder, color: number) {
	const { x, y, z } = CHIMNEY
	b.box([x, -0.6, z], [1.7, 4.2, 1.7], STONE)
	b.masonry([x, 3.6, z], [[0.86, 0], [0.62, y - 4.2], [0.8, y - 4], [0.8, y - 3.6]], { color, foot: 0.85 }, 4, 0.34, false)
	mouth(b, [x, y, z], 0.8, 0.56)
}

function workshop(b: Builder, w: number, d: number, tall: number, wall: Paint, roof: number) {
	b.box([0, -ROOTS, 0], [w + 0.2, ROOTS + 0.5, d + 0.2], STONE)
	b.box([0, 0.5, 0], [w, tall - 0.5, d], wall)
	for (const sx of SIDES) for (const sz of SIDES) {
		// I cantonali: conci squadrati, uno lungo di qua e il seguente lungo di là.
		const n = Math.round((tall - 0.5) / 0.36)
		const high = (tall - 0.5) / n
		for (let i = 0; i < n; i++) b.stone([sx * (w / 2 - (i % 2 ? 0.08 : 0.17)), 0.5 + i * high, sz * (d / 2 - (i % 2 ? 0.17 : 0.08))], i % 2 ? [0.3, high - 0.01, 0.48] : [0.48, high - 0.01, 0.3], i + sx * 20 + sz * 40, 0xaaa397)
	}
	gable(b, w, d, tall, d * 0.36, { skin: 'tile', color: roof }, wall, 0.5)
	for (const s of SIDES) b.at((s * w) / 2, tall + 0.3, 0, (s * Math.PI) / 2, () => pane(b, 0.7, 0.75, null))
	for (const s of SIDES) for (const z of [-1.1, 1.1]) b.at((s * w) / 2, 1.5, z, (s * Math.PI) / 2, () => pane(b, 0.75, 1, null))
	for (const x of [-2.4, 0, 2.4]) b.at(x, 1.5, -d / 2, Math.PI, () => pane(b, 0.8, 1, null))
}

export function distillery(b: Builder) {
	workshop(b, 8.4, 5.2, 3.9, { skin: 'stone', color: 0xc2ab88, foot: 0.62 }, 0x6b4a3c)
	smokestack(b, 0xa8644c)
	b.at(-1.7, 0.3, 2.6, 0, () => door(b, 1.5, 2.2))
	b.at(-3.3, 1.5, 2.6, 0, () => pane(b, 0.7, 1, null))
	// Alambicchi di rame con il collo che piega verso il serpentino.
	for (const x of [1, 3.3]) {
		b.lathe([x, -0.3, 4], [[1, 0], [0.95, 0.7]], 12, STONE)
		b.at(x, 0.4, 4, 0, () => {
			const round = (y: number, r: number, light = 1) => ({ y, rx: r, rz: r, light })
			// La caldaia, annerita in basso dal fuoco, il duomo e il cappello.
			b.loft([round(0, 0.8, 0.4), round(0.1, 0.92, 0.55), round(0.32, 0.985, 0.85), round(0.6, 0.965), round(0.86, 0.9), round(1.05, 0.79), round(1.24, 0.62), round(1.42, 0.45), round(1.6, 0.31), round(1.78, 0.235), round(1.98, 0.21), round(2.2, 0.205)], 26, COPPER)
			b.loft([round(1.92, 0.225), round(2.02, 0.29), round(2.16, 0.31), round(2.3, 0.26), round(2.4, 0.17)], 20, COPPER, { top: true })
			// Le lamiere si sovrappongono e sono fissate con i ribattini.
			for (const [y, r] of [[0.86, 0.905], [1.76, 0.245]]) {
				b.loft([round(y - 0.045, r + 0.02, 0.7), round(y - 0.03, r + 0.034, 1.1), round(y + 0.03, r + 0.022, 1.1), round(y + 0.045, r, 0.8)], 26, { ...COPPER, color: 0xa85c30 })
				const n = r > 0.5 ? 22 : 9
				for (let i = 0; i < n; i++) b.blob([Math.sin((i / n) * TAU) * (r + 0.03), y, Math.cos((i / n) * TAU) * (r + 0.03)], [0.022, 0.022, 0.022], 0, 0, 1, { ...COPPER, color: 0xe09a60 })
			}
			// Lo sportello per pulirla, con la maniglia, e il rubinetto di ottone.
			b.at(0, 0.52, 0.94, 0, () => {
				b.lathe([0, 0, 0], [[0.2, 0], [0.2, 0.05], [0.14, 0.075]], 14, { ...COPPER, color: 0xb0622f })
				b.beam([-0.1, 0.1, 0], [0.1, 0.1, 0], 0.03, 0.03, IRON)
			}, [Math.PI / 2, 0])
			b.beam([-0.7, 0.18, 0.62], [-0.84, 0.18, 0.76], 0.06, 0.06, { skin: 'copper', color: 0xd8a850 })
		})
		b.tube([[x, 2.72, 4], [x + 0.06, 3.0, 4.03], [x + 0.3, 3.16, 4.12], [x + 0.62, 3.0, 4.24], [x + 0.9, 2.55, 4.36], [x + 1.07, 2, 4.48], [x + 1.15, 1.5, 4.56]], t => 0.165 - t * 0.085, 12, 18, COPPER)
		cask(b, [x + 1.15, 0, 4.6], 1.1)
	}
}

export function barrels(b: Builder) {
	for (const [x, z] of [[-1.7, 0], [-0.9, 0.2], [0, 0], [-1.3, 0.8], [1.6, 0.4]]) cask(b, [x, 0, z], 1.05)
	b.at(0.9, 0.36, 1.5, 0.5, () => cask(b, [0, -0.42, 0], 1.05), [Math.PI / 2, 0])
	cask(b, [-1.1, 0.86, 0.3], 1.05)
}

export function sawmill(b: Builder) {
	const steel: Paint = { skin: 'iron', color: 0xa4aab0 }
	for (const x of [-3.8, 0, 3.8]) for (const z of [-2.3, 2.3]) b.box([x, -ROOTS, z], [0.32, ROOTS + 3.4, 0.32], TIMBER, 'y')
	for (const z of [-2.3, 2.3]) {
		b.box([0, 3.3, z], [8.4, 0.28, 0.28], TIMBER)
		for (const x of [-3.8, 0, 3.8]) for (const s of SIDES) if (Math.abs(x + s * 0.9) < 4) b.beam([x, 2.5, z], [x + s * 0.8, 3.35, z], 0.14, 0.14, TIMBER)
	}
	gable(b, 8.2, 4.8, 3.55, 1.7, { skin: 'plank', color: THATCH }, OLD_PLANK, 0.6)
	b.box([0, -0.15, 0], [8.2, 0.25, 5], OLD_PLANK)
	// Il tronco sta su due cavalletti alti e lo si taglia per il lungo con una sega a telaio: uno tira da sopra, uno da sotto.
	const [axis, high, r, cut] = [0, 1.68, 0.3, 0.35]
	b.at(-1.35, 0, 4.25, 0.06, () => {
		for (const x of [-1.9, 1.9]) {
			for (const s of SIDES) {
				b.beam([x, 0.1, axis + s * 0.72], [x, 1.42, axis + s * 0.16], 0.15, 0.15, TIMBER)
				b.beam([x - 0.08, 0.62, axis + s * 0.54], [x - 0.08, 1.22, axis + s * 0.12], 0.07, 0.07, OLD_PLANK)
			}
			b.box([x, 1.28, axis], [0.18, 0.13, 0.96], TIMBER, 'z', true)
			b.box([x, 0.5, axis], [0.1, 0.12, 1.02], OLD_PLANK, 'z', true)
		}
		const bark: Paint = { skin: 'bark', color: 0x7d5e40, foot: 0.8 }
		b.at(0, high, axis, Math.PI / 2, () => {
			b.tube([[0, 0, -2.35], [0, 0, -1], [0, 0, cut]], () => r, 14, 3, bark)
			rings(b, [0, 0, -2.35], r, -1)
			// La parte già segata: due metà con la fessura in mezzo, tenute aperte da un cuneo.
			for (const s of SIDES) {
				const [gap, far] = [s * 0.026, 2.35]
				const rim = Array.from({ length: 8 }, (_, i): [number, number] => { const a = (i / 7) * Math.PI; return [gap + s * Math.sin(a) * r, Math.cos(a) * r] })
				for (let i = 0; i < 7; i++) {
					const side: P[] = [[...rim[i], cut], [...rim[i + 1], cut], [...rim[i + 1], far], [...rim[i], far]]
					b.poly(s > 0 ? side.reverse() : side, bark, [0, 0, 1])
				}
				const cheek: P[] = [[gap, -r, cut], [gap, -r, far], [gap, r, far], [gap, r, cut]]
				b.poly(s > 0 ? cheek : cheek.reverse(), { skin: 'plank', color: 0xdcb684 }, [0, 0, 1])
				const end = rim.map(([px, py]): P => [px, py, far])
				b.poly(s > 0 ? end.reverse() : end, { skin: 'bark', color: 0xd9b27c }, [1, 0, 0])
			}
			b.box([0, r - 0.16, 1.7], [0.06, 0.24, 0.12], { ...PLANK, color: 0xc8a068 }, 'y', true)
		})
		// La sega: la lama tesa in mezzo a un telaio di legno, con i denti verso il legno ancora intero.
		const [foot, head] = [0.78, 2.72]
		b.box([cut - 0.03, foot, axis], [0.11, head - foot, 0.012], steel, 'y')
		for (let i = 0; i < 26; i++) {
			const y = foot + 0.06 + i * ((head - foot - 0.12) / 26)
			for (const s of SIDES) b.poly((s > 0 ? [[cut - 0.085, y, axis + 0.006], [cut - 0.085, y + 0.07, axis + 0.006], [cut - 0.135, y + 0.012, axis + 0.004]] : [[cut - 0.085, y + 0.07, axis - 0.006], [cut - 0.085, y, axis - 0.006], [cut - 0.135, y + 0.012, axis - 0.004]]) as P[], steel)
		}
		for (const s of SIDES) b.box([cut - 0.03, foot, axis + s * 0.46], [0.075, head - foot, 0.06], PLANK, 'y')
		for (const y of [foot - 0.04, head - 0.05]) {
			b.box([cut - 0.03, y, axis], [0.1, 0.1, 1.2], { ...PLANK, color: 0x9a7146 }, 'z', true)
			// Le impugnature, da una parte e dall'altra.
			for (const s of SIDES) b.beam([cut - 0.28, y + 0.05, axis + s * 0.53], [cut + 0.22, y + 0.05, axis + s * 0.53], 0.045, 0.045, OLD_PLANK)
		}
		// Segatura sotto il taglio.
		b.blob([cut, 0.02, axis], [0.8, 0.24, 0.6], 2, 0.25, 4, { skin: 'soil', color: 0xdcb67e, foot: 0.75 })
	})
	// Una sega a due mani appesa al palo.
	b.at(3.8, 1.5, 2.47, 0, () => {
		b.box([-0.75, 0.1, 0], [1.5, 0.15, 0.012], steel, 'x', true)
		for (let i = 0; i < 24; i++) b.poly([[-1.47 + i * 0.06, 0.1, 0.004], [-1.44 + i * 0.06, 0.055, 0.004], [-1.41 + i * 0.06, 0.1, 0.004]], steel)
		for (const x of [-1.47, -0.03]) b.beam([x, 0.12, 0], [x, 0.42, 0], 0.045, 0.045, PLANK)
	})
	logs(b, [-1.9, 0.1, -0.4], Math.PI / 2, 4, 3.4)
	for (let i = 0; i < 7; i++) b.box([3.2, i * 0.13, 4.7], [3, 0.1, 1.1 - (i % 2) * 0.1], { ...PLANK, color: i % 2 ? 0xd2aa74 : 0xc39a64 })
}

/** Una pozza di acqua dolce tra i sassi, con il pozzo e il secchio. */
export function spring(b: Builder) {
	const shape = POND.shore
	// Da lontano bastano le macchie; da vicino sopra ci passa l'acqua vera, di `pondMesh`.
	const ring = (k: number, y: number) => Array.from({ length: 28 }, (_, i): P => [Math.sin((i / 28) * TAU) * shape((i / 28) * TAU) * k * 1.15, y, Math.cos((i / 28) * TAU) * shape((i / 28) * TAU) * k])
	for (const [k, y, color] of [[1, 0.1, 0x5f7f68], [0.9, 0.12, 0x4f9a94], [0.7, 0.14, 0x37848c], [0.42, 0.16, 0x246674]]) b.poly(ring(k, y), { skin: 'plain', color }, [1, 0, 0])
	const by = (a: number, k: number, y: number): P => [Math.sin(a) * shape(a) * k * POND.wide, y, Math.cos(a) * shape(a) * k]
	for (let i = 0; i < 46; i++) {
		const a = ((i + hash(i, 2) * 0.7) / 46) * TAU
		const s = 0.24 + hash(i, 4) ** 2 * 0.62
		b.blob(by(a, 1.02 + hash(i, 3) * 0.05 + s * 0.06, 0.05), [s * (0.9 + hash(i, 8) * 0.5), s * 0.72, s], 1, 0.6, i, { skin: 'rock', color: [0x99948a, 0x7f8276, 0x8a8068][i % 3], foot: 0.6 })
		// Sui sassi più grandi cresce il muschio.
		if (s > 0.55) b.blob(by(a, 1.03 + s * 0.06, 0.05 + s * 0.5), [s * 0.5, s * 0.2, s * 0.46], 1, 0.5, i + 50, { skin: 'plaster', color: 0x5d7a34, foot: 0.7 })
	}
	// Ghiaia sparsa, dentro l'acqua bassa e fuori.
	for (let i = 0; i < 60; i++) {
		const s = 0.07 + hash(i, 14) * 0.1
		b.blob(by(hash(i, 12) * TAU, 0.9 + hash(i, 13) * 0.26, 0.16), [s, s * 0.6, s], 0, 0.5, i, { skin: 'rock', color: i % 2 ? 0xa39c8c : 0x77736a })
	}
	// Ninfee: foglie a galla con lo spicchio aperto, qualcuna in fiore.
	for (let i = 0; i < 15; i++) {
		const a = (i < 9 ? 4.4 : 0.9) + (hash(i, 21) - 0.5) * 1.3
		const [x, , z] = by(a, 0.52 + hash(i, 22) * 0.34, 0)
		const [r, turn] = [0.24 + hash(i, 23) * 0.2, hash(i, 24) * TAU]
		const pad = Array.from({ length: 10 }, (_, k): P => {
			const t = turn + 0.25 + (k / 9) * (TAU - 0.5)
			return [x + Math.sin(t) * r, POND.level + 0.035 + (k % 2) * 0.012, z + Math.cos(t) * r]
		})
		b.leaf([[x, POND.level + 0.025, z], ...pad], [0, 1, 0], 'plain', [0x5d8f3c, 0x4b7d38, 0x7a9a42][i % 3], new Array(11).fill(0), [0.7, ...new Array(10).fill(1.05)])
		if (i % 4 === 1)
			for (let k = 0; k < 9; k++) {
				const t = k * 2.4
				const [s, c, out, up] = [Math.sin(t), Math.cos(t), k < 5 ? 0.17 : 0.09, k < 5 ? 0.1 : 0.17]
				const y = POND.level + 0.05
				b.leaf([[x, y, z], [x + s * out * 0.6 + c * 0.05, y + up * 0.6, z + c * out * 0.6 - s * 0.05], [x + s * out, y + up, z + c * out], [x + s * out * 0.6 - c * 0.05, y + up * 0.6, z + c * out * 0.6 + s * 0.05]], [s * 0.4, 1, c * 0.4], 'plain', i % 8 === 1 ? 0xf4b8c8 : 0xfaf3ea, [0, 0, 0, 0], [0.75, 1, 1.15, 1])
			}
	}
	for (let i = 0; i < 16; i++) {
		const a = 2.6 + hash(i, 5) * 2.2
		const r = shape(a) * (0.86 + hash(i, 6) * 0.1)
		const [x, z, h] = [Math.sin(a) * r * 1.15, Math.cos(a) * r, 0.8 + hash(i, 7) * 0.7]
		b.leaf([[x - 0.05, 0, z], [x + 0.05, 0, z], [x + 0.12, h, z + 0.1]], [0, 1, 0.3], 'plain', 0x7c9a44, [0, 0, 0.12], [0.5, 0.5, 1.1])
		if (i % 3 === 0) b.lathe([x + 0.1, h * 0.8, z + 0.08], [[0.05, 0], [0.06, 0.24], [0.02, 0.28]], 5, { skin: 'plain', color: 0x6b4426 })
	}
	b.at(6, 0, 2.6, 0, () => {
		b.lathe([0, -0.6, 0], [[1.15, 0], [1.1, 1.5], [0.8, 1.52], [0.78, 1.1]], 12, STONE, false)
		b.lathe([0, 0.5, 0], [[0.8, 0], [0.8, 0.02]], 12, { skin: 'plain', color: 0x1f5564 })
		for (const s of SIDES) b.box([s * 1.05, 0.6, 0], [0.18, 2.2, 0.18], TIMBER, 'y')
		b.at(0, 0, 0, 0, () => gable(b, 2.1, 1.5, 2.8, 0.75, { skin: 'tile', color: 0x86503a }, OLD_PLANK, 0.3))
		b.beam([-1.2, 2.2, 0], [1.2, 2.2, 0], 0.16, 0.16, TIMBER)
		b.beam([0, 2.2, 0], [0, 1.45, 0], 0.03, 0.03, { skin: 'plain', color: 0xc2ab7c })
		b.lathe([0, 1.1, 0], [[0.18, 0], [0.24, 0.36]], 8, { skin: 'plank', color: 0x96663a })
	})
	cask(b, [4.6, 0, 4.3])
	cask(b, [5.4, 0, 4.7])
}

/** La galleria della miniera: metà larghezza, altezza, dove comincia e dove si perde nel buio. */
const SHAFT = { half: 1.5, tall: 3.1, from: 1.7, to: -4.6 }
/** Fin dove arrivano i binari fuori dalla miniera, e fin dove il carrello rientra per sparire. */
export const RAILS = { out: 8, in: -5.8 }
/** La galleria sale appena, come il terreno: altrimenti il prato coprirebbe i binari. */
export const climb = (z: number) => Math.max(0, SHAFT.from + 0.6 - z) * 0.09

/** Un'altura di roccia con la galleria scavata dentro, puntellata, i binari e i mucchi di minerale. Il carrello si muove, quindi lo disegna `IslandLife`. */
export function mine(b: Builder, gold = false) {
	const rock: Paint = { skin: 'rock', color: 0x7f7a73, foot: 0.4 }
	const { half, tall, from, to } = SHAFT
	const slabs: [P, P][] = [
		[[0, 0.8, -5.4], [7, 6.2, 4.8]], [[-5.2, 0.2, -3.4], [4, 4.4, 3.8]], [[5.4, 0, -3.6], [4.1, 3.8, 3.8]], [[-2.3, 4, -3.2], [3.1, 2.4, 2.6]], [[2.4, 3.9, -3.1], [2.9, 2.2, 2.6]],
		[[-8.6, -0.4, -4.4], [2.7, 2.3, 2.5]], [[8.6, -0.5, -5], [2.9, 2.2, 2.7]], [[2.5, -0.4, -9], [4.4, 3, 2.9]],
		// Le spalle e il cappello di roccia che stringono l'ingresso: il legno sta dentro, non davanti.
		[[-3.1, 0.4, 0.1], [2, 3.4, 2.3]], [[3.2, 0.3, 0], [2.1, 3, 2.2]], [[0.2, 4.3, -0.3], [2.9, 1.6, 2]], [[-4.6, -0.3, 1.7], [1.5, 1.5, 1.3]], [[4.8, -0.3, 1.5], [1.4, 1.2, 1.3]],
	]
	b.tunnel(half + 0.12, tall + 0.24, to - 0.3, () => {
		for (const [i, [at, size]] of slabs.entries()) b.blob(at, size, i < 5 || (i > 7 && i < 11) ? 4 : 3, 0.34, i * 1.7 + 2, rock)
	})
	// Dentro: pareti di roccia e assi che si perdono nel buio, un tratto alla volta.
	const steps = 6
	for (let i = 0; i < steps; i++) {
		const [z0, z1] = [i, i + 1].map(k => from + ((to - from) * k) / steps)
		const light = Math.max(0.01, 1 - i / 3) ** 2
		const dim = (color: P): P => color.map(v => v * light) as P
		const wall: Paint = { skin: 'rock', color: dim([0.2, 0.18, 0.16]) }
		for (const s of SIDES) {
			const side: P[] = [[s * (half + 0.06), -0.3, z0], [s * (half + 0.06), -0.3, z1], [s * (half + 0.06), tall + 0.2, z1], [s * (half + 0.06), tall + 0.2, z0]]
			b.poly(s > 0 ? side.reverse() : side, wall)
		}
		b.poly([[-half - 0.2, 0.03 + climb(z0), z0], [half + 0.2, 0.03 + climb(z0), z0], [half + 0.2, 0.03 + climb(z1), z1], [-half - 0.2, 0.03 + climb(z1), z1]], { skin: 'soil', color: dim([0.24, 0.16, 0.09]) })
		b.poly([[-half - 0.2, tall + 0.2, z1], [half + 0.2, tall + 0.2, z1], [half + 0.2, tall + 0.2, z0], [-half - 0.2, tall + 0.2, z0]], wall)
		if (i % 2 || i > 4) continue
		// I puntelli, uno ogni due tratti: il primo regge l'ingresso.
		const post: Paint = { skin: 'bark', color: dim([0.13, 0.075, 0.035]) }
		for (const s of SIDES) b.beam([s * (half + 0.06), -0.4, z0 - 0.2], [s * (half - 0.12), tall, z0 - 0.2], 0.36, 0.36, post)
		b.box([0, tall - 0.18, z0 - 0.2], [half * 2 + 0.5, 0.4, 0.4], post)
	}
	b.poly([[-half - 0.2, 0, to], [half + 0.2, 0, to], [half + 0.2, tall + 0.2, to], [-half - 0.2, tall + 0.2, to]], { skin: 'plain', color: 0x020202 })
	// Le saette che rinforzano l'architrave, e i sassi franati ai lati.
	for (const s of SIDES) b.beam([s * (half - 0.05), tall - 0.95, from - 0.18], [s * (half - 0.8), tall - 0.1, from - 0.18], 0.2, 0.2, TIMBER)
	for (let i = 0; i < 16; i++) {
		const s = i % 2 ? 1 : -1
		const r = 0.2 + hash(i, 4) * 0.42
		b.blob([s * (half + 0.5 + hash(i, 1) * 2.6), r * 0.3, from + 0.2 + hash(i, 2) * 1.7], [r * 1.2, r, r], 1, 0.3, i + 40, { ...rock, foot: 0.55 })
	}
	lantern(b, [half - 0.42, tall - 0.87, from + 0.1])
	b.beam([half - 0.42, tall - 0.55, from + 0.1], [half - 0.42, tall - 0.18, from + 0.1], 0.04, 0.04, IRON)
	b.lamp([half - 0.42, tall - 0.85, from + 0.24], 0.22, 0.3)
	for (let z = to + 0.6; z < RAILS.out + 0.4; z += 0.72) b.box([0, climb(z) - 0.06, z], [1.7, 0.12, 0.26], z < 0.7 ? { ...OLD_PLANK, color: z < -0.4 ? 0x120d08 : 0x4a3827 } : OLD_PLANK)
	for (const s of SIDES) {
		b.beam([s * 0.52, 0.11, SHAFT.from + 0.6], [s * 0.52, 0.11, RAILS.out + 0.3], 0.08, 0.1, { skin: 'plain', color: 0x8b8f94 })
		b.beam([s * 0.52, 0.11 + climb(to), to], [s * 0.52, 0.11, SHAFT.from + 0.6], 0.08, 0.1, { skin: 'plain', color: 0x24262a })
		// Il fermo in fondo ai binari.
		b.beam([s * 0.52, 0, RAILS.out + 0.75], [s * 0.52, 0.7, RAILS.out + 0.45], 0.16, 0.16, TIMBER)
	}
	b.box([0, 0.5, RAILS.out + 0.42], [1.5, 0.22, 0.2], TIMBER)
	for (const [x, z, k] of [[6.4, 7, 1], [-7, 6.8, 0.85]])
		for (let i = 0; i < 9; i++) {
			const a = i * 2.4
			const r = Math.sqrt(i) * 0.5 * k
			b.blob([x + Math.sin(a) * r, 0.62 * k - r * 0.35, z + Math.cos(a) * r], [0.62 * k, 0.5 * k, 0.6 * k], 1, 0.7, i, { skin: 'rock', color: gold ? (i % 3 ? 0x8a7a5a : 0xe6b840) : i % 3 ? 0x6f7a84 : 0xb07a4e })
		}
}

/** Il carrello della miniera, con le ruote sui binari. */
export function cart(b: Builder) {
	for (const s of SIDES) {
		b.poly(s > 0 ? [[0.62, 0.95, 0.88], [0.62, 0.95, -0.88], [0.46, 0.3, -0.7], [0.46, 0.3, 0.7]].reverse() as P[] : [[-0.62, 0.95, 0.88], [-0.62, 0.95, -0.88], [-0.46, 0.3, -0.7], [-0.46, 0.3, 0.7]], { ...OLD_PLANK, foot: 0.75 }, [0, 0, 1])
		b.poly(s > 0 ? [[-0.46, 0.3, 0.7], [0.46, 0.3, 0.7], [0.62, 0.95, 0.88], [-0.62, 0.95, 0.88]] : [[0.46, 0.3, -0.7], [-0.46, 0.3, -0.7], [-0.62, 0.95, -0.88], [0.62, 0.95, -0.88]], { ...OLD_PLANK, foot: 0.75 })
		b.box([s * 0.62, 0.88, 0], [0.09, 0.12, 1.86], IRON, 'z', true)
		b.box([0, 0.88, s * 0.88], [1.3, 0.12, 0.09], IRON, 'x', true)
		for (const z of [-0.45, 0.45]) b.at(s * 0.52, 0.27, z, 0, () => b.lathe([0, 0, 0], [[0.02, -0.05], [0.22, -0.05], [0.22, 0.05], [0.02, 0.05]], 10, IRON), [0, Math.PI / 2])
	}
	b.box([0, 0.3, 0], [0.92, 0.06, 1.4], { ...OLD_PLANK, color: 0x4a3827 })
}
/** Il minerale nel carrello, bianco: prende il colore di ciò che si scava. */
export const ore = (b: Builder) => {
	// Pezzi di ogni misura: quelli grossi sotto, gli scarti e la polvere sopra e negli angoli.
	b.box([0, 0.62, 0], [0.96, 0.2, 1.42], { skin: 'gravel', color: 0x9a8a80 })
	for (let i = 0; i < 46; i++) {
		const [x, z] = [(hash(i, 1) - 0.5) * 0.92, (hash(i, 3) - 0.5) * 1.4]
		const size = 0.075 + hash(i, 5) ** 2 * 0.1
		b.blob([x, 0.8 + 0.24 * (1 - (x / 0.5) ** 2) * (1 - (z / 0.8) ** 2) + hash(i, 2) * 0.03, z], [size, size * 0.8, size * 0.95], 0, 0.45, i, { skin: i % 5 ? 'rock' : 'iron', color: [0xffffff, 0xd8c8bc, 0xb8a498, 0xf0e4da][i % 4], foot: 0.6 })
	}
}

/** Una canna di ferro colato lunga `long`, dalla culatta alla bocca lungo `y`: bottone, rinforzi, modanature e l'anima buia. */
export function barrel(b: Builder, long: number, thick = 1) {
	const at = (r: number, t: number): [number, number] => [r * thick, t * long]
	b.lathe([0, 0, 0], [at(0.02, -0.12), at(0.07, -0.105), at(0.085, -0.075), at(0.06, -0.05), at(0.06, -0.035), at(0.2, -0.015), at(0.265, 0), at(0.275, 0.02), at(0.25, 0.035), at(0.246, 0.2), at(0.27, 0.21), at(0.27, 0.235), at(0.228, 0.25), at(0.208, 0.44), at(0.232, 0.45), at(0.232, 0.475), at(0.196, 0.49), at(0.162, 0.86), at(0.18, 0.87), at(0.18, 0.885), at(0.168, 0.895), at(0.212, 0.955), at(0.214, 0.985), at(0.19, 1), at(0.11, 1), at(0.1, 0.93)], 18, IRON, false)
	b.lathe([0, 0, 0], [at(0.02, 0.92), at(0.105, 0.925)], 12, SOOTY)
	// Il focone, sopra la culatta.
	b.box([0, 0.08 * long, -0.25 * thick], [0.07, 0.1, 0.05], IRON)
}

/** Una palla di ferro, ruvida di fusione. */
export const shot = (b: Builder, [x, y, z]: P, r: number, seed: number) => b.blob([x, y, z], [r, r, r], 2, 0.05, seed, IRON)

/** Un cannone sul suo affusto, puntato verso `z`. */
function gun(b: Builder, [x, y, z]: P) {
	b.at(x, y, z, 0, () => {
		b.box([0, 0.2, -0.1], [0.62, 0.34, 1.3], { ...OLD_PLANK, color: 0x7a4a34 }, 'z')
		for (const s of SIDES) for (const w of [-0.5, 0.35]) b.at(s * 0.36, 0.2, w, 0, () => b.lathe([0, 0, 0], [[0.2, -0.05], [0.2, 0.05]], 9, TIMBER), [0, Math.PI / 2])
		b.at(0, 0.72, -0.7, 0, () => barrel(b, 2.1), [Math.PI / 2, 0])
		// Gli orecchioni e le bande che li fermano all'affusto.
		b.beam([-0.36, 0.7, 0.05], [0.36, 0.7, 0.05], 0.12, 0.12, IRON)
		for (const s of SIDES) b.box([s * 0.27, 0.5, 0.05], [0.09, 0.3, 0.2], IRON)
	})
}

/** Fonderia con la forgia accesa e una fila di cannoni pronti. */
export function arsenal(b: Builder) {
	workshop(b, 8.4, 5.2, 3.7, { skin: 'stone', color: 0x9f988c, foot: 0.6 }, 0x51535a)
	smokestack(b, 0x857f77)
	b.at(1.2, 0, 2.6, 0, () => fireplace(b, 1.7, 1.55))
	b.lathe([1.2, 0, 4.4], [[0.36, 0], [0.3, 0.55]], 10, { skin: 'bark', color: 0x6a5039 })
	anvil(b, [1.2, 0.55, 4.4])
	b.at(-2, 0.3, 2.6, 0, () => door(b, 1.2, 2.1))
	for (const x of [-5.4, -3.2, 3.6, 5.8]) gun(b, [x, 0, 5.4])
	for (const [x, y, z] of [[0, 0, 0], [0.32, 0, 0], [0.64, 0, 0], [0.16, 0, 0.28], [0.48, 0, 0.28], [0.16, 0.26, 0.12], [0.48, 0.26, 0.12], [0.32, 0.52, 0.16]]) shot(b, [-0.9 + x, y + 0.16, 5.6 + z], 0.17, x * 9 + y)
}

/** Un letto di carboni: neri sopra, roventi sotto e in mezzo, con qualche lingua di fuoco. */
export function coals(b: Builder, w: number, d: number, seed: number) {
	b.blob([0, 0, 0], [w * 0.48, 0.07, d * 0.46], 1, 0.2, seed, { skin: 'molten', color: 0xff6a1c })
	for (let i = 0; i < 26; i++) {
		const [x, z] = [(hash(i, seed) - 0.5) * w * 0.94, (hash(i, seed + 1) - 0.5) * d * 0.9]
		const size = 0.055 + hash(i, seed + 2) * 0.05
		// Verso il centro ardono, ai bordi sono già spenti.
		const hot = Math.hypot(x / w, z / d) < 0.3 ? hash(i, seed + 3) < 0.62 : hash(i, seed + 3) < 0.2
		const high = 0.05 + 0.07 * (1 - Math.min(1, Math.hypot(x / w, z / d) * 2))
		b.blob([x, high, z], [size * 1.2, size, size], 0, 0.35, i + seed, hot ? { skin: 'molten', color: i % 2 ? 0xff8a2c : 0xff5a14 } : { skin: 'rock', color: i % 3 ? 0x2a2523 : 0x4a413c })
	}
	for (let i = 0; i < 5; i++) {
		const [x, z, tall] = [(i - 2) * w * 0.13, (hash(i, seed + 5) - 0.6) * d * 0.4, 0.22 + hash(i, seed + 6) * 0.26]
		b.tube([[x, 0.06, z], [x + 0.03, tall * 0.55, z], [x - 0.03 + (i % 2) * 0.05, tall, z]], t => 0.062 * (1 - t) ** 0.8 + 0.004, 5, 5, { skin: 'molten', color: i % 2 ? 0xffb040 : 0xff8a28 })
	}
}

/** Un focolare che sporge dal muro: spalle di pietra, arco di conci, cappa annerita e dentro la brace. `w` e `h` sono la bocca. */
function fireplace(b: Builder, w: number, h: number, lit = true) {
	const deep = 0.62
	const side = 0.34
	const floor = Math.min(0.5, h * 0.36)
	const spring = h * 0.62
	b.box([0, 0, 0.02], [w, h * 1.12, 0.06], SOOTY)
	// Il piano del fuoco, con la sua lastra che sporge.
	b.box([0, -0.4, deep / 2], [w, floor + 0.36, deep], STONE)
	b.box([0, floor - 0.04, deep / 2 + 0.04], [w + 0.1, 0.09, deep + 0.08], { skin: 'block', color: 0x6d665e })
	for (const s of SIDES) {
		const rows = 5
		for (let i = 0; i < rows; i++) b.stone([s * (w / 2 + side / 2), (i * spring) / rows, deep / 2], [side + (i % 2) * 0.05, spring / rows, deep + (i % 2) * 0.04], i * 7 + s * 3, i % 2 ? 0x8f887d : 0x9f988c)
	}
	// I conci dell'arco girano attorno alla bocca, più scuri dove il fumo li lambisce.
	const n = 9
	const rise = h - spring
	for (let i = 0; i < n; i++) {
		const a = -Math.PI / 2 + ((i + 0.5) / n) * Math.PI
		const [x, y] = [Math.sin(a) * (w / 2 + side / 2), spring + Math.cos(a) * (rise + side / 2)]
		b.at(x, y, deep / 2, 0, () => b.box([0, -side / 2, 0], [(Math.PI * (w / 2 + rise + side)) / 2 / n + 0.02, side, deep + (i === 4 ? 0.1 : (i % 2) * 0.04)], { skin: 'block', color: i % 2 ? 0x7d766c : 0x8d867b }), [0, -Math.atan2(Math.sin(a) * rise, Math.cos(a) * (w / 2))])
	}
	// La cappa: una lastra inclinata che porta il fumo nel muro.
	b.box([0, h + side * 0.8, 0.2], [w + side * 1.6, 0.3, 0.42], { ...STONE, color: 0x857d72 })
	if (!lit) return
	b.at(0, floor + 0.05, deep * 0.52, 0, () => coals(b, w * 0.86, deep * 0.85, Math.round(w * 10)))
	b.glow([0, floor + 0.12, deep + 0.02], w * 0.6, 0.12)
}

/** Un'incudine: corno, piano, vita stretta e base. */
export function anvil(b: Builder, [x, y, z]: P) {
	b.at(x, y, z, 0, () => {
		b.forged([[0, 0.46, 0.32], [0.045, 0.46, 0.32], [0.09, 0.27, 0.21], [0.14, 0.24, 0.18], [0.205, 0.42, 0.24]].map(([y, w, d]) => ({ y, w, d, x: 0.02 })), 0.035, IRON)
		b.box([0.04, 0.2, 0], [0.62, 0.13, 0.26], IRON)
		b.tube([[-0.25, 0.265, 0], [-0.42, 0.275, 0], [-0.58, 0.31, 0]], t => 0.1 - t * 0.085, 9, 5, IRON)
		b.box([0.04, 0.325, 0], [0.6, 0.02, 0.24], { skin: 'iron', color: 0x8a8f96 })
	})
}

/** Una tettoia aperta su quattro pali. */
function shed(b: Builder, w: number, d: number, tall: number, roof: Paint) {
	for (const x of SIDES) for (const z of SIDES) b.box([(x * w) / 2, -ROOTS, (z * d) / 2], [0.26, ROOTS + tall, 0.26], TIMBER, 'y')
	for (const z of SIDES) b.box([0, tall - 0.2, (z * d) / 2], [w + 0.2, 0.24, 0.24], TIMBER)
	gable(b, w, d, tall, d * 0.32, roof, OLD_PLANK, 0.45)
}

export function sack(b: Builder, [x, y, z]: P, seed: number, color = 0xb89a68) {
	const [lean, turn, tone] = [(hash(seed, 1) - 0.5) * 0.22, hash(seed, 2) * TAU, 0.88 + hash(seed, 3) * 0.2]
	const jute: Paint = { skin: 'cloth', color }
	const at = (y: number, rx: number, rz: number, light = 1, dx = 0) => ({ y, rx, rz, x: dx + lean * y * 0.5, light: light * tone })
	b.at(x, y, z, turn, () => {
		// Pieno e pesante: si allarga dove poggia, fa la pancia, e in alto si stringe a pieghe verso lo spago.
		b.loft([at(0.68, 0.17, 0.15, 1.12, 0.02), at(0.6, 0.1, 0.085, 0.95), at(0.555, 0.07, 0.06, 0.6), at(0.52, 0.12, 0.1, 0.82), at(0.45, 0.215, 0.175, 0.96), at(0.33, 0.29, 0.235), at(0.18, 0.318, 0.262, 0.98), at(0.07, 0.31, 0.258, 0.78), at(0, 0.25, 0.2, 0.5)], 22, jute, { folds: 0.2, waves: 8 })
		b.lathe([lean * 0.28, 0.535, 0], [[0.085, 0], [0.092, 0.018], [0.082, 0.04]], 10, { skin: 'bark', color: 0xd0b27a }, false)
		// La cucitura lungo il fianco, a punti grossi, e gli angoli in basso che spuntano come orecchie.
		for (let i = 0; i < 7; i++) {
			const t = i / 6
			const out = 0.235 + 0.075 * Math.sin(Math.PI * (0.15 + t * 0.7))
			b.beam([out + lean * t * 0.2, 0.08 + t * 0.34, -0.018], [out + lean * t * 0.2, 0.11 + t * 0.34, 0.018], 0.014, 0.014, { skin: 'plain', color: 0x6a5232 })
		}
		for (const s of SIDES) b.blob([s * 0.27, 0.055, s * 0.05], [0.09, 0.05, 0.07], 1, 0.15, seed, jute)
	})
}

/** Un banco di legno. */
function bench(b: Builder, w: number, d: number) {
	for (const x of SIDES) for (const z of SIDES) b.box([x * (w / 2 - 0.12), -0.3, z * (d / 2 - 0.1)], [0.14, 1.1, 0.14], TIMBER, 'y')
	b.box([0, 0.8, 0], [w, 0.12, d], PLANK)
}

/** Dove stanno le quattro forme in cui si cola il metallo, di lato. */
export const MOLDS = [-2.96, -2.32, -1.68, -1.04]
/** Il fuoco nella bocca dell'altoforno: braci e lingue di fiamma. */
export function fire(b: Builder) {
	const hot: Paint = { skin: 'molten', color: 0xff7a22 }
	b.box([-2, 0.18, 2.2], [1.04, 0.5, 0.12], hot)
	for (let i = 0; i < 5; i++) {
		const x = -2.42 + i * 0.21
		const tall = 0.42 + hash(i, 4) * 0.4
		b.poly([[x - 0.12, 0.66, 2.24], [x + 0.12, 0.66, 2.24], [x + (hash(i, 7) - 0.5) * 0.12, 0.66 + tall, 2.22]], { ...hot, color: i % 2 ? 0xffb040 : 0xff7a22 })
	}
}
/** Il metallo fuso: dalla bocca del forno scende nel canale e si allarga davanti alle forme. */
export function pour(b: Builder) {
	const metal: Paint = { skin: 'molten', color: 0xff8a2a }
	b.poly([[-2.19, 0.38, 4.3], [-1.81, 0.38, 4.3], [-1.81, 0.68, 2.2], [-2.19, 0.68, 2.2]], metal)
	b.poly([[-2.19, 0.14, 4.36], [-1.81, 0.14, 4.36], [-1.81, 0.38, 4.3], [-2.19, 0.38, 4.3]], metal)
	b.poly([[-3.46, 0.14, 4.66], [-0.54, 0.14, 4.66], [-0.54, 0.14, 4.2], [-3.46, 0.14, 4.2]], metal)
}
/** I nove lingotti di una forma, tanti quanti se ne porta via una persona. Bianchi: il colore dice quanto sono ancora caldi. */
export const casting = (b: Builder) => {
	for (const x of [-1, 0, 1]) for (const z of [-1, 0, 1]) ingot(b, [x * 0.142, 0, z * 0.37], 0.136, 0.1, 0.355, { skin: 'iron', color: 0xffffff })
}

/** Fonderia: un altoforno a cono con la colata, la tettoia dell'incudine e i lingotti in pila. */
export function smelter(b: Builder) {
	const brick: Paint = { skin: 'stone', color: 0x94705c, foot: 0.55 }
	b.masonry([-2, -ROOTS, -0.4], [[2.75, 0], [2.6, ROOTS + 0.8], [2.35, ROOTS + 1], [1.35, ROOTS + 6.4], [1.6, ROOTS + 6.8], [1.6, ROOTS + 7.3]], brick, 3, 0.42, false)
	mouth(b, [-2, 7.3, -0.4], 1.6, 1.15)
	for (const y of [2.6, 4.6]) b.lathe([-2, y, -0.4], [[2.57 - y * 0.185, 0], [2.54 - y * 0.185, 0.22]], 14, IRON, false)
	b.at(-2, 0.1, 2.1, 0, () => fireplace(b, 1.3, 1.3, false))
	// Il fuoco nella bocca lo accende `Forge` quando si lavora.
	// Il canale in discesa, che si apre sulle forme. Il metallo che ci cola dentro lo disegna `Forge`, come i lingotti sotto la tettoia.
	const clay: Paint = { ...STONE, color: 0x6d665e }
	for (const s of SIDES) b.beam([-2 + s * 0.27, 0.62, 2.3], [-2 + s * 0.27, 0.32, 4.3], 0.16, 0.3, clay)
	b.beam([-2, 0.44, 2.3], [-2, 0.14, 4.3], 0.5, 0.12, { ...clay, color: 0x2a2422 })
	for (const z of [2.7, 3.6]) b.box([-2, -0.3, z], [0.9, 0.55, 0.3], clay)
	b.box([-2, 0, 4.42], [3.1, 0.1, 0.5], { ...clay, color: 0x2a2422 })
	b.box([-2, 0, 4.72], [3.3, 0.24, 0.12], clay)
	for (const x of [-3.55, -0.45]) b.box([x, 0, 4.42], [0.14, 0.24, 0.6], clay)
	b.box([-2, -0.08, 5.45], [3.3, 0.16, 1.4], { skin: 'soil', color: 0x8a7458 })
	for (const x of [...MOLDS.map(m => m - 0.32), MOLDS[3] + 0.32]) b.box([x, 0, 5.45], [0.12, 0.26, 1.25], clay, 'z')
	b.at(3.1, 0, -0.2, 0, () => {
		shed(b, 4.6, 4.2, 2.9, { skin: 'tile', color: 0x51535a })
		b.lathe([-0.6, 0, 0.8], [[0.36, 0], [0.3, 0.55]], 8, { skin: 'bark', color: 0x6a5039 })
		anvil(b, [-0.6, 0.55, 0.8])
	})
	for (let i = 0; i < 8; i++) b.blob([-5.4 + hash(i, 1) * 1.5, 0.2 + hash(i, 2) * 0.35, 2 + hash(i, 3) * 1.6], [0.5, 0.42, 0.5], 1, 0.7, i, { skin: 'rock', color: i % 3 ? 0x6f7a84 : 0xb07a4e })
}

/** Forno del pane: casetta chiara, la cupola di mattoni accesa e le gallette sul banco. */
export function bakery(b: Builder) {
	const wall: Paint = { skin: 'plaster', color: 0xf0dcb0, foot: 0.65 }
	b.at(-1.8, 0, -0.6, 0, () => workshop(b, 5.6, 4.4, 2.9, wall, 0xb8763a))
	b.at(-1.8, 0.3, 1.65, 0, () => door(b, 1.1, 1.8))
	b.masonry([3, -ROOTS, 0], [[2.2, 0], [2.1, ROOTS + 0.9]], STONE, 6, 0.44)
	b.masonry([3, 0.9, 0], [[1.95, 0], [1.85, 0.7], [1.4, 1.4], [0.7, 1.85], [0.25, 1.95]], { color: 0xc07a58, foot: 0.7 }, 7, 0.32)
	b.masonry([3, 2.2, -0.7], [[0.5, 0], [0.42, 2.4], [0.56, 2.5], [0.56, 2.75]], { color: 0xa8644c }, 8, 0.3, false)
	mouth(b, [3, 4.95, -0.7], 0.56, 0.38)
	b.at(3, 0.85, 1.85, 0, () => fireplace(b, 1, 0.75))
	b.at(0.7, 0, 4, 0, () => {
		bench(b, 3.6, 1.1)
		// Filoni e pagnotte tonde, ancora infarinati, su un telo.
		b.box([0, 0.93, 0], [3.3, 0.012, 0.96], { skin: 'cloth', color: 0xe8dcc0 })
		for (let i = 0; i < 5; i++) loaf(b, [-1.42 + i * 0.3, 0.94, (hash(i, 3) - 0.5) * 0.06], [0.25, 0.2, 0.72], (hash(i, 4) - 0.5) * 0.12, i)
		for (let i = 0; i < 7; i++) loaf(b, [0.22 + (i % 4) * 0.4 + (i > 3 ? 0.2 : 0), 0.94, i > 3 ? 0.24 : -0.22], [0.36, 0.22, 0.38], hash(i, 6) * 3, i + 1)
	})
	for (const [i, [x, y, z]] of ([[-4.2, 0, 2.6], [-3.5, 0, 2.8], [-3.9, 0.55, 2.7], [-4.6, 0, 3.3]] as P[]).entries()) sack(b, [x, y, z], i, 0xf3ead6)
}

/** Affumicatoio per le razioni: un fienile di assi scure con lo sfiato sul colmo e il pesce appeso. */
export function smokehouse(b: Builder) {
	const boards: Paint = { skin: 'plank', color: 0x6d4c34, foot: 0.6 }
	b.box([0, -ROOTS, -0.8], [6.8, ROOTS + 0.4, 4.6], STONE)
	b.box([0, 0.4, -0.8], [6.6, 3, 4.4], boards, 'y')
	b.at(0, 0, -0.8, 0, () => gable(b, 6.6, 4.4, 3.4, 2.1, { skin: 'plank', color: THATCH }, boards, 0.45))
	b.box([0, 4.9, -0.8], [2.6, 1, 1], { ...boards, color: 0x3a2a1f })
	b.at(0, 0, -0.8, 0, () => gable(b, 2.8, 1.3, 5.9, 0.6, { skin: 'plank', color: THATCH }, boards, 0.25))
	b.at(0, 0.3, 1.42, 0, () => door(b, 1.5, 2.1))
	for (const s of SIDES)
		b.at(s * 3.9, 0, 3.6, s * 0.25, () => {
			for (const x of SIDES) b.box([x * 1.5, -0.4, 0], [0.16, 2.6, 0.16], TIMBER, 'y')
			for (const y of [2, 1.2]) {
				b.beam([-1.65, y, 0], [1.65, y, 0], 0.09, 0.09, TIMBER)
				// I pesci pendono dalla coda, legati con lo spago, ognuno girato un po' a modo suo.
				for (let i = 0; i < 7; i++) {
					const [x, long] = [-1.29 + i * 0.43, 0.6 + hash(i, y * 9) * 0.1]
					b.beam([x, y + 0.05, 0], [x, y - 0.14, 0], 0.018, 0.018, { skin: 'plain', color: 0xc2ab7c })
					b.at(x, y - 0.1 - long * 0.5, 0, 0.25 + (hash(i, y * 7) - 0.5) * 0.9, () => fish(b, long, i), [Math.PI / 2, 0])
				}
			}
		})
	crate(b, [-1.2, 0, 4.2], 0.85, 0.2)
	crate(b, [-0.2, 0, 4.4], 0.85, -0.1)
	crate(b, [-0.7, 0.85, 4.3], 0.7, 0.4)
	cask(b, [1, 0, 4.2], 1.1)
}

/**
 * Un telo steso su una corda: pende a cavallo, davanti lungo e dietro più corto, si affloscia tra una molletta e l'altra
 * e scende a pieghe che si allargano verso l'orlo.
 */
function drape(b: Builder, [x, y, z]: P, wide: number, long: number, color: number, seed: number) {
	const [cols, rows] = [18, 9]
	const paint: Paint = { skin: 'cloth', color }
	const sag = (u: number) => 0.05 * Math.sin(u * Math.PI * 3) ** 2
	for (const [way, down] of [[1, long], [-1, long * 0.55]] as const) {
		const at = (i: number, j: number): P => {
			const [u, v] = [i / cols, j / rows]
			const fold = Math.sin(u * TAU * 3 + seed + v * 0.7) * 0.055 + Math.sin(u * TAU * 5.3 + seed * 2.1) * 0.022
			const narrow = 1 - 0.07 * Math.sin(Math.PI * Math.min(1, v * 1.4)) * (1 - v * 0.4)
			return [x + wide * (0.5 + (u - 0.5) * narrow), y + 0.03 - sag(u) * (1 - v) - v * down - Math.sin(u * TAU * 1.5 + seed) * 0.03 * v, z + way * (0.028 + 0.05 * Math.sqrt(v)) + fold * Math.min(1, 0.25 + v * 1.1) + 0.05 * v]
		}
		b.fabric(Array.from({ length: rows + 1 }, (_, j) => ({ light: 0.86 + 0.14 * (1 - j / rows), points: Array.from({ length: cols + 1 }, (_, i) => at(way > 0 ? i : cols - i, rows - j)), edge: cols, sway: (long * (rows - j)) / rows * 0.13 })), paint)
	}
	// Le mollette di legno.
	for (const u of [0.02, 0.34, 0.67, 0.98]) b.box([x + wide * u, y - 0.05, z], [0.035, 0.13, 0.09], { skin: 'plank', color: 0xc8a468 }, 'y', true)
}

/** Tessitoria: le vasche di tintura e le tele colorate stese al vento. */
export function weavery(b: Builder) {
	b.at(0, 0, -1.2, 0, () => workshop(b, 7.6, 4.6, 3.3, { skin: 'plaster', color: 0xe2d6c4, foot: 0.65 }, 0x4a6488))
	b.at(0, 0.3, 1.15, 0, () => door(b, 1.4, 2.1))
	const dyes = [0xb93f4a, 0x3f6fa8, 0xd8a53c]
	for (const [i, color] of dyes.entries()) {
		const x = -3.3 + i * 1.5
		b.lathe([x, -0.2, 2.6], [[0.6, 0], [0.66, 0.95], [0.58, 0.95], [0.56, 0.8]], 12, OLD_PLANK, false)
		b.lathe([x, 0.58, 2.6], [[0.58, 0], [0.58, 0.02]], 12, { skin: 'plain', color })
	}
	for (const [row, z] of [4, 5.6].entries()) {
		for (const x of [-3.6, 0, 3.6]) b.box([x, -0.4, z], [0.14, 2.9, 0.14], TIMBER, 'y')
		b.beam([-3.7, 2.4, z], [3.7, 2.4, z], 0.05, 0.05, { skin: 'plain', color: 0xc2ab7c })
		for (let i = 0; i < 4; i++) {
			const color = [0xf0e8d6, ...dyes][(i + row * 2) % 4]
			const x = -3.4 + i * 1.8
			drape(b, [x, 2.4, z], 1.5, 1.6 + hash(i, row) * 0.2, color, i + row * 4)
		}
	}
}

/** Zecca: pietra chiara, colonne davanti alla porta e l'oro in barre sotto gli occhi di tutti. */
export function mint(b: Builder) {
	const pale: Paint = { skin: 'stone', color: 0xd8cfba, foot: 0.65 }
	b.at(0, 0, -0.8, 0, () => workshop(b, 7, 4.8, 3.9, pale, 0x3f5f50))
	smokestack(b, 0xb0a58e)
	b.box([0.4, -0.4, 2.6], [4.6, 0.75, 2.2], STONE)
	const marble: Paint = { skin: 'block', color: 0xd8cfba, foot: 0.75 }
	for (const x of [-1.5, 0.4, 2.3]) {
		b.box([x, 0.35, 3.3], [0.62, 0.14, 0.62], marble)
		b.lathe([x, 0.49, 3.3], [[0.29, 0], [0.3, 0.05], [0.24, 0.12], [0.235, 0.9], [0.2, 2.4], [0.28, 2.5]], 16, marble)
		b.box([x, 2.98, 3.3], [0.6, 0.13, 0.6], marble)
	}
	// L'architrave e la cornice che sporge.
	b.box([0.4, 3.1, 2.7], [4.6, 0.26, 1.8], marble)
	b.box([0.4, 3.36, 2.72], [4.9, 0.11, 2.05], marble, 'x', true)
	b.at(0.4, 0.35, 1.65, 0, () => door(b, 1.3, 2))
	// L'insegna: una moneta in piedi sulla cornice, con il bordo rialzato e la croce dei pezzi da otto.
	b.box([0.4, 3.47, 3.45], [0.7, 0.1, 0.3], marble)
	b.at(0.4, 4.1, 3.39, 0, () => {
		b.lathe([0, 0, 0], [[0.55, 0], [0.56, 0.03], [0.56, 0.1], [0.53, 0.13], [0.48, 0.13], [0.47, 0.1]], 28, GOLD)
		for (const turn of [0, Math.PI / 2]) b.at(0, 0.1, 0, turn, () => b.box([0, 0, 0], [0.8, 0.025, 0.09], GOLD))
		for (let i = 0; i < 4; i++) b.blob([Math.sin(i * 1.571 + 0.785) * 0.25, 0.1, Math.cos(i * 1.571 + 0.785) * 0.25], [0.055, 0.03, 0.055], 1, 0, i, GOLD)
	}, [Math.PI / 2, 0])
	// Le barre appena colate, sul banco dove si pesano.
	b.at(4.7, 0, 3.4, 0, () => {
		bench(b, 2.3, 0.9)
		b.box([0, 0.925, 0], [2.1, 0.012, 0.74], { skin: 'cloth', color: 0x5a2430 })
		bars(b, [-0.62, 0.938, 0], 5, GOLD)
		bars(b, [0.12, 0.938, 0], 3, GOLD)
		bars(b, [0.76, 0.938, 0], 1, GOLD)
	})
}

/** Bottega del gioielliere: una casa elegante con la vetrina illuminata e una gemma come insegna. */
export function jeweller(b: Builder) {
	b.at(0, 0, -0.8, 0, () => workshop(b, 6.4, 4.6, 4.2, { skin: 'plaster', color: 0xe9dfe6, foot: 0.65 }, 0x5a4a78))
	b.at(-1.7, 0.3, 1.55, 0, () => door(b, 1.2, 2.1))
	b.box([1.3, 0.2, 2], [2.8, 0.7, 1], OLD_PLANK)
	b.at(1.3, 0.9, 2.45, 0, () => pane(b, 2.4, 1.6, null))
	b.box([1.3, 2.6, 2], [3, 0.2, 1.2], { skin: 'tile', color: 0x5a4a78 })
	b.box([-3.8, -0.4, 3.4], [0.2, 4, 0.2], TIMBER, 'y')
	b.beam([-3.8, 3.4, 3.4], [-2.4, 3.4, 3.4], 0.12, 0.12, TIMBER)
	for (const x of [-2.75, -2.45]) b.beam([x, 3.4, 3.4], [x, 3.12, 3.4], 0.03, 0.03, IRON)
	b.at(-2.6, 2.74, 3.4, 0.2, () => gem(b, [0, 0, 0], 0.44, GEMS[0]))
	b.at(1.4, 0, 4.2, 0, () => {
		bench(b, 2.6, 0.9)
		// Ogni pietra sta nel suo vassoio di velluto scuro, inclinata verso chi compra.
		b.box([0, 0.93, 0.02], [2.3, 0.05, 0.72], { ...OLD_PLANK, color: 0x5a3a26 }, 'x', true)
		b.box([0, 0.975, 0.02], [2.16, 0.012, 0.6], { skin: 'cloth', color: 0x2c2438 })
		for (let i = 0; i < 6; i++) b.at(-0.87 + i * 0.35, 1.045, (i % 2) * 0.26 - 0.1, i * 0.7, () => gem(b, [0, 0, 0], 0.115, GEMS[i], (['round', 'step', 'cushion', 'drop', 'round', 'cushion'] as const)[i]), [0.35, 0])
	})
}

/** Il deposito dei boscaioli: cataste di tronchi, un cavalletto e la capanna degli attrezzi. */
export function lumberyard(b: Builder) {
	logs(b, [-3.4, 0, 0.4], Math.PI / 2, 5, 4.4)
	logs(b, [2.4, 0, 2.6], Math.PI / 2 + 0.15, 4, 4)
	b.at(3, 0, -3, 0, () => shed(b, 3.8, 3, 2.5, { skin: 'plank', color: THATCH }))
	for (const x of [-0.9, 0.9]) for (const s of SIDES) b.beam([x - 3, -0.1, 4.6 + s * 0.5], [x - 3, 1.2, 4.6 - s * 0.4], 0.13, 0.13, TIMBER)
	b.at(-3, 1.05, 4.6, Math.PI / 2, () => b.tube([[0, 0, -1.6], [0, 0, 0], [0, 0, 1.6]], () => 0.24, 9, 1, { skin: 'bark', color: 0x7d5e40 }))
}

/** Un lotto pronto: le fondamenta, i picchetti e il materiale. Qui si può costruire una lavorazione. */
export function plot(b: Builder) {
	for (const s of SIDES) {
		b.box([0, -0.6, s * 2.3], [7.3, 0.7, 0.42], STONE)
		b.box([s * 3.5, -0.6, 0], [0.42, 0.7, 4.2], STONE)
		for (const x of SIDES) b.box([x * 4.3, -0.4, s * 3.1], [0.12, 1.5, 0.12], TIMBER, 'y')
		b.beam([-4.3, 0.95, s * 3.1], [4.3, 0.95, s * 3.1], 0.04, 0.04, { skin: 'plain', color: 0xd8c08a })
		b.beam([s * 4.3, 0.95, -3.1], [s * 4.3, 0.95, 3.1], 0.04, 0.04, { skin: 'plain', color: 0xd8c08a })
	}
	for (let i = 0; i < 5; i++) b.box([-1.2, i * 0.13, 0.2], [3, 0.1, 1.1 - (i % 2) * 0.1], { ...PLANK, color: i % 2 ? 0xd2aa74 : 0xc39a64 })
	for (let i = 0; i < 7; i++) b.stone([1.7 + (i % 3) * 0.56, Math.floor(i / 3) * 0.33, -0.2 + (i % 2) * 0.1], [0.52, 0.32, 0.6], i + 3, 0xaaa397)
	b.course(-0.25, [7, 0.62, 4.6], 0.5, 2, 5, 0xaaa397)
}

interface Craft {
	draw: (b: Builder) => void
	/** Da dove esce il fumo, se c'è un fuoco. */
	smoke?: P
}
const STACK: P = [CHIMNEY.x, CHIMNEY.y, CHIMNEY.z]
/** L'edificio di ogni lavorazione: guardandolo si capisce che cosa ne esce. */
export const CRAFTS: Partial<Record<GoodId, Craft>> = {
	rum: { draw: distillery, smoke: STACK },
	flour: { draw: mill },
	biscuit: { draw: bakery, smoke: [3, 5, -0.7] },
	plank: { draw: sawmill },
	ingot: { draw: smelter, smoke: [-2, 7.1, -0.4] },
	cannon: { draw: arsenal, smoke: STACK },
	ration: { draw: smokehouse, smoke: [0, 6.4, -0.8] },
	cloth: { draw: weavery },
	bullion: { draw: mint, smoke: STACK },
	jewel: { draw: jeweller },
}

/** Altezza della lanterna del faro. */
export const LAMP_HEIGHT = 15
export function lighthouse(b: Builder) {
	const [white, red]: Paint[] = [{ skin: 'plaster', color: 0xf0ebdf }, { skin: 'plaster', color: 0xa2412f }]
	b.masonry([0, -ROOTS, 0], [[2.7, 0], [2.5, ROOTS + 0.8]], STONE, 9, 0.44)
	const r = (y: number) => 2.05 - (y / 13.4) * 0.8
	for (let i = 0; i < 6; i++) {
		const [y0, y1] = [0.8 + i * 2.1, 0.8 + (i + 1) * 2.1]
		b.lathe([0, 0, 0], [[r(y0), y0], [r(y1), y1]], 18, { ...(i % 2 ? red : white), foot: i ? 1 : 0.7 }, false)
	}
	b.lathe([0, 13.3, 0], [[1.25, 0], [1.75, 0.35], [1.75, 0.55]], 18, STONE)
	for (let i = 0; i < 12; i++) {
		const a = (i / 12) * TAU
		b.lathe([Math.sin(a) * 1.66, 13.85, Math.cos(a) * 1.66], [[0.035, 0], [0.035, 0.75]], 4, IRON)
	}
	b.lathe([0, 14.52, 0], [[1.66, 0], [1.7, 0.03], [1.66, 0.07]], 18, IRON, false)
	b.lathe([0, 13.85, 0], [[0.82, 0], [0.82, 1.75]], 10, { skin: 'plain', color: 0x7f949c })
	for (let i = 0; i < 10; i++) {
		const a = (i / 10) * TAU
		b.box([Math.sin(a) * 0.86, 13.85, Math.cos(a) * 0.86], [0.07, 1.75, 0.07], IRON, 'y')
		b.at(0, 0, 0, a + TAU / 20, () => b.lamp([0, 13.95, 0.86], 0.46, 1.55))
	}
	b.lathe([0, 15.6, 0], [[1.15, 0], [1.05, 0.2], [0.5, 0.85], [0.1, 1.05], [0.06, 1.7]], 14, red)
	b.at(0, 0.1, 2.05, 0, () => door(b, 1, 1.8))
	for (const [a, y] of [[0.75, 4.2], [0.3, 7.6], [1.1, 10.6]]) b.at(Math.sin(a) * r(y), y, Math.cos(a) * r(y), a, () => pane(b, 0.5, 0.8, null))
	// La casa del guardiano, bassa e appoggiata alla torre.
	b.at(-3.4, 0, 0.2, 0, () => {
		b.box([0, -ROOTS, 0], [3, ROOTS + 2, 2.6], { ...white, foot: 0.55 })
		gable(b, 3, 2.6, 2, 1, { skin: 'tile', color: 0x86503a }, white, 0.3)
		b.at(0.4, 0.7, 1.3, 0, () => pane(b, 0.6, 0.7, 0x8a4a38))
		b.at(-0.5, 0.7, -1.3, Math.PI, () => pane(b, 0.6, 0.7, 0x8a4a38))
		b.at(-1.5, 0.7, 0, -Math.PI / 2, () => pane(b, 0.6, 0.7, 0x8a4a38))
	})
}

/** Uno steccato di pali e due correnti. */
export function fence(b: Builder, from: P, to: P) {
	const long = Math.hypot(to[0] - from[0], to[2] - from[2])
	const n = Math.max(1, Math.round(long / 1.5))
	const at = (i: number, up: number): P => [from[0] + ((to[0] - from[0]) * i) / n, from[1] + ((to[1] - from[1]) * i) / n + up, from[2] + ((to[2] - from[2]) * i) / n]
	for (let i = 0; i <= n; i++) {
		const [x, y, z] = at(i, -0.3)
		b.box([x, y, z], [0.13, 1.15 + hash(i, 3) * 0.12, 0.13], { ...TIMBER, foot: 0.6 }, 'y')
		if (i < n) for (const h of [0.35, 0.68]) b.beam(at(i, h + hash(i, 5) * 0.05), at(i + 1, h), 0.06, 0.1, OLD_PLANK)
	}
}
