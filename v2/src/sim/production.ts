import { GOOD_IDS } from './data'
import type { GoodId, Island, WorksId } from './types'

/** Magazzini e lavorazioni delle isole. Vale uguale a gioco aperto e chiuso. */

type Yard = Pick<Island, 'levels' | 'storeSize' | 'stock' | 'makes' | 'turns'>

export const storeSize = (island: Pick<Yard, 'levels' | 'storeSize'>) =>
	Math.round(island.storeSize * (1 + 0.5 * (island.levels.store - 1)))

const speedOf = (island: Pick<Yard, 'levels'>) => 1 + 0.3 * (island.levels.work - 1)

export const stockUsed = (island: Pick<Yard, 'stock'>) =>
	GOOD_IDS.reduce((sum, id) => sum + island.stock[id], 0)

export const storeSpace = (island: Yard) => Math.max(0, storeSize(island) - stockUsed(island))

/** Cosa esce dall'isola ogni minuto, se non mancano spazio e materie prime. */
export function outputOf(island: Yard): { good: GoodId; perMinute: number } | null {
	const line = island.makes ?? (island.turns && { good: island.turns.to, perMinute: island.turns.perMinute })
	return line && { good: line.good, perMinute: line.perMinute * speedOf(island) }
}

export function produce(island: Yard, seconds: number) {
	const { stock, makes, turns } = island
	const minutes = (seconds / 60) * speedOf(island)
	if (makes) stock[makes.good] += Math.min(makes.perMinute * minutes, storeSpace(island))
	if (turns) {
		const made = Math.min(turns.perMinute * minutes, stock[turns.from] / turns.ratio)
		stock[turns.from] -= made * turns.ratio
		stock[turns.to] += made
	}
}

const WORKS_PRICE: Record<WorksId, number> = { store: 80, work: 120 }

export const worksCost = (id: WorksId, level: number) => Math.round(WORKS_PRICE[id] * 1.6 ** (level - 1))
