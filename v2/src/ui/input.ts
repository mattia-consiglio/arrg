import type { View } from '../render/view'

const DRAG_START = 10
const DOUBLE_TAP = 320

interface Finger {
	x: number
	y: number
}

interface Taps {
	/** `double` è vero per il secondo tocco rapido nello stesso punto. */
	tap: (x: number, y: number, double: boolean) => void
}

/** Un tocco, il trascinamento e lo zoom a due dita, uguali per dito e mouse. */
export function listen(canvas: HTMLCanvasElement, view: View, { tap }: Taps) {
	const fingers = new Map<number, Finger>()
	let start: Finger = { x: 0, y: 0 }
	let dragging = false
	let pinch = 0
	let last = { time: 0, x: 0, y: 0 }

	const down = (e: PointerEvent) => {
		canvas.setPointerCapture(e.pointerId)
		fingers.set(e.pointerId, { x: e.clientX, y: e.clientY })
		if (fingers.size === 1) {
			start = { x: e.clientX, y: e.clientY }
			dragging = false
		} else {
			dragging = true
			pinch = spread()
		}
	}
	const spread = () => {
		const [a, b] = [...fingers.values()]
		return Math.hypot(a.x - b.x, a.y - b.y)
	}
	const move = (e: PointerEvent) => {
		const before = fingers.get(e.pointerId)
		if (!before) return
		const now = { x: e.clientX, y: e.clientY }
		if (fingers.size === 2) {
			fingers.set(e.pointerId, now)
			const wide = spread()
			if (pinch && wide) view.zoomBy(pinch / wide)
			pinch = wide
			return
		}
		if (!dragging && Math.hypot(now.x - start.x, now.y - start.y) < DRAG_START) return
		dragging = view.dragging = true
		view.panBetween(before, now)
		fingers.set(e.pointerId, now)
	}
	const up = (e: PointerEvent) => {
		if (!fingers.delete(e.pointerId) || fingers.size) return
		view.dragging = false
		if (dragging) return
		const near = Math.hypot(e.clientX - last.x, e.clientY - last.y) < 40
		const double = near && e.timeStamp - last.time < DOUBLE_TAP
		last = { time: double ? 0 : e.timeStamp, x: e.clientX, y: e.clientY }
		tap(e.clientX, e.clientY, double)
	}
	const cancel = (e: PointerEvent) => {
		fingers.delete(e.pointerId)
		if (!fingers.size) view.dragging = false
	}
	const wheel = (e: WheelEvent) => {
		e.preventDefault()
		view.zoomBy(Math.exp(e.deltaY * 0.0012))
	}

	canvas.addEventListener('pointerdown', down)
	canvas.addEventListener('pointermove', move)
	canvas.addEventListener('pointerup', up)
	canvas.addEventListener('pointercancel', cancel)
	canvas.addEventListener('wheel', wheel, { passive: false })
	return () => {
		canvas.removeEventListener('pointerdown', down)
		canvas.removeEventListener('pointermove', move)
		canvas.removeEventListener('pointerup', up)
		canvas.removeEventListener('pointercancel', cancel)
		canvas.removeEventListener('wheel', wheel)
	}
}
