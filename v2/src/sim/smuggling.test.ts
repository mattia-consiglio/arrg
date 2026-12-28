import { describe, expect, it } from 'vitest'
import { forecast, suggestRoutes } from './advice'
import { GOODS, NO_GOODS, pointsFor, statsFor } from './data'
import { Game } from './game'
import { withTrip } from './itinerary'
import { DAY, NIGHTFALL } from './monsters'
import { distance, shoreDistance } from './path'
import { balanceOf } from './production'
import { cargoUsed, sellPrice } from './progress'
import { limitOf, NO_CONTACT, offersOf, riskOf, smuggledCost, smuggledPrice, standingOf, untilDark, wantsOf } from './smuggling'
import type { GoodId, Stop } from './types'

/** Due porti del giocatore, un mercantile nel porto 2, e tutto il mare conosciuto. Senza nemici in giro. */
function realm(level = 1) {
	const ports = [1, 2].map(id => ({ id, chest: 0, stock: { ...NO_GOODS }, levels: { store: 1, work: 1 } }))
	const game = new Game(3, { map: 1, player: new Game(1).player!, ports, routes: [] })
	const at = (id: number) => game.world.ports.find(p => p.id === id)!
	const guards = game.world.ships.filter(s => s.guards !== null)
	game.world.ships = game.world.ships.filter(s => s.owner === 'player')
	game.world.lairs = []
	game.fleet.dangers.length = 0
	game.vision.knows = () => true
	Object.assign(game.player!, { x: at(2).dock.x, z: at(2).dock.z, gold: 9000 })
	game.dockAt(2)
	for (let i = 0; i < 90; i++) game.step(1 / 30)
	const route = game.buyTrader()!
	const ship = game.fleet.shipOf(route)!
	Object.assign(ship, { level, points: pointsFor('cargo', level) })
	ship.hp = statsFor(ship).maxHp
	/** Il caso non c'entra: scoperto sempre, o mai. */
	const luck = (caught: boolean) => Object.assign((game.fleet as unknown as { harbour: { random: () => number } }).harbour, { random: () => (caught ? 0 : 0.9999) })
	const trade = (good: GoodId, from: number, to: number, patch: Partial<Stop> = {}) =>
		game.setStops(route.id, withTrip(route.stops, good, from, to, at).map(s => (at(s.portId).owner === 'enemy' ? { ...s, ...patch } : s)))
	return { game, at, route, ship, guards, luck, trade }
}

const run = (game: Game, seconds: number, until?: () => boolean) => {
	for (let t = 0; t < seconds; t += 1 / 15) {
		game.step(1 / 15)
		if (until?.()) return true
	}
	return false
}
const waitFor = <T extends string>(game: Game, type: T, seconds = 300) => {
	let found: Extract<(typeof game.world.events)[number], { type: T }> | undefined
	run(game, seconds, () => {
		found = game.world.events.find(e => e.type === type) as typeof found
		game.world.events.length = 0
		return !!found
	})
	expect(found, type).toBeDefined()
	return found!
}

