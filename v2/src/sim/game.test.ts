import { describe, expect, it } from 'vitest'
import { ISLANDS, pointsFor, statsFor, totalPoints, WORLD_SIZE } from './data'
import { Game } from './game'
import {
	autoAssign,
	canTrade,
	cargoUsed,
	freePoints,
	gearCost,
	maxPerStat,
	mostOf,
	NO_TRADE,
	pricesAt,
	provisionsFor,
	respecCost,
	spentPoints,
	xpToNext,
} from './progress'
import { storeSize } from './production'
import { distance, Navigator, shoreDistance } from './path'
import type { CategoryId, Route } from './types'

const run = (game: Game, seconds: number, each?: () => void) => {
	for (let t = 0; t < seconds; t += 1 / 30) {
		game.step(1 / 30)
		each?.()
	}
}

describe('punti statistica', () => {
	it('ogni categoria spende tutti i punti del livello', () => {
		for (const category of ['flagship', 'cargo', 'bomb', 'ward'] as CategoryId[])
			for (let level = 1; level <= 12; level++) {
				const p = pointsFor(category, level)
				expect(p.life + p.attack + p.hold).toBe(totalPoints(level))
			}
	})
})

describe('navigazione', () => {
	it('aggira le isole senza toccare terra', () => {
		const navigator = new Navigator(ISLANDS, WORLD_SIZE)
		const from = { x: 112, z: -320 }
		const path = navigator.find(from, { x: 112, z: -80 })
		expect(path.length).toBeGreaterThan(1)
		let at = from
		for (const next of path) {
			for (let t = 0; t <= 1; t += 0.02)
				expect(
					shoreDistance(ISLANDS, {
						x: at.x + (next.x - at.x) * t,
						z: at.z + (next.z - at.z) * t,
					}),
				).toBeGreaterThan(2.5)
			at = next
		}
	})

	it('un tocco sulla terra porta al mare vicino', () => {
		const navigator = new Navigator(ISLANDS, WORLD_SIZE)
		expect(shoreDistance(ISLANDS, navigator.nearestSea({ x: 112, z: -220 }))).toBeGreaterThan(4)
	})

	it('ogni molo è in acqua e raggiungibile', () => {
		const game = new Game()
		for (const island of ISLANDS) expect(shoreDistance(ISLANDS, island.dock)).toBeGreaterThan(4)
		game.dockAt(4)
		game.player!.hp = 1e6
		run(game, 90)
		expect(game.player?.docked).toBe(true)
	})
})

describe('gioco', () => {
	it('le navi non si sovrappongono e non salgono sulla terra', () => {
		const game = new Game(7)
		game.attack(game.world.ships[2].id)
		// Si tiene il caso peggiore: un controllo per ogni coppia e ogni istante sarebbe lentissimo.
		let shore = Infinity
		let gap = Infinity
		run(game, 60, () => {
			const { ships } = game.world
			const radius = ships.map(s => statsFor(s).radius)
			for (let i = 0; i < ships.length; i++) {
				shore = Math.min(shore, shoreDistance(ISLANDS, ships[i]))
				for (let j = i + 1; j < ships.length; j++)
					gap = Math.min(gap, distance(ships[i], ships[j]) / (radius[i] + radius[j]))
			}
		})
		expect(shore).toBeGreaterThan(1)
		expect(gap).toBeGreaterThan(0.9)
	})

	it('chi non viene attaccato resta pacifico', () => {
		const game = new Game(3)
		const enemy = game.world.ships.find(s => s.owner === 'enemy' && s.level === 1)!
		Object.assign(game.player!, { x: enemy.x + 12, z: enemy.z })
		run(game, 20)
		expect(game.world.shots).toHaveLength(0)
		expect(game.player!.hp).toBe(statsFor(game.player!).maxHp)
	})

	it('una nave attaccata risponde, affonda e lascia barili da raccogliere', () => {
		const game = new Game(5)
		const enemy = game.world.ships.find(s => s.owner === 'enemy' && s.category === 'cargo')!
		game.attack(enemy.id)
		let answered = false
		for (let t = 0; t < 150 && game.ship(enemy.id); t += 1 / 30) {
			game.step(1 / 30)
			answered ||= enemy.targetId === game.world.playerId
		}
		expect(answered).toBe(true)
		expect(game.ship(enemy.id)).toBeUndefined()
		expect(game.world.barrels.length).toBeGreaterThan(0)
		while (game.world.barrels.length && game.world.time < 300) {
			game.sailTo(game.world.barrels[0])
			run(game, 2)
		}
		expect(game.player!.gold).toBe(enemy.gold)
	})

	it('una nave di livello alto insegue più a lungo', () => {
		const chase = (level: number) => {
			const game = new Game(2)
			const enemy = game.world.ships.find(s => s.owner === 'enemy' && s.level === level)!
			game.attack(enemy.id)
			for (let t = 0; t < 120 && enemy.targetId === null; t += 1 / 30) game.step(1 / 30)
			return enemy.aggro
		}
		expect(chase(4)).toBeGreaterThan(chase(1))
	})

	it('chi muore riparte dal porto con metà oro', () => {
		const game = new Game(4)
		const player = game.player!
		player.gold = 101
		player.level = 5
		player.hp = 1
		const boss = game.world.ships.find(s => s.level === 9)!
		Object.assign(player, { x: boss.x + 14, z: boss.z })
		for (let t = 0; t < 60 && game.player; t += 1 / 30) game.step(1 / 30)
		expect(game.player).toBeUndefined()
		run(game, 5)
		expect(game.player!.gold).toBe(50)
		expect(game.player!.hp).toBe(statsFor(player).maxHp)
		expect(game.player!.level).toBe(3)
		expect(game.player!.freeRespec).toBe(true)
		expect(freePoints(player)).toBe(0)
		expect(game.world.barrels.reduce((sum, b) => sum + b.gold, 0)).toBe(51)
	})
})

