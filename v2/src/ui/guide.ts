import type { IconName } from './Icon'
import type { Search } from './session'

/** Cosa fare, e perché: senza il perché si tocca a caso e non si impara niente. */
export interface Hint {
	act: string
	why: string
}
/** Un pulsante da toccare. */
export type Tap = Hint & { on: string }

/** Come si presenta una missione, e i pulsanti da toccare per compierla: vale il primo che si vede. */
interface Steps {
	icon: IconName
	taps?: Tap[]
	/** I pulsanti sono quelli di un porto: contano solo se la nave è nel porto indicato. */
	inside?: boolean
	/** Per il punto del mare da toccare. */
	there?: Hint
	/** Il bersaglio si trova dalla ricerca sulla mappa. `always` anche se è già in vista, per insegnarla. */
	seek?: { kind: Search['kind']; level?: number; always?: boolean }
	/** Assi che servono: se mancano ma sono in un premio, prima si riscuote quello. */
	planks?: number
	/** Mentre la nave ci va o combatte non c'è niente da toccare: cosa sta succedendo. */
	meanwhile?: string
}

const tap = (on: string, act: string, why: string): Tap => ({ on, act, why })
const usable = (selector: string) => `${selector}:not(:disabled)`
const offer = (name: string) => usable(`.panel [aria-label*="${name}"]`)
const tab = (name: string) => `.panel [data-tab="${name}"]:not([aria-selected="true"])`
const tool = (label: string) => `.tools [aria-label="${label}"]:not([aria-pressed="true"])`

const ENTER = tap('.target.port button.fire', 'Entra nel porto', "Dentro spendi l'oro: potenzi la nave, migliori il porto e vendi le merci.")
const YARD = tap(tab('yard'), 'Apri il Cantiere', 'Qui si potenzia la tua nave. Nei porti con cantiere navale se ne costruiscono altre.')
/** Il riquadro che dice cosa manca per costruire sta davanti a tutto. */
const LACKING = [
	tap('.lacking [aria-label^="Trova sulla mappa"]', 'Trova ciò che manca', 'Per costruire non basta l\'oro, servono anche i materiali. Qui vedi quali porti li hanno.'),
	tap('.lacking [aria-label="Chiudi"]', 'Chiudi', 'Ti manca ancora qualcosa. Affondando navi trovi oro e merci, poi torna qui.'),
]
const FIGHT = "La nave si avvicina e spara da sola, ma solo dai fianchi. Affondando un nemico guadagni esperienza e oro."
const ATTACK = tap('.target [aria-label="Attacca"]', 'Attacca', FIGHT)
const BATTLE = 'I cannoni sparano dai fianchi. Se la vita scende troppo, scappa in porto'
const SHIP_HERE: Hint = { act: 'Tocca la nave nemica', why: 'Ne vedi il livello e la vita, così capisci se puoi batterla prima di attaccarla.' }

const SINK: Steps = { icon: 'attack', taps: [ATTACK], there: SHIP_HERE, meanwhile: BATTLE }
const sink = (level: number, always = false): Steps => ({ ...SINK, seek: { kind: 'ships', level, always } })
const grow = (level?: number): Steps => ({ ...SINK, icon: 'star', seek: { kind: 'ships', level } })
const BEAST: Steps = {
	icon: 'claw',
	taps: [tap(ATTACK.on, 'Attacca', 'I mostri colpiscono solo davanti a loro, tu solo dai fianchi. Lasciano trofei che si vendono bene.')],
	there: { act: 'Vai a questo covo', why: 'Ogni covo ha il suo mostro, che dopo un po\' ritorna. Guarda il livello prima di attaccare.' },
	seek: { kind: 'beasts' },
	meanwhile: 'I mostri colpiscono solo davanti a loro: resta di lato',
}

/** Prendere un porto: cambia solo perché vale la pena. */
const assault = (why: string, icon: IconName = 'land'): Steps => ({
	icon,
	taps: [
		tap('.conquer', 'Conquista', 'Le difese sono cadute: il porto diventa tuo e comincia a lavorare per te.'),
		tap(ATTACK.on, 'Attacca le difese', 'Finché torri e navi di guardia resistono, il porto non si può prendere.'),
	],
	there: { act: 'Vai a questo porto', why },
	meanwhile: 'Batti torri e navi di guardia, poi il porto si può prendere',
})

