import {
	CATEGORIES,
	GEAR,
	GOOD_IDS,
	MAX_STAT_SHARE,
	NO_GOODS,
	PRICES,
	isSold,
	MEALS,
	RECIPES,
	SELL_SHARE,
	type RecipeId,
	statsFor,
	GOODS,
	SUPPLY_IDS,
	totalPoints,
	WARSHIPS,
	type WarshipId,
} from './data'
import type { CategoryId, GearId, Port, Prices, Ship, StatPoints, Goods, GoodId } from './types'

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
export const cargoUsed = (cargo: Goods) =>
	GOOD_IDS.reduce((sum, id) => sum + Math.ceil(cargo[id]) * GOODS[id].size, 0)

export const crewOf = (level: number) => 6 + level * 2

/** Unità consumate ogni minuto in mare. */
export const supplyUse = (level: number, id: keyof Goods) =>
	(crewOf(level) / 8) * GOODS[id].use

/** Cibo a bordo, contando ciò che si mangia quando finisce quello fresco. */
export const foodOf = (cargo: Goods) => MEALS.reduce((sum, [id, worth]) => sum + cargo[id] * worth, cargo.food)

/** L'equipaggio mangia `amount` di cibo, cominciando da quello fresco. */
export function eat(cargo: Goods, amount: number) {
	for (const [id, worth] of [['food', 1], ...MEALS] as typeof MEALS) {
		const eaten = Math.min(cargo[id], amount / worth)
		cargo[id] -= eaten
		amount -= eaten * worth
	}
}

/** Le razioni da viaggio tengono alto il morale anche senza rum. */
const cheers = (cargo: Goods) => cargo.rum > 0 || cargo.ration > 0

/** Umore verso cui tende l'equipaggio con ciò che ha a bordo. */
export const moodGoal = (cargo: Goods) =>
	(foodOf(cargo) > 0 ? 35 : 0) + (cargo.water > 0 ? 35 : 0) + (cheers(cargo) ? 30 : 0)

type Market = (Pick<Port, 'prices'> & Partial<Pick<Port, 'quality' | 'buys' | 'sells'>>) | undefined

export const pricesAt = (port: Market): Prices => ({ ...PRICES, ...port?.prices })

/** Oro per ogni unità venduta. */
export const sellPrice = (id: GoodId, port: Market) => pricesAt(port)[id] * SELL_SHARE * (port?.quality?.[id] ?? 1)

export const gearCost = (id: GearId, owned: number, port?: Market) =>
	Math.round(GEAR[id].price * 1.45 ** owned * pricesAt(port).gear)

/** `price` è l'oro per ogni punto vita. */
export const repairCost = (ship: Ship, price: number) =>
	Math.ceil(Math.max(0, statsFor(ship).maxHp - ship.hp) * price)

/** Riparare in mare costa di più della media dei porti intorno. */
const SEA_REPAIR = 1.3
export const seaRepairPrice = (ports: NonNullable<Market>[]) =>
	(SEA_REPAIR * ports.reduce((sum, port) => sum + pricesAt(port).repair, 0)) / ports.length

// --- Compravendita ---

/** Unità da comprare (positive) o da vendere (negative) per ogni merce. */
export type Trade = Goods

export const NO_TRADE: Trade = NO_GOODS

/** Unità intere a bordo: una razione iniziata occupa ancora il suo posto. */
export const unitsOf = (cargo: Goods, id: GoodId) => Math.ceil(cargo[id])

/** Oro da pagare, negativo se si incassa. Arrotonda sempre a favore del porto. */
export function tradeCost(trade: Trade, port: Market) {
	const prices = pricesAt(port)
	return Math.ceil(
		GOOD_IDS.reduce(
			(sum, id) => sum + trade[id] * (trade[id] < 0 ? sellPrice(id, port) : prices[id]),
			0,
		),
	)
}

/** Stiva occupata in più dopo lo scambio. */
export const tradeSize = (trade: Trade) => GOOD_IDS.reduce((sum, id) => sum + trade[id] * GOODS[id].size, 0)