const ownIsland = (id: number, chest = 0) => ({
	id,
	chest,
	stock: { ...NO_TRADE },
	levels: { store: 1, work: 1 },
})

/** Una partita con la nave già attraccata nel porto di partenza. */
const inPort = (seed = 1) => {
	const game = new Game(seed)
	game.dockAt(1)
	run(game, 5)
	expect(game.port).toBeDefined()
	return game
}

describe('crescita', () => {
	it('affondare una nave dà esperienza e poi un livello con punti da assegnare', () => {
		const game = new Game(5)
		const player = game.player!
		player.xp = xpToNext(1) - 1
		const enemy = game.world.ships.find(s => s.owner === 'enemy' && s.level === 1)!
		enemy.hp = 1
		game.attack(enemy.id)
		for (let t = 0; t < 90 && game.ship(enemy.id); t += 1 / 30) game.step(1 / 30)
		expect(player.level).toBe(2)
		expect(freePoints(player)).toBe(3)
		const next = autoAssign('flagship', 2, player.points)
		expect(game.assignPoints(next)).toBe(true)
		expect(spentPoints(player.points)).toBe(totalPoints(2))
	})

	it('spostare punti già assegnati si paga e si fa solo in porto', () => {
		const game = new Game(1)
		const swap = { life: 2, attack: 4, hold: 3 }
		game.player!.gold = 100
		expect(game.pointsProblem(swap)).toBe('port')
		game.dockAt(1)
		run(game, 5)
		game.player!.gold = 0
		expect(game.pointsProblem(swap)).toBe('gold')
		game.player!.gold = 100
		expect(game.assignPoints(swap)).toBe(true)
		expect(game.player!.gold).toBe(100 - respecCost(1))
	})

	it('una voce non supera il tetto e la stiva non scende sotto il carico', () => {
		const game = inPort()
		game.player!.gold = 1000
		expect(game.pointsProblem({ life: maxPerStat(1) + 1, attack: 0, hold: 2 })).toBe('invalid')
		expect(game.trade({ ...NO_TRADE, water: 20 })).toBe(true)
		expect(game.pointsProblem({ life: 5, attack: 4, hold: 0 })).toBe('hold')
	})
})