/** Un pannello aperto, o l'elenco delle missioni. */
export const OPEN_PANEL = '.hud > .panel, .hud > .board > .panel'

/** Chiude il pannello in cui si è appena compiuta una missione. */
export const EXIT = tap(':is(.hud, .hud > .board) > .panel header [aria-label^="Chiudi"]', 'Chiudi questo pannello', 'Qui hai finito: il prossimo passo è fuori da qui.')

/** Le assi che servono sono in un premio non ancora preso. */
export const COLLECT = [
	tap(usable('.panel .claim'), 'Riscuoti il premio', 'Le merci finiscono nella stiva: da lì si usano per costruire.'),
	tap('.hud .chest', 'Apri il forziere', 'Tra i premi da riscuotere ci sono le assi che servono per costruire.'),
	EXIT,
]

const PORT_HOME = 'Tocca il tuo porto'
/** Con poca vita non si manda nessuno a combattere: prima si torna in porto. */
export const MEND: Hint = { act: 'Torna a riparare', why: 'Con così poca vita un altro scontro ti affonda. In porto la nave si ripara gratis, basta restare al molo.' }
export const WEAK = 0.4
const MY_SHIP = 'Hai punti da assegnare: finché non li usi, la nave non diventa più forte.'

const STEPS: Record<string, Steps> = {
	salpa: { icon: 'sails', there: { act: 'Tocca il mare', why: 'La nave ci va da sola. Dentro il cerchio verde nessuno ti attacca, fuori si combatte.' } },
	affonda: sink(1, true),
	bottino: { icon: 'hold', there: { act: 'Passa sopra i barili', why: "Dentro ci sono l'oro e le merci della nave affondata. Le merci occupano posto nella stiva." } },
	porto: { icon: 'port', there: { act: PORT_HOME, why: "In porto la nave si ripara, l'equipaggio si riposa e nessuno ti attacca." }, meanwhile: "Ferma al molo la nave si ripara e l'equipaggio si riposa" },
	rinforza: {
		icon: 'hull', inside: true, planks: 2,
		taps: [...LACKING, tap(offer('Scafo rinforzato'), 'Compra lo scafo rinforzato', 'La nave ha più vita e resiste a più cannonate. Costa oro e assi, che si tengono in stiva.'), YARD, ENTER],
		there: { act: PORT_HOME, why: "L'oro si spende in porto: serve a rendere la nave più forte." },
	},
	'livello-2': grow(1),
	punti: {
		icon: 'star',
		taps: [
			tap(usable('.panel [aria-label="Conferma"]'), 'Conferma', 'I punti entrano in gioco solo adesso.'),
			tap(usable('.panel [aria-label="Assegna in automatico"]'), 'Dividi i punti', 'Vita per resistere, attacco per fare più danno, stiva per portare più merci. Puoi anche sceglierli tu uno per uno.'),
			...['.level-up button', '.status button.fire', '.quick button.fire', tool('La tua nave')].map(on => tap(on, 'Apri la tua nave', MY_SHIP)),
		],
	},
	'affonda-2': sink(2),
	'cinque-1': sink(1),
	'dieci-barili': { icon: 'hold', there: { act: 'Passa sopra i barili', why: 'Le merci che raccogli si vendono in porto, finché hai posto nella stiva.' } },
	'dieci-2': sink(2),
	'tre-porti': assault('Più porti hai, più oro incassi e più mercantili puoi avere.'),
	'cinque-mostri': BEAST,
	conquista: assault('Un porto tuo produce oro e merci anche quando non giochi.'),
	migliora: {
		icon: 'plus', inside: true,
		taps: [
			...LACKING,
			tap(offer('Magazzino, livello'), 'Migliora il magazzino', 'Ci stanno più merci: quando è pieno, il porto smette di produrre.'),
			tap(tab('port'), 'Apri la scheda Porto', 'Qui vedi cosa produce il porto e cosa puoi migliorare.'),
			ENTER,
		],
		there: { act: PORT_HOME, why: 'Un porto migliorato produce di più e si difende meglio.' },
	},
	cantiere: assault('Ha un cantiere navale: solo lì si costruiscono navi nuove.', 'repair'),
	mercantile: {
		icon: 'ship', inside: true,
		taps: [...LACKING, tap(offer('Mercantile, livello 1'), 'Costruisci un mercantile', 'Porta le merci da un tuo porto a un altro e le vende: guadagni anche mentre fai altro.'), YARD, ENTER],
		there: { act: PORT_HOME, why: 'Ha un cantiere navale: qui si costruiscono i mercantili.' },
	},
	'livello-4': grow(),
	isola: assault("Con tutti i porti di un'isola, la nebbia attorno sparisce."),
	guerra: {
		icon: 'ward', inside: true, planks: 8,
		taps: [
			...LACKING,
			...['Vascello, livello 1', 'Bombarda, livello 1'].map(name => tap(offer(name), 'Costruisci una nave da guerra', 'Può combattere al tuo fianco, difendere un porto o scortare un mercantile.')),
			YARD,
			ENTER,
		],
		there: { act: PORT_HOME, why: 'Ha un cantiere navale: qui si costruiscono le navi da guerra.' },
	},
	mostro: BEAST,
	'livello-8': grow(),
	'due-isole': assault("Con tutti i porti di un'isola, la nebbia attorno sparisce."),
	ammiraglio: assault("Con 8 porti l'ammiraglio esce in mare. Batterlo apre il passaggio per il mare vicino.", 'crown'),
	'altro-mare': { icon: 'sea', there: { act: 'Passa dal varco', why: 'Di là ci sono merci nuove e nemici più forti, ma anche un porto amico da cui ripartire.' } },
	'isola-lontana': assault('In questo mare si lavorano cotone e oro grezzo: servono per tela e gioielli.'),
	'ammiraglio-2': assault("Con 8 porti in questo mare l'ammiraglio esce. Batterlo apre il mare dopo.", 'crown'),
}
export const stepsOf = (id: string): Steps => STEPS[id] ?? { icon: 'star' }

