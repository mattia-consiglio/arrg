import type { Bounds } from './chart'
import type { SeaInfo } from './seas'

export interface Point {
	x: number
	z: number
}

/** `tower` è un fortino in mare: segue le stesse regole delle navi, ma sta fermo. */
export type CategoryId = 'boss' | 'flagship' | 'cargo' | 'bomb' | 'ward' | 'tower' | BeastId

export type FactionId = 'navy' | 'bucs'

export type BeastId = 'crab' | 'shark' | 'octopus' | 'jelly' | 'angler' | 'serpent' | 'kraken'

export interface StatPoints {
	life: number
	attack: number
	hold: number
}

/** Ciò che sparano i cannoni: di fortuna, rinforzate e di cannone. */
export type AmmoId = 'scrap' | 'bound' | 'ball'
export type GoodId = 'food' | 'water' | 'rum' | 'cane' | 'wood' | 'iron' | AmmoId | MadeId | RareId
/** Nate dalle filiere: nessun porto le vende, si producono. */
export type MadeId = 'cotton' | 'cloth' | 'nugget' | 'bullion' | 'jewel' | 'grain' | 'flour' | 'biscuit' | 'plank' | 'ingot' | 'cannon' | 'ration'
/** Una per ogni mostro: non si compra, si trova. */
export type RareId = 'moon' | 'salt' | 'bone' | 'claw' | 'tooth' | 'ink' | 'glow' | 'lamp' | 'scale' | 'heart'
/** Quantità di ogni merce, a bordo o in magazzino. */
export type Goods = Record<GoodId, number>

export type GearId = 'hull' | 'guns' | 'sails' | 'armour'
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
	dockPort: number | null
	docked: boolean
	/** Zona di movimento dei nemici. */
	home: Point
	roam: number
	/** Porto che difende, null per chi gira in mare aperto. */
	guards: number | null
	/** Porto del giocatore che sta assaltando. */
	raids: number | null
	/** Ordine di una nave da guerra del giocatore, null per tutte le altre. */
	post: Post | null
	/** Secondi prima di poter usare di nuovo lo scatto, 0 se è pronto. */
	dash: number
	/** Livello più basso con cui può tornare in mare. */
	baseLevel: number
	/** Attacca per primo chi entra nella sua zona. */
	fierce: boolean
	/** Bandiera di una nave nemica in mare aperto. */
	faction: FactionId | null
	/** Sta combattendo una battaglia tra fazioni: non torna in mare se affonda. */
	brawler: boolean
	/** Secondi di inseguimento rimasti prima di perdere interesse. */
	aggro: number
	wait: number
	gold: number
	repathLeft: number
	/** Velocità con cui sta virando, usata dai mostri che curvano con calma. */
	spin: number
	assault?: Assault
	/** Per le prove: la stiva non finisce mai. */
	boundless?: boolean
	/** Le palle con cui sparerebbe adesso: contano per danno e gittata. Manca ai nemici e a chi non ne ha. */
	ammo?: AmmoId
	/** Le palle da usare per prime, finché ce ne sono. Se manca si usano le migliori. */
	prefers?: AmmoId
	/** Bordate da avere a bordo uscendo da un porto. Se manca vale `QUOTA`. */
	quota?: number
	/** Finite le palle si sparano pezzi del proprio scafo. */
	stripping?: boolean
}

/** Aiuti per provare il gioco, spenti in una partita normale. */
export interface Trials {
	/** Tutta la vita torna ogni secondo, e la nave non può affondare. */
	heal: boolean
	/** Stiva senza limiti. */
	hold: boolean
	/** Provviste e palle di cannone non calano. */
	supplies: boolean
	/** L'ora del giorno resta ferma. */
	clock: boolean
}

/** Seguire il giocatore, difendere un porto o scortare il mercantile di una rotta. `id` è 0 per chi segue. */
export interface Post {
	kind: 'follow' | 'guard' | 'escort'
	id: number
}

export type ShotLook = 'ball' | 'venom'
/** Come attacca un mostro: schiaffo di tentacoli, chela a rampino, scosse, acido, testata o morso. */
export type Style = 'slap' | 'claw' | 'shock' | 'spit' | 'ram' | 'bite'
/** Che cosa ha colpito. */
export type HitLook = ShotLook | Style

/** L'attacco in corso di un mostro. */
export interface Assault {
	/** `strike` colpisce da fermo, le altre sono le fasi di chi si lancia contro la nave. */
	phase: 'strike' | 'approach' | 'away' | 'aim' | 'charge' | 'hold' | 'recoil'
	/** Secondi dall'inizio della fase, e quanto dura se è un attacco da fermo. */
	age: number
	length: number
	targetId: number
	/** Colpi già arrivati. */
	dealt: number
	/** Da che parte comincia, -1 o 1. */
	side: number
	/** Punto della fiancata a cui mira ogni colpo. */
	aims: Point[]
}