describe('negozio e provviste', () => {
	it('si compra solo in un porto amico, entro oro e stiva', () => {
		const away = new Game(1)
		away.player!.gold = 500
		expect(away.trade({ ...NO_TRADE, food: 5 })).toBe(false)

		const game = inPort()
		const player = game.player!
		player.gold = pricesAt(game.port).food * 3
		expect(mostOf('food', player, NO_TRADE, game.port)).toBe(3)
		expect(game.trade({ ...NO_TRADE, food: 4 })).toBe(false)
		expect(game.trade({ ...NO_TRADE, food: 3 })).toBe(true)
		expect(player.gold).toBe(0)
		player.gold = 1000
		const most = mostOf('water', player, NO_TRADE, game.port)
		expect(game.trade({ ...NO_TRADE, water: most + 1 })).toBe(false)
		expect(game.trade({ ...NO_TRADE, water: most })).toBe(true)
		expect(cargoUsed(player.cargo)).toBe(statsFor(player).hold)
	})

	it('vendere libera posto e rende metà del prezzo, mai più di quanto si ha', () => {
		const game = inPort()
		const player = game.player!
		player.cargo = { ...NO_TRADE, food: 10, water: 10, rum: 6 }
		player.gold = 0
		expect(game.trade({ ...NO_TRADE, rum: -7 })).toBe(false)
		expect(game.trade({ ...NO_TRADE, rum: -6 })).toBe(true)
		expect(player.cargo.rum).toBe(0)
		expect(player.gold).toBe(pricesAt(game.port).rum * 3)
	})

	it('le provviste per una durata tengono le proporzioni e rispettano oro e stiva', () => {
		const game = inPort()
		const player = game.player!
		player.cargo = { ...NO_TRADE }
		player.gold = 1000
		expect(provisionsFor(10, player, game.port)).toEqual({ ...NO_TRADE, food: 10, water: 10, rum: 5 })
		const big = provisionsFor(60, player, game.port)
		expect(big.food).toBe(big.water)
		expect(canTrade(player, big, game.port)).toBe(true)
		player.gold = 0
		expect(provisionsFor(10, player, game.port)).toEqual(NO_TRADE)
	})

	it('un equipaggiamento migliora la nave e non supera il suo livello', () => {
		const game = inPort()
		const player = game.player!
		player.gold = 1000
		const before = statsFor(player).maxHp
		expect(game.buyGear('hull')).toBe(true)
		expect(player.gold).toBe(1000 - gearCost('hull', 0, game.port))
		expect(statsFor(player).maxHp).toBeGreaterThan(before)
		expect(player.hp).toBe(statsFor(player).maxHp)
		expect(game.buyGear('hull')).toBe(false)
	})

	it("in mare le scorte finiscono e l'umore cala, in porto risale", () => {
		const game = new Game(1)
		const player = game.player!
		player.cargo = { ...NO_TRADE, food: 0.1, water: 0.1 }
		game.sailTo({ x: -40, z: 300 })
		run(game, 20)
		run(game, 120)
		expect(player.cargo).toEqual(NO_TRADE)
		const low = player.mood
		expect(low).toBeLessThan(50)
		game.dockAt(1)
		while (!player.docked) game.step(1 / 30)
		const arrived = player.mood
		run(game, 30)
		expect(player.mood).toBeGreaterThan(arrived)
	})
})

describe('equipaggio e abilità', () => {
	it('in porto le scorte non calano, in mare sì', () => {
		const game = new Game(1)
		const player = game.player!
		game.dockAt(1)
		while (!player.docked) game.step(1 / 30)
		const before = { ...player.cargo }
		run(game, 60)
		expect(player.cargo).toEqual(before)
		game.sailTo({ x: player.x, z: player.z + 60 })
		run(game, 5)
		expect(player.cargo.food).toBeLessThan(before.food)
	})

	it('dal livello 3 i barili delle navi affondate arrivano da soli', () => {
		const lootAt = (level: number) => {
			const game = new Game(1)
			game.setLevel(level)
			const player = game.player!
			Object.assign(player, { x: -150, z: 120, path: [] })
			const enemy = game.world.ships.find(s => s.owner === 'enemy' && s.level === 1)!
			Object.assign(enemy, { x: -130, z: 120, hp: 1 })
			const gold = player.gold
			game.attack(enemy.id)
			while (game.ship(enemy.id) && game.world.time < 30) game.step(1 / 30)
			expect(game.ship(enemy.id)).toBeUndefined()
			game.disengage()
			player.path = []
			run(game, 6)
			return player.gold - gold
		}
		expect(lootAt(2)).toBe(0)
		expect(lootAt(3)).toBeGreaterThan(0)
	})

	it('il livello scelto per le prove distribuisce tutti i punti', () => {
		const game = new Game(1)
		for (const level of [12, 30, 1]) {
			game.setLevel(level)
			const player = game.player!
			expect(player.level).toBe(level)
			expect(freePoints(player)).toBe(0)
			expect(cargoUsed(player.cargo)).toBeLessThanOrEqual(statsFor(player).hold)
		}
	})
})

