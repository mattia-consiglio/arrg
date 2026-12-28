import { describe, expect, it } from 'vitest'
import { footAt, HOOF_REACH, hoofAt, hipAt, March, SHIN, THIGH, TROT } from './gait'

describe('il passo', () => {
	const dt = 1 / 60
	for (const [name, pace, size] of [['piano', 0.6, 1], ['carico', 1.3, 1], ['di buon passo', 1.6, 1.05], ['un bambino che corre', 2.6, 0.65]] as const)
		it(`${name}: il piede a terra non scivola e la gamba ci arriva`, () => {
			const march = new March()
			const foot = { z: 0, y: 0, tip: 0 }
			let at = 0
			for (let i = 0; i < 120; i++) march.step(pace * dt, dt, size)
			let planted: number | null = null
			let steps = 0
			for (let i = 0; i < 600; i++) {
				march.step(pace * dt, dt, size)
				at += pace * dt
				footAt(march.phase, march, foot)
				const down = march.phase < march.duty * 0.58
				// La gamba arriva fin dove deve.
				if (march.phase < march.duty) expect(Math.hypot(foot.z, hipAt(march) - foot.y)).toBeLessThan(THIGH + SHIN + 0.03)
				if (!down) {
					planted = null
					continue
				}
				const spot = at + foot.z * size
				if (planted === null) {
					planted = spot
					steps++
				}
				expect(Math.abs(spot - planted)).toBeLessThan(0.01)
			}
			expect(steps).toBeGreaterThan(5)
		})

	it('da fermi i piedi stanno pari a terra', () => {
		const march = new March()
		for (let i = 0; i < 60; i++) march.step(0.02, dt, 1)
		for (let i = 0; i < 60; i++) march.step(0, dt, 1)
		expect(march.reach).toBeLessThan(0.001)
	})

	it('lo zoccolo a terra va indietro quanto la bestia va avanti', () => {
		const z = (turn: number) => {
			const { lean, long } = hoofAt(turn, 0.94, 1)
			return Math.sin(lean) * long * 0.94
		}
		expect(z(0)).toBeCloseTo(HOOF_REACH)
		expect(z(0.1) - z(0.4)).toBeCloseTo(0.3 * TROT)
	})
})
