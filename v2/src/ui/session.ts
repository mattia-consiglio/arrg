import { View } from '../render/view'
import { ABILITIES, attackOf, CATEGORIES, LANDING_SECONDS, NO_GOODS, statsFor, GOODS } from '../sim/data'
import { Game, type AwayReport } from '../sim/game'
import { outputOf, storeSize } from '../sim/production'
import {
	cargoUsed,
	enduranceOf,
	freePoints,
	repairCost,
	xpToNext,
	type Trade,
} from '../sim/progress'
import type { Gear, GearId, Island, GoodId, Goods, Route, Ship, StatPoints, Stop, WorksId } from '../sim/types'
import { listen } from './input'
import { RouteHandles } from './routeHandles'
import { loadSave, loadSettings, writeSave, writeSettings, type Settings } from './save'

const MAX_FRAME = 0.1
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
		level: number
		hp: number
		maxHp: number
		engaged: boolean
		inRange: boolean
	} | null
	routes: {
		id: number
		state: 'lost' | 'fleeing' | 'docked' | 'sailing'
		level: number
		hp: number
		maxHp: number
		seconds: number
		chance: number
		quiet: boolean
		earned: number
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
	owned: { id: number; name: string; shipyard: boolean }[]
	shipyards: string[]
	traders: number
	/** Rotta aperta sulla mappa. */
	editing: number | null
	away: (AwayReport & { chests: number }) | null
	following: boolean
	mapOpen: boolean
	settings: Settings
	port: {
		name: string
		kind: string
		friendly: boolean
		specialty: Island['specialty']
		prices: Island['prices']
		income: number
		shipyard: boolean
		stock: Goods
		storeSize: number
		levels: Island['levels']
		output: ReturnType<typeof outputOf>
		/** Spazio e produzione dopo il prossimo miglioramento. */
		next: { storeSize: number; perMinute: number }
		turns: Island['turns']
		guards: number
		/** Da 0 a 1, null se non si sta sbarcando. */
		landing: number | null
	} | null
	sunk: boolean
	/** La partita continua in un'altra finestra, qui è ferma. */
	superseded: boolean
	message: { id: number; text: string } | null
}

