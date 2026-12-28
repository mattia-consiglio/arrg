import { shoreDistance } from './path'
import type {
	AmmoId,
	CategoryId,
	Circle,
	EnemySpawn,
	Gear,
	GearId,
	Island,
	Port,
	Point, ShipStats,
	StatPoints,
	BeastId,
	RareId,
	Style,
	Goods,
	GoodId,
	Prices,
} from './types'

/**
 * Tutto ciò che si aggiunge al gioco senza scrivere nuove regole sta qui:
 * categorie, valori delle navi, isole e nemici sono righe di dati.
 */

/** Da un'isola alla vicina una nave di livello 1 impiega circa mezzo minuto. */
export const WORLD_SIZE = 1080
export const BASE_POINTS = 9
export const MAX_LOOK_LEVEL = 10
/** Una sola statistica non può superare questa quota dei punti. */
export const MAX_STAT_SHARE = 0.7
const SAFE_RADIUS = 36
/** Entro questi metri dal molo di un proprio porto un tocco sul mare fa attraccare. */
export const DOCKING = 30

interface Category {
	name: string
	/** Quota dei punti statistica, somma 1. */
	split: StatPoints
	speed: number
	/** Larghezza dello scafo rispetto alla lunghezza. */
	beam: number
	/** Vita rispetto a una nave dello stesso livello. */
	tough?: number
	beast?: Beast
}

/** Ciò che distingue un mostro da una nave. */
interface Beast {
	/** Quando esce: di notte, di giorno, o sempre se null. */
	night: boolean | null
	/** Livelli a cui si trova. */
	levels: [number, number]
	/** Ciò che lascia. */
	good: RareId
	style: Style
	/** Colpi di un attacco. */
	shots: number
	/** Forza di un attacco intero rispetto alla bordata di una nave dello stesso livello. */
	might: number
	/** Raggio d'attacco rispetto a una nave dello stesso livello. */
	reach: number
	/** Vita e ingombro rispetto a una nave dello stesso livello. */
	tough: number
	bulk: number
}

export const CATEGORIES: Record<CategoryId, Category> = {
	boss: { name: 'Ammiraglio nemico', split: { life: 0.6, attack: 0.25, hold: 0.15 }, speed: 0.95, beam: 0.34, tough: 1.8 },
	flagship: { name: 'Ammiraglia', split: { life: 0.35, attack: 0.35, hold: 0.3 }, speed: 1, beam: 0.3 },
	cargo: { name: 'Fluyt', split: { life: 0.15, attack: 0.15, hold: 0.7 }, speed: 0.85, beam: 0.38 },
	bomb: { name: 'Bombarda', split: { life: 0.2, attack: 0.7, hold: 0.1 }, speed: 0.95, beam: 0.28 },
	ward: { name: 'Vascello', split: { life: 0.65, attack: 0.25, hold: 0.1 }, speed: 0.8, beam: 0.34 },
	tower: { name: 'Torre', split: { life: 0.65, attack: 0.35, hold: 0 }, speed: 0, beam: 1 },
	crab: {
		name: 'Granchio gigante', split: { life: 0.6, attack: 0.4, hold: 0 }, speed: 0.4, beam: 0.5,
		beast: { night: false, levels: [1, 9], good: 'claw', style: 'claw', shots: 1, might: 1.1, reach: 1.04, tough: 1.3, bulk: 1 },
	},
	shark: {
		name: 'Squalo martello', split: { life: 0.5, attack: 0.5, hold: 0 }, speed: 1.12, beam: 0.5,
		beast: { night: false, levels: [1, 13], good: 'tooth', style: 'ram', shots: 1, might: 1, reach: 0.42, tough: 0.9, bulk: 0.8 },
	},
	octopus: {
		name: 'Polpo gigante', split: { life: 0.6, attack: 0.4, hold: 0 }, speed: 0.35, beam: 0.5,
		beast: { night: false, levels: [4, 99], good: 'ink', style: 'slap', shots: 2, might: 0.85, reach: 1, tough: 1.2, bulk: 1.1 },
	},
	jelly: {
		name: 'Medusa luminosa', split: { life: 0.55, attack: 0.45, hold: 0 }, speed: 0.3, beam: 0.5,
		beast: { night: true, levels: [1, 11], good: 'glow', style: 'shock', shots: 4, might: 0.75, reach: 0.95, tough: 1, bulk: 0.9 },
	},
	angler: {
		name: 'Rana pescatrice', split: { life: 0.5, attack: 0.5, hold: 0 }, speed: 1, beam: 0.5,
		beast: { night: true, levels: [1, 99], good: 'lamp', style: 'bite', shots: 1, might: 0.8, reach: 0.6, tough: 1.1, bulk: 1 },
	},
	serpent: {
		name: 'Serpente marino', split: { life: 0.55, attack: 0.45, hold: 0 }, speed: 0.8, beam: 0.5,
		beast: { night: null, levels: [8, 99], good: 'scale', style: 'spit', shots: 2, might: 0.4, reach: 1.05, tough: 1.2, bulk: 1.1 },
	},
	kraken: {
		name: 'Kraken', split: { life: 0.6, attack: 0.4, hold: 0 }, speed: 0.3, beam: 0.5,
		beast: { night: null, levels: [20, 30], good: 'heart', style: 'slap', shots: 3, might: 0.9, reach: 1.1, tough: 3, bulk: 2 },
	},
}

