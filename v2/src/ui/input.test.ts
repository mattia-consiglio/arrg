import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { View } from '../render/view'
import { listen } from './input'

/** Una superficie da toccare e una vista che annota ciò che le si chiede. */
function setup() {
	const canvas = Object.assign(new EventTarget(), { setPointerCapture: () => {} })
	const view = { mapOpen: true, pinchGain: 1, dragging: false, zoomBy: vi.fn(), panBetween: vi.fn() }
	const tap = vi.fn()
	listen(canvas as unknown as HTMLCanvasElement, view as unknown as View, { tap })
	const send = (type: string, pointerId: number, x: number, y = 0) =>
		canvas.dispatchEvent(Object.assign(new Event(type), { pointerId, clientX: x, clientY: y }))
	const zoomed = () => view.zoomBy.mock.calls.reduce((all, [factor]) => all * factor, 1)
	return { view, tap, send, zoomed }
}

describe('zoom a due dita', () => {
	let touch: ReturnType<typeof setup>
	beforeEach(() => {
		touch = setup()
		touch.send('pointerdown', 1, 0)
		touch.send('pointerdown', 2, 100)
	})

	it('conta quanto si allargano in tutto, anche a piccoli passi e tremando', () => {
		for (let x = 101; x <= 200; x++) touch.send('pointermove', 2, x + (x % 2 ? 1 : -1))
		touch.send('pointermove', 2, 200)
		expect(touch.zoomed()).toBeCloseTo(1 / 2)
	})

	it('sulla mappa lontana lo stesso gesto avvicina di più, ma stringere no', () => {
		const far = setup()
		far.view.pinchGain = 3
		far.send('pointerdown', 1, 0)
		far.send('pointerdown', 2, 100)
		far.send('pointermove', 2, 200)
		expect(far.zoomed()).toBeCloseTo(1 / 8)
		far.send('pointermove', 2, 50)
		expect(far.zoomed()).toBeCloseTo(2)
	})

	it('il dito che resta appoggiato non sposta la vista e non dà una meta alla nave', () => {
		touch.send('pointermove', 2, 200)
		touch.send('pointerup', 2, 200)
		touch.send('pointermove', 1, 80)
		touch.send('pointerup', 1, 80)
		expect(touch.view.panBetween).not.toHaveBeenCalled()
		expect(touch.tap).not.toHaveBeenCalled()
	})

	it('dopo lo zoom un dito solo torna a trascinare', () => {
		touch.send('pointerup', 2, 100)
		touch.send('pointerup', 1, 0)
		touch.send('pointerdown', 1, 0)
		touch.send('pointermove', 1, 40)
		expect(touch.view.panBetween).toHaveBeenCalledOnce()
	})
})
