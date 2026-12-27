import {
	AGGRESSIVE_LEVEL,
	chaseSeconds,
	ENEMY_SPAWNS,
	ISLANDS,
	GEAR_IDS,
	GOOD_IDS,
	HUNT_MARGIN,
	isHunter,
	NO_GEAR,
	NO_GOODS,
	pointsFor,
	LANDING_SECONDS,
	STARTING_MOOD,
	STARTING_GOODS,
	statsFor,
	SUPPLY_IDS,
	WORLD_SIZE,
	ABILITIES,
} from './data'
import { Fleet, huntRate } from './fleet'
import { islandNames } from './names'
import { distance, Navigator, shoreDistance } from './path'
import {
	canTrade,
	cargoUsed,
	conquestXp,
	freePoints,
	gearCost,
	maxPerStat,
	moodGoal,
	pricesAt,
	repairCost,
	seaRepairPrice,
	respecCost,
	spentPoints,
	STATS,
	supplyUse,
	tradeCost,
	TRADER_PRICE,
	traderUpgradeCost,
	unitsOf,
	type Trade,
	xpForSinking,
	xpToNext,
} from './progress'
import { produce, storeSpace, worksCost } from './production'
import { nextRandom } from './random'
import type { EnemySpawn, GearId,
	GoodId,
	Island,
	Point,
	Route,
	Ship,
	StatPoints,
	Stop,
	WorksId,
	World } from './types'

const SHOT_SPEED = 34
/** Parte del proprio raggio a cui una nave combatte: quasi al limite, con un margine per non uscirne. */
const FIGHTING_DISTANCE = 0.92
const BARREL_LIFE = 90
const BARREL_PULL = 26
const ENEMY_RESPAWN = 45
/** I difensori di un'isola tornano dopo un po': c'è il tempo di andare a riparare. */
const GUARD_RESPAWN = 240
/** Oltre il bordo della visuale normale. */
const RESPAWN_DISTANCE = 70
const PLAYER_RESPAWN = 4
/** Quota di vita al secondo in un porto amico. Alta apposta: è un prototipo. */
/** Quanti porti amici, i più vicini, fanno il prezzo delle riparazioni in mare. */
const REPAIR_PORTS = 3
const DOCK_REPAIR = 0.02
/** Punti di umore al secondo, in mare e in porto. */
const MOOD_AT_SEA = 0.4
const MOOD_IN_PORT = 2
const ARRIVE = 2.5

const TAU = Math.PI * 2
export const angleDelta = (from: number, to: number) => {
	const d = (((to - from) % TAU) + TAU) % TAU
	return d > Math.PI ? d - TAU : d
}
const headingTo = (a: Point, b: Point) => Math.atan2(b.x - a.x, b.z - a.z)

/** Ciò che resta della nave del giocatore tra una partita e l'altra. */
export type SavedPlayer = Pick<
	Ship,
	| 'x'
	| 'z'
	| 'heading'
	| 'hp'
	| 'gold'
	| 'level'
	| 'xp'
	| 'points'
	| 'gear'
	| 'cargo'
	| 'mood'
	| 'freeRespec'
	| 'dockIsland'
>

export interface SavedGame {
	/** Seme della mappa: decide i nomi delle isole. */
	map: number
	player: SavedPlayer
	/** Le isole del giocatore, con ciò che contengono. */
	islands: Pick<Island, 'id' | 'chest' | 'stock' | 'levels'>[]
	routes: SavedRoute[]
}

export interface SavedRoute {
	stops: Stop[]
	next: number
	earned: number
	/** null se la nave è affondata e la rotta ne aspetta un'altra. */
	ship: Pick<Ship, 'x' | 'z' | 'heading' | 'hp' | 'level' | 'points' | 'gear' | 'cargo'> | null
}

/** Cosa è successo a gioco chiuso. */
export interface AwayReport {
	seconds: number
	sold: number
}

/** Quanto resta indietro chi segue una nave. */
const ESCORT_GAP = 13

/**
 * Le regole del gioco, senza grafica né browser. Avanza con `step` e segnala
 * ciò che è successo in `world.events`, che la grafica legge e svuota.
 */
export class Game {
	readonly world: World
	private readonly navigator: Navigator
	readonly fleet: Fleet

