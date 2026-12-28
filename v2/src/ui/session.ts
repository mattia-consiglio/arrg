import { Sound } from '../audio/sound'
import { View } from '../render/view'
import { beastHeight } from '../render/beastModel'
import { shipHeight } from '../render/shipModel'
import { ABILITIES, shipLength, attackOf, CATEGORIES, DASH, isBeast, isWarship, type WarshipId, NO_GOODS, statsFor, GOODS, GOOD_IDS, knowsHow } from '../sim/data'
import { Game, type AwayReport, type Bill } from '../sim/game'
import { dayTime, type DayTime } from '../sim/monsters'
import { SEIZE_SECONDS } from '../sim/sieges'
import { balanceOf, isWorking, missingFor, portLevel, type Balance, outputOf, stepOf, stockUsed, storeSize, worksLevel, type Output } from '../sim/production'
import {
	cargoUsed,
	enduranceOf,
	freePoints,
	repairCost,
	xpToNext,
	type Trade,
} from '../sim/progress'
import { loadsAt, madeWith, makesHere, tripsOf, withTrip } from '../sim/itinerary'
import { dealers, enemyShips, lairs, type FoundLair, type FoundShip } from '../sim/finder'
import { openSide } from '../sim/quay'
import { SETBACKS, type YardState } from '../sim/yard'
import type { BeastId, Circle, Garrison, Gear, GearId, Point, Port, Post, GoodId, Goods, Route, Ship, StatPoints, Stop, WorksId, Tally } from '../sim/types'
import { clock, decimal, upper } from './format'
import { beastUrl, iconUrl } from './Icon'
import { listen } from './input'
import { RouteHandles } from './routeHandles'
import { FACTIONS } from '../sim/factions'
import { suggestRoutes } from '../sim/advice'
import { GATE, GATES, originOf, PITCH, seaAt } from '../sim/chart'
import { goodsIn, seaIn, seaOf, skyTime, CAMPAIGN, type SeaInfo } from '../sim/seas'
import { Cloud } from './cloud'
import { MISSIONS, type Aim, type Mission, type MissionState, type Need, type Reward } from '../sim/missions'
import { OPEN_PANEL, COLLECT, EXIT, Guide, MEND, WEAK, seekTaps, stepsOf } from './guide'
import type { IconName } from './Icon'
import { Anchored, type Box } from './anchored'
import { DamageNumbers } from './damageNumbers'
import { describeCard } from '../render/trail'
import { keepAwake } from './awake'
import { Stress } from './stress'
import { adoptSave, clearBare, isBare, loadSave, peekSave, loadSettings, markLost, NO_TRIALS, saveFile, swapSave, wasLost, writeSave, writeSettings, type FoundSave, type Settings } from './save'

/** Da nord in senso orario: sullo schermo il nord è in alto. */
/** Quanto dentro la terra, dal molo, sta il pulsante per conquistare. */
const INLAND = 12
/** Dove sta il cartello di un porto: quanto dentro la terra, dal molo, e quanto in alto. */
const VILLAGE = 15
const SIGN_HEIGHT = 3
/** Quanto si scosta dal lato in cui si ormeggia. */
const ASIDE = 9
/** Pixel per metro sotto cui sulla mappa si leggono solo i nomi dei mari. */
const CROWDED = 0.27
/** Sotto questa lunghezza in pixel una nave sulla mappa si riconosce solo da una freccetta. */
const TINY = 30
/** Quanto restano a schermo le righe del bottino, e quante al massimo. */
const LOOT_SECONDS = 6
const LOOT_LINES = 7
/** Quanto lontano da un segno sulla mappa, in pixel, un tocco vale ancora per lui. */
const TOUCH = 30
const COMPASS = ['nord', 'nord-est', 'est', 'sud-est', 'sud', 'sud-ovest', 'ovest', 'nord-ovest']
/** Secondi tra una copia su Drive e la successiva. */
const CLOUD_EVERY = 120
/** Millisecondi di lavoro tra una pausa e l'altra, durante il caricamento. */
const SLICE = 24
const MAX_FRAME = 0.1
/** Quanto resta a schermo una missione compiuta: la festa, oppure il solo avviso. */
const PARTY_SECONDS = 14
const NOTICE_SECONDS = 8
/** Entro questa distanza dal molo si è nel porto indicato, e entro l'altra ci si sta già andando. */
const DOCK_REACH = 40
const UNDER_WAY = 45
const MAX_STEP = 1 / 30

export interface Hud {
	hp: number
	maxHp: number
	gold: number
	level: number
	xp: number
	xpNext: number
	attack: number
	hold: number
	loaded: number
	cargo: Goods
	mood: number
	gear: Gear
	points: StatPoints
	freePoints: number
	freeRespec: boolean
	repairCost: number
	/** Minuti di mare con le provviste a bordo. */
	endurance: number
	speed: number
	range: number
	safe: boolean
	target: {
		id: number
		name: string
		/** La fazione, null per chi non ne ha. */
		flag: string | null
		level: number
		hp: number
		maxHp: number
		/** Quello che si sa dipende dal livello del giocatore: null se non basta ancora. */
		arms: { attack: number; points: StatPoints } | null
		freight: { gold: number; goods: { id: GoodId; amount: number }[] } | null
		engaged: boolean
		inRange: boolean
		/** Il bersaglio è di fianco, dove ci sono i cannoni. */
		abeam: boolean
	} | null
	routes: {
		id: number
		state: 'lost' | 'fleeing' | 'idle' | 'docked' | 'sailing'
		level: number
		hp: number
		maxHp: number
		seconds: number
		chance: number
		quiet: boolean
		earned: number
		renew: boolean
		/** Troppe navi perse di fila: il cantiere aspetta un nuovo ordine. */
		suspended: boolean
		/** Il carico minimo che sta aspettando in porto. */
		awaits: { good: GoodId; aboard: number; need: number } | null
		/** Va in porto per essere venduto. */
		selling: boolean
		/** Il giro non porta niente a nessuno. */
		useless: boolean
		/** Oro raccolto dalle casse che sta portando. */
		gold: number
		stops: Stop[]
		shipId: number
		/** Dove va, o dove è ferma. */
		place: string
		attack: number
		speed: number
		hold: number
		cargo: Goods
	}[]
	/** Mercantile proprio selezionato: la sua rotta e chi lo sta seguendo. */
	trader: { routeId: number; watched: boolean; escorted: boolean } | null
	fleet: {
		id: number
		category: WarshipId
		level: number
		hp: number
		maxHp: number
		attack: number
		post: Post
		fighting: boolean
	}[]
	fleetMost: number
	/** Gli ordini possibili, con i posti occupati. */
	posts: { post: Post; name: string; used: number; most: number }[]
	/** Nave da guerra selezionata. */
	warship: number | null
	/** Scatto: secondi alla prossima volta, null se non è ancora sbloccato. */
	dash: { active: boolean; left: number } | null
	/** I porti del giocatore, per la schermata generale. */
	ports: {
		id: number
		name: string
		level: number
		/** Le merci del porto: quanta se ne fa e quanta ne avanza. */
		balance: Balance[]
		stock: { good: GoodId; amount: number }[]
		island: string
		specialty: Port['specialty']
		output: Output | null
		step: Output | null
		stored: number
		storeSize: number
		chest: number
		towers: number
		warships: number
		/** Magazzino pieno o materia prima finita. */
		full: boolean
		missing: GoodId | null
		exposed: boolean
		affordable: boolean
		garrison: Garrison & { suspended: boolean }
	}[]
	/** La nave che il cantiere sta costruendo da solo. */
	yard: YardState | null
	owned: { id: number; name: string; shipyard: boolean }[]
	shipyards: string[]
	traders: number
	/** Rotta aperta sulla mappa. */
	editing: number | null
	/** La merce che si sta assegnando a una rotta: prima si sceglie da dove, poi dove. */
	pick: CargoPick | null
	/** Porto toccato sulla mappa mentre si sceglie o si cerca. */
	chosen: number | null
	/** Il conto che non si è potuto pagare: si mostra cosa manca. */
	lacking: Bill | null
	search: Search | null
	/** Una rotta lunga in corso: secondi all'arrivo e velocità di adesso. */
	voyage: { seconds: number; speed: number } | null
	/** Chi si sta andando a cercare, finché non è in vista. */
	quarry: { name: string; level: number; far: number; seen: boolean; /** Si va a vederlo, non ad attaccarlo. */ calm: boolean; /** Secondi al suo ritorno nel covo. */ left: number } | null
	/** Ciò che si è appena ripescato, dal più vecchio. */
	loot: Loot[]
	away: (AwayReport & { chests: number }) | null
	following: boolean
	mapOpen: boolean
	settings: Settings
	port: {
		id: number
		name: string
		/** L'isola su cui si trova. */
		island: string
		friendly: boolean
		specialty: Port['specialty']
		prices: Port['prices']
		buys: GoodId[]
		sells: GoodId[]
		income: number
		shipyard: boolean
		stock: Goods
		storeSize: number
		levels: Port['levels']
		output: Output | null
		/** Il passaggio successivo della filiera: cosa farebbe al livello 1 finché non è costruito. */
		/** Si lavora a metà ritmo perché è notte. */
		night: boolean
		step: { built: boolean; output: Output; next: number; share: number } | null
		quality: Port['quality']
		/** Spazio e produzione dopo il prossimo miglioramento. */
		next: { storeSize: number; perMinute: number }
		guards: number
		/** Quante torri ha il porto, in piedi e in tutto. */
		towers: { standing: number; most: number }
		/** Ore di tregua rimaste, 0 se può essere attaccato, null se nessuno può prenderlo. */
		truce: number | null
	} | null
	/** Il porto che si può conquistare adesso, con un tocco. */
	prize: string | null
	/** Assalto in corso a un porto del giocatore. */
	siege: { portId: number; name: string; arrived: boolean; enemies: number; towers: number; seizing: number } | null
	sea: SeaInfo
	seas: SeaCard[]
	/** Appena battuto l'ammiraglio di questo mare. */
	victory: { sea: SeaInfo; next: SeaInfo; finale: boolean; tally: Tally } | null
	/** Che ore sono nel mondo di gioco. */
	day: DayTime
	/** Livello del covo in cui si trova la nave, se ce n'è uno. */
	lair: number | null
	/** Il prossimo tocco teletrasporta la nave. */
	leaping: boolean
	sunk: boolean
	/** Secondi in cui la nave, appena tornata in mare, non può essere colpita. */
	shelter: number
	/** La partita continua in un'altra finestra, qui è ferma. */
	superseded: boolean
	/** Appena salito di livello: la festa resta qualche secondo. */
	levelUp: { level: number; points: number; abilities: { name: string; effect: string }[] } | null
	message: { id: number; text: string } | null
	/** La missione in vista mentre si gioca: quella che il giocatore segue, altrimenti la principale. */
	mission: Goal | null
	owed: Owed[]
	/** La missione appena compiuta, da festeggiare. */
	party: Owed | null
	/** `fresh` sono quelle da accettare che il giocatore non ha ancora visto. */
	missions: { done: number; all: number; fresh: number }
}

