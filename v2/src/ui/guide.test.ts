import { expect, it } from 'vitest'
import { MISSIONS } from '../sim/missions'
import { ICON_NAMES } from './iconModels'
import { noteAt, pointAt, scrollTo, seekTaps, stepsOf } from './guide'

const room = { left: 30, right: 330, top: 200, bottom: 600 }

it('il dito sta sul punto, e lo indica dal bordo se è fuori dallo schermo', () => {
	expect(pointAt({ x: 100, y: 300 }, room)).toEqual({ x: 100, y: 300, turn: 0, beyond: false })
	expect(pointAt({ x: 100, y: 590 }, room).turn).toBe(Math.PI)
	const right = pointAt({ x: 5000, y: 400 }, room)
	expect(right).toMatchObject({ x: 330, y: 400, beyond: true })
	expect(right.turn).toBeCloseTo(Math.PI / 2)
	for (const at of [{ x: -900, y: -3000 }, { x: 180, y: 9000 }, { x: 40, y: 100 }]) {
		const p = pointAt(at, room)
		expect(p.beyond).toBe(true)
		expect(p.x).toBeGreaterThanOrEqual(room.left - 0.01)
		expect(p.x).toBeLessThanOrEqual(room.right + 0.01)
		expect(p.y).toBeGreaterThanOrEqual(room.top - 0.01)
		expect(p.y).toBeLessThanOrEqual(room.bottom + 0.01)
	}
})

it('ogni missione ha la sua icona', () => {
	for (const { id } of MISSIONS) expect(ICON_NAMES, id).toContain(stepsOf(id).icon)
	expect(new Set(MISSIONS.map(m => m.id)).size).toBe(MISSIONS.length)
})

it('ogni passo di ogni missione dice cosa fare e a cosa serve', () => {
	for (const { id, aim } of MISSIONS) {
		const { taps = [], there, seek } = stepsOf(id)
		if (aim) expect(there, id).toBeDefined()
		const hints = [...taps, ...(there ? [there] : []), ...(seek ? seekTaps(seek) : [])]
		expect(hints.length, id).toBeGreaterThan(0)
		for (const { act, why } of hints) {
			expect(act.length, `${id}: ${act}`).toBeGreaterThan(5)
			expect(why.length, `${id}: ${act}`).toBeGreaterThan(20)
		}
	}
})

it('la spiegazione resta nello schermo e non copre ciò che si deve toccare', () => {
	const screen = { width: 360, height: 640 }
	const size = { w: 270, h: 110 }
	for (const top of [10, 200, 400, 520, 590])
		for (const x of [20, 180, 345]) {
			const box = { top, bottom: top + 44 }
			const turn = box.bottom + 64 > screen.height ? Math.PI : 0
			const at = noteAt({ x, y: turn ? box.top : box.bottom, turn, beyond: false }, box, size, screen)
			expect(at.x).toBeGreaterThanOrEqual(0)
			expect(at.x + size.w).toBeLessThanOrEqual(screen.width)
			expect(at.y).toBeGreaterThanOrEqual(0)
			expect(at.y + size.h).toBeLessThanOrEqual(screen.height)
			expect(at.y >= box.bottom || at.y + size.h <= box.top, `${x},${top}`).toBe(true)
		}
})

it('di ciò che è fuori dallo schermo si dice prima di scorrere, poi cosa toccare', () => {
	const { act, why } = scrollTo(stepsOf('porto').there!)
	expect(act).toBe('Scorri da questa parte')
	expect(why).toMatch(/^Poi tocca il tuo porto\. In porto/)
})

it('accanto alla freccia la spiegazione non copre né lei né la nave al centro', () => {
	const size = { w: 270, h: 98 }
	for (const [screen, area] of [
		[{ width: 390, height: 780 }, { left: 34, right: 356, top: 190, bottom: 590 }],
		[{ width: 800, height: 370 }, { left: 34, right: 710, top: 70, bottom: 300 }],
	])
		for (let turn = 0; turn < 6.28; turn += 0.1) {
			const spot = pointAt({ x: screen.width! / 2 + Math.sin(turn) * 5000, y: screen.height! / 2 - Math.cos(turn) * 5000 }, area as typeof room)
			const at = noteAt(spot, { top: spot.y, bottom: spot.y }, size, screen as { width: number; height: number })
			const holds = (x: number, y: number) => x > at.x && x < at.x + size.w && y > at.y && y < at.y + size.h
			// In orizzontale resta libera la missione, in alto.
			if (screen.width! > screen.height!) expect(at.y, `missione, ${turn}`).toBeGreaterThanOrEqual(60)
			expect(holds(screen.width! / 2, screen.height! / 2), `nave, ${turn}`).toBe(false)
			// Dalla punta della freccia alla sua coda.
			for (const back of [0, 24, 48]) expect(holds(spot.x - Math.sin(spot.turn) * back, spot.y + Math.cos(spot.turn) * back), `freccia, ${screen.width} ${turn}`).toBe(false)
		}
})