	constructor(seed = 1, saved?: SavedGame) {
		const map = saved?.map ?? seed
		const names = islandNames(map, ISLANDS.length)
		this.world = {
			time: 0,
			seed,
			map,
			nextId: 1,
			size: WORLD_SIZE,
			islands: ISLANDS.map((island, i) => {
				const owned = saved?.islands.find(s => s.id === island.id)
				return {
					...island,
					name: names[i],
					owner: owned ? 'player' : island.owner,
					chest: Math.min(island.chestSize, owned?.chest ?? 0),
					stock: { ...(owned?.stock ?? NO_GOODS) },
					levels: { ...(owned?.levels ?? { store: 1, work: 1 }) },
				}
			}),
			ships: [],
			shots: [],
			barrels: [],
			routes: [],
			playerId: 0,
			respawns: [],
			playerRespawn: null,
			landing: null,
			events: [],
		}
		this.navigator = new Navigator(ISLANDS, WORLD_SIZE)
		this.fleet = new Fleet({
			world: this.world,
			navigator: this.navigator,
			safe: p => this.isSafe(p),
			earn: gold => {
				const captain = this.player ?? this.fallen
				if (captain) captain.gold += gold
			},
		})
		const home = this.homePort()
		const player = this.addShip('player', {
			category: 'flagship',
			level: 1,
			home: home.dock,
			roam: 0,
		})
		player.heading = home.dockHeading
		if (saved) {
			const { player: old } = saved
			Object.assign(player, old, this.navigator.nearestSea(old))
			player.hp = Math.max(1, Math.min(statsFor(player).maxHp, old.hp))
			player.docked = player.dockIsland !== null
		}
		this.world.playerId = player.id
		this.wasSafe = this.inSafeWater(player)
		for (const { ship, ...route } of saved?.routes ?? []) {
			const trader = ship && this.addTrader(ship.level, ship)
			if (trader) Object.assign(trader, ship, this.navigator.nearestSea(ship))
			this.world.routes.push({
				...route,
				id: this.world.nextId++,
				shipId: trader?.id ?? 0,
				waiting: null,
				fleeing: false,
			})
		}
		for (const spawn of ENEMY_SPAWNS) this.addShip('enemy', spawn)
		for (const island of this.world.islands) if (island.owner === 'enemy') this.placeGuards(island)
	}

	/** Nave propria che il giocatore sta seguendo. */
	escorting: number | null = null

	get player(): Ship | undefined {
		return this.ship(this.world.playerId)
	}

	ship(id: number | null): Ship | undefined {
		return id === null ? undefined : this.world.ships.find(s => s.id === id)
	}

	// --- Comandi del giocatore ---

	/** Va in un punto. Un attacco in corso continua finché il bersaglio resta a tiro. */
	sailTo(to: Point) {
		const player = this.player
		if (!player) return
		this.escorting = null
		player.chasing = false
		player.dockIsland = null
		player.docked = false
		player.path = this.navigator.find(player, to)
	}

	/** Naviga in scia a una propria nave finché non riceve un altro ordine. */
	escort(shipId: number | null) {
		const { player } = this
		const lead = this.ship(shipId)
		if (!player) return
		if (this.escorting !== null) player.path = []
		this.escorting = null
		if (!lead || lead === player || lead.owner !== 'player') return
		this.sailTo(lead)
		this.escorting = lead.id
		player.repathLeft = 0
	}

	private followLead(dt: number) {
		if (this.escorting === null) return
		const { player } = this
		const lead = this.ship(this.escorting)
		if (!player || !lead) {
			this.escorting = null
			if (player) player.path = []
			return
		}
		player.repathLeft -= dt
		if (player.repathLeft > 0) return
		player.repathLeft = 0.25
		const behind = this.navigator.nearestSea({
			x: lead.x - Math.sin(lead.heading) * ESCORT_GAP,
			z: lead.z - Math.cos(lead.heading) * ESCORT_GAP,
		})
		// Con la nave ferma basta esserle vicino, senza girarle intorno.
		const close = lead.speed < 1 && distance(player, lead) < ESCORT_GAP * 1.6
		player.path = close ? [] : this.navigator.find(player, behind)
	}

	dockAt(islandId: number) {
		const island = this.world.islands.find(i => i.id === islandId)
		const player = this.player
		if (!island || !player) return
		this.sailTo(island.dock)
		player.dockIsland = islandId
	}

	attack(targetId: number) {
		const player = this.player
		if (!player || this.ship(targetId)?.owner !== 'enemy') return
		this.escorting = null
		player.targetId = targetId
		player.chasing = true
		player.dockIsland = null
		player.docked = false
		player.repathLeft = 0
	}

	disengage() {
		const player = this.player
		if (!player) return
		player.targetId = null
		if (player.chasing) player.path = []
		player.chasing = false
	}

	/** Difensori ancora in piedi. */
	guardsOf(islandId: number) {
		return this.world.ships.filter(s => s.guards === islandId)
	}

	/** Il porto amico più vicino. */
	nearestPort(): Island {
		const from = this.player ?? this.fallen
		const own = this.world.islands.filter(i => i.owner === 'player')
		if (!from) return own[0]
		return own.reduce((a, b) => (distance(b.dock, from) < distance(a.dock, from) ? b : a))
	}