describe('contrabbando', () => {
	it('comprare costa di più, vendere rende di meno, e la fiducia migliora prezzi e quantità', () => {
		const { at } = realm()
		const port = at(6)
		const seen = [0, 4, 10].map(trust => {
			port.contact.trust = trust
			return [standingOf(port).name, smuggledCost('wood', port) / 2, smuggledPrice('biscuit', port) / sellPrice('biscuit', port), limitOf(port)]
		})
		expect(seen.map(s => s[0])).toEqual(['Sconosciuto', 'Contatto', 'Socio'])
		expect(seen.map(s => +(s[1] as number).toFixed(2))).toEqual([1.4, 1.3, 1.2])
		expect(seen.map(s => +(s[2] as number).toFixed(2))).toEqual([0.7, 0.8, 0.9])
		expect(seen.map(s => s[3])).toEqual([22, 25, 29])
	})

	it('di notte e con carichi piccoli si rischia meno', () => {
		expect(riskOf(0.5, false)).toBeCloseTo(0.16)
		expect(riskOf(1, false)).toBeCloseTo(0.24)
		expect(riskOf(0.5, true)).toBeCloseTo(0.064)
		expect(riskOf(1 / 3, true)).toBeLessThan(riskOf(0.5, true))
	})

	it('compra in un porto nemico, paga, e consegna nel proprio', () => {
		const { game, at, route, luck, trade } = realm()
		luck(false)
		expect(trade('plank', 6, 2)).toBe(true)
		// Il giro comincia da casa anche se la merce parte dal nemico.
		expect(route.stops[0].portId).toBe(2)
		const gold = game.player!.gold
		const deal = waitFor(game, 'smuggled')
		expect(deal.bought).toEqual({ good: 'plank', amount: 5 })
		expect(deal.paid).toBe(Math.ceil(5 * 13 * 1.4))
		expect(game.player!.gold).toBeLessThanOrEqual(gold - deal.paid + deal.earned + 30)
		expect(at(6).contact.trust).toBe(1)
		run(game, 200, () => at(2).stock.plank >= 5)
		expect(at(2).stock.plank).toBeGreaterThanOrEqual(5)
	})

	it('vende poca merce alla volta, e non carica quella che il porto non prenderebbe', () => {
		const { game, at, ship, luck, trade } = realm()
		luck(false)
		at(1).stock.rum = 80
		trade('rum', 1, 6)
		const deal = waitFor(game, 'smuggled', 400)
		expect(deal.earned).toBe(Math.floor(11 * sellPrice('rum', at(6)) * 0.7))
		expect(cargoUsed(ship.cargo)).toBe(0)
		expect(at(6).contact.sold).toBeCloseTo(11, 0)
	})

	it('senza abbastanza oro compra solo quello che può pagare', () => {
		const { game, at, luck, trade } = realm()
		luck(false)
		trade('plank', 6, 2)
		run(game, 5)
		game.player!.gold = 40
		for (const port of [at(1), at(2)]) Object.assign(port, { income: 0, chest: 0 })
		const deal = waitFor(game, 'smuggled')
		expect(deal.bought!.amount).toBe(2)
		expect(game.player!.gold).toBeGreaterThanOrEqual(0)
	})

	it('scoperto perde il carico e l\'oro speso, la fiducia cala e le guardie lo inseguono', () => {
		const { game, at, route, ship, guards, luck, trade } = realm()
		game.world.ships.push(...guards.filter(g => g.guards === 6))
		at(6).contact.trust = 5
		luck(true)
		trade('plank', 6, 2)
		const gold = game.player!.gold
		const { paid, chased } = waitFor(game, 'caught')
		expect(chased).toBe(true)
		expect(cargoUsed(ship.cargo)).toBe(0)
		expect(gold - paid).toBeLessThanOrEqual(game.player!.gold)
		expect(at(6).contact.trust).toBe(2)
		expect(route.earned).toBeLessThan(0)
		// Finita la fuga va alla tappa dopo, non torna da chi l'ha scoperto.
		expect(route.stops[route.next].portId).toBe(2)
	})

	it('non torna finché il porto non si è rifornito: ogni visita vale il rischio', () => {
		const { game, route, luck, trade } = realm()
		luck(false)
		trade('plank', 6, 2)
		expect(game.fleet.plan(route).seconds).toBeGreaterThanOrEqual(149)
		const bought = [0, 1, 2].map(() => waitFor(game, 'smuggled').bought!.amount)
		expect(Math.min(...bought)).toBeGreaterThanOrEqual(4)
	})

	it('chi vuole il buio aspetta in un suo porto e arriva sempre di notte', () => {
		const { game, luck, trade, route } = realm()
		luck(false)
		trade('plank', 6, 2)
		const { seconds } = game.fleet.plan(route)
		trade('plank', 6, 2, { dark: true })
		expect(game.fleet.plan(route).seconds).toBeGreaterThan(seconds * 1.3)
		for (let i = 0; i < 3; i++) {
			waitFor(game, 'smuggled', 900)
			expect(game.world.time % DAY).toBeGreaterThanOrEqual(NIGHTFALL)
		}
		expect(untilDark(0, 60)).toBeGreaterThan(200)
		expect(untilDark(NIGHTFALL + 30, 30)).toBe(0)
	})

	it('attaccare il porto azzera la fiducia, ma chi era Socio lo trova più produttivo dopo la conquista', () => {
		const { game, at, guards } = realm()
		const port = at(6)
		port.contact = { trust: 10, bought: 0, sold: 0, friend: true }
		const guard = guards.find(g => g.guards === 6)!
		game.world.ships.push(guard)
		game['damage'](guard, { damage: 1, fromId: game.player!.id, end: guard, look: 'ball' })
		expect(port.contact.trust).toBe(0)
		const before = balanceOf(port)[0].made
		game.world.ships = game.world.ships.filter(s => s !== guard)
		Object.assign(game.player!, { x: port.dock.x, z: port.dock.z })
		expect(game.conquer()).toBe(true)
		expect(balanceOf(port)[0].made / before).toBeCloseTo(1.1)
		expect(port.contact).toEqual(NO_CONTACT)
	})

	it('una rotta tocca sempre almeno un porto del giocatore, e solo porti nemici già visti', () => {
		const { game, route } = realm()
		const stop = (portId: number): Stop => ({ portId, deliver: 'auto', load: null, via: [] })
		expect(game.setStops(route.id, [stop(6), stop(7)])).toBe(false)
		expect(game.setStops(route.id, [stop(6), stop(1)])).toBe(true)
		expect(route.stops.map(s => s.portId)).toEqual([1, 6])
		game.vision.knows = () => false
		expect(game.setStops(route.id, [stop(1), stop(7)])).toBe(false)
	})

	it('perso l\'ultimo porto suo della rotta, il mercantile torna ad aspettare a casa', () => {
		const { game, route, trade } = realm()
		trade('plank', 6, 2)
		expect(game.surrender(2)).toBe(true)
		expect(route.stops.map(s => s.portId)).toEqual([1])
	})

	it('ogni porto ha una cala in acqua, vicina e lontana dal molo, raggiungibile', () => {
		const { game, route } = realm()
		for (const port of game.world.ports.filter(p => p.owner === 'enemy')) {
			const cove = game.fleet.berth(port, route)
			expect(shoreDistance(game.world.islands, cove), port.name).toBeGreaterThan(3)
			expect(distance(cove, port.dock), port.name).toBeLessThan(80)
			expect(distance(cove, port.dock), port.name).toBeGreaterThan(15)
			const end = game.navigator.find(game.player!, cove).at(-1)!
			expect(distance(end, cove), port.name).toBeLessThan(6)
		}
	})

	it('il conto mostrato prima di confermare è quello che poi succede', () => {
		const { game, at, route, ship, luck, trade } = realm(6)
		luck(false)
		at(1).stock.rum = 80
		trade('plank', 6, 1)
		route.stops.find(s => s.portId === 1)!.load = 'rum'
		const { seconds } = game.fleet.plan(route)
		const told = forecast(game, ship, route.stops, seconds)
		const [deal] = told.deals
		expect(deal.buys!.price).toBeCloseTo(18.2)
		expect(deal.sells[0].good).toBe('rum')
		const start = route.earned
		const paid: number[] = []
		run(game, seconds * 5, () => {
			for (const e of game.world.events) if (e.type === 'smuggled') paid.push(e.paid)
			game.world.events.length = 0
			return paid.length === 4
		})
		expect(route.earned).toBeLessThan(start)
		// Dopo il primo viaggio, che trova il porto rifornito, il ritmo è quello annunciato.
		const usual = paid.slice(1).reduce((a, b) => a + b, 0) / 3
		expect(Math.abs(usual - told.paid) / told.paid).toBeLessThan(0.2)
	})

	it('le rotte suggerite sanno comprare dai nemici e dicono quanto si rischia', () => {
		const { game, at, route } = realm()
		const [first] = suggestRoutes(game, route, 'plank', [at(6)])
		expect(first.from).toBe(6)
		expect(at(first.to).owner).toBe('player')
		expect(first.gold).toBeLessThan(0)
		expect(first.caught).toBeGreaterThan(0.1)
	})

	it('un porto nemico vende ciò che fa e non lo ricompra', () => {
		const { game } = realm()
		for (const port of game.world.ports) {
			expect(offersOf(port).filter(id => wantsOf(port).includes(id))).toEqual([])
			for (const id of offersOf(port)) expect(GOODS[id]).toBeDefined()
		}
	})
})
