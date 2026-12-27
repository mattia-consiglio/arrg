import {
	CATEGORIES,
	GEAR,
	MAX_STAT_SHARE,
	PRICES,
	statsFor,
	SUPPLIES,
	SUPPLY_IDS,
	totalPoints,
} from './data'
import type { CategoryId, GearId, Island, Prices, Ship, StatPoints, Supplies } from './types'

/** Conti su esperienza, punti, provviste e prezzi. Nessuno di questi cambia lo stato. */

export const xpToNext = (level: number) => Math.round(25 + 50 * level ** 1.6)
export const xpForSinking = (level: number) => Math.round(25 * level ** 1.2)

export const STATS = ['life', 'attack', 'hold'] as const

export const spentPoints = (p: StatPoints) => p.life + p.attack + p.hold
export const freePoints = (ship: Pick<Ship, 'level' | 'points'>) =>
	totalPoints(ship.level) - spentPoints(ship.points)
export const maxPerStat = (level: number) => Math.floor(totalPoints(level) * MAX_STAT_SHARE)

/** Distribuisce i punti liberi seguendo le percentuali della categoria. */
export function autoAssign(category: CategoryId, level: number, points: StatPoints): StatPoints {
	const { split } = CATEGORIES[category]
	const next = { ...points }
	const total = totalPoints(level)
	for (let left = total - spentPoints(points); left > 0; left--) {
		const open = STATS.filter(s => next[s] < maxPerStat(level))
		const most = open.reduce((a, b) =>
			split[b] * total - next[b] > split[a] * total - next[a] ? b : a,
		)
		next[most]++
	}
	return next
}

export const respecCost = (level: number) => 30 * level

/** Spazio occupato in stiva. Le frazioni consumate liberano posto solo a unità intere. */
export const cargoUsed = (supplies: Supplies) =>
	SUPPLY_IDS.reduce((sum, id) => sum + Math.ceil(supplies[id]), 0)

export const crewOf = (level: number) => 6 + level * 2

/** Unità consumate ogni minuto in mare. */
export const supplyUse = (level: number, id: keyof Supplies) =>
	(crewOf(level) / 8) * SUPPLIES[id].use

/** Umore verso cui tende l'equipaggio con ciò che ha a bordo. */
export function moodGoal(supplies: Supplies) {
	return (
		(supplies.food > 0 ? 35 : 0) + (supplies.water > 0 ? 35 : 0) + (supplies.rum > 0 ? 30 : 0)
	)
}

type Port = Pick<Island, 'prices'> | undefined

export const pricesAt = (port: Port): Prices => ({ ...PRICES, ...port?.prices })

export const gearCost = (id: GearId, owned: number, port?: Port) =>
	Math.round(GEAR[id].price * 1.45 ** owned * pricesAt(port).gear)

export const repairCost = (ship: Ship, port?: Port) =>
	Math.ceil(Math.max(0, statsFor(ship).maxHp - ship.hp) * pricesAt(port).repair)

/** Quanto manca per una scorta equilibrata che lascia libera parte della stiva. */
export function restockPlan(ship: Ship, port?: Port) {
	const { hold } = statsFor(ship)
	const prices = pricesAt(port)
	const buy: Supplies = { food: 0, water: 0, rum: 0 }
	let space = hold - cargoUsed(ship.supplies)
	let cost = 0
	for (const id of SUPPLY_IDS) {
		const wanted = Math.floor(hold * SUPPLIES[id].share)
		buy[id] = Math.max(0, Math.min(space, wanted - Math.ceil(ship.supplies[id])))
		space -= buy[id]
		cost += buy[id] * prices[id]
	}
	return { buy, cost }
}

export const conquestXp = (level: number) => xpForSinking(level) * 3
