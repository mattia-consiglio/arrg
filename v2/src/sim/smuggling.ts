import { GOOD_IDS, GOODS } from './data'
import { DAY, NIGHTFALL } from './monsters'
import { pricesAt, sellPrice } from './progress'
import type { Contact, GoodId, Port, Stop } from './types'

/** Il contrabbando: i mercantili del giocatore commerciano di nascosto con i porti nemici. Qui ci sono solo i conti. */

export interface Standing {
	name: string
	/** Consegne riuscite che servono. */
	from: number
	/** Quanto costa in più comprare, e quanto si perde vendendo. */
	markup: number
	discount: number
	/** Merce in più che il porto è disposto a trattare. */
	extra: number
}
export const STANDINGS: Standing[] = [
	{ name: 'Sconosciuto', from: 0, markup: 0.4, discount: 0.3, extra: 0 },
	{ name: 'Contatto', from: 4, markup: 0.3, discount: 0.2, extra: 0.15 },
	{ name: 'Socio', from: 10, markup: 0.2, discount: 0.1, extra: 0.3 },
]
/** Oltre l'ultimo gradino la fiducia cresce ancora un po': una sola disavventura non fa ricominciare. */
const MOST_TRUST = 12
/** Fiducia persa quando la nave viene scoperta. */
export const DISGRACE = 3
/** Secondi in cui un porto torna disposto a trattare tutta la sua quantità. */
export const RENEWAL = 300
/** Rischio di giorno trattando metà della quantità: cresce con quanto ci si fa notare, e cala col buio. */
const RISK = 0.16
const IN_THE_DARK = 0.4
/** Quanto rende in più un porto conquistato dove si era Soci. */
export const WELCOME = 1.1

/** Quanta parte della quantità del porto usare: più ci si avvicina al limite, più si dà nell'occhio. */
export const DOSES = [1 / 3, 1 / 2, 1]
export const USUAL_DOSE = 1 / 2
export const doseOf = ({ dose }: Pick<Stop, 'dose'>) => dose || USUAL_DOSE

export const NO_CONTACT: Contact = { trust: 0, bought: 0, sold: 0, friend: false }

type Den = Pick<Port, 'contact' | 'defence'>

const standingAt = (trust: number) => STANDINGS.reduce((best, s) => (trust >= s.from ? s : best))
export const standingOf = ({ contact }: Pick<Port, 'contact'>) => standingAt(contact.trust)
/** Il gradino dopo, null da Socio. */
export const nextStanding = ({ contact }: Pick<Port, 'contact'>) => STANDINGS.find(s => s.from > contact.trust) ?? null

/** Spazio di merce che il porto compra, e altrettanto che vende, prima di doversi rifornire. */
export const limitOf = (port: Den) => Math.round((16 + 2 * Math.min(12, port.defence.level)) * (1 + standingOf(port).extra))

/** Ciò che un porto nemico vende sottobanco: quello che produce. */
export const offersOf = ({ makes, turns, step }: Pick<Port, 'makes' | 'turns' | 'step'>): GoodId[] =>
	[makes?.good, turns?.to, step?.to].filter(id => !!id) as GoodId[]
/** Ciò che compra sottobanco. */
export const wantsOf = (port: Port): GoodId[] => {
	const own = offersOf(port)
	return GOOD_IDS.filter(id => port.buys.includes(id) && !own.includes(id))
}

/** Oro per comprare una unità, e per venderla. */
export const smuggledCost = (good: GoodId, port: Port) => pricesAt(port)[good] * (1 + standingOf(port).markup)
export const smuggledPrice = (good: GoodId, port: Port) => sellPrice(good, port) * (1 - standingOf(port).discount)

/** Unità che si possono trattare adesso senza superare la parte scelta. */
export const roomAt = (port: Den, way: 'bought' | 'sold', dose: number, good: GoodId) =>
	Math.max(0, Math.floor((limitOf(port) * dose - port.contact[way]) / GOODS[good].size + 1e-6))

/** Probabilità di essere scoperti a ogni visita. `share`: parte della quantità del porto già usata, da 0 a 1. */
export const riskOf = (share: number, night: boolean) => RISK * (0.5 + Math.min(1, share)) * (night ? IN_THE_DARK : 1)

/** Quanto ci si è fatti notare in un porto, contando ciò che si è trattato da poco. */
export const noticeOf = (port: Den) => Math.max(port.contact.bought, port.contact.sold) / limitOf(port)

export const reward = (contact: Contact) => {
	contact.trust = Math.min(MOST_TRUST, contact.trust + 1)
	if (standingAt(contact.trust) === STANDINGS[STANDINGS.length - 1]) contact.friend = true
}
export const disgrace = (contact: Contact) => {
	contact.trust = Math.max(0, contact.trust - DISGRACE)
}

/** Col tempo il porto si rifornisce e si dimentica della nave. */
export function calm(port: Den, seconds: number) {
	const { contact } = port
	const forgotten = (limitOf(port) * seconds) / RENEWAL
	contact.bought = Math.max(0, contact.bought - forgotten)
	contact.sold = Math.max(0, contact.sold - forgotten)
}

/** Secondi da arrivare dentro la notte, all'inizio e alla fine: la durata del viaggio è una stima. */
const MARGIN = 8
/** Quanto aspettare prima di salpare per arrivare col buio, dopo `travel` secondi di viaggio. */
export function untilDark(time: number, travel: number) {
	const at = (((time + travel - MARGIN) % DAY) + DAY) % DAY
	if (at < NIGHTFALL) return NIGHTFALL - at
	return at + MARGIN * 2 < DAY ? 0 : DAY - at + NIGHTFALL
}
