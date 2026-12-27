export interface Spot {
	x: number
	y: number
}

/** Posto occupato sullo schermo, in pixel. */
export interface Box {
	left: number
	right: number
	top: number
	bottom: number
}

/** Quanto stare lontani dal bordo dello schermo e dalle altre cose. */
const EDGE = 12
const GAP = 8

/**
 * Dove mettere un pulsante largo `width` e alto `height` legato a un punto del mondo: centrato lì se si
 * può, altrimenti spostato quanto basta per restare nello schermo e non coprire `taken`.
 */
export function fit(at: Spot, width: number, height: number, screen: { width: number; height: number }, taken: Box[]): Spot {
	const inside = (p: Spot): Spot => ({
		x: Math.min(screen.width - EDGE - width / 2, Math.max(EDGE + width / 2, p.x)),
		y: Math.min(screen.height - EDGE - height / 2, Math.max(EDGE + height / 2, p.y)),
	})
	const clashes = (p: Spot, b: Box) =>
		p.x + width / 2 + GAP > b.left && p.x - width / 2 - GAP < b.right && p.y + height / 2 + GAP > b.top && p.y - height / 2 - GAP < b.bottom
	const start = inside(at)
	// Il posto libero più vicino è a filo di qualche ostacolo, di lato o sopra e sotto.
	const xs = [start.x, ...taken.flatMap(b => [b.left - GAP - width / 2, b.right + GAP + width / 2])]
	const ys = [start.y, ...taken.flatMap(b => [b.top - GAP - height / 2, b.bottom + GAP + height / 2])]
	let best = start
	let shortest = Infinity
	for (const x of xs)
		for (const y of ys) {
			const p = inside({ x, y })
			const d = Math.hypot(p.x - start.x, p.y - start.y)
			if (d < shortest && !taken.some(b => clashes(p, b))) [best, shortest] = [p, d]
		}
	return best
}

/** Un elemento che segue un punto del mondo. Il punto si segue subito, gli scarti cambiano con dolcezza. */
export class Anchored {
	private element: HTMLElement | null = null
	private shift: Spot | null = null

	hold = (element: HTMLElement | null) => {
		this.element = element
		this.shift = null
	}

	get held() {
		return !!this.element
	}

	update(at: Spot, screen: { width: number; height: number }, ship: Box | null, dt: number) {
		const { element } = this
		if (!element) return
		const taken = ship ? [ship] : []
		for (const other of element.parentElement!.children) {
			if (other === element) continue
			const box = other.getBoundingClientRect()
			if (box.width && box.height) taken.push(box)
		}
		const to = fit(at, element.offsetWidth, element.offsetHeight, screen, taken)
		const want = { x: to.x - at.x, y: to.y - at.y }
		const share = this.shift ? 1 - Math.exp(-dt * 10) : 1
		const from = this.shift ?? want
		this.shift = { x: from.x + (want.x - from.x) * share, y: from.y + (want.y - from.y) * share }
		element.style.transform = `translate3d(${(at.x + this.shift.x).toFixed(1)}px, ${(at.y + this.shift.y).toFixed(1)}px, 0) translate(-50%, -50%)`
	}
}