describe('distanza di combattimento', () => {
	it('chi ha più raggio colpisce restando fuori dal tiro del nemico', () => {
		const game = new Game(1)
		game.setLevel(5)
		const player = game.player!
		Object.assign(player, { x: -60, z: 20, path: [] })
		const enemy = game.world.ships.find(s => s.owner === 'enemy' && s.level === 1)!
		Object.assign(enemy, { x: -60, z: 60 })
		game.world.ships = [player, enemy]
		game.attack(enemy.id)
		run(game, 8)
		run(game, 20, () => {
			// Non deve affondare: qui conta solo dove stanno le navi.
			enemy.hp = 50
			const d = distance(player, enemy)
			expect(d).toBeGreaterThan(statsFor(enemy).range)
			expect(d).toBeLessThan(statsFor(player).range + 1)
		})
	})
})

describe('riparazione immediata', () => {
	it('in mare costa il 30% in più della media dei porti amici vicini', () => {
		const game = new Game(1)
		const player = game.player!
		player.hp = statsFor(player).maxHp - 50
		player.gold = 100
		const priceOf = (id: number) => pricesAt(game.world.islands.find(i => i.id === id)).repair
		const own = game.world.islands.filter(i => i.owner === 'player')
		expect(game.port).toBeUndefined()
		expect(game.repairPrice).toBeCloseTo(priceOf(own[0].id) * 1.3)

		const other = game.world.islands.find(i => i.prices.repair && i.owner === 'enemy')!
		other.owner = 'player'
		const average = (priceOf(own[0].id) + priceOf(other.id)) / 2
		expect(game.repairPrice).toBeCloseTo(average * 1.3)

		expect(game.repairNow()).toBe(true)
		expect(player.hp).toBe(statsFor(player).maxHp)
		expect(player.gold).toBe(100 - Math.ceil(50 * average * 1.3))
	})

	it('senza abbastanza oro non ripara e non toglie nulla', () => {
		const game = new Game(1)
		const player = game.player!
		Object.assign(player, { hp: 10, gold: 3 })
		expect(game.repairNow()).toBe(false)
		expect(player).toMatchObject({ hp: 10, gold: 3 })
	})
})

describe('zona sicura', () => {
	it('chi insegue smette quando il giocatore rientra, e nessuno spara', () => {
		const game = new Game(6)
		const player = game.player!
		const { dock, safeRadius } = game.world.islands[0]
		const enemy = game.world.ships.find(s => s.owner === 'enemy' && s.level === 2)!
		Object.assign(enemy, { x: dock.x + safeRadius + 8, z: dock.z })
		Object.assign(player, { x: dock.x + safeRadius + 24, z: dock.z })
		game.attack(enemy.id)
		for (let t = 0; t < 20 && enemy.targetId === null; t += 1 / 30) game.step(1 / 30)
		expect(enemy.targetId).toBe(player.id)
		Object.assign(player, { x: dock.x, z: dock.z, path: [], chasing: false })
		player.hp = 50
		run(game, 1)
		expect(enemy.targetId).toBeNull()
		run(game, 10)
		expect(player.hp).toBe(50)
		expect(game.world.shots).toHaveLength(0)
	})
})

describe('mappa', () => {
	it('le isole hanno nomi propri, uguali per la stessa partita', () => {
		const names = (seed: number) => new Game(seed).world.islands.map(i => i.name)
		expect(new Set(names(3)).size).toBe(ISLANDS.length)
		expect(names(3)).toEqual(names(3))
		expect(names(3)).not.toEqual(names(4))
	})

	it('tra due isole serve almeno mezzo minuto alla nave iniziale', () => {
		const { speed } = statsFor({ level: 1, category: 'flagship', points: pointsFor('flagship', 1) })
		for (const a of ISLANDS)
			for (const b of ISLANDS)
				if (a.id !== b.id) expect(distance(a.dock, b.dock) / speed).toBeGreaterThan(30)
	})
})

