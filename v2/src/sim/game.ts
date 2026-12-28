import { ammoIn, ballsFor, FOE_OUTFIT, HULL_LEAST, HULL_PRICE, OUTFIT, pickAmmo, QUOTA, restock, runArms, SCRAPPED } from './ammo'
import { boundsOf, PITCH, seaAt, seasShown } from './chart'
import {
	chaseSeconds,
	visionOf,
	GEAR_IDS,
	GOODS,
	LABOUR,
	RECIPES,
	type RecipeId,
	GOOD_IDS,
	HUNT_MARGIN,
	isBeast,
	isWarship,
	isHunter,
	NO_GEAR,
	NO_GOODS,
	pointsFor,
	STARTING_MOOD,
	STARTING_GOODS,
	radiusOf,
	shipLength,
	statsFor,
	SUPPLY_IDS,
	knowsHow,
	DASH,
	DOCKING,
	followLimit,
	WARSHIPS,
	type WarshipId,
	CATEGORIES,
} from './data'
import { Factions, FLAG_LEVEL } from './factions'
import { ESCORTED, Fleet, LURE } from './fleet'
import { foundSea, type Founding, type SavedSea } from './founding'
import { angleDelta, Assaults, beastAndShip, gapTo, headingTo, swerve } from './assault'
import { atHour, huntRate, Lairs } from './monsters'
import { distance, Navigator, shoreDistance, type Rock } from './path'
import {
	canTrade,
	cargoUsed,
	cargoWorth,
	refitCost,
	shipWorth,
	conquestXp,
	freePoints,
	eat,
	foodOf,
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
	unitsOf,
	type Trade,
	xpForBeast,
	xpForSinking,
	xpToNext,
} from './progress'
import { approachTo, berthAt, besidePier, fromPier, openSide, pierLand } from './quay'
import { lackingOf, materialsFor, farGoods, shipBill, storedIn, takeFrom, worksGold, worksMaterials, type Material } from './materials'
import { produce, qualities, storeSpace, worksCost, worksLevel } from './production'
import { nextRandom } from './random'
import { BOSS_PORTS, inSuite, learn, paceIn, seaIn } from './seas'
import { Sieges, truceFrom } from './sieges'
import { Squadron } from './squadron'
import { FOG_CELL, hidingArea, Vision } from './vision'
import { Yard } from './yard'
import type {
	AmmoId,
	Barrel,
	BeastId,
	CategoryId,
	Tally,
	Circle,
	EnemySpawn,
	Garrison,
	GearId,
	GoodId,
	Goods,
	Port,
	Point,
	Post,
	Route,
	Ship,
	ShipStats,
	HitLook,
	Shot,
	ShotLook,
	StatPoints,
	Stop,
	WorkshopId,
	WorksId,
	World,
	Trials,
} from './types'

const SHOT_SPEED = 34
/** L'acido è denso e vola piano: si vede arrivare. */
const ACID_SPEED = 21
/** Parte del proprio raggio a cui una nave combatte: quasi al limite, con un margine per non uscirne. */
const FIGHTING_DISTANCE = 0.92
const BARREL_LIFE = 90
const BARREL_PULL = 26
const ENEMY_RESPAWN = 45
/** I difensori di un porto tornano dopo un po': c'è il tempo di andare a riparare. */
const GUARD_RESPAWN = 240
/** Oltre il bordo della visuale normale. */
const RESPAWN_DISTANCE = 70
const PLAYER_RESPAWN = 4
/** Secondi in cui chi è appena tornato in mare non può essere colpito. */
export const SHELTER = 45
/** Quota di vita al secondo in un porto amico. Alta apposta: è un prototipo. */
/** Quanti porti amici, i più vicini, fanno il prezzo delle riparazioni in mare. */
const REPAIR_PORTS = 3
const DOCK_REPAIR = 0.02
/** Punti di umore al secondo, in mare e in porto. */
const MOOD_AT_SEA = 0.4
const MOOD_IN_PORT = 2
const ARRIVE = 2.5
/** Quanto dura una bordata: i cannoni sparano uno dopo l'altro, da poppa a prua. */
const VOLLEY = 0.7
/** Livello dell'ammiraglio nel primo mare. */
const BOSS_LEVEL = 10
/** Fin dove una nave della flotta prende le palle dalla stiva di chi segue. */
const HANDING = 60
/** Secondi per passare da una lavorazione a un'altra. */
export const REFIT = 120
const NO_TALLY: Tally = { seconds: 0, sunk: 0, beasts: 0, conquered: 0, lost: 0 }
/** Le navi che portano la bandiera di una fazione. */
const isWarring = (category: CategoryId) => category === 'flagship' || category === 'bomb' || category === 'ward'
/** Quanta stiva riempie un mercantile nemico. */
const FREIGHT = 0.4
/** Secondi di navigazione che una nave guarda davanti a sé per non urtare le altre. */
const LOOKOUT = 4.5
/** Spazio in più da lasciare tra due scafi quando ci si passa accanto. */
const PASSING = 2.5
/** Chi sta venendo ad attraccare si fa largo già all'imbocco del porto: lì davanti si fermano le navi in attesa. */
const HARBOUR_MOUTH = 24
/** Un mostro attacca solo chi ha davanti. */
const FRONT = Math.cos(0.75)
const BEAST_ROOM = 22
/** Velocità con cui si arretra al posto di ormeggio. */
const MOORING = 4
/** Mare visibile oltre la costa di un'isola tutta del giocatore. */
const ISLAND_VIEW = 90
/** Da quanto lontano dalla costa si scopre un'isola tutta intera. */
const LANDFALL = 36
/** Chi va verso una nave senza attaccarla si ferma a questa parte della propria vista: lì la nebbia è già a metà. */
const GLIMPSE = 0.8
const LOOKOUT_ROOM = 30
/** Chi è più lontano di così da ogni nave del giocatore, e fuori dalla vista dei suoi porti, resta fermo: il mondo è grande. */
const WAKING = 300
const HARBOUR_WAKING = 140
/** Lo stesso attorno a un mercantile nemico: basta che chi gli sta sulla strada si faccia evitare. */
const PASSER_WAKING = 60
/** Secondi tra un controllo e l'altro di chi è lontano. */
const ROLL_CALL = 0.5
/** Chi segue il giocatore ed è rimasto più lontano di così, per esempio in un altro mare, ricompare accanto a lui. */
const LEFT_BEHIND = 250
/** Le caselle di nebbia salvate per ogni mare, per lato. */
export const SEA_CELLS = PITCH / FOG_CELL
/** Virate provate per evitare un ostacolo, dalla più piccola. A parità si va sempre dalla stessa parte. */
const DODGES = [0.25, 0.5, 0.75, 1, 1.3, 1.6].flatMap(turn => [turn, -turn])
/** Quanto il bersaglio può stare verso prua o poppa: oltre, i cannoni di fianco non lo vedono. */
const BROADSIDE = Math.sin(Math.PI / 4)

const TAU = Math.PI * 2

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
	| 'dockPort'
	| 'prefers'
	| 'quota'
>

/** `owner` manca nelle partite di prima degli assalti: allora era sempre il giocatore. */
export type SavedPort = Pick<Port, 'id' | 'chest' | 'stock'> & Partial<Pick<Port, 'refit' | 'shelf' | 'goal' | 'workshop'>> & {
	/** La seconda lavorazione scelta. Se manca è quella con cui il porto nasce. */
	craft?: GoodId
	levels: Omit<Port['levels'], 'tower' | 'step'> & { tower?: number; step?: number }
	share?: number
	owner?: Port['owner']
	truceUntil?: number
	garrison?: Garrison
}

export interface SavedGame {
	/** Seme del mondo. */
	map: number
	/** I mari già visti, dal primo. Se mancano c'è solo il primo, con la mappa disegnata a mano. */
	seas?: SavedSea[]
	player: SavedPlayer
	/** I porti del giocatore e quelli persi, che tengono i loro livelli. */
	ports: SavedPort[]
	routes: SavedRoute[]
	/** Ora del mondo. Manca nelle partite di prima dei mostri. */
	time?: number
	/** Navi da guerra. Per chi scorta, l'ordine porta il posto della rotta nell'elenco invece del suo numero. */
	fleet?: SavedWarship[]
	tally?: Tally
	/** I difensori dei porti nemici, colpiti o affondati. Chi manca dall'elenco sta bene. */
	guards?: SavedGuard[]
	/** Manca nelle partite di prima delle munizioni: allora le palle non finivano mai, e si parte con una scorta. */
	armed?: boolean
}

export type SavedWarship = Pick<Ship, 'x' | 'z' | 'heading' | 'hp' | 'level' | 'points'> & { cargo?: Goods; category: WarshipId; post: Post }

/** Un difensore si riconosce dal suo posto. Ha `hp` se è in piedi, `left` secondi al ritorno se è affondato. */
export type SavedGuard = Point & { port: number } & ({ hp: number } | { left: number })

export interface SavedRoute {
	stops: Stop[]
	next: number
	earned: number
	renew?: boolean
	losses?: number
	level?: number
	selling?: boolean
	/** null se la nave è affondata e la rotta ne aspetta un'altra. */
	ship: (Pick<Ship, 'x' | 'z' | 'heading' | 'hp' | 'level' | 'points' | 'gear' | 'cargo'> & { gold?: number }) | null
}

/** Il prezzo di una costruzione o di un miglioramento. */
export interface Bill {
	cost: number
	materials: { good: GoodId; need: number; have: number }[]
	/** I materiali ci sono tutti. */
	ready: boolean
}

/** Cosa è successo a gioco chiuso. */
export interface AwayReport {
	seconds: number
	sold: number
}

/** Quanto resta indietro chi segue una nave. */
const ESCORT_GAP = 13

/** Raggio della virata più larga che passa ancora per un punto: più veloce di così gli si gira attorno per sempre. */
function turningRoom(ship: Ship, to: Point) {
	const turn = Math.min(Math.PI / 2, Math.abs(angleDelta(ship.heading, headingTo(ship, to))))
	return (distance(ship, to) / (2 * Math.max(0.05, Math.sin(turn)))) * 0.85
}

/**
 * Le regole del gioco, senza grafica né browser. Avanza con `step` e segnala
 * ciò che è successo in `world.events`, che la grafica legge e svuota.
 */
export class Game {
	readonly world: World
	readonly navigator = new Navigator()
	readonly fleet: Fleet
	readonly squadron: Squadron
	readonly lairs: Lairs
	private readonly assaults: Assaults
	readonly sieges: Sieges
	readonly yard: Yard
	readonly factions: Factions
	readonly vision: Vision