export const isBeast = (id: CategoryId): id is BeastId => !!CATEGORIES[id].beast

interface Good {
	name: string
	/** Lasciata da un mostro: si vende ma non si compra. */
	rare?: true
	/** Prodotta da una filiera: si vende ma non si compra. */
	made?: true
	/** Spazio occupato da una unità. */
	size: number
	/** Livello del giocatore che serve per produrla come passaggio successivo. */
	level?: number
	/** Consumo dell'equipaggio rispetto al cibo, 0 se è solo merce. */
	use: number
}

export const GOODS: Record<GoodId, Good> = {
	food: { name: 'Cibo', use: 1, size: 1 },
	water: { name: 'Acqua', use: 1, size: 1 },
	rum: { name: 'Rum', use: 0.5, size: 1 },
	cane: { name: 'Canna da zucchero', use: 0, size: 1 },
	wood: { name: 'Legname', use: 0, size: 1 },
	iron: { name: 'Ferro', use: 0, size: 1 },
	grain: { name: 'Grano', use: 0, size: 1, made: true },
	flour: { name: 'Farina', use: 0, size: 1, made: true, level: 2 },
	biscuit: { name: 'Gallette', use: 0, size: 1, made: true, level: 2 },
	plank: { name: 'Assi', use: 0, size: 2, made: true, level: 2 },
	ingot: { name: 'Lingotti', use: 0, size: 1, made: true, level: 4 },
	cannon: { name: 'Cannoni', use: 0, size: 4, made: true, level: 5 },
	ration: { name: 'Razioni da viaggio', use: 0, size: 1, made: true, level: 4 },
	cotton: { name: 'Cotone', use: 0, size: 1, made: true },
	cloth: { name: 'Tela', use: 0, size: 1, made: true, level: 6 },
	nugget: { name: 'Oro grezzo', use: 0, size: 1, made: true },
	bullion: { name: "Lingotti d'oro", use: 0, size: 1, made: true, level: 8 },
	jewel: { name: 'Gioielli', use: 0, size: 1, made: true, level: 8 },
	// Otto palle nello spazio di una cassa.
	scrap: { name: 'Palle di fortuna', use: 0, size: 0.125, made: true },
	bound: { name: 'Palle rinforzate', use: 0, size: 0.125, made: true },
	ball: { name: 'Palle di cannone', use: 0, size: 0.125, made: true, level: 4 },
	claw: { name: 'Chela gigante', use: 0, size: 1, rare: true },
	tooth: { name: 'Dente di squalo', use: 0, size: 1, rare: true },
	ink: { name: 'Inchiostro nero', use: 0, size: 1, rare: true },
	glow: { name: 'Gelatina lucente', use: 0, size: 1, rare: true },
	lamp: { name: 'Lanterna abissale', use: 0, size: 1, rare: true },
	scale: { name: 'Scaglia di serpente', use: 0, size: 1, rare: true },
	heart: { name: 'Cuore del Kraken', use: 0, size: 1, rare: true },
	moon: { name: 'Perla di luna', use: 0, size: 1, rare: true },
	salt: { name: 'Sale rosa', use: 0, size: 1, rare: true },
	bone: { name: 'Osso di leviatano', use: 0, size: 1, rare: true },
}
/** L'edificio in cui nasce ogni merce. */
export const WORKSHOPS: Partial<Record<GoodId, string>> = {
	water: 'Sorgente',
	cane: 'Piantagione',
	grain: 'Campi di grano',
	wood: 'Boscaioli',
	iron: 'Miniera',
	cotton: 'Campi di cotone',
	nugget: "Miniera d'oro",
	rum: 'Distilleria',
	flour: 'Mulino',
	biscuit: 'Forno',
	ration: 'Affumicatoio',
	plank: 'Segheria',
	ingot: 'Fonderia',
	cannon: 'Fonderia di cannoni',
	cloth: 'Tessitura',
	bullion: 'Zecca',
	ball: 'Fonderia di palle',
	jewel: 'Oreficeria',
}
/** Prezzi in un porto senza specialità. */
export const WATER_PRICE = 2
export const PRICES: Prices = {
	food: 3, water: WATER_PRICE, rum: 7, cane: 2, wood: 4, iron: 8,
	grain: 3, flour: 9, biscuit: 14, plank: 13, ingot: 26, cannon: 130, ration: 32,
	claw: 30, tooth: 44, glow: 36, ink: 64, lamp: 80, scale: 110, heart: 4000,
	cotton: 6, cloth: 26, nugget: 16, bullion: 60, jewel: 190, moon: 260, salt: 220, bone: 240,
	scrap: 0.8, bound: 1, ball: 1.5,
	repair: 0.4, gear: 1,
}

