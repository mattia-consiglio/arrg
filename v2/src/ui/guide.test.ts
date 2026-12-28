import { expect, it } from 'vitest'
import { MISSIONS } from '../sim/missions'
import { ICON_NAMES } from './iconModels'
import { pointAt, stepsOf } from './guide'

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
