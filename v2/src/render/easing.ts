/**
 * Quando il dispositivo fatica, la nitidezza resta piena e si semplifica un po' la geometria, un gradino alla volta: prima ai
 * bordi dell'inquadratura, poi dappertutto. Appena c'è di nuovo margine si torna su, allo stesso modo.
 */

/** Quante volte più grandi diventano i particolari che si possono perdere: al centro dello schermo e ai suoi bordi. */
export const STEPS = [
	{ centre: 1, edge: 2 },
	{ centre: 1, edge: 4 },
	{ centre: 1.5, edge: 6 },
	{ centre: 2.5, edge: 8 },
	{ centre: 4, edge: 10 },
	{ centre: 6, edge: 12 },
]

/** Sotto questi fotogrammi al secondo si scende di un gradino, prima di arrivare a 50. */
const TIRED = 54
/** Da qui in su si prova a risalire: uno schermo da 60 non ne mostra di più, quanto margine resti si scopre solo provando. */
const FRESH = 58
/** Ogni quanti secondi si tirano le somme. */
const SPELL = 0.5
/** Secondi buoni di fila prima di risalire. Se poi si ricade subito la volta dopo si aspetta il doppio, così il dettaglio non va su e giù. */
const PATIENCE = 3
const MOST_PATIENCE = 60
/** Un fotogramma più lungo, se è solo, è uno scatto, per esempio una scheda appena riaperta: non dice quanto costa disegnare. */
const HITCH = 0.1

export class Easing {
	/** Gradino in uso: 0 è il dettaglio pieno. */
	step = 0
	private frames = 0
	private time = 0
	private good = 0
	private hitched = false
	private patience = PATIENCE
	/** Da quanti secondi si è risaliti l'ultima volta. */
	private climbed = Infinity

	/** Un fotogramma durato `dt` secondi. */
	feel(dt: number) {
		const alone = !this.hitched
		this.hitched = dt >= HITCH
		if (dt <= 0 || (this.hitched && alone)) return
		this.frames++
		this.time += dt
		if (this.time < SPELL) return
		const fps = this.frames / this.time
		this.climbed += this.time
		this.good = fps >= FRESH ? this.good + this.time : 0
		this.frames = this.time = 0
		if (fps < TIRED && this.step < STEPS.length - 1) {
			if (this.climbed < PATIENCE) this.patience = Math.min(MOST_PATIENCE, this.patience * 2)
			this.climbed = Infinity
			this.step++
		} else if (this.good >= this.patience && this.step > 0) {
			this.step--
			this.climbed = this.good = 0
		} else if (this.climbed > PATIENCE * 4 && this.climbed < Infinity) {
			// Ha retto: la prossima volta si risale di nuovo in fretta.
			this.patience = PATIENCE
			this.climbed = Infinity
		}
	}

	/** Torna al dettaglio pieno. */
	reset() {
		this.step = this.frames = this.time = this.good = 0
		this.patience = PATIENCE
		this.climbed = Infinity
	}
}
