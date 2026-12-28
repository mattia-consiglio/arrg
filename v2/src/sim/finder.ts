import { isBeast } from './data'
import type { Game } from './game'
import { needs, makesHere } from './itinerary'
import { distance } from './path'
import type { CategoryId, GoodId, Point, Port } from './types'

/** Cercare sulla mappa. Si trova solo ciò che sta nel mare già esplorato: la nebbia non si aggira. */

export interface Found {
	key: string
	/** Il punto esatto, o il centro della zona in cui si trova. */
	at: Point
	/** Raggio della zona che lo contiene di sicuro, 0 se si sa il punto esatto. */
	r: number
	/** Qualcuno lo vede adesso. */
	seen: boolean
	level: number
	/** Metri dalla nave del giocatore. */
	far: number
}
export interface FoundShip extends Found {
	category: CategoryId
	shipId: number
	/** Il porto che difende. */
	guards: string | null
}
export interface FoundLair extends Found {
	lairId: number
	/** Chi c'è, o chi tornerà. Null se non si sa ancora. */
	category: CategoryId | null
	/** Secondi al ritorno, 0 se è già lì. */
	left: number
}

const nearest = <T extends Found>(list: T[]) => list.sort((a, b) => a.far - b.far)
const farFrom = (game: Game) => {
	const from = game.player ?? game.nearestPort().dock
	return (at: Point) => distance(from, at)
}

/** Navi nemiche e difese dei porti nel mare conosciuto. */
export function enemyShips(game: Game): FoundShip[] {
	const far = farFrom(game)
	const { ships, ports } = game.world
	return nearest(
		ships.flatMap(ship => {
			if (ship.owner !== 'enemy' || isBeast(ship.category)) return []
			const seen = game.sees(ship)
			if (!seen && !game.vision.knows(ship.home) && !game.vision.knows(ship)) return []
			const { x, z, r } = game.whereabouts(ship)
			const guards = ports.find(p => p.id === ship.guards)?.name ?? null
			return [{ key: `ship-${ship.id}`, at: { x, z }, r, level: ship.level, far: far({ x, z }), category: ship.category, shipId: ship.id, seen, guards }]
		}),
	)
}

/** I covi conosciuti, con chi li abita o chi ci tornerà. */
export function lairs(game: Game): FoundLair[] {
	const far = farFrom(game)
	return nearest(
		game.world.lairs.flatMap(lair => {
			if (!game.vision.knows(lair)) return []
			const who = game.lairs.resident(lair)
			const beast = game.ship(lair.shipId)
			const { x, z, r } = beast ? game.whereabouts(beast) : { ...lair, r: 0 }
			return [{
				key: `lair-${lair.id}`,
				lairId: lair.id,
				at: { x, z },
				r,
				seen: !!beast && game.sees(beast),
				level: who?.level ?? lair.next?.level ?? lair.level,
				far: far({ x, z }),
				category: who?.category ?? null,
				left: lair.shipId === null ? Math.max(0, lair.left) : 0,
			}]
		}),
	)
}

export interface Dealer {
	port: Port
	/** Il porto si è già visto: di uno mai visto non si sa cosa fa. */
	makes: boolean
	/** La lavora adesso, oppure la compra e basta. */
	works: boolean
	buys: boolean
	stock: number
}

/** Chi ha a che fare con una merce, tra i porti già visti: prima quelli del giocatore. */
export function dealers(game: Game, good: GoodId): Dealer[] {
	return game.world.ports
		.filter(port => port.owner === 'player' || game.vision.knows(port.dock))
		.map(port => ({
			port,
			// Un passaggio non ancora costruito conta comunque: è lì che si può fare.
			makes: makesHere(port).includes(good) || port.step?.to === good,
			works: needs(port, good) || !!port.step?.from[good],
			buys: port.buys.includes(good),
			stock: port.owner === 'player' ? Math.floor(port.stock[good]) : 0,
		}))
		.filter(d => d.makes || d.works || d.buys || d.stock)
		.sort((a, b) => Number(b.port.owner === 'player') - Number(a.port.owner === 'player'))
}

/** Le filiere del gioco, dalla materia prima al prodotto finito, senza quelle che in questo mare non esistono. */
export const CHAINS: GoodId[][] = [
	['cane', 'rum', 'ration'],
	['grain', 'flour', 'biscuit', 'ration'],
	['wood', 'plank'],
	['iron', 'ingot', 'cannon'],
	['iron', 'ingot', 'ball'],
	['water'],
	['cotton', 'cloth'],
	['nugget', 'bullion', 'jewel'],
]

/** Da cosa si ricava una merce, ovunque la si lavori. */
export function recipeOf(game: Game, good: GoodId): GoodId[] {
	for (const { turns, step, crafts } of game.world.ports) {
		if (turns?.to === good) return [turns.from]
		const craft = [step, ...crafts].find(c => c?.to === good)
		if (craft) return Object.keys(craft.from) as GoodId[]
	}
	return []
}