/** Vendere rende questa parte del prezzo di acquisto. */
export const SELL_SHARE = 0.5

/** Ciò che l'equipaggio consuma. */
export const SUPPLY_IDS: GoodId[] = ['food', 'water', 'rum']
export const GOOD_IDS = Object.keys(GOODS) as GoodId[]
export const COMMON_IDS = GOOD_IDS.filter(id => !GOODS[id].rare)
/** Nascono solo dal secondo mare in poi. */
export const FAR_GOODS: GoodId[] = ['cotton', 'cloth', 'nugget', 'bullion', 'jewel']
/** Falso per le merci dei mostri e delle filiere. */
export const isSold = (id: GoodId) => !GOODS[id].rare && !GOODS[id].made
/** Quanto cibo vale una unità: si mangiano in quest'ordine, quando il cibo è finito. */
export const MEALS: [GoodId, number][] = [['biscuit', 3], ['ration', 5]]
export const NO_GOODS = Object.fromEntries(GOOD_IDS.map(id => [id, 0])) as Goods
/** Le palle, dalle migliori. */
export const AMMO_IDS: AmmoId[] = ['ball', 'bound', 'scrap']
export const isAmmo = (id: GoodId): id is AmmoId => id in AMMO
/** Danno e gittata rispetto a una palla vera. */
export const AMMO: Record<AmmoId, { damage: number; range: number }> = {
	ball: { damage: 1, range: 1 },
	bound: { damage: 0.9, range: 0.96 },
	scrap: { damage: 0.75, range: 0.92 },
}
export const STARTING_GOODS: Goods = { ...NO_GOODS, food: 12, water: 12, rum: 6, ball: 60 }
export const STARTING_MOOD = 80

export const GEAR: Record<GearId, { name: string; effect: string; price: number }> = {
	hull: { name: 'Scafo rinforzato', effect: 'vita', price: 70 },
	guns: { name: 'Batteria navale', effect: 'attacco', price: 80 },
	sails: { name: 'Velatura completa', effect: 'velocità', price: 60 },
	armour: { name: 'Corazza di scaglie', effect: 'vita', price: 400 },
}
/** Da questo livello in su porti e navi della flotta chiedono materiali: prima basta l'oro, o non si potrebbe cominciare. */
export const MATERIALS_FROM = 3
/** Un materiale, quanto ne serve per il primo livello, e da quale livello si aggiunge. */
type Need = [good: GoodId, amount: number, from?: number]
export type RecipeId = GearId | WarshipId | 'trader'
/**
 * Ciò che si costruisce con i prodotti delle filiere. Le quantità crescono con il livello.
 * Tela, lingotti d'oro e gioielli si chiedono solo dove si possono fare.
 */
