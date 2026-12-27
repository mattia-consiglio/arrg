import { View } from '../render/view'
import { attackOf, CATEGORIES, LANDING_SECONDS, statsFor, SUPPLIES } from '../sim/data'
import { Game } from '../sim/game'
import {
	cargoUsed,
	freePoints,
	repairCost,
	restockPlan,
	xpToNext,
} from '../sim/progress'
import type { Gear, GearId, Island, Ship, StatPoints, Supplies, SupplyId } from '../sim/types'
import { listen } from './input'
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
	cargo: number
	supplies: Supplies
	mood: number
	gear: Gear
	points: StatPoints
	freePoints: number
	freeRespec: boolean
	repairCost: number
	restock: { cost: number; units: number }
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
		guards: number
		/** Da 0 a 1, null se non si sta sbarcando. */
		landing: number | null
	} | null
	sunk: boolean
	message: { id: number; text: string } | null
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
		this.game = new Game(Date.now() | 0, loadSave())
		this.view = new View(canvas, this.game, this.settings.richEffects)
		this.view.autoCenter = this.settings.autoCenter
		this.stopInput = listen(canvas, this.view, { tap: this.tap })
		this.hud = this.readHud()
		window.addEventListener('resize', this.resize)
		window.addEventListener('pagehide', this.save)
		document.addEventListener('visibilitychange', this.save)
		this.frame = requestAnimationFrame(this.tick)
	}

	dispose() {
		cancelAnimationFrame(this.frame)
		this.stopInput()
		window.removeEventListener('resize', this.resize)
		window.removeEventListener('pagehide', this.save)
		document.removeEventListener('visibilitychange', this.save)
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
	buySupply = (id: SupplyId, amount: number) => this.settle(this.game.buySupply(id, amount))
	restock = () => this.settle(this.game.restock())
	buyGear = (id: GearId) => this.settle(this.game.buyGear(id))
	land = () => this.settle(this.game.land())
	repairNow = () => this.settle(this.game.repairNow())
	assignPoints = (points: StatPoints) => this.settle(this.game.assignPoints(points))
	attack = () => {
		if (this.view.selectedId !== null) this.game.attack(this.view.selectedId)
		this.publish()
	}
	release = () => {
		this.game.disengage()
		this.view.selectedId = null
		this.publish()
	}
	goHome = () => {
		this.game.dockAt(this.game.nearestPort().id)
		this.publish()
	}

	// --- Comandi sul mare ---

	private tap = (x: number, y: number, double: boolean) => {
		const enemy = this.view.enemyAt(x, y)
		if (enemy) {
			const already = this.view.selectedId === enemy.id
			this.view.selectedId = enemy.id
			if (double) this.game.attack(enemy.id)
			else if (already) this.release()
		} else {
			const island = this.view.islandAt(x, y)
			const sea = this.view.seaAt(x, y)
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
		for (let left = dt; left > 0; left -= MAX_STEP) this.game.step(Math.min(left, MAX_STEP))
		for (const event of this.game.world.events) {
			this.view.handle(event)
			if (event.type === 'pickup') this.say(`+${event.gold} oro`)
			if (event.type === 'xp') this.say(`+${event.amount} XP`)
			if (event.type === 'levelUp') this.say(`Livello ${event.level}! Hai 3 punti da assegnare`, 5)
			if (event.type === 'safeWater')
				this.say(event.inside ? 'Zona sicura: qui nessuno ti attacca' : 'Lasci la zona sicura')
			if (event.type === 'collected') this.say(`+${event.gold} oro dalla cassa del porto`)
			if (event.type === 'conquered') {
				this.say(`${event.island.name} è tua!`, 5)
				this.save()
			}
			if (event.type === 'ranOut')
				this.say(`${SUPPLIES[event.supply].name}: scorta finita, l'umore cala`, 4)
			if (event.type === 'lostInterest') this.say('Ha smesso di inseguirti')
			if (event.type === 'respawn') this.say('Riparti dal tuo porto')
		}
		this.game.world.events.length = 0
		if (this.view.selectedId !== null && !this.game.ship(this.view.selectedId)) this.view.selectedId = null
		this.view.render(dt)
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
		const plan = restockPlan(ship, port)
		const target = this.game.ship(this.view.selectedId)
		return {
			hp: Math.max(0, Math.ceil(player?.hp ?? 0)),
			maxHp: shown.maxHp,
			gold: ship.gold,
			level: ship.level,
			xp: ship.xp,
			xpNext: xpToNext(ship.level),
			attack: attackOf(shown),
			hold: shown.hold,
			cargo: cargoUsed(ship.supplies),
			supplies: { ...ship.supplies },
			mood: Math.round(ship.mood),
			gear: { ...ship.gear },
			points: { ...ship.points },
			freePoints: freePoints(ship),
			freeRespec: ship.freeRespec,
			repairCost: repairCost(ship, port),
			restock: { cost: plan.cost, units: plan.buy.food + plan.buy.water + plan.buy.rum },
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
			following: this.view.following,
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
						guards: this.game.guardsOf(port.id).length,
						landing: world.landing === null ? null : world.landing / LANDING_SECONDS,
					}
				: null,
			sunk: !player,
			message: this.message,
		}
	}

	private resize = () => this.view.resize()

	private save = () => {
		this.saveLeft = 5
		if (this.game.player) writeSave(this.game.world, this.game.player)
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
			const level = ship.category === 'tower' ? `Torre ${ship.level}` : `Liv ${ship.level}`
			const title = el.querySelector('b')!
			if (title.textContent !== level) title.textContent = level
			el.classList.toggle('dot', map)
			el.classList.toggle('angry', ship.targetId !== null && ship.owner === 'enemy')
			this.place(el, ship, map ? 0 : this.mastHeight(ship))
			const share = Math.max(0, ship.hp / statsFor(ship).maxHp)
			el.style.setProperty('--hp', share.toFixed(3))
			el.classList.toggle('hurt', share < 1)
		}
		for (const island of this.game.world.islands) {
			const el = this.label(`island-${island.id}`, used)
			const text =
				island.owner === 'player' ? island.name : `${island.name} · difesa ${island.defence.level}`
			if (el.textContent !== text) {
				el.className = `tag island ${island.owner}`
				el.textContent = text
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