const TAB_WHY = {
	goods: 'Qui si cercano le merci.',
	ships: 'Qui ci sono le navi nemiche, dalla più vicina alla più lontana.',
	beasts: 'Qui ci sono i covi dei mostri, dal più vicino al più lontano.',
}
/** Dalla mappa al bersaglio, dall'ultimo passo al primo. */
export function seekTaps({ kind, level }: NonNullable<Steps['seek']>): Tap[] {
	// Anche il pannello di un porto ha una scheda con le navi.
	const panel = '[aria-label="Cerca sulla mappa"]'
	const ready = level === undefined ? panel : `${panel}:has(.levels [aria-label="Livello ${level}"][aria-pressed="true"])`
	return [
		tap(`${panel} [data-tab="${kind}"]:not([aria-selected="true"])`, kind === 'beasts' ? 'Scegli Mostri' : 'Scegli Nemici', TAB_WHY[kind]),
		...(level === undefined ? [] : [tap(`.levels [aria-label="Livello ${level}"]:not([aria-pressed="true"])`, `Scegli il livello ${level}`, 'Il livello dice quanto è forte un nemico: molto sopra il tuo, ti affonda lui.')]),
		tap(`${ready} .row.foe:not(.picked) [aria-label="Vai ad attaccare"]`, 'Attacca il più vicino', 'La nave ci va da sola e appena lo vede spara. Con la vela, invece, ci va senza attaccare.'),
		tap('.hud .seek', 'Tocca Cerca', 'Trova nemici, mostri e merci nel mare che hai già esplorato.'),
		tap(tool('Mappa'), 'Apri la mappa', 'Da qui vedi tutto il mare che conosci e trovi chi affrontare.'),
	]
}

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
/** La freccia, per ciò che è fuori dallo schermo: `y` è l'oro. */
const ARROW = [
	'......##......',
	'.....#yy#.....',
	'....#yyyy#....',
	'...#yyyyyy#...',
	'..#yyyyyyyy#..',
	'.#yyyyyyyyyy#.',
	'#yyyyyyyyyyyy#',
	'#####yyyy#####',
	'....#yyyy#....',
	'....#yyyy#....',
	'....#yyyy#....',
	'....#yyyy#....',
	'....######....',
]
const INKS: Record<string, string> = { '#': '#2a1a10', o: '#fff6e0', r: '#b93a26', y: '#f2c14e' }
const drawn = (rows: string[]) => {
	const cells = rows.flatMap((row, y) => [...row].flatMap((c, x) => (INKS[c] ? `<path fill="${INKS[c]}" d="M${x} ${y}h1v1h-1z"/>` : [])))
	return `data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${rows[0].length} ${rows.length}" shape-rendering="crispEdges">${cells.join('')}</svg>`)}`
}

export interface Pointed {
	x: number
	y: number
	/** Verso dove puntano dito e freccia, in radianti: 0 in su, cresce in senso orario. */
	turn: number
	/** Il punto è fuori dallo schermo: una freccia sul bordo indica da che parte. */
	beyond: boolean
}

/** Quanto spazio serve alla mano dentro lo schermo. */
const REACH = 64

/**
 * Dove mettere il dito, o la freccia, per indicare un punto. Il dito sta sotto e punta in su, oppure sopra se sotto non c'è posto.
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

/** Ciò che non si vede non si può toccare: prima ci si arriva scorrendo. */
export const scrollTo = ({ act, why }: Hint): Hint => ({ act: 'Scorri da questa parte', why: `Poi ${act[0].toLowerCase()}${act.slice(1)}. ${why}` })

/** Fin dove arriva la fila di comandi in alto, in orizzontale. */
const TOP_ROW = 60

/** Quanto lontano dal punto indicato sta la spiegazione: in mezzo c'è la mano. */
const HAND_ROOM = 70

/** Millisecondi in cui una spiegazione appena comparsa non si può toccare. */
const SETTLE = 350

/** Il riquadro illuminato e il dito che indicano dove toccare, un pulsante oppure un punto del mare, con scritto a cosa serve. */
export class Guide {
	private root: HTMLElement | null = null
	private button: Element | null = null
	private tap: Tap | null = null
	private left = 0
	private told: Hint | null = null
	private far = false
	/** Dove sta sullo schermo il punto del mare indicato, null se si indica un pulsante. */
	private spot: Pointed | null = null
	/** Quando è comparsa la spiegazione di adesso. */
	private since = 0
	/** Misure della spiegazione, prese solo quando cambia. */
	private size = { w: 0, h: 0, screen: 0 }

	/** `reach` fa ciò che si farebbe toccando il punto del mare indicato. */
	constructor(private readonly reach: (spot: Pointed) => void) {}

	/** Toccare la spiegazione, o la freccia, vale come toccare ciò che indicano. */
	follow = () => {
		// Un secondo tocco dato per sbaglio non deve eseguire anche il passo dopo.
		if (performance.now() - this.since < SETTLE) return
		if (this.button) (this.button as HTMLElement).click()
		else if (this.spot) this.reach(this.spot)
	}

	hold = (root: HTMLElement | null) => {
		this.root = root
		this.told = null
		if (!root) return
		const [hand, arrow] = root.querySelectorAll('img')
		hand.src = drawn(HAND)
		arrow.src = drawn(ARROW)
	}

	/** `at` è il punto del mare sullo schermo, null se non c'è niente da indicare lì. */
	update(dt: number, taps: Tap[], at: { x: number; y: number } | null, there?: Hint) {
		const { root } = this
		if (!root) return
		this.left -= dt
		if (this.left <= 0 || (this.button && !this.button.isConnected)) {
			this.left = LOOK_EVERY
			this.look(taps)
		}
		const box = this.button?.getBoundingClientRect()
		const [width, height] = [window.innerWidth, window.innerHeight]
		const covered = !box && !!document.querySelector('.hud > :is(.panel, .board, .hint, .level-up)')
		// Durante una festa c'è una cosa sola da toccare.
		root.hidden = (!box && (!at || covered)) || !!document.querySelector('.party')
		if (root.hidden) return
		const [ring, hand, note] = root.children as unknown as [HTMLElement, HTMLElement, HTMLElement]
		const upright = height > width
		const spot = box
			? { x: box.left + box.width / 2, y: box.bottom + REACH > height ? box.top : box.bottom, turn: box.bottom + REACH > height ? Math.PI : 0, beyond: false }
			: pointAt(at!, upright ? { left: 34, right: width - 34, top: 190, bottom: height - 190 } : { left: 34, right: width - 90, top: 70, bottom: height - 70 })
		this.spot = box ? null : spot
		root.classList.toggle('world', !box)
		root.classList.toggle('beyond', spot.beyond)
		ring.hidden = spot.beyond
		const [w, h] = box ? [box.width + 10, box.height + 10] : [58, 58]
		Object.assign(ring.style, { width: `${w}px`, height: `${h}px`, transform: `translate3d(${(box ? box.left - 5 : spot.x - w / 2).toFixed(1)}px, ${(box ? box.top - 5 : spot.y - h / 2).toFixed(1)}px, 0)` })
		hand.style.transform = `translate3d(${spot.x.toFixed(1)}px, ${spot.y.toFixed(1)}px, 0) rotate(${spot.turn.toFixed(3)}rad)`
		this.explain(note, box ? this.tap! : there, spot, box ? { top: box.top, bottom: box.bottom } : { top: spot.y - 29, bottom: spot.y + 29 }, { width, height })
	}

	private explain(note: HTMLElement, hint: Hint | undefined, spot: Pointed, box: { top: number; bottom: number }, screen: { width: number; height: number }) {
		note.hidden = !hint
		if (!hint) return
		if (hint !== this.told || spot.beyond !== this.far || this.size.screen !== screen.width) {
			this.told = hint
			this.since = performance.now()
			this.far = spot.beyond
			const { act, why } = spot.beyond ? scrollTo(hint) : hint
			note.children[0].textContent = act
			note.children[1].textContent = why
			this.size = { w: note.offsetWidth, h: note.offsetHeight, screen: screen.width }
		}
		const at = noteAt(spot, box, this.size, screen)
		note.style.transform = `translate3d(${at.x.toFixed(1)}px, ${at.y.toFixed(1)}px, 0)`
	}

	private look(taps: Tap[]) {
		const seen = (el: Element) => {
			const { width, height, left, top } = el.getBoundingClientRect()
			return width > 0 && height > 0 && left < window.innerWidth && (top < window.innerHeight || !!el.closest('.body'))
		}
		let found: Element | null = null
		for (const tap of taps) {
			found = [...document.querySelectorAll(tap.on)].find(seen) ?? null
			this.tap = tap
			if (found) break
		}
		if (found === this.button) return
		this.button = found
		// In un pannello lungo il pulsante può essere più in basso di ciò che si vede.
		if (found?.closest('.panel .body')) found.scrollIntoView({ block: 'center' })
	}
}

/** Lo spazio della nave attorno al centro dello schermo. */
const SHIP = { side: 50, over: 90, under: 55 }

/** La spiegazione sta oltre la mano; se lì non entra passa dall'altra parte, senza mai coprire ciò che si deve toccare. */
export function noteAt(
	{ x, y, turn, beyond }: Pointed,
	box: { top: number; bottom: number },
	{ w, h }: { w: number; h: number },
	screen: { width: number; height: number },
) {
	const inside = (value: number, room: number) => Math.max(8, Math.min(room - 8, value))
	// Dal bordo la freccia indica verso fuori: la spiegazione sta verso il centro.
	if (beyond) {
		const at = { x: inside(x - Math.sin(turn) * (HAND_ROOM + w / 2) - w / 2, screen.width - w), y: inside(y + Math.cos(turn) * (HAND_ROOM + h / 2) - h / 2, screen.height - h) }
		// Al centro di solito c'è la nave del giocatore, con il suo nome sopra.
		const [cx, cy] = [screen.width / 2, screen.height / 2]
		const covers = at.x < cx + SHIP.side && at.x + w > cx - SHIP.side && at.y < cy + SHIP.under && at.y + h > cy - SHIP.over
		const wide = screen.width > screen.height
		// Dalla parte opposta alla freccia, così non copre neanche lei: di fianco se lo schermo è largo.
		if (covers && wide) Object.assign(at, { x: x > cx ? cx - SHIP.side - w : cx + SHIP.side, y: inside(cy - h / 2, screen.height - h) })
		else if (covers) at.y = inside(y > cy + 1 ? cy - SHIP.over - h : cy + SHIP.under, screen.height - h)
		// In orizzontale in alto c'è la missione, che deve restare da toccare.
		if (wide) at.y = Math.max(at.y, TOP_ROW)
		return at
	}
	const below = Math.max(y, box.bottom) + HAND_ROOM
	const above = Math.min(y, box.top) - h - (turn ? HAND_ROOM : 12)
	const under = turn === 0 && below + h <= screen.height - 8
	return { x: inside(x - w / 2, screen.width - w), y: inside(under || above < 8 ? below : above, screen.height - h) }
}
