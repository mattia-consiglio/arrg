import { AMMO_IDS, cannonsOf } from './data'
import { lackingOf } from './materials'
import type { AmmoId, GoodId, Goods, Port, Ship, WorkshopId } from './types'

/** Le palle di cannone: da cosa si ricavano, quante tenerne e chi le porta. Il danno e la gittata sono in `AMMO`. */

/** Bordate a bordo con cui si esce da un porto, se non si sceglie altro. */
export const QUOTA = 12
/** Palle che un porto tiene per sé, se non si sceglie altro. */
export const GOAL = 120
/** Le bordate con cui si vara una nave da guerra. */
export const OUTFIT = 6
/** Quelle a bordo di una nemica: se affonda, metà resta a galla. */
export const FOE_OUTFIT = 3
export const BALLS_PER_INGOT = 24
/** Parte di vita che costa una bordata di pezzi di scafo, e sotto cui non si strappa più niente. */
export const HULL_PRICE = 0.04
export const HULL_LEAST = 0.3

/** Quante palle, di ogni tipo insieme. */
export const ammoIn = (goods: Goods) => AMMO_IDS.reduce((sum, id) => sum + Math.floor(goods[id]), 0)

/** Le palle da usare: quelle preferite, o le migliori che ci sono. */
export const pickAmmo = (goods: Goods, prefers?: AmmoId): AmmoId | null =>
	prefers && goods[prefers] >= 1 ? prefers : (AMMO_IDS.find(id => goods[id] >= 1) ?? null)

/** Palle per tante bordate intere. */
export const ballsFor = (ship: Pick<Ship, 'category' | 'level'>, volleys: number) => cannonsOf(ship.category, ship.level) * volleys

/** Quante palle si ricavano in mare da una merce della stiva, che va persa. Mai più spazio di quello che libera. */
export const SCRAPPED: Partial<Record<GoodId, { to: AmmoId; many: number }>> = {
	wood: { to: 'scrap', many: 3 },
	plank: { to: 'scrap', many: 8 },
	rum: { to: 'scrap', many: 2 },
	iron: { to: 'scrap', many: 6 },
	ingot: { to: 'bound', many: 8 },
	cannon: { to: 'bound', many: 32 },
}

/** Le palle di fortuna fatte in porto: con calma ne escono di più. */
export const WORKSHOP: Record<WorkshopId, { from: GoodId[]; to: AmmoId; many: number }> = {
	wood: { from: ['wood'], to: 'scrap', many: 5 },
	iron: { from: ['iron'], to: 'scrap', many: 10 },
	both: { from: ['wood', 'iron'], to: 'bound', many: 16 },
}
/** Volte al minuto. */
const WORKSHOP_PACE = 4

/** Palle che gli altri mercanti lasciano in vendita: bastano a difendersi, non a fare una guerra. */
export const shelfSize = ({ defence }: Pick<Port, 'defence'>) => 40 + 20 * defence.level
/** Parte dello scaffale che torna ogni minuto. */
const SHELF_PACE = 0.1

/** Il lavoro di un porto attorno alle palle. Vale uguale a gioco aperto e chiuso. */
export function runArms(port: Port, seconds: number) {
	const minutes = seconds / 60
	const most = shelfSize(port)
	port.shelf = Math.min(most, port.shelf + most * SHELF_PACE * minutes)
	port.refit = Math.max(0, port.refit - seconds)
	if (!port.workshop) return
	const { from, to, many } = WORKSHOP[port.workshop]
	const times = Math.min(WORKSHOP_PACE * port.pace * minutes, lackingOf(port, to) / many, ...from.map(id => port.stock[id]))
	for (const id of from) port.stock[id] -= times
	port.stock[to] += times * many
}

/** Sposta palle da un magazzino a una stiva finché ne ha `wanted`, dalle migliori. Rende quante ne ha caricate. */
export function restock(from: Goods, to: Goods, wanted: number, space: number) {
	let left = Math.max(0, Math.min(wanted - ammoIn(to), space))
	const asked = left
	for (const id of AMMO_IDS) {
		const moved = Math.min(left, Math.floor(from[id]))
		from[id] -= moved
		to[id] += moved
		left -= moved
	}
	return asked - left
}