	/** Comincia lo sbarco: serve essere attraccati e aver battuto i difensori. */
	land() {
		const player = this.player
		const island = this.world.islands.find(i => i.id === player?.dockIsland)
		if (!player?.docked || island?.owner !== 'enemy' || this.guardsOf(island.id).length) return false
		this.world.landing ??= 0
		return true
	}

	private runIsland(island: Island, seconds: number) {
		island.chest = Math.min(island.chestSize, island.chest + (island.income * seconds) / 60)
		produce(island, seconds)
	}

	/** Recupera il tempo passato a gioco chiuso, al massimo un giorno. */
	away(seconds: number): AwayReport {
		const total = Math.max(0, Math.min(86_400, seconds))
		const before = this.player?.gold ?? 0
		const timers = new Map<Route, number>()
		const dt = 5
		for (let t = 0; t + dt <= total; t += dt) {
			for (const island of this.world.islands) if (island.owner === 'player') this.runIsland(island, dt)
			this.fleet.awayStep(dt, timers)
		}
		this.world.events.length = 0
		return { seconds: total, sold: (this.player?.gold ?? 0) - before }
	}

	private updateIslands(dt: number) {
		const { world } = this
		for (const island of world.islands)
			if (island.owner === 'player')
				this.runIsland(island, dt)

		// In porto si ritira l'oro intero, gli spiccioli restano in cassa.
		const { port } = this
		if (port && this.player && port.chest >= 5) {
			const gold = Math.floor(port.chest)
			port.chest -= gold
			this.player.gold += gold
			world.events.push({ type: 'collected', gold })
		}

		if (world.landing === null) return
		if (!this.land()) {
			world.landing = null
			return
		}
		world.landing += dt
		if (world.landing >= LANDING_SECONDS) this.conquer()
	}

	private conquer() {
		const { world } = this
		const player = this.player!
		const island = world.islands.find(i => i.id === player.dockIsland)!
		world.landing = null
		island.owner = 'player'
		// La cassa del nemico è il bottino, si ritira subito.
		island.chest = island.chestSize / 2
		world.respawns = world.respawns.filter(r => r.spawn.guards !== island.id)
		world.events.push({ type: 'conquered', island })
		this.gainXp(player, conquestXp(island.defence.level))
	}

	private placeGuards(island: Island) {
		const { level, towers, ships } = island.defence
		const out = { x: Math.sin(island.dockHeading), z: Math.cos(island.dockHeading) }
		const at = (side: number, forward: number) =>
			this.navigator.nearestSea({
				x: island.dock.x + out.x * forward + out.z * side,
				z: island.dock.z + out.z * forward - out.x * side,
			})
		for (let i = 0; i < towers; i++)
			this.addShip('enemy', { category: 'tower', level, home: at(i % 2 ? -17 : 17, 5), roam: 0, guards: island.id })
		ships.forEach((category, i) =>
			this.addShip('enemy', { category, level, home: at(i % 2 ? 14 : -14, 26), roam: 16, guards: island.id }),
		)
	}

	// --- Negozio e crescita ---

	/** L'isola amica in cui il giocatore è attraccato: solo lì si compra. */
	get port() {
		const player = this.player
		if (!player?.docked) return undefined
		return this.world.islands.find(i => i.id === player.dockIsland && i.owner === 'player')
	}

	private pay(cost: number, atSea = false) {
		const player = this.player
		if (!player || !(atSea || this.port) || player.gold < cost) return false
		player.gold -= cost
		return true
	}

	/** Compra e vende in un colpo solo, oppure non fa nulla. */
	trade(trade: Trade) {
		const player = this.player
		if (!player || !this.port || !canTrade(player, trade, this.port)) return false
		player.gold -= tradeCost(trade, this.port)
		for (const id of GOOD_IDS) player.cargo[id] = Math.max(0, player.cargo[id] + trade[id])
		return true
	}

	/** Sposta merce tra la nave e il magazzino dell'isola: positivo carica, negativo scarica. */
	moveGoods(id: GoodId, amount: number) {
		const { player, port } = this
		if (!player || !port) return 0
		const space = statsFor(player).hold - cargoUsed(player.cargo)
		const moved =
			amount > 0
				? Math.max(0, Math.min(amount, space, Math.floor(port.stock[id])))
				: -Math.max(0, Math.min(-amount, unitsOf(player.cargo, id), Math.floor(storeSpace(port))))
		// Una razione già iniziata torna in magazzino per quello che è.
		const real = moved < 0 ? -Math.min(-moved, player.cargo[id]) : moved
		player.cargo[id] += real
		port.stock[id] -= real
		return moved
	}

	upgrade(id: WorksId) {
		const { port } = this
		if (!port || !this.pay(worksCost(id, port.levels[id]))) return false
		port.levels[id]++
		return true
	}

	/** Una nave da trasporto per ogni isola conquistata. */
	get fleetLimit() {
		return this.world.islands.filter(i => i.owner === 'player').length
	}

	get traders() {
		return this.world.routes.filter(r => this.fleet.shipOf(r)).length
	}