export const RECIPES: Record<RecipeId, Need[]> = {
	hull: [['plank', 2], ['ingot', 1, 5], ['jewel', 0.25, 12]],
	guns: [['plank', 1], ['cannon', 0.5, 5], ['jewel', 0.25, 12]],
	sails: [['plank', 2], ['cloth', 2, 3], ['jewel', 0.25, 12]],
	armour: [['scale', 1], ['ingot', 3]],
	trader: [['plank', 8]],
	ward: [['plank', 10]],
	bomb: [['plank', 8]],
}
/** Per far salire di livello una nave della flotta. */
export const SHIP_NEEDS: Record<'cargo' | WarshipId, Need[]> = {
	cargo: [['plank', 2], ['cloth', 1, 5]],
	ward: [['plank', 2], ['ingot', 1, 5]],
	bomb: [['plank', 2], ['cannon', 0.25, 5]],
}
const LUXURY: Need = ['bullion', 0.5, 8]
/** Per migliorare magazzino e torri. */
export const PORT_NEEDS: Record<'store' | 'tower', Need[]> = {
	store: [['plank', 3], ['ingot', 1, 5], LUXURY],
	tower: [['plank', 2], ['cannon', 0.5, 5]],
}
/** Per migliorare la lavorazione di ogni merce: all'inizio assi, poi qualcosa che viene da un'altra filiera. */
export const MAKER_NEEDS: Partial<Record<GoodId, Need[]>> = {
	water: [['plank', 3], ['ingot', 1, 5], LUXURY],
	cane: [['plank', 3], ['ingot', 1, 5], LUXURY],
	rum: [['plank', 3], ['ingot', 2, 5], LUXURY],
	grain: [['plank', 3], ['ingot', 1, 5], LUXURY],
	flour: [['plank', 3], ['cloth', 2, 5], LUXURY],
	biscuit: [['plank', 3], ['ingot', 2, 5], LUXURY],
	ration: [['plank', 3], ['ingot', 1, 5], LUXURY],
	wood: [['plank', 3], ['ingot', 2, 5], LUXURY],
	plank: [['plank', 3], ['ingot', 2, 5], LUXURY],
	iron: [['plank', 4], LUXURY],
	ingot: [['plank', 4], LUXURY],
	cannon: [['plank', 4], LUXURY],
	cotton: [['plank', 3], ['ingot', 1, 5], LUXURY],
	cloth: [['plank', 3], ['ingot', 2, 5], LUXURY],
	nugget: [['plank', 4], LUXURY],
	bullion: [['plank', 3], ['ingot', 2, 5], LUXURY],
	jewel: [['plank', 3], ['cloth', 2, 5], LUXURY],
	ball: [['plank', 4], LUXURY],
}
/** Oltre ai materiali si paga il lavoro, almeno questa parte del prezzo. */
export const LABOUR = 0.4
export const GEAR_IDS: GearId[] = ['hull', 'guns', 'sails', 'armour']
export const NO_GEAR: Gear = { hull: 0, guns: 0, sails: 0, armour: 0 }

/** Moltiplicatore dato dall'equipaggiamento. Le vele rallentano la crescita, fino a +40%. */
export const gearBonus = (id: GearId, level: number) =>
	id === 'sails' ? 1 + 0.4 * (1 - 0.88 ** level) : 1 + 0.08 * level

/** Effetto dell'umore su velocità e ricarica: da -30% a +10%. */
export const moodFactor = (mood: number) =>
	mood < 50 ? 0.7 + mood * 0.006 : 1 + (mood - 50) * 0.002

/** Punti guadagnati arrivando a un livello: 3 al secondo, poi sempre di più fino ai 7 del decimo, e da lì sempre 7. */
export const pointsGained = (level: number) => 2 + Math.ceil(Math.min(level, 10) / 2)

export function totalPoints(level: number) {
	let total = BASE_POINTS
	for (let l = 2; l <= level; l++) total += pointsGained(l)
	return total
}

export function pointsFor(category: CategoryId, level: number): StatPoints {
	const total = totalPoints(level)
	const { split } = CATEGORIES[category]
	const life = Math.round(total * split.life)
	const attack = Math.round(total * split.attack)
	return { life, attack, hold: total - life - attack }
}

/** Lunghezza dello scafo in unità di mondo. */
export const shipLength = (level: number) => 7 + Math.min(level, MAX_LOOK_LEVEL) * 0.9

/** Raggio di ingombro, l'unica misura che serve a ogni passo per ogni coppia di navi. */
export const radiusOf = ({ category, level }: { category: CategoryId; level: number }) =>
	category === 'tower' ? 4 : shipLength(level) * 0.42 * (CATEGORIES[category].beast?.bulk ?? 1)

/** Per le prove: una stiva che non si riempie mai. */
export const ENDLESS_HOLD = 1_000_000

