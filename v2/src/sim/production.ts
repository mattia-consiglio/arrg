import { GOOD_IDS, GOODS } from './data'
import type { GoodId, Goods, Port, Step, WorksId } from './types'

/** Magazzini e lavorazioni dei porti. Vale uguale a gioco aperto e chiuso. */

type Yard = Pick<Port, 'levels' | 'storeSize' | 'stock' | 'makes' | 'turns' | 'step' | 'share'>

export const storeSize = (port: Pick<Yard, 'levels' | 'storeSize'>) =>
	Math.round(port.storeSize * (1 + 0.5 * (port.levels.store - 1)))

const speedAt = (level: number) => 1 + 0.3 * (level - 1)

export const stockUsed = (port: Pick<Yard, 'stock'>) =>
	GOOD_IDS.reduce((sum, id) => sum + port.stock[id] * GOODS[id].size, 0)

export const storeSpace = (port: Yard) => Math.max(0, storeSize(port) - stockUsed(port))

export interface Output {
	good: GoodId
	perMinute: number
	/** Ingredienti per ogni unità, vuoto per una materia prima. */
	from: [GoodId, number][]
}

const entries = (goods: Partial<Goods>) => Object.entries(goods) as [GoodId, number][]

/** La produzione principale del porto, se non mancano spazio e materie prime. */
export function outputOf({ makes, turns, levels }: Yard): Output | null {
	const speed = speedAt(levels.work)
	if (makes) return { good: makes.good, perMinute: makes.perMinute * speed, from: [] }
	return turns && { good: turns.to, perMinute: turns.perMinute * speed, from: [[turns.from, turns.ratio]] }
}

const outputOfStep = ({ from, to, perMinute }: Step, level: number, share: number): Output => ({
	good: to,
	perMinute: perMinute * speedAt(level) * share,
	from: entries(from),
})

/** Il passaggio successivo, al livello indicato. Null se il porto non ne ha o non è costruito. */
export const stepOf = ({ step, levels, share }: Yard, level = levels.step) =>
	step && level ? outputOfStep(step, level, share) : null

const outputsOf = (port: Yard) => [outputOf(port), stepOf(port)].filter(o => !!o)

/**
 * Con ingredienti che arrivano dal mare ogni merce ha la sua parte di magazzino,
 * altrimenti la più veloce lo riempirebbe e fermerebbe tutto il resto.
 */
export function roomFor(port: Yard, good: GoodId) {
	const free = storeSpace(port)
	const [main, step] = [outputOf(port), stepOf(port)]
	if (!step || step.from.every(([id]) => id === main?.good)) return free / GOODS[good].size
	const involved = new Set([main, step].flatMap(o => (o ? [o.good, ...o.from.map(([id]) => id)] : [])))
	const share = storeSize(port) / Math.max(1, involved.size) - port.stock[good] * GOODS[good].size
	return Math.max(0, Math.min(free, share)) / GOODS[good].size
}

/** Unità che una lavorazione può fare adesso, con ciò che c'è e lo spazio libero. */
function possible(port: Yard, { good, from }: Output) {
	const inputs = from.map(([id, ratio]) => port.stock[id] / ratio)
	// Ciò che si consuma libera il suo spazio.
	const growth = GOODS[good].size - from.reduce((sum, [id, ratio]) => sum + ratio * GOODS[id].size, 0)
	const room = growth > 0 ? storeSpace(port) / growth : Infinity
	const share = from.length ? Infinity : roomFor(port, good)
	return Math.min(room, share, ...inputs)
}

const isRunning = (port: Yard, output: Output) => output.perMinute > 0 && possible(port, output) > 0.01

/** Falso se la produzione principale è ferma: manca posto o manca la materia prima. */
export function isWorking(port: Yard) {
	const output = outputOf(port)
	return !output || isRunning(port, output)
}

/** Lo stesso per il passaggio successivo: falso anche se non è costruito. */
export function isStepWorking(port: Yard) {
	const output = stepOf(port)
	return !!output && isRunning(port, output)
}

/** L'ingrediente che tiene ferma una lavorazione. */
export const missingFor = (port: Pick<Yard, 'stock'>, output: Output | null) =>
	output?.from.find(([id, ratio]) => port.stock[id] / ratio < 0.02)?.[0] ?? null

export function produce(port: Yard, seconds: number) {
	for (const output of outputsOf(port)) {
		const made = Math.min((output.perMinute * seconds) / 60, possible(port, output))
		for (const [id, ratio] of output.from) port.stock[id] = Math.max(0, port.stock[id] - made * ratio)
		port.stock[output.good] += made
	}
}

const WORKS_PRICE: Record<WorksId, number> = { store: 80, work: 120, step: 200, tower: 240 }

/** Il livello è quello attuale. Il passaggio successivo parte da 0: va costruito. */
export const worksCost = (id: WorksId, level: number) =>
	Math.round(WORKS_PRICE[id] * 1.6 ** (level - (id === 'step' ? 0 : 1)))

/** Livello del giocatore che serve per il prossimo miglioramento, 0 se basta l'oro. */
export const worksLevel = (id: WorksId, { levels, step }: Pick<Yard, 'levels' | 'step'>) =>
	id === 'tower' ? levels.tower + 1 : id === 'step' && step && !levels.step ? (GOODS[step.to].level ?? 1) : 0

export const QUALITIES = ['comune', 'pregiata', 'rara']
/** Ogni 3 livelli di produzione la merce migliora, e si vende più cara. */
export const qualityAt = (level: number) => Math.min(QUALITIES.length - 1, Math.floor(level / 3))
const QUALITY_VALUE = 0.25

/** Il valore di ogni merce, dal migliore dei porti che la producono. */
export function qualities(ports: Port[]): Port['quality'] {
	const best: Port['quality'] = {}
	const mark = (good: GoodId, level: number) => {
		best[good] = Math.max(best[good] ?? 1, 1 + QUALITY_VALUE * qualityAt(level))
	}
	for (const port of ports) {
		if (port.owner !== 'player') continue
		const [main, step] = [outputOf(port), stepOf(port)]
		if (main) mark(main.good, port.levels.work)
		if (step) mark(step.good, port.levels.step)
	}
	return best
}