	constructor(seed = 1, saved?: SavedGame) {
		this.map = saved?.map ?? seed
		this.world = {
			time: saved?.time ?? 0,
			seed,
			nextId: 1,
			bounds: boundsOf(1),
			seas: [],
			islands: [],
			ports: [],
			ships: [],
			shots: [],
			barrels: [],
			routes: [],
			lairs: [],
			playerId: 0,
			tally: { ...NO_TALLY, ...saved?.tally },
			respawns: [],
			playerRespawn: null,
			siege: null,
			events: [],
		}
		const seas = saved && (saved.seas ?? [{ number: 1, map: this.map, generated: false, beaten: false, lairs: [] }])
		const beaten = (number: number) => !!seas?.find(s => s.number === number)?.beaten
		let open = 1
		while (beaten(open)) open++
		this.found(seasShown(open), open, seas)
		for (const { id, craft, ...old } of saved?.ports ?? []) {
			const port = this.world.ports.find(p => p.id === id)
			// `owner` manca nelle partite di prima degli assalti: allora era sempre il giocatore.
			if (port) Object.assign(port, { owner: 'player' }, old, { chest: Math.min(port.chestSize, old.chest), stock: { ...old.stock }, levels: { ...port.levels, ...old.levels }, garrison: { ...port.garrison, ...old.garrison } })
			const step = port?.crafts.find(c => c.to === craft)
			if (port && step) learn(port, step)
		}
		this.gradeGoods()
		this.vision = new Vision(this.world.bounds)
		for (const { number, explored } of seas ?? []) if (explored) this.vision.fill(explored, SEA_CELLS, boundsOf(number, number))
		this.lairs = new Lairs({
			world: this.world,
			random: () => this.random(),
			spawn: spawn => this.addShip('enemy', spawn),
			ship: id => this.ship(id),
			isSafe: p => this.isSafe(p) || this.ignored(p),
			provoke: (ship, targetId) => this.provoke(ship, targetId),
		})
		this.assaults = new Assaults({
			ship: id => this.ship(id),
			hurt: (target, blow) => this.damage(target, blow),
			miss: at => this.world.events.push({ type: 'splash', at }),
			spit: (beast, target, delay) => this.launch(beast, target, 'venom', delay),
			isSafe: ship => this.inSafeWater(ship),
			now: () => this.world.tally.seconds,
			reaches: (beast, target) => distance(beast, target) <= statsFor(beast).range && this.bears(beast, target),
			random: () => this.random(),
			started: beast => this.world.events.push({ type: 'assault', shipId: beast.id, style: CATEGORIES[beast.category].beast!.style, at: { x: beast.x, z: beast.z } }),
		})
		this.squadron = new Squadron({
			world: this.world,
			nearestSea: (p, mate) => this.navigator.nearestTo(p, mate),
			travel: (ship, to) => (ship.path = this.navigator.find(ship, to)),
			offDock: (port, side, forward) => this.offDock(port, side, forward),
			isSafe: p => this.isSafe(p),
			attack: (ship, targetId) => Object.assign(ship, { targetId, chasing: true, repathLeft: 0 }),
		})
		this.fleet = new Fleet({
			world: this.world,
			navigator: this.navigator,
			safe: p => this.isSafe(p),
			earn: gold => {
				const captain = this.player ?? this.fallen
				if (captain) captain.gold += gold
			},
			escorts: route => this.squadron.mates({ kind: 'escort', id: route.id }).length,
			dash: ship => this.startDash(ship),
		})
		const home = this.homePort()
		const player = this.addShip('player', {
			category: 'flagship',
			level: 1,
			home: approachTo(home, { level: 1, category: 'flagship' }, openSide(this.world.islands, home)),
			roam: 0,
		})
		player.heading = home.dockHeading
		if (saved) {
			const { player: old } = saved
			Object.assign(player, old, this.navigator.nearestSea(old))
			player.hp = Math.max(1, Math.min(statsFor(player).maxHp, old.hp))
			const berth = this.world.ports.find(p => p.id === old.dockPort)
			player.docked = !!berth
			if (berth) Object.assign(player, berthAt(this.world.islands, berth, player), { heading: berth.dockHeading })
		}
		this.world.playerId = player.id
		this.wasSafe = this.inSafeWater(player)
		for (const { ship, ...route } of saved?.routes ?? []) {
			const trader = ship && this.addTrader(ship.level, ship)
			// I punti di un mercantile dipendono solo dal suo livello.
			if (trader) Object.assign(trader, ship, { points: trader.points, hp: Math.min(ship.hp, trader.hp) }, this.navigator.nearestSea(ship))
			this.world.routes.push({
				renew: false,
				losses: 0,
				level: ship?.level ?? 1,
				...route,
				id: this.world.nextId++,
				shipId: trader?.id ?? 0,
				waiting: null,
				fleeing: false,
			})
		}
		for (const { post, category, ...ship } of saved?.fleet ?? []) {
			const route = this.world.routes[post.id]
			const warship = this.addWarship(category, ship)
			Object.assign(warship, ship, { hp: Math.min(ship.hp, warship.hp) }, this.navigator.nearestSea(ship))
			if (post.kind === 'follow' && distance(warship, player) > LEFT_BEHIND) {
				const place = this.squadron.ships.length
				Object.assign(warship, this.offDock(this.nearestPort(player), 16 * (place % 2 ? 1 : -1), 16 + 10 * place))
			}
			warship.post = post.kind !== 'escort' ? post : route ? { kind: 'escort', id: route.id } : null
		}
		this.yard = new Yard({
			world: this.world,
			squadron: this.squadron,
			captain: () => this.player ?? this.fallen,
			traders: () => [this.traders, this.fleetLimit],
			warships: () => [this.squadron.ships.length, this.warshipLimit],
			launch: (category, level, port) => {
				const at = { ...this.offDock(port, 14, 14), level }
				return category === 'cargo' ? this.addTrader(level, at) : this.addWarship(category, at)
			},
		})
		this.sieges = new Sieges({
			world: this.world,
			random: () => this.random(),
			now: () => Date.now(),
			spawn: (owner, spawn) => this.addShip(owner, spawn),
			towerSpots: port => this.towerSpots(port),
			nearestSea: (p, mate) => this.navigator.nearestTo(p, mate),
			travel: (ship, to) => (ship.path = this.navigator.find(ship, to)),
			provoke: (ship, targetId) => this.provoke(ship, targetId),
			seen: p => this.vision.sees(p),
			ignored: ship => this.ignored(ship),
			fall: port => this.losePort(port),
		})
		this.factions = new Factions({
			world: this.world,
			navigator: this.navigator,
			random: () => this.random(),
			spawn: spawn => this.addShip('enemy', spawn),
			provoke: (ship, targetId) => this.provoke(ship, targetId),
			open: p =>
				this.world.seas[seaAt(p) - 1]?.open &&
				this.navigator.wallAt(p) > 50 &&
				shoreDistance(this.world.islands, p) > 32 &&
				this.world.lairs.every(l => distance(l, p) > l.r + 30) &&
				this.world.ports.every(port => distance(port.dock, p) > port.safeRadius + 45),
			seen: p => this.vision.sees(p),
			busy: () => this.inBattle || !!this.player?.docked,
		})
		if (saved && !saved.armed) this.issue()
		for (const shore of this.shores) if (shore.sea.open) this.populate(shore, saved?.guards)
		this.vision.look(this.eyes(), this.landfalls())
		for (const { number, owed } of seas ?? []) if (owed) this.away(owed, number)
	}

	/** Il numero da cui nasce tutto il mondo. */
	readonly map: number
	/** Ciò che c'è in ogni mare, anche in quelli ancora chiusi: quelli si vedono soltanto. */
	readonly shores: Founding[] = []

	/** Fa nascere i mari fino a `count`. Quelli oltre `open` si vedono da lontano, ma i varchi sono chiusi. */
	private found(count: number, open: number, saved?: SavedSea[]) {
		for (let number = this.shores.length + 1; number <= count; number++) {
			const shore = foundSea(number, this.map, number <= open, saved?.find(s => s.number === number))
			for (const port of shore.ports) port.truceUntil = truceFrom(Date.now())
			this.shores.push(shore)
			this.world.seas.push(shore.sea)
			if (shore.sea.open) this.reveal(shore)
		}
		this.world.bounds = boundsOf(this.shores.length)
	}

	/** Isole e porti di un mare aperto entrano nel gioco. */
	private reveal({ sea, islands, ports }: Founding) {
		this.world.islands.push(...islands)
		this.world.ports.push(...ports)
		this.navigator.open(sea.number, [...islands, ...ports.map(pierLand)])
	}

	/** Porta in un mare aperto i suoi nemici e i suoi mostri. */
	private populate({ sea, ports, dwellers }: Founding, guards?: SavedGuard[]) {
		const { lairs, spawns } = dwellers()
		this.world.lairs.push(...lairs)
		this.fleet.learn(spawns, lairs)
		for (const spawn of spawns) this.addShip('enemy', spawn)
		for (const port of ports) if (port.owner === 'enemy') this.placeGuards(port, guards)
		this.summonBoss(sea.number)
	}

	/** Apre i varchi di un mare: di là c'è un porto amico da cui cominciare, e tutti i nemici che aspettavano. */
	private openSea(number: number) {
		const { world } = this
		this.found(seasShown(number), 0)
		const shore = this.shores[number - 1]
		if (shore.sea.open) return
		shore.sea.open = true
		shore.ports[0].owner = 'player'
		this.reveal(shore)
		this.gradeGoods()
		this.vision.stretch(world.bounds)
		this.populate(shore)
		world.events.push({ type: 'opened', sea: number })
	}

	/** L'ammiraglio che comanda il mare in cui sta un punto, se si è fatto vedere. */
	bossNear(p: Point): Ship | undefined {
		return this.ship(seaIn(this.world, p).bossId)
	}

	/** Con quasi tutti i porti di un mare in mano al giocatore arriva l'ammiraglio, nell'angolo più lontano. */
	private summonBoss(number: number) {
		const { world } = this
		const sea = world.seas[number - 1]
		const ports = world.ports.filter(p => p.sea === number)
		if (sea.beaten || sea.bossId !== null || ports.filter(p => p.owner === 'player').length < BOSS_PORTS) return
		const { x, z, width } = boundsOf(number, number)
		// Lontano anche dalle mura.
		const rim = 130
		const side = width - rim * 2
		const start = ports[0].dock
		let home: Point = { x: x + rim + side, z: z + rim + side }
		let farthest = 0
		for (let i = 0; i < 20; i++)
			for (let j = 0; j < 20; j++) {
				const at = { x: x + rim + (i * side) / 19, z: z + rim + (j * side) / 19 }
				const far = distance(at, start)
				if (far <= farthest || shoreDistance(world.islands, at) < 45) continue
				if (world.lairs.some(l => distance(l, at) < l.r + 45) || ports.some(p => distance(p.dock, at) < 110)) continue
				if (world.ships.some(s => s.owner === 'enemy' && distance(s.home, at) < 60)) continue
				home = at
				farthest = far
			}
		const level = sea.rise + BOSS_LEVEL
		const boss = this.addShip('enemy', { category: 'boss', level, home, roam: 22, fierce: true })
		boss.gold = 400 + level * 60
		sea.bossId = boss.id
		for (const [i, category] of (['ward', 'bomb'] as const).entries())
			this.addShip('enemy', { category, level: level - 3, home: { x: home.x + (i ? 18 : -18), z: home.z + 10 }, roam: 22, fierce: true })
		world.events.push({ type: 'boss', sea: number })
	}

	/** Chi guarda il mare per il giocatore: porti, mercantili e la sua nave. */
	private eyes() {
		const eyes: Circle[] = []
		for (const { owner, dock, vision } of this.world.ports) if (owner === 'player') eyes.push({ ...dock, r: vision })
		// Con tutti i porti di un'isola si vede anche il mare tutto intorno.
		for (const { id, center, radius } of this.world.islands)
			if (this.world.ports.every(p => p.islandId !== id || p.owner === 'player')) eyes.push({ ...center, r: radius + ISLAND_VIEW })
		for (const ship of this.world.ships)
			if (ship.owner === 'player' && ship.category !== 'tower') eyes.push({ x: ship.x, z: ship.z, r: visionOf(ship) })
		return eyes
	}

	/** Le isole a cui una nave propria è arrivata vicino: la nebbia se ne va per sempre, con la costa intorno. */
	private landfalls(): Circle[] {
		const fleet = this.world.ships.filter(s => s.owner === 'player' && s.category !== 'tower')
		return this.world.islands
			.filter(({ center, radius }) => fleet.some(ship => distance(ship, center) < radius + LANDFALL))
			.map(({ center, radius }) => ({ ...center, r: radius + LANDFALL }))
	}

	/** Vero se il giocatore e un nemico ingaggiato, da lui o contro di lui, sono a tiro almeno in un senso. */
	get inBattle() {
		const { player } = this
		if (!player || this.isSafe(player)) return false
		const { range } = statsFor(player)
		const sight = visionOf(player)
		return this.world.ships.some(s => {
			if (s.owner !== 'enemy') return false
			const d = distance(s, player)
			const reach = statsFor(s).range
			if (d <= Math.max(range, reach)) return s.id === player.targetId || s.targetId === player.id
			// L'ho scelto e lo vedo, oppure mi ha preso di mira lui e sono dove può arrivare.
			return d <= sight && ((s.id === player.targetId && player.chasing) || (s.targetId === player.id && distance(player, s.home) <= s.roam + reach))
		})
	}

	/** Le navi nemiche fuori vista restano nella nebbia, tranne quelle con cui si sta combattendo. */
	sees(ship: Ship) {
		const { player } = this
		return (
			ship.owner === 'player' ||
			(!!player && (player.targetId === ship.id || ship.targetId === player.id)) ||
			this.vision.sees(ship)
		)
	}

	/** Nave propria che il giocatore sta seguendo. */
	escorting: number | null = null

	get player(): Ship | undefined {
		return this.ship(this.world.playerId)
	}

	ship(id: number | null): Ship | undefined {
		return id === null ? undefined : this.world.ships.find(s => s.id === id)
	}

	/**
	 * Dove si trova adesso una nave nemica: il punto esatto (raggio 0) se qualcuno la vede,
	 * altrimenti una zona di mare che la contiene di sicuro, senza dire in che punto.
	 */
	whereabouts(ship: Ship): Circle {
		// Le torri non si muovono: di un porto già visto si sa dove sono.
		if (this.sees(ship) || (ship.category === 'tower' && this.vision.knows(ship))) return { x: ship.x, z: ship.z, r: 0 }
		const lair = this.world.lairs.find(l => l.shipId === ship.id)
		return lair && distance(lair, ship) < lair.r ? { x: lair.x, z: lair.z, r: lair.r } : hidingArea(ship)
	}

