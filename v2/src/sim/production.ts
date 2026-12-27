import { GOOD_IDS } from './data'
import type { GoodId, Port, WorksId } from './types'

/** Magazzini e lavorazioni dei porti. Vale uguale a gioco aperto e chiuso. */

type Yard = Pick<Port, 'levels' | 'storeSize' | 'stock' | 'makes' | 'turns'>

export const storeSize = (port: Pick<Yard, 'levels' | 'storeSize'>) =>
	Math.round(port.storeSize * (1 + 0.5 * (port.levels.store - 1)))

const speedOf = (port: Pick<Yard, 'levels'>) => 1 + 0.3 * (port.levels.work - 1)

export const stockUsed = (port: Pick<Yard, 'stock'>) =>
	GOOD_IDS.reduce((sum, id) => sum + port.stock[id], 0)

export const storeSpace = (port: Yard) => Math.max(0, storeSize(port) - stockUsed(port))

/** Cosa esce dal porto ogni minuto, se non mancano spazio e materie prime. */
export function outputOf(port: Yard): { good: GoodId; perMinute: number } | null {
	const line = port.makes ?? (port.turns && { good: port.turns.to, perMinute: port.turns.perMinute })
	return line && { good: line.good, perMinute: line.perMinute * speedOf(port) }
}

/** Falso se la produzione è ferma: manca posto o manca la materia prima. */
export const isWorking = (port: Yard) =>
	(!port.makes || storeSpace(port) > 0.01) && (!port.turns || port.stock[port.turns.from] > 0.05)

export function produce(port: Yard, seconds: number) {
	const { stock, makes, turns } = port
	const minutes = (seconds / 60) * speedOf(port)
	if (makes) stock[makes.good] += Math.min(makes.perMinute * minutes, storeSpace(port))
	if (turns) {
		const made = Math.min(turns.perMinute * minutes, stock[turns.from] / turns.ratio)
		stock[turns.from] -= made * turns.ratio
		stock[turns.to] += made
	}
}

const WORKS_PRICE: Record<WorksId, number> = { store: 80, work: 120, tower: 240 }

export const worksCost = (id: WorksId, level: number) => Math.round(WORKS_PRICE[id] * 1.6 ** (level - 1))
