import { describe, expect, it } from 'vitest'
import { ammoIn, ballsFor, BALLS_PER_INGOT, FOE_OUTFIT, GOAL, HULL_LEAST, HULL_PRICE, QUOTA, runArms, SCRAPPED, shelfSize, WORKSHOP } from './ammo'
import { AMMO, AMMO_IDS, attackOf, cannonsOf, GOOD_IDS, GOODS, NO_GOODS, PRICES, statsFor } from './data'
import { Game, REFIT, type SavedGame } from './game'
import { fateAt } from './itinerary'
import { lackingOf, reserveOf } from './materials'
import { produce, stepOf } from './production'
import { cargoUsed, NO_TRADE, unitsOf } from './progress'
import type { Goods, Port, Ship, Stop } from './types'

const run = (game: Game, seconds: number) => {
	for (let t = 0; t < seconds; t += 0.05) game.step(0.05)
}
const portOf = (game: Game, id: number) => game.world.ports.find(p => p.id === id)!
const own = (game: Game, ...ids: number[]) => ids.map(id => Object.assign(portOf(game, id), { owner: 'player' as const, truceUntil: Infinity }))
const noAmmo = { ball: 0, bound: 0, scrap: 0 }
const stop = (portId: number, load: Stop['load'] = null): Stop => ({ portId, deliver: 'auto', load, via: [] })

function docked(id = 1) {
	const game = new Game(1)
	const port = portOf(game, id)
	port.owner = 'player'
	Object.assign(game.player!, { x: port.dock.x, z: port.dock.z, dockPort: id, docked: true, path: [] })
	return game
}

/** Il giocatore accanto a un nemico che non si muove, al largo e fianco a fianco. */
function duel() {
	const game = new Game(1)
	const player = game.player!
	const foe = game.world.ships.find(s => s.owner === 'enemy' && s.category === 'flagship')!
	game.teleport({ x: foe.x + 15, z: foe.z })
	foe.hp = 1e6
	// Il nemico non risponde: si contano solo le palle del giocatore.
	const step = (chasing = false) => {
		Object.assign(foe, { targetId: null, chasing: false, path: [], wait: 99, fierce: false })
		Object.assign(player, { targetId: foe.id, chasing, path: [], x: foe.x + 15, z: foe.z, heading: 0, speed: 0 })
		game.step(0.05)
	}
	return { game, player, foe, step, wait: (seconds: number) => { for (let t = 0; t < seconds; t += 0.05) step() } }
}

describe('palle di cannone', () => {
	it('ogni cannone che spara ne consuma una, e quelle deboli fanno meno danno e arrivano meno lontano', () => {
		const { game, player, wait } = duel()
		player.cargo.ball = 5
		wait(0.2)
		expect(player.cargo.ball).toBe(5 - cannonsOf('flagship', 1))
		expect(game.world.shots.filter(s => s.fromId === player.id)).toHaveLength(2)
		const strong = statsFor({ ...player, ammo: 'ball' })
		const weak = statsFor({ ...player, ammo: 'scrap' })
		expect(attackOf(weak)).toBeLessThan(attackOf(strong))
		expect(weak.range).toBeCloseTo(strong.range * AMMO.scrap.range)
		// I nemici non cambiano.
		expect(statsFor(player).damage).toBe(statsFor({ ...player, ammo: undefined }).damage)
	})

	it('con poche palle spara solo una parte dei cannoni, poi si passa alle peggiori, poi più niente', () => {
		const { game, player, wait } = duel()
		Object.assign(player.cargo, { ball: 1, bound: 0, scrap: 2 })
		wait(0.2)
		expect(player.cargo).toMatchObject({ ball: 0, scrap: 2 })
		wait(3)
		expect(ammoIn(player.cargo)).toBe(0)
		wait(3)
		expect(game.dry).toBe(true)
		const { events } = game.world
		expect(events.filter(e => e.type === 'dry')).toHaveLength(1)
		expect(events.filter(e => e.type === 'fire' && e.shipId === player.id)).toHaveLength(3)
	})

	it('si possono risparmiare le buone scegliendo quali usare prima', () => {
		const { game, player, wait } = duel()
		Object.assign(player.cargo, { ball: 10, scrap: 10 })
		game.prefer('scrap')
		wait(0.2)
		expect(player.cargo).toMatchObject({ ball: 10, scrap: 8 })
	})

	it('otto palle stanno nello spazio di una cassa', () => {
		const cargo: Goods = { ...NO_GOODS, ball: 9, food: 3 }
		expect(cargoUsed(cargo)).toBe(5)
		for (const id of AMMO_IDS) expect(GOODS[id].size).toBe(0.125)
	})
})