	/** Compra un mercantile, che riprende una rotta rimasta senza nave o ne comincia una. */
	buyTrader() {
		const { player, port, world } = this
		const orphan = world.routes.find(r => !this.fleet.shipOf(r))
		const stops = orphan?.stops ?? this.fleet.suggest()
		if (!player || !port?.shipyard || !stops) return null
		if (this.traders >= this.fleetLimit || !this.pay(TRADER_PRICE)) return null
		const ship = this.addTrader(1, port.dock)
		const route: Route = orphan ?? {
			id: world.nextId++,
			shipId: 0,
			stops,
			next: 0,
			waiting: null,
			fleeing: false,
			earned: 0,
		}
		route.shipId = ship.id
		route.waiting = null
		if (!orphan) world.routes.push(route)
		Object.assign(ship, this.fleet.berth(port, route))
		return route
	}

	/** Un livello alla volta, ovunque si trovi la nave, e mai oltre il livello del giocatore. */
	upgradeTrader(routeId: number) {
		const route = this.world.routes.find(r => r.id === routeId)
		const ship = route && this.fleet.shipOf(route)
		if (!ship || !this.player || ship.level >= this.player.level) return false
		if (!this.pay(traderUpgradeCost(ship.level), true)) return false
		this.changeHull(ship, () => {
			ship.level++
			ship.points = pointsFor(ship.category, ship.level)
		})
		return true
	}

	private addTrader(level: number, home: Point) {
		const ship = this.addShip('player', { category: 'cargo', level, home, roam: 0 })
		ship.cargo = { ...NO_GOODS }
		ship.mood = 50
		return ship
	}

	/** Cambia le tappe di una rotta. La nave riparte dal punto più vicino. */
	setStops(routeId: number, stops: Stop[]) {
		const route = this.world.routes.find(r => r.id === routeId)
		const own = (id: number) => this.world.islands.some(i => i.id === id && i.owner === 'player')
		if (!route || stops.length < 2 || !stops.every(s => own(s.islandId))) return false
		if (stops.some((s, i) => s.islandId === stops[(i + 1) % stops.length].islandId)) return false
		route.stops = stops
		route.next %= stops.length
		route.waiting = null
		const ship = this.fleet.shipOf(route)
		if (ship) ship.path = []
		return true
	}

	/** Il livello dell'equipaggiamento non supera quello della nave. */
	buyGear(id: GearId) {
		const player = this.player
		if (!player || player.gear[id] >= player.level) return false
		if (!this.pay(gearCost(id, player.gear[id], this.port))) return false
		this.changeHull(player, () => player.gear[id]++)
		return true
	}

	/** Oro per punto vita dove si trova la nave: in un porto amico il suo prezzo, altrove quello di mare. */
	get repairPrice() {
		if (this.port) return pricesAt(this.port).repair
		const from = this.player ?? this.fallen
		const own = this.world.islands.filter(i => i.owner === 'player')
		if (from) own.sort((a, b) => distance(a.dock, from) - distance(b.dock, from))
		return seaRepairPrice(own.slice(0, REPAIR_PORTS))
	}

	/** Ripara subito tutta la nave, in porto o in mare. */
	repairNow() {
		const player = this.player
		if (!player || !this.pay(repairCost(player, this.repairPrice), true)) return false
		player.hp = statsFor(player).maxHp
		return true
	}

	/** Perché una distribuzione dei punti non si può confermare, null se va bene. */
	pointsProblem(points: StatPoints): 'invalid' | 'port' | 'gold' | 'hold' | null {
		const player = this.player
		if (!player) return 'invalid'
		const limit = maxPerStat(player.level)
		if (STATS.some(s => !Number.isInteger(points[s]) || points[s] < 0 || points[s] > limit)) return 'invalid'
		if (spentPoints(points) > freePoints(player) + spentPoints(player.points)) return 'invalid'
		if (statsFor({ ...player, points }).hold < cargoUsed(player.cargo)) return 'hold'
		if (this.movesPoints(points) && !player.freeRespec) {
			if (!this.port) return 'port'
			if (player.gold < respecCost(player.level)) return 'gold'
		}
		return null
	}

	/** Vero se toglie punti già assegnati: solo allora si paga. */
	movesPoints(points: StatPoints) {
		const player = this.player
		return !!player && STATS.some(s => points[s] < player.points[s])
	}

	assignPoints(points: StatPoints) {
		const player = this.player
		if (!player || this.pointsProblem(points)) return false
		if (this.movesPoints(points)) {
			if (player.freeRespec) player.freeRespec = false
			else this.pay(respecCost(player.level))
		}
		this.changeHull(player, () => (player.points = { ...points }))
		return true
	}

