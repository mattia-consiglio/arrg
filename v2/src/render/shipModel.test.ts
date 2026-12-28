import { expect, it } from 'vitest'
import { cannonsOf } from '../sim/data'
import { muzzleOf, wearOf, type ShipCategory } from './shipModel'

it('una nave si vede intatta, poi danneggiata, poi in fiamme, e riparata torna intatta', () => {
	expect([100, 67, 66, 34, 33, 1, 100].map(hp => wearOf(hp, 100))).toEqual([0, 0, 1, 1, 2, 2, 0])
})

it.each(['flagship', 'cargo', 'bomb', 'ward', 'boss'] as ShipCategory[])('%s mostra tutti i suoi cannoni, e in una bordata ognuno spara una volta', category => {
	for (let level = 1; level <= 12; level++)
		for (const side of [-1, 1]) {
			const cannons = cannonsOf(category, level)
			const fired = Array.from({ length: cannons }, (_, i) => muzzleOf({ owner: 'player', category, level }, side, ((i + 0.5) / cannons) * 2 - 1))
			expect(new Set(fired).size).toBe(cannons)
			// Uno sguardo più fitto non ne trova altri.
			const seen = Array.from({ length: 400 }, (_, i) => muzzleOf({ owner: 'player', category, level }, side, (i + 0.5) / 200 - 1))
			expect(new Set(seen).size).toBe(cannons)
		}
})
