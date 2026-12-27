import type { View } from '../render/view'
import type { Fleet } from '../sim/fleet'
import type { Point, Route, Stop } from '../sim/types'

const MOVE_START = 8
/** Pixel di un tratto che si può deviare. */
const SHORTEST = 80

interface Handle {
	leg: number
	/** Posto del punto nel tratto. */
	index: number
	at: Point
	/** Un "+" a metà tratto: trascinandolo nasce un punto nuovo. */
	add: boolean
}

/** Con due tappe il ritorno ripercorre l'andata, quindi c'è una sola linea da modificare. */
function withVia(stops: Stop[], leg: number, via: Point[]): Stop[] {
	const next = stops.map((stop, i) => (i === leg ? { ...stop, via } : stop))
	if (stops.length === 2) next[1 - leg] = { ...next[1 - leg], via: [...via].reverse() }
	return next
}

/** I punti di navigazione da trascinare sulla mappa. */
export class RouteHandles {
	private readonly pool: HTMLButtonElement[] = []
	private handles: Handle[] = []
	private drag: { leg: number; index: number; x: number; y: number; moved: boolean; fresh: boolean } | null = null
	private route: Route | null = null

	constructor(
		private readonly overlay: HTMLElement,
		private readonly view: View,
		private readonly fleet: Fleet,
		private readonly change: (route: Route, stops: Stop[]) => void,
	) {
		window.addEventListener('pointermove', this.move)
		window.addEventListener('pointerup', this.end)
		window.addEventListener('pointercancel', this.end)
	}

	dispose() {
		window.removeEventListener('pointermove', this.move)
		window.removeEventListener('pointerup', this.end)
		window.removeEventListener('pointercancel', this.end)
	}

	sync(route: Route | null) {
		this.route = route
		if (!route) this.drag = null
		this.handles = route ? this.layout(route) : []
		this.handles.forEach((handle, i) => {
			const el = this.pool[i] ?? this.create(i)
			el.hidden = false
			el.classList.toggle('add', handle.add)
			el.setAttribute('aria-label', handle.add ? 'Aggiungi un punto alla rotta' : 'Punto della rotta')
			const p = this.view.toScreen(handle.at)
			el.style.transform = `translate3d(${p.x.toFixed(1)}px, ${p.y.toFixed(1)}px, 0) translate(-50%, -50%)`
		})
		// Mai togliere un elemento: se il dito lo sta tenendo, il trascinamento si interromperebbe.
		for (let i = this.handles.length; i < this.pool.length; i++) this.pool[i].hidden = true
	}

	private layout(route: Route) {
		const { stops } = route
		const { legs } = this.fleet.plan(route)
		const points: Handle[] = []
		const plus: Handle[] = []
		for (let leg = 0; leg < (stops.length === 2 ? 1 : stops.length); leg++) {
			const from = legs[(leg + legs.length - 1) % legs.length].at(-1)!
			const all = [from, ...stops[leg].via, legs[leg].at(-1)!]
			stops[leg].via.forEach((at, index) => points.push({ leg, index, at, add: false }))
			if (this.drag) continue
			for (let index = 0; index < all.length - 1; index++) {
				const [a, b] = [all[index], all[index + 1]].map(p => this.view.toScreen(p))
				// Su un tratto cortissimo il + coprirebbe i porti: prima si ingrandisce la mappa.
				if (Math.hypot(a.x - b.x, a.y - b.y) < SHORTEST) continue
				const at = { x: (all[index].x + all[index + 1].x) / 2, z: (all[index].z + all[index + 1].z) / 2 }
				plus.push({ leg, index, at, add: true })
			}
		}
		return [...points, ...plus]
	}

	private create(i: number) {
		const el = document.createElement('button')
		el.className = 'handle'
		el.addEventListener('pointerdown', e => {
			const handle = this.handles[i]
			if (!handle || !this.route) return
			e.preventDefault()
			this.drag = {
				leg: handle.leg,
				index: handle.index,
				x: e.clientX,
				y: e.clientY,
				moved: false,
				fresh: handle.add,
			}
		})
		this.overlay.append(el)
		this.pool[i] = el
		return el
	}

	private readonly move = (e: PointerEvent) => {
		const { drag, route } = this
		if (!drag || !route) return
		if (!drag.moved && Math.hypot(e.clientX - drag.x, e.clientY - drag.y) < MOVE_START) return
		const at = this.view.seaAt(e.clientX, e.clientY)
		if (!at) return
		const via = [...route.stops[drag.leg].via]
		via.splice(drag.index, drag.fresh && !drag.moved ? 0 : 1, at)
		drag.moved = true
		this.change(route, withVia(route.stops, drag.leg, via))
	}

	/** Un tocco senza trascinare toglie il punto. */
	private readonly end = () => {
		const { drag, route } = this
		this.drag = null
		if (!drag || !route || drag.moved || drag.fresh) return
		const via = route.stops[drag.leg].via.filter((_, i) => i !== drag.index)
		this.change(route, withVia(route.stops, drag.leg, via))
	}
}
