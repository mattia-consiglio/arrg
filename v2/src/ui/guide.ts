import type { IconName } from './Icon'

/** Come si presenta una missione, e i pulsanti da toccare per compierla: vale il primo che si vede. */
interface Steps {
	icon: IconName
	taps?: string[]
	/** I pulsanti sono quelli di un porto: contano solo se la nave è nel porto indicato. */
	inside?: boolean
}

const usable = (selector: string) => `${selector}:not(:disabled)`
const offer = (name: string) => usable(`.panel [aria-label*="${name}"]`)
const tab = (name: string) => `.panel [data-tab="${name}"]:not([aria-selected="true"])`
const tool = (label: string) => `.tools [aria-label="${label}"]:not([aria-pressed="true"])`
const ENTER = '.target.port button.fire'
const ATTACK = '.target [aria-label="Attacca"]'
const CONQUER = '.conquer'
const ASSAULT = [CONQUER, ATTACK]

const STEPS: Record<string, Steps> = {
	salpa: { icon: 'sails' },
	affonda: { icon: 'attack', taps: [ATTACK] },
	bottino: { icon: 'hold' },
	porto: { icon: 'port' },
	rinforza: { icon: 'hull', taps: [offer('Scafo rinforzato'), tab('yard'), ENTER], inside: true },
	'livello-2': { icon: 'star', taps: [ATTACK] },
	punti: {
		icon: 'star',
		taps: [usable('.panel [aria-label="Conferma"]'), usable('.panel [aria-label="Assegna in automatico"]'), '.level-up button', '.status button.fire', '.quick button.fire', tool('La tua nave')],
	},
	'affonda-2': { icon: 'attack', taps: [ATTACK] },
	'cinque-1': { icon: 'attack', taps: [ATTACK] },
	'dieci-barili': { icon: 'hold' },
	'dieci-2': { icon: 'attack', taps: [ATTACK] },
	'tre-porti': { icon: 'land', taps: ASSAULT },
	'cinque-mostri': { icon: 'claw', taps: [ATTACK] },
	conquista: { icon: 'land', taps: ASSAULT },
	migliora: { icon: 'plus', taps: [offer('Magazzino, livello'), tab('port'), ENTER], inside: true },
	cantiere: { icon: 'repair', taps: ASSAULT },
	mercantile: { icon: 'ship', taps: [offer('Mercantile, livello 1'), tab('yard'), ENTER], inside: true },
	'livello-4': { icon: 'star', taps: [ATTACK] },
	isola: { icon: 'land', taps: ASSAULT },
	guerra: { icon: 'ward', taps: [offer('Vascello, livello 1'), offer('Bombarda, livello 1'), tab('yard'), ENTER], inside: true },
	mostro: { icon: 'claw', taps: [ATTACK] },
	'livello-8': { icon: 'star', taps: [ATTACK] },
	'due-isole': { icon: 'land', taps: ASSAULT },
	ammiraglio: { icon: 'crown', taps: ASSAULT },
	'altro-mare': { icon: 'sea', taps: [tab('seas'), tool('Flotta, rotte e porti')] },
	'isola-lontana': { icon: 'land', taps: ASSAULT },
	'ammiraglio-2': { icon: 'crown', taps: ASSAULT },
}
export const stepsOf = (id: string): Steps => STEPS[id] ?? { icon: 'star' }