/** Spazio occupato dal carico, a unità intere come in stiva. */
const weightOf = (cargo: Goods) => GOOD_IDS.reduce((sum, id) => sum + (cargo[id] > 0 ? Math.ceil(cargo[id]) * GOODS[id].size : 0), 0)

/** Quanto rallenta una nave con la stiva piena. */
const HEAVIEST = 0.1

/** La parte di velocità che resta con questo carico: a stiva piena un decimo in meno. */
export const underLoad = (load: number) => 1 - HEAVIEST * Math.min(1, Math.max(0, load))

/** Cannoni su ogni fianco, dalla barca al vascello a tre ponti. Oltre l'ultimo aspetto della nave non aumentano. */
const BROADSIDES = [2, 3, 4, 5, 6, 7, 10, 12, 18, 21]

/** Quanti cannoni ha una nave per fianco: gli stessi che si vedono sul modello e che sparano insieme. I mercantili ne portano la metà. */
export const cannonsOf = (category: CategoryId, level: number) => {
	const most = BROADSIDES[Math.min(level, MAX_LOOK_LEVEL) - 1]
	return category === 'cargo' ? Math.ceil(most / 2) : most
}

export function statsFor(ship: {
	level: number
	category: CategoryId
	points: StatPoints
	gear?: Gear
	mood?: number
	boundless?: boolean
	/** Ciò che ha a bordo: più pesa, più la nave è lenta. */
	cargo?: Goods
	ammo?: AmmoId
}): ShipStats {
	const { level, points, category, gear = NO_GEAR, mood = 50, cargo } = ship
	const spirit = moodFactor(mood)
	const { beast } = CATEGORIES[category]
	const shot = AMMO[ship.ammo ?? 'ball']
	/** Quanto pesa una bordata intera: con più cannoni si divide in più colpi. */
	const battery = 2 + Math.floor(level / 3)
	const cannons = category === 'tower' ? battery : cannonsOf(category, level)
	const range = 22.5 + Math.min(level, 10) * 1.5
	const room = 20 + points.hold * 10
	return {
		maxHp: Math.round((60 + points.life * 14) * gearBonus('hull', gear.hull) * gearBonus('armour', gear.armour) * (beast?.tough ?? CATEGORIES[category].tough ?? 1)),
		damage: (4 + points.attack) * gearBonus('guns', gear.guns) * shot.damage * ((battery * (beast?.might ?? 1)) / (beast?.shots ?? cannons)),
		cannons: beast?.shots ?? cannons,
		hold: ship.boundless ? ENDLESS_HOLD : room,
		speed:
			(8.65 + Math.min(level, 10) * 0.1) *
			CATEGORIES[category].speed *
			gearBonus('sails', gear.sails) *
			spirit *
			(cargo && !beast ? underLoad(weightOf(cargo) / room) : 1),
		range: (range * (beast?.reach ?? 1) + (category === 'tower' ? 6 : 0)) * shot.range,
		radius: radiusOf(ship),
		reload: 2.6 / spirit,
	}
}

/** Danno di una bordata intera andata a segno. */
export const attackOf = (stats: ShipStats) => Math.round(stats.damage * stats.cannons)

/** Quanto oltre la propria zona un cacciatore avvista un mercantile. */
export const HUNT_MARGIN = 15

/** Da questo livello in su, contato dal primo mare, le navi attaccano chi entra nella loro zona. */
export const AGGRESSIVE_LEVEL = 9
/** Navi che assaltano i mercantili di passaggio nella loro zona. */
export const isHunter = (ship: { category: CategoryId; fierce?: boolean; guards?: number | null }) =>
	!ship.guards && !!ship.fierce && ship.category !== 'cargo' && ship.category !== 'tower' && !isBeast(ship.category)

export const chaseSeconds = (level: number) => 6 + level * 3

/** Fin dove una nave vede attraverso la nebbia. */
export const visionOf = (ship: { level: number; category: CategoryId }) =>
	(50 + 2.5 * Math.min(ship.level, 12)) * (ship.category === 'cargo' ? 0.8 : 1)

type IslandData = Omit<Island, 'name' | 'sea' | 'radius' | 'land'> & {
	/** Cerchi di terra rispetto al centro: x, z, raggio. */
	shape: [number, number, number][]
}

export const makeIsland = ({ shape, ...data }: IslandData): Omit<Island, 'name' | 'sea'> => ({
	...data,
	radius: Math.max(...shape.map(([x, z, r]) => Math.hypot(x, z) + r)),
	land: shape.map(([x, z, r]): Circle => ({ x: data.center.x + x, z: data.center.z + z, r })),
})

