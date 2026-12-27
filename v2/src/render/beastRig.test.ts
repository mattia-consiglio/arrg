import * as THREE from 'three'
import { describe, expect, it } from 'vitest'
import { TEMPO } from '../sim/assault'
import type { BeastId, Ship } from '../sim/types'
import { BeastRig, frameAt, LINKS, TENTACLES, UNIT, type Chain } from './beastRig'
import type { P } from './sculpt'

/** Fa fare a un mostro un attacco intero, un fotogramma alla volta. */
function attack(kind: BeastId, bearing: number, fps: number, each: (chains: Chain[], rig: BeastRig, age: number) => void) {
	const rig = new BeastRig(kind)
	const group = new THREE.Group()
	group.scale.setScalar(1.6)
	const far = kind === 'kraken' ? 15 : 11
	const at = (along: number) => ({ x: Math.sin(bearing) * far + Math.cos(bearing) * along, z: Math.cos(bearing) * far - Math.sin(bearing) * along })
	const count = kind === 'jelly' ? 4 : kind === 'kraken' ? 3 : 2
	const beast = { x: 0, z: 0, heading: 0, level: 20 } as Ship
	const prey = { ship: { ...at(0), heading: 0 } as Ship, deck: 1.6, top: 9, beam: 1.9, length: 15, castle: 1 }
	const { first, apart, after } = TEMPO[kind === 'jelly' ? 'shock' : 'slap']
	const length = first + (count - 1) * apart + after
	for (let i = -fps; i < (length + 1.5) * fps; i++) {
		const age = i / fps
		beast.assault = age >= 0 && age < length ? { phase: 'strike', age, length, targetId: 1, dealt: 0, side: 1, aims: [-3, 3, 0.5, -3].slice(0, count).map(at) } : undefined
		group.rotation.x = rig.thrust * 0.1
		rig.update(1 / fps, age + 5, beast, prey, group)
		const data = rig.arms.image.data as unknown as Float32Array
		const read = (row: number, size: number) => Array.from({ length: LINKS }, (_, k): P => [0, 1, 2].map(c => data[(row * LINKS + k) * 4 + c] / size) as P)
		each(TENTACLES[kind]!.map((_, arm) => ({ points: read(arm * 2, UNIT), sides: read(arm * 2 + 1, 1) })), rig, age)
	}
}

describe('tentacoli', () => {
	it.each(['octopus', 'kraken', 'jelly'] as const)('%s: non entrano nel corpo e non si allungano', kind => {
		let deepest = { by: 0, arm: 0, t: 0, age: 0, bearing: 0 }
		let stretch = 0
		for (const bearing of [-0.5, 0, 0.5])
			for (const fps of [20, 60])
				attack(kind, bearing, fps, (chains, rig, age) => {
					const solids = rig.body()!
					chains.forEach((chain, arm) => {
						const { thick, length } = TENTACLES[kind]![arm]
						const long = chain.points.slice(1).reduce((sum, p, i) => sum + Math.hypot(...p.map((v, k) => v - chain.points[i][k])), 0)
						stretch = Math.max(stretch, Math.abs(long / length - 1))
						// La base nasce dal corpo: si guarda da dove il braccio ne è uscito.
						for (let t = 0.36; t <= 1; t += 0.04) {
							const { at } = frameAt(chain, t)
							const radius = thick * (1 - t) ** 0.8
							for (const [c, size] of solids) {
								const inside = 1 - Math.hypot(...at.map((v, k) => (v - c[k]) / (size[k] + radius)))
								const by = inside * Math.min(...size)
								if (by > deepest.by) deepest = { by, arm, t, age, bearing }
							}
						}
					})
				})
		expect(stretch).toBeLessThan(0.01)
		// Un'unità di modello, su corpi larghi più di 20: meno della pelle che si schiaccia.
		expect(deepest.by, JSON.stringify(deepest)).toBeLessThan(1)
	})
})
