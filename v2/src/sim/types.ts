export interface Point {
	x: number
	z: number
}

/** `tower` è un fortino in mare: segue le stesse regole delle navi, ma sta fermo. */
export type CategoryId = 'flagship' | 'cargo' | 'bomb' | 'ward' | 'tower'

export interface StatPoints {
	life: number
	attack: number
	hold: number
}

export type GoodId = 'food' | 'water' | 'rum' | 'cane'
/** Quantità di ogni merce, a bordo o in magazzino. */
export type Goods = Record<GoodId, number>

export type GearId = 'hull' | 'guns' | 'sails'
/** Livello di ogni equipaggiamento, 0 se non c'è. */
export type Gear = Record<GearId, number>

export interface ShipStats {
	maxHp: number
	/** Danno di una singola palla di cannone. */
	damage: number
	/** Colpi per bordata. */
	cannons: number
	hold: number
	speed: number
	/** Raggio di tiro. */
	range: number
	/** Raggio di ingombro, usato per collisioni e colpi a segno. */
	radius: number
	reload: number
}

export type Owner = 'player' | 'enemy'

export interface Ship {
	id: number
	owner: Owner
	category: CategoryId
	level: number
	xp: number
	points: StatPoints
	gear: Gear
	cargo: Goods
	/** Umore dell'equipaggio da 0 a 100. A 50 non cambia nulla. */
	mood: number
	/** Dopo una sconfitta la prossima ridistribuzione dei punti è gratuita. */
	freeRespec: boolean
	hp: number
	x: number
	z: number
	/** 0 guarda verso +z, cresce verso +x. */
	heading: number
	speed: number
	/** Punti ancora da raggiungere, il primo è il prossimo. */
	path: Point[]
	targetId: number | null
	/** true: insegue il bersaglio. false: spara se è a tiro ma segue la rotta. */
	chasing: boolean
	reloadLeft: number
	/** Isola a cui sta andando ad attraccare, oppure dove è già in porto. */
	dockIsland: number | null
	docked: boolean
	/** Zona di movimento dei nemici. */
	home: Point
	roam: number
	/** Isola che difende, null per chi gira in mare aperto. */
	guards: number | null
	/** Livello più basso con cui può tornare in mare. */
	baseLevel: number
	/** Secondi di inseguimento rimasti prima di perdere interesse. */
	aggro: number
	wait: number
	gold: number
	repathLeft: number
}

export interface Shot {
	id: number
	fromId: number
	targetId: number
	start: Point
	end: Point
	/** Secondi prima che il cannone spari davvero. */
	delay: number
	time: number
	flight: number
	damage: number
}

export interface Barrel {
	id: number
	x: number
	z: number
	gold: number
	life: number
	/** Va da solo verso il giocatore. */
	drawn: boolean
}

export interface Circle extends Point {
	r: number
}

export interface Island {
	id: number
	/** Nome proprio, diverso a ogni partita. */
	name: string
	/** Che tipo di isola è. */
	kind: string
	owner: Owner
	biome: 'farm' | 'forest' | 'mountain' | 'rock'
	center: Point
	/** Terra emersa: unione di cerchi. */
	land: Circle[]
	dock: Point
	/** Direzione dal molo verso il mare. */
	dockHeading: number
	/** Attorno al molo, se l'isola è del giocatore, nessuno combatte. */
	safeRadius: number
	/** Chi la difende finché è nemica. */
	defence: { level: number; towers: number; ships: CategoryId[] }
	specialty: { name: string; effect: string }
	/** Prezzi migliori di quelli normali. */
	prices: Partial<Prices>
	/** Oro guadagnato ogni minuto dalle tasse, fino a riempire la cassa. */
	income: number
	chestSize: number
	chest: number
	/** Ha un cantiere che costruisce navi mercantili. */
	shipyard: boolean
	/** Materia prima che l'isola produce da sola. */
	makes: { good: GoodId; perMinute: number } | null
	/** Lavorazione: `ratio` unità di `from` diventano una di `to`. */
	turns: { from: GoodId; to: GoodId; ratio: number; perMinute: number } | null
	/** Spazio del magazzino al livello 1, condiviso da tutte le merci. */
	storeSize: number
	stock: Goods
	levels: Record<WorksId, number>
}

/** Ciò che si può potenziare su un'isola, ognuno con il suo livello. */
export type WorksId = 'store' | 'work'

export interface Stop {
	islandId: number
	/** Cosa fare con la merce che arriva. */
	deliver: 'store' | 'sell'
	load: GoodId | null
	/** Punti di navigazione verso la tappa successiva. */
	via: Point[]
}

/** Un giro che una nave ripete da sola. */
export interface Route {
	id: number
	shipId: number
	stops: Stop[]
	/** Tappa verso cui sta andando, o dove è ferma. */
	next: number
	/** Secondi passati alla tappa, null se sta navigando. */
	waiting: number | null
	fleeing: boolean
	/** Oro guadagnato finora. */
	earned: number
}

export interface Prices extends Record<GoodId, number> {
	/** Oro per ogni punto vita. */
	repair: number
	/** Moltiplicatore sugli equipaggiamenti. */
	gear: number
}

export type GameEvent =
	| { type: 'fire'; shipId: number; shot: Shot }
	| { type: 'hit'; shipId: number; at: Point; damage: number }
	| { type: 'splash'; at: Point }
	| { type: 'sunk'; ship: Ship }
	| { type: 'pickup'; at: Point; gold: number }
	| { type: 'collected'; gold: number }
	| { type: 'conquered'; island: Island }
	| { type: 'docked'; islandId: number }
	| { type: 'respawn' }
	| { type: 'xp'; amount: number }
	| { type: 'levelUp'; level: number }
	| { type: 'safeWater'; inside: boolean }
	| { type: 'raided'; shipId: number }
	| { type: 'sold'; gold: number; at: Point }
	| { type: 'ranOut'; supply: GoodId }
	| { type: 'lostInterest'; shipId: number }

export interface World {
	time: number
	seed: number
	/** Seme della mappa, fisso per tutta la partita. */
	map: number
	nextId: number
	size: number
	islands: Island[]
	ships: Ship[]
	shots: Shot[]
	barrels: Barrel[]
	routes: Route[]
	playerId: number
	/** Nemici affondati che torneranno in mare. */
	respawns: { spawn: EnemySpawn; left: number }[]
	/** Secondi prima che il giocatore torni in porto, null se è vivo. */
	playerRespawn: number | null
	/** Secondi di sbarco già passati, null se non si sta sbarcando. */
	landing: number | null
	events: GameEvent[]
}

export interface EnemySpawn {
	category: CategoryId
	level: number
	home: Point
	roam: number
	guards?: number | null
}