/** Nomi e posto nel mondo arrivano quando nasce la partita. */
export const ISLANDS: Omit<Island, 'name' | 'sea'>[] = [
	makeIsland({
		id: 1,
		biome: 'farm',
		center: { x: -285, z: 235 },
		shape: [[0, 0, 36], [-32, 8, 28], [30, -10, 30], [-8, -28, 26], [12, 26, 24], [-54, -6, 18], [54, -20, 18]],
	}),
	makeIsland({
		id: 2,
		biome: 'forest',
		center: { x: 225, z: 290 },
		shape: [[0, 0, 38], [-34, -8, 30], [34, 6, 30], [-6, 30, 28], [10, -30, 26], [-60, 6, 20], [60, -14, 20]],
	}),
	makeIsland({
		id: 3,
		biome: 'mountain',
		center: { x: 130, z: -250 },
		shape: [[0, 0, 46], [-42, 10, 34], [44, 8, 36], [10, -36, 32], [-20, 34, 28], [26, 38, 26], [-72, -6, 24], [76, -10, 24]],
	}),
	makeIsland({
		id: 4,
		biome: 'rock',
		center: { x: -345, z: -250 },
		shape: [[0, 0, 22], [16, 12, 13], [-14, -10, 14]],
	}),
]

/** Il molo sta appena al largo della costa, nella direzione data dal centro dell'isola. */
export function dockAt(isle: Omit<Island, 'name' | 'sea'>, bearing: number): Point {
	const at = (r: number) => ({
		x: isle.center.x + Math.sin(bearing) * r,
		z: isle.center.z + Math.cos(bearing) * r,
	})
	let r = isle.radius + 20
	while (shoreDistance([isle], at(r)) > 9) r -= 0.5
	return at(r)
}

type PortData = Omit<Port, 'far' | 'sea' | 'name' | 'chest' | 'stock' | 'levels' | 'truceUntil' | 'garrison' | 'share' | 'crafts' | 'refit' | 'shelf' | 'goal' | 'workshop' | 'pace' | 'quality' | 'dock' | 'dockHeading' | 'safeRadius' | 'vision' | 'buys' | 'sells'> &
	Partial<Pick<Port, 'safeRadius' | 'vision'>> & {
		/** Direzione del molo vista dal centro dell'isola: 0 verso +z, cresce verso +x. */
		bearing: number
	}

const port = ({ bearing, ...data }: PortData): Omit<Port, 'far' | 'sea' | 'name' | 'chest' | 'stock' | 'levels' | 'truceUntil' | 'garrison' | 'share' | 'crafts' | 'refit' | 'shelf' | 'goal' | 'workshop' | 'pace' | 'quality' | 'buys' | 'sells'> => ({
	safeRadius: SAFE_RADIUS,
	vision: 80,
	...data,
	dock: dockAt(ISLANDS.find(i => i.id === data.islandId)!, bearing),
	dockHeading: bearing,
})

const NOTHING = { shipyard: false, makes: null, turns: null, step: null, prices: {} }

