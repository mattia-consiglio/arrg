import { expect, it } from 'vitest'
import { Pace } from './pace'

const run = (pace: Pace, times: number[]) => {
	for (const t of times) {
		pace.frame(t, t * 600)
		pace.worked(5)
	}
	return pace.take()
}

it('un gioco fluido non perde fotogrammi', () => {
	const report = run(new Pace(), Array(120).fill(1 / 60))
	expect(report).toContain('60 fps di media, 60 nell\'1% peggiore; persi 0 su 120 (0%)')
	expect(report).toContain('irregolarità 0%')
})

it('gli scatti si vedono anche quando la media sembra buona', () => {
	const report = run(new Pace(), [...Array(110).fill(1 / 60), ...Array(9).fill(2 / 60), 0.2])
	expect(report).toContain('persi 20 su 140 (14%)')
	expect(report).toContain('blocchi 1')
	expect(report).not.toContain('irregolarità 0%')
})

it('su uno schermo a 120 al secondo, andare a 60 è perderne metà', () => {
	const pace = new Pace()
	run(pace, Array(100).fill(1 / 120))
	expect(run(pace, Array(100).fill(1 / 60))).toContain('persi 100 su 200 (50%)')
})