/** Una missione da fare. */
export interface Goal {
	id: string
	title: string
	text: string
	/** Cosa sta succedendo, mentre la nave ci va o combatte. */
	now: string | null
	icon: IconName
	reward: Reward
	progress: [now: number, goal: number] | null
}

/** Una missione nell'elenco. */
export interface Listed extends Goal {
	state: MissionState
	/** Fa parte della storia: non si accetta e non si lascia. */
	story: boolean
	/** Cosa serve per cominciarla. */
	needs: Need[]
}

/** Una missione compiuta con il premio ancora da prendere. */
export interface Owed {
	id: string
	title: string
	icon: IconName
	reward: Reward
	/** Perché adesso non si può riscuotere. */
	problem: string | null
}

export interface CargoPick {
	good: GoodId
	from: number | null
}
export interface Search {
	kind: 'goods' | 'ships' | 'beasts'
	good: GoodId | null
	/** Livello esatto, null per tutti. */
	level: number | null
	/** Il nemico toccato sulla mappa. */
	picked?: string
}
/** Da quanti secondi in su una rotta è lunga. */
const LONG_VOYAGE = 15

export interface Loot {
	id: number
	icon: GoodId | 'gold'
	amount: number
	/** Parte è rimasta in mare: non c'era più posto. */
	full: boolean
}

export interface SeaCard extends SeaInfo {
	here: boolean
	beaten: boolean
	/** Quanti porti ha qui il giocatore, null se non c'è mai stato. */
	owned: number | null
	open: boolean
}


/** Tiene insieme regole, grafica e comandi, e racconta a React solo ciò che mostra. */
export class Session {
	readonly game: Game
	private readonly view: View
	private readonly stopInput: () => void
	private readonly labels = new Map<string, HTMLElement>()
	private readonly listeners = new Set<() => void>()
	private hud: Hud
	private lastPlayer!: Ship
	private readonly handles: RouteHandles
	private editing: number | null = null
	private pick: CargoPick | null = null
	private chosen: number | null = null
	private search: Search | null = null
	private lacking: Bill | null = null
	private loot: { item: Loot; left: number }[] = []
	private awayReport: Hud['away'] = null
	private hiddenAt = 0
	private superseded = false
	private victory: Hud['victory'] = null
	private levelUp: Hud['levelUp'] = null
	private levelUpLeft = 0
	private frame = 0
	/** Chiusa o senza più scheda video: non si disegna altro. */
	private stopped = false
	private lastTime = 0
	private hudLeft = 0
	private saveLeft = 5
	private message: Hud['message'] = null
	private messageLeft = 0
	private settings = loadSettings()
	private readonly damages: DamageNumbers
	/** Con `?prova` nell'indirizzo la grafica si accende un pezzo alla volta, su una copia della partita che non si salva. */
	private readonly guided = new URLSearchParams(location.search).has('prova')
	/** Con `?sforzo` il gioco si guida da solo e fa tutto ciò che pesa, anche questo su una copia. */
	private readonly straining = new URLSearchParams(location.search).has('sforzo')
	/** Una prova della grafica: la partita è una copia e non si salva nulla. */
	readonly diagnosing = this.guided || this.straining
	stress: Stress | null = null
	private readonly sound = new Sound(this.settings.sound)

	constructor(
		canvas: HTMLCanvasElement,
		private readonly overlay: HTMLElement,
	) {
		const saved = this.diagnosing ? peekSave() : loadSave()
		this.game = new Game(Date.now() | 0, saved?.game)
		if (saved) this.catchUp(saved.away)
		this.applyTrials()
		if (this.diagnosing) Object.assign(this.settings, { richEffects: true, cubeFog: this.straining })
		this.view = new View(canvas, this.game, this.settings.richEffects, this.guided, isBare() && !this.diagnosing)
		this.view.autoCenter = this.settings.autoCenter
		this.view.setLayeredFog(this.settings.cubeFog)
		canvas.addEventListener('webglcontextlost', this.contextLost)
		this.handles = new RouteHandles(overlay, this.view, this.game.fleet, (route, stops) =>
			this.setStops(route.id, stops),
		)
		this.stopInput = listen(canvas, this.view, { tap: this.tap })
		this.damages = new DamageNumbers(overlay, (el, ship, lift, shift) => {
			const p = this.view.toScreen(ship, this.mastHeight(ship) * 0.6)
			el.style.transform = `translate3d(${(p.x + shift).toFixed(1)}px, ${(p.y - lift).toFixed(1)}px, 0) translate(-50%, -100%)`
		})
		this.hud = this.readHud()
		window.addEventListener('resize', this.resize)
		window.addEventListener('pagehide', this.save)
		window.addEventListener('pointerup', this.sound.wake)
		window.addEventListener('keydown', this.sound.wake)
		window.addEventListener('click', this.clicked)
		document.addEventListener('visibilitychange', this.visibility)
		if (saved?.joined) this.say("Ora i mari sono un'unica mappa, divisi da mura: battendo l'ammiraglio si aprono i varchi verso il mare accanto", 12)
		if (!this.diagnosing && wasLost()) this.say('La scheda video si era interrotta: ora la grafica è più leggera. Puoi rialzarla dalle Impostazioni', 9)
	}

	/** Prepara la grafica lasciando respirare la pagina, poi il gioco comincia. Il tempo della partita intanto è fermo. */
	async start(report: (what: string, share: number) => void) {
		if (this.diagnosing) keepAwake(() => this.testing)
		const work = this.view.prepare()
		let rest = performance.now() + SLICE
		for (let step = work.next(); !step.done; step = work.next()) {
			if (this.stopped) return false
			if (performance.now() < rest) continue
			report(step.value.what, step.value.share)
			// Un timer e non un fotogramma: così si carica anche con la finestra nascosta.
			await new Promise(done => setTimeout(done))
			rest = performance.now() + SLICE
		}
		if (this.stopped) return false
		if (this.straining) this.stress = new Stress(this.game, this.view, describeCard(this.view.renderer.getContext()))
		this.lastTime = performance.now()
		this.frame = requestAnimationFrame(this.tick)
		return true
	}

	/** Il browser ha tolto la scheda video alla pagina: si salva e si riparte, più leggeri se è successo mentre si giocava. */
	private readonly contextLost = () => {
		this.stopped = true
		cancelAnimationFrame(this.frame)
		if (this.diagnosing) return
		this.save()
		if (this.superseded) return
		const restart = () => window.setTimeout(() => location.reload(), 1500)
		if (!document.hidden) {
			markLost()
			this.say('La scheda video si è interrotta: riparto con una grafica più leggera', 60)
			restart()
		} else document.addEventListener('visibilitychange', restart, { once: true })
	}

	/** Una prova è in corso: lo schermo resta acceso e i comandi non rispondono. */
	get testing() {
		return this.diagnosing && !this.stopped && (this.stress?.running ?? !this.view.diagnosis?.done)
	}

	diagnosis = () => this.stress?.report() ?? this.view.diagnosis?.report() ?? ''

	dispose() {
		this.stopped = true
		this.view.renderer.domElement.removeEventListener('webglcontextlost', this.contextLost)
		this.view.stopTrail()
		cancelAnimationFrame(this.frame)
		this.stopInput()
		window.removeEventListener('resize', this.resize)
		window.removeEventListener('pagehide', this.save)
		window.removeEventListener('pointerup', this.sound.wake)
		window.removeEventListener('keydown', this.sound.wake)
		window.removeEventListener('click', this.clicked)
		this.sound.dispose()
		document.removeEventListener('visibilitychange', this.visibility)
		this.handles.dispose()
		this.overlay.replaceChildren()
		this.view.renderer.dispose()
	}

	// --- Collegamento con React ---

	subscribe = (listener: () => void) => {
		this.listeners.add(listener)
		return () => {
			this.listeners.delete(listener)
		}
	}
	snapshot = () => this.hud

	toggleMap = () => {
		this.view.toggleMap()
		if (!this.view.mapOpen) this.putAway()
		this.publish()
	}
	/** Chiude ciò che stava accanto alla mappa. */
	private putAway() {
		Object.assign(this, { editing: null, pick: null, chosen: null, search: null })
		this.view.beside = false
	}
	center = () => {
		this.view.center()
		this.putAway()
		this.publish()
	}
	change = (patch: Partial<Settings>) => {
		this.settings = { ...this.settings, ...patch }
		writeSettings(this.settings)
		this.view.autoCenter = this.settings.autoCenter
		if (patch.richEffects) clearBare()
		if (patch.sound) this.sound.set(patch.sound)
		this.applyTrials()
		if (patch.cubeFog !== undefined) this.view.setLayeredFog(patch.cubeFog)
		if (patch.richEffects !== undefined) this.view.setRichEffects(patch.richEffects)
		this.publish()
	}
	private readonly clicked = ({ target }: MouseEvent) => {
		if (target instanceof Element && target.closest('button, label, [role=option]')) this.sound.tap()
	}
	/** Accende o spegne solo la musica o solo gli effetti. Spento anche l'ultimo, è tutto muto. */
	toggleTrack = (track: 'music' | 'effects') => {
		const { sound } = this.settings
		const on = { music: !sound.muted && !sound.noMusic, effects: !sound.muted && !sound.noEffects }
		on[track] = !on[track]
		const muted = !on.music && !on.effects
		this.change({ sound: { ...sound, muted, noMusic: !muted && !on.music, noEffects: !muted && !on.effects } })
	}
	toggleSound = () => this.change({ sound: { ...this.settings.sound, muted: !this.settings.sound.muted } })
	/** Comincia una partita nuova, o torna a quella messa da parte. Quella in corso non si perde. */
	switchGame = (fresh: boolean) => this.changeGame(() => swapSave(fresh))
	/** Riparte dalla partita di un file. */
	openGame = (found: FoundSave) => this.changeGame(() => adoptSave(found))
	readonly cloud = new Cloud()
	private cloudLeft = CLOUD_EVERY
	/** Manda la partita su Google Drive. `force` scrive anche sopra a quella di un altro dispositivo. */
	syncCloud = (force = false) => {
		this.save()
		this.cloudLeft = CLOUD_EVERY
		return this.cloud.sync(force)
	}
	/** Continua dalla partita trovata su Drive. */
	takeCloud = (found: FoundSave, mark: string) => {
		this.cloud.accept(mark)
		this.openGame(found)
	}
	/** Una volta collegati, la copia si aggiorna da sola finché vale il permesso di Google. */
	private refreshCloud(dt: number) {
		if (!this.cloud.connected || this.superseded || this.diagnosing) return
		this.cloudLeft -= dt
		if (this.cloudLeft > 0) return
		void this.syncCloud().then(result => {
			if (result.type === 'clash') this.say("Su Google Drive c'è una partita di un altro dispositivo: scegli dalle Impostazioni", 6)
		})
	}