	/** Per le prove: porta la nave a un livello, con i punti già distribuiti e liberi da spostare. */
	setLevel(level: number) {
		const player = this.player
		if (!player) return false
		Object.assign(player, { level, xp: 0, points: pointsFor(player.category, level), freeRespec: true })
		for (const id of GEAR_IDS) player.gear[id] = Math.min(player.gear[id], level)
		player.hp = statsFor(player).maxHp
		// Con una stiva più piccola il carico in più si perde.
		for (const id of [...GOOD_IDS].reverse()) {
			const extra = cargoUsed(player.cargo) - statsFor(player).hold
			if (extra > 0) player.cargo[id] = Math.max(0, Math.ceil(player.cargo[id]) - extra)
		}
		return true
	}

	/** Se la vita massima cambia, la nave non guadagna né perde danni. */
	private changeHull(ship: Ship, change: () => void) {
		const before = statsFor(ship).maxHp
		change()
		const after = statsFor(ship).maxHp
		ship.hp = Math.max(1, Math.min(after, ship.hp + after - before))
	}

	private gainXp(ship: Ship, amount: number) {
		ship.xp += amount
		this.world.events.push({ type: 'xp', amount })
		while (ship.xp >= xpToNext(ship.level)) {
			ship.xp -= xpToNext(ship.level)
			ship.level++
			this.world.events.push({ type: 'levelUp', level: ship.level })
		}
	}

	/** Acque del giocatore: nessuno spara a lui e lui non spara a nessuno. */
	private inSafeWater(ship: Ship) {
		return ship.owner === 'player' && this.isSafe(ship)
	}
	private isSafe(p: Point) {
		return this.world.islands.some(i => i.owner === 'player' && distance(i.dock, p) < i.safeRadius)
	}
	private wasSafe = true

	/** Il giocatore è in acque sicure. */
	get sheltered() {
		return this.wasSafe
	}

	/** In porto l'equipaggio scende a terra e non tocca le scorte di bordo. */
	get crewAshore() {
		const player = this.player
		// Dopo una sconfitta si riparte fermi davanti al proprio porto, senza ormeggio.
		return !!player && (player.docked || (this.inSafeWater(player) && !player.path.length))
	}

	private feedCrew(dt: number) {
		const player = this.player
		if (!player) return
		const safe = this.inSafeWater(player)
		if (safe !== this.wasSafe) this.world.events.push({ type: 'safeWater', inside: safe })
		this.wasSafe = safe
		const drift = (goal: number, rate: number) => {
			player.mood += Math.max(-rate * dt, Math.min(rate * dt, goal - player.mood))
		}
		if (this.crewAshore) {
			if (safe) drift(100, MOOD_IN_PORT)
			return
		}
		for (const id of SUPPLY_IDS) {
			const had = player.cargo[id]
			player.cargo[id] = Math.max(0, had - (supplyUse(player.level, id) * dt) / 60)
			if (had > 0 && player.cargo[id] === 0) this.world.events.push({ type: 'ranOut', supply: id })
		}
		drift(moodGoal(player.cargo), MOOD_AT_SEA)
	}

	// --- Avanzamento ---

	step(dt: number) {
		const { world } = this
		world.time += dt
		this.fleet.step(dt)
		this.followLead(dt)
		for (const ship of world.ships) {
			if (ship.category === 'tower') this.watch(ship)
			else {
				if (ship.owner === 'enemy') this.think(ship, dt)
				this.pursue(ship, dt)
				this.move(ship, dt)
			}
			this.shoot(ship, dt)
		}
		this.separate()
		this.feedCrew(dt)
		this.updateIslands(dt)
		this.updateShots(dt)
		this.updateBarrels(dt)
		this.updateRespawns(dt)
	}

	private random() {
		return nextRandom(this.world)
	}

	private homePort() {
		return this.world.islands.find(i => i.owner === 'player') ?? this.world.islands[0]
	}

	private addShip(owner: Ship['owner'], spawn: EnemySpawn, baseLevel = spawn.level): Ship {
		const at = this.navigator.nearestSea(spawn.home)
		const points = pointsFor(spawn.category, spawn.level)
		const ship: Ship = {
			id: this.world.nextId++,
			owner,
			category: spawn.category,
			level: spawn.level,
			xp: 0,
			points,
			gear: { ...NO_GEAR },
			cargo: owner === 'player' ? { ...STARTING_GOODS } : { ...NO_GOODS },
			mood: owner === 'player' ? STARTING_MOOD : 50,
			freeRespec: false,
			hp: 0,
			...at,
			heading: this.random() * TAU,
			speed: 0,
			path: [],
			targetId: null,
			chasing: false,
			reloadLeft: 0,
			dockIsland: null,
			docked: false,
			home: spawn.home,
			roam: spawn.roam,
			guards: spawn.guards ?? null,
			baseLevel,
			aggro: 0,
			wait: this.random() * 3,
			gold: owner === 'enemy' ? 20 + points.hold * 6 + spawn.level * 10 : 0,
			repathLeft: 0,
		}
		ship.hp = statsFor(ship).maxHp
		this.world.ships.push(ship)
		return ship
	}