describe('conquista', () => {
	const toBoscosa = () => {
		const game = new Game(2)
		const island = game.world.islands[1]
		Object.assign(game.player!, { x: island.dock.x, z: island.dock.z })
		game.dockAt(island.id)
		run(game, 5)
		return { game, island, player: game.player! }
	}

	it('si sbarca solo dopo aver battuto i difensori', () => {
		const { game, island, player } = toBoscosa()
		expect(player.docked).toBe(true)
		expect(game.land()).toBe(false)
		game.world.ships = game.world.ships.filter(s => s.guards !== island.id)
		expect(game.land()).toBe(true)
		run(game, 9)
		expect(island.owner).toBe('player')
		expect(game.port).toBe(island)
		expect(player.gold).toBeGreaterThan(0)
		expect(player.level).toBeGreaterThan(1)
	})

	it('andarsene interrompe lo sbarco', () => {
		const { game, island } = toBoscosa()
		game.world.ships = game.world.ships.filter(s => s.guards !== island.id)
		game.land()
		run(game, 3)
		game.sailTo({ x: 0, z: 200 })
		run(game, 10)
		expect(island.owner).toBe('enemy')
		expect(game.world.landing).toBeNull()
	})

	it('chi attacca una torre ha contro tutti i difensori, e la torre non si muove', () => {
		const { game, island, player } = toBoscosa()
		player.hp = 1e6
		const guards = game.guardsOf(island.id)
		const tower = guards.find(g => g.category === 'tower')!
		const at = { x: tower.x, z: tower.z }
		game.attack(tower.id)
		run(game, 10)
		expect(guards.every(g => g.targetId === player.id)).toBe(true)
		expect({ x: tower.x, z: tower.z }).toEqual(at)
		game.disengage()
		Object.assign(player, { x: island.dock.x - 150, z: island.dock.z })
		run(game, 1)
		expect(tower.targetId).toBeNull()
	})

	it('le isole conquistate restano tra una partita e l\'altra e incassano oro', () => {
		const { dockIsland, ...player } = new Game(1).player!
		const game = new Game(9, {
			map: 1,
			player: { ...player, dockIsland },
			islands: [ownIsland(1), ownIsland(2, 10)],
			routes: [],
		})
		expect(game.world.islands[1].owner).toBe('player')
		expect(game.guardsOf(2)).toHaveLength(0)
		run(game, 60)
		expect(game.world.islands[1].chest).toBeGreaterThan(17)
		expect(game.world.islands[2].chest).toBe(0)
	})
})