	/** La partita com'è adesso, in un file. */
	gameFile = () => {
		this.save()
		return saveFile()
	}
	private changeGame(change: () => void) {
		this.save()
		if (this.superseded) return
		change()
		// Da qui in poi questa finestra non salva più: scriverebbe sopra all'altra partita.
		this.superseded = true
		location.reload()
	}
	/** Ogni acquisto o assegnazione si salva subito. */
	private readonly settle = <T>(result: T) => {
		this.save()
		this.publish()
		return result
	}
	trade = (trade: Trade) => this.settle(this.game.trade(trade))
	buyGear = (id: GearId) => this.settle(this.game.buyGear(id))
	moveGoods = (id: GoodId, amount: number) => this.settle(this.game.moveGoods(id, amount))
	setShare = (share: number) => this.settle(this.game.setShare(share))
	upgrade = (id: WorksId) => this.settle(this.game.upgrade(id))
	upgradeTrader = (routeId: number) => this.settle(this.game.upgradeTrader(routeId))
	upgradeWarship = (id: number) => this.settle(this.game.upgradeWarship(id))
	order = (id: number, post: Post) => this.settle(this.game.order(id, post))
	dash = () => this.settle(this.game.dash())
	buyWarship = (id: WarshipId) => {
		const ship = this.settle(this.game.buyWarship(id))
		if (!ship) return
		const { name } = CATEGORIES[id]
		this.say(ship.post?.kind === 'follow' ? `${name}: ti segue. Cambia ordine da Flotta` : `${name}: resta a difesa di ${this.portName(ship.post!.id)}`, 5)
	}
	buyTrader = () => {
		const route = this.settle(this.game.buyTrader())
		if (!route) return
		this.say(
			route.stops.length < 2
				? 'Il mercantile aspetta in questo porto. Dagli una rotta da Rotte'
				: 'Il mercantile riprende la rotta di quello affondato',
			5,
		)
	}
	private portById = (id: number) => this.game.world.ports.find(p => p.id === id)!
	private routeById = (id: number | null) => this.game.world.routes.find(r => r.id === id)
	/** I porti del giocatore da cui si può caricare una merce, dal più vicino al mercantile. */
	sourcesOf(good: GoodId) {
		const at = this.portById(this.routeById(this.editing)?.stops[0].portId ?? this.game.nearestPort().id).dock
		const far = (port: Port) => Math.hypot(port.dock.x - at.x, port.dock.z - at.z)
		return this.game.world.ports.filter(p => p.owner === 'player' && loadsAt(p).includes(good)).sort((a, b) => far(a) - far(b))
	}
	/** Comincia ad assegnare una merce alla rotta aperta. */
	startPick = (good: GoodId | null, from: number | null = null) => {
		const sources = good ? this.sourcesOf(good) : []
		this.pick = good && { good, from: from ?? (sources.length === 1 ? sources[0].id : null) }
		this.chosen = null
		this.publish()
	}
	/** Il porto scelto è la partenza, se manca ancora, altrimenti la meta. */
	pickPort = (portId: number) => {
		const { pick } = this
		const route = this.routeById(this.editing)
		if (!pick || !route) return
		const port = this.portById(portId)
		const name = GOODS[pick.good].name.toLowerCase()
		if (port.owner !== 'player') return this.say(this.game.vision.knows(port.dock) ? `${port.name} è nemico: prima va conquistato` : 'Questo porto non l\'hai ancora esplorato', 3)
		if (pick.from === null) {
			if (!loadsAt(port).includes(pick.good)) return this.say(`${port.name} non ha ${name} da caricare`, 3)
			return this.startPick(pick.good, portId)
		}
		if (portId === pick.from) return this.say(`${port.name} è già la partenza: ora tocca dove portarla`, 3)
		if (!port.buys.includes(pick.good)) return this.say(`${port.name} non compra ${name}`, 3)
		this.carry(pick.good, pick.from, portId)
	}
	/** Le rotte migliori per una merce, con il mercantile indicato. */
	suggest(routeId: number, good: GoodId, from: number | null) {
		const sources = this.sourcesOf(good).filter(p => from === null || p.id === from)
		return suggestRoutes(this.game, this.routeById(routeId)!, good, sources)
	}
	/** Aggiunge un trasporto alla rotta aperta. */
	carry = (good: GoodId, from: number, to: number) => {
		const route = this.routeById(this.editing)
		if (!route) return
		this.pick = null
		this.chosen = null
		this.setStops(route.id, withTrip(route.stops, good, from, to, this.portById))
		this.frameRoute()
	}
	/** Porta una merce a tutti i porti che la comprano. */
	distribute = (good: GoodId, from: number) => {
		const route = this.routeById(this.editing)
		if (!route) return
		this.pick = null
		this.setStops(route.id, this.game.fleet.distribution(good, from))
		this.frameRoute()
	}
	/** Il mercantile lascia il giro e aspetta alla prima tappa. */
	clearRoute = (routeId: number) => {
		const route = this.routeById(routeId)
		if (route) this.setStops(routeId, [{ portId: route.stops[0].portId, deliver: 'auto', load: null, via: [] }])
	}
	choosePort = (portId: number | null) => {
		this.chosen = portId
		this.publish()
	}
	/** Una rotta per una merce, con il primo mercantile che non ha niente da fare. Se si sa già da dove a dove, nasce completa. */
	routeFor = (good: GoodId, from: number | null = null, to: number | null = null) => {
		const idle = this.game.world.routes.find(r => r.stops.length < 2 && !r.selling && this.game.fleet.shipOf(r))
		if (!idle) {
			this.say('Nessun mercantile libero: comprane uno al cantiere, o togline uno dalla sua rotta', 5)
			return false
		}
		this.editRoute(idle.id)
		if (from !== null && to !== null) this.carry(good, from, to)
		else this.startPick(good, from)
		return true
	}
	/** Apre la ricerca accanto alla mappa, o la chiude. */
	/** Costruisce se c'è tutto, altrimenti dice cosa manca. */
	afford = (bill: Bill, act: () => void) => {
		if (bill.ready && (this.game.player?.gold ?? 0) >= bill.cost) return act()
		this.lacking = bill
		this.publish()
	}
	closeLacking = () => {
		this.lacking = null
		this.publish()
	}
	openSearch = (search: Search | null) => {
		this.putAway()
		this.search = search
		this.view.beside = !!search
		if (search && !this.view.mapOpen) this.view.toggleMap()
		this.publish()
	}
	/** Porta la mappa su ciò che si è trovato. */
	show = (at: { x: number; z: number }) => {
		this.view.lookAt(at)
		this.publish()
	}
	/** Porta la mappa su un nemico, con la zona in cui si trova. */
	showFoe = (foe: FoundShip | FoundLair) => {
		if (this.search) this.search = { ...this.search, picked: foe.key }
		this.show(foe.at)
	}
	/** Raggiunge un nemico o un mostro senza attaccarlo, anche se si sposta. */
	approach = (foe: FoundShip | FoundLair) => {
		if (!this.game.hunt(foe, true)) return
		if (this.search) this.search = { ...this.search, picked: foe.key }
		if (this.game.quarry) this.say(`Si salpa verso ${foe.category ? CATEGORIES[foe.category].name : 'il covo'}`)
		this.publish()
	}
	/** La nave o il mostro che si sta cercando. */
	private quarryShip() {
		const { quarry, world } = this.game
		if (!quarry) return
		return this.game.ship('shipId' in quarry ? quarry.shipId : (world.lairs.find(l => l.id === quarry.lairId)?.shipId ?? null))
	}
	/** Le zone di mare da disegnare: di chi si sta cercando e di chi si sta raggiungendo. */
	private hideouts(map: boolean) {
		const { quarry } = this.game
		const areas = new Map<string, Circle>()
		const prey = quarry && this.quarryShip()
		if (quarry && prey) areas.set('shipId' in quarry ? `ship-${quarry.shipId}` : `lair-${quarry.lairId}`, this.game.whereabouts(prey))
		if (map) for (const { key, at, r } of this.marked()) areas.set(key, { ...at, r })
		return [...areas.values()].filter(area => area.r > 0)
	}
	/** Ciò che la mappa evidenzia: solo con un livello scelto, altrimenti sarebbe coperta di segni. */
	found(): (FoundShip | FoundLair)[] {
		const { search } = this
		if (!search || search.kind === 'goods' || search.level === null) return []
		const all = search.kind === 'ships' ? enemyShips(this.game) : lairs(this.game)
		return all.filter(f => f.level === search.level)
	}
	/** I segni sulla mappa: anche il nemico toccato, qualunque livello si stia cercando. */
	private marked() {
		const found = this.found()
		const picked = this.picked()
		return picked && !found.some(f => f.key === picked.key) ? [...found, picked] : found
	}
	/** Il nemico toccato sulla mappa mentre si cerca. */
	picked() {
		const key = this.search?.picked
		return key ? [...enemyShips(this.game), ...lairs(this.game)].find(f => f.key === key) : undefined
	}
	/** Chiude la mappa e va ad attaccare chi si è trovato: subito se è in vista, altrimenti appena lo si vede. */
	hunt = (prey: FoundShip | FoundLair) => {
		if (!this.game.hunt(prey)) return
		this.putAway()
		this.view.selectedId = null
		this.view.mapOpen = false
		this.view.center()
		this.publish()
	}
	/** Salpa verso ciò che si è trovato, porto o punto del mare. La ricerca resta aperta: si vede la rotta e si può cambiare idea. */
	goThere = (to: { x: number; z: number } | { portId: number }, name = 'quel punto') => {
		if (!this.game.player) return
		if ('portId' in to) {
			if (this.boundFor(to.portId)) return this.say(`${this.game.player.docked ? 'Sei già a' : 'La nave va già a'} ${name}`)
			this.game.disengage()
			this.game.dockAt(to.portId)
		} else {
			// Chi va in un punto preciso non vuole fermarsi a combattere.
			this.game.disengage()
			this.game.sailTo(to)
		}
		this.say(`Si salpa verso ${name}`)
		this.publish()
	}
	/** Vero se la nave è già diretta, o ormeggiata, a quel porto. */
	boundFor = (portId: number) => this.game.player?.dockPort === portId && !this.game.player.chasing
	/** Un tocco sulla mappa mentre si cerca porta lì la nave, qualunque cosa si tocchi: di un nemico o un porto si apre anche la scheda. */
	private tapSearch(search: Search, x: number, y: number) {
		const near = (at: { x: number; z: number }) => {
			const p = this.view.toScreen(at)
			return Math.hypot(p.x - x, p.y - y)
		}
		const mark = this.found()
			.map(f => ({ key: f.key, d: near(f.at) }))
			.filter(f => f.d < TOUCH)
			.sort((a, b) => a.d - b.d)[0]
		const port = mark ? null : this.view.stopAt(x, y, TOUCH)
		const ship = mark || port !== null ? null : this.view.shipAt(x, y)
		const lair = ship && isBeast(ship.category) ? this.game.world.lairs.find(l => l.shipId === ship.id) : undefined
		const picked = mark?.key ?? (lair ? `lair-${lair.id}` : ship?.owner === 'enemy' ? `ship-${ship.id}` : undefined)
		this.search = { ...search, picked }
		this.choosePort(port)
		this.view.markTap(x, y)
		const foe = this.picked()
		if (foe) return this.approach(foe)
		if (port !== null) return this.goThere({ portId: port }, this.portById(port).name)
		const sea = this.view.seaAt(x, y)
		if (!sea) return
		this.goThere(sea)
		this.warnOfWalls(sea)
	}
	/** Si mostra solo per le rotte lunghe, ma poi fino all'arrivo. */
	private voyaging = false
	private readVoyage(): Hud['voyage'] {
		const { arrival, player, escorting } = this.game
		// Chi insegue o segue qualcuno cambia meta di continuo: conta solo quanto è lontana adesso.
		const settled = !player?.chasing && escorting === null
		this.voyaging = arrival >= LONG_VOYAGE || (this.voyaging && settled && arrival > 0)
		return player && this.voyaging ? { seconds: arrival, speed: player.speed } : null
	}
	private readQuarry(): Hud['quarry'] {
		const { quarry, player } = this.game
		if (!quarry || !player) return null
		const lair = 'lairId' in quarry ? this.game.world.lairs.find(l => l.id === quarry.lairId) : undefined
		const who = lair ? this.game.lairs.resident(lair) : 'shipId' in quarry ? this.game.ship(quarry.shipId) : undefined
		const end = player.path[player.path.length - 1] ?? player
		const prey = this.quarryShip()
		return {
			name: who ? CATEGORIES[who.category].name : 'Mostro',
			level: who?.level ?? lair?.level ?? 0,
			far: Math.round(Math.hypot(end.x - player.x, end.z - player.z)),
			seen: !!prey && this.game.sees(prey),
			calm: !!quarry.calm,
			left: lair && lair.shipId === null ? Math.max(0, lair.left) : 0,
		}
	}
	dropRoute = (id: number) => this.settle(this.game.dropRoute(id))
	sellShip = (id: number) => {
		if (this.settle(this.game.sellShip(id))) return
		const route = this.game.world.routes.find(r => r.shipId === id)
		const port = route && this.settle(this.game.putOnSale(route.id))
		if (port) this.say(`Il mercantile va a ${port.name}: si vende appena attracca`, 5)
		else this.say('Una nave da guerra si vende in un tuo porto, lontano da un combattimento', 4)
	}
	/** Toglie un mercantile dalla rotta, o dalla vendita: resta in porto ad aspettare ordini. */
	retire = (routeId: number) => {
		const route = this.routeById(routeId)
		if (route) route.selling = false
		const port = this.settle(this.game.retire(routeId))
		if (port) this.say(`Il mercantile è libero: aspetta ordini a ${port.name}`, 4)
	}
	/** Quanta merce aspettare a una tappa prima di ripartire, 0 per non aspettare. */
	setLeast = (routeId: number, place: number, least: number) => {
		const stop = this.routeById(routeId)?.stops[place]
		if (stop) this.settle(Object.assign(stop, { least }))
	}
	refit = (id: number, category: 'cargo' | WarshipId) => {
		if (this.settle(this.game.refit(id, category)))
			this.say(category === 'cargo' ? 'Ora è un mercantile: dagli una rotta da Mercantili' : `Ora è: ${CATEGORIES[category].name}. Cambia il suo ordine da Navi da guerra`, 5)
	}
	/** Il giro che svuota le casse di tutti i porti. */
	collectGold = (routeId: number, centre?: number) => {
		const route = this.routeById(routeId)
		if (route) this.setStops(routeId, this.game.fleet.collection(centre ?? route.stops[0].portId))
		this.frameRoute()
	}
	renew = (routeId: number, renew: boolean) => {
		const route = this.game.world.routes.find(r => r.id === routeId)
		if (route) this.settle(Object.assign(route, { renew, losses: 0 }))
	}
	garrison = (portId: number, change: Partial<Garrison>) => {
		const port = this.game.world.ports.find(p => p.id === portId)
		if (port) this.settle(Object.assign(port.garrison, change, { losses: 0 }))
	}
	/** I porti del giocatore, dal più vicino alla sua nave. */
	harbours = () => this.game.harbours()
	sailToPort = (portId: number) => this.defend(portId)
	setStops = (id: number, stops: Stop[]) => this.settle(this.game.setStops(id, stops))
	editRoute = (id: number | null) => {
		this.putAway()
		this.editing = id
		if ((id !== null) !== this.view.mapOpen) this.view.toggleMap()
		this.frameRoute()
		this.publish()
	}
	/** Inquadra i porti tra cui scegliere, e la rotta con le sue deviazioni. */
	private frameRoute() {
		const { world, fleet } = this.game
		const route = world.routes.find(r => r.id === this.editing)
		if (!route) return
		this.view.editing = route
		this.view.showRoute([...fleet.plan(route).legs.flat(), ...world.ports.filter(p => p.owner === 'player').map(p => p.dock)])
	}
	closeAway = () => {
		this.awayReport = null
		this.publish()
	}
	readonly prizeButton = new Anchored()
	conquer = () => this.settle(this.game.conquer())
	repairNow = () => this.settle(this.game.repairNow())
	setLevel = (level: number) => {
		if (this.settle(this.game.setLevel(level))) this.say(`Ora sei al livello ${level}`)
	}
	/** Gli aiuti valgono solo con la modalità debug accesa. */
	private applyTrials() {
		this.game.setTrials(this.settings.debug ? this.settings.trials : NO_TRIALS)
	}
	setHour = (hour: number) => {
		this.game.setHour(hour)
		this.publish()
	}
	/** Il prossimo tocco sul mare o sulla mappa porta subito lì la nave. */
	private leaping = false
	leap = () => {
		this.leaping = !this.leaping
		this.publish()
	}
	call = (kind: BeastId) => this.settle(this.game.call(kind))
	surrender = (portId: number) => this.settle(this.game.surrender(portId))
	assignPoints = (points: StatPoints) => this.settle(this.game.assignPoints(points))
	attack = () => {
		if (this.view.selectedId !== null) this.game.attack(this.view.selectedId)
		this.publish()
	}
	/** La telecamera segue un mercantile, o torna sulla nave del giocatore. */
	watch = (shipId: number | null) => {
		if (shipId === null) this.view.center()
		else {
			this.view.selectedId = shipId
			this.view.watch(shipId)
		}
		this.publish()
	}
	/** La nave del giocatore segue un mercantile, o smette. */
	escort = (shipId: number | null) => {
		this.game.escort(shipId)
		if (shipId !== null) this.view.center()
		this.publish()
	}
	release = () => {
		// Chiudere la scheda di un mercantile non interrompe un combattimento.
		if (this.game.ship(this.view.selectedId)?.owner !== 'player') this.game.disengage()
		this.view.selectedId = null
		this.publish()
	}
	/** Salpa verso un porto sotto assalto. */
	defend = (portId: number) => {
		this.game.dockAt(portId)
		this.view.center()
		this.publish()
	}
	goHome = () => {
		this.game.dockAt(this.game.nearestPort().id)
		this.publish()
	}