export function canTrade(ship: Ship, trade: Trade, port: Market) {
	const change = tradeSize(trade)
	return (
		GOOD_IDS.every(id => (!trade[id] || (trade[id] > 0 ? sellsHere : buysHere)(port, id)) && Number.isInteger(trade[id]) && trade[id] >= -unitsOf(ship.cargo, id)) &&
		// Una stiva già troppo piena si può sempre alleggerire.
		(change <= 0 || cargoUsed(ship.cargo) + change <= statsFor(ship).hold) &&
		tradeCost(trade, port) <= ship.gold
	)
}

/** Vero se il porto ha quella merce da vendere, o la vuole comprare. */
export const sellsHere = (port: Market, id: GoodId) => port?.sells?.includes(id) ?? isSold(id)
export const buysHere = (port: Market, id: GoodId) => port?.buys?.includes(id) ?? true

/** Il massimo che si può comprare di una merce senza toccare il resto dello scambio. */
export function mostOf(id: GoodId, ship: Ship, trade: Trade, port: Market) {
	let low = trade[id]
	let high = Math.max(low, statsFor(ship).hold)
	while (low < high) {
		const middle = Math.ceil((low + high) / 2)
		if (canTrade(ship, { ...trade, [id]: middle }, port)) low = middle
		else high = middle - 1
	}
	return low
}

/** Finché ci sono razioni il rum non serve. */
const supplyLeft = (cargo: Goods, id: GoodId) => (id === 'food' ? foodOf(cargo) : id === 'rum' && cargo.ration > 0 ? Infinity : cargo[id])

/** Minuti di mare prima che finisca la prima provvista. */
export const enduranceOf = (ship: Pick<Ship, 'level' | 'cargo'>) =>
	Math.min(...SUPPLY_IDS.map(id => supplyLeft(ship.cargo, id) / supplyUse(ship.level, id)))

/**
 * Le provviste che mancano per navigare `minutes` minuti, nelle giuste proporzioni.
 * Se oro o stiva non bastano, riduce la durata invece di togliere una sola merce.
 */
export function provisionsFor(minutes: number, ship: Ship, port: Market): Trade {
	for (let m = minutes; m > 0; m--) {
		const trade = { ...NO_TRADE }
		for (const id of SUPPLY_IDS)
			trade[id] = Math.max(0, Math.ceil(supplyUse(ship.level, id) * m - supplyLeft(ship.cargo, id)))
		if (canTrade(ship, trade, port)) return trade
	}
	return { ...NO_TRADE }
}

/** Un mostro insegna più di una nave dello stesso livello. */
export const xpForBeast = (level: number) => Math.round(xpForSinking(level) * 1.6)

export const conquestXp = (level: number) => xpForSinking(level) * 3

/** Prezzo di un mercantile al cantiere: nasce sempre al livello 1. */
export const TRADER_PRICE = 220
/** Per portarlo dal livello indicato a quello dopo. */
export const traderUpgradeCost = (level: number) => 60 + 40 * level
export const warshipUpgradeCost = (level: number) => 80 + 50 * level

/** Ciò che è costata una nave, livelli compresi. */
const paidFor = (category: 'cargo' | WarshipId, level: number) => {
	let paid = category === 'cargo' ? TRADER_PRICE : WARSHIPS[category].price
	for (let l = 1; l < level; l++) paid += (category === 'cargo' ? traderUpgradeCost : warshipUpgradeCost)(l)
	return paid
}
/** Vendendo una nave torna il prezzo di acquisto, più metà di ogni miglioramento. */
export function shipWorth(category: 'cargo' | WarshipId, level: number) {
	const price = paidFor(category, 1)
	return Math.round(price + (paidFor(category, level) - price) * SELL_SHARE)
}
/** Cambiare tipo tiene il livello e costa un terzo della nave nuova. */
export const refitCost = (category: 'cargo' | WarshipId, level: number) => Math.round(paidFor(category, level) / 3)
/** L'oro che vale un carico, ai prezzi normali. */
export const cargoWorth = (cargo: Goods) => Math.floor(GOOD_IDS.reduce((sum, id) => sum + cargo[id] * PRICES[id] * SELL_SHARE, 0))

/** Materiali per portare un oggetto dal livello indicato a quello dopo, o per una nave nuova. */
export function materialsFor(id: RecipeId, owned = 0) {
	const list = Object.entries(RECIPES[id]) as [GoodId, number][]
	return list.map(([good, amount]): [GoodId, number] => [good, Math.ceil(amount * (1 + owned / 2))])
}
