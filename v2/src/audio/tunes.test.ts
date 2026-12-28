import { describe, expect, it } from 'vitest'
import { ALARMS, another, BATTLE, CALM, harmonyOf, hitsOf, lengthOf, melodyOf, pitchOf, RELIEFS, timesOf } from './tunes'

describe('musiche', () => {
	for (const tune of [...CALM, ...BATTLE])
		it(`${tune.name}: ogni battuta è piena e melodia e accordi finiscono insieme`, () => {
			for (const bar of tune.melody.split('|'))
				expect(bar.trim().split(/\s+/).reduce((sum, note) => sum + Number(note.split(':')[1]), 0), bar.trim()).toBe(tune.bar)
			expect(tune.melody.split('|').length * tune.bar).toBe(lengthOf(tune))
			expect(tune.pluck.length).toBe(tune.bar)
			for (const part of ['kick', 'tom', 'snare', 'bells', 'crash'] as const)
				for (const { at } of hitsOf(tune, part)) expect(at).toBeLessThan(lengthOf(tune))
			const { pluck, bass } = harmonyOf(tune)
			for (const { pitch } of [...melodyOf(tune), ...pluck, ...bass]) {
				expect(pitch).toBeGreaterThan(27)
				expect(pitch).toBeLessThan(85)
			}
		})

	it('ogni tema può seguire ogni altro: comincia a casa e finisce sospeso', () => {
		for (const { chords } of CALM) {
			const names = chords.split('|').map(c => c.trim())
			expect(['Dm', 'F']).toContain(names[0])
			expect(['C', 'A']).toContain(names[names.length - 1])
		}
		expect(CALM).toHaveLength(4)
		expect(CALM.filter(t => t.drums?.bells)).toHaveLength(2)
	})

	it('lo stesso tema non torna mai due volte di fila, e prima o poi escono tutti', () => {
		let last = -1
		const heard = new Set<number>()
		for (let i = 0; i < 400; i++) {
			const next = another(CALM.length, last)
			expect(next).not.toBe(last)
			heard.add((last = next))
		}
		expect([...heard].sort()).toEqual([0, 1, 2, 3])
	})

	it('i ponti durano poco più di un secondo e accelerano o rallentano', () => {
		for (const [bridges, up] of [[ALARMS, true], [RELIEFS, false]] as const)
			for (const bridge of bridges) {
				const { times, seconds } = timesOf(bridge, up)
				expect(bridge.lead.split(' ')).toHaveLength(times.length)
				for (const note of `${bridge.bass} ${bridge.lead}`.split(' ')) if (note !== '-') expect(pitchOf(note)).toBeGreaterThan(35)
				expect(seconds).toBeGreaterThan(1)
				expect(seconds).toBeLessThan(2)
				const first = times[1] - times[0]
				const final = seconds - times[times.length - 1]
				expect(first > final).toBe(up)
			}
	})
})