describe('produzione e rotte', () => {
	/** Due isole conquistate, un mercantile appena comprato e nessun nemico. */
	const trading = (peaceful = true) => {
		const { dockIsland, ...player } = new Game(1).player!
		const game = new Game(3, {
			map: 1,
			player: { ...player, dockIsland },
			islands: [ownIsland(1), ownIsland(2)],
			routes: [],
		})
		if (peaceful) game.world.ships = game.world.ships.filter(s => s.owner === 'player')
		const { dock } = game.world.islands[1]
		Object.assign(game.player!, { x: dock.x, z: dock.z, gold: 5000 })
		game.dockAt(2)
		run(game, 3)
		const route = game.buyTrader()!
		expect(route).not.toBeNull()
		return { game, route, ship: game.fleet.shipOf(route)! }
	}

	it("l'isola produce fino a riempire il magazzino", () => {
		const game = new Game(1)
		const island = game.world.islands[0]
		run(game, 60)
		expect(island.stock.cane).toBeCloseTo(12, 0)
		game.away(3600)
		expect(island.stock.cane).toBeCloseTo(storeSize(island))
	})

	it('la distilleria consuma canna e ne fa rum', () => {
		const { game } = trading()
		const works = game.world.islands[1]
		works.stock.cane = 20
		game.world.routes = []
		run(game, 120)
		expect(works.stock.cane).toBeCloseTo(0)
		expect(works.stock.rum).toBeCloseTo(10)
	})

	it('il mercantile porta canna, riparte con il rum e guadagna da solo', () => {
		const { game, route, ship } = trading()
		const gold = game.player!.gold
		run(game, 420)
		expect(route.earned).toBeGreaterThan(20)
		expect(game.player!.gold).toBeGreaterThanOrEqual(gold + route.earned)
		expect(cargoUsed(ship.cargo)).toBeLessThanOrEqual(statsFor(ship).hold)
	})

	/** Fa passare la rotta dalla zona di una nave di livello 9. */
	const throughDanger = (game: Game, route: Route) => {
		const [a, b] = route.stops
		const den = { x: -250, z: -370 }
		expect(game.setStops(route.id, [{ ...a, via: [den] }, { ...b, via: [den] }])).toBe(true)
	}

	it('le navi sotto il livello 9 lasciano stare i mercantili', () => {
		const { game, route, ship } = trading(false)
		expect(game.fleet.plan(route).quiet).toBe(true)
		run(game, 240, () => expect(game.world.ships.some(s => s.targetId === ship.id)).toBe(false))
		expect(route.earned).toBeGreaterThan(0)
	})

	it('le navi dal livello 9 in su attaccano i mercantili che passano da loro', () => {
		const { game, ship } = trading(false)
		const hunter = game.world.ships.find(s => s.owner === 'enemy' && s.level === 9 && s.guards === null)!
		let hunted = false
		run(game, 120, () => {
			if (!hunted) Object.assign(ship, { x: hunter.home.x + 30, z: hunter.home.z, path: [] })
			hunted ||= hunter.targetId === ship.id
		})
		expect(hunted).toBe(true)
	})

	it('evitare le navi pericolose rende la rotta più sicura, mai al 100%', () => {
		const { game, route } = trading()
		const [a, b] = route.stops
		const safer = game.fleet.plan(route)
		expect(safer.chance).toBeLessThanOrEqual(0.99)
		throughDanger(game, route)
		expect(game.fleet.plan(route).chance).toBeLessThan(safer.chance)
		game.setStops(route.id, [a, b])
		expect(game.fleet.plan(route).quiet).toBe(true)
	})

	it('a gioco chiuso lavorano solo le rotte senza pericoli', () => {
		const { game, route } = trading()
		const { stops } = route
		throughDanger(game, route)
		expect(game.fleet.plan(route).quiet).toBe(false)
		expect(game.away(3600).sold).toBe(0)
		game.setStops(route.id, stops)
		expect(game.away(3600).sold).toBeGreaterThan(100)
	})

	it('la nave del giocatore segue un mercantile finché non riceve un altro ordine', () => {
		const { game, ship } = trading()
		const player = game.player!
		game.escort(ship.id)
		run(game, 10)
		let farthest = 0
		run(game, 60, () => (farthest = Math.max(farthest, Math.hypot(player.x - ship.x, player.z - ship.z))))
		expect(farthest).toBeLessThan(45)
		expect(player.docked).toBe(false)
		game.sailTo({ x: 0, z: 200 })
		expect(game.escorting).toBeNull()
	})

	it('non si può attaccare un proprio mercantile', () => {
		const { game, ship } = trading()
		game.attack(ship.id)
		expect(game.player!.targetId).toBeNull()
	})

	it('un mercantile affondato non fa perdere il livello e la rotta aspetta una nave', () => {
		const { game, route, ship } = trading()
		const level = game.player!.level
		game.world.ships = game.world.ships.filter(s => s !== ship)
		run(game, 1)
		expect(game.player!.level).toBe(level)
		expect(game.buyTrader()).toBe(route)
		expect(game.fleet.shipOf(route)).toBeDefined()
	})

	it('un mercantile nasce al livello 1 e sale di un livello alla volta, fino a quello del giocatore', () => {
		const { game, route, ship } = trading()
		expect(ship.level).toBe(1)
		expect(game.upgradeTrader(route.id)).toBe(false)
		game.setLevel(3)
		const gold = game.player!.gold
		const { hold } = statsFor(ship)
		expect(game.upgradeTrader(route.id)).toBe(true)
		expect(ship.level).toBe(2)
		expect(statsFor(ship).hold).toBeGreaterThan(hold)
		expect(game.player!.gold).toBeLessThan(gold)
		expect(game.upgradeTrader(route.id)).toBe(true)
		expect(game.upgradeTrader(route.id)).toBe(false)
	})

	it('le navi non superano il limite e il carico passa tra nave e magazzino', () => {
		const { game } = trading()
		expect(game.buyTrader()).not.toBeNull()
		expect(game.buyTrader()).toBeNull()
		const { stock } = game.world.islands[1]
		stock.rum = 9
		const before = game.player!.cargo.rum
		expect(game.moveGoods('rum', 100)).toBe(9)
		expect(game.player!.cargo.rum).toBeCloseTo(before + 9)
		expect(game.moveGoods('rum', -4)).toBe(-4)
		expect(stock.rum).toBeCloseTo(4)
	})
})