describe('a secco in mare', () => {
	it('la merce sacrificata è persa e diventa palle che stanno nel posto liberato', () => {
		for (const id of GOOD_IDS) {
			const made = SCRAPPED[id]
			if (made) expect(made.many * GOODS[made.to].size, id).toBeLessThanOrEqual(GOODS[id].size)
		}
		const game = new Game(1)
		Object.assign(game.player!.cargo, { ...noAmmo, ingot: 3, plank: 2 })
		expect(game.scrap('ingot', 2)).toBe(16)
		expect(game.scrap('plank', 5)).toBe(16)
		expect(game.scrap('food', 5)).toBe(0)
		expect(game.player!.cargo).toMatchObject({ ingot: 1, plank: 0, bound: 16, scrap: 16 })
	})

	it('lo scafo si strappa solo a palle finite, a ogni bordata costa vita, e mai sotto il limite', () => {
		const { game, player, wait } = duel()
		player.cargo.ball = 1
		expect(game.strip(true)).toBe(false)
		player.cargo.ball = 0
		expect(game.strip(true)).toBe(true)
		const { maxHp } = statsFor(player)
		player.hp = maxHp
		wait(0.2)
		expect(player.hp).toBeCloseTo(maxHp * (1 - HULL_PRICE))
		wait(90)
		expect(player.hp).toBeGreaterThanOrEqual(maxHp * HULL_LEAST - 1e-6)
		expect(game.canStrip).toBe(false)
		expect(game.dry).toBe(true)
	})

	it('nel proprio porto non si strappa niente: lì la riparazione è gratis', () => {
		const game = docked()
		Object.assign(game.player!.cargo, noAmmo)
		expect(game.strip(true)).toBe(false)
	})

	it('dopo una sconfitta si riparte con qualcosa da sparare', () => {
		const { game, player } = duel()
		Object.assign(player.cargo, noAmmo)
		player.hp = 0.001
		const foe = game.world.ships.find(s => s.id === player.targetId) ?? game.world.ships.find(s => s.owner === 'enemy' && s.category === 'flagship')!
		game.world.shots.push({ id: -1, look: 'ball', fromId: foe.id, targetId: player.id, along: 0, start: { x: foe.x, z: foe.z }, end: { x: player.x, z: player.z }, delay: 0, time: 1, flight: 1, damage: 50 })
		run(game, 6)
		expect(ammoIn(game.player!.cargo)).toBeGreaterThanOrEqual(60)
	})
})