export interface Shot {
	look: ShotLook
	id: number
	fromId: number
	targetId: number
	/** Posto del cannone lungo la fiancata, da -1 a 1. */
	along: number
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
	/** Bottino di un mostro, se c'è. */
	good: { id: GoodId; amount: number } | null
	life: number
	/** Va da solo verso il giocatore. */
	drawn: boolean
	/** La stiva era piena quando il giocatore ci è passato. */
	refused?: boolean
}

export interface Circle extends Point {
	r: number
}

/** Un tratto di mare abitato da un mostro. */
export interface Lair extends Circle {
	id: number
	sea: number
	level: number
	/** Il mostro presente, null mentre il covo è vuoto. */
	shipId: number | null
	/** Secondi prima del prossimo, e attesa intera. */
	left: number
	rest: number
	next: { category: BeastId; level: number } | null
	/** Per le prove: il mostro è stato chiamato a mano, e resta a qualunque ora. */
	called?: boolean
}

export type Biome = 'farm' | 'forest' | 'mountain' | 'rock'

/** La terra. Chi la governa si decide porto per porto. */
export interface Island {
	id: number
	sea: number
	/** Nome proprio, diverso a ogni partita. */
	name: string
	biome: Biome
	center: Point
	/** Distanza dal centro oltre cui è di sicuro mare. */
	radius: number
	/** Terra emersa: unione di cerchi. */
	land: Circle[]
}

/** Un porto con il suo magazzino, le sue lavorazioni e la sua difesa. */
export interface Port {
	id: number
	islandId: number
	/** Il numero del mare in cui si trova. */
	sea: number
	name: string
	owner: Owner
	dock: Point
	/** Direzione dal molo verso il mare. */
	dockHeading: number
	/** Fin dove si vede dal porto, attraverso la nebbia. */
	vision: number
	/** Attorno al molo, se il porto è del giocatore, nessuno combatte. */
	safeRadius: number
	/** Chi la difende finché è nemica. */
	defence: { level: number; towers: number; ships: CategoryId[] }
	specialty: { name: string; effect: string }
	/** Prezzi migliori di quelli normali. */
	prices: Partial<Prices>
	/** Prodotti che la gente del porto compra, oltre a ciò che qui si lavora. */
	demand: GoodId[]
	/** Dal secondo mare in poi: qui ci sono anche tela e oro. */
	far: boolean
	/** Tutto ciò che il porto compra, e ciò che vende a chi attracca. */
	buys: GoodId[]
	sells: GoodId[]
	/** Oro guadagnato ogni minuto dalle tasse, fino a riempire la cassa. */
	income: number
	chestSize: number
	chest: number
	/** Ha un cantiere che costruisce navi mercantili. */
	shipyard: boolean
	/** Materia prima che il porto produce da sola. */
	makes: { good: GoodId; perMinute: number } | null
	/** Lavorazione: `ratio` unità di `from` diventano una di `to`. */
	turns: { from: GoodId; to: GoodId; ratio: number; perMinute: number } | null
	/** Passaggio successivo della filiera, più lento: si costruisce a parte e lavora sul posto. */
	step: Step | null
	/** Tutto ciò che si può scegliere come passaggio successivo, per primo quello con cui il porto nasce. */
	crafts: Step[]
	/** Secondi prima che la lavorazione appena scelta cominci, 0 se è pronta. */
	refit: number
	/** Palle di cannone in vendita: le portano altri mercanti, e tornano piano piano. */
	shelf: number
	/** Palle da tenere sempre in magazzino: i mercantili riempiono fin qui e caricano solo ciò che avanza. */
	goal: number
	/** Con cosa si fanno qui le palle di fortuna, null se non se ne fanno. */
	workshop: WorkshopId | null
	/** Quanto lavora il passaggio successivo: 0 fermo, 1 al massimo. */
	share: number
	/** Ritmo di lavoro in questo momento: 1 di giorno, meno di notte. */
	pace: number
	/** Quanto rende ogni merce del giocatore grazie alla qualità, uguale in tutti i porti. */
	quality: Partial<Record<GoodId, number>>
	/** Spazio del magazzino al livello 1, condiviso da tutte le merci. */
	storeSize: number
	stock: Goods
	/** Le torri partono da 0: vanno costruite. */
	levels: Record<WorksId, number>
	/** Ora vera fino a cui nessuno può attaccarlo. */
	truceUntil: number
	garrison: Garrison
}

/** Ciò che si può potenziare in un porto, ognuno con il suo livello. */
export type WorksId = 'store' | 'work' | 'step' | 'tower'

/** Le palle di fortuna si fanno con quello che c'è. */
export type WorkshopId = 'wood' | 'iron' | 'both'

export interface Step {
	/** Quanto serve di ogni ingrediente per una unità. */
	from: Partial<Goods>
	to: GoodId
	perMinute: number
}

export interface Stop {
	portId: number
	/** Cosa fare con la merce che arriva. `auto` lascia ciò che il porto lavora e vende ciò che non serve più avanti. */
	deliver: 'auto' | 'store' | 'sell' | 'keep'
	load: GoodId | null
	/** Quanta merce deve avere a bordo prima di ripartire. Se manca, riparte dopo una breve sosta. */
	least?: number
	/** Svuota la cassa del porto. L'oro diventa del giocatore arrivando alla prima tappa. */
	collect?: boolean
	/** Punti di navigazione verso la tappa successiva. */
	via: Point[]
}