	// --- Comandi sul mare ---

	private tap = (x: number, y: number, double: boolean) => {
		// Mentre si modifica una rotta un tocco sbagliato non deve far partire la nave.
		if (this.editing !== null) {
			const port = this.view.stopAt(x, y)
			if (port !== null && this.pick) this.pickPort(port)
			else if (port !== null) this.choosePort(port)
			return
		}
		if (this.search) {
			this.tapSearch(this.search, x, y)
			return
		}
		if (this.leaping) {
			const sea = this.view.seaAt(x, y)
			if (!sea) return
			this.leaping = false
			this.view.selectedId = null
			if (this.game.teleport(sea)) this.view.leap()
			this.publish()
			return
		}
		const ship = this.view.shipAt(x, y)
		if (ship) {
			const already = this.view.selectedId === ship.id
			this.view.selectedId = ship.id
			if (double && ship.owner === 'player') this.game.escort(ship.id)
			else if (double) this.game.attack(ship.id)
			else if (already) this.release()
		} else {
			const sea = this.view.seaAt(x, y)
			const port = this.view.portAt(x, y) ?? (sea && this.game.berthNear(sea)?.id) ?? null
			this.view.markTap(x, y)
			if (port !== null) this.game.dockAt(port)
			else if (sea) {
				this.game.sailTo(sea)
				this.warnOfWalls(sea)
			}
		}
		this.publish()
	}

	/** Chi tocca un mare ancora chiuso arriva fino alle mura: gli si dice come si apre. */
	private warnOfWalls(p: Point) {
		const { seas } = this.game.world
		const closed = seaAt(p)
		if (seas[closed - 1]?.open) return
		const next = seas.find(sea => !sea.open)!
		this.say(
			closed === next.number
				? `${next.name}: i varchi sono chiusi. Si aprono battendo ${seas[closed - 2].admiral}`
				: `Oltre queste mura non si passa ancora. Il prossimo mare ad aprirsi è il ${next.name}`,
			5,
		)
	}

	// --- Ciclo ---

