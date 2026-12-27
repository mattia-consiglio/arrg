import { describe, expect, it } from 'vitest'
import { BATTLE, CALM, harmonyOf, lengthOf, melodyOf } from './tunes'

describe('musiche', () => {
	for (const tune of [...CALM, BATTLE])
		it(`${tune.name}: ogni battuta è piena e melodia e accordi finiscono insieme`, () => {
			for (const bar of tune.melody.split('|'))
				expect(bar.trim().split(/\s+/).reduce((sum, note) => sum + Number(note.split(':')[1]), 0), bar.trim()).toBe(tune.bar)
			expect(tune.melody.split('|').length * tune.bar).toBe(lengthOf(tune))
			expect(tune.pluck.length).toBe(tune.bar)
			expect(tune.drum?.length ?? tune.bar).toBe(tune.bar)
			const { pluck, bass } = harmonyOf(tune)
			for (const { pitch } of [...melodyOf(tune), ...pluck, ...bass]) {
				expect(pitch).toBeGreaterThan(27)
				expect(pitch).toBeLessThan(85)
			}
		})
})