export const PORTS = [
	port({
		...NOTHING,
		id: 1,
		islandId: 1,
		bearing: 0.75,
		owner: 'player',
		defence: { level: 1, towers: 1, ships: [] },
		specialty: { name: 'Viveri', effect: 'Cibo e acqua costano meno' },
		demand: ['grain', 'flour', 'biscuit', 'plank'],
		prices: { food: 2, water: 1 },
		income: 4,
		chestSize: 60,
		makes: { good: 'cane', perMinute: 12 },
		step: { from: { cane: 2 }, to: 'rum', perMinute: 2.4 },
		storeSize: 80,
	}),
	port({
		...NOTHING,
		id: 5,
		islandId: 1,
		bearing: -1.35,
		owner: 'enemy',
		defence: { level: 1, towers: 1, ships: [] },
		specialty: { name: 'Granai', effect: 'Il cibo costa pochissimo, e qui cresce il grano' },
		demand: ['plank', 'ration', 'jewel'],
		prices: { food: 1 },
		income: 4,
		chestSize: 80,
		makes: { good: 'grain', perMinute: 10 },
		step: { from: { grain: 2 }, to: 'flour', perMinute: 3 },
		storeSize: 80,
	}),
	port({
		...NOTHING,
		id: 2,
		islandId: 2,
		bearing: -1.9,
		owner: 'enemy',
		defence: { level: 2, towers: 1, ships: ['ward'] },
		specialty: { name: 'Bacino e distilleria', effect: 'Riparazioni e rum costano meno' },
		demand: ['wood', 'iron', 'plank', 'cannon', 'cotton', 'cloth'],
		prices: { repair: 0.2, rum: 4 },
		income: 8,
		chestSize: 160,
		shipyard: true,
		turns: { from: 'cane', to: 'rum', ratio: 2, perMinute: 6 },
		step: { from: { biscuit: 1, rum: 1 }, to: 'ration', perMinute: 2 },
		storeSize: 120,
	}),
	port({
		...NOTHING,
		id: 6,
		islandId: 2,
		bearing: 0.1,
		owner: 'enemy',
		defence: { level: 3, towers: 1, ships: ['bomb'] },
		specialty: { name: 'Segheria', effect: 'Il legname costa meno' },
		demand: ['biscuit', 'ingot', 'ration'],
		prices: { wood: 2 },
		income: 8,
		chestSize: 160,
		makes: { good: 'wood', perMinute: 8 },
		step: { from: { wood: 2 }, to: 'plank', perMinute: 3 },
		storeSize: 120,
	}),
	port({
		...NOTHING,
		id: 7,
		islandId: 2,
		bearing: 1.75,
		owner: 'enemy',
		defence: { level: 3, towers: 2, ships: [] },
		specialty: { name: 'Sorgente', effect: "L'acqua costa pochissimo" },
		demand: ['plank', 'ration'],
		prices: { water: 0.5 },
		income: 9,
		chestSize: 180,
		makes: { good: 'water', perMinute: 14 },
		step: { from: { flour: 1 }, to: 'biscuit', perMinute: 4 },
		storeSize: 120,
	}),
	port({
		...NOTHING,
		id: 3,
		islandId: 3,
		bearing: -0.45,
		owner: 'enemy',
		defence: { level: 5, towers: 2, ships: ['ward'] },
		specialty: { name: 'Arsenale', effect: 'Equipaggiamenti scontati del 25%, e una fonderia di cannoni' },
		demand: ['wood', 'iron', 'plank', 'cannon', 'cloth', 'bullion'],
		prices: { gear: 0.75 },
		income: 20,
		chestSize: 500,
		shipyard: true,
		turns: { from: 'ingot', to: 'cannon', ratio: 4, perMinute: 1 },
		storeSize: 200,
	}),
	port({
		...NOTHING,
		id: 8,
		islandId: 3,
		bearing: 0.95,
		owner: 'enemy',
		defence: { level: 6, towers: 1, ships: ['bomb'] },
		specialty: { name: 'Miniera', effect: 'Il ferro costa meno' },
		demand: ['biscuit', 'plank', 'ration'],
		prices: { iron: 5 },
		income: 16,
		chestSize: 400,
		makes: { good: 'iron', perMinute: 6 },
		step: { from: { iron: 2 }, to: 'ingot', perMinute: 2.4 },
		storeSize: 160,
	}),
	port({
		...NOTHING,
		id: 9,
		islandId: 3,
		bearing: 2.3,
		owner: 'enemy',
		defence: { level: 6, towers: 2, ships: ['ward'] },
		specialty: { name: 'Grande distilleria', effect: 'Il rum costa meno' },
		demand: ['biscuit', 'ingot', 'nugget', 'cloth'],
		prices: { rum: 4 },
		income: 18,
		chestSize: 450,
		turns: { from: 'cane', to: 'rum', ratio: 2, perMinute: 12 },
		storeSize: 200,
	}),
	port({
		...NOTHING,
		id: 10,
		islandId: 3,
		bearing: -1.75,
		owner: 'enemy',
		defence: { level: 4, towers: 1, ships: ['ward'] },
		specialty: { name: 'Piantagione', effect: 'La canna da zucchero costa meno' },
		demand: ['flour', 'biscuit', 'ration'],
		prices: { cane: 1 },
		income: 14,
		chestSize: 350,
		makes: { good: 'cane', perMinute: 20 },
		step: { from: { cane: 2 }, to: 'rum', perMinute: 4 },
		storeSize: 200,
	}),
	port({
		...NOTHING,
		id: 4,
		islandId: 4,
		bearing: 0.9,
		owner: 'enemy',
		defence: { level: 5, towers: 1, ships: ['bomb'] },
		specialty: { name: 'Faro e mulini a vento', effect: 'Zona sicura più grande, si vede lontano nella nebbia, e il vento macina il grano' },
		demand: ['biscuit', 'ingot', 'cannon', 'ration', 'jewel'],
		turns: { from: 'grain', to: 'flour', ratio: 2, perMinute: 8 },
		income: 10,
		chestSize: 200,
		safeRadius: 72,
		vision: 190,
		storeSize: 120,
	}),
]