/** Tiene insieme regole, grafica e comandi, e racconta a React solo ciò che mostra. */
function levelMessage(level: number) {
	const ability = Object.values(ABILITIES).find(a => a.level === level)
	return ability
		? `Livello ${level}! ${ability.name}: ${ability.effect.toLowerCase()}`
		: `Livello ${level}! Hai 3 punti da assegnare`
}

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
	private awayReport: Hud['away'] = null
	private hiddenAt = 0
	private superseded = false
	private frame = 0
	private lastTime = 0
	private hudLeft = 0
	private saveLeft = 5
	private message: Hud['message'] = null
	private messageLeft = 0
	private settings = loadSettings()

	constructor(
		canvas: HTMLCanvasElement,
		private readonly overlay: HTMLElement,
	) {
		const saved = loadSave()
		this.game = new Game(Date.now() | 0, saved?.game)
		if (saved) this.catchUp(saved.away)
		this.view = new View(canvas, this.game, this.settings.richEffects)
		this.view.autoCenter = this.settings.autoCenter
		this.handles = new RouteHandles(overlay, this.view, this.game.fleet, (route, stops) =>
			this.setStops(route.id, stops),
		)
		this.stopInput = listen(canvas, this.view, { tap: this.tap })
		this.hud = this.readHud()
		window.addEventListener('resize', this.resize)
		window.addEventListener('pagehide', this.save)
		document.addEventListener('visibilitychange', this.visibility)
		this.frame = requestAnimationFrame(this.tick)
	}

	dispose() {
		cancelAnimationFrame(this.frame)
		this.stopInput()
		window.removeEventListener('resize', this.resize)
		window.removeEventListener('pagehide', this.save)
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
		if (!this.view.mapOpen) this.editing = null
		this.publish()
	}
	center = () => {
		this.view.center()
		this.publish()
	}
	change = (patch: Partial<Settings>) => {
		this.settings = { ...this.settings, ...patch }
		writeSettings(this.settings)
		this.view.autoCenter = this.settings.autoCenter
		if (patch.richEffects !== undefined) this.view.setRichEffects(patch.richEffects)
		this.publish()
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
	upgrade = (id: WorksId) => this.settle(this.game.upgrade(id))
	upgradeTrader = (routeId: number) => this.settle(this.game.upgradeTrader(routeId))
	buyTrader = () => {
		const route = this.settle(this.game.buyTrader())
		if (route) this.say('Il mercantile è pronto e segue la sua rotta', 4)
	}
	setStops = (id: number, stops: Stop[]) => this.settle(this.game.setStops(id, stops))
	editRoute = (id: number | null) => {
		this.editing = id
		if ((id !== null) !== this.view.mapOpen) this.view.toggleMap()
		const route = this.game.world.routes.find(r => r.id === id)
		if (route) this.view.showRoute(this.game.fleet.plan(route).legs.flat())
		this.publish()
	}
	closeAway = () => {
		this.awayReport = null
		this.publish()
	}
	land = () => this.settle(this.game.land())
	repairNow = () => this.settle(this.game.repairNow())
	setLevel = (level: number) => {
		if (this.settle(this.game.setLevel(level))) this.say(`Ora sei al livello ${level}`)
	}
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
	goHome = () => {
		this.game.dockAt(this.game.nearestPort().id)
		this.publish()
	}

	// --- Comandi sul mare ---

	private tap = (x: number, y: number, double: boolean) => {
		// Mentre si modifica una rotta un tocco sbagliato non deve far partire la nave.
		if (this.editing !== null) return
		const ship = this.view.shipAt(x, y)
		if (ship) {
			const already = this.view.selectedId === ship.id
			this.view.selectedId = ship.id
			if (double && ship.owner === 'player') this.game.escort(ship.id)
			else if (double) this.game.attack(ship.id)
			else if (already) this.release()
		} else {
			const island = this.view.islandAt(x, y)
			const sea = this.view.seaAt(x, y)
			this.view.markTap(x, y)
			if (island !== null) this.game.dockAt(island)
			else if (sea) this.game.sailTo(sea)
		}
		this.publish()
	}

	// --- Ciclo ---

	private tick = (now: number) => {
		this.frame = requestAnimationFrame(this.tick)
		const dt = Math.min(MAX_FRAME, (now - this.lastTime) / 1000 || 0)
		this.lastTime = now
		for (let left = this.superseded ? 0 : dt; left > 0; left -= MAX_STEP) this.game.step(Math.min(left, MAX_STEP))
		for (const event of this.game.world.events) {
			this.view.handle(event)
			if (event.type === 'pickup') this.say(`+${event.gold} oro`)
			if (event.type === 'xp') this.say(`+${event.amount} XP`)
			if (event.type === 'levelUp') this.say(levelMessage(event.level), 5)
			if (event.type === 'safeWater')
				this.say(event.inside ? 'Zona sicura: qui nessuno ti attacca' : 'Lasci la zona sicura')
			if (event.type === 'collected') this.say(`+${event.gold} oro dalla cassa del porto`)
			if (event.type === 'conquered') {
				this.say(`${event.island.name} è tua!`, 5)
				this.save()
			}
			if (event.type === 'sold') this.say(`+${event.gold} oro da una rotta`)
			if (event.type === 'raided') this.say('Un tuo mercantile è sotto attacco!', 4)
			if (event.type === 'sunk' && event.ship.owner === 'player' && event.ship.id !== this.game.world.playerId)
				this.say('Un tuo mercantile è affondato', 5)
			if (event.type === 'ranOut')
				this.say(`${GOODS[event.supply].name}: scorta finita, l'umore cala`, 4)
			if (event.type === 'lostInterest') this.say('Ha smesso di inseguirti')
			if (event.type === 'respawn')
				this.say(`Dopo la sconfitta riparti dal livello ${this.game.player?.level}`, 5)
		}
		this.game.world.events.length = 0
		if (this.view.selectedId !== null && !this.game.ship(this.view.selectedId)) this.view.selectedId = null
		const edited = this.game.world.routes.find(r => r.id === this.editing) ?? null
		this.view.editing = edited
		this.view.render(dt)
		this.handles.sync(edited)
		this.placeLabels()

		this.messageLeft -= dt
		if (this.message && this.messageLeft <= 0) this.message = null
		this.hudLeft -= dt
		if (this.hudLeft <= 0) this.publish()
		this.saveLeft -= dt
		if (this.saveLeft <= 0) this.save()
	}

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
		const port = player?.docked ? world.islands.find(i => i.id === player.dockIsland) : undefined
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
						name: CATEGORIES[target.category].name,
						level: target.level,
						hp: Math.ceil(target.hp),
						maxHp: statsFor(target).maxHp,
						engaged: player?.targetId === target.id,
						inRange:
							!!stats && Math.hypot(player.x - target.x, player.z - target.z) <= stats.range,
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
			owned: world.islands
				.filter(i => i.owner === 'player')
				.map(({ id, name, shipyard }) => ({ id, name, shipyard })),
			shipyards: world.islands.filter(i => i.shipyard).map(i => i.name),
			traders: this.game.traders,
			editing: this.editing,
			away: this.awayReport,
			following: this.view.following && this.view.watchedId === null,
			mapOpen: this.view.mapOpen,
			settings: this.settings,
			port: port
				? {
						name: port.name,
						kind: port.kind,
						friendly: port.owner === 'player',
						specialty: port.specialty,
						prices: port.prices,
						income: port.income,
						shipyard: port.shipyard,
						stock: { ...port.stock },
						storeSize: storeSize(port),
						levels: { ...port.levels },
						output: outputOf(port),
						next: {
							storeSize: storeSize({ ...port, levels: { ...port.levels, store: port.levels.store + 1 } }),
							perMinute: outputOf({ ...port, levels: { ...port.levels, work: port.levels.work + 1 } })?.perMinute ?? 0,
						},
						turns: port.turns,
						guards: this.game.guardsOf(port.id).length,
						landing: world.landing === null ? null : world.landing / LANDING_SECONDS,
					}
				: null,
			sunk: !player,
			superseded: this.superseded,
			message: this.message,
		}
	}

	private readRoute(route: Route): Hud['routes'][number] {
		const ship = this.game.fleet.shipOf(route)
		const { seconds, chance, quiet } = this.game.fleet.plan(route)
		const stats = ship && statsFor(ship)
		return {
			id: route.id,
			state: !ship ? 'lost' : route.fleeing ? 'fleeing' : route.waiting === null ? 'sailing' : 'docked',
			level: ship?.level ?? 0,
			hp: Math.ceil(ship?.hp ?? 0),
			maxHp: stats?.maxHp ?? 1,
			shipId: route.shipId,
			place: this.game.world.islands.find(i => i.id === route.stops[route.next].islandId)!.name,
			attack: stats ? attackOf(stats) : 0,
			speed: stats?.speed ?? 0,
			hold: stats?.hold ?? 0,
			cargo: { ...(ship?.cargo ?? NO_GOODS) },
			seconds,
			chance,
			quiet,
			earned: route.earned,
			stops: route.stops,
		}
	}

	/** Produzione e rotte sicure recuperano il tempo passato lontano dal gioco. */
	private catchUp(seconds: number) {
		if (seconds < 30) return
		const report = this.game.away(seconds)
		if (seconds < 120) return
		const chests = this.game.world.islands.reduce(
			(sum, i) => sum + (i.owner === 'player' ? Math.floor(i.chest) : 0),
			0,
		)
		this.awayReport = { ...report, chests }
	}
	private visibility = () => {
		if (document.hidden) {
			this.save()
			this.hiddenAt = Date.now()
		} else if (this.superseded) {
			location.reload()
		} else if (this.hiddenAt) {
			this.catchUp((Date.now() - this.hiddenAt) / 1000)
			this.hiddenAt = 0
			this.publish()
		}
	}

	private resize = () => this.view.resize()

	private save = () => {
		this.saveLeft = 5
		if (this.superseded || !this.game.player || writeSave(this.game.world, this.game.player)) return
		this.superseded = true
		this.publish()
	}

	// --- Etichette sopra navi e isole ---

	private placeLabels() {
		const used = new Set<string>()
		const map = this.view.mapProgress > 0.5
		for (const ship of this.game.world.ships) {
			const el = this.label(`ship-${ship.id}`, used)
			if (!el.firstChild) {
				el.className = `tag ship ${ship.owner}`
				el.innerHTML = '<b></b><i><s></s></i>'
			}
			const trader = ship.owner === 'player' && ship.id !== this.game.world.playerId
			const kind = ship.category === 'tower' ? 'Torre' : trader ? (map ? 'Mio · Liv' : 'Mio mercantile · Liv') : 'Liv'
			const level = `${kind} ${ship.level}`
			const title = el.querySelector('b')!
			if (title.textContent !== level) title.textContent = level
			el.classList.toggle('dot', map)
			el.classList.toggle('trader', trader)
			el.classList.toggle('angry', ship.targetId !== null && ship.owner === 'enemy')
			this.place(el, ship, map ? 0 : this.mastHeight(ship))
			const share = Math.max(0, ship.hp / statsFor(ship).maxHp)
			el.style.setProperty('--hp', share.toFixed(3))
			el.classList.toggle('hurt', share < 1)
		}
		for (const island of this.game.world.islands) {
			const el = this.label(`island-${island.id}`, used)
			const mine = island.owner === 'player'
			const state = mine ? 'Tua' : `Nemica · difesa ${island.defence.level}`
			if (!el.firstChild) el.innerHTML = '<b></b><small></small>'
			const [name, detail] = el.children
			if (name.textContent !== island.name) name.textContent = island.name
			if (detail.textContent !== state) {
				el.className = `tag island ${island.owner}`
				detail.textContent = state
			}
			el.classList.toggle('visible', map)
			this.place(el, island.center, 0)
		}
		for (const [key, el] of this.labels)
			if (!used.has(key)) {
				el.remove()
				this.labels.delete(key)
			}
	}

	private mastHeight(ship: Ship) {
		if (ship.category === 'tower') return 10
		return (7 + Math.min(ship.level, 10) * 0.9) * 0.72 + 3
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
