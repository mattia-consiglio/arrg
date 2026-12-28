import { AMMO_IDS, FAR_GOODS, isAmmo, LABOUR, MAKER_NEEDS, MATERIALS_FROM, PORT_NEEDS, PRICES, RECIPES, SHIP_NEEDS, WARSHIPS, type WarshipId } from './data'
import { worksCost } from './production'
import { TRADER_PRICE, traderUpgradeCost, warshipUpgradeCost } from './progress'
import type { AmmoId, GoodId, Port, Ship, WorksId } from './types'

/** I materiali che servono per migliorare porti e navi, e quanto oro fanno risparmiare. */

type Needs = typeof PORT_NEEDS.store
type Site = Pick<Port, 'makes' | 'turns' | 'step' | 'far'>
export type Material = [good: GoodId, amount: number]

/** Materiali per arrivare al livello `target`. `far`: quali si possono chiedere tra quelli dal secondo mare in poi. */
export const materialsFor = (needs: Needs, target: number, far: GoodId[] = []): Material[] =>
	needs
		.filter(([good, , from = 1]) => target >= from && (far.includes(good) || !FAR_GOODS.includes(good)))
		.map(([good, amount]) => [good, Math.ceil((amount * (target + 1)) / 2)])

const needsOf = (id: WorksId, { makes, turns, step }: Site): Needs => {
	if (id === 'store' || id === 'tower') return PORT_NEEDS[id]
	const good = id === 'work' ? (makes?.good ?? turns?.to) : step?.to
	return (good && MAKER_NEEDS[good]) || []
}

const farAt = ({ far }: Site) => (far ? FAR_GOODS : [])

/**
 * Le merci lontane che i porti del giocatore sanno fare da soli, dalla materia prima in poi.
 * Un solo porto oltre il varco non basta: chiederle prima fermerebbe tutta la flotta.
 */
export function farGoods(ports: Port[]): GoodId[] {
	const own = ports.filter(p => p.owner === 'player')
	const can = (good: GoodId): boolean =>
		own.some(
			({ makes, turns, step }) =>
				makes?.good === good || (turns?.to === good && can(turns.from)) || (step?.to === good && (Object.keys(step.from) as GoodId[]).every(can)),
		)
	return FAR_GOODS.filter(can)
}

const WORKS: WorksId[] = ['store', 'work', 'step', 'tower']

/** Tutto ciò che un porto può chiedere per crescere. */
export const buildsWith = (port: Site) => [...new Set(WORKS.flatMap(id => materialsFor(needsOf(id, port), Infinity, farAt(port)).map(([good]) => good)))]

/** Materiali per il prossimo livello di una struttura del porto: i primi due livelli costano solo oro. */
export function worksMaterials(id: WorksId, port: Site & Pick<Port, 'levels'>): Material[] {
	const target = port.levels[id] + 1
	return target < MATERIALS_FROM ? [] : materialsFor(needsOf(id, port), target, farAt(port))
}

/** Il valore dei materiali si toglie dal prezzo in oro, ma il lavoro si paga sempre. */
const goldWith = (price: number, materials: Material[]) =>
	Math.max(Math.round(price * LABOUR), Math.round(price - materials.reduce((sum, [good, amount]) => sum + amount * PRICES[good], 0)))

export const worksGold = (id: WorksId, port: Site & Pick<Port, 'levels'>) => goldWith(worksCost(id, port.levels[id]), worksMaterials(id, port))

/** Una nave nuova, al livello 1. */
const newShip = (kind: 'cargo' | WarshipId) => materialsFor(RECIPES[kind === 'cargo' ? 'trader' : kind], 1)
const NEW_SHIPS = (['cargo', 'ward', 'bomb'] as const).flatMap(newShip)

/** Quante palle di un tipo tenere da parte: quelle uguali o migliori contano già per la scorta. */
const ammoReserve = ({ goal, stock }: Pick<Port, 'goal' | 'stock'>, good: AmmoId) =>
	Math.max(0, goal - AMMO_IDS.slice(0, AMMO_IDS.indexOf(good)).reduce((sum, id) => sum + Math.floor(stock[id]), 0))

/** Quanto tenere da parte di una merce: per il miglioramento, o la nave, che ne chiede di più, e per la difesa. */
export const reserveOf = (port: Site & Pick<Port, 'levels' | 'shipyard' | 'goal' | 'stock'>, good: GoodId) =>
	isAmmo(good) ? ammoReserve(port, good) : Math.max(0, ...[...WORKS.flatMap(id => worksMaterials(id, port)), ...(port.shipyard ? NEW_SHIPS : [])].map(([id, amount]) => (id === good ? amount : 0)))

/** Quanto manca alla scorta: per questo c'è sempre posto, anche a magazzino pieno. */
export const lackingOf = (port: Port, good: GoodId) => Math.max(0, Math.ceil(reserveOf(port, good) - port.stock[good]))

/** Oro e materiali per far salire di un livello una nave della flotta. */
export function shipBill({ category, level }: Pick<Ship, 'category' | 'level'>, far: GoodId[]) {
	const kind = category as 'cargo' | WarshipId
	const materials = level + 1 < MATERIALS_FROM ? [] : materialsFor(SHIP_NEEDS[kind], level + 1, far)
	return { materials, gold: goldWith((kind === 'cargo' ? traderUpgradeCost : warshipUpgradeCost)(level), materials) }
}

/** Oro e materiali per rifare una nave perduta, con tutti i suoi livelli. */
export function rebuildBill(kind: 'cargo' | WarshipId, level: number, far: GoodId[]) {
	const total = new Map<GoodId, number>()
	const add = (materials: Material[]) => materials.forEach(([good, amount]) => total.set(good, (total.get(good) ?? 0) + amount))
	add(newShip(kind))
	let gold = Math.round((kind === 'cargo' ? TRADER_PRICE : WARSHIPS[kind].price) * LABOUR)
	for (let l = 1; l < level; l++) {
		const bill = shipBill({ category: kind, level: l }, far)
		add(bill.materials)
		gold += bill.gold
	}
	return { materials: [...total] as Material[], gold }
}

/** Unità intere di una merce in più magazzini. */
export const storedIn = (stores: Port[], good: GoodId) => stores.reduce((sum, { stock }) => sum + Math.floor(stock[good]), 0)

/** Toglie una merce dai magazzini, prima da quello che ne ha di più. Rende ciò che non ha trovato. */
export function takeFrom(stores: Port[], good: GoodId, amount: number) {
	for (const { stock } of [...stores].sort((a, b) => b.stock[good] - a.stock[good])) {
		const taken = Math.min(amount, Math.floor(stock[good]))
		stock[good] -= taken
		amount -= taken
	}
	return amount
}