/** Più si è lontani dal porto di partenza, più i nemici sono forti. */
export const ENEMY_SPAWNS: EnemySpawn[] = [
	{ category: 'cargo', level: 1, home: { x: -150, z: 215 }, roam: 45 },
	{ category: 'flagship', level: 1, home: { x: -210, z: 120 }, roam: 45 },
	{ category: 'cargo', level: 1, home: { x: -160, z: 330 }, roam: 45 },
	{ category: 'cargo', level: 2, home: { x: -60, z: 250 }, roam: 45 },
	{ category: 'bomb', level: 2, home: { x: -100, z: 110 }, roam: 45 },
	{ category: 'flagship', level: 2, home: { x: -330, z: 90 }, roam: 45 },
	{ category: 'flagship', level: 3, home: { x: 40, z: 200 }, roam: 45 },
	{ category: 'ward', level: 3, home: { x: -40, z: 400 }, roam: 45 },
	{ category: 'cargo', level: 4, home: { x: -180, z: -36 }, roam: 45 },
	{ category: 'bomb', level: 4, home: { x: 72, z: 72 }, roam: 45 },
	{ category: 'ward', level: 5, home: { x: -350, z: -100 }, roam: 45 },
	{ category: 'flagship', level: 5, home: { x: 260, z: 130 }, roam: 45 },
	{ category: 'flagship', level: 6, home: { x: -20, z: -100 }, roam: 45 },
	{ category: 'bomb', level: 7, home: { x: 330, z: -60 }, roam: 45 },
	{ category: 'flagship', level: 7, home: { x: -150, z: -280 }, roam: 45 },
	{ category: 'ward', level: 8, home: { x: 40, z: -420 }, roam: 45 },
	{ category: 'flagship', level: 9, home: { x: 330, z: -400 }, roam: 45 },
	{ category: 'flagship', level: 9, home: { x: -300, z: -440 }, roam: 45 },
]

export type AbilityId = 'salvage' | 'dash' | 'arms' | 'freight' | 'course'
/** Abilità della nave del giocatore, dal livello indicato in poi. */
export const ABILITIES: Record<AbilityId, { name: string; level: number; effect: string }> = {
	salvage: {
		name: 'Recupero',
		level: 3,
		effect: 'I barili delle navi che affondi arrivano da soli',
	},
	dash: {
		name: 'Scatto',
		level: 4,
		effect: 'Con il pulsante delle vele vai molto più veloce per 5 secondi',
	},
	arms: {
		name: 'Conta dei cannoni',
		level: 5,
		effect: "Toccando un nemico vedi l'attacco e i punti che ha speso",
	},
	freight: {
		name: 'Fiuto da mercante',
		level: 7,
		effect: 'Toccando un nemico vedi oro e merci che porta',
	},
	course: {
		name: 'Rotte rubate',
		level: 9,
		effect: 'Toccando un nemico vedi dove sta andando',
	},
}
/** Vero se la nave è abbastanza esperta. */
export const knowsHow = (ship: { level: number }, id: AbilityId) => ship.level >= ABILITIES[id].level

/** Lo scatto: secondi di durata e di attesa, e quanto si va più veloci. */
export const DASH = { lasts: 5, rest: 60, boost: 1.5 }

export type WarshipId = 'ward' | 'bomb'
export const WARSHIPS: Record<WarshipId, { price: number; use: string }> = {
	ward: { price: 260, use: 'Molto resistente, sta davanti e assorbe i colpi' },
	bomb: { price: 280, use: 'Attacco altissimo ma fragile, spara da dietro' },
}
export const WARSHIP_IDS = Object.keys(WARSHIPS) as WarshipId[]
export const isWarship = (ship: { category: CategoryId }) => ship.category in WARSHIPS

/** Navi da guerra che possono seguire il giocatore, da 1 a 5. */
export const followLimit = (level: number) => Math.max(1, Math.min(5, Math.floor(level / 2)))

export const ABILITY_IDS = Object.keys(ABILITIES) as AbilityId[]