/** La mano, a quadretti: `#` è il contorno, `o` la pelle, `r` il polsino. */
const HAND = [
	'....##......',
	'...#oo#.....',
	'...#oo#.....',
	'...#oo#.....',
	'...#oo###...',
	'...#oo#oo##.',
	'.###oo#oo#o#',
	'#oo#oooooo##',
	'#ooooooooo##',
	'.#oooooooo#.',
	'..#ooooooo#.',
	'...#ooooo#..',
	'...#rrrrr#..',
	'...#rrrrr#..',
	'....#####...',
]
const INKS: Record<string, string> = { '#': '#2a1a10', o: '#fff6e0', r: '#b93a26' }
const handUrl = () => {
	const cells = HAND.flatMap((row, y) => [...row].flatMap((c, x) => (INKS[c] ? `<path fill="${INKS[c]}" d="M${x} ${y}h1v1h-1z"/>` : [])))
	return `data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 12 15" shape-rendering="crispEdges">${cells.join('')}</svg>`)}`
}

export interface Pointed {
	x: number
	y: number
	/** Verso dove punta il dito, in radianti: 0 in su, cresce in senso orario. */
	turn: number
	/** Il punto è fuori dallo schermo: il dito sta sul bordo e indica da che parte. */
	beyond: boolean
}

/** Quanto spazio serve alla mano dentro lo schermo. */
const REACH = 64

/**
 * Dove mettere il dito per indicare un punto. Sta sotto e punta in su, oppure sopra se sotto non c'è posto.
 * `room` è la parte di schermo libera dai comandi.
 */
export function pointAt(at: { x: number; y: number }, room: { left: number; right: number; top: number; bottom: number }): Pointed {
	const inside = at.x >= room.left && at.x <= room.right && at.y >= room.top && at.y <= room.bottom
	if (inside) return { ...at, turn: at.y + REACH > room.bottom ? Math.PI : 0, beyond: false }
	const centre = { x: (room.left + room.right) / 2, y: (room.top + room.bottom) / 2 }
	const [dx, dy] = [at.x - centre.x, at.y - centre.y]
	const share = Math.min((room.right - centre.x) / Math.abs(dx || 1e-6), (room.bottom - centre.y) / Math.abs(dy || 1e-6))
	return { x: centre.x + dx * share, y: centre.y + dy * share, turn: Math.atan2(dx, -dy), beyond: true }
}

/** Secondi tra una ricerca e l'altra del pulsante da indicare. */
const LOOK_EVERY = 0.1

/** Il riquadro illuminato e il dito che indicano dove toccare: un pulsante, oppure un punto del mare. */
export class Guide {
	private root: HTMLElement | null = null
	private button: Element | null = null
	private left = 0

	hold = (root: HTMLElement | null) => {
		this.root = root
		if (root) root.querySelector('img')!.src = handUrl()
	}

	/** `at` è il punto del mare sullo schermo, null se non c'è niente da indicare lì. */
	update(dt: number, taps: string[], at: { x: number; y: number } | null) {
		const { root } = this
		if (!root) return
		this.left -= dt
		if (this.left <= 0 || (this.button && !this.button.isConnected)) {
			this.left = LOOK_EVERY
			this.look(taps)
		}
		const box = this.button?.getBoundingClientRect()
		const [width, height] = [window.innerWidth, window.innerHeight]
		const covered = !box && !!document.querySelector('.hud > :is(.panel, .hint, .level-up)')
		// Durante una festa c'è una cosa sola da toccare.
		root.hidden = (!box && (!at || covered)) || !!document.querySelector('.party')
		if (root.hidden) return
		const [ring, hand] = root.children as unknown as [HTMLElement, HTMLElement]
		const upright = height > width
		const spot = box
			? { x: box.left + box.width / 2, y: box.bottom + REACH > height ? box.top : box.bottom, turn: box.bottom + REACH > height ? Math.PI : 0, beyond: false }
			: pointAt(at!, upright ? { left: 34, right: width - 34, top: 190, bottom: height - 190 } : { left: 34, right: width - 90, top: 70, bottom: height - 70 })
		root.classList.toggle('world', !box)
		ring.hidden = spot.beyond
		const [w, h] = box ? [box.width + 10, box.height + 10] : [58, 58]
		Object.assign(ring.style, { width: `${w}px`, height: `${h}px`, transform: `translate3d(${(box ? box.left - 5 : spot.x - w / 2).toFixed(1)}px, ${(box ? box.top - 5 : spot.y - h / 2).toFixed(1)}px, 0)` })
		hand.style.transform = `translate3d(${spot.x.toFixed(1)}px, ${spot.y.toFixed(1)}px, 0) rotate(${spot.turn.toFixed(3)}rad)`
	}

	private look(taps: string[]) {
		const seen = (el: Element) => {
			const { width, height, left, top } = el.getBoundingClientRect()
			return width > 0 && height > 0 && left < window.innerWidth && (top < window.innerHeight || !!el.closest('.body'))
		}
		let found: Element | null = null
		for (const selector of taps) {
			found = [...document.querySelectorAll(selector)].find(seen) ?? null
			if (found) break
		}
		if (found === this.button) return
		this.button = found
		// In un pannello lungo il pulsante può essere più in basso di ciò che si vede.
		if (found?.closest('.panel .body')) found.scrollIntoView({ block: 'center' })
	}
}
