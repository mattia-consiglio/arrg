export interface Point {
	x: number
	z: number
}

export type CategoryId = 'flagship' | 'cargo' | 'bomb' | 'ward'

export interface StatPoints {
	life: number
	attack: number
	hold: number
}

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
	points: StatPoints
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
}

export interface Circle extends Point {
	r: number
}

export interface Island {
	id: number
	name: string
	owner: Owner
	biome: 'farm' | 'forest' | 'mountain' | 'rock'
	center: Point
	/** Terra emersa: unione di cerchi. */
	land: Circle[]
	dock: Point
	/** Direzione dal molo verso il mare. */
	dockHeading: number
}

export type GameEvent =
	| { type: 'fire'; shipId: number; shot: Shot }
	| { type: 'hit'; shipId: number; at: Point; damage: number }
	| { type: 'splash'; at: Point }
	| { type: 'sunk'; ship: Ship }
	| { type: 'pickup'; at: Point; gold: number }
	| { type: 'docked'; islandId: number }
	| { type: 'respawn' }
	| { type: 'lostInterest'; shipId: number }

export interface World {
	time: number
	seed: number
	nextId: number
	size: number
	islands: Island[]
	ships: Ship[]
	shots: Shot[]
	barrels: Barrel[]
	playerId: number
	/** Nemici affondati che torneranno in mare. */
	respawns: { spawn: EnemySpawn; left: number }[]
	/** Secondi prima che il giocatore torni in porto, null se è vivo. */
	playerRespawn: number | null
	events: GameEvent[]
}

export interface EnemySpawn {
	category: CategoryId
	level: number
	home: Point
	roam: number
}