	private tick = (now: number) => {
		this.frame = requestAnimationFrame(this.tick)
		const began = performance.now()
		const dt = Math.min(MAX_FRAME, (now - this.lastTime) / 1000 || 0)
		this.stress?.step((now - this.lastTime) / 1000 || 0)
		this.lastTime = now
		for (let left = this.superseded ? 0 : dt; left > 0; left -= MAX_STEP) this.game.step(Math.min(left, MAX_STEP))
		for (const event of this.game.world.events) {
			this.view.handle(event)
			this.sound.handle(event, this.view.earshot)
			if (event.type === 'hit' && this.settings.damageNumbers && this.view.mapProgress < 0.5) {
				// Dopo l'ultimo colpo la nave non è più tra quelle in mare.
				const ship = this.game.ship(event.shipId) ?? this.game.world.events.flatMap(e => (e.type === 'sunk' && e.ship.id === event.shipId ? e.ship : []))[0]
				if (ship && this.game.sees(ship)) this.damages.add(ship, event.damage, this.game.ship(event.fromId)?.owner === 'player')
			}
			if (event.type === 'pickup') this.haul('gold', event.gold)
			if (event.type === 'xp') this.say(`+${event.amount} XP`)
			if (event.type === 'levelUp') this.celebrate(event.level)
			if (event.type === 'safeWater')
				this.say(event.inside ? 'Zona sicura: qui nessuno ti attacca' : 'Lasci la zona sicura')
			if (event.type === 'collected') this.say(`+${event.gold} oro dalla cassa del porto`)
			if (event.type === 'conquered') {
				this.say(`${event.port.name} è tua!`, 5)
				this.save()
			}
			if (event.type === 'sold') this.say(event.chests ? `Raccolta arrivata a ${this.portName(event.portId)}: +${event.gold} oro, ora è tuo` : `+${event.gold} oro da una rotta`, event.chests ? 4 : undefined)
			if (event.type === 'built')
				this.say(`Il cantiere ha varato ${event.category === 'cargo' ? 'un mercantile' : CATEGORIES[event.category].name.toLowerCase()} per ${this.portName(event.portId)}`, 4)
			if (event.type === 'suspended')
				this.say(`Due navi perse di fila: ordine del cantiere sospeso ${event.what === 'route' ? 'per una rotta' : `per ${this.portName(event.portId)}`}`, 7)
			if (event.type === 'shipSold') this.say(`Nave venduta a ${this.portName(event.portId)}: +${event.gold} oro`, 5)
			if (event.type === 'raided') this.say('Un tuo mercantile è sotto attacco!', 4)
			if (event.type === 'sunk' && event.ship.owner === 'player' && event.ship.id !== this.game.world.playerId)
				this.say(
					event.ship.category === 'tower'
						? 'Una tua torre è distrutta'
						: event.ship.category === 'cargo'
							? 'Un tuo mercantile è affondato'
							: `${CATEGORIES[event.ship.category].name} della tua flotta: affondata`,
					5,
				)
			if (event.type === 'ranOut')
				this.say(`${GOODS[event.supply].name}: scorta finita, l'umore cala`, 4)
			if (event.type === 'repelled') this.say(`${this.portName(event.portId)} è salvo!`, 5)
			if (event.type === 'lost') this.say(`Hai perso ${this.portName(event.portId)}. Puoi riconquistarlo`, 7)
			if (event.type === 'lair') {
				const lair = this.game.world.lairs.find(l => l.id === event.lairId)!
				const here = lair.shipId === null ? null : this.game.lairs.resident(lair)
				this.say(here ? `Acque di mostri! ${CATEGORIES[here.category].name}, livello ${here.level}` : 'Covo vuoto: qui tornerà un mostro', 4)
			}
			if (event.type === 'loot') {
				if (event.amount) this.haul(event.good, event.amount, event.full)
				else this.say(`Stiva piena: ${GOODS[event.good].name} resta in mare`, 3)
			}
			if (event.type === 'brawl') {
				const { player } = this.game
				if (player) this.say(`Cannonate a ${COMPASS[Math.round(Math.atan2(event.at.x - player.x, player.z - event.at.z) / (Math.PI / 4) + 8) % 8]}: Marina e Bucanieri si danno battaglia`, 6)
			}
			if (event.type === 'mission') {
				this.parties.push(event.id)
				this.leaving = !!document.querySelector(OPEN_PANEL)
			}
			if (event.type === 'united') this.say('Marina e Bucanieri si alleano contro di te!', 5)
			if (event.type === 'boss') this.say(`${upper(seaOf(event.sea).admiral)} è in mare! Cerca la corona sulla mappa`, 9)
			if (event.type === 'bossBeaten') {
				this.victory = { sea: seaOf(event.sea), next: seaOf(event.sea + 1), finale: event.sea === CAMPAIGN, tally: { ...this.game.world.tally } }
				this.view.celebrate()
				this.save()
			}
			if (event.type === 'spotted') {
				this.view.selectedId = event.shipId
				const name = CATEGORIES[this.game.ship(event.shipId)!.category].name
				this.say(event.calm ? `${name} in vista` : 'Nemico in vista: si attacca!', 4)
			}
			if (event.type === 'vanished') this.say('Non c\'è più: qualcun altro l\'ha affondata', 4)
			if (event.type === 'lostInterest') this.say('Ha smesso di inseguirti')
			if (event.type === 'respawn')
				this.say(`Riparti da ${this.game.nearestPort().name}, livello ${this.game.player?.level}`, 5)
		}
		this.game.world.events.length = 0
		this.sound.step(dt, this.game.inBattle)
		const selected = this.game.ship(this.view.selectedId)
		if (!selected || !this.game.sees(selected)) this.view.selectedId = null
		// Avvicinando la mappa durante la ricerca si torna al gioco: il pannello si chiude, la caccia in corso continua.
		if (this.search && !this.view.mapOpen) {
			this.putAway()
			this.publish()
		}
		const edited = this.game.world.routes.find(r => r.id === this.editing) ?? null
		this.view.editing = edited
		this.view.hideouts = this.hideouts(this.view.mapOpen)
		this.view.render(dt)
		this.handles.sync(edited)
		this.placeLabels()
		this.placePrize(dt)
		this.pointOut(dt)
		this.entertain(dt)
		if (this.view.mapProgress < 0.5) this.damages.update(dt)
		else this.damages.clear()

		this.levelUpLeft -= dt
		if (this.levelUp && this.levelUpLeft <= 0) this.levelUp = null
		this.messageLeft -= dt
		if (this.message && this.messageLeft <= 0) this.message = null
		for (const line of this.loot) line.left -= dt
		if (this.loot.some(line => line.left <= 0)) this.loot = this.loot.filter(line => line.left > 0)
		this.hudLeft -= dt
		if (this.hudLeft <= 0) this.publish()
		this.saveLeft -= dt
		this.refreshCloud(dt)
		if (this.saveLeft <= 0) this.save()
		this.stress?.worked(performance.now() - began)
	}

	// --- Missioni ---

	readonly guide = new Guide(spot => {
		const { aimed } = this
		if (!aimed) return
		if (spot.beyond) this.look(aimed.at)
		else if (aimed.shipId !== undefined && this.game.ship(aimed.shipId)) this.view.selectedId = aimed.shipId
		else this.tap(spot.x, spot.y, false)
		this.publish()
	})
	/** Il punto del mare che la guida indica. */
	private aimed: Aim | null = null
	private look(at: Point) {
		if (this.view.mapOpen) this.view.lookAt(at)
		else this.view.visit(at)
	}
	/** La missione di cui il giocatore ha chiesto dove si compie. */
	private shown: string | null = null
	/** Missioni compiute da annunciare, la prima è quella a schermo. */
	private parties: string[] = []
	/** Una missione si è compiuta in un pannello: se la prossima è altrove, si indica come uscirne. */
	private leaving = false
	private partyLeft = 0
	get partying() {
		return this.settings.missionParties
	}

	/** La mette in vista e porta la visuale dove si compie, e da lì il dito indica cosa toccare. */
	showMission = (id: string) => {
		const mission = this.underway.find(m => m.id === id)
		if (!mission) return
		this.shown = id
		const aim = mission.aim?.(this.game)
		if (!aim && mission.needs) this.say('Adesso non ce ne sono in giro: torneranno tra poco', 4)
		if (aim) {
			this.look(aim.at)
			if (aim.shipId !== undefined) this.view.selectedId = aim.shipId
		}
		this.publish()
	}

	acceptMission = (id: string) => {
		this.game.missions.accept(id)
		this.publish()
	}
	leaveMission = (id: string) => {
		this.game.missions.leave(id)
		if (this.shown === id) this.shown = null
		this.publish()
	}
	sawMissions = () => {
		this.game.missions.markSeen()
		this.publish()
	}
	/** Tutte le missioni, per l'elenco. */
	listMissions(): Listed[] {
		const { missions } = this.game
		return MISSIONS.map(m => ({ ...this.readGoal(m), state: missions.stateOf(m), story: !m.needs, needs: missions.needsOf(m) }))
	}

	/** Le missioni in corso, la principale per prima. */
	private get underway(): Mission[] {
		const { current, sides } = this.game.missions
		return current ? [current, ...sides] : sides
	}
	/** Quella in vista: finita la storia, la prima accettata. */
	private get followed(): Mission | undefined {
		const all = this.underway
		return all.find(m => m.id === this.shown) ?? all[0]
	}

	claim = (id: string) => {
		const reward = this.settle(this.game.missions.claim(id))
		if (reward) this.sound.rewarded()
		return !!reward
	}

	closeParty = () => {
		this.parties.shift()
		this.partyLeft = 0
		this.publish()
	}

	/** Una missione compiuta si annuncia quando non copre un combattimento o un'altra festa. */
	private get canParty() {
		return !this.levelUp && !this.victory && !this.awayReport && !!this.game.player && !this.game.inBattle
	}
	private entertain(dt: number) {
		const [first] = this.parties
		if (!first) return
		// Riscossa dal forziere mentre aspettava: non c'è più niente da annunciare.
		if (this.game.missions.log.claimed.includes(first)) return this.closeParty()
		if (this.partyLeft > 0) {
			if (this.canParty) this.partyLeft -= dt
			// Chi non risponde ritrova il premio nel forziere.
			if (this.partyLeft <= 0) this.closeParty()
		} else if (this.canParty) {
			this.partyLeft = this.partying ? PARTY_SECONDS : NOTICE_SECONDS
			if (this.partying) this.sound.missionDone()
			this.publish()
		}
	}

	/** Nei primi due capitoli il dito c'è sempre, poi solo per chi tocca la missione. */
	private pointOut(dt: number) {
		const { game, view } = this
		const { missions, player } = game
		const current = this.followed
		if (!current || !player || this.editing !== null || this.superseded || current.met(game) || (current.chapter > 1 && this.shown !== current.id)) return this.guide.update(dt, [], null)
		if (stepsOf(current.id).meanwhile && player.hp < statsFor(player).maxHp * WEAK && !this.underWay && !this.search) {
			const { dock } = game.nearestPort()
			const heading = player.path[player.path.length - 1]
			const mending = player.docked || (!!heading && Math.hypot(heading.x - dock.x, heading.z - dock.z) < UNDER_WAY)
			this.aimed = { at: dock }
			return this.guide.update(dt, [], mending ? null : view.toScreen(dock), MEND)
		}
		const aim = current.aim?.(game)
		this.aimed = aim ?? null
		const steps = this.stepsNow(current)
		const { taps = [], inside, seek, there: hint, planks = 0 } = steps
		const stored = player.cargo.plank + (game.port?.owner === 'player' ? game.port.stock.plank : 0)
		if (stored < planks && missions.owed.some(m => m.reward.goods?.plank)) {
			this.leaving = true
			return this.guide.update(dt, COLLECT, null)
		}
		const near = (p: { x: number; z: number }, d: number) => !!aim && Math.hypot(p.x - aim.at.x, p.z - aim.at.z) < d
		const there = !inside || (player.docked && near(player, DOCK_REACH))
		// Chi ci sta già andando, o combatte, sa cosa fare.
		const goal = player.path[player.path.length - 1]
		const busy = game.inBattle || player.targetId !== null || !!game.quarry || (player.docked && near(player, DOCK_REACH)) || (!!goal && near(goal, UNDER_WAY))
		// Il bersaglio si cerca sulla mappa, ma solo se la ricerca ne conosce uno.
		const seeking = !!seek && !busy && (seek.always || !!this.search || aim?.shipId === undefined) && (seek.kind === 'beasts' ? lairs(game) : enemyShips(game)).some(f => seek.level === undefined || f.level === seek.level)
		if (this.leaving) this.leaving = !!document.querySelector(OPEN_PANEL)
		const offered = !there || this.underWay ? [] : [...taps]
		if (this.leaving) offered.push(EXIT)
		if (seeking) offered.push(...seekTaps(seek))
		// Con la ricerca aperta il mare lo si tocca per navigare: lì si indicano solo i suoi pulsanti.
		this.guide.update(dt, offered, aim && !busy && !seeking && !this.search ? view.toScreen(aim.at) : null, hint)
	}

	private readOwed(mission: Mission): Owed {
		const { id, title, reward } = mission
		const problem = this.game.missions.problem(mission)
		return {
			id, title, reward,
			icon: stepsOf(id).icon,
			problem: !problem
				? null
				: problem.kind === 'hold'
					? `Servono ${problem.need} posti in stiva, liberi ${Math.floor(problem.free)}`
					: problem.kind === 'gear'
						? `Serve la nave al livello ${problem.level}`
						: 'La tua nave è affondata',
		}
	}

