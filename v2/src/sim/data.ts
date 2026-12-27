import type {
	CategoryId,
	EnemySpawn,
	Gear,
	GearId,
	Island,
	ShipStats,
	StatPoints,
	Goods,
	GoodId,
	Prices,
} from './types'

/**
 * Tutto ciò che si aggiunge al gioco senza scrivere nuove regole sta qui:
 * categorie, valori delle navi, isole e nemici sono righe di dati.
 */

/** Da un'isola alla vicina una nave di livello 1 impiega circa mezzo minuto. */
export const WORLD_SIZE = 900
export const BASE_POINTS = 9
export const POINTS_PER_LEVEL = 3
export const MAX_LOOK_LEVEL = 10
/** Una sola statistica non può superare questa quota dei punti. */
export const MAX_STAT_SHARE = 0.7
const SAFE_RADIUS = 36
/** Secondi di sbarco per conquistare un'isola rimasta senza difensori. */
export const LANDING_SECONDS = 8

interface Category {
	name: string
	/** Quota dei punti statistica, somma 1. */
	split: StatPoints
	speed: number
}

export const CATEGORIES: Record<CategoryId, Category> = {
	flagship: { name: 'Ammiraglia', split: { life: 0.35, attack: 0.35, hold: 0.3 }, speed: 1 },
	cargo: { name: 'Fluyt', split: { life: 0.15, attack: 0.15, hold: 0.7 }, speed: 0.85 },
	bomb: { name: 'Bombarda', split: { life: 0.2, attack: 0.7, hold: 0.1 }, speed: 0.95 },
	ward: { name: 'Vascello', split: { life: 0.65, attack: 0.25, hold: 0.1 }, speed: 0.8 },
	tower: { name: 'Torre', split: { life: 0.65, attack: 0.35, hold: 0 }, speed: 0 },
}

interface Good {
	name: string
	/** Consumo dell'equipaggio rispetto al cibo, 0 se è solo merce. */
	use: number
}

export const GOODS: Record<GoodId, Good> = {
	food: { name: 'Cibo', use: 1 },
	water: { name: 'Acqua', use: 1 },
	rum: { name: 'Rum', use: 0.5 },
	cane: { name: 'Canna da zucchero', use: 0 },
}
/** Prezzi in un porto senza specialità. */
export const PRICES: Prices = { food: 3, water: 2, rum: 7, cane: 2, repair: 0.4, gear: 1 }

/** Vendere rende questa parte del prezzo di acquisto. */
export const SELL_SHARE = 0.5

/** Ciò che l'equipaggio consuma. */
export const SUPPLY_IDS: GoodId[] = ['food', 'water', 'rum']
export const GOOD_IDS: GoodId[] = [...SUPPLY_IDS, 'cane']
export const NO_GOODS: Goods = { food: 0, water: 0, rum: 0, cane: 0 }
export const STARTING_GOODS: Goods = { food: 12, water: 12, rum: 6, cane: 0 }
export const STARTING_MOOD = 80

export const GEAR: Record<GearId, { name: string; effect: string; price: number }> = {
	hull: { name: 'Scafo rinforzato', effect: 'vita', price: 70 },
	guns: { name: 'Batteria navale', effect: 'attacco', price: 80 },
	sails: { name: 'Velatura completa', effect: 'velocità', price: 60 },
}
export const GEAR_IDS: GearId[] = ['hull', 'guns', 'sails']
export const NO_GEAR: Gear = { hull: 0, guns: 0, sails: 0 }

/** Moltiplicatore dato dall'equipaggiamento. Le vele rallentano la crescita, fino a +40%. */
export const gearBonus = (id: GearId, level: number) =>
	id === 'sails' ? 1 + 0.4 * (1 - 0.88 ** level) : 1 + 0.08 * level

/** Effetto dell'umore su velocità e ricarica: da -30% a +10%. */
export const moodFactor = (mood: number) =>
	mood < 50 ? 0.7 + mood * 0.006 : 1 + (mood - 50) * 0.002