	/** Chi si va a cercare: una nave, oppure chi abita un covo. */
	quarry: (({ shipId: number } | { lairId: number }) & {
		/** Ci si ferma appena lo si intravede, senza attaccare. */
		calm?: true
		/** La zona è stata raggiunta senza vederlo: si va dritti da lui. */
		closing?: true
	}) | null = null
	/** Dove porta la rotta di chi sta cercando qualcuno. */
	private bound: Point = { x: 0, z: 0 }

	/** Raggiunge un nemico cercato sulla mappa, anche se intanto si sposta, e lo attacca appena lo vede. Con `calm` si ferma dove lo intravede. */
	hunt(prey: { shipId: number } | { lairId: number }, calm = false) {
		const { player } = this
		if (!player) return false
		this.disengage()
		this.escorting = null
		player.dockPort = null
		player.docked = false
		player.path = []
		player.repathLeft = 0
		this.quarry = { ...('lairId' in prey ? { lairId: prey.lairId } : { shipId: prey.shipId }), ...(calm && { calm }) }
		this.bound = { x: Infinity, z: Infinity }
		this.seek(0)
		return true
	}

	private seek(dt: number) {
		const { quarry, player } = this
		if (!quarry) return
		const lair = 'lairId' in quarry ? this.world.lairs.find(l => l.id === quarry.lairId) : null
		const prey = this.ship('lairId' in quarry ? (lair?.shipId ?? null) : quarry.shipId)
		if (!player) {
			this.quarry = null
			return
		}
		// Un covo vuoto si aspetta, una nave affondata no.
		if (!prey && !lair) {
			this.disengage()
			this.world.events.push({ type: 'vanished' })
			return
		}
		if (prey && this.vision.sees(prey) && (!quarry.calm || distance(player, prey) <= visionOf(player) * GLIMPSE)) {
			if (quarry.calm) this.disengage()
			else this.attack(prey.id)
			this.world.events.push({ type: 'spotted', shipId: prey.id, calm: !!quarry.calm })
			return
		}
		player.repathLeft -= dt
		if (player.repathLeft > 0) return
		player.repathLeft = 0.5
		const place = prey ? this.whereabouts(prey) : { ...lair!, r: 0 }
		// Dal centro della zona di solito lo si vede. Se un'isola non lascia arrivare fin lì, si va da lui.
		if (place.r && !player.path.length && distance(this.bound, place) < 1) quarry.closing = true
		const goal = quarry.closing && prey ? prey : place
		if (distance(this.bound, goal) < (goal === place && place.r ? 1 : 4)) return
		this.bound = { x: goal.x, z: goal.z }
		player.path = this.course(player, goal)
	}

	// --- Comandi del giocatore ---

	/** Va in un punto. Un attacco in corso continua finché il bersaglio resta a tiro. */
	sailTo(to: Point) {
		const player = this.player
		if (!player) return
		this.escorting = null
		this.quarry = null
		player.chasing = false
		player.dockPort = null
		player.docked = false
		player.path = this.course(player, to)
	}

	/** La rotta di una nave: se è ormeggiata esce prima dritta, senza girarsi contro il pontile. */
	private course(ship: Ship, to: Point) {
		const port = this.world.ports.find(p => besidePier(p, ship))
		// Le torri si aggirano, e una meta troppo vicina a una torre si sposta: altrimenti la nave le girerebbe attorno.
		const room = radiusOf(ship) + PASSING + 0.5
		const towers = this.world.ships.filter(s => s.category === 'tower').map(({ x, z, ...tower }) => ({ x, z, r: radiusOf(tower) + room }))
		if (!port) {
			const near = towers.find(t => distance(t, ship) < t.r)
			const exit = near && this.wayRound(ship, near, to)
			return exit ? [exit, ...this.navigator.find(exit, to, towers)] : this.navigator.find(ship, to, towers)
		}
		const out = approachTo(port, ship, fromPier(port, ship).side || openSide(this.world.islands, port))
		return [out, ...this.navigator.find(out, to, towers)]
	}

	/** Da dove uscire quando si è stretti tra una torre e la costa: il punto più comodo attorno alla torre. */
	private wayRound(ship: Ship, rock: Rock, to: Point) {
		const length = (p: Point) => distance(ship, p) + distance(p, to)
		return Array.from({ length: 16 }, (_, i) => (i * Math.PI) / 8)
			.map(a => ({ x: rock.x + Math.sin(a) * (rock.r + 1), z: rock.z + Math.cos(a) * (rock.r + 1) }))
			.filter(p => distance(ship, p) < rock.r && distance(this.navigator.nearestSea(p), p) < 0.1)
			.sort((a, b) => length(a) - length(b))[0]
	}

	/** Naviga in scia a una propria nave finché non riceve un altro ordine. */
	escort(shipId: number | null) {
		const { player } = this
		const lead = this.ship(shipId)
		if (!player) return
		if (this.escorting !== null) player.path = []
		this.escorting = null
		if (!lead || lead === player || lead.owner !== 'player' || lead.category === 'tower') return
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
		player.path = close ? [] : this.course(player, behind)
	}

	/** Il proprio porto a cui si attracca toccando il mare in quel punto. Sotto assalto lì si combatte. */
	berthNear(p: Point): Port | undefined {
		const { ports, siege } = this.world
		return ports.find(port => port.owner === 'player' && !(siege?.arrived && siege.portId === port.id) && distance(port.dock, p) <= DOCKING)
	}

	dockAt(portId: number) {
		const port = this.world.ports.find(i => i.id === portId)
		const player = this.player
		if (!port || !player) return
		// Già ormeggiati qui: non serve uscire e rientrare.
		if (player.docked && player.dockPort === portId) return
		this.sailTo(approachTo(port, player, openSide(this.world.islands, port)))
		player.dockPort = portId
	}

	attack(targetId: number) {
		const player = this.player
		if (!player || this.ship(targetId)?.owner !== 'enemy') return
		this.escorting = null
		this.quarry = null
		player.targetId = targetId
		player.chasing = true
		player.dockPort = null
		player.docked = false
		player.repathLeft = 0
	}

	disengage() {
		const player = this.player
		if (!player) return
		if (this.quarry) player.path = []
		this.quarry = null
		player.targetId = null
		if (player.chasing) player.path = []
		player.chasing = false
	}

	/** Difensori ancora in piedi. */
	guardsOf(portId: number) {
		return this.world.ships.filter(s => s.guards === portId)
	}

	/** Il porto amico più vicino. */
	/** Il porto proprio più vicino. Quello da evitare vale solo se non ce n'è un altro. */
	nearestPort(from: Point | null = this.player ?? this.fallen, avoid?: number): Port {
		const all = this.world.ports.filter(i => i.owner === 'player')
		const quiet = all.filter(i => i.id !== avoid)
		const own = quiet.length ? quiet : all
		if (!from) return own[0]
		return own.reduce((a, b) => (distance(b.dock, from) < distance(a.dock, from) ? b : a))
	}

	/** Il porto nemico rimasto senza difensori in cui si trova il giocatore: basta un tocco per prenderlo. */
	get prize(): Port | undefined {
		const { player } = this
		return player && this.world.ports.find(port => this.isPrize(port) && distance(player, port.dock) <= port.safeRadius)
	}

	isPrize(port: Port) {
		return port.owner === 'enemy' && !this.guardsOf(port.id).length
	}

	/** Secondi alla meta del giocatore con l'andatura di adesso, 0 se non ne ha una. */
	get arrival() {
		const { player } = this
		if (!player?.path.length) return 0
		let length = 0
		let at: Point = player
		for (const next of player.path) {
			length += distance(at, next)
			at = next
		}
		return length / statsFor(player).speed
	}

	/** I porti del giocatore dal più vicino, con la strada da fare e il tempo che serve. */
	harbours() {
		const ship = this.player ?? this.fallen
		if (!ship) return []
		const { speed } = statsFor(ship)
		return this.world.ports
			.filter(p => p.owner === 'player')
			.map(port => {
				let at: Point = ship
				let length = 0
				for (const next of this.navigator.find(ship, port.dock)) {
					length += distance(at, next)
					at = next
				}
				const here = ship.docked && ship.dockPort === port.id
				return { id: port.id, length: here ? 0 : length, seconds: here ? 0 : length / speed }
			})
			.sort((a, b) => a.length - b.length)
	}

	/** `ahead`: secondi già passati a gioco chiuso, quando l'orologio del mondo è fermo. */
	private runPort(port: Port, seconds: number, ahead = 0) {
		port.pace = paceIn(this.world.time + ahead, this.world.seas[port.sea - 1])
		port.chest = Math.min(port.chestSize, port.chest + (port.income * seconds) / 60)
		produce(port, seconds)
		runArms(port, seconds)
	}

	/** Recupera il tempo passato a gioco chiuso, al massimo un giorno. Con `sea` solo in quel mare. */
	away(seconds: number, sea?: number): AwayReport {
		const total = Math.max(0, Math.min(86_400, seconds))
		const before = this.player?.gold ?? 0
		const timers = new Map<Route, number>()
		const dt = 5
		const ports = this.world.ports.filter(p => p.owner === 'player' && (!sea || p.sea === sea))
		const routes = this.world.routes.filter(r => ports.some(p => p.id === r.stops[0].portId))
		for (let t = 0; t + dt <= total; t += dt) {
			for (const port of ports) this.runPort(port, dt, t)
			this.fleet.awayStep(dt, timers, routes)
		}
		for (const port of this.world.ports) port.pace = paceIn(this.world.time, this.world.seas[port.sea - 1])
		this.world.events.length = 0
		return { seconds: total, sold: (this.player?.gold ?? 0) - before }
	}

	// --- Munizioni ---

	/** Da dove una nave o una torre del giocatore prende le palle, in ordine. */
	private magazines(ship: Ship): Goods[] {
		const { post } = ship
		const list = ship.category === 'tower' ? [] : [ship.cargo]
		const base = this.garrisoned(ship)
		if (base) list.push(base.stock)
		// Chi segue o scorta prende dalla stiva di chi accompagna.
		const lead = post && this.squadron.leader(post)
		if (lead && distance(lead, ship) < HANDING) list.push(lead.cargo)
		return list
	}

	/** Il porto che una torre o una nave difende, se è lì. */
	private garrisoned(ship: Ship): Port | undefined {
		const id = ship.category === 'tower' ? ship.guards : ship.post?.kind === 'guard' ? ship.post.id : null
		return id === null ? undefined : this.world.ports.find(p => p.id === id && p.owner === 'player')
	}

	/** Le palle della prossima bordata, null se non ce ne sono più. `store` è null quando non si toglie niente da nessuna parte. */
	private supplyOf(ship: Ship): { kind: AmmoId; store: Goods | null; hull?: true } | null {
		if (ship.id === this.world.playerId && this.trials.supplies) return { kind: ship.prefers ?? 'ball', store: null }
		for (const store of this.magazines(ship)) {
			const kind = pickAmmo(store, ship.prefers)
			if (kind) return { kind, store }
		}
		// Un porto non resta mai indifeso: a terra qualcosa da sparare, anche se debole, si trova sempre.
		if (this.garrisoned(ship)) return { kind: 'scrap', store: null }
		const { maxHp } = statsFor(ship)
		if (ship.stripping && ship.hp - maxHp * HULL_PRICE >= maxHp * HULL_LEAST) return { kind: 'scrap', store: null, hull: true }
		return null
	}

	/** Vero se la nave del giocatore non ha più niente da sparare. */
	get dry() {
		return !!this.player && !this.supplyOf(this.player)
	}

	/** Vero se si possono strappare pezzi di scafo: solo in mare, a palle finite, e finché la nave regge. */
	get canStrip() {
		const { player } = this
		if (!player || ammoIn(player.cargo) || this.inSafeWater(player)) return false
		const { maxHp } = statsFor(player)
		return player.hp - maxHp * HULL_PRICE >= maxHp * HULL_LEAST
	}

	strip(on: boolean) {
		if (!this.player || (on && !this.canStrip)) return false
		this.player.stripping = on
		return true
	}

	/** Trasforma una merce della stiva in palle di fortuna: quella merce è persa. */
	scrap(good: GoodId, units: number) {
		const { player } = this
		const made = SCRAPPED[good]
		if (!player || !made) return 0
		const used = Math.max(0, Math.min(units, Math.floor(player.cargo[good])))
		player.cargo[good] -= used
		player.cargo[made.to] += used * made.many
		return used * made.many
	}

