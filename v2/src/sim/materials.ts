import { FAR_GOODS, LABOUR, MAKER_NEEDS, MATERIALS_FROM, PORT_NEEDS, PRICES, SHIP_NEEDS, type WarshipId } from './data'
import { worksCost } from './production'
import { traderUpgradeCost, warshipUpgradeCost } from './progress'
import type { GoodId, Port, Ship, WorksId } from './types'

/** I materiali che servono per migliorare porti e navi, e quanto oro fanno risparmiare. */

type Needs = typeof PORT_NEEDS.store
type Site = Pick<Port, 'makes' | 'turns' | 'step' | 'far'>
export type Material = [good: GoodId, amount: number]

/** Materiali per arrivare al livello `target`. `far`: ci sono anche quelli del secondo mare. */
export const materialsFor = (needs: Needs, target: number, far = false): Material[] =>
	needs
		.filter(([good, , from = 1]) => target >= from && (far || !FAR_GOODS.includes(good)))
		.map(([good, amount]) => [good, Math.ceil((amount * (target + 1)) / 2)])

const needsOf = (id: WorksId, { makes, turns, step }: Site): Needs => {
	if (id === 'store' || id === 'tower') return PORT_NEEDS[id]
	const good = id === 'work' ? (makes?.good ?? turns?.to) : step?.to
	return (good && MAKER_NEEDS[good]) || []
}

const WORKS: WorksId[] = ['store', 'work', 'step', 'tower']

/** Tutto ciò che un porto può chiedere per crescere. */
export const buildsWith = (port: Site) => [...new Set(WORKS.flatMap(id => materialsFor(needsOf(id, port), Infinity, port.far).map(([good]) => good)))]

/** Materiali per il prossimo livello di una struttura del porto: i primi due livelli costano solo oro. */
export function worksMaterials(id: WorksId, port: Site & Pick<Port, 'levels'>): Material[] {
	const target = port.levels[id] + 1
	return target < MATERIALS_FROM ? [] : materialsFor(needsOf(id, port), target, port.far)
}

/** Il valore dei materiali si toglie dal prezzo in oro, ma il lavoro si paga sempre. */
const goldWith = (price: number, materials: Material[]) =>
	Math.max(Math.round(price * LABOUR), Math.round(price - materials.reduce((sum, [good, amount]) => sum + amount * PRICES[good], 0)))

export const worksGold = (id: WorksId, port: Site & Pick<Port, 'levels'>) => goldWith(worksCost(id, port.levels[id]), worksMaterials(id, port))

/** Quanto tenere da parte di una merce per il prossimo miglioramento che ne chiede di più. */
export const reserveOf = (port: Site & Pick<Port, 'levels'>, good: GoodId) =>
	Math.max(0, ...WORKS.flatMap(id => worksMaterials(id, port).map(([id, amount]) => (id === good ? amount : 0))))

/** Quanto manca alla scorta: per questo c'è sempre posto, anche a magazzino pieno. */
export const lackingOf = (port: Port, good: GoodId) => Math.max(0, Math.ceil(reserveOf(port, good) - port.stock[good]))

/** Oro e materiali per far salire di un livello una nave della flotta. */
export function shipBill({ category, level }: Pick<Ship, 'category' | 'level'>, far: boolean) {
	const kind = category as 'cargo' | WarshipId
	const materials = level + 1 < MATERIALS_FROM ? [] : materialsFor(SHIP_NEEDS[kind], level + 1, far)
	return { materials, gold: goldWith((kind === 'cargo' ? traderUpgradeCost : warshipUpgradeCost)(level), materials) }
}