export const totalPoints = (level: number) => BASE_POINTS + POINTS_PER_LEVEL * (level - 1)

export function pointsFor(category: CategoryId, level: number): StatPoints {
	const total = totalPoints(level)
	const { split } = CATEGORIES[category]
	const life = Math.round(total * split.life)
	const attack = Math.round(total * split.attack)
	return { life, attack, hold: total - life - attack }
}

/** Lunghezza dello scafo in unità di mondo. */
export const shipLength = (level: number) => 7 + Math.min(level, MAX_LOOK_LEVEL) * 0.9

export function statsFor(ship: {
	level: number
	category: CategoryId
	points: StatPoints
	gear?: Gear
	mood?: number
}): ShipStats {
	const { level, points, category, gear = NO_GEAR, mood = 50 } = ship
	const spirit = moodFactor(mood)
	return {
		maxHp: Math.round((60 + points.life * 14) * gearBonus('hull', gear.hull)),
		damage: (4 + points.attack) * gearBonus('guns', gear.guns),
		cannons: 2 + Math.floor(level / 3),
		hold: 20 + points.hold * 10,
		speed:
			(8.65 + Math.min(level, 10) * 0.1) *
			CATEGORIES[category].speed *
			gearBonus('sails', gear.sails) *
			spirit,
		range: 22.5 + Math.min(level, 10) * 1.5 + (category === 'tower' ? 6 : 0),
		radius: category === 'tower' ? 4 : shipLength(level) * 0.42,
		reload: 2.6 / spirit,
	}
}

/** Danno di una bordata intera andata a segno. */
export const attackOf = (stats: ShipStats) => Math.round(stats.damage * stats.cannons)

/** Quanto oltre la propria zona un cacciatore avvista un mercantile. */
export const HUNT_MARGIN = 15

/** Da questo livello in su le navi attaccano chi entra nella loro zona. */
export const AGGRESSIVE_LEVEL = 9
/** Navi che assaltano i mercantili di passaggio nella loro zona. */
export const isHunter = (ship: { category: CategoryId; level: number; guards?: number | null }) =>
	!ship.guards && ship.level >= AGGRESSIVE_LEVEL && ship.category !== 'cargo' && ship.category !== 'tower'

export const chaseSeconds = (level: number) => 6 + level * 3

/** Il nome proprio arriva da `names.ts` quando nasce la partita. */
export const ISLANDS: Omit<Island, 'name' | 'chest' | 'stock' | 'levels'>[] = [
	{
		id: 1,
		kind: 'Isola fertile',
		owner: 'player',
		biome: 'farm',
		center: { x: -237, z: 200 },
		land: [
			{ x: -242, z: 202, r: 24 },
			{ x: -222, z: 192, r: 18 },
			{ x: -254, z: 184, r: 15 },
		],
		dock: { x: -214, z: 218 },
		dockHeading: 0.75,
		safeRadius: SAFE_RADIUS,
		defence: { level: 1, towers: 1, ships: [] },
		specialty: { name: 'Viveri', effect: 'Cibo e acqua costano meno' },
		prices: { food: 2, water: 1 },
		income: 4,
		chestSize: 60,
		shipyard: false,
		makes: { good: 'cane', perMinute: 12 },
		turns: null,
		storeSize: 80,
	},
	{
		id: 2,
		kind: 'Isola boscosa',
		owner: 'enemy',
		biome: 'forest',
		center: { x: 187, z: 250 },
		land: [
			{ x: 192, z: 254, r: 27 },
			{ x: 170, z: 242, r: 20 },
			{ x: 210, z: 234, r: 17 },
		],
		dock: { x: 146, z: 232 },
		dockHeading: -2,
		safeRadius: SAFE_RADIUS,
		defence: { level: 2, towers: 1, ships: ['ward'] },
		specialty: { name: 'Bacino e distilleria', effect: 'Riparazioni e rum costano meno' },
		prices: { repair: 0.2, rum: 4 },
		income: 8,
		chestSize: 160,
		shipyard: true,
		makes: null,
		turns: { from: 'cane', to: 'rum', ratio: 2, perMinute: 6 },
		storeSize: 120,
	},
	{
		id: 3,
		kind: 'Isola grande',
		owner: 'enemy',
		biome: 'mountain',
		center: { x: 113, z: -213 },
		land: [
			{ x: 113, z: -220, r: 36 },
			{ x: 80, z: -212, r: 23 },
			{ x: 144, z: -200, r: 25 },
			{ x: 118, z: -186, r: 19 },
		],
		dock: { x: 90, z: -182 },
		dockHeading: -0.4,
		safeRadius: SAFE_RADIUS,
		defence: { level: 6, towers: 2, ships: ['ward'] },
		specialty: { name: 'Arsenale', effect: 'Equipaggiamenti scontati del 25%' },
		prices: { gear: 0.75 },
		income: 20,
		chestSize: 500,
		shipyard: true,
		makes: null,
		turns: null,
		storeSize: 200,
	},
	{
		id: 4,
		kind: 'Scoglio',
		owner: 'enemy',
		biome: 'rock',
		center: { x: -287, z: -213 },
		land: [
			{ x: -287, z: -216, r: 14 },
			{ x: -276, z: -206, r: 9 },
		],
		dock: { x: -264, z: -196 },
		dockHeading: 0.9,
		safeRadius: 72,
		defence: { level: 5, towers: 1, ships: ['bomb'] },
		specialty: { name: 'Faro', effect: 'Zona sicura molto più grande' },
		prices: {},
		income: 10,
		chestSize: 200,
		shipyard: false,
		makes: null,
		turns: null,
		storeSize: 60,
	},
]