	prefer(kind: AmmoId | undefined) {
		if (this.player) this.player.prefers = kind
	}

	/** Bordate da caricare entrando in un proprio porto. Se si è già in porto si carica subito. */
	setQuota(volleys: number) {
		if (!this.player) return
		this.player.quota = Math.max(0, Math.round(volleys))
		this.refill(this.player, this.port)
	}

	/** Riempie una nave dal magazzino del porto, fino alla sua dotazione. */
	private refill(ship: Ship, port: Port | undefined) {
		if (!port) return 0
		const space = Math.floor((statsFor(ship).hold - cargoUsed(ship.cargo)) / GOODS.ball.size)
		return restock(port.stock, ship.cargo, ballsFor(ship, ship.quota ?? QUOTA), Math.max(0, space))
	}

	private refillLeft = 0
	/** Tiene pronte le navi: ognuna sa con cosa sparerebbe, e quelle della flotta si riforniscono nelle acque dei propri porti. */
	private arm(dt: number) {
		const { player } = this
		if (player?.stripping && (ammoIn(player.cargo) || this.inSafeWater(player))) player.stripping = false
		for (const ship of this.awake) if (ship.owner === 'player' && ship.category !== 'cargo') ship.ammo = this.supplyOf(ship)?.kind
		this.refillLeft -= dt
		if (this.refillLeft > 0) return
		this.refillLeft = 1
		for (const ship of this.squadron.ships) if (ship.post?.kind !== 'guard') this.refill(ship, this.mooredAt(ship))
	}

	/** La scorta per chi ha cominciato quando le palle non finivano mai: a bordo, in porto e nella flotta. */
	private issue() {
		const { ships, ports, playerId } = this.world
		for (const ship of ships) if (ship.id === playerId || (ship.owner === 'player' && isWarship(ship))) ship.cargo.ball = Math.max(ship.cargo.ball, ballsFor(ship, QUOTA))
		for (const port of ports) if (port.owner === 'player') port.stock.ball = Math.max(port.stock.ball, port.goal * 2)
	}

	private updatePorts(dt: number) {
		const { world } = this
		for (const port of world.ports)
			if (port.owner === 'player')
				this.runPort(port, dt)

		// In porto si ritira l'oro intero, gli spiccioli restano in cassa.
		const { port } = this
		if (port && this.player && port.chest >= 5) {
			const gold = Math.floor(port.chest)
			port.chest -= gold
			this.player.gold += gold
			world.events.push({ type: 'collected', gold })
		}
	}

	conquer() {
		const { world } = this
		const player = this.player!
		const port = this.prize
		if (!port) return false
		port.owner = 'player'
		this.gradeGoods()
		port.truceUntil = truceFrom(Date.now())
		// La cassa del nemico è il bottino, si ritira subito.
		const gold = Math.floor(port.chestSize / 2)
		port.chest = 0
		player.gold += gold
		world.respawns = world.respawns.filter(r => r.spawn.guards !== port.id)
		world.events.push({ type: 'conquered', port }, { type: 'collected', gold })
		world.tally.conquered++
		this.summonBoss(port.sea)
		this.gainXp(player, conquestXp(port.defence.level))
		// Chi stava già andando verso il molo ora ci può attraccare.
		const goal = player.path.at(-1)
		if (goal && !player.chasing && this.berthNear(goal) === port) this.dockAt(port.id)
		return true
	}

	/** Il nemico si riprende un porto: magazzino saccheggiato, i livelli restano. */
	private losePort(port: Port) {
		const { world, player } = this
		port.owner = 'enemy'
		port.chest = 0
		port.stock = { ...NO_GOODS }
		port.levels.tower = 0
		port.refit = 0
		this.gradeGoods()
		this.placeGuards(port)
		if (player?.dockPort === port.id) Object.assign(player, { docked: false, dockPort: null })
		// Le rotte saltano il porto perso. Chi resta senza meta aspetta nel porto più vicino.
		for (const route of world.routes) {
			if (!route.stops.some(s => s.portId === port.id)) continue
			const left = route.stops.filter(s => s.portId !== port.id).map(s => ({ ...s, via: [] }))
			const stops = left.filter((s, i) => i === 0 || s.portId !== left[i - 1].portId)
			if (stops.length > 2 && stops[0].portId === stops[stops.length - 1].portId) stops.pop()
			this.setStops(route.id, stops.length ? stops : [{ portId: this.nearestPort().id, deliver: 'auto', load: null, via: [] }])
		}
		for (const ship of this.squadron.mates({ kind: 'guard', id: port.id })) this.squadron.reassign(ship)
		world.events.push({ type: 'lost', portId: port.id })
	}

	/** Un posto davanti al molo: di lato e verso il largo. */
	private offDock(port: Port, side: number, forward: number) {
		const out = { x: Math.sin(port.dockHeading), z: Math.cos(port.dockHeading) }
		return this.navigator.nearestSea({
			x: port.dock.x + out.x * forward + out.z * side,
			z: port.dock.z + out.z * forward - out.x * side,
		})
	}

	private towerSpots(port: Port) {
		return Array.from({ length: port.defence.towers }, (_, i) => this.offDock(port, i % 2 ? -17 : 17, 5))
	}

	private placeGuards(port: Port, known: SavedGuard[] = []) {
		const { level, ships } = port.defence
		const spawns: EnemySpawn[] = [
			...this.towerSpots(port).map(home => ({ category: 'tower' as const, level, home, roam: 0, guards: port.id })),
			...ships.map((category, i) => ({ category, level, home: this.offDock(port, i % 2 ? 14 : -14, 26), roam: 16, guards: port.id })),
		]
		for (const spawn of spawns) {
			const last = known.find(g => g.port === port.id && distance(g, spawn.home) < 1)
			if (last && 'left' in last) {
				this.world.respawns.push({ spawn, left: last.left })
				continue
			}
			const ship = this.addShip('enemy', spawn)
			if (last) ship.hp = Math.max(1, Math.min(ship.hp, last.hp))
		}
	}

	// --- Negozio e crescita ---

	/** Il porto amico in cui il giocatore è attraccato: solo lì si compra. */
	get port() {
		const player = this.player
		if (!player?.docked) return undefined
		return this.world.ports.find(i => i.id === player.dockPort && i.owner === 'player')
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
		this.port.shelf -= Math.max(0, trade.ball)
		return true
	}

	/** Sposta merce tra la nave e il magazzino del porto: positivo carica, negativo scarica. */
	moveGoods(id: GoodId, amount: number) {
		const { player, port } = this
		if (!player || !port) return 0
		const { size } = GOODS[id]
		const space = statsFor(player).hold - cargoUsed(player.cargo)
		const moved =
			amount > 0
				? Math.max(0, Math.min(amount, Math.floor(space / size), Math.floor(port.stock[id])))
				: -Math.max(0, Math.min(-amount, unitsOf(player.cargo, id), Math.max(Math.floor(storeSpace(port) / size), lackingOf(port, id))))
		// Una razione già iniziata torna in magazzino per quello che è.
		const real = moved < 0 ? -Math.min(-moved, player.cargo[id]) : moved
		player.cargo[id] += real
		port.stock[id] -= real
		return moved
	}

	/** La qualità di ogni merce vale in tutti i porti. */
	private gradeGoods() {
		const { ports } = this.world
		const quality = qualities(ports)
		for (const port of ports) port.quality = quality
	}

	/** Quanto lavora il passaggio successivo del porto in cui si è: il resto della materia prima si può spedire. */
	setShare(share: number) {
		if (!this.port) return false
		this.port.share = Math.max(0, Math.min(1, share))
		return true
	}

	/** Tela, oro e gioielli si chiedono solo quando i porti del giocatore sanno farli. */
	private get farGoods() {
		return farGoods(this.world.ports)
	}

	/** Il conto di una costruzione. I materiali si cercano nei magazzini indicati e, se si è in porto, a bordo. */
	private bill(cost: number, materials: Material[], stores: Port[], aboard = !!this.port): Bill {
		const { player } = this
		const list = materials.map(([good, need]) => ({ good, need, have: (player && aboard ? unitsOf(player.cargo, good) : 0) + storedIn(stores, good) }))
		return { cost, materials: list, ready: list.every(m => m.have >= m.need) }
	}

	/** Ciò che si costruisce qui: servono sempre i materiali, e in oro si paga il lavoro. */
	quote(id: RecipeId, owned = 0): Bill {
		const { port } = this
		const full =
			id === 'trader' ? TRADER_PRICE : id === 'ward' || id === 'bomb' ? WARSHIPS[id].price : gearCost(id, owned, port)
		const bill = this.bill(Math.round(full * LABOUR), materialsFor(RECIPES[id], owned + 1, this.farGoods), port ? [port] : [])
		// Il primo mercantile si può comprare: senza, chi non ha assi non saprebbe come farle arrivare.
		return id === 'trader' && !bill.ready && !this.traders ? { cost: full, materials: [], ready: true } : bill
	}

	/** Il prossimo livello di una struttura. Da lontano contano solo i materiali già nel porto. */
	worksQuote(id: WorksId, port: Port): Bill {
		return this.bill(worksGold(id, port), worksMaterials(id, port), [port], this.port === port)
	}

	/** Il prossimo livello di una nave della flotta: i materiali arrivano da tutti i porti del giocatore. */
	shipQuote(ship: Pick<Ship, 'category' | 'level'>): Bill {
		const { gold, materials } = shipBill(ship, this.farGoods)
		return this.bill(gold, materials, this.world.ports.filter(p => p.owner === 'player'))
	}

	/** Paga e consuma i materiali, prima quelli dei magazzini. */
	private settle({ cost, materials, ready }: Bill, stores: Port[], atSea = false) {
		if (!ready || !this.pay(cost, atSea)) return false
		const { cargo } = this.player!
		for (const { good, need } of materials) cargo[good] = Math.max(0, cargo[good] - takeFrom(stores, good, need))
		return true
	}

	private build(id: RecipeId, owned = 0) {
		return !!this.port && this.settle(this.quote(id, owned), [this.port])
	}

	private raiseShip(ship: Ship) {
		return this.settle(this.shipQuote(ship), this.world.ports.filter(p => p.owner === 'player'), true)
	}

	/** Il prezzo per passare a un'altra lavorazione. Finché non se ne è costruita una si sceglie gratis. */
	craftCost(port: Port) {
		return port.levels.step ? Math.round(worksCost('step', port.levels.step) / 2) : 0
	}

	/** Sceglie la seconda lavorazione del porto in cui si è. Il livello resta, ma per un po' non si produce. */
	chooseCraft(good: GoodId) {
		const { port, player } = this
		const step = port?.crafts.find(c => c.to === good)
		if (!port || !player || !step || port.step?.to === good || (GOODS[good].level ?? 1) > player.level) return false
		if (!this.pay(this.craftCost(port))) return false
		learn(port, step)
		if (port.levels.step) port.refit = REFIT
		this.gradeGoods()
		return true
	}

	/** Come un porto del giocatore pensa alle palle: quante tenerne, e con cosa farne di fortuna. Si decide anche da lontano. */
	setArms(portId: number, arms: { goal?: number; workshop?: WorkshopId | null }) {
		const port = this.world.ports.find(p => p.id === portId && p.owner === 'player')
		if (!port) return false
		if (arms.goal !== undefined) port.goal = Math.max(0, Math.round(arms.goal))
		if (arms.workshop !== undefined) port.workshop = arms.workshop
		return true
	}

	upgrade(id: WorksId) {
		const { port } = this
		if (!port || (id === 'step' && !port.step) || worksLevel(id, port) > this.player!.level) return false
		if (!this.settle(this.worksQuote(id, port), [port])) return false
		port.levels[id]++
		this.gradeGoods()
		if (id !== 'tower') return true
		for (const tower of this.sieges.towersOf(port))
			this.changeHull(tower, () => {
				tower.level = port.levels.tower
				tower.points = pointsFor('tower', tower.level)
			})
		this.sieges.raise(port)
		return true
	}

	/** Una nave da trasporto per ogni porto conquistato. */
	get fleetLimit() {
		return this.world.ports.filter(i => i.owner === 'player').length
	}

	get traders() {
		return this.world.routes.filter(r => this.fleet.shipOf(r)).length
	}