	/** Una torre non insegue: lascia perdere chi esce dal suo tiro. */
	private watch(tower: Ship) {
		const target = this.ship(tower.targetId)
		if (!target || this.inSafeWater(target) || distance(tower, target) > statsFor(tower).range * 1.2)
			tower.targetId = null
	}

	private think(ship: Ship, dt: number) {
		const player = this.player
		if (
			player &&
			!this.inSafeWater(player) &&
			ship.level >= AGGRESSIVE_LEVEL &&
			ship.targetId === null &&
			distance(player, ship.home) < ship.roam + statsFor(ship).range
		) {
			this.provoke(ship, player.id)
		}
		if (ship.targetId === null && isHunter(ship))
			for (const route of this.world.routes) {
				const prey = this.fleet.shipOf(route)
				if (!prey || this.isSafe(prey) || distance(prey, ship.home) > ship.roam + HUNT_MARGIN) continue
				if (this.random() < huntRate(ship.level, prey.level) * dt) this.provoke(ship, prey.id)
			}
		if (ship.targetId !== null) {
			ship.aggro -= dt
			const target = this.ship(ship.targetId)
			if (!target || ship.aggro <= 0 || this.inSafeWater(target)) {
				ship.targetId = null
				ship.chasing = false
				ship.path = this.navigator.find(ship, ship.home)
				this.world.events.push({ type: 'lostInterest', shipId: ship.id })
			}
			return
		}
		if (ship.path.length) return
		ship.wait -= dt
		if (ship.wait > 0) return
		ship.wait = 1 + this.random() * 4
		const angle = this.random() * TAU
		const r = Math.sqrt(this.random()) * ship.roam
		ship.path = this.navigator.find(ship, {
			x: ship.home.x + Math.sin(angle) * r,
			z: ship.home.z + Math.cos(angle) * r,
		})
	}

	/** Chi attacca un difensore se li ritrova tutti contro. */
	private alarm(ship: Ship, targetId: number) {
		if (ship.guards === null) this.provoke(ship, targetId)
		else for (const guard of this.guardsOf(ship.guards)) this.provoke(guard, targetId)
	}

	private provoke(ship: Ship, targetId: number) {
		ship.targetId = targetId
		ship.chasing = true
		ship.aggro = chaseSeconds(ship.level)
	}

	private pursue(ship: Ship, dt: number) {
		const target = this.ship(ship.targetId)
		if (ship.targetId !== null && !target) {
			ship.targetId = null
			ship.chasing = false
		}
		if (!target || !ship.chasing) return
		ship.repathLeft -= dt
		if (ship.repathLeft > 0) return
		ship.repathLeft = 0.5
		const wanted = statsFor(ship).range * FIGHTING_DISTANCE
		if (distance(ship, target) > wanted + 5) {
			ship.path = this.navigator.find(ship, target)
			return
		}
		ship.repathLeft = 0.2
		ship.path = [this.circle(ship, target, wanted)]
	}

	/** Prossimo punto per girare attorno al bersaglio, allontanandosi se è più vicino di `wanted`. */
	private circle(ship: Ship, target: Ship, wanted: number): Point {
		const outward = headingTo(target, ship)
		// Conta dove sarà il bersaglio tra poco: se si avvicina, si comincia subito ad arretrare.
		const closing = target.speed * Math.cos(angleDelta(target.heading, outward))
		const error = wanted - distance(ship, target) + Math.max(0, closing) * 0.4
		// 0 gira in tondo, 90 gradi scappa dritto, negativo si avvicina.
		const away = Math.max(-0.7, Math.min(1.45, error * 0.28))
		const side = angleDelta(outward, ship.heading) > 0 ? 1 : -1
		const at = (turn: number) => {
			const heading = outward + turn * (Math.PI / 2 - away)
			return { x: ship.x + Math.sin(heading) * 12, z: ship.z + Math.cos(heading) * 12 }
		}
		const ahead = at(side)
		// Contro la costa si gira dall'altra parte.
		const free = shoreDistance(this.world.islands, ahead) > 4 ? ahead : at(-side)
		return this.navigator.nearestSea(free)
	}

