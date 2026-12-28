import { Builder, model } from './builder'
import { hash } from './voxel'

/** Le rocce che affiorano dal terreno. Qui c'è solo la forma: la pelle è quella dell'isola, così nascono da lei. */

/** Una lastra di roccia inclinata come le altre, con la base larga ben sotto terra. */
interface Slab {
	x: number
	z: number
	/** Quanto spunta, e mezza larghezza e profondità. */
	high: number
	wide: number
	deep: number
	fine?: boolean
}

/** Gli strati salgono verso `z`, tutti con la stessa pendenza: è la stessa roccia che riaffiora in più punti. */
const outcrop = (slabs: Slab[], seed: number, tilt: number) =>
	model(b => {
		slabs.forEach(({ x, z, high, wide, deep, fine }, i) =>
			b.at(x, 0, z, (hash(i, seed, 4) - 0.5) * 0.7, () => b.blob([0, high * 0.12, 0], [wide, high, deep], fine ? 3 : 2, 0.35, seed * 3.7 + i * 1.9, { skin: 'rock', color: 0xffffff, foot: 1 }), [-tilt, (hash(i, seed, 5) - 0.5) * 0.25]),
		)
	})

/** Un affioramento grande con i pezzi che gli sono caduti attorno, sempre più piccoli. */
const LEDGES = [
	outcrop([{ x: 0, z: 0, high: 0.95, wide: 1.3, deep: 0.85, fine: true }, { x: 1.25, z: 0.3, high: 0.62, wide: 0.85, deep: 0.65 }, { x: -1.1, z: 0.45, high: 0.5, wide: 0.8, deep: 0.6 }, { x: 0.4, z: 1.05, high: 0.32, wide: 0.7, deep: 0.45 }, { x: -0.55, z: 1.35, high: 0.17, wide: 0.27, deep: 0.23 }], 1, 0.3),
	outcrop([{ x: -0.35, z: 0, high: 0.8, wide: 1.55, deep: 0.75, fine: true }, { x: 0.95, z: -0.35, high: 1.05, wide: 0.75, deep: 0.7 }, { x: 0.75, z: 0.65, high: 0.42, wide: 0.75, deep: 0.5 }, { x: -1.35, z: 0.7, high: 0.24, wide: 0.42, deep: 0.36 }], 2, 0.42),
	outcrop([{ x: 0, z: 0, high: 0.6, wide: 1.15, deep: 0.9, fine: true }, { x: 0.95, z: 0.75, high: 0.4, wide: 0.65, deep: 0.5 }, { x: -0.9, z: 0.8, high: 0.3, wide: 0.55, deep: 0.45 }, { x: 0.15, z: 1.35, high: 0.15, wide: 0.25, deep: 0.2 }], 3, 0.2),
]
/** Un sasso solo, mezzo sepolto. */
const STONES = [4, 5, 6].map(seed => outcrop([{ x: 0, z: 0, high: 0.6, wide: 0.75, deep: 0.55 }], seed, 0.2))

/** Aggiunge un affioramento: `yaw` è verso dove scende il terreno. */
export function ledge(b: Builder, x: number, y: number, z: number, yaw: number, seed: number, size: number) {
	b.stamp(LEDGES[Math.floor(hash(seed * 1e5, 11) * 3)](), x, y, z, yaw + (hash(seed * 1e5, 12) - 0.5) * 0.7, size)
}
export function stone(b: Builder, x: number, y: number, z: number, seed: number, size: number) {
	b.stamp(STONES[Math.floor(hash(seed * 1e5, 11) * 3)](), x, y, z, seed * 97, size)
}
