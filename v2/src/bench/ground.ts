import * as THREE from 'three'
import type { Terrain } from '../render/terrain'

/** Un quadrato di isola visto dall'alto, a caselle: dove si cammina, e quanto è alto ciò che ci sta sopra. */

/** Lato del quadrato dove si cammina, in metri: una casella per metro. */
export const WALK = 80
/** Lato del quadrato delle altezze, e quante caselle ha: più grande, perché le lampade fanno ombra anche fuori. */
export const TALL = 128
export const FINE = 256
/** Le mete: chi va alla prima incrocia chi va alla seconda, e lo stesso per le altre due. */
export const GOALS = 4

export interface Ground {
	/** Il centro dei due quadrati. */
	x: number
	z: number
	/** 1 dove non si passa. */
	shut: Float32Array
	/** Quota del suolo, casella per casella. */
	floor: Float32Array
	/** Il punto più alto di ogni casella fine: tetti e chiome compresi. */
	top: Float32Array
	/** Le mete: casella i, j. */
	goals: [number, number][]
	/** Le caselle raggiungibili da tutte le mete. */
	open: number[]
}

/** Legge l'isola dall'alto. `shapes` sono i suoi modelli. */
export function groundOf(terrain: Terrain, shapes: THREE.BufferGeometry[], x: number, z: number): Ground {
	const top = new Float32Array(FINE * FINE)
	const step = TALL / FINE
	for (let j = 0; j < FINE; j++) for (let i = 0; i < FINE; i++) top[j * FINE + i] = terrain.ground({ x: x - TALL / 2 + (i + 0.5) * step, z: z - TALL / 2 + (j + 0.5) * step })
	const bare = top.slice()
	for (const shape of shapes) {
		const at = shape.getAttribute('position').array
		for (let v = 0; v < at.length; v += 3) {
			const i = Math.floor((at[v] - x + TALL / 2) / step)
			const j = Math.floor((at[v + 2] - z + TALL / 2) / step)
			if (i >= 0 && j >= 0 && i < FINE && j < FINE) top[j * FINE + i] = Math.max(top[j * FINE + i], at[v + 1])
		}
	}
	const [shut, floor] = [new Float32Array(WALK * WALK), new Float32Array(WALK * WALK)]
	const from = (TALL - WALK) / 2
	for (let j = 0; j < WALK; j++)
		for (let i = 0; i < WALK; i++) {
			const k = j * WALK + i
			const p = { x: x - WALK / 2 + i + 0.5, z: z - WALK / 2 + j + 0.5 }
			floor[k] = terrain.ground(p)
			const edge = i < 1 || j < 1 || i > WALK - 2 || j > WALK - 2
			let blocked = edge || floor[k] < 0.4 || terrain.blockers.some(b => Math.hypot(b.x - p.x, b.z - p.z) < b.r + 0.5)
			// Un muretto, una cassa, una staccionata: ciò che sta tra le ginocchia e la testa.
			for (let b = 0; b < 2; b++)
				for (let a = 0; a < 2; a++) {
					const f = (Math.floor((from + j) / step) + b) * FINE + Math.floor((from + i) / step) + a
					const high = top[f] - bare[f]
					blocked ||= high > 0.8 && high < 2.4
				}
			shut[k] = blocked ? 1 : 0
		}
	// Il pezzo più grande dove si va dappertutto a piedi.
	const seen = new Uint8Array(WALK * WALK)
	let open: number[] = []
	for (let k = 0; k < shut.length; k++) {
		if (shut[k] || seen[k]) continue
		const area = [k]
		seen[k] = 1
		for (let n = 0; n < area.length; n++)
			for (const next of [area[n] - 1, area[n] + 1, area[n] - WALK, area[n] + WALK])
				if (!shut[next] && !seen[next]) {
					seen[next] = 1
					area.push(next)
				}
		if (area.length > open.length) open = area
	}
	const inside = new Set(open)
	for (let k = 0; k < shut.length; k++) if (!inside.has(k)) shut[k] = 1
	const goals = [[1, 0], [-1, 0], [0, 1], [0, -1]].map(([a, b]): [number, number] => {
		const best = open.reduce((far, k) => ((k % WALK) * a + Math.floor(k / WALK) * b > (far % WALK) * a + Math.floor(far / WALK) * b ? k : far))
		return [best % WALK, Math.floor(best / WALK)]
	})
	return { x, z, shut, floor, top, goals, open }
}