	private move(ship: Ship, dt: number) {
		const stats = statsFor(ship)
		while (ship.path.length && distance(ship, ship.path[0]) < ARRIVE) ship.path.shift()
		const next = ship.path[0]
		let wanted = 0
		if (next) {
			const turn = angleDelta(ship.heading, headingTo(ship, next))
			const last = ship.path.length === 1 && !ship.chasing
			const calm = ship.owner === 'enemy' && ship.targetId === null ? 0.5 : 1
			wanted = stats.speed * calm * Math.max(0.25, Math.cos(turn))
			if (last) wanted = Math.min(wanted, distance(ship, next) * 0.9 + 0.8)
			const maxTurn = Math.max(0.6, 1.5 - ship.level * 0.05) * dt
			ship.heading += Math.max(-maxTurn, Math.min(maxTurn, turn))
		} else if (ship.dockIsland !== null && !ship.docked) {
			ship.docked = true
			this.world.events.push({ type: 'docked', islandId: ship.dockIsland })
		}
		if (ship.docked) this.repairInPort(ship, stats.maxHp, dt)
		ship.speed += Math.max(-7 * dt, Math.min(4.5 * dt, wanted - ship.speed))
		ship.x += Math.sin(ship.heading) * ship.speed * dt
		ship.z += Math.cos(ship.heading) * ship.speed * dt
	}

	private repairInPort(ship: Ship, maxHp: number, dt: number) {
		const island = this.world.islands.find(i => i.id === ship.dockIsland)
		if (!island) return
		ship.heading += angleDelta(ship.heading, island.dockHeading) * Math.min(1, dt * 1.5)
		if (island.owner === ship.owner) ship.hp = Math.min(maxHp, ship.hp + maxHp * DOCK_REPAIR * dt)
	}

	/** Nessuna nave si sovrappone a un'altra o sale sulla terra. */
	private separate() {
		const { ships, islands, size } = this.world
		for (let pass = 0; pass < 2; pass++) {
			for (let i = 0; i < ships.length; i++)
				for (let j = i + 1; j < ships.length; j++) {
					const a = ships[i]
					const b = ships[j]
					const gap = statsFor(a).radius + statsFor(b).radius
					const d = distance(a, b)
					if (d >= gap) continue
					const nx = d > 0.001 ? (b.x - a.x) / d : 1
					const nz = d > 0.001 ? (b.z - a.z) / d : 0
					// Una torre non si sposta: cede solo la nave.
					const share = a.category === 'tower' ? 0 : b.category === 'tower' ? 1 : 0.5
					const push = gap - d
					a.x -= nx * push * share
					a.z -= nz * push * share
					b.x += nx * push * (1 - share)
					b.z += nz * push * (1 - share)
				}
			for (const ship of ships) {
				if (ship.category === 'tower') continue
				for (const island of islands)
					for (const c of island.land) {
						const min = c.r + 2.5
						const d = distance(c, ship)
						if (d >= min) continue
						ship.x = c.x + ((ship.x - c.x) / (d || 1)) * min
						ship.z = c.z + ((ship.z - c.z) / (d || 1)) * min
					}
				const limit = size / 2 - 2
				ship.x = Math.max(-limit, Math.min(limit, ship.x))
				ship.z = Math.max(-limit, Math.min(limit, ship.z))
			}
		}
	}

	private shoot(ship: Ship, dt: number) {
		ship.reloadLeft = Math.max(0, ship.reloadLeft - dt)
		const target = this.ship(ship.targetId)
		if (!target || ship.reloadLeft > 0) return
		if (this.inSafeWater(ship) || this.inSafeWater(target)) return
		const stats = statsFor(ship)
		const d = distance(ship, target)
		if (d > stats.range) return
		ship.reloadLeft = stats.reload
		const flight = Math.max(0.35, d / SHOT_SPEED)
		for (let i = 0; i < stats.cannons; i++) {
			const spread = () => (this.random() + this.random() - 1) * (1.5 + d * 0.1)
			const delay = i * 0.13
			const lead = flight + delay
			this.world.shots.push({
				id: this.world.nextId++,
				fromId: ship.id,
				targetId: target.id,
				start: { x: ship.x, z: ship.z },
				end: {
					x: target.x + Math.sin(target.heading) * target.speed * lead + spread(),
					z: target.z + Math.cos(target.heading) * target.speed * lead + spread(),
				},
				delay,
				time: 0,
				flight,
				damage: stats.damage,
			})
		}
	}

	private updateShots(dt: number) {
		const { world } = this
		world.shots = world.shots.filter(shot => {
			if (shot.delay > 0) {
				shot.delay -= dt
				if (shot.delay > 0) return true
				const from = this.ship(shot.fromId)
				if (!from) return false
				shot.start = { x: from.x, z: from.z }
				world.events.push({ type: 'fire', shipId: from.id, shot })
			}
			shot.time += dt
			if (shot.time < shot.flight) return true
			const target = this.ship(shot.targetId)
			if (target && !this.inSafeWater(target) && distance(target, shot.end) < statsFor(target).radius * 1.05)
				this.damage(target, shot.damage, shot.fromId, shot.end)
			else world.events.push({ type: 'splash', at: shot.end })
			return false
		})
	}