	private readGoal(mission: Mission): Goal {
		const { id, title, text, reward, progress } = mission
		return { id, title, text: text(this.game), now: (this.underWay && this.stepsNow(mission).meanwhile) || null, icon: stepsOf(id).icon, reward, progress: progress?.(this.game) ?? null }
	}

	/** I barili si raccolgono, ma se non ce ne sono prima va affondato qualcuno. */
	private stepsNow({ id }: Mission) {
		return (id === 'bottino' || id === 'dieci-barili') && !this.game.world.barrels.length ? stepsOf('cinque-1') : stepsOf(id)
	}

	/** La nave sta già andando dal nemico, o lo combatte. */
	private get underWay() {
		const { player, quarry } = this.game
		return !!quarry || (!!player && player.targetId !== null)
	}

	private readMissions(): Pick<Hud, 'mission' | 'owed' | 'party' | 'missions'> {
		const { missions } = this.game
		const { followed } = this
		const owed = missions.owed.map(m => this.readOwed(m))
		return {
			mission: followed ? this.readGoal(followed) : null,
			owed,
			party: (this.partyLeft > 0 && this.canParty && owed.find(o => o.id === this.parties[0])) || null,
			missions: { done: missions.log.met.length, all: MISSIONS.length, fresh: missions.fresh },
		}
	}

	private celebrate(level: number) {
		const { player } = this.game
		if (!player) return
		this.levelUp = { level, points: freePoints(player), abilities: Object.values(ABILITIES).filter(a => a.level === level) }
		this.levelUpLeft = 8
		this.view.celebrate()
		this.publish()
	}
	closeLevelUp = () => {
		this.levelUp = null
		this.publish()
	}

	/** Una riga in fondo allo schermo per ogni cosa caricata a bordo. */
	private haul(icon: Loot['icon'], amount: number, full = false) {
		this.loot = [...this.loot, { item: { id: ++this.lootCount, icon, amount, full }, left: LOOT_SECONDS }].slice(-LOOT_LINES)
		this.publish()
	}
	private lootCount = 0

	private say(text: string, seconds = 2.6) {
		// Un messaggio importante non viene coperto da quello dopo.
		if (this.message && this.messageLeft > 2.6 && seconds <= 2.6) return
		this.message = { id: (this.message?.id ?? 0) + 1, text }
		this.messageLeft = seconds
		this.publish()
	}

	private publish() {
		this.hudLeft = 0.12
		this.hud = this.readHud()
		for (const listener of this.listeners) listener()
	}

	private readHud(): Hud {
		const { world } = this.game
		const player = this.game.player
		// Mentre la nave è affondata restano gli ultimi valori.
		const ship = player ?? this.lastPlayer
		if (player) this.lastPlayer = player
		const shown = statsFor(ship)
		const stats = player && statsFor(player)
		const port = player?.docked ? world.ports.find(i => i.id === player.dockPort) : undefined
		const selected = this.game.ship(this.view.selectedId)
		const target = selected?.owner === 'enemy' ? selected : undefined
		const mine = selected?.owner === 'player' ? world.routes.find(r => r.shipId === selected.id) : undefined
		return {
			hp: Math.max(0, Math.ceil(player?.hp ?? 0)),
			maxHp: shown.maxHp,
			gold: ship.gold,
			level: ship.level,
			xp: ship.xp,
			xpNext: xpToNext(ship.level),
			attack: attackOf(shown),
			hold: shown.hold,
			loaded: cargoUsed(ship.cargo),
			cargo: { ...ship.cargo },
			mood: Math.round(ship.mood),
			gear: { ...ship.gear },
			points: { ...ship.points },
			freePoints: freePoints(ship),
			freeRespec: ship.freeRespec,
			repairCost: repairCost(ship, this.game.repairPrice),
			endurance: enduranceOf(ship),
			speed: shown.speed,
			range: shown.range,
			safe: this.game.sheltered,
			target: target
				? {
						id: target.id,
						name: target.category === 'boss' ? upper(seaIn(world, target.home).admiral) : CATEGORIES[target.category].name,
						flag: target.faction && FACTIONS[target.faction].name,
						level: target.level,
						hp: Math.ceil(target.hp),
						maxHp: statsFor(target).maxHp,
						arms: knowsHow(ship, 'arms') ? { attack: attackOf(statsFor(target)), points: { ...target.points } } : null,
						freight:
							knowsHow(ship, 'freight') && !isBeast(target.category) && target.category !== 'tower'
								? { gold: target.gold, goods: GOOD_IDS.filter(id => target.cargo[id] > 0).map(id => ({ id, amount: target.cargo[id] })) }
								: null,
						engaged: player?.targetId === target.id,
						inRange:
							!!stats && Math.hypot(player.x - target.x, player.z - target.z) <= stats.range,
						abeam: !!player && this.game.bears(player, target),
					}
				: null,
			trader: mine
				? {
						routeId: mine.id,
						watched: this.view.watchedId === mine.shipId && this.view.following,
						escorted: this.game.escorting === mine.shipId,
					}
				: null,
			routes: world.routes.map(route => this.readRoute(route)),
			owned: world.ports
				.filter(i => i.owner === 'player')
				.map(({ id, name, shipyard }) => ({ id, name, shipyard })),
			...this.readFleet(),
			warship: selected && isWarship(selected) && selected.owner === 'player' ? selected.id : null,
			dash:
				knowsHow(ship, 'dash')
					? { active: ship.dash > DASH.rest - DASH.lasts, left: Math.ceil(ship.dash) }
					: null,
			ports: world.ports.filter(p => p.owner === 'player').map(p => this.readPort(p, ship)),
			yard: this.game.yard.state,
			shipyards: world.ports.filter(i => i.shipyard).map(i => i.name),
			traders: this.game.traders,
			editing: this.editing,
			pick: this.pick,
			chosen: this.chosen,
			search: this.search,
			lacking: this.lacking,
			voyage: this.readVoyage(),
			quarry: this.readQuarry(),
			loot: this.loot.map(({ item }) => item),
			away: this.awayReport,
			following: this.view.following && this.view.watchedId === null,
			mapOpen: this.view.mapOpen,
			settings: this.settings,
			port: port
				? {
						id: port.id,
						name: port.name,
						island: world.islands.find(i => i.id === port.islandId)!.name,
						friendly: port.owner === 'player',
						specialty: port.specialty,
						prices: port.prices,
						buys: port.buys,
						sells: port.sells,
						income: port.income,
						shipyard: port.shipyard,
						stock: { ...port.stock },
						storeSize: storeSize(port),
						levels: { ...port.levels },
						night: port.pace < 1,
						output: outputOf(port),
						next: {
							storeSize: storeSize({ ...port, levels: { ...port.levels, store: port.levels.store + 1 } }),
							perMinute: outputOf({ ...port, levels: { ...port.levels, work: port.levels.work + 1 } })?.perMinute ?? 0,
						},
						step: port.step && {
							built: port.levels.step > 0,
							output: stepOf(port, Math.max(1, port.levels.step))!,
							next: stepOf({ ...port, share: 1 }, port.levels.step + 1)!.perMinute,
							share: port.share,
						},
						quality: port.quality,
						guards: this.game.guardsOf(port.id).length,
						towers: { standing: this.game.sieges.towersOf(port).length, most: port.defence.towers },
						truce: this.game.sieges.isHome(port) ? null : Math.max(0, Math.ceil((port.truceUntil - Date.now()) / 3_600_000)),
					}
				: null,
			prize: this.game.prize?.name ?? null,
			siege: this.readSiege(),
			sea: this.sea,
			seas: this.readSeas(),
			victory: this.victory,
			day: dayTime(skyTime(world.time, this.sea), this.sea.rule === 'night'),
			lair: (player && this.game.lairs.around(player)?.level) ?? null,
			leaping: this.leaping,
			sunk: !player,
			shelter: Math.ceil(this.game.shelter),
			superseded: this.superseded,
			levelUp: this.levelUp,
			message: this.message,
			...this.readMissions(),
		}
	}

	/** Il mare in cui sta la nave. */
	private get sea() {
		return seaIn(this.game.world, this.game.player ?? this.view.focus)
	}

	/** I mari che si vedono sulla mappa, aperti e chiusi. */
	private readSeas(): SeaCard[] {
		const { seas, ports } = this.game.world
		return seas.map(({ number, open, beaten }) => ({
			...seaOf(number),
			open,
			beaten,
			here: number === this.sea.number,
			owned: open ? ports.filter(p => p.sea === number && p.owner === 'player').length : null,
		}))
	}

	/** Le merci che esistono nei mari aperti. */
	get goods() {
		return goodsIn(this.game.world)
	}

	/** Mostra un mare sulla mappa, tutto intero. */
	showSea = (number: number) => {
		if (!this.view.mapOpen) this.view.toggleMap()
		this.putAway()
		this.view.lookAt(originOf(number), PITCH * 1.05)
		this.publish()
	}
	closeVictory = () => {
		this.victory = null
		this.publish()
	}

	private portName(id: number) {
		return this.game.world.ports.find(p => p.id === id)!.name
	}

	private readSiege(): Hud['siege'] {
		const { siege, ports, ships } = this.game.world
		if (!siege) return null
		const port = ports.find(p => p.id === siege.portId)!
		return {
			portId: port.id,
			name: port.name,
			arrived: siege.arrived,
			enemies: ships.filter(s => s.raids === port.id).length,
			towers: this.game.sieges.towersOf(port).length,
			seizing: siege.seizing / SEIZE_SECONDS,
		}
	}

	private readFleet(): Pick<Hud, 'fleet' | 'fleetMost' | 'posts'> {
		const { squadron, world } = this.game
		const post = (kind: Post['kind'], id: number, name: string) => ({ post: { kind, id }, name, ...squadron.room({ kind, id }) })
		return {
			fleet: squadron.ships.map(s => ({
				id: s.id,
				category: s.category as WarshipId,
				level: s.level,
				hp: Math.ceil(s.hp),
				maxHp: statsFor(s).maxHp,
				attack: attackOf(statsFor(s)),
				post: s.post ?? { kind: 'follow', id: 0 },
				fighting: s.targetId !== null,
			})),
			fleetMost: this.game.warshipLimit,
			posts: [
				post('follow', 0, 'Segui me'),
				...world.ports.filter(p => p.owner === 'player').map(p => post('guard', p.id, `Difendi ${p.name}`)),
				...world.routes
					.filter(r => r.stops.length > 1 && this.game.fleet.shipOf(r))
					.map(r => post('escort', r.id, `Scorta il mercantile per ${this.portName(r.stops[r.next].portId)}`)),
			],
		}
	}

