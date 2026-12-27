import type { Ship } from '../sim/types'

/** Per quanto si legge un numero. */
const LASTS = 1.2
/** I colpi della stessa bordata si sommano in un numero solo. */
const SALVO = 0.3

interface Mark {
	el: HTMLElement
	ship: Ship
	age: number
	total: number
	/** Quanto è spostato di lato, così non copre la scritta della nave né la bordata prima. */
	shift: number
}

/** I danni di ogni bordata, che salgono dalla nave colpita: oro quelli fatti, rossi quelli ricevuti, bianchi quelli tra altri. */
export class DamageNumbers {
	private marks: Mark[] = []
	private count = 0

	constructor(
		private readonly overlay: HTMLElement,
		private readonly place: (el: HTMLElement, ship: Ship, lift: number, shift: number) => void,
	) {}

	/** `ours` se a colpire è stata una nave del giocatore. */
	add(ship: Ship, damage: number, ours: boolean) {
		let mark = this.marks.find(m => m.ship.id === ship.id && m.age < SALVO)
		if (!mark) {
			const el = document.createElement('div')
			el.className = `damage ${ship.owner === 'player' ? 'taken' : ours ? 'dealt' : ''}`
			el.append(document.createElement('b'))
			this.overlay.append(el)
			mark = { el, ship, age: 0, total: 0, shift: 40 + (this.count++ % 2) * 24 }
			this.marks.push(mark)
		}
		mark.total += damage
		mark.el.firstElementChild!.textContent = `-${Math.max(1, Math.round(mark.total))}`
	}

	update(dt: number) {
		this.marks = this.marks.filter(mark => {
			mark.age += dt
			if (mark.age > LASTS) {
				mark.el.remove()
				return false
			}
			this.place(mark.el, mark.ship, (mark.age / LASTS) * 44, mark.shift)
			mark.el.style.opacity = String(Math.min(1, (LASTS - mark.age) / 0.4))
			return true
		})
	}

	clear() {
		for (const { el } of this.marks) el.remove()
		this.marks = []
	}
}
