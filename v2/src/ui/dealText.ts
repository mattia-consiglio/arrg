import { GOODS, isAmmo } from '../sim/data'
import type { Dealer } from '../sim/finder'
import { madeWith } from '../sim/itinerary'
import { lackingOf } from '../sim/materials'
import { balanceOf } from '../sim/production'
import { sellPrice } from '../sim/progress'
import type { GoodId } from '../sim/types'
import { decimal } from './format'

const lower = (id: GoodId) => GOODS[id].name.toLowerCase()

/** Cosa fa un porto con una merce, a parole. */
export function dealText({ port, makes, works, buys, stock }: Dealer, good: GoodId) {
	const made = madeWith(port, good)
	const next = port.step && port.step.from[good] ? port.step.to : null
	const balance = balanceOf(port).find(b => b.good === good)
	return [
		made && balance?.made
			? `ne fa ${decimal(balance.made)} al minuto e ne usa ${decimal(balance.used)} per ${lower(made)}`
			: makes && (balance?.made ? `ne fa ${decimal(balance.made)} al minuto` : next === null && port.step?.to === good ? 'può farla, se costruisci la lavorazione' : 'la produce'),
		made && !balance?.made ? `la lavora e ne fa ${lower(made)}` : works && next && !made ? `ne farebbe ${lower(next)}, se costruisci la lavorazione` : null,
		good === 'ball' && port.owner === 'player' && `ne vende ${Math.floor(port.shelf)}`,
		isAmmo(good) && port.owner === 'player' && lackingOf(port, good) > 0 && `ne mancano ${lackingOf(port, good)} alla sua scorta`,
		buys && !made && !makes && !(isAmmo(good) && port.owner === 'player') && `la compra a ${decimal(sellPrice(good, port))}`,
		stock > 0 && `${stock} in magazzino`,
	]
		.filter(Boolean)
		.join(', ')
}