describe('palle nei porti', () => {
	it('attraccando la nave si rifornisce da sola dal magazzino, prima le migliori', () => {
		const game = new Game(1)
		const [home] = own(game, 1)
		const player = game.player!
		Object.assign(player.cargo, { ...noAmmo, ball: 4 })
		Object.assign(home.stock, { ball: 10, scrap: 100 })
		game.dockAt(1)
		run(game, 12)
		expect(player.docked).toBe(true)
		expect(player.cargo).toMatchObject({ ball: 14, scrap: ballsFor(player, QUOTA) - 14 })
		expect(home.stock.ball).toBeLessThan(1)
		// Con una dotazione più alta si completa subito, e si può sempre scaricare a mano.
		game.setQuota(20)
		expect(ammoIn(player.cargo)).toBe(ballsFor(player, 20))
		game.moveGoods('scrap', -10)
		run(game, 1)
		expect(ammoIn(player.cargo)).toBe(ballsFor(player, 20) - 10)
	})

	it('le palle in vendita sono poche e tornano piano', () => {
		const game = docked()
		const [home] = own(game, 1)
		game.player!.gold = 10_000
		const most = shelfSize(home)
		expect(home.shelf).toBe(most)
		expect(game.trade({ ...NO_TRADE, ball: most + 1 })).toBe(false)
		expect(game.trade({ ...NO_TRADE, ball: most })).toBe(true)
		expect(game.trade({ ...NO_TRADE, ball: 1 })).toBe(false)
		runArms(home, 60)
		expect(home.shelf).toBeCloseTo(most / 10)
		runArms(home, 6000)
		expect(home.shelf).toBe(most)
	})

	it('le palle di fortuna si fanno in ogni porto con legno, ferro o tutti e due, fino alla scorta', () => {
		for (const [id, { from, to, many }] of Object.entries(WORKSHOP)) {
			const [home] = own(new Game(1), 1)
			for (const good of from) home.stock[good] = 50
			home.workshop = id as keyof typeof WORKSHOP
			runArms(home, 60)
			expect(home.stock[to], id).toBeCloseTo(4 * many)
			runArms(home, 6000)
			expect(home.stock[to]).toBeCloseTo(GOAL, 0)
			expect(home.stock[from[0]]).toBeCloseTo(50 - GOAL / many, 0)
		}
	})

	it('fare le palle conviene: valgono più di ciò che consumano', () => {
		for (const { from, to, many } of Object.values(WORKSHOP)) expect(many * PRICES[to]).toBeGreaterThanOrEqual(from.reduce((sum, id) => sum + PRICES[id], 0))
		expect(BALLS_PER_INGOT * PRICES.ball).toBeGreaterThan(PRICES.ingot)
	})

	it('torri e navi a difesa usano la scorta del porto, e finita quella non restano indifese', () => {
		const game = new Game(1)
		const [port] = own(game, 6)
		game.world.ships = game.world.ships.filter(s => s.guards !== 6)
		port.levels.tower = 3
		game.sieges.raise(port)
		const tower = game.sieges.towersOf(port)[0]
		port.stock.ball = statsFor(tower).cannons
		const foe = game.world.ships.find(s => s.owner === 'enemy' && s.category === 'bomb')!
		const fired: number[] = []
		for (let t = 0; t < 8; t += 0.05) {
			Object.assign(foe, { x: tower.x + 12, z: tower.z + 12, targetId: tower.id, hp: 1e6, reloadLeft: 9 })
			game.step(0.05)
			for (const e of game.world.events) if (e.type === 'fire' && e.shipId === tower.id) fired.push(e.shot.damage)
			game.world.events.length = 0
		}
		expect(port.stock.ball).toBe(0)
		expect(fired.length).toBeGreaterThan(statsFor(tower).cannons)
		expect(fired.at(-1)).toBeCloseTo(fired[0] * AMMO.scrap.damage)
	})

	it('chi segue il giocatore, finite le sue, prende le palle dalla sua stiva', () => {
		const { game, player, foe, step } = duel()
		const mate = Object.assign(structuredClone(player), { id: 9999, category: 'ward', post: { kind: 'follow', id: 0 }, ammo: undefined }) as Ship
		game.world.ships.push(mate)
		Object.assign(mate.cargo, noAmmo)
		player.cargo.ball = 500
		let fired = 0
		for (let t = 0; t < 1; t += 0.05) {
			Object.assign(mate, { x: foe.x - 16, z: foe.z, heading: 0, path: [], targetId: foe.id })
			step(true)
			fired += game.world.events.filter(e => e.type === 'fire').length
			game.world.events.length = 0
		}
		expect(fired).toBe(cannonsOf('ward', 1) + 2)
		expect(player.cargo.ball).toBe(500 - fired)
	})

	it('una nave da guerra nemica affondata ne lascia una parte', () => {
		const game = new Game(1)
		const foe = game.world.ships.find(s => s.owner === 'enemy' && s.category === 'flagship')!
		expect(foe.cargo.ball).toBe(ballsFor(foe, FOE_OUTFIT))
	})
})

describe('distribuire le palle con le rotte', () => {
	const total = (game: Game, ship: Ship) => ship.cargo.ball + game.world.ports.reduce((sum, p) => sum + p.stock.ball, 0)

	it('un giro riempie la scorta di ogni porto senza vendere niente, e non svuota chi le fa', () => {
		const game = new Game(1)
		const [a, b, c] = own(game, 1, 5, 6)
		game.world.lairs = []
		game.world.ships = game.world.ships.filter(s => s.owner === 'player')
		a.stock.ball = 1000
		Object.assign(game.player!, { gold: 10_000 })
		const stops = game.fleet.distribution('ball', 1)
		expect(stops.map(s => s.portId).sort()).toEqual([1, 5, 6])
		const ship = Object.assign(structuredClone(game.player!), { id: 7777, category: 'cargo', gold: 0, cargo: { ...NO_GOODS }, points: { life: 0, attack: 0, hold: 9 }, dockPort: null, docked: false }) as Ship
		game.world.ships.push(ship)
		game.world.routes.push({ id: 7778, shipId: ship.id, stops, next: 0, waiting: null, fleeing: false, earned: 0, renew: false, losses: 0, level: 1 })
		const [route] = game.world.routes
		const before = total(game, ship)
		run(game, 200)
		expect(b.stock.ball).toBe(GOAL)
		expect(c.stock.ball).toBe(GOAL)
		expect(route.earned).toBe(0)
		expect(total(game, ship)).toBe(before)
		// A scorte piene non carica altro: la stiva resta libera, e nessuno aspetta per sempre.
		stops[0].least = 500
		run(game, 120)
		expect(unitsOf(ship.cargo, 'ball')).toBe(0)
		expect(game.fleet.awaited(route)).toBeNull()
		expect(a.stock.ball).toBe(1000 - 2 * GOAL)
	})

	it('le palle migliori contano per la scorta delle peggiori, non il contrario', () => {
		const [port] = own(new Game(1), 1)
		Object.assign(port.stock, { ball: 100, scrap: 50 })
		expect(lackingOf(port, 'ball')).toBe(20)
		expect(lackingOf(port, 'scrap')).toBe(0)
		expect(reserveOf(port, 'scrap')).toBe(20)
	})

	it('in un porto nemico le palle si vendono come il resto', () => {
		const game = new Game(1)
		const stops = [stop(1, 'ball'), stop(5)]
		expect(fateAt(stops, 1, 'ball', id => portOf(game, id))).toBe('sell')
		own(game, 5)
		expect(fateAt(stops, 1, 'ball', id => portOf(game, id))).toBe('stock')
	})
})

