import {
	CATEGORIES,
	GEAR,
	MAX_STAT_SHARE,
	PRICES,
	SELL_SHARE,
	statsFor,
	SUPPLIES,
	SUPPLY_IDS,
	totalPoints,
} from './data'
import type { CategoryId, GearId, Island, Prices, Ship, StatPoints, Supplies, SupplyId } from './types'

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

// --- Compravendita ---

/** Unità da comprare (positive) o da vendere (negative) per ogni merce. */
export type Trade = Supplies

export const NO_TRADE: Trade = { food: 0, water: 0, rum: 0 }

/** Unità intere a bordo: una razione iniziata occupa ancora il suo posto. */
export const unitsOf = (supplies: Supplies, id: SupplyId) => Math.ceil(supplies[id])

/** Oro da pagare, negativo se si incassa. Arrotonda sempre a favore del porto. */
export function tradeCost(trade: Trade, port: Port) {
	const prices = pricesAt(port)
	return Math.ceil(
		SUPPLY_IDS.reduce(
			(sum, id) => sum + trade[id] * prices[id] * (trade[id] < 0 ? SELL_SHARE : 1),
			0,
		),
	)
}

export function canTrade(ship: Ship, trade: Trade, port: Port) {
	const change = SUPPLY_IDS.reduce((sum, id) => sum + trade[id], 0)
	return (
		SUPPLY_IDS.every(id => Number.isInteger(trade[id]) && trade[id] >= -unitsOf(ship.supplies, id)) &&
		// Una stiva già troppo piena si può sempre alleggerire.
		(change <= 0 || cargoUsed(ship.supplies) + change <= statsFor(ship).hold) &&
		tradeCost(trade, port) <= ship.gold
	)
}

/** Il massimo che si può comprare di una merce senza toccare il resto dello scambio. */
export function mostOf(id: SupplyId, ship: Ship, trade: Trade, port: Port) {
	let low = trade[id]
	let high = Math.max(low, statsFor(ship).hold)
	while (low < high) {
		const middle = Math.ceil((low + high) / 2)
		if (canTrade(ship, { ...trade, [id]: middle }, port)) low = middle
		else high = middle - 1
	}
	return low
}

/** Minuti di mare prima che finisca la prima provvista. */
export const enduranceOf = (ship: Pick<Ship, 'level' | 'supplies'>) =>
	Math.min(...SUPPLY_IDS.map(id => ship.supplies[id] / supplyUse(ship.level, id)))

/**
 * Le provviste che mancano per navigare `minutes` minuti, nelle giuste proporzioni.
 * Se oro o stiva non bastano, riduce la durata invece di togliere una sola merce.
 */
export function provisionsFor(minutes: number, ship: Ship, port: Port): Trade {
	for (let m = minutes; m > 0; m--) {
		const trade = { ...NO_TRADE }
		for (const id of SUPPLY_IDS)
			trade[id] = Math.max(0, Math.ceil(supplyUse(ship.level, id) * m) - unitsOf(ship.supplies, id))
		if (canTrade(ship, trade, port)) return trade
	}
	return { ...NO_TRADE }
}

export const conquestXp = (level: number) => xpForSinking(level) * 3