/** Più si è lontani dal porto di partenza, più i nemici sono forti. */
export const ENEMY_SPAWNS: EnemySpawn[] = [
	{ category: 'cargo', level: 1, home: { x: -150, z: 170 }, roam: 45 },
	{ category: 'flagship', level: 1, home: { x: -190, z: 110 }, roam: 45 },
	{ category: 'cargo', level: 1, home: { x: -130, z: 250 }, roam: 45 },
	{ category: 'cargo', level: 2, home: { x: -60, z: 200 }, roam: 45 },
	{ category: 'bomb', level: 2, home: { x: -90, z: 90 }, roam: 45 },
	{ category: 'flagship', level: 2, home: { x: -260, z: 60 }, roam: 45 },
	{ category: 'flagship', level: 3, home: { x: 30, z: 180 }, roam: 45 },
	{ category: 'ward', level: 3, home: { x: -40, z: 330 }, roam: 45 },
	{ category: 'cargo', level: 4, home: { x: -150, z: -30 }, roam: 45 },
	{ category: 'bomb', level: 4, home: { x: 60, z: 60 }, roam: 45 },
	{ category: 'ward', level: 5, home: { x: -290, z: -90 }, roam: 45 },
	{ category: 'flagship', level: 5, home: { x: 200, z: 110 }, roam: 45 },
	{ category: 'flagship', level: 6, home: { x: 0, z: -90 }, roam: 45 },
	{ category: 'bomb', level: 7, home: { x: 260, z: -40 }, roam: 45 },
	{ category: 'flagship', level: 7, home: { x: -130, z: -230 }, roam: 45 },
	{ category: 'ward', level: 8, home: { x: 60, z: -340 }, roam: 45 },
	{ category: 'flagship', level: 9, home: { x: 250, z: -330 }, roam: 45 },
	{ category: 'flagship', level: 9, home: { x: -250, z: -370 }, roam: 45 },
]

export type AbilityId = 'salvage'
/** Abilità della nave del giocatore, dal livello indicato in poi. */
export const ABILITIES: Record<AbilityId, { name: string; level: number; effect: string }> = {
	salvage: {
		name: 'Recupero',
		level: 3,
		effect: 'I barili delle navi che affondi arrivano da soli',
	},
}
export const ABILITY_IDS = Object.keys(ABILITIES) as AbilityId[]