describe('scegliere la seconda lavorazione', () => {
	const worked = (port: Port, seconds: number) => {
		for (let t = 0; t < seconds; t++) produce(port, 1)
	}

	it('ogni porto può fare palle con i lingotti che arrivano, dal livello giusto', () => {
		const game = docked()
		const port = portOf(game, 1)
		expect(game.world.ports.every(p => p.crafts.some(c => c.to === 'ball'))).toBe(true)
		expect(port.crafts[0].to).toBe('rum')
		expect(game.chooseCraft('ball')).toBe(false)
		game.setLevel(4)
		expect(game.chooseCraft('ball')).toBe(true)
		expect(port.buys).toContain('ingot')
		expect(port.refit).toBe(0)
		port.levels.step = 1
		port.stock.ingot = 10
		worked(port, 60)
		expect(port.stock.ball).toBeCloseTo(48, 0)
		expect(port.stock.ingot).toBeCloseTo(8, 1)
	})

	it('cambiare una lavorazione già costruita costa oro e tempo, e il livello resta', () => {
		const game = docked()
		const port = portOf(game, 1)
		game.setLevel(4)
		port.levels.step = 3
		game.player!.gold = 0
		expect(game.chooseCraft('ball')).toBe(false)
		const cost = game.craftCost(port)
		game.player!.gold = cost
		expect(game.chooseCraft('ball')).toBe(true)
		expect(game.player!.gold).toBe(0)
		expect(port).toMatchObject({ refit: REFIT, levels: { step: 3 } })
		expect(stepOf(port)!.perMinute).toBe(0)
		runArms(port, REFIT)
		expect(stepOf(port)!.perMinute).toBeGreaterThan(48)
	})
})

describe('partite di prima delle munizioni', () => {
	const old = (): SavedGame => ({
		map: 1,
		player: { x: -200, z: 180, heading: 0, hp: 100, gold: 10, level: 13, xp: 0, points: { life: 20, attack: 25, hold: 5 }, gear: { hull: 0, guns: 0, sails: 0, armour: 0 }, cargo: { ...NO_GOODS, food: 60 }, mood: 80, freeRespec: false, dockPort: null },
		ports: [1, 5].map(id => ({ id, owner: 'player' as const, chest: 0, stock: { ...NO_GOODS }, levels: { store: 1, work: 1, step: 1, tower: 1 } })),
		routes: [],
		fleet: [{ x: -200, z: 150, heading: 0, hp: 50, level: 5, points: { life: 5, attack: 10, hold: 2 }, category: 'bomb', post: { kind: 'follow', id: 0 } }],
	})

	it('nessuno resta disarmato: nave, flotta e porti hanno già una scorta', () => {
		const game = new Game(1, old())
		const player = game.player!
		expect(player.cargo.ball).toBe(ballsFor(player, QUOTA))
		const [mate] = game.squadron.ships
		expect(mate.cargo.ball).toBe(ballsFor(mate, QUOTA))
		for (const id of [1, 5]) expect(portOf(game, id).stock.ball).toBe(GOAL * 2)
	})

	it('chi le ha finite davvero non le ritrova riaprendo', () => {
		const game = new Game(1, { ...old(), armed: true })
		expect(ammoIn(game.player!.cargo)).toBe(0)
	})
})