	/** Compra un mercantile. Sostituisce una nave persa in rotta, altrimenti aspetta ordini nel porto dove nasce. */
	buyTrader() {
		const { player, port, world } = this
		const orphan = world.routes.find(r => !this.fleet.shipOf(r))
		if (!player || !port?.shipyard || this.fleetLimit < 2) return null
		if (this.traders >= this.fleetLimit || !this.build('trader')) return null
		const ship = this.addTrader(1, port.dock)
		const route: Route = orphan ?? {
			id: world.nextId++,
			shipId: 0,
			stops: [{ portId: port.id, deliver: 'auto', load: null, via: [] }],
			next: 0,
			waiting: null,
			fleeing: false,
			earned: 0,
			renew: false,
			losses: 0,
			level: 1,
		}
		route.shipId = ship.id
		route.waiting = null
		Object.assign(route, { losses: 0, level: 1 })
		if (!orphan) world.routes.push(route)
		Object.assign(ship, this.fleet.berth(port, route))
		return route
	}

	/** Un livello alla volta, ovunque si trovi la nave, e mai oltre il livello del giocatore. */
	upgradeTrader(routeId: number) {
		const route = this.world.routes.find(r => r.id === routeId)
		const ship = route && this.fleet.shipOf(route)
		if (!ship || !this.player || ship.level >= this.player.level) return false
		if (!this.raiseShip(ship)) return false
		this.changeHull(ship, () => {
			ship.level++
			ship.points = pointsFor(ship.category, ship.level)
		})
		route.level = ship.level
		return true
	}

	private addTrader(level: number, home: Point) {
		const ship = this.addShip('player', { category: 'cargo', level, home, roam: 0 })
		ship.cargo = { ...NO_GOODS }
		ship.mood = 50
		return ship
	}

	/** Compra una nave da guerra. Segue il giocatore se c'è posto, altrimenti difende un porto. */
	buyWarship(category: WarshipId) {
		const { port, squadron } = this
		if (!port?.shipyard || squadron.ships.length >= this.warshipLimit || !this.build(category)) return null
		const ship = this.addWarship(category, { ...this.offDock(port, 14, 14), level: 1 })
		if (!squadron.assign(ship, { kind: 'follow', id: 0 }) && !squadron.assign(ship, { kind: 'guard', id: port.id }))
			squadron.reassign(ship)
		return ship
	}

	/** Chi può seguire il giocatore, più due navi per ogni porto. */
	get warshipLimit() {
		return followLimit(this.player?.level ?? 1) + this.fleetLimit * 2
	}

	private addWarship(category: WarshipId, at: Point & { level: number }) {
		const ship = this.addShip('player', { category, level: at.level, home: at, roam: 0 })
		// Si vara armata: poi si rifornisce nei porti.
		ship.cargo = { ...NO_GOODS, ball: ballsFor(ship, OUTFIT) }
		ship.mood = 50
		return ship
	}

	private warship(id: number) {
		return this.squadron.ships.find(s => s.id === id)
	}

	order(shipId: number, post: Post) {
		const ship = this.warship(shipId)
		return !!ship && this.squadron.assign(ship, post)
	}

	/** Come per i mercantili: un livello alla volta, mai oltre quello del giocatore. */
	upgradeWarship(shipId: number) {
		const ship = this.warship(shipId)
		if (!ship || !this.player || ship.level >= this.player.level) return false
		if (!this.raiseShip(ship)) return false
		this.changeHull(ship, () => {
			ship.level++
			ship.points = pointsFor(ship.category, ship.level)
		})
		return true
	}

	/** Vero per un mercantile o una nave da guerra del giocatore, lontana da un combattimento. */
	private idleShip(id: number) {
		const ship = this.ship(id)
		if (!ship || ship.owner !== 'player' || ship.id === this.world.playerId || (ship.category !== 'cargo' && !isWarship(ship))) return undefined
		return ship.targetId === null && !this.world.ships.some(s => s.targetId === ship.id) ? ship : undefined
	}

	/** Toglie una rotta. Chi la scortava va a difendere un porto. */
	dropRoute(routeId: number) {
		const { world, squadron } = this
		const mates = squadron.mates({ kind: 'escort', id: routeId })
		world.routes = world.routes.filter(r => r.id !== routeId)
		for (const ship of mates) squadron.reassign(ship)
	}

	/** Ciò che è a bordo diventa oro del giocatore. */
	private cashIn(ship: Ship, captain: Ship) {
		captain.gold += ship.gold + cargoWorth(ship.cargo)
		Object.assign(ship, { gold: 0, cargo: { ...NO_GOODS } })
	}

	/** Il porto del giocatore in cui una sua nave è ferma: un mercantile al molo, una nave da guerra nelle sue acque. */
	mooredAt(ship: Ship): Port | undefined {
		const { ports, routes } = this.world
		const route = routes.find(r => r.shipId === ship.id)
		if (route) return route.waiting === null ? undefined : ports.find(p => p.id === route.stops[route.next].portId)
		return ports.find(p => p.owner === 'player' && distance(p.dock, ship) <= p.safeRadius)
	}

	/** Toglie un mercantile dalla sua rotta: va ad aspettare ordini nel porto più vicino. */
	retire(routeId: number) {
		const route = this.world.routes.find(r => r.id === routeId)
		const ship = route && this.fleet.shipOf(route)
		if (!ship) return null
		const port = this.mooredAt(ship) ?? this.nearestPort(ship)
		for (const mate of this.squadron.mates({ kind: 'escort', id: routeId })) this.squadron.reassign(mate)
		// Senza rotta il cantiere non deve rimpiazzarlo.
		Object.assign(route, { renew: false, next: 0 })
		this.setStops(routeId, [{ portId: port.id, deliver: 'auto', load: null, via: [] }])
		return port
	}

	/** Manda un mercantile nel porto più vicino, dove si vende appena attracca. */
	putOnSale(routeId: number) {
		const port = this.retire(routeId)
		if (port) this.world.routes.find(r => r.id === routeId)!.selling = true
		return port
	}

	/** Le navi in vendita che hanno attraccato. */
	private sellArrived() {
		for (const route of this.world.routes.filter(r => r.selling)) {
			if (!this.fleet.shipOf(route)) this.dropRoute(route.id)
			else if (route.waiting !== null) this.sellShip(route.shipId)
		}
	}

	/** Vende una nave ferma in un porto, con ciò che porta, e con lei la sua rotta. */
	sellShip(shipId: number) {
		const { player, world } = this
		const ship = this.idleShip(shipId)
		const port = ship && this.mooredAt(ship)
		if (!ship || !port || !player) return false
		const before = player.gold
		this.cashIn(ship, player)
		player.gold += shipWorth(ship.category as 'cargo' | WarshipId, ship.level)
		world.events.push({ type: 'shipSold', gold: player.gold - before, portId: port.id })
		const route = world.routes.find(r => r.shipId === shipId)
		if (this.escorting === shipId) this.escort(null)
		world.ships = world.ships.filter(s => s !== ship)
		if (route) this.dropRoute(route.id)
		return true
	}

	/** Perché una nave non può cambiare tipo, null se può. */
	refitProblem(shipId: number, category: 'cargo' | WarshipId): 'busy' | 'full' | 'gold' | null {
		const ship = this.idleShip(shipId)
		if (!ship || !this.player || ship.category === category) return 'busy'
		if (category === 'cargo' && this.traders >= this.fleetLimit) return 'full'
		if (ship.category === 'cargo' && this.squadron.ships.length >= this.warshipLimit) return 'full'
		return this.player.gold < refitCost(category, ship.level) ? 'gold' : null
	}

	/** Trasforma una nave in un altro tipo, allo stesso livello. Un mercantile lascia la sua rotta. */
	refit(shipId: number, category: 'cargo' | WarshipId) {
		if (this.refitProblem(shipId, category)) return false
		const { world, squadron } = this
		const ship = this.ship(shipId)!
		const player = this.player!
		player.gold -= refitCost(category, ship.level)
		const share = ship.hp / statsFor(ship).maxHp
		this.cashIn(ship, player)
		const route = world.routes.find(r => r.shipId === shipId)
		if (this.escorting === shipId) this.escort(null)
		const wasWarship = isWarship(ship)
		Object.assign(ship, { category, points: pointsFor(category, ship.level), path: [], targetId: null, chasing: false })
		ship.hp = Math.max(1, statsFor(ship).maxHp * share)
		if (category === 'cargo') {
			ship.post = null
			const port = this.nearestPort(ship)
			world.routes.push({
				id: world.nextId++, shipId, next: 0, waiting: null, fleeing: false, earned: 0, renew: false, losses: 0, level: ship.level,
				stops: [{ portId: port.id, deliver: 'auto', load: null, via: [] }],
			})
		} else if (!wasWarship) {
			if (route) this.dropRoute(route.id)
			if (!squadron.assign(ship, { kind: 'follow', id: 0 })) squadron.reassign(ship)
		}
		return true
	}

	/** Lo scatto del giocatore. */
	dash() {
		return !!this.player && this.startDash(this.player)
	}

	private startDash(ship: Ship) {
		if (!knowsHow(ship, 'dash') || ship.dash > 0) return false
		ship.dash = DASH.rest
		this.world.events.push({ type: 'dash', shipId: ship.id })
		return true
	}

	/** Cambia le tappe di una rotta. La nave riparte dal punto più vicino. Con una tappa sola va lì e si ferma. */
	setStops(routeId: number, stops: Stop[]) {
		const route = this.world.routes.find(r => r.id === routeId)
		const own = (id: number) => this.world.ports.some(i => i.id === id && i.owner === 'player')
		if (!route || !stops.length || !stops.every(s => own(s.portId))) return false
		if (stops.length > 1 && stops.some((s, i) => s.portId === stops[(i + 1) % stops.length].portId)) return false
		route.stops = stops
		// Con una rotta nuova la nave non è più in vendita.
		if (stops.length > 1) route.selling = false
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
		if (!this.build(id, player.gear[id])) return false
		this.changeHull(player, () => player.gear[id]++)
		return true
	}

