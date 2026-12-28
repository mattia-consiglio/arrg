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
	/** Le due dita da quando si è cominciato ad allargarle o stringerle: quanto erano lontane e lo zoom già dato. */
	let pinch: { wide: number; gain: number; done: number; onMap: boolean } | null = null
	/** Dopo uno zoom il dito che resta appoggiato non sposta la vista. */
	let pinched = false
	let last = { time: 0, x: 0, y: 0 }

	const down = (e: PointerEvent) => {
		canvas.setPointerCapture(e.pointerId)
		fingers.set(e.pointerId, { x: e.clientX, y: e.clientY })
		if (fingers.size === 1) {
			start = { x: e.clientX, y: e.clientY }
			dragging = pinched = false
		} else {
			dragging = pinched = true
			pinch = startPinch()
		}
	}
	const spread = () => {
		const [a, b] = [...fingers.values()]
		return Math.hypot(a.x - b.x, a.y - b.y)
	}
	const startPinch = () => ({ wide: Math.max(1, spread()), gain: view.pinchGain, done: 1, onMap: view.mapOpen })
	const zoom = () => {
		pinch ??= startPinch()
		const ratio = pinch.wide / Math.max(1, spread())
		const wanted = ratio < 1 ? ratio ** pinch.gain : ratio
		const [a, b] = [...fingers.values()]
		view.zoomBy(wanted / pinch.done, { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 })
		pinch.done = wanted
		// Passando tra mappa e gioco lo stesso gesto continua, contato da qui.
		if (view.mapOpen !== pinch.onMap) pinch = startPinch()
	}
	const move = (e: PointerEvent) => {
		const before = fingers.get(e.pointerId)
		if (!before) return
		const now = { x: e.clientX, y: e.clientY }
		if (fingers.size === 2) {
			fingers.set(e.pointerId, now)
			zoom()
			return
		}
		if (pinched) return
		if (!dragging && Math.hypot(now.x - start.x, now.y - start.y) < DRAG_START) return
		dragging = view.dragging = true
		view.panBetween(before, now)
		fingers.set(e.pointerId, now)
	}
	const up = (e: PointerEvent) => {
		if (!fingers.delete(e.pointerId)) return
		pinch = null
		if (fingers.size) return
		view.dragging = false
		if (dragging) return
		const near = Math.hypot(e.clientX - last.x, e.clientY - last.y) < 40
		const double = near && e.timeStamp - last.time < DOUBLE_TAP
		last = { time: double ? 0 : e.timeStamp, x: e.clientX, y: e.clientY }
		tap(e.clientX, e.clientY, double)
	}
	const cancel = (e: PointerEvent) => {
		fingers.delete(e.pointerId)
		pinch = null
		if (!fingers.size) view.dragging = false
	}
	const wheel = (e: WheelEvent) => {
		e.preventDefault()
		view.zoomBy(Math.exp(e.deltaY * 0.0015), { x: e.clientX, y: e.clientY })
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