	private damage(ship: Ship, amount: number, fromId: number, at: Point) {
		ship.hp -= amount
		this.world.events.push({ type: 'hit', shipId: ship.id, at, damage: amount })
		if (ship.owner === 'enemy' && this.ship(fromId)) this.alarm(ship, fromId)
		if (ship.hp > 0) return
		const winner = fromId === this.world.playerId ? this.player : undefined
		this.sink(ship, !!winner && winner.level >= ABILITIES.salvage.level)
		if (winner) this.gainXp(winner, xpForSinking(ship.level))
	}

	private sink(ship: Ship, drawn = false) {
		const { world } = this
		world.ships = world.ships.filter(s => s !== ship)
		world.events.push({ type: 'sunk', ship })
		const isPlayer = ship.id === world.playerId
		const lost = isPlayer ? Math.ceil(ship.gold / 2) : ship.gold
		const count = lost > 0 ? Math.min(3, 1 + Math.floor(ship.level / 2)) : 0
		for (let i = 0; i < count; i++) {
			const angle = this.random() * TAU
			const at = { x: ship.x + Math.sin(angle) * 3, z: ship.z + Math.cos(angle) * 3 }
			const sea = shoreDistance(world.islands, at) > 3 ? at : this.navigator.nearestSea(at)
			world.barrels.push({
				id: world.nextId++,
				...sea,
				gold: Math.floor(lost / count) + (i < lost % count ? 1 : 0),
				life: BARREL_LIFE,
				drawn,
			})
		}
		if (isPlayer) {
			ship.gold -= lost
			this.setBack(ship)
			this.fallen = ship
			world.playerRespawn = PLAYER_RESPAWN
		} else if (ship.owner === 'enemy') {
			const { category, baseLevel, home, roam, guards } = ship
			world.respawns.push({
				spawn: { category, level: baseLevel, home, roam, guards },
				left: guards === null ? ENEMY_RESPAWN : GUARD_RESPAWN,
			})
		}
	}

	/** Dopo una sconfitta: metà livello, punti da ridistribuire gratis, scorte iniziali. */
	private setBack(ship: Ship) {
		ship.level = Math.ceil(ship.level / 2)
		ship.xp = 0
		ship.points = pointsFor(ship.category, ship.level)
		ship.freeRespec = ship.level > 1
		for (const id of GEAR_IDS) ship.gear[id] = Math.min(ship.gear[id], ship.level)
		ship.cargo = { ...STARTING_GOODS }
		ship.mood = STARTING_MOOD
	}

	private fallen: Ship | null = null

	private updateBarrels(dt: number) {
		const { world } = this
		const player = this.player
		world.barrels = world.barrels.filter(barrel => {
			barrel.life -= dt
			if (barrel.life <= 0) return false
			if (!player) return true
			const away = distance(player, barrel)
			if (away > statsFor(player).radius + 2) {
				if (barrel.drawn) {
					const move = Math.min(1, (BARREL_PULL * dt) / away)
					barrel.x += (player.x - barrel.x) * move
					barrel.z += (player.z - barrel.z) * move
				}
				return true
			}
			player.gold += barrel.gold
			world.events.push({ type: 'pickup', at: { x: barrel.x, z: barrel.z }, gold: barrel.gold })
			return false
		})
	}

	private updateRespawns(dt: number) {
		const { world } = this
		world.respawns = world.respawns.filter(r => {
			r.left -= dt
			const player = this.player
			if (r.left > 0) return true
			if (r.spawn.guards) {
				if (player && distance(player, r.spawn.home) < RESPAWN_DISTANCE) return true
				this.addShip('enemy', r.spawn)
				return false
			}
			// Torna in un punto vicino alla sua zona, mai davanti agli occhi del giocatore.
			const angle = this.random() * TAU
			const far = this.random() * r.spawn.roam * 2
			const at = {
				x: r.spawn.home.x + Math.sin(angle) * far,
				z: r.spawn.home.z + Math.cos(angle) * far,
			}
			if (player && distance(player, at) < RESPAWN_DISTANCE) return true
			// Più il giocatore è forte, più può tornare forte anche il nemico.
			const extra = Math.floor(this.random() * (1 + ((player?.level ?? 1) - 1) / 3))
			const back = this.addShip('enemy', { ...r.spawn, level: r.spawn.level + extra }, r.spawn.level)
			Object.assign(back, this.navigator.nearestSea(at))
			return false
		})
		if (world.playerRespawn === null) return
		world.playerRespawn -= dt
		if (world.playerRespawn > 0 || !this.fallen) return
		const port = this.nearestPort()
		const ship = this.fallen
		Object.assign(ship, this.navigator.nearestSea(port.dock), {
			hp: statsFor(ship).maxHp,
			heading: port.dockHeading,
			speed: 0,
			path: [],
			targetId: null,
			chasing: false,
			dockIsland: null,
			docked: false,
		})
		world.ships.push(ship)
		this.fallen = null
		world.playerRespawn = null
		world.events.push({ type: 'respawn' })
	}
}