	/** Oro per punto vita dove si trova la nave: in un porto amico il suo prezzo, altrove quello di mare. */
	get repairPrice() {
		if (this.port) return pricesAt(this.port).repair
		const from = this.player ?? this.fallen
		const own = this.world.ports.filter(i => i.owner === 'player')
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
			if (extra > 0) player.cargo[id] = Math.max(0, Math.ceil(player.cargo[id]) - Math.ceil(extra / GOODS[id].size))
		}
		const space = Math.floor((statsFor(player).hold - cargoUsed(player.cargo)) / GOODS.ball.size)
		player.cargo.ball += Math.max(0, Math.min(space, ballsFor(player, QUOTA) - ammoIn(player.cargo)))
		return true
	}

	/** Per le prove: aiuti che valgono finché restano accesi. */
	private trials: Trials = { heal: false, hold: false, supplies: false, clock: false }
	setTrials(trials: Trials) {
		this.trials = trials
		// Spegnendo la stiva infinita il carico in più resta a bordo: si può solo alleggerire.
		if (this.player) this.player.boundless = trials.hold
	}

	/** Per le prove: sposta il sole. Mostri e luci seguono da soli. */
	setHour(hour: number) {
		this.world.time = atHour(this.world.time, hour)
	}

	/** Per le prove: chiama un mostro nel covo in cui si trova il giocatore. */
	call(category: BeastId) {
		const lair = this.player && this.lairs.around(this.player)
		if (!lair) return false
		this.lairs.call(lair, category)
		return true
	}

	/** Per le prove: porta subito il giocatore, con chi lo segue, nel mare libero più vicino a un punto. */
	teleport(to: Point) {
		const { player } = this
		if (!player) return false
		const party = [player, ...this.world.ships.filter(s => s.post?.kind === 'follow')]
		this.escorting = null
		this.quarry = null
		const placed: Ship[] = []
		for (const ship of party) {
			const others = [...this.world.ships.filter(s => !party.includes(s)), ...placed]
			const free = (p: Point) => others.every(o => distance(o, p) > radiusOf(o) + radiusOf(ship) + 1)
			// Si cerca attorno, sempre più largo, finché c'è posto.
			let at = this.navigator.nearestSea(to)
			for (let i = 1; !free(at) && i < 200; i++)
				at = this.navigator.nearestSea({ x: to.x + Math.sin(i * 2.4) * Math.sqrt(i) * 4, z: to.z + Math.cos(i * 2.4) * Math.sqrt(i) * 4 })
			Object.assign(ship, at, { path: [], speed: 0, targetId: null, chasing: false, dockPort: null, docked: false })
			placed.push(ship)
		}
		for (const ship of this.world.ships) if (ship.targetId === player.id && distance(ship, player) > statsFor(ship).range * 2) Object.assign(ship, { targetId: null, chasing: false })
		return true
	}

	/** Per le prove: il nemico si riprende subito un porto. Quello di partenza non si può perdere. */
	surrender(portId: number) {
		const port = this.world.ports.find(p => p.id === portId)
		if (!port || port.owner !== 'player' || this.sieges.isHome(port)) return false
		if (this.world.siege?.portId === portId) this.world.siege = null
		this.sieges.raze(port)
		this.losePort(port)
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
		const { siege } = this.world
		// Sotto assalto il porto non è più un rifugio.
		const taken = siege?.arrived ? siege.portId : null
		return this.world.ports.some(i => i.owner === 'player' && i.id !== taken && distance(i.dock, p) < i.safeRadius)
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
		for (const id of this.trials.supplies ? [] : SUPPLY_IDS) {
			const { cargo } = player
			const left = () => (id === 'food' ? foodOf(cargo) : cargo[id])
			const had = left()
			const need = (supplyUse(player.level, id) * dt) / 60
			if (id === 'food') eat(cargo, need)
			else cargo[id] = Math.max(0, had - need)
			if (had > 0 && left() < 1e-9 && !(id === 'rum' && cargo.ration > 0)) this.world.events.push({ type: 'ranOut', supply: id })
		}
		drift(moodGoal(player.cargo), MOOD_AT_SEA)
	}

	// --- Avanzamento ---

	step(dt: number) {
		const { world } = this
		if (!this.trials.clock) world.time += dt
		this.help(dt)
		this.shelter = Math.max(0, this.shelter - dt)
		if (!this.shelter) this.unnoticed = false
		world.tally.seconds += dt
		this.fleet.step(dt)
		this.sellArrived()
		this.lairs.step(dt)
		this.sieges.step(dt)
		this.factions.step(dt)
		this.squadron.step(dt)
		this.yard.step(dt)
		this.followLead(dt)
		this.seek(dt)
		this.rollCall(dt)
		this.arm(dt)
		for (const ship of this.awake) {
			if (ship.category === 'tower') this.watch(ship)
			else {
				if (isBeast(ship.category)) this.lairs.guide(ship, dt)
				else if (ship.raids !== null && ship.targetId === null) this.sieges.guide(ship)
				else if (ship.owner === 'enemy') this.think(ship, dt)
				this.pursue(ship, dt)
				this.move(ship, dt)
			}
			ship.dash = Math.max(0, ship.dash - dt)
			this.shoot(ship, dt)
		}
		this.separate(dt)
		this.feedCrew(dt)
		this.updatePorts(dt)
		this.updateShots(dt)
		this.updateBarrels(dt)
		this.updateRespawns(dt)
		this.vision.step(dt, () => this.eyes(), () => this.landfalls())
	}

	/** Navi lontane da tutto ciò che è del giocatore: non si muovono, così un mondo di tanti mari pesa come uno solo. I mercantili invece viaggiano sempre. */
	private readonly asleep = new Set<number>()
	private rollLeft = 0
	private awake: Ship[] = []

	private rollCall(dt: number) {
		const { ships, ports } = this.world
		this.rollLeft -= dt
		if (this.rollLeft <= 0) {
			this.rollLeft = ROLL_CALL
			this.asleep.clear()
			const roams = (s: Ship) => s.raids !== null || s.brawler || s.targetId !== null || (s.owner === 'player' ? s.category !== 'tower' : s.category === 'cargo')
			const near = ships.filter(roams).map(({ x, z, owner, category }) => ({ x, z, r: owner === 'enemy' && category === 'cargo' ? PASSER_WAKING : WAKING }))
			for (const { owner, dock } of ports) if (owner === 'player') near.push({ ...dock, r: HARBOUR_WAKING })
			for (const ship of ships) if (!roams(ship) && !near.some(c => distance(c, ship) < c.r)) this.asleep.add(ship.id)
		}
		this.awake = this.asleep.size ? ships.filter(s => !this.asleep.has(s.id)) : ships
	}

	private help(dt: number) {
		const { player, trials } = this
		if (!player) return
		player.boundless = trials.hold
		if (!trials.heal) return
		const { maxHp } = statsFor(player)
		player.hp = Math.min(maxHp, player.hp + maxHp * dt)
	}

	private random() {
		return nextRandom(this.world)
	}

	private homePort() {
		return this.world.ports.find(i => i.owner === 'player') ?? this.world.ports[0]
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
			dockPort: null,
			docked: false,
			home: spawn.home,
			roam: spawn.roam,
			guards: spawn.guards ?? null,
			raids: null,
			post: null,
			dash: 0,
			baseLevel,
			fierce: spawn.fierce ?? false,
			faction: owner === 'enemy' && !spawn.guards && isWarring(spawn.category) && spawn.level - seaIn(this.world, spawn.home).rise >= FLAG_LEVEL ? (this.world.nextId % 2 ? 'navy' : 'bucs') : null,
			brawler: false,
			aggro: 0,
			wait: this.random() * 3,
			gold: owner === 'enemy' ? 20 + points.hold * 6 + spawn.level * 10 : 0,
			repathLeft: 0,
			spin: 0,
		}
		ship.hp = statsFor(ship).maxHp
		if (owner === 'enemy' && ship.category === 'cargo') this.stow(ship)
		// Una nave da guerra affondata lascia una parte delle sue palle.
		if (owner === 'enemy' && (ship.category === 'boss' || isWarring(ship.category))) ship.cargo.ball = ballsFor(ship, FOE_OUTFIT)
		this.world.ships.push(ship)
		return ship
	}

	/** Una torre non insegue: lascia perdere chi esce dal suo tiro. */
	private watch(tower: Ship) {
		if (tower.owner === 'player') {
			tower.targetId = this.sieges.threat(tower)?.id ?? null
			return
		}
		const target = this.ship(tower.targetId)
		if (!target || this.inSafeWater(target) || distance(tower, target) > statsFor(tower).range * 1.2)
			tower.targetId = null
	}

	private think(ship: Ship, dt: number) {
		const player = this.player
		if (
			player &&
			!this.inSafeWater(player) &&
			ship.fierce &&
			ship.targetId === null &&
			distance(player, ship.home) < ship.roam + statsFor(ship).range
		) {
			this.provoke(ship, player.id)
		}
		if (ship.targetId === null && isHunter(ship))
			for (const route of this.world.routes) {
				const prey = this.fleet.shipOf(route)
				if (!prey || this.isSafe(prey) || distance(prey, ship.home) > ship.roam + HUNT_MARGIN) continue
				const guarded = ESCORTED ** this.squadron.mates({ kind: 'escort', id: route.id }).length
				if (this.random() < huntRate(ship.level, prey.level) * guarded * (prey.gold > 0 ? LURE : 1) * dt) this.provoke(ship, prey.id)
			}
		if (ship.targetId !== null) {
			// Chi assalta un porto non si stanca: smette solo quando l'assalto finisce.
			if (ship.raids === null || !this.world.siege) ship.aggro -= dt
			const target = this.ship(ship.targetId)
			if (!target || ship.aggro <= 0 || this.inSafeWater(target)) {
				ship.targetId = null
				ship.chasing = false
				ship.path = ship.raids !== null && this.world.siege ? [] : this.navigator.find(ship, ship.home)
				this.world.events.push({ type: 'lostInterest', shipId: ship.id })
			}
			return
		}
		if (ship.path.length) return
		ship.wait -= dt
		if (ship.wait > 0) return
		if (ship.category === 'cargo' && ship.guards === null && this.ferry(ship)) return
		ship.wait = 1 + this.random() * 4
		const angle = this.random() * TAU
		const r = Math.sqrt(this.random()) * ship.roam
		ship.path = this.navigator.find(ship, {
			x: ship.home.x + Math.sin(angle) * r,
			z: ship.home.z + Math.cos(angle) * r,
		})
	}

	/** Un mercantile nemico porta la merce del porto da cui viene. */
	private stow(ship: Ship, port = this.world.ports.reduce((a, b) => (distance(b.dock, ship) < distance(a.dock, ship) ? b : a))) {
		const good = port.turns?.to ?? port.makes?.good ?? 'food'
		ship.cargo = { ...NO_GOODS, [good]: Math.max(2, Math.floor((statsFor(ship).hold * FREIGHT) / GOODS[good].size)) }
	}

	/** I mercantili nemici fanno la spola tra i due porti nemici più vicini a casa loro. */
	private ferry(ship: Ship) {
		const ports = this.world.ports
			.filter(p => p.owner === 'enemy' && p.sea === seaAt(ship.home))
			.sort((a, b) => distance(a.dock, ship.home) - distance(b.dock, ship.home))
			.slice(0, 2)
		if (ports.length < 2) return false
		const [from, to] = distance(ports[0].dock, ship) > distance(ports[1].dock, ship) ? [ports[1], ports[0]] : ports
		this.stow(ship, from)
		const { dock, dockHeading } = to
		// Un po' a caso davanti al molo, così due navi non si contendono lo stesso posto.
		const out = 24 + this.random() * 10
		const side = (this.random() - 0.5) * 30
		ship.wait = 6 + this.random() * 8
		ship.path = this.navigator.find(ship, {
			x: dock.x + Math.sin(dockHeading) * out + Math.cos(dockHeading) * side,
			z: dock.z + Math.cos(dockHeading) * out - Math.sin(dockHeading) * side,
		})
		return true
	}

	/** Chi attacca un difensore se li ritrova tutti contro. */
	private alarm(ship: Ship, targetId: number) {
		if (targetId === this.world.playerId || this.ship(targetId)?.owner === 'player') this.factions.meddle(ship, targetId)
		const boss = this.bossNear(ship.home)
		// Toccare l'ammiraglio o la sua scorta vuol dire averli contro tutti.
		if (boss && inSuite(ship, boss)) for (const mate of this.world.ships.filter(s => inSuite(s, boss))) this.provoke(mate, targetId)
		else if (ship.guards === null) this.provoke(ship, targetId)
		else for (const guard of this.guardsOf(ship.guards)) this.provoke(guard, targetId)
	}

	private provoke(ship: Ship, targetId: number) {
		if (this.unnoticed && targetId === this.world.playerId) return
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
		if (ship.assault && ship.assault.phase !== 'strike') return
		ship.repathLeft -= dt
		if (ship.repathLeft > 0) return
		ship.repathLeft = 0.5
		const wanted = statsFor(ship).range * FIGHTING_DISTANCE
		if (isBeast(ship.category)) {
			// Una volta partito si avvicina davvero, così non si ferma e riparte di continuo.
			ship.path = distance(ship, target) > wanted * (ship.path.length ? 0.8 : 1) ? [{ x: target.x, z: target.z }] : []
			return
		}
		// Dal porto si esce prima in mare aperto: dentro la zona sicura non si può combattere.
		if (ship.owner === 'player' && this.isSafe(ship)) {
			ship.path = this.course(ship, this.wayOut(ship, target))
			return
		}
		// Una torre non si muove: arrivati a tiro ci si ferma e si spara.
		if (target.category === 'tower' && distance(ship, target) <= wanted) {
			ship.path = []
			return
		}
		if (distance(ship, target) > wanted + 5) {
			ship.path = this.navigator.find(ship, target)
			return
		}
		ship.repathLeft = 0.2
		const next = this.circle(ship, target, wanted)
		ship.path = next ? [next] : []
	}

	/** Il punto più comodo appena fuori dalle acque sicure, dalla parte del bersaglio. */
	private wayOut(ship: Ship, target: Ship): Point {
		const port = this.nearestPort(ship)
		const room = radiusOf(ship) + radiusOf(target) + PASSING * 2
		let best: Point = target
		let least = Infinity
		for (let i = 0; i < 48; i++) {
			const angle = (i / 48) * TAU
			const r = port.safeRadius + 6
			const p = { x: port.dock.x + Math.sin(angle) * r, z: port.dock.z + Math.cos(angle) * r }
			if (distance(p, target) < room) continue
			if (this.isSafe(p) || shoreDistance(this.world.islands, p) < 8 || this.navigator.inside(p).x !== p.x) continue
			const far = distance(p, ship) + distance(p, target)
			if (far < least) {
				least = far
				best = p
			}
		}
		return best
	}

	/** Prossimo punto per girare attorno al bersaglio, allontanandosi se è più vicino di `wanted`. */
	private circle(ship: Ship, target: Ship, wanted: number): Point | null {
		const outward = headingTo(target, ship)
		// Conta dove sarà il bersaglio tra poco: se si avvicina, si comincia subito ad arretrare.
		const closing = target.speed * Math.cos(angleDelta(target.heading, outward))
		const error = wanted - distance(ship, target) + Math.max(0, closing) * 0.4
		// 0 gira in tondo, 90 gradi scappa dritto, negativo si avvicina.
		const away = Math.max(-0.7, Math.min(0.72, error * 0.28))
		const side = angleDelta(outward, ship.heading) > 0 ? 1 : -1
		const at = (turn: number, reach: number) => {
			const heading = outward + turn * (Math.PI / 2 - away)
			return this.navigator.inside({
				x: ship.x + Math.sin(heading) * reach,
				z: ship.z + Math.cos(heading) * reach,
			})
		}
		// Guarda più avanti di dove va, così vira prima della costa invece di finirci contro.
		// Per chi gioca anche il bordo della zona sicura è un limite: rientrare fermerebbe il combattimento.
		const free = (turn: number) =>
			[12, 24].every(reach => {
				const p = at(turn, reach)
				return shoreDistance(this.world.islands, p) > 5 && this.navigator.wallAt(p) > 5 && !(ship.owner === 'player' && this.isSafe(p))
			})
		const turn = [side, -side].find(free)
		// Chiuso dalla costa su entrambi i lati resta dov'è e continua a sparare.
		return turn === undefined ? null : at(turn, 12)
	}

	private move(ship: Ship, dt: number) {
		if (isBeast(ship.category) && this.assaults.swim(ship, dt)) return
		const stats = statsFor(ship)
		stats.speed = this.squadron.pace(ship, stats.speed)
		if (ship.dash > DASH.rest - DASH.lasts) stats.speed *= DASH.boost
		while (ship.path.length && this.reached(ship, ship.path[0])) ship.path.shift()
		this.stepAside(ship)
		const next = ship.path[0]
		let wanted = 0
		if (next) {
			const { heading, clear } = this.steer(ship, next, stats)
			const turn = angleDelta(ship.heading, heading)
			const last = ship.path.length === 1 && !ship.chasing
			const calm = ship.owner === 'enemy' && ship.targetId === null ? 0.5 : 1
			wanted = stats.speed * calm * Math.max(0.25, Math.cos(turn))
			if (!clear) wanted *= 0.15
			if (last) wanted = Math.min(wanted, distance(ship, next) * 0.9 + 0.8)
			const agility = Math.max(0.6, 1.5 - ship.level * 0.05)
			const maxTurn = agility * dt
			if (!ship.chasing && !isBeast(ship.category)) wanted = Math.min(wanted, agility * turningRoom(ship, next))
			if (isBeast(ship.category)) swerve(ship, turn, dt)
			else ship.heading += Math.max(-maxTurn, Math.min(maxTurn, turn))
		} else if (ship.chasing) {
			// Ferma davanti al bersaglio, mostra il fianco con i cannoni. Un mostro lo guarda in faccia.
			const target = this.ship(ship.targetId)
			if (target) {
				const bow = angleDelta(ship.heading, headingTo(ship, target))
				const turn = bow - Math.sign(bow || 1) * (Math.PI / 2)
				if (isBeast(ship.category)) swerve(ship, bow, dt)
				else ship.heading += Math.max(-0.6 * dt, Math.min(0.6 * dt, turn))
			}
		} else if (ship.dockPort !== null && !ship.docked) {
			ship.docked = true
			this.world.events.push({ type: 'docked', portId: ship.dockPort })
			const amount = this.refill(ship, this.port)
			if (amount) this.world.events.push({ type: 'restocked', amount, portId: ship.dockPort })
		}
		if (ship.docked) {
			ship.speed = 0
			this.moor(ship, stats.maxHp, dt)
			return
		}
		ship.speed += Math.max(-7 * dt, Math.min(4.5 * dt, wanted - ship.speed))
		ship.x += Math.sin(ship.heading) * ship.speed * dt
		ship.z += Math.cos(ship.heading) * ship.speed * dt
	}

	/** Nelle acque dei propri porti il giocatore non gira attorno alle navi: si fa largo. Solo lui, e solo lì. */
	private elbows(ship: Ship, at: Point = ship) {
		return ship.id === this.world.playerId && this.world.ports.some(port => port.owner === 'player' && distance(port.dock, at) < port.safeRadius + (ship.dockPort === port.id ? HARBOUR_MOUTH : 0))
	}

	/** Sposta un po' alla volta una nave che ingombra, senza farle attraversare il molo. */
	private nudge(player: Ship, other: Ship, overlap: number, dt: number) {
		const d = distance(player, other)
		// Una accanto all'altra o esattamente sopra: in ogni caso c'è una direzione.
		let [nx, nz] = d > 0.1 ? [(other.x - player.x) / d, (other.z - player.z) / d] : [Math.cos(player.heading), -Math.sin(player.heading)]
		const port = this.world.ports.find(p => distance(p.dock, other) < 25)
		if (port) {
			const { side, forward } = fromPier(port, other)
			const [sin, cos] = [Math.sin(port.dockHeading), Math.cos(port.dockHeading)]
			const toPier = (nx * cos - nz * sin) * side < 0
			if (toPier && Math.abs(side) < radiusOf(other) + 3 && forward < radiusOf(other) + 5) [nx, nz] = [sin, cos]
		}
		const step = Math.min(overlap, Math.min(9, 1.5 + overlap * 1.6) * dt)
		other.x += nx * step
		other.z += nz * step
	}

	/** Un punto di passaggio occupato da una nave ferma si sposta di lato: altrimenti le girerebbe attorno per sempre. */
	private stepAside(ship: Ship) {
		const [next, after] = ship.path
		if (!after || distance(ship, next) > 25) return
		const elbows = this.elbows(ship, next)
		const idle = this.awake.find(
			o => o !== ship && !(elbows && o.category !== 'tower') && o.speed < 1 && distance(o, next) < radiusOf(ship) + radiusOf(o) + PASSING,
		)
		if (!idle) return
		const reach = radiusOf(ship) + radiusOf(idle) + PASSING + 1
		const length = (p: Point) => distance(ship, p) + distance(p, after)
		const [best] = Array.from({ length: 16 }, (_, i) => (i * Math.PI) / 8)
			.map(a => ({ x: idle.x + Math.sin(a) * reach, z: idle.z + Math.cos(a) * reach }))
			.filter(p => this.navigator.clear(ship, p) && this.navigator.clear(p, after))
			.sort((a, b) => length(a) - length(b))
		if (best) ship.path = [best, ...ship.path.slice(1)]
	}

	/** Arrivata, oppure il posto è occupato da un'altra nave ferma e le è già accanto. */
	private reached(ship: Ship, to: Point) {
		const d = distance(ship, to)
		if (d < ARRIVE) return true
		if (ship.path.length > 1 || d > 20) return false
		const elbows = this.elbows(ship, to)
		return this.awake.some(other => {
			if (other === ship || other.speed > 1) return false
			const gap = radiusOf(ship) + radiusOf(other)
			// Le torri non si scostano per nessuno, e chi naviga se ne tiene più lontano.
			if (other.category === 'tower') return distance(other, to) < gap + PASSING && distance(other, ship) < gap + PASSING + 1.5
			if (elbows) return false
			return distance(other, to) < gap && distance(other, ship) < gap + PASSING + 1
		})
	}

	/** Direzione verso il prossimo punto, girando attorno alle navi che si trovano sulla strada. */
	private steer(ship: Ship, next: Point, { speed, radius }: ShipStats) {
		const direct = headingTo(ship, next)
		const pace = Math.max(ship.speed, speed * 0.5)
		const time = Math.min(LOOKOUT, distance(ship, next) / pace)
		const elbows = this.elbows(ship)
		const near = this.awake
			.filter(o => o !== ship && !(elbows && o.category !== 'tower') && !(isBeast(ship.category) && o.id === ship.targetId) && distance(o, ship) < (pace + o.speed) * time + radius + LOOKOUT_ROOM)
			.map(o => ({
				x: o.x - ship.x,
				z: o.z - ship.z,
				vx: Math.sin(o.heading) * o.speed,
				vz: Math.cos(o.heading) * o.speed,
				// Solo il giocatore si avvicina apposta a un mostro, gli altri ne stanno alla larga.
				gap: radius + radiusOf(o) + (isBeast(o.category) && ship.id !== this.world.playerId ? BEAST_ROOM : PASSING),
			}))
		/** Quanto manca allo spazio giusto nel momento in cui si passa più vicini. */
		const squeeze = (heading: number) => {
			let worst = 0
			for (const o of near) {
				const vx = o.vx - Math.sin(heading) * pace
				const vz = o.vz - Math.cos(heading) * pace
				const t = Math.max(0, Math.min(time, -(o.x * vx + o.z * vz) / (vx * vx + vz * vz || 1)))
				const closest = Math.hypot(o.x + vx * t, o.z + vz * t)
				// Da troppo vicino basta non avvicinarsi ancora.
				worst = Math.max(worst, Math.min(o.gap, Math.hypot(o.x, o.z)) - closest)
			}
			return worst
		}
		if (squeeze(direct) < 0.1) return { heading: direct, clear: true }
		let best = { heading: direct, cost: Infinity }
		for (const dodge of DODGES) {
			const heading = direct + dodge
			const ahead = { x: ship.x + Math.sin(heading) * 12, z: ship.z + Math.cos(heading) * 12 }
			if (squeeze(heading) >= 0.1 || shoreDistance(this.world.islands, ahead) < 4 || this.navigator.wallAt(ahead) < 4) continue
			// Tra due strade libere vince quella verso cui la prua è già girata.
			const cost = Math.abs(dodge) + 0.3 * Math.abs(angleDelta(ship.heading, heading))
			if (cost < best.cost - 0.01) best = { heading, cost }
		}
		return { heading: best.heading, clear: best.cost < Infinity }
	}

	private moor(ship: Ship, maxHp: number, dt: number) {
		const port = this.world.ports.find(i => i.id === ship.dockPort)
		if (!port) return
		const off = angleDelta(ship.heading, port.dockHeading)
		ship.heading += Math.max(-1.4 * dt, Math.min(1.4 * dt, off))
		this.backIn(ship, port, Math.abs(off) < 0.08 ? MOORING * dt : 0)
		if (port.owner === ship.owner) ship.hp = Math.min(maxHp, ship.hp + maxHp * DOCK_REPAIR * dt)
	}

	/** Entra di poppa accanto al pontile: prima si mette in linea al largo, poi arretra. */
	private backIn(ship: Ship, port: Port, step: number) {
		const { islands, ships } = this.world
		const berth = berthAt(islands, port, ship)
		if (!this.elbows(ship) && ships.some(o => o !== ship && !o.speed && distance(o, berth) < radiusOf(o) + radiusOf(ship))) return
		const inLine = Math.abs(fromPier(port, ship).side - fromPier(port, berth).side) < 0.3
		const to = inLine || besidePier(port, ship) ? berth : approachTo(port, ship, openSide(islands, port))
		const d = distance(ship, to)
		if (d < 0.01) return
		const part = Math.min(1, step / d)
		ship.x += (to.x - ship.x) * part
		ship.z += (to.z - ship.z) * part
	}

	/** Navi a cui il giocatore è passato addosso in porto: finiscono di scostarsi piano anche se intanto è uscito. */
	private readonly nudged = new Set<number>()

	/** Nessuna nave si sovrappone a un'altra o sale sulla terra. */
	private separate(dt: number) {
		const { islands, playerId } = this.world
		const ships = this.awake
		const { player } = this
		const elbows = !!player && this.elbows(player)
		const touching = new Set<number>()
		const radii = ships.map(radiusOf)
		for (let pass = 0; pass < 2; pass++) {
			for (let i = 0; i < ships.length; i++)
				for (let j = i + 1; j < ships.length; j++) {
					const a = ships[i]
					const b = ships[j]
					const gap = radii[i] + radii[j]
					// Un mostro è più lungo del suo cerchio: i conti veri si fanno solo da vicino.
					const wide = gap * 3
					if (Math.abs(a.x - b.x) >= wide || Math.abs(a.z - b.z) >= wide) continue
					if (beastAndShip(a, b)) {
						this.keepOff(a, b)
						continue
					}
					if (Math.abs(a.x - b.x) >= gap || Math.abs(a.z - b.z) >= gap) continue
					const d = distance(a, b)
					if (d >= gap) continue
					const other = a.id === playerId ? b : b.id === playerId ? a : null
					if (player && other && other.category !== 'tower' && (elbows || this.nudged.has(other.id))) {
						touching.add(other.id)
						if (!pass) this.nudge(player, other, gap - d, dt)
						continue
					}
					const nx = d > 0.001 ? (b.x - a.x) / d : 1
					const nz = d > 0.001 ? (b.z - a.z) / d : 0
					// Cede chi si muove: una nave ferma non viene spinta via, una torre mai.
					const moving = a.speed + b.speed
					const share =
						a.category === 'tower' || a.docked ? 0 : b.category === 'tower' || b.docked ? 1 : moving > 0.1 ? a.speed / moving : 0.5
					const push = gap - d
					a.x -= nx * push * share
					a.z -= nz * push * share
					b.x += nx * push * (1 - share)
					b.z += nz * push * (1 - share)
				}
			for (const ship of ships) {
				if (ship.category === 'tower') continue
				for (const island of islands) {
					if (distance(island.center, ship) > island.radius + 3) continue
					for (const c of island.land) {
						const min = c.r + 2.5
						const d = distance(c, ship)
						if (d >= min) continue
						ship.x = c.x + ((ship.x - c.x) / (d || 1)) * min
						ship.z = c.z + ((ship.z - c.z) / (d || 1)) * min
					}
				}
				this.navigator.offWall(ship, 2.5)
			}
		}
		this.nudged.clear()
		for (const id of touching) this.nudged.add(id)
	}

	/** Un mostro non entra mai in uno scafo: contano le due sagome. Cede lui, a meno che sia la nave ad andargli addosso. */
	private keepOff(a: Ship, b: Ship) {
		const [beast, ship] = isBeast(a.category) ? [a, b] : [b, a]
		const { gap, nx, nz } = gapTo(beast, ship)
		if (gap >= 0) return
		const share = ship.docked || beast.assault ? 1 : 0.8
		beast.x -= nx * gap * share
		beast.z -= nz * gap * share
		ship.x += nx * gap * (1 - share)
		ship.z += nz * gap * (1 - share)
	}

	/** I cannoni stanno sui fianchi: a prua e a poppa non si spara. Una torre ne ha tutto intorno, un mostro attacca di fronte. */
	bears(ship: Ship, target: Point) {
		const ahead = Math.cos(angleDelta(ship.heading, headingTo(ship, target)))
		return ship.category === 'tower' || (isBeast(ship.category) ? ahead > FRONT : Math.abs(ahead) < BROADSIDE)
	}

	/** Il giocatore sa già di aver finito le palle. */
	private warned = false

	private shoot(ship: Ship, dt: number) {
		ship.reloadLeft = Math.max(0, ship.reloadLeft - dt)
		if (isBeast(ship.category)) return this.assaults.step(ship, dt)
		const target = this.ship(ship.targetId)
		if (!target || ship.reloadLeft > 0) return
		// Una torre difende anche dalle acque sicure.
		if ((ship.category !== 'tower' && this.inSafeWater(ship)) || this.inSafeWater(target)) return
		const stats = statsFor(ship)
		const d = distance(ship, target)
		if (d > stats.range || !this.bears(ship, target)) return
		const own = ship.owner === 'player' ? this.supplyOf(ship) : undefined
		if (own === null) {
			if (ship.id === this.world.playerId && !this.warned) this.world.events.push({ type: 'dry' })
			this.warned ||= ship.id === this.world.playerId
			return
		}
		if (ship.id === this.world.playerId) this.warned = false
		ship.reloadLeft = stats.reload
		// Con poche palle spara solo una parte dei cannoni.
		const fired = own?.store ? Math.min(stats.cannons, Math.floor(own.store[own.kind])) : stats.cannons
		if (own?.store) own.store[own.kind] -= fired
		if (own?.hull) ship.hp -= stats.maxHp * HULL_PRICE
		// Anche la prima aspetta un attimo: il lampo e il rumore si vedono alla fine dell'attesa.
		for (let i = 0; i < fired; i++) this.launch(ship, target, 'ball', ((i + 0.2) * VOLLEY) / Math.max(5, stats.cannons), ((i + 0.5) / stats.cannons) * 2 - 1)
	}

	/** Qualcosa che vola verso dove sarà il bersaglio, con un po' di errore. */
	private launch(ship: Ship, target: Ship, look: ShotLook, delay: number, along = 0) {
		const d = distance(ship, target)
		const flight = Math.max(0.35, d / (look === 'ball' ? SHOT_SPEED : ACID_SPEED))
		const lead = flight + delay
		this.world.shots.push({
			id: this.world.nextId++,
			look,
			fromId: ship.id,
			targetId: target.id,
			along,
			start: { x: ship.x, z: ship.z },
			end: this.lead(target, lead, d),
			delay,
			time: 0,
			flight,
			damage: statsFor(ship).damage,
		})
	}

	/** Dove sarà il bersaglio tra un po', con un errore che cresce con la distanza. */
	private lead(target: Ship, seconds: number, d: number): Point {
		const spread = () => (this.random() + this.random() - 1) * (1.5 + d * 0.1)
		return { x: target.x + Math.sin(target.heading) * target.speed * seconds + spread(), z: target.z + Math.cos(target.heading) * target.speed * seconds + spread() }
	}

	private updateShots(dt: number) {
		const { world } = this
		world.shots = world.shots.filter(shot => {
			if (shot.delay > 0) {
				shot.delay -= dt
				if (shot.delay > 0) return true
				const from = this.ship(shot.fromId)
				// Un mostro prende la mira mentre sputa, non quando apre la bocca.
				const prey = shot.look === 'venom' && this.ship(shot.targetId)
				if (from && prey) shot.end = this.lead(prey, shot.flight, distance(from, prey))
				// Se nel frattempo la nave ha girato, il cannone non ha più il bersaglio davanti.
				if (!from || !this.bears(from, shot.end)) return false
				shot.start = this.muzzle(from, shot)
				world.events.push({ type: 'fire', shipId: from.id, shot })
			}
			shot.time += dt
			if (shot.time < shot.flight) return true
			const target = this.ship(shot.targetId)
			if (target && !this.inSafeWater(target) && distance(target, shot.end) < statsFor(target).radius * 1.05)
				this.damage(target, shot)
			else world.events.push({ type: 'splash', at: shot.end })
			return false
		})
	}

	/** Bocca del cannone, sulla fiancata rivolta al bersaglio. */
	private muzzle(ship: Ship, { along, end }: Shot): Point {
		const to = headingTo(ship, end)
		if (ship.category === 'tower' || isBeast(ship.category))
			return { x: ship.x + Math.sin(to) * 2, z: ship.z + Math.cos(to) * 2 }
		const side = angleDelta(ship.heading, to) > 0 ? 1.4 : -1.4
		const fore = along * shipLength(ship.level) * 0.24
		const sin = Math.sin(ship.heading)
		const cos = Math.cos(ship.heading)
		return { x: ship.x + cos * side + sin * fore, z: ship.z - sin * side + cos * fore }
	}

	private damage(ship: Ship, { damage: amount, fromId, end: at, look }: { damage: number; fromId: number; end: Point; look: HitLook }) {
		if (this.shelter && ship.id === this.world.playerId) {
			this.world.events.push({ type: 'splash', at })
			return
		}
		if (fromId === this.world.playerId) this.unnoticed = false
		ship.hp -= amount
		this.world.events.push({ type: 'hit', shipId: ship.id, fromId, at, damage: amount, look })
		if (ship.owner === 'enemy' && this.ship(fromId)) this.alarm(ship, fromId)
		if (this.trials.heal && ship.id === this.world.playerId) ship.hp = Math.max(1, ship.hp)
		if (ship.hp > 0) return
		// Chi segue il giocatore combatte per lui: esperienza e barili sono suoi.
		const own = fromId === this.world.playerId || (this.ship(fromId)?.post && this.ship(fromId)!.post!.kind !== 'guard')
		const winner = own ? this.player : undefined
		this.sink(ship, !!winner && knowsHow(winner, 'salvage'))
		if (winner) this.world.tally[isBeast(ship.category) ? 'beasts' : 'sunk']++
		if (winner) this.gainXp(winner, (isBeast(ship.category) ? xpForBeast : xpForSinking)(ship.level))
	}

	private sink(ship: Ship, drawn = false) {
		const { world } = this
		world.ships = world.ships.filter(s => s !== ship)
		world.events.push({ type: 'sunk', ship })
		if (ship.owner === 'player') this.yard.mourn(ship)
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
				good: null,
				life: BARREL_LIFE,
				drawn,
			})
		}
		// Metà della merce di un nemico resta a galla.
		if (ship.owner === 'enemy')
			for (const id of GOOD_IDS)
				if (ship.cargo[id] >= 2)
					world.barrels.push({
						id: world.nextId++,
						...this.navigator.nearestSea({ x: ship.x + (this.random() - 0.5) * 6, z: ship.z + (this.random() - 0.5) * 6 }),
						gold: 0,
						good: { id, amount: Math.floor(ship.cargo[id] / 2) },
						life: BARREL_LIFE,
						drawn,
					})
		const beast = CATEGORIES[ship.category].beast
		if (beast) {
			// Il covo sceglie da solo chi verrà dopo.
			world.barrels.push({
				id: world.nextId++,
				x: ship.x,
				z: ship.z,
				gold: 0,
				good: { id: beast.good, amount: 1 + Math.floor(ship.level / 3) },
				life: BARREL_LIFE * 2,
				drawn,
			})
			// Nei mari ignoti c'è anche ciò che altrove non esiste.
			const { rare } = seaIn(world, ship)
			if (rare)
				world.barrels.push({ id: world.nextId++, x: ship.x + 3, z: ship.z + 3, gold: 0, good: { id: rare, amount: 1 + Math.floor(ship.level / 8) }, life: BARREL_LIFE * 2, drawn })
			return
		}
		const ruled = world.seas.find(s => s.bossId === ship.id)
		if (ruled) {
			ruled.bossId = null
			ruled.beaten = true
			world.events.push({ type: 'bossBeaten', sea: ruled.number })
			this.openSea(ruled.number + 1)
			return
		}
		if (isPlayer) {
			world.tally.lost++
			ship.gold -= lost
			this.setBack(ship)
			this.fallen = ship
			// Chi seguiva il giocatore affonda con lui. Le navi con altri ordini restano.
			for (const mate of this.squadron.mates({ kind: 'follow', id: 0 })) {
				world.ships = world.ships.filter(s => s !== mate)
				world.events.push({ type: 'sunk', ship: mate })
			}
			world.playerRespawn = PLAYER_RESPAWN
		} else if (ship.owner === 'enemy' && ship.raids === null && !ship.brawler) {
			const { category, baseLevel, home, roam, guards, fierce } = ship
			world.respawns.push({
				spawn: { category, level: baseLevel, home, roam, guards, fierce },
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
		ship.cargo = { ...STARTING_GOODS, ball: Math.max(STARTING_GOODS.ball, ballsFor(ship, OUTFIT)) }
		ship.stripping = false
		ship.mood = STARTING_MOOD
	}

	private fallen: Ship | null = null
	/** Secondi di protezione rimasti dopo una rinascita, 0 se non c'è. */
	shelter = 0
	/** Appena rinato nessuno lo cerca, finché non è lui a colpire. */
	private unnoticed = false
	private ignored(p: Point) {
		return this.unnoticed && p === this.player
	}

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
			if (barrel.good) return this.takeLoot(player, barrel)
			player.gold += barrel.gold
			world.events.push({ type: 'pickup', at: { x: barrel.x, z: barrel.z }, gold: barrel.gold })
			return false
		})
	}

	/** La merce ripescata va in stiva. Vero se ne resta in mare perché non c'è posto. */
	private takeLoot(player: Ship, barrel: Barrel) {
		const { id, amount } = barrel.good!
		const taken = Math.min(amount, Math.floor((statsFor(player).hold - cargoUsed(player.cargo)) / GOODS[id].size))
		player.cargo[id] += Math.max(0, taken)
		const full = taken < amount
		// Mentre si resta sopra il barile l'avviso di stiva piena compare una volta sola.
		if (taken > 0 || !barrel.refused) this.world.events.push({ type: 'loot', good: id, amount: Math.max(0, taken), full })
		barrel.good!.amount -= Math.max(0, taken)
		barrel.drawn = false
		barrel.refused = full
		return full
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
			Object.assign(back, this.navigator.nearestTo(at, r.spawn.home))
			return false
		})
		if (world.playerRespawn === null) return
		world.playerRespawn -= dt
		if (world.playerRespawn > 0 || !this.fallen) return
		const ship = this.fallen
		const port = this.nearestPort(ship, world.siege?.portId)
		Object.assign(ship, approachTo(port, ship, openSide(world.islands, port)), {
			hp: statsFor(ship).maxHp,
			heading: port.dockHeading,
			speed: 0,
			path: [],
			targetId: null,
			chasing: false,
			dockPort: null,
			docked: false,
		})
		world.ships.push(ship)
		this.fallen = null
		world.playerRespawn = null
		this.shelter = SHELTER
		this.unnoticed = true
		world.events.push({ type: 'respawn' })
	}
}