	private readPort(port: Port, ship: Ship): Hud['ports'][number] {
		const { sieges, squadron, world } = this.game
		const output = outputOf(port)
		const step = stepOf(port)
		const works: WorksId[] = ['store', 'work', 'step', 'tower']
		return {
			id: port.id,
			name: port.name,
			level: portLevel(port),
			balance: balanceOf(port),
			stock: GOOD_IDS.filter(id => port.stock[id] >= 1).map(good => ({ good, amount: Math.floor(port.stock[good]) })),
			island: world.islands.find(i => i.id === port.islandId)!.name,
			specialty: port.specialty,
			output,
			step,
			stored: Math.floor(stockUsed(port)),
			storeSize: storeSize(port),
			chest: Math.floor(port.chest),
			towers: sieges.towersOf(port).length,
			warships: squadron.mates({ kind: 'guard', id: port.id }).length,
			full: !!output && !output.from.length && !isWorking(port),
			missing: missingFor(port, output) ?? (step?.perMinute ? missingFor(port, step) : null),
			garrison: { ...port.garrison, suspended: port.garrison.losses >= SETBACKS },
			exposed: sieges.exposed(port),
			affordable: works.some(id => {
				if ((id === 'work' && !output) || (id === 'step' && !port.step) || worksLevel(id, port) > ship.level) return false
				const { cost, ready } = this.game.worksQuote(id, port)
				return ready && ship.gold >= cost
			}),
		}
	}

	private readRoute(route: Route): Hud['routes'][number] {
		const ship = this.game.fleet.shipOf(route)
		const { seconds, chance, quiet } = this.game.fleet.plan(route)
		const stats = ship && statsFor(ship)
		return {
			id: route.id,
			state: !ship ? 'lost' : route.fleeing ? 'fleeing' : route.waiting === null ? 'sailing' : route.stops.length < 2 ? 'idle' : 'docked',
			level: ship?.level ?? 0,
			hp: Math.ceil(ship?.hp ?? 0),
			maxHp: stats?.maxHp ?? 1,
			shipId: route.shipId,
			place: this.game.world.ports.find(i => i.id === route.stops[route.next].portId)!.name,
			attack: stats ? attackOf(stats) : 0,
			speed: stats?.speed ?? 0,
			hold: stats?.hold ?? 0,
			cargo: { ...(ship?.cargo ?? NO_GOODS) },
			seconds,
			chance,
			quiet,
			earned: route.earned,
			renew: route.renew,
			suspended: route.renew && route.losses >= SETBACKS,
			gold: ship?.gold ?? 0,
			awaits: this.game.fleet.awaited(route),
			selling: !!route.selling,
			useless: route.stops.length > 1 && !route.stops.some(s => s.collect) && !tripsOf(route.stops, id => this.game.world.ports.find(p => p.id === id)!).length,
			stops: route.stops,
		}
	}

	/** Produzione e rotte sicure recuperano il tempo passato lontano dal gioco. */
	private catchUp(seconds: number) {
		if (seconds < 30) return
		const report = this.game.away(seconds)
		if (seconds < 120) return
		const chests = this.game.world.ports.reduce(
			(sum, i) => sum + (i.owner === 'player' ? Math.floor(i.chest) : 0),
			0,
		)
		this.awayReport = { ...report, chests }
	}
	private visibility = () => {
		if (document.hidden) {
			this.save()
			this.sound.sleep()
			this.hiddenAt = Date.now()
		} else if (this.superseded) {
			location.reload()
		} else if (this.hiddenAt) {
			this.catchUp((Date.now() - this.hiddenAt) / 1000)
			this.hiddenAt = 0
			this.sound.wake()
			this.publish()
		}
	}

	private resize = () => this.view.resize()

	private save = () => {
		this.saveLeft = 5
		if (this.diagnosing || this.superseded || !this.game.player || writeSave(this.game, this.game.player)) return
		this.superseded = true
		this.publish()
	}

	// --- Etichette sopra navi e isole ---

	private placeLabels() {
		const used = new Set<string>()
		const map = this.view.mapProgress > 0.5
		const marks: { el: HTMLElement; ship: Ship; share: number; trader: boolean; room: number }[] = []
		for (const ship of this.game.world.ships) {
			if (!this.game.sees(ship) || (map && (ship.category === 'tower' || isBeast(ship.category)))) continue
			const el = this.label(`ship-${ship.id}`, used)
			if (!el.firstChild) {
				el.className = `tag ship ${ship.owner}`
				el.innerHTML = '<b></b><i><s></s></i><small></small>'
			}
			const trader = ship.owner === 'player' && ship.id !== this.game.world.playerId
			const beast = isBeast(ship.category) && !map && ship.category
			const kind = beast ? `${CATEGORIES[beast].name} · Liv` : ship.category === 'boss' ? `${upper(seaIn(this.game.world, ship.home).admiral)} · Liv` : ship.category === 'tower' ? 'Torre' : trader ? (map ? 'Mio · Liv' : ship.category === 'cargo' ? 'Mio mercantile · Liv' : `${CATEGORIES[ship.category].name} · Liv`) : ship.faction && !map ? `${FACTIONS[ship.faction].name} · Liv` : 'Liv'
			const level = `${kind} ${ship.level}`
			const title = el.querySelector('b')!
			if (title.textContent !== level) title.textContent = level
			el.classList.toggle('dot', map)
			el.classList.toggle('trader', trader)
			el.classList.toggle('angry', ship.targetId !== null && ship.owner === 'enemy')
			const visible = this.view.shareOf(ship.id)
			if (map) marks.push({ el, ship, share: visible, trader, room: this.pointer(ship, trader, visible, used) })
			else {
				this.place(el, ship, this.mastHeight(ship))
				el.style.opacity = visible.toFixed(2)
			}
			const { maxHp } = statsFor(ship)
			const share = Math.max(0, ship.hp / maxHp)
			const life = map ? '' : `${Math.max(0, Math.ceil(ship.hp))}/${maxHp}`
			const count = el.querySelector('small')!
			if (count.textContent !== life) count.textContent = life
			el.style.setProperty('--hp', share.toFixed(3))
		}
		const { islands, ports } = this.game.world
		const written: Box[] = []
		this.nameSeas(map, written, used)
		for (const island of map && !this.editing && this.view.scale > CROWDED ? islands : []) {
			if (!ports.some(p => p.islandId === island.id && this.game.vision.knows(p.dock))) continue
			const el = this.label(`island-${island.id}`, used)
			if (!el.firstChild) el.innerHTML = '<b></b><small></small>'
			el.className = 'tag island'
			const here = ports.filter(p => p.islandId === island.id)
			const mine = here.filter(p => p.owner === 'player').length
			const [name, detail] = el.children
			const state = here.length === 1 ? (mine ? 'tua' : 'nemica') : `Porti tuoi: ${mine} di ${here.length}`
			if (name.textContent !== island.name) name.textContent = island.name
			if (detail.textContent !== state) detail.textContent = state
			const top = { x: island.center.x, z: island.center.z - island.radius }
			this.place(el, top, 0)
			const { x, y } = this.view.toScreen(top)
			const half = island.name.length * 5.5
			written.push({ left: x - half, right: x + half, top: y - 40, bottom: y })
		}
		for (const { bossId, admiral, number } of map && !this.editing ? this.game.world.seas : []) {
			const boss = this.game.ship(bossId)
			if (!boss) continue
			const el = this.label(`boss-${number}`, used)
			if (!el.firstChild) {
				el.innerHTML = '<img alt=""><b></b>'
				el.querySelector('img')!.src = iconUrl('crown')
				el.querySelector('b')!.textContent = upper(admiral)
			}
			el.className = 'tag port enemy boss'
			this.place(el, boss.home, 0)
		}
		for (const lair of this.game.world.lairs) {
			if (!this.game.vision.knows(lair) || (map && !this.view.mapClose)) continue
			const empty = lair.shipId === null && lair.left > 0
			// Un mostro che si vede ha già la sua scritta addosso.
			const beast = this.game.ship(lair.shipId)
			if (!map && beast && this.game.sees(beast)) continue
			const el = this.label(`lair-${lair.id}`, used)
			if (!el.firstChild) el.innerHTML = '<img alt="" hidden><b></b><small></small>'
			el.className = `tag port lair ${empty ? 'empty' : ''}`
			const who = this.game.lairs.resident(lair)
			const [face, name, detail] = el.children as unknown as [HTMLImageElement, HTMLElement, HTMLElement]
			const kind = who?.category ?? ''
			if (face.dataset.kind !== kind) {
				face.dataset.kind = kind
				face.hidden = !who
				if (who) face.src = beastUrl(who.category)
			}
			const title = who ? `${CATEGORIES[who.category].name} Liv ${who.level}` : `Mostro Liv ${lair.next?.level ?? lair.level}`
			const state = empty ? clock(lair.left) : ''
			if (name.textContent !== title) name.textContent = title
			if (detail.textContent !== state) detail.textContent = state
			this.place(el, lair, 0)
		}
		const stops = this.game.world.routes.find(r => r.id === this.editing)?.stops ?? []
		// Prima le tappe, poi i porti propri: se manca posto sono gli altri a restare solo un'icona.
		const rank = (port: Port) => (part.get(port.id)?.fit || stops.some(s => s.portId === port.id) ? 0 : port.owner === 'player' ? 1 : 2)
		const part = new Map(ports.map(port => [port.id, this.partOf(port)]))
		for (const port of map && (this.view.mapClose || stops.length || this.pick || this.search?.good) ? [...ports].sort((a, b) => rank(a) - rank(b)) : []) {
			const known = this.game.vision.knows(port.dock)
			const role = part.get(port.id)
			const el = this.label(`port-${port.id}`, used)
			if (!el.firstChild) {
				el.innerHTML = '<b></b><small></small><span></span>'
			}
			// Cercando una merce si vede solo quella, o ciò che il porto ne ricava.
			const good = role?.fit && (this.pick?.good ?? this.search?.good)
			this.showGoods(el, good ? [role.source ? good : (madeWith(port, good) ?? good)] : known ? makesHere(port) : [])
			const place = stops.findIndex(s => s.portId === port.id)
			const { x, y } = this.view.toScreen(port.dock)
			const half = 6 + (known ? Math.max(port.name.length + (port.owner === 'player' ? 8 : 0), port.specialty.name.length) : 14) * 3.6
			const box = { left: x - half, right: x + half, top: y - 58, bottom: y }
			const crowded = written.some(o => o.left < box.right && box.left < o.right && o.top < box.bottom && box.top < o.bottom)
			written.push(crowded ? { left: x - 14, right: x + 14, top: y - 26, bottom: y } : box)
			el.className = `tag port ${port.owner} ${place >= 0 ? 'stop' : ''} ${crowded ? 'crowded' : ''} ${role ? (role.fit ? (role.source ? 'source' : 'fit') : 'dim') : ''}`
			const [name, detail] = el.children
			const state = !known ? 'da esplorare' : role?.fit ? `${role.text}${port.owner === 'player' ? '' : ', nemico'}` : port.owner === 'player' ? port.specialty.name : `${port.specialty.name} · nemico, difesa ${port.defence.level}`
			const title = !known ? 'Porto ignoto' : place >= 0 ? `${place + 1}. ${port.name}` : port.owner === 'player' ? `${port.name} · Liv ${portLevel(port)}` : port.name
			if (name.textContent !== title) name.textContent = title
			if (detail.textContent !== state) detail.textContent = state
			this.place(el, port.dock, 0)
		}
		if (!map) this.placeSigns(used)
		if (map)
			for (const { key, at, level } of this.marked()) {
				const el = this.label(`found-${key}`, used)
				el.className = key === this.search?.picked ? 'found picked' : 'found'
				if (el.textContent !== String(level)) el.textContent = String(level)
				const p = this.view.toScreen(at)
				el.style.transform = `translate3d(${p.x.toFixed(1)}px, ${p.y.toFixed(1)}px, 0) translate(-50%, -50%)`
			}
		this.spread(marks, written)
		for (const [key, el] of this.labels)
			if (!used.has(key)) {
				el.remove()
				this.labels.delete(key)
			}
	}

