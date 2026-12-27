import { GOODS } from '../sim/data'
import type { Dealer } from '../sim/finder'
import { madeWith } from '../sim/itinerary'
import { sellPrice } from '../sim/progress'
import type { GoodId } from '../sim/types'
import { decimal } from './format'

const lower = (id: GoodId) => GOODS[id].name.toLowerCase()

/** Cosa fa un porto con una merce, a parole. */
export function dealText({ port, makes, works, buys, stock }: Dealer, good: GoodId) {
	const made = madeWith(port, good)
	const next = port.step && port.step.from[good] ? port.step.to : null
	return [
		makes && 'la produce',
		made ? `la lavora e ne fa ${lower(made)}` : works && next ? `ne farebbe ${lower(next)}, se costruisci la lavorazione` : null,
		buys && !made && !makes && `la compra a ${decimal(sellPrice(good, port))}`,
		stock > 0 && `${stock} in magazzino`,
	]
		.filter(Boolean)
		.join(', ')
}
