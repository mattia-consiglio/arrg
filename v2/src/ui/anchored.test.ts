import { describe, expect, it } from 'vitest'
import { fit, type Box } from './anchored'

const screen = { width: 900, height: 400 }
const [width, height] = [200, 70]
const overlaps = (p: { x: number; y: number }, b: Box) =>
	p.x + width / 2 > b.left && p.x - width / 2 < b.right && p.y + height / 2 > b.top && p.y - height / 2 < b.bottom

describe('pulsante legato a un punto del mondo', () => {
	it('sta sul punto quando c’è posto', () => {
		expect(fit({ x: 450, y: 200 }, width, height, screen, [])).toEqual({ x: 450, y: 200 })
	})

	it('resta nello schermo quando il punto è fuori', () => {
		const p = fit({ x: -300, y: 900 }, width, height, screen, [])
		expect(p.x - width / 2).toBeGreaterThanOrEqual(0)
		expect(p.y + height / 2).toBeLessThanOrEqual(screen.height)
	})

	it('non copre la nave né gli altri pannelli', () => {
		const ship = { left: 380, right: 520, top: 120, bottom: 280 }
		const status = { left: 10, right: 200, top: 10, bottom: 150 }
		for (const at of [{ x: 450, y: 200 }, { x: 60, y: 60 }, { x: 300, y: 140 }]) {
			const p = fit(at, width, height, screen, [ship, status])
			expect(overlaps(p, ship) || overlaps(p, status)).toBe(false)
		}
	})
})