/** Un giro che una nave ripete da sola. Con una sola tappa non c'è rotta: la nave aspetta in quel porto. */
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
	/** Se la nave affonda il cantiere ne costruisce un'altra, dello stesso livello. */
	renew: boolean
	/** Navi perse di fila, senza un giro intero in mezzo. */
	losses: number
	/** Livello dell'ultima nave. */
	level: number
	/** La nave va in porto per essere venduta. */
	selling?: boolean
}

/** Le navi da guerra che un porto deve avere: quelle che mancano le costruisce il cantiere. */
export interface Garrison {
	ward: number
	bomb: number
	level: number
	/** Navi perse di fila senza aver respinto un assalto. */
	losses: number
}

export interface Prices extends Record<GoodId, number> {
	/** Oro per ogni punto vita. */
	repair: number
	/** Moltiplicatore sugli equipaggiamenti. */
	gear: number
}

export type GameEvent =
	| { type: 'fire'; shipId: number; shot: Shot }
	| { type: 'hit'; shipId: number; fromId: number; at: Point; damage: number; look: HitLook }
	| { type: 'assault'; shipId: number; style: Style; at: Point }
	| { type: 'splash'; at: Point }
	| { type: 'sunk'; ship: Ship }
	| { type: 'pickup'; at: Point; gold: number }
	| { type: 'collected'; gold: number }
	| { type: 'conquered'; port: Port }
	| { type: 'docked'; portId: number }
	| { type: 'respawn' }
	| { type: 'dash'; shipId: number }
	| { type: 'xp'; amount: number }
	| { type: 'levelUp'; level: number }
	| { type: 'safeWater'; inside: boolean }
	| { type: 'raided'; shipId: number }
	| { type: 'built'; category: CategoryId; portId: number }
	| { type: 'suspended'; what: 'route' | 'garrison'; portId: number }
	| { type: 'sold'; gold: number; /** Vero se è soprattutto oro raccolto dalle casse. */ chests: boolean; portId: number; at: Point }
	| { type: 'shipSold'; gold: number; portId: number }
	| { type: 'ranOut'; supply: GoodId }
	/** Il giocatore ha provato a sparare senza palle. */
	| { type: 'dry' }
	/** Palle caricate da sole entrando in un proprio porto. */
	| { type: 'restocked'; amount: number; portId: number }
	| { type: 'lostInterest'; shipId: number }
	/** Chi si andava a cercare è in vista: l'attacco è cominciato, a meno che si volesse solo raggiungerlo. */
	| { type: 'spotted'; shipId: number; calm: boolean }
	/** Chi si andava a cercare non c'è più. */
	| { type: 'vanished' }
	| { type: 'lair'; lairId: number }
	| { type: 'raid' | 'repelled' | 'lost'; portId: number }
	| { type: 'emerge' | 'dive'; at: Point }
	| { type: 'brawl'; at: Point }
	| { type: 'united' }
	| { type: 'boss' | 'bossBeaten'; sea: number }
	| { type: 'opened'; sea: number }
	| { type: 'loot'; good: GoodId; amount: number; full: boolean }

/** Un mare del mondo, con ciò che ci è successo. */
export interface Sea extends SeaInfo {
	/** Seme della sua mappa, fisso per tutta la partita. */
	map: number
	/** Falso per le partite cominciate sulla prima mappa, che era uguale per tutti. */
	generated: boolean
	/** Vero se i varchi nelle sue mura si possono passare. */
	open: boolean
	/** Il suo ammiraglio è affondato. */
	beaten: boolean
	/** L'ammiraglio, null finché non arriva o dopo che è affondato. */
	bossId: number | null
}

/** Quello che il giocatore ha fatto in tutti i mari. */
export interface Tally {
	seconds: number
	sunk: number
	beasts: number
	conquered: number
	lost: number
}

export interface World {
	time: number
	seed: number
	nextId: number
	/** Il rettangolo che contiene tutti i mari. */
	bounds: Bounds
	/** I mari in ordine: quelli aperti e almeno il prossimo, ancora chiuso. */
	seas: Sea[]
	islands: Island[]
	ports: Port[]
	ships: Ship[]
	shots: Shot[]
	barrels: Barrel[]
	routes: Route[]
	lairs: Lair[]
	playerId: number
	tally: Tally
	/** Nemici affondati che torneranno in mare. */
	respawns: { spawn: EnemySpawn; left: number }[]
	/** Secondi prima che il giocatore torni in porto, null se è vivo. */
	playerRespawn: number | null
	/** Assalto in corso a un porto del giocatore. */
	siege: { portId: number; arrived: boolean; time: number; seizing: number } | null
	events: GameEvent[]
}

export interface EnemySpawn {
	category: CategoryId
	level: number
	home: Point
	roam: number
	guards?: number | null
	/** Se manca dipende dal livello. */
	fierce?: boolean
}