	/** Il nome di ogni mare sulla mappa, e un lucchetto sui varchi che si apriranno. */
	private nameSeas(map: boolean, written: Box[], used: Set<string>) {
		const { seas, ports } = this.game.world
		const next = seas.find(sea => !sea.open)
		if (next) {
			const { x, z } = originOf(next.number)
			const from = originOf(next.number - 1)
			for (const gate of GATES) {
				const at = { x: (x + from.x) / 2 + (x === from.x ? gate : 0), z: (z + from.z) / 2 + (x === from.x ? 0 : gate) }
				const near = Math.hypot(at.x - this.view.focus.x, at.z - this.view.focus.z) < GATE * 3
				// Sulla mappa basta il lucchetto di mezzo: i tre varchi si aprono insieme.
				if (map ? this.editing || gate : !near) continue
				const el = this.label(`gate${gate}`, used)
				if (!el.firstChild) el.innerHTML = '<img alt=""><b></b><small></small>'
				el.querySelector('img')!.src = iconUrl('lock')
				el.querySelector('b')!.textContent = map ? 'Varchi chiusi' : 'Varco chiuso'
				el.querySelector('small')!.textContent = `${map ? 'si aprono' : 'si apre'} battendo ${seas[next.number - 2].admiral}`
				el.className = 'tag port gate'
				this.place(el, at, map ? 0 : 9)
				const p = this.view.toScreen(at)
				if (map) written.push({ left: p.x - 80, right: p.x + 80, top: p.y - 66, bottom: p.y })
			}
		}
		// Da vicino basta il nome delle isole.
		if (!map || this.editing || this.view.mapClose) return
		for (const { number, name, open } of seas) {
			const el = this.label(`sea-${number}`, used)
			if (!el.firstChild) el.innerHTML = '<b></b><small></small>'
			el.className = `tag island realm ${open ? '' : 'closed'}`
			const [title, detail] = el.children
			const state = open ? `Porti tuoi: ${ports.filter(p => p.sea === number && p.owner === 'player').length} di ${ports.filter(p => p.sea === number).length}` : 'ancora chiuso'
			if (title.textContent !== name) title.textContent = name
			if (detail.textContent !== state) detail.textContent = state
			const { x, z } = originOf(number)
			// Sotto la scritta del varco chiuso serve un po' di posto.
			const top = { x, z: this.view.scale > CROWDED ? z - PITCH * (number === next?.number ? 0.36 : 0.44) : z }
			this.place(el, top, 0)
			const p = this.view.toScreen(top)
			const half = name.length * 5.5
			written.push({ left: p.x - half, right: p.x + half, top: p.y - 48, bottom: p.y })
		}
	}

	/** Le icone delle merci di un porto, con quanta se ne fa se c'è posto per scriverlo. */
	private showGoods(el: HTMLElement, goods: GoodId[], rates: Balance[] | null = null) {
		const texts = goods.map(good => {
			const made = rates?.find(b => b.good === good)?.made
			return made ? `${decimal(made)}/min` : ''
		})
		const key = goods.join() + texts.join()
		if (el.dataset.goods === key) return
		el.dataset.goods = key
		el.querySelector('span')!.replaceChildren(
			...(goods.length ? goods : (['port'] as const)).flatMap((icon, i) => {
				const img = new Image()
				img.src = iconUrl(icon)
				img.alt = ''
				return texts[i] ? [img, texts[i]] : [img]
			}),
		)
	}

	/** Sopra il villaggio di ogni porto conosciuto: come si chiama, a che livello è e cosa produce. */
	private placeSigns(used: Set<string>) {
		for (const port of this.game.world.ports) {
			if (!this.game.vision.knows(port.dock) || port === this.game.prize) continue
			const [sin, cos] = [Math.sin(port.dockHeading), Math.cos(port.dockHeading)]
			const aside = -openSide(this.game.world.islands, port) * ASIDE
			const at = { x: port.dock.x - sin * VILLAGE + cos * aside, z: port.dock.z - cos * VILLAGE - sin * aside }
			const { x, y } = this.view.toScreen(at, SIGN_HEIGHT)
			if (x < -120 || y < -20 || x > window.innerWidth + 120 || y > window.innerHeight + 80) continue
			const el = this.label(`sign-${port.id}`, used)
			if (!el.firstChild) el.innerHTML = '<b></b><small></small><span></span>'
			const mine = port.owner === 'player'
			el.className = `tag port sign ${port.owner}`
			const title = mine ? `${port.name} · Liv ${portLevel(port)}` : port.name
			const state = mine ? port.specialty.name : `nemico, difesa Liv ${port.defence.level}`
			const [name, detail] = el.children
			if (name.textContent !== title) name.textContent = title
			if (detail.textContent !== state) detail.textContent = state
			this.showGoods(el, makesHere(port), balanceOf(port))
			this.place(el, at, SIGN_HEIGHT)
		}
	}

	/** Il pulsante per conquistare un porto sta dove il molo tocca terra e segue la mappa. */
	private placePrize(dt: number) {
		const { prize, player } = this.game
		if (!prize || !player || !this.prizeButton.held) return
		const ashore = {
			x: prize.dock.x - Math.sin(prize.dockHeading) * INLAND,
			z: prize.dock.z - Math.cos(prize.dockHeading) * INLAND,
		}
		const half = shipLength(player.level) / 2
		const ends = [half, -half].map(d => ({ x: player.x + Math.sin(player.heading) * d, z: player.z + Math.cos(player.heading) * d }))
		const seen = ends.flatMap(p => [this.view.toScreen(p), this.view.toScreen(p, this.mastHeight(player))])
		const ship = {
			left: Math.min(...seen.map(p => p.x)),
			right: Math.max(...seen.map(p => p.x)),
			top: Math.min(...seen.map(p => p.y)),
			bottom: Math.max(...seen.map(p => p.y)),
		}
		this.prizeButton.update(this.view.toScreen(ashore, 2), { width: window.innerWidth, height: window.innerHeight }, ship, dt)
	}

	/** Cosa c'entra un porto con la merce che si sta assegnando o cercando. Null se non se ne sta scegliendo una. */
	private partOf(port: Port): { fit: boolean; source: boolean; text: string } | null {
		const good = this.pick?.good ?? this.search?.good
		if (!good || !this.game.vision.knows(port.dock)) return null
		const name = GOODS[good].name.toLowerCase()
		const from = this.pick?.from ?? null
		const has = loadsAt(port).includes(good) || port.step?.to === good
		const source = this.pick ? (from === null ? has && port.owner === 'player' : port.id === from) : has
		if (source) return { fit: true, source, text: this.pick && from !== null ? `carica ${name}` : `ha ${name}` }
		if ((this.pick && from === null) || !port.buys.includes(good)) return { fit: false, source, text: '' }
		const made = madeWith(port, good)
		return { fit: true, source, text: made ? `ne fa ${GOODS[made].name.toLowerCase()}` : `compra ${name}` }
	}

	/** Chi produce, lavora e compra una merce, tra i porti conosciuti. */
	dealers = (good: GoodId) => dealers(this.game, good)

	private mastHeight(ship: Ship) {
		if (ship.category === 'tower') return 10
		if (isBeast(ship.category)) return beastHeight(ship.category, ship.level)
		return shipHeight(ship.level) + 1.5
	}

	/** La freccetta di una nave troppo piccola da vedere. Dice quanto spazio lasciare tra la nave e la sua scritta. */
	private pointer(ship: Ship, trader: boolean, share: number, used: Set<string>) {
		const length = this.view.lengthOf(ship)
		const from = this.view.toScreen(ship)
		const to = this.view.toScreen({ x: ship.x + Math.sin(ship.heading), z: ship.z + Math.cos(ship.heading) })
		const [dx, dy] = [to.x - from.x, to.y - from.y]
		const slope = Math.abs(dy) / (Math.hypot(dx, dy) || 1)
		if (length >= TINY) return 3 + (length / 2) * Math.max(0.35, slope)
		const el = this.label(`pointer-${ship.id}`, used)
		el.className = `pointer ${trader ? 'trader' : ship.owner} ${ship.id === this.game.world.playerId ? 'me' : ''}`
		el.style.opacity = share.toFixed(2)
		el.style.transform = `translate3d(${from.x.toFixed(1)}px, ${from.y.toFixed(1)}px, 0) translate(-50%, -50%) rotate(${Math.atan2(dx, -dy).toFixed(3)}rad)`
		return 10
	}

	/** Le scritte delle navi sulla mappa: sopra o sotto la nave, e se non c'è posto resta solo la nave. */
	private spread(marks: { el: HTMLElement; ship: Ship; share: number; trader: boolean; room: number }[], written: Box[]) {
		const rank = ({ ship, trader }: (typeof marks)[number]) => (ship.id === this.game.world.playerId ? 0 : trader ? 1 : 2)
		for (const { el, ship, share, room } of marks.sort((a, b) => rank(a) - rank(b) || a.ship.id - b.ship.id)) {
			const { x, y } = this.view.toScreen(ship)
			const half = (el.textContent!.length * 7) / 2
			const [above, below] = [y - room - 16, y + room]
			// Prima il lato dov'era già, così due navi vicine non fanno saltare le scritte.
			const free = (el.dataset.side === 'below' ? [below, above] : [above, below]).find(
				top => !written.some(o => o.left < x + half && x - half < o.right && o.top < top + 16 && top < o.bottom),
			)
			el.style.opacity = free === undefined ? '0' : share.toFixed(2)
			if (free === undefined) continue
			el.dataset.side = free === below ? 'below' : 'above'
			written.push({ left: x - half, right: x + half, top: free, bottom: free + 16 })
			el.style.transform = `translate3d(${x.toFixed(1)}px, ${free.toFixed(1)}px, 0) translate(-50%, 0)`
		}
	}

	private label(key: string, used: Set<string>) {
		used.add(key)
		let el = this.labels.get(key)
		if (!el) {
			el = document.createElement('div')
			this.overlay.append(el)
			this.labels.set(key, el)
		}
		return el
	}

	private place(el: HTMLElement, at: { x: number; z: number }, y: number) {
		const p = this.view.toScreen(at, y)
		el.style.transform = `translate3d(${p.x.toFixed(1)}px, ${p.y.toFixed(1)}px, 0) translate(-50%, -100%)`
	}
}
