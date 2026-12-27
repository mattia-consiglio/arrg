import type { CategoryId, EnemySpawn, Island, ShipStats, StatPoints } from './types'

/**
 * Tutto ciò che si aggiunge al gioco senza scrivere nuove regole sta qui:
 * categorie, valori delle navi, isole e nemici sono righe di dati.
 */

export const WORLD_SIZE = 360
export const BASE_POINTS = 9
export const POINTS_PER_LEVEL = 3
export const MAX_LOOK_LEVEL = 10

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
}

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
}): ShipStats {
	const { level, points, category } = ship
	return {
		maxHp: 60 + points.life * 14,
		damage: 4 + points.attack,
		cannons: 2 + Math.floor(level / 3),
		hold: 20 + points.hold * 10,
		speed: (9 - Math.min(level, 10) * 0.25) * CATEGORIES[category].speed,
		range: 24 + Math.min(level, 10),
		radius: shipLength(level) * 0.42,
		reload: 2.6,
	}
}

/** Da questo livello in su le navi attaccano chi entra nella loro zona. */
export const AGGRESSIVE_LEVEL = 9

export const chaseSeconds = (level: number) => 6 + level * 3

export const ISLANDS: Island[] = [
	{
		id: 1,
		name: 'Fertile',
		owner: 'player',
		biome: 'farm',
		center: { x: -95, z: 80 },
		land: [
			{ x: -100, z: 82, r: 24 },
			{ x: -80, z: 72, r: 18 },
			{ x: -112, z: 64, r: 15 },
		],
		dock: { x: -72, z: 98 },
		dockHeading: 0.75,
	},
	{
		id: 2,
		name: 'Boscosa',
		owner: 'enemy',
		biome: 'forest',
		center: { x: 75, z: 100 },
		land: [
			{ x: 80, z: 104, r: 27 },
			{ x: 58, z: 92, r: 20 },
			{ x: 98, z: 84, r: 17 },
		],
		dock: { x: 34, z: 82 },
		dockHeading: -2,
	},
	{
		id: 3,
		name: 'Grande',
		owner: 'enemy',
		biome: 'mountain',
		center: { x: 45, z: -85 },
		land: [
			{ x: 45, z: -92, r: 36 },
			{ x: 12, z: -84, r: 23 },
			{ x: 76, z: -72, r: 25 },
			{ x: 50, z: -58, r: 19 },
		],
		dock: { x: 22, z: -54 },
		dockHeading: -0.4,
	},
	{
		id: 4,
		name: 'Scoglio',
		owner: 'enemy',
		biome: 'rock',
		center: { x: -115, z: -85 },
		land: [
			{ x: -115, z: -88, r: 14 },
			{ x: -104, z: -78, r: 9 },
		],
		dock: { x: -92, z: -68 },
		dockHeading: 0.9,
	},
]

export const ENEMY_SPAWNS: EnemySpawn[] = [
	{ category: 'cargo', level: 1, home: { x: -28, z: 60 }, roam: 28 },
	{ category: 'flagship', level: 1, home: { x: -50, z: 10 }, roam: 30 },
	{ category: 'cargo', level: 2, home: { x: 20, z: 20 }, roam: 34 },
	{ category: 'bomb', level: 2, home: { x: -10, z: 130 }, roam: 32 },
	{ category: 'flagship', level: 3, home: { x: 110, z: 20 }, roam: 36 },
	{ category: 'ward', level: 4, home: { x: -45, z: -60 }, roam: 32 },
	{ category: 'flagship', level: 6, home: { x: 130, z: -30 }, roam: 34 },
	{ category: 'flagship', level: 9, home: { x: -40, z: -150 }, roam: 36 },
]
