import { FIRST_ATLAS, generateAtlas } from './atlas'
import { describe, expect, it } from 'vitest'
import { CATEGORIES, GOODS, isBeast, ISLANDS, NO_GOODS, PORTS, pointsFor, shipLength, statsFor, totalPoints, visionOf, WORLD_SIZE } from './data'
import { Game } from './game'
import {
	autoAssign,
	canTrade,
	cargoUsed,
	eat,
	foodOf,
	freePoints,
	gearCost,
	maxPerStat,
	moodGoal,
	mostOf,
	NO_TRADE,
	pricesAt,
	provisionsFor,
	respecCost,
	sellPrice,
	spentPoints,
	xpToNext,
} from './progress'
import { balanceOf, portLevel, produce, roomFor, stockUsed, storeSize } from './production'
import { berthAt, fromPier } from './quay'
import { distance, Waters, shoreDistance } from './path'
import { dayTime, LAIR_REST, placeLairs } from './monsters'
import { gapTo } from './assault'
import { fateAt, loadsAt, stopAt, tripsOf, withTrip } from './itinerary'
import { dealers, enemyShips, lairs } from './finder'
import { BUILD_SECONDS } from './yard'
import { idIn, moved, originOf, PORTS_EACH, seaAt } from './chart'
import { goodsIn, portInSea, seaOf, inSuite, nightIn } from './seas'
import type { Point, BeastId, CategoryId, GoodId, Route, Shot } from './types'

const run = (game: Game, seconds: number, each?: () => unknown) => {
	for (let t = 0; t < seconds; t += 1 / 30) {
		game.step(1 / 30)
		if (each?.() === true) return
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

describe('peso', () => {
	it('la nave rallenta con il carico, un decimo a stiva piena e mai di più', () => {
		const ship = { level: 5, category: 'flagship' as const, points: pointsFor('flagship', 5) }
		const { speed, hold } = statsFor(ship)
		const units = hold / GOODS.food.size
		const at = (food: number) => statsFor({ ...ship, cargo: { ...NO_GOODS, food } }).speed / speed
		expect(at(0)).toBe(1)
		expect(at(units / 2)).toBeCloseTo(0.95, 2)
		expect(at(units)).toBeCloseTo(0.9, 5)
		expect(at(units * 3)).toBeCloseTo(0.9, 5)
	})

	it('il tempo all\'arrivo previsto è quello vero, anche a pieno carico', () => {
		const game = new Game(1)
		game.setTrials({ heal: true, hold: false, supplies: true, clock: true })
		const player = game.player!
		game.world.ships = [player]
		expect(game.arrival).toBe(0)
		const trip = (food: number) => {
			player.cargo = { ...NO_GOODS, food }
			Object.assign(player, { x: -300, z: 60, path: [], speed: 0 })
			game.sailTo({ x: -300, z: -140 })
			const guess = game.arrival
			let seconds = 0
			run(game, 90, () => {
				seconds += 1 / 30
				return !player.path.length
			})
			expect(Math.abs(seconds - guess)).toBeLessThan(6)
			return guess
		}
		const light = trip(0)
		expect(trip(statsFor(player).hold / GOODS.food.size) / light).toBeCloseTo(1 / 0.9, 1)
	})
})

describe('navigazione', () => {
	it('aggira le isole senza toccare terra', () => {
		const navigator = new Waters(ISLANDS, WORLD_SIZE)
		const from = { x: 130, z: -380 }
		const path = navigator.find(from, { x: 130, z: -100 })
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
		const navigator = new Waters(ISLANDS, WORLD_SIZE)
		expect(shoreDistance(ISLANDS, navigator.nearestSea({ x: 130, z: -250 }))).toBeGreaterThan(4)
	})

	it('ogni molo è in acqua e raggiungibile', () => {
		const game = new Game()
		for (const port of PORTS) expect(shoreDistance(ISLANDS, port.dock)).toBeGreaterThan(4)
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
				shore = Math.min(shore, shoreDistance(game.world.islands, ships[i]))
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
		// Lungo l'inseguimento può esserci un mostro.
		game.player!.hp = 1e4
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

const portOf = (game: Game, id: number) => game.world.ports.find(p => p.id === id)!
const ownPort = (id: number, chest = 0) => ({
	id,
	chest,
	stock: { ...NO_TRADE },
	levels: { store: 1, work: 1 },
})

/** Una partita con la nave già attraccata nel porto di partenza. */
/** Una nave nemica in un punto preciso. */
const foe = (game: Game, at: Point, level: number) => {
	const [template] = new Game(1).world.ships.filter(s => s.owner === 'enemy' && s.category === 'flagship')
	const ship = { ...template, ...at, id: 7000, level, home: at, points: pointsFor('flagship', level) }
	ship.hp = statsFor(ship).maxHp
	game.world.ships.push(ship)
	return ship
}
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

	it('più il livello è alto, più punti dà, fino al decimo', () => {
		const gained = (level: number) => totalPoints(level) - totalPoints(level - 1)
		expect(gained(2)).toBe(3)
		expect(gained(10)).toBe(7)
		for (let level = 3; level <= 10; level++) expect(gained(level)).toBeGreaterThanOrEqual(gained(level - 1))
		for (let level = 11; level < 30; level++) expect(gained(level)).toBe(7)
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
		expect(game.trade({ ...NO_TRADE, water: 12 })).toBe(true)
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
		// Con il solo oro non si costruisce niente.
		expect(game.buyGear('hull')).toBe(false)
		player.cargo.plank = 2
		const { cost } = game.quote('hull')
		expect(cost).toBeLessThan(gearCost('hull', 0, game.port))
		expect(game.buyGear('hull')).toBe(true)
		expect(player.gold).toBe(1000 - cost)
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
		// Non deve affondare: qui conta solo dove stanno le navi.
		run(game, 8, () => {
			enemy.hp = 9999
		})
		run(game, 20, () => {
			// Non deve affondare: qui conta solo dove stanno le navi.
			enemy.hp = 9999
			const d = distance(player, enemy)
			expect(d).toBeGreaterThan(statsFor(enemy).range)
			expect(d).toBeLessThan(statsFor(player).range + 1)
		})
	})
})

describe('rotte che si incrociano', () => {
	/** Due navi sole in mare aperto. */
	const meeting = () => {
		const game = new Game(1)
		const player = game.player!
		const other = game.world.ships.find(s => s.owner === 'enemy' && s.category === 'flagship' && s.level === 1)!
		game.world.ships = [player, other]
		Object.assign(player, { x: -300, z: 60, path: [], speed: 0 })
		Object.assign(other, { x: -300, z: 0, heading: 0, wait: 1000, path: [{ x: -300, z: 140 }] })
		return { game, player, other }
	}

	it('chi trova una nave ferma sulla strada le gira attorno senza spingerla', () => {
		const { game, player, other } = meeting()
		let nearest = Infinity
		run(game, 40, () => (nearest = Math.min(nearest, distance(player, other))))
		expect(distance(player, { x: -300, z: 60 })).toBeLessThan(0.1)
		expect(nearest).toBeGreaterThan(statsFor(player).radius + statsFor(other).radius)
		expect(distance(other, { x: -300, z: 140 })).toBeLessThan(5)
	})

	it('due navi che si vengono incontro si schivano ed entrambe arrivano', () => {
		const { game, player, other } = meeting()
		Object.assign(player, { z: 140, heading: Math.PI })
		game.sailTo({ x: -300, z: 0 })
		let nearest = Infinity
		run(game, 40, () => (nearest = Math.min(nearest, distance(player, other))))
		expect(nearest).toBeGreaterThan(statsFor(player).radius + statsFor(other).radius)
		expect(distance(player, { x: -300, z: 0 })).toBeLessThan(5)
		expect(distance(other, { x: -300, z: 140 })).toBeLessThan(5)
	})

	it('un mercantile in rotta aggira il giocatore fermo', () => {
		const { dockPort, ...player } = new Game(1).player!
		const game = new Game(3, { map: 1, player: { ...player, dockPort }, ports: [ownPort(1), ownPort(2)], routes: [] })
		game.world.ships = [game.player!]
		game.dockAt(2)
		Object.assign(game.player!, { ...portOf(game, 2).dock, gold: 5000 })
		run(game, 3)
		const route = game.buyTrader()!
		const ship = game.fleet.shipOf(route)!
		game.setStops(route.id, game.fleet.between(2, 1))
		const leg = game.fleet.plan(route).legs[0]
		const berth = game.fleet.berth(portOf(game, 2), route)
		const middle = { x: (berth.x + leg[0].x) / 2, z: (berth.z + leg[0].z) / 2 }
		Object.assign(game.player!, middle, { path: [], docked: false, dockPort: null })
		let nearest = Infinity
		run(game, 90, () => (nearest = Math.min(nearest, distance(game.player!, ship))))
		expect(distance(game.player!, middle)).toBeLessThan(0.1)
		expect(nearest).toBeGreaterThan(statsFor(ship).radius + statsFor(game.player!).radius)
		expect(route.next).toBe(1)
	})

	it('si spara solo dai fianchi', () => {
		const { game, player, other } = meeting()
		Object.assign(other, { path: [], x: -300, z: 80 })
		player.targetId = other.id
		player.heading = 0
		run(game, 3)
		expect(other.hp).toBe(statsFor(other).maxHp)
		expect(game.world.shots.length).toBe(0)
		player.heading = Math.PI / 2
		run(game, 4, () => (player.heading = Math.PI / 2))
		expect(other.hp).toBeLessThan(statsFor(other).maxHp)
	})
})

describe('attacco dal porto', () => {
	it('la nave esce dalla zona sicura, combatte e non ci rientra', () => {
		const game = new Game(1)
		game.setLevel(4)
		const player = game.player!
		const { dock, dockHeading, safeRadius } = portOf(game, 1)
		const at = (r: number) => ({ x: dock.x + Math.sin(dockHeading) * r, z: dock.z + Math.cos(dockHeading) * r })
		const enemy = game.world.ships.find(s => s.owner === 'enemy' && s.category === 'flagship' && s.level === 1)!
		game.world.ships = [player, enemy]
		Object.assign(player, dock)
		Object.assign(enemy, at(safeRadius + 4), { home: at(safeRadius + 4), roam: 1 })
		game.attack(enemy.id)
		run(game, 14)
		let inside = 0
		run(game, 15, () => {
			enemy.hp = Math.max(enemy.hp, 40)
			if (distance(player, dock) < safeRadius) inside++
		})
		expect(inside).toBe(0)
		expect(enemy.hp).toBeLessThan(statsFor(enemy).maxHp)
	})
})

describe('mostri', () => {
	/** Il giocatore davanti a un covo con un mostro scelto. */
	const facing = (category: BeastId, level: number, mine: number) => {
		const game = new Game(1)
		game.setLevel(mine)
		const lair = game.world.lairs[2]
		Object.assign(lair, { left: 0, next: { category, level } })
		game.step(1 / 30)
		const beast = game.ship(lair.shipId)!
		const player = game.player!
		game.world.ships = [player, beast]
		Object.assign(player, { x: lair.x, z: lair.z + lair.r + 12, path: [] })
		return { game, lair, beast, player }
	}

	it('un covo vuoto si raggiunge e si aspetta; un altro ordine annulla la caccia', () => {
		const { game, lair, beast, player } = facing('crab', 5, 6)
		Object.assign(game.world, { ships: [player] })
		Object.assign(lair, { shipId: null, left: 30, next: { category: 'crab', level: 5 } })
		game.hunt({ lairId: lair.id })
		run(game, 20)
		expect(game.quarry).toEqual({ lairId: lair.id })
		expect(player.targetId).toBeNull()
		run(game, 40, () => player.targetId !== null)
		expect(game.ship(player.targetId)?.category).toBe(beast.category)
		game.hunt({ lairId: lair.id })
		game.sailTo({ x: lair.x + 60, z: lair.z })
		expect(game.quarry).toBeNull()
	})

	it('i covi sono sempre gli stessi, lontani da porti e coste, più forti verso i bordi', () => {
		for (let map = 1; map < 30; map++) {
			const atlas = map % 2 ? FIRST_ATLAS : generateAtlas(map)
			const lairs = placeLairs(map, atlas)
			expect(lairs).toEqual(placeLairs(map, atlas))
			expect(lairs.length).toBe(10)
			for (const lair of lairs) {
				expect(shoreDistance(atlas.islands, lair)).toBeGreaterThan(lair.r)
				for (const port of atlas.ports) expect(distance(port.dock, lair)).toBeGreaterThan(port.safeRadius + lair.r)
			}
			const levels = lairs.map(lair => lair.level)
			expect(Math.min(...levels)).toBeLessThan(5)
			expect(Math.max(...levels)).toBeGreaterThan(7)
		}
	})

	it('un mostro attacca chi entra nel covo e lascia perdere chi si allontana', () => {
		const { game, lair, beast, player } = facing('octopus', 6, 6)
		run(game, 3)
		expect(beast.targetId).toBeNull()
		Object.assign(player, { x: lair.x, z: lair.z + 20 })
		run(game, 1)
		expect(beast.targetId).toBe(player.id)
		Object.assign(player, { x: lair.x, z: lair.z + 90, path: [] })
		run(game, 1)
		expect(beast.targetId).toBeNull()
		run(game, 30)
		expect(distance(beast, lair)).toBeLessThan(lair.r)
	})

	it('ucciderlo dà la sua merce rara, poi il covo resta vuoto e a tre quinti si sa chi verrà', () => {
		const { game, lair, beast, player } = facing('crab', 3, 5)
		beast.hp = 1
		game.attack(beast.id)
		run(game, 25)
		expect(game.ship(beast.id)).toBeUndefined()
		expect(player.cargo.claw).toBe(2)
		expect(game.lairs.resident(lair)).toBeNull()
		run(game, LAIR_REST * 0.65)
		expect(game.lairs.resident(lair)).not.toBeNull()
		run(game, LAIR_REST * 0.4)
		expect(lair.shipId).not.toBeNull()
	})

	it.each(['crab', 'shark', 'octopus', 'jelly', 'angler', 'serpent', 'kraken'] as const)('%s attacca a modo suo e non entra mai nella nave', category => {
		for (const fighting of [false, true]) {
			const { game, lair, beast, player } = facing(category, Math.max(6, CATEGORIES[category].beast!.levels[0]), 6)
			lair.called = true
			Object.assign(player, { x: lair.x, z: lair.z + 20 })
			if (fighting) game.attack(beast.id)
			const { style } = CATEGORIES[category].beast!
			let hits = 0
			let still = 0
			let longest = 0
			let deepest = 0
			for (let i = 0; i < 40 * 30; i++) {
				player.hp = beast.hp = 1e6
				game.step(1 / 30)
				for (const event of game.world.events) if (event.type === 'hit' && event.shipId === player.id) hits += event.look === style || (style === 'spit' && event.look === 'venom') ? 1 : -99
				game.world.events.length = 0
				deepest = Math.min(deepest, gapTo(beast, player).gap)
				still = Math.abs(beast.speed) < 0.2 ? still + 1 / 30 : 0
				longest = Math.max(longest, still)
			}
			expect(hits).toBeGreaterThan(fighting ? 0 : 3)
			// Il margine d'acqua può ridursi un attimo, il legno non si tocca.
			expect(deepest).toBeGreaterThan(-0.35)
			if (style === 'ram') expect(longest).toBeLessThan(1)
		}
	})

	it('per le prove si chiama un mostro a scelta, che resta anche all\'ora sbagliata', () => {
		const { game, lair, player } = facing('crab', 3, 9)
		expect(game.call('kraken')).toBe(false)
		expect(game.teleport({ x: lair.x + 20, z: lair.z })).toBe(true)
		expect(distance(player, lair)).toBeLessThan(lair.r)
		for (const kind of ['jelly', 'kraken'] as const) {
			expect(game.call(kind)).toBe(true)
			run(game, 0.2)
			const beasts = game.world.ships.filter(s => isBeast(s.category) && distance(s, lair) < lair.r)
			expect(beasts.map(b => b.category)).toEqual([kind])
		}
	})

	it('il teletrasporto non finisce a terra né addosso a un\'altra nave', () => {
		const game = new Game(3)
		const player = game.player!
		for (const island of game.world.islands) {
			game.teleport(island.center)
			expect(shoreDistance(game.world.islands, player)).toBeGreaterThan(2)
		}
		const other = game.world.ships.find(s => s.owner === 'enemy' && s.category !== 'tower')!
		game.teleport(other)
		expect(distance(other, player)).toBeGreaterThan(statsFor(other).radius + statsFor(player).radius)
		expect(distance(other, player)).toBeLessThan(40)
	})

	it('di notte i mostri di giorno lasciano il posto a quelli notturni', () => {
		const { game, lair } = facing('crab', 3, 1)
		game.world.time = 310
		run(game, 12)
		const now = game.ship(lair.shipId)!
		expect(['jelly', 'angler', 'serpent']).toContain(now.category)
		expect(now.level).toBe(lair.level + 2)
	})

	it('una merce rara si vende ma non si compra', () => {
		const game = inPort()
		game.player!.gold = 1000
		expect(game.trade({ ...NO_TRADE, claw: 1 })).toBe(false)
		game.player!.cargo.claw = 2
		expect(game.trade({ ...NO_TRADE, claw: -2 })).toBe(true)
		expect(game.player!.gold).toBe(1030)
	})
})

describe('difesa dei porti', () => {
	/** Il porto 2 è del giocatore, che sta lontano. La tregua è finita. */
	const holding = (tower: number, truceUntil = 0) => {
		const { dockPort, ...player } = new Game(1).player!
		const game = new Game(4, {
			map: 1,
			player: { ...player, dockPort },
			ports: [ownPort(1), { ...ownPort(2), levels: { store: 3, work: 2, tower }, truceUntil }],
			routes: [],
		})
		game.world.lairs = []
		game.world.ships = game.world.ships.filter(s => s.owner === 'player')
		return { game, port: portOf(game, 2) }
	}

	it('un porto conquistato ha dodici ore vere di tregua e quello di partenza non si perde mai', () => {
		const { game, port } = holding(0, Date.now() + 600_000)
		expect(game.sieges.exposed(port)).toBe(false)
		port.truceUntil = Date.now() - 1
		expect(game.sieges.exposed(port)).toBe(true)
		Object.assign(portOf(game, 1), { truceUntil: 0 })
		expect(game.sieges.exposed(portOf(game, 1))).toBe(false)
	})

	it('gli assalti cominciano solo giocando, non a gioco chiuso', () => {
		const { game } = holding(0)
		game.away(86_400)
		expect(game.world.siege).toBeNull()
		run(game, 1000)
		expect(game.world.siege !== null || portOf(game, 2).owner === 'enemy').toBe(true)
	})

	it('senza difese il nemico si riprende il porto e la rotta lo salta', () => {
		const { game, port } = holding(0)
		game.world.routes.push({ id: 900, shipId: 0, stops: game.fleet.between(1, 2), next: 0, waiting: null, fleeing: false, earned: 0, renew: false, losses: 0, level: 1 })
		port.stock.rum = 50
		game.sieges.launch(port)
		run(game, 200)
		expect(port.owner).toBe('enemy')
		expect(port.stock.rum).toBe(0)
		expect(port.levels.store).toBe(3)
		expect(game.guardsOf(2).length).toBeGreaterThan(0)
		expect(game.world.routes[0].stops.map(s => s.portId)).toEqual([1])
	})

	it('torri abbastanza forti respingono l\'assalto da sole', () => {
		const { game, port } = holding(9)
		expect(game.sieges.towersOf(port).length).toBe(port.defence.towers)
		game.sieges.launch(port)
		run(game, 260)
		expect(port.owner).toBe('player')
		expect(game.world.siege).toBeNull()
	})

	it('gli assalitori non superano mai il livello del giocatore, anche in un porto forte', () => {
		for (const level of [1, 3, 10]) {
			const { game, port } = holding(0)
			port.defence.level = 6
			game.setLevel(level)
			game.sieges.launch(port)
			const raiders = game.world.ships.filter(s => s.raids === 2)
			expect(raiders.map(s => s.level)).toEqual(raiders.map(() => Math.min(level, Math.max(6, Math.round(level * 0.65)))))
		}
	})

	/** Il giocatore affonda davanti al porto assaltato e torna in mare. */
	const reborn = () => {
		const { game, port } = holding(9)
		game.setLevel(6)
		game.sieges.launch(port)
		const raiders = game.world.ships.filter(s => s.raids === 2)
		const { player } = game
		Object.assign(player!, port.dock, { hp: 0.001 })
		game.world.siege!.arrived = true
		for (const [i, raider] of raiders.entries()) Object.assign(raider, { x: port.dock.x + 12 * (i + 1), z: port.dock.z, targetId: player!.id, chasing: true, aggro: 60 })
		run(game, 60, () => !game.player)
		expect(game.player).toBeUndefined()
		run(game, 10, () => !!game.player)
		return { game, port, raiders, player: game.player! }
	}

	it('chi affonda durante un assalto rinasce in un porto tranquillo', () => {
		const { game, port, player } = reborn()
		const far = (p: typeof port) => Math.hypot(p.dock.x - player.x, p.dock.z - player.z)
		expect(far(portOf(game, 1))).toBeLessThan(25)
		expect(far(port)).toBeGreaterThan(25)
	})

	it('appena rinato nessuno lo cerca e niente lo colpisce, finché non attacca lui', () => {
		const { game, raiders, player } = reborn()
		const raider = raiders.find(s => game.world.ships.includes(s))!
		game.world.ships = game.world.ships.filter(s => s.category !== 'tower')
		// In mezzo agli assalitori, come se il porto fosse l'unico.
		const beside = () => Object.assign(player, { x: raider.x + 10, z: raider.z, path: [] })
		beside()
		const { hp } = player
		run(game, 10, () => void beside())
		expect(player.hp).toBe(hp)
		expect(raiders.some(s => s.targetId === player.id)).toBe(false)
		game.attack(raider.id)
		run(game, 15, () => raider.targetId === player.id)
		expect(raider.targetId).toBe(player.id)
		run(game, 8)
		expect(player.hp).toBe(hp)
		expect(game.shelter).toBeGreaterThan(0)
		run(game, 40)
		expect(game.shelter).toBe(0)
	})

	it('le torri si comprano, si potenziano e dopo un assalto si ricostruiscono', () => {
		const { game, port } = holding(0)
		Object.assign(game.player!, { ...port.dock, gold: 5000 })
		game.setLevel(2)
		game.dockAt(2)
		run(game, 3)
		expect(game.upgrade('tower')).toBe(true)
		expect(game.sieges.towersOf(port).length).toBe(1)
		expect(game.upgrade('tower')).toBe(true)
		expect(game.sieges.towersOf(port)[0].level).toBe(2)
		expect(game.upgrade('tower')).toBe(false)
		game.world.ships = game.world.ships.filter(s => s.category !== 'tower')
		run(game, 100)
		expect(game.sieges.towersOf(port).length).toBe(1)
	})
})

describe('navi da guerra', () => {
	const FOLLOW = { kind: 'follow', id: 0 } as const
	/** Il giocatore è al cantiere del porto 2, ricco e al livello 6. */
	const yard = () => {
		const { dockPort, ...player } = new Game(1).player!
		const game = new Game(6, {
			map: 1,
			player: { ...player, dockPort },
			ports: [ownPort(1), { ...ownPort(2), truceUntil: Date.now() + 1e9 }],
			routes: [],
		})
		game.world.lairs = []
		game.world.ships = game.world.ships.filter(s => s.owner === 'player')
		game.setLevel(6)
		portOf(game, 2).stock.plank = 100
		Object.assign(game.player!, { ...portOf(game, 2).dock, gold: 5000 })
		game.dockAt(2)
		run(game, 3)
		return game
	}

	it('seguono il giocatore fino al limite del suo livello, poi difendono il porto', () => {
		const game = yard()
		const ships = [0, 1, 2, 3].map(() => game.buyWarship('ward')!)
		expect(ships.map(s => s.post!.kind)).toEqual(['follow', 'follow', 'follow', 'guard'])
		expect(game.order(ships[3].id, FOLLOW)).toBe(false)
		expect(game.order(ships[0].id, { kind: 'guard', id: 1 })).toBe(true)
		expect(game.order(ships[3].id, FOLLOW)).toBe(true)
		expect(game.order(ships[0].id, { kind: 'guard', id: 3 })).toBe(false)
	})

	it('restano vicine alla nave del giocatore, i vascelli davanti e le bombarde dietro', () => {
		const game = yard()
		const ward = game.buyWarship('ward')!
		const bomb = game.buyWarship('bomb')!
		game.sailTo({ x: 60, z: 160 })
		run(game, 14)
		const { player } = game
		expect(player!.speed).toBeGreaterThan(5)
		const ahead = (s: typeof ward) => (s.x - player!.x) * Math.sin(player!.heading) + (s.z - player!.z) * Math.cos(player!.heading)
		expect(distance(ward, player!)).toBeLessThan(35)
		expect(distance(bomb, player!)).toBeLessThan(35)
		expect(ahead(ward)).toBeGreaterThan(ahead(bomb))
	})

	it('attaccano il bersaglio del giocatore e tornano quando si ritira', () => {
		const game = yard()
		const ward = game.buyWarship('ward')!
		const enemy = foe(game, { x: 90, z: 180 }, 3)
		game.attack(enemy.id)
		run(game, 1)
		expect(ward.targetId).toBe(enemy.id)
		game.disengage()
		run(game, 1)
		expect(ward.targetId).toBeNull()
	})

	it('chi segue il giocatore affonda con lui, le altre navi restano', () => {
		const game = yard()
		game.buyWarship('ward')
		const guard = game.buyWarship('bomb')!
		game.order(guard.id, { kind: 'guard', id: 2 })
		game.player!.hp = 1
		game.world.siege = null
		const enemy = foe(game, { x: 90, z: 180 }, 9)
		Object.assign(game.player!, { x: 90, z: 200, docked: false, dockPort: null })
		game.attack(enemy.id)
		for (let t = 0; t < 40 && game.player; t++) run(game, 1)
		expect(game.player).toBeUndefined()
		expect(game.squadron.ships).toEqual([guard])
	})

	it('la scorta abbassa il rischio della rotta e si salva con la partita', () => {
		const game = yard()
		const route = game.buyTrader()!
		game.setStops(route.id, [
			{ portId: 1, deliver: 'sell', load: 'cane', via: [{ x: 330, z: -400 }] },
			{ portId: 2, deliver: 'sell', load: null, via: [] },
		])
		const alone = game.fleet.plan(route).chance
		const ship = game.buyWarship('ward')!
		expect(game.order(ship.id, { kind: 'escort', id: route.id })).toBe(true)
		expect(game.fleet.plan(route).chance).toBeGreaterThan(alone)
	})

	it('lo scatto dura pochi secondi e poi si ricarica', () => {
		const game = yard()
		expect(game.dash()).toBe(true)
		expect(game.dash()).toBe(false)
		game.sailTo({ x: 40, z: 130 })
		run(game, 4)
		const fast = game.player!.speed
		run(game, 4)
		expect(fast).toBeGreaterThan(game.player!.speed * 1.2)
		run(game, 55)
		expect(game.dash()).toBe(true)
	})
})

describe('mappa generata', () => {
	const maps = Array.from({ length: 40 }, (_, i) => i * 7717 + 3)

	it('lo stesso codice dà la stessa mappa, codici diversi mappe diverse', () => {
		expect(generateAtlas(12)).toEqual(generateAtlas(12))
		expect(new Set(maps.map(map => JSON.stringify(generateAtlas(map).islands))).size).toBe(maps.length)
	})

	it('ha sempre le quattro isole e i dieci porti, tutti raggiungibili dal primo', () => {
		for (const map of maps) {
			const { islands, ports, spawns } = generateAtlas(map)
			expect(ports.map(p => p.id)).toEqual(PORTS.map(p => p.id))
			const navigator = new Waters(islands, WORLD_SIZE)
			for (const { dock } of ports) {
				expect(shoreDistance(islands, dock)).toBeGreaterThan(6)
				if (dock === ports[0].dock) continue
				const path = navigator.find(ports[0].dock, dock)
				expect(distance(path[path.length - 1], dock)).toBeLessThan(6)
				path.forEach((p, i) => {
					const from = i ? path[i - 1] : ports[0].dock
					for (let t = 0; t <= 1; t += 0.05)
						expect(shoreDistance(islands, { x: from.x + (p.x - from.x) * t, z: from.z + (p.z - from.z) * t })).toBeGreaterThan(0)
				})
			}
			for (const { home } of spawns) expect(shoreDistance(islands, home)).toBeGreaterThan(10)
		}
	})

	it('la prima rotta è sicura e i nemici forti stanno lontani dalla partenza', () => {
		for (const map of maps.slice(0, 15)) {
			const game = new Game(map)
			portOf(game, 2).owner = 'player'
			const route = { id: 1, shipId: 0, stops: game.fleet.between(1, 2), next: 0, waiting: null, fleeing: false, earned: 0, renew: false, losses: 0, level: 1 }
			game.world.routes.push(route)
			expect(game.fleet.plan(route).chance).toBeGreaterThan(0.9)
			const home = portOf(game, 1).dock
			for (const ship of game.world.ships)
				if (ship.owner === 'enemy' && ship.level >= 7 && ship.guards === null) expect(distance(ship, home)).toBeGreaterThan(300)
		}
	})

	it('una partita iniziata sulla prima mappa la tiene', () => {
		const game = new Game(9, { map: 77, player: new Game(1).player!, ports: [ownPort(1)], routes: [] })
		expect(portOf(game, 1).dock).toEqual(PORTS[0].dock)
	})
})

describe('riparazione immediata', () => {
	it('in mare costa il 30% in più della media dei porti amici vicini', () => {
		const game = new Game(1)
		const player = game.player!
		player.hp = statsFor(player).maxHp - 50
		player.gold = 100
		const priceOf = (id: number) => pricesAt(game.world.ports.find(i => i.id === id)).repair
		const own = game.world.ports.filter(i => i.owner === 'player')
		expect(game.port).toBeUndefined()
		expect(game.repairPrice).toBeCloseTo(priceOf(own[0].id) * 1.3)

		const other = game.world.ports.find(i => i.prices.repair && i.owner === 'enemy')!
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
		const { dock, safeRadius } = game.world.ports[0]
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
		const names = (seed: number) => new Game(seed).world.ports.map(i => i.name)
		expect(new Set(names(3)).size).toBe(names(3).length)
		expect(names(3)).toEqual(names(3))
		expect(names(3)).not.toEqual(names(4))
	})

	it('tra due isole serve almeno mezzo minuto alla nave iniziale', () => {
		const { speed } = statsFor({ level: 1, category: 'flagship', points: pointsFor('flagship', 1) })
		for (const a of PORTS)
			for (const b of PORTS)
				if (a.islandId !== b.islandId) expect(distance(a.dock, b.dock) / speed).toBeGreaterThan(30)
	})
})

describe('porti e nebbia', () => {
	it('i porti della stessa isola sono abbastanza lontani da non intralciarsi', () => {
		for (const a of PORTS)
			for (const b of PORTS) if (a.id !== b.id) expect(distance(a.dock, b.dock)).toBeGreaterThan(70)
	})

	it('si vede solo intorno alle proprie navi e ai propri porti, ma il mare visto resta conosciuto', () => {
		const game = new Game(1)
		const player = game.player!
		const [near] = game.world.ports
		// Il mare aperto dalla parte opposta della mappa.
		const far = { x: -Math.sign(near.dock.x) * 420, z: -Math.sign(near.dock.z) * 420 }
		expect(game.vision.sees(player)).toBe(true)
		expect(game.vision.knows(far)).toBe(false)
		Object.assign(player, far)
		run(game, 0.5)
		expect(game.vision.sees(far)).toBe(true)
		Object.assign(player, game.world.ports[0].dock)
		run(game, 0.5)
		expect(game.vision.sees(far)).toBe(false)
		expect(game.vision.knows(far)).toBe(true)
	})

	it('ogni tipo di mostro ha più livelli, con vita e attacco che crescono a ogni livello', () => {
		const beasts = (Object.keys(CATEGORIES) as CategoryId[]).filter(isBeast)
		for (const category of beasts) {
			const [low, high] = CATEGORIES[category].beast!.levels
			expect(high).toBeGreaterThan(low + 5)
			const at = (level: number) => statsFor({ category, level, points: pointsFor(category, level) })
			for (let level = low; level < Math.min(high, 40); level++) {
				expect(at(level + 1).maxHp).toBeGreaterThan(at(level).maxHp)
				expect(at(level + 1).damage * at(level + 1).cannons).toBeGreaterThan(at(level).damage * at(level).cannons)
			}
		}
		// Dal livello non si capisce quale mostro sarà.
		for (const night of [true, false])
			for (let level = 1; level <= 40; level++)
				expect(
					beasts.filter(id => {
						const { levels, night: when } = CATEGORIES[id].beast!
						return id !== 'kraken' && levels[0] <= level && level <= levels[1] && (when === null || when === night)
					}).length,
				).toBeGreaterThan(1)
	})

	it('arrivando vicino a un\'isola la si scopre tutta, e resta scoperta', () => {
		const game = new Game(1)
		const player = game.player!
		const isle = game.world.islands.find(i => !game.vision.knows(i.center))!
		const { center, radius } = isle
		const coast = Array.from({ length: 12 }, (_, i) => (i / 12) * Math.PI * 2).map(a => ({ x: center.x + Math.sin(a) * radius, z: center.z + Math.cos(a) * radius }))
		Object.assign(player, { x: center.x, z: center.z + radius + 30 })
		run(game, 0.5)
		expect(coast.every(p => game.vision.knows(p))).toBe(true)
		Object.assign(player, game.world.ports[0].dock)
		run(game, 0.5)
		expect(coast.every(p => game.vision.knows(p))).toBe(true)
	})

	it('una nave nemica nella nebbia non si vede, finché non combatte con il giocatore', () => {
		const game = new Game(1)
		const enemy = game.world.ships.find(s => s.level === 9)!
		expect(game.sees(enemy)).toBe(false)
		enemy.targetId = game.world.playerId
		expect(game.sees(enemy)).toBe(true)
	})
})

describe('conquista', () => {
	it('contro una torre la nave si ferma a tiro e continua a sparare', () => {
		for (const { id, defence } of PORTS) {
			const game = new Game(2)
			const port = portOf(game, id)
			if (port.owner === 'player') continue
			const player = game.player!
			game.setLevel(12)
			player.hp = 1e6
			const [tower] = game.guardsOf(id)
			tower.hp = 1e6
			const out = 60
			Object.assign(player, {
				x: port.dock.x + Math.sin(port.dockHeading) * out,
				z: port.dock.z + Math.cos(port.dockHeading) * out,
			})
			game.world.ships = [player, tower]
			game.attack(tower.id)
			run(game, 20)
			const at = { x: player.x, z: player.z }
			const hp = tower.hp
			run(game, 10)
			expect(distance(player, at), `porto ${id}, difesa ${defence.level}`).toBeLessThan(1)
			expect(tower.hp).toBeLessThan(hp)
		}
	})

	const toBoscosa = () => {
		const game = new Game(2)
		const port = portOf(game, 2)
		Object.assign(game.player!, { x: port.dock.x, z: port.dock.z })
		game.dockAt(port.id)
		run(game, 5)
		return { game, port, player: game.player! }
	}

	it('battuti i difensori si conquista con un tocco nell\'area del porto, senza attraccare', () => {
		const game = new Game(2)
		const port = portOf(game, 2)
		const player = game.player!
		const near = (far: number) =>
			Object.assign(player, { x: port.dock.x + Math.sin(port.dockHeading) * far, z: port.dock.z + Math.cos(port.dockHeading) * far, dockPort: null, docked: false })
		near(20)
		expect(game.prize).toBeUndefined()
		expect(game.conquer()).toBe(false)
		game.world.ships = game.world.ships.filter(s => s.guards !== port.id)
		near(port.safeRadius + 10)
		expect(game.conquer()).toBe(false)
		near(20)
		expect(game.prize).toBe(port)
		expect(game.conquer()).toBe(true)
		expect(port.owner).toBe('player')
		expect(player.docked).toBe(false)
		expect(player.gold).toBeGreaterThan(0)
		expect(player.level).toBeGreaterThan(1)
		expect(game.conquer()).toBe(false)
	})

	it('chi attacca una torre ha contro tutti i difensori, e la torre non si muove', () => {
		const { game, port, player } = toBoscosa()
		player.hp = 1e6
		const guards = game.guardsOf(port.id)
		const tower = guards.find(g => g.category === 'tower')!
		const at = { x: tower.x, z: tower.z }
		game.attack(tower.id)
		run(game, 10)
		expect(guards.every(g => g.targetId === player.id)).toBe(true)
		expect({ x: tower.x, z: tower.z }).toEqual(at)
		game.disengage()
		Object.assign(player, { x: port.dock.x - 150, z: port.dock.z })
		run(game, 1)
		expect(tower.targetId).toBeNull()
	})

	it('le isole conquistate restano tra una partita e l\'altra e incassano oro', () => {
		const { dockPort, ...player } = new Game(1).player!
		const game = new Game(9, {
			map: 1,
			player: { ...player, dockPort },
			ports: [ownPort(1), ownPort(2, 10)],
			routes: [],
		})
		expect(portOf(game, 2).owner).toBe('player')
		expect(game.guardsOf(2)).toHaveLength(0)
		run(game, 60)
		expect(portOf(game, 2).chest).toBeGreaterThan(17)
		expect(portOf(game, 3).chest).toBe(0)
	})
})

describe('produzione e rotte', () => {
	/** Due isole conquistate, un mercantile appena comprato e nessun nemico. */
	const trading = (peaceful = true) => {
		const { dockPort, ...player } = new Game(1).player!
		const game = new Game(3, {
			map: 1,
			player: { ...player, dockPort },
			ports: [ownPort(1), ownPort(2)],
			routes: [],
		})
		if (peaceful) game.world.ships = game.world.ships.filter(s => s.owner === 'player')
		const { dock } = portOf(game, 2)
		Object.assign(game.player!, { x: dock.x, z: dock.z, gold: 5000 })
		game.dockAt(2)
		run(game, 3)
		const route = game.buyTrader()!
		expect(route).not.toBeNull()
		game.setStops(route.id, game.fleet.between(1, 2))
		return { game, route, ship: game.fleet.shipOf(route)! }
	}

	it('un mercantile appena comprato non ha rotta e aspetta nel porto dove è nato', () => {
		const { game } = trading()
		portOf(game, 2).stock.plank = 8
		const route = game.buyTrader()!
		const ship = game.fleet.shipOf(route)!
		const { x, z } = ship
		run(game, 60)
		expect(route.stops.map(s => s.portId)).toEqual([2])
		expect(Math.hypot(ship.x - x, ship.z - z)).toBeLessThan(8)
		game.away(3600)
		expect(route.earned).toBe(0)
		expect(game.setStops(route.id, game.fleet.between(2, 1))).toBe(true)
		expect(route.stops.map(s => [s.portId, s.deliver, s.load])).toEqual([[2, 'auto', 'rum'], [1, 'auto', 'cane']])
		run(game, 420)
		expect(route.earned).toBeGreaterThan(0)
	})

	it('togliere una tappa a una rotta di due ferma il mercantile in porto', () => {
		const { game, route, ship } = trading()
		run(game, 40)
		expect(game.setStops(route.id, [route.stops[1]])).toBe(true)
		run(game, 200)
		expect(route.waiting).toBeGreaterThan(20)
		expect(ship.path).toEqual([])
	})

	it('i mercantili nemici fanno la spola tra porti nemici', () => {
		const game = new Game(1)
		const trader = game.world.ships.find(s => s.owner === 'enemy' && s.category === 'cargo' && s.level === 2)!
		const visited = new Set<number>()
		run(game, 400, () => {
			for (const port of game.world.ports)
				if (port.owner === 'enemy' && Math.hypot(port.dock.x - trader.x, port.dock.z - trader.z) < 45) visited.add(port.id)
		})
		expect(visited.size).toBeGreaterThan(1)
	})

	it("l'isola produce fino a riempire il magazzino", () => {
		const game = new Game(1)
		const port = game.world.ports[0]
		run(game, 60)
		expect(port.stock.cane).toBeCloseTo(12, 0)
		game.away(3600)
		expect(port.stock.cane).toBeCloseTo(storeSize(port))
	})

	it('la distilleria consuma canna e ne fa rum', () => {
		const { game } = trading()
		const works = portOf(game, 2)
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
		const den = { x: -300, z: -440 }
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
		// Dal terzo livello servono le assi, ovunque siano nei propri porti.
		expect(game.upgradeTrader(route.id)).toBe(false)
		const { need } = game.shipQuote(ship).materials[0]
		portOf(game, 1).stock.plank = need - 1
		portOf(game, 2).stock.plank = 1
		expect(game.upgradeTrader(route.id)).toBe(true)
		expect(portOf(game, 1).stock.plank + portOf(game, 2).stock.plank).toBe(0)
		portOf(game, 1).stock.plank = 50
		expect(game.upgradeTrader(route.id)).toBe(false)
	})

	it('il primo mercantile si compra anche con il solo oro, gli altri vogliono le assi', () => {
		const { game, ship } = trading()
		const gold = game.player!.gold
		expect(game.buyTrader()).toBeNull()
		expect(game.buyWarship('ward')).toBeNull()
		expect(game.player!.gold).toBe(gold)
		game.world.ships = game.world.ships.filter(s => s !== ship)
		expect(game.buyTrader()).not.toBeNull()
	})

	it('le navi non superano il limite e il carico passa tra nave e magazzino', () => {
		const { game } = trading()
		portOf(game, 2).stock.plank = 16
		expect(game.buyTrader()).not.toBeNull()
		expect(game.buyTrader()).toBeNull()
		const { stock } = portOf(game, 2)
		stock.rum = 9
		const before = game.player!.cargo.rum
		expect(game.moveGoods('rum', 100)).toBe(9)
		expect(game.player!.cargo.rum).toBeCloseTo(before + 9)
		expect(game.moveGoods('rum', -4)).toBe(-4)
		expect(stock.rum).toBeCloseTo(4)
	})
})

describe('battaglia', () => {
	it('comincia quando si va addosso a un nemico che si vede, non da lontano', () => {
		const game = new Game(3)
		const player = game.player!
		const enemy = game.world.ships.find(s => s.owner === 'enemy' && s.category === 'cargo')!
		game.world.ships = [player, enemy]
		player.hp = enemy.hp = 1e5
		game.attack(enemy.id)
		const sight = visionOf(player)
		Object.assign(enemy, { path: [], wait: 1e6 })
		const start = distance(player, enemy)
		let far = false
		let near = false
		let first = 0
		run(game, 60, () => {
			if (!game.inBattle) return
			first ||= distance(player, enemy)
			if (distance(player, enemy) > sight + 1) far = true
			else near = true
		})
		expect([far, near]).toEqual([false, true])
		if (start > sight) expect(first).toBeGreaterThan(statsFor(player).range + 1)
		game.disengage()
		enemy.targetId = null
		expect(game.inBattle).toBe(false)
	})
})

describe('ormeggio', () => {
	const PIER = 1.6
	/** Quanto lo scafo entra nel pontile, campionando il suo contorno. */
	const overlap = (game: Game) => {
		const player = game.player!
		const half = shipLength(player.level) / 2
		const beam = half * CATEGORIES.flagship.beam
		const [sin, cos] = [Math.sin(player.heading), Math.cos(player.heading)]
		return game.world.ports.filter(port => distance(port.dock, player) < 25).some(port =>
			Array.from({ length: 21 }, (_, i) => (i / 10 - 1) * half).some(along =>
				[-beam, 0, beam].some(across => {
					const p = fromPier(port, { x: player.x + sin * along + cos * across, z: player.z + cos * along - sin * across })
					return Math.abs(p.side) < PIER && p.forward > -12 && p.forward < 4
				}),
			),
		)
	}

	it('la nave si ferma accanto al molo e riparte senza mai attraversarlo', () => {
		for (const map of [1, 2, 3])
			for (const level of [1, 5, 10]) {
				const game = new Game(map)
				const { player } = game
				game.setLevel(level)
				player!.hp = 1e6
				const port = portOf(game, 1)
				const away = game.world.ports.find(p => p.id === 2)!
				game.sailTo(away.dock)
				run(game, 6)
				let crossed = 0
				const watch = () => {
					if (overlap(game)) crossed++
				}
				game.dockAt(1)
				run(game, 30, watch)
				expect(player!.docked).toBe(true)
				expect(distance(player!, berthAt(game.world.islands, port, player!))).toBeLessThan(0.5)
				expect(shoreDistance(game.world.islands, player!)).toBeGreaterThan(2.5)
				game.sailTo(away.dock)
				run(game, 10, watch)
				expect(crossed, `mappa ${map}, livello ${level}`).toBe(0)
			}
	}, 20_000)

	it('con il porto affollato si fa largo e attracca, senza scatti e senza spingere nessuno sul molo', () => {
		for (const map of [3, 7])
			for (const level of [1, 14, 25]) {
				const game = new Game(map)
				const player = game.player!
				const port = portOf(game, 1)
				game.setLevel(level)
				const out = (side: number, forward: number) => {
					const [sin, cos] = [Math.sin(port.dockHeading), Math.cos(port.dockHeading)]
					return { x: port.dock.x + sin * forward + cos * side, z: port.dock.z + cos * forward - sin * side }
				}
				const berth = fromPier(port, berthAt(game.world.islands, port, player))
				Object.assign(player, out(0, 60), { docked: false, dockPort: null })
				// Due mercantili fermi proprio sul posto di ormeggio e sulla strada per arrivarci.
				const model = { ...player, category: 'cargo' as const, points: pointsFor('cargo', 5), level: 5, post: null, path: [], targetId: null }
				const others = [out(berth.side, berth.forward + 2), out(berth.side, 23), out(-berth.side - 4, 36)].map((at, i) => ({ ...structuredClone(model), id: 9000 + i, ...at, home: { ...at } }))
				game.world.ships = [player, ...others]
				game.dockAt(1)
				let seconds = 0
				run(game, 25, () => {
					seconds += 1 / 30
					for (const ship of others) {
						expect(distance(ship, ship.home), 'scatto').toBeLessThan(0.4)
						ship.home = { x: ship.x, z: ship.z }
						const at = fromPier(port, ship)
						expect(Math.abs(at.side) < PIER && at.forward > -12 && at.forward < 4, 'sul molo').toBe(false)
					}
					return player.docked && distance(player, berthAt(game.world.islands, port, player)) < 0.5
				})
				expect(player.docked, `mappa ${map}, livello ${level}`).toBe(true)
				expect(seconds, `mappa ${map}, livello ${level}`).toBeLessThan(20)
			}
	}, 20_000)
})

describe('filiere', () => {
	const yard = (id: number, stock: Partial<Record<GoodId, number>>, levels = {}) => {
		const port = PORTS.find(p => p.id === id)!
		return { ...port, share: 1, stock: { ...NO_TRADE, ...stock }, levels: { store: 1, work: 1, step: 1, tower: 0, ...levels } }
	}
	const total = (port: ReturnType<typeof yard>) => stockUsed(port)

	it('il passaggio successivo lavora solo se costruito, e si può fermare', () => {
		const idle = yard(5, { grain: 20 }, { step: 0 })
		produce(idle, 60)
		expect(idle.stock.flour).toBe(0)
		const mill = yard(5, { grain: 20 })
		produce(mill, 60)
		expect(mill.stock.flour).toBeCloseTo(3)
		expect(mill.stock.grain).toBeCloseTo(24)
		mill.share = 0
		produce(mill, 60)
		expect(mill.stock.flour).toBeCloseTo(3)
	})

	it('una ricetta aspetta tutti gli ingredienti', () => {
		const port = yard(2, { biscuit: 10 })
		produce(port, 60)
		expect(port.stock.ration).toBe(0)
		port.stock.rum = 5
		produce(port, 60)
		expect(port.stock.ration).toBeCloseTo(2)
		expect(port.stock.biscuit).toBeCloseTo(8)
	})

	it('il magazzino non trabocca e non si blocca da solo', () => {
		for (const { id } of PORTS) {
			const port = yard(id, {})
			const inputs = [port.turns?.from, ...Object.keys(port.step?.from ?? {})].filter(g => g && g !== port.makes?.good && g !== port.turns?.to) as GoodId[]
			for (let i = 0; i < 400; i++) {
				produce(port, 30)
				for (const good of inputs) port.stock[good] += Math.floor(roomFor(port, good))
				expect(total(port)).toBeLessThanOrEqual(storeSize(port) + 0.01)
			}
			// Anche a magazzino pieno, chi trasforma ha ancora di che lavorare.
			for (const good of inputs) expect(port.stock[good] + port.stock[(port.step?.to ?? port.turns?.to)!], `porto ${id}`).toBeGreaterThan(1)
		}
	})

	it('senza materiali non si costruisce, e costruendo si consumano', () => {
		const game = new Game(3)
		const player = game.player!
		game.dockAt(1)
		run(game, 20)
		Object.assign(player, { gold: 5000, level: 3 })
		player.cargo.plank = 1
		expect(game.quote('hull').ready).toBe(false)
		expect(game.buyGear('hull')).toBe(false)
		portOf(game, 1).stock.plank = 1
		expect(game.buyGear('hull')).toBe(true)
		expect(player.cargo.plank + portOf(game, 1).stock.plank).toBe(0)
		// La corazza non si compra: servono le scaglie.
		expect(game.buyGear('armour')).toBe(false)
		player.cargo.scale = 1
		player.cargo.ingot = 3
		const before = statsFor(player).maxHp
		expect(game.buyGear('armour')).toBe(true)
		expect(statsFor(player).maxHp).toBeGreaterThan(before)
	})

	it('le merci ingombranti occupano il loro spazio, e nessun porto vende i prodotti lavorati', () => {
		const game = new Game(3)
		const player = game.player!
		game.dockAt(1)
		run(game, 20)
		Object.assign(player, { gold: 5000, cargo: { ...NO_TRADE, cannon: 2, iron: 1 } })
		expect(cargoUsed(player.cargo)).toBe(9)
		expect(canTrade(player, { ...NO_TRADE, cannon: 1 }, game.port)).toBe(false)
		// Al porto dei viveri il ferro non serve, al bacino sì.
		expect(canTrade(player, { ...NO_TRADE, iron: -1 }, game.port)).toBe(false)
		expect(canTrade(player, { ...NO_TRADE, iron: -1 }, portOf(game, 2))).toBe(true)
		portOf(game, 1).stock.plank = 100
		game.moveGoods('plank', 100)
		expect(cargoUsed(player.cargo)).toBeLessThanOrEqual(statsFor(player).hold)
	})

	it("finito il cibo l'equipaggio mangia gallette e razioni", () => {
		const cargo = { ...NO_TRADE, food: 1, water: 5, biscuit: 1, ration: 1 }
		expect(foodOf(cargo)).toBe(9)
		eat(cargo, 2.5)
		expect(cargo.food).toBe(0)
		expect(cargo.biscuit).toBeCloseTo(0.5)
		expect(moodGoal(cargo)).toBe(100)
		eat(cargo, 100)
		expect(foodOf(cargo)).toBe(0)
	})

	it('con la qualità la merce si vende meglio ovunque', () => {
		const { dockPort, ...player } = new Game(1).player!
		const at = (work: number) =>
			new Game(3, { map: 1, player: { ...player, dockPort }, ports: [{ ...ownPort(1), levels: { store: 1, work } }, ownPort(2)], routes: [] })
		const price = (work: number) => sellPrice('cane', portOf(at(work), 2))
		expect(price(2)).toBe(price(1))
		expect(price(3)).toBeCloseTo(price(1) * 1.25)
		expect(price(20)).toBeCloseTo(price(1) * 1.5)
	})
})

describe('isola conquistata per intero', () => {
	it('toglie la nebbia tutto intorno, anche riaprendo la partita', () => {
		const { dockPort, ...player } = new Game(1).player!
		const open = (ids: number[]) => {
			const game = new Game(3, { map: 1, player: { ...player, dockPort }, ports: ids.map(ownPort), routes: [] })
			const { center, radius } = game.world.islands[0]
			return Array.from({ length: 12 }, (_, i) => (i / 12) * Math.PI * 2).filter(a =>
				game.vision.knows({ x: center.x + Math.sin(a) * (radius + 30), z: center.z + Math.cos(a) * (radius + 30) }),
			).length
		}
		expect(open([1])).toBeLessThan(12)
		expect(open([1, 5])).toBe(12)
	})
})

describe('giri dei mercantili', () => {
	const setup = () => {
		const game = new Game(1)
		for (const port of game.world.ports) port.owner = 'player'
		game.world.ships = [game.player!]
		game.world.respawns = []
		game.world.lairs = []
		game.setLevel(10)
		game.player!.gold = 5000
		return game
	}
	const buy = (game: Game) => {
		const port = portOf(game, 2)
		Object.assign(game.player!, { docked: true, dockPort: 2, x: port.dock.x, z: port.dock.z, path: [] })
		return game.buyTrader()!
	}

	it('ogni merce scende dove serve, resta a bordo se serve più avanti e altrimenti si vende', () => {
		const game = setup()
		const portById = (id: number) => portOf(game, id)
		const stops = [1, 7, 2].map(id => stopAt(portById(id)))
		expect(stops.map(s => s.load)).toEqual(['cane', 'water', 'rum'])
		expect(tripsOf(stops, portById)).toEqual([
			{ good: 'cane', from: 0, to: 2, fate: 'store' },
			{ good: 'water', from: 1, to: 2, fate: 'sell' },
			{ good: 'water', from: 1, to: 0, fate: 'sell' },
			{ good: 'rum', from: 2, to: 0, fate: 'sell' },
			{ good: 'rum', from: 2, to: 1, fate: 'sell' },
		])
	})

	it('in ogni mare ogni merce si vende da qualche parte, lontano da chi la produce', () => {
		for (const number of [1, 2, 3, 4, 5, 6]) {
			const ports = PORTS.map(p => portInSea(p, seaOf(number)))
			const goods = new Set(ports.flatMap(p => [p.makes?.good, p.turns?.to, p.step?.to]).filter(id => !!id) as GoodId[])
			for (const good of goods) {
				const makers = ports.filter(p => p.makes?.good === good || p.turns?.to === good || p.step?.to === good)
				expect(ports.some(p => p.buys.includes(good) && !makers.includes(p)), `${good} nel mare ${number}`).toBe(true)
			}
		}
	})

	it('un porto compra solo ciò che lavora o che la sua gente chiede', () => {
		const mill = portInSea(PORTS.find(p => p.id === 4)!, seaOf(1))
		expect(mill.turns).toMatchObject({ from: 'grain', to: 'flour' })
		expect(mill.buys).toContain('grain')
		expect(mill.buys).not.toContain('cane')
		expect(mill.sells).toEqual(['food', 'water', 'rum', 'ball'])
	})

	it('scelta una merce e una meta il giro si compone da solo, e la merce lavorata prosegue', () => {
		const game = setup()
		const portById = (id: number) => portOf(game, id)
		const idle = [{ portId: 2, deliver: 'auto' as const, load: null, via: [] }]
		const first = withTrip(idle, 'grain', 5, 4, portById)
		expect(first.map(s => [s.portId, s.load])).toEqual([[5, 'grain'], [4, null]])
		// La farina del mulino si porta al porto dei viveri.
		const second = withTrip(first, 'flour', 4, 1, portById)
		expect(second.map(s => [s.portId, s.load])).toEqual([[5, 'grain'], [4, 'flour'], [1, null]])
		expect(tripsOf(second, portById).map(t => [t.good, t.fate])).toEqual([['grain', 'store'], ['flour', 'sell']])
		// La distilleria rimanda indietro il rum: lì la canna, qui il rum.
		expect(withTrip(idle, 'cane', 1, 2, portById).map(s => s.load)).toEqual(['cane', 'rum'])
	})

	it('una merce che nessuno vuole non si carica, e se è già a bordo si lascia in magazzino', () => {
		const game = setup()
		const route = buy(game)
		const stop = (portId: number, load: GoodId | null = null) => ({ portId, deliver: 'auto' as const, load, via: [] })
		game.setStops(route.id, [stop(5, 'grain'), stop(6)])
		const ship = game.fleet.shipOf(route)!
		const portById = (id: number) => portOf(game, id)
		expect(tripsOf(route.stops, portById)).toEqual([])
		expect(fateAt(route.stops, 1, 'grain', portById)).toBe('store')
		portOf(game, 5).stock.grain = 60
		run(game, 200, () => ship.cargo.grain > 0)
		expect(ship.cargo.grain).toBe(0)
	})

	it('la distribuzione divide il carico in parti uguali tra i porti che lo comprano', () => {
		const game = setup()
		const route = buy(game)
		portOf(game, 2).stock.rum = 100
		const stops = game.fleet.distribution('rum', 2)
		expect(stops[0]).toMatchObject({ portId: 2, load: 'rum' })
		// I porti che fanno già rum non ne hanno bisogno.
		expect(stops.map(s => s.portId)).not.toContain(9)
		game.setStops(route.id, stops)
		const ship = game.fleet.shipOf(route)!
		let before = 0
		const sold: number[] = []
		run(game, 900, () => {
			if (ship.cargo.rum < before) sold.push(before - ship.cargo.rum)
			before = ship.cargo.rum
			return sold.length === 3
		})
		expect(sold).toHaveLength(3)
		expect(Math.max(...sold) - Math.min(...sold)).toBeLessThanOrEqual(1)
	})

	it('si carica ciò che il porto produce, e ciò che ha da parte in magazzino', () => {
		const game = setup()
		const port = portOf(game, 5)
		expect(loadsAt(port)).toEqual(['grain'])
		port.levels.step = 1
		port.stock.plank = 4
		expect(loadsAt(port)).toEqual(['grain', 'flour', 'plank'])
	})

	it('una nave si vende con la sua rotta, o cambia tipo tenendo il livello', () => {
		const game = setup()
		const route = buy(game)
		const ship = game.fleet.shipOf(route)!
		game.upgradeTrader(route.id)
		const gold = game.player!.gold
		expect(game.refit(ship.id, 'ward')).toBe(true)
		expect(ship).toMatchObject({ category: 'ward', level: 2 })
		expect(ship.points).toEqual(pointsFor('ward', 2))
		expect(game.player!.gold).toBeLessThan(gold)
		expect(game.world.routes).toHaveLength(0)
		expect(ship.post).not.toBeNull()
		expect(game.refit(ship.id, 'cargo')).toBe(true)
		expect(game.world.routes).toMatchObject([{ shipId: ship.id, level: 2 }])
		run(game, 60, () => !!game.mooredAt(ship))
		const before = game.player!.gold
		expect(game.sellShip(ship.id)).toBe(true)
		// Prezzo d'acquisto più metà di ciò che è costato il livello 2.
		expect(game.player!.gold).toBe(before + 220 + 50)
		expect(game.world.routes).toHaveLength(0)
		expect(game.sellShip(game.player!.id)).toBe(false)
	})

	it('un mercantile in mare si vende solo dopo aver attraccato, e si può cambiare idea', () => {
		const game = setup()
		const route = buy(game)
		game.setStops(route.id, game.fleet.between(2, 1))
		const ship = game.fleet.shipOf(route)!
		run(game, 60, () => distance(ship, portOf(game, 2).dock) > 60)
		expect(game.sellShip(ship.id)).toBe(false)
		expect(game.putOnSale(route.id)).toBeTruthy()
		expect(game.world.ships).toContain(ship)
		// Con una rotta nuova non si vende più.
		game.setStops(route.id, game.fleet.between(2, 1))
		run(game, 90)
		expect(game.world.ships).toContain(ship)
		run(game, 90, () => route.waiting === null)
		game.putOnSale(route.id)
		run(game, 120, () => !game.world.ships.includes(ship))
		expect(game.world.ships).not.toContain(ship)
		expect(game.world.routes).not.toContain(route)
	})

	it('tolto dalla rotta un mercantile aspetta in porto e il cantiere non lo rimpiazza', () => {
		const game = setup()
		const route = buy(game)
		game.setStops(route.id, game.fleet.between(2, 1))
		route.renew = true
		run(game, 20)
		const port = game.retire(route.id)!
		run(game, 120)
		expect(route.stops.map(s => s.portId)).toEqual([port.id])
		expect(route.waiting).toBeGreaterThan(0)
		expect(route.renew).toBe(false)
	})

	it('con un carico minimo la nave aspetta finché ce n\'è abbastanza, anche a gioco chiuso', () => {
		const game = setup()
		const route = buy(game)
		const ship = game.fleet.shipOf(route)!
		const stop = (portId: number, load: GoodId | null, least?: number) => ({ portId, deliver: 'auto' as const, load, least, via: [] })
		game.setStops(route.id, [stop(1, 'cane', 40), stop(2, null)])
		let least = Infinity
		const watch = () => {
			if (route.next === 1 && route.waiting === null) least = Math.min(least, ship.cargo.cane)
		}
		run(game, 60, watch)
		// Molto oltre la sosta normale è ancora lì.
		run(game, 100, watch)
		expect(least).toBe(Infinity)
		run(game, 400, watch)
		expect(least).toBeGreaterThanOrEqual(40)
		// Un minimo più grande della stiva vale quanto la stiva.
		route.stops[0].least = 9999
		least = Infinity
		run(game, 900, () => (watch(), least < Infinity))
		expect(least).toBe(statsFor(ship).hold)

		route.stops[0].least = 40
		const rum = () => portOf(game, 2).stock.rum
		const before = rum()
		game.away(3600)
		expect(rum()).toBeGreaterThan(before + 40)
	})

	it('il bilancio di un porto dice quanto avanza di ogni merce, e il livello sale ogni quattro miglioramenti', () => {
		const port = portOf(setup(), 8)
		Object.assign(port.levels, { store: 5, work: 6, step: 6, tower: 6 })
		expect(balanceOf(port)).toMatchObject([{ good: 'iron' }, { good: 'ingot' }])
		const [iron, ingot] = balanceOf(port)
		expect([iron.made, iron.used, iron.left, ingot.made]).toEqual([15, 12, 3, 6].map(n => expect.closeTo(n)))
		expect(portLevel(port)).toBe(6)
		// Il ferro non basta a una fonderia molto più grande.
		port.levels.step = 20
		expect(balanceOf(port)[1].made).toBeCloseTo(7.5)
		Object.assign(port.levels, { store: 1, work: 1, step: 0, tower: 0 })
		expect(portLevel(port)).toBe(1)
	})

	it('la ricerca trova solo ciò che sta nel mare conosciuto', () => {
		const fresh = new Game(1)
		expect(enemyShips(fresh).length).toBeLessThan(fresh.world.ships.filter(s => s.owner === 'enemy').length)
		fresh.vision.explored.fill(1)
		expect(enemyShips(fresh)).toHaveLength(fresh.world.ships.filter(s => s.owner === 'enemy' && !isBeast(s.category)).length)
		expect(lairs(fresh)).toHaveLength(fresh.world.lairs.length)
		const grain = dealers(fresh, 'grain')
		expect(grain.filter(d => d.makes).map(d => d.port.id)).toEqual([5])
		expect(grain.filter(d => d.works).map(d => d.port.id)).toContain(4)
	})

	it('un nemico trovato con la ricerca si raggiunge e si attacca appena è in vista', () => {
		const game = new Game(1)
		game.setTrials({ heal: true, hold: false, supplies: true, clock: false })
		game.vision.explored.fill(1)
		const prey = enemyShips(game).filter(f => !f.seen && !f.guards).sort((a, b) => a.level - b.level)[0]
		expect(game.hunt(prey)).toBe(true)
		expect(game.player!.targetId).toBeNull()
		// Resta nella nebbia finché non lo si vede davvero.
		expect(game.sees(game.ship(prey.shipId)!)).toBe(false)
		run(game, 400, () => game.player!.targetId !== null)
		expect(game.player).toMatchObject({ targetId: prey.shipId, chasing: true })
		expect(game.quarry).toBeNull()
	})

	it('chi è nella nebbia sta sempre dentro la zona indicata, che non rivela il punto esatto', () => {
		const game = new Game(1)
		game.vision.explored.fill(1)
		const far: number[] = []
		let moves = 0
		let checks = 0
		const last = new Map<string, number>()
		for (let i = 0; i < 120; i++) {
			run(game, 1)
			for (const { key, at, r, seen, shipId, category } of enemyShips(game)) {
				const ship = game.ship(shipId)!
				if (seen || category === 'tower') {
					expect([r, distance(at, ship)]).toEqual([0, 0])
					continue
				}
				expect(distance(at, ship)).toBeLessThanOrEqual(r)
				far.push(distance(at, ship))
				checks++
				if (last.has(key) && last.get(key) !== at.x) moves++
				last.set(key, at.x)
			}
		}
		// Il centro non è la nave, e la zona non la segue passo passo.
		expect(far.reduce((a, b) => a + b) / far.length).toBeGreaterThan(15)
		expect(moves).toBeLessThan(checks * 0.05)
	})

	it('chi è in vista di un\'isola del giocatore si trova nel punto esatto, anche lontano dalla sua nave', () => {
		const game = new Game(1)
		const port = game.world.ports.find(p => p.owner === 'player')!
		const enemy = game.world.ships.find(s => s.owner === 'enemy' && s.guards === null && !isBeast(s.category))!
		const out = port.vision * 0.8
		Object.assign(enemy, { x: port.dock.x + Math.sin(port.dockHeading) * out, z: port.dock.z + Math.cos(port.dockHeading) * out, path: [] })
		Object.assign(game.player!, { x: port.dock.x + 600, z: port.dock.z })
		run(game, 0.3)
		const found = enemyShips(game).find(f => f.shipId === enemy.id)!
		expect(found).toMatchObject({ seen: true, r: 0, at: { x: enemy.x, z: enemy.z } })
	})

	it('"Vai lì" raggiunge ogni nave dove la si intravede, anche se si sposta, e non la attacca', () => {
		const model = new Game(1)
		model.vision.explored.fill(1)
		const foes = enemyShips(model).filter(f => !f.seen && !f.guards)
		expect(foes.length).toBeGreaterThan(5)
		for (const { shipId } of foes) {
			const game = new Game(1)
			game.setTrials({ heal: true, hold: false, supplies: true, clock: false })
			game.vision.explored.fill(1)
			const { player } = game
			const prey = game.ship(shipId)!
			// Solo loro due: chi si mette in mezzo non c'entra con la ricerca.
			game.world.ships = [player!, prey]
			prey.fierce = false
			expect(game.hunt({ shipId }, true)).toBe(true)
			run(game, 400, () => game.quarry === null)
			expect(game.quarry).toBeNull()
			expect(game.world.events).toContainEqual({ type: 'spotted', shipId, calm: true })
			expect(game.vision.clarity(prey)).toBeGreaterThan(0.4)
			expect(player).toMatchObject({ targetId: null, chasing: false, path: [] })
		}
	}, 30_000)

	it('se affondano chi si sta cercando, la nave si ferma e lo si dice', () => {
		const game = new Game(1)
		game.vision.explored.fill(1)
		const prey = enemyShips(game).find(f => !f.seen && !f.guards)!
		game.hunt(prey)
		run(game, 2)
		game.world.ships = game.world.ships.filter(s => s.id !== prey.shipId)
		run(game, 0.1)
		expect(game.world.events).toContainEqual({ type: 'vanished' })
		expect([game.quarry, game.player!.path]).toEqual([null, []])
	})

	it('la raccolta svuota le casse e porta l\'oro alla prima tappa', () => {
		const game = setup()
		const route = buy(game)
		for (const port of game.world.ports) Object.assign(port, { income: 0, chest: 0 })
		portOf(game, 1).chest = 40
		portOf(game, 7).chest = 25
		const before = game.player!.gold
		expect(game.setStops(route.id, game.fleet.collection(2))).toBe(true)
		expect(route.stops).toHaveLength(10)
		const ship = game.fleet.shipOf(route)!
		run(game, 900, () => game.world.ports.reduce((sum, p) => sum + p.chest, 0) === 0 && ship.gold === 0)
		expect(game.player!.gold).toBe(before + 65)
		expect(route.earned).toBe(65)
	})

	it('con l\'oro a bordo la stessa strada è più rischiosa', () => {
		const game = setup()
		const route = buy(game)
		const danger = { ...portOf(game, 1).dock, r: 400, level: 9, lair: false }
		game.fleet.dangers.splice(0, 99, danger)
		const stops = game.fleet.between(2, 1)
		game.setStops(route.id, stops)
		const plain = game.fleet.plan(route).chance
		game.setStops(route.id, stops.map(s => ({ ...s, collect: true })))
		expect(game.fleet.plan(route).chance).toBeLessThan(plain)
	})

	it('il cantiere rimpiazza la nave persa, ma dopo due di fila si ferma', () => {
		const game = setup()
		const route = buy(game)
		game.setStops(route.id, game.fleet.between(2, 1))
		game.upgradeTrader(route.id)
		route.renew = true
		portOf(game, 5).stock.plank = 100
		const sink = () => {
			const ship = game.fleet.shipOf(route)!
			ship.hp = 0
			game['damage'](ship, { damage: 1, fromId: 0, end: ship, look: 'ball' } as unknown as Shot)
		}
		sink()
		expect(game.fleet.shipOf(route)).toBeUndefined()
		const gold = game.player!.gold
		run(game, BUILD_SECONDS + 2)
		expect(game.fleet.shipOf(route)?.level).toBe(2)
		expect(game.player!.gold).toBeLessThan(gold)
		sink()
		run(game, BUILD_SECONDS * 2)
		expect(route.losses).toBe(2)
		expect(game.fleet.shipOf(route)).toBeUndefined()
	})

	it('un porto con una difesa fissa riceve le navi che mancano', () => {
		const game = setup()
		Object.assign(portOf(game, 6).garrison, { ward: 1, level: 3 })
		// Senza assi il cantiere aspetta, e dice quante ne mancano.
		run(game, BUILD_SECONDS + 2)
		expect(game.squadron.ships).toEqual([])
		expect(game.yard.state!.missing).toEqual([['plank', expect.any(Number)]])
		portOf(game, 5).stock.plank = 100
		run(game, BUILD_SECONDS + 2)
		const [ship] = game.squadron.mates({ kind: 'guard', id: 6 })
		expect([ship.category, ship.level]).toEqual(['ward', 3])
	})
})

describe('movimento dei mostri', () => {
	const alone = () => {
		const game = new Game(1)
		game.world.ships = [game.player!]
		game.world.respawns = []
		const lair = game.world.lairs[0]
		for (const other of game.world.lairs) Object.assign(other, { shipId: null, left: 1e6, rest: 1e6 })
		const beast = game['addShip']('enemy', { category: 'serpent', level: 9, home: lair, roam: 15 })
		lair.shipId = beast.id
		return { game, beast, lair }
	}

	it('il serpente gira nel suo covo senza fermarsi né scattare', () => {
		const { game, beast, lair } = alone()
		run(game, 5)
		let [heading, spin] = [beast.heading, beast.spin / 30]
		run(game, 60, () => {
			const now = beast.heading - heading
			expect(Math.abs(now - spin)).toBeLessThan(0.003)
			expect(beast.speed).toBeGreaterThan(0.8)
			expect(Math.hypot(beast.x - lair.x, beast.z - lair.z)).toBeLessThan(lair.r)
			;[heading, spin] = [beast.heading, now]
		})
	})

	it('un mostro attacca solo chi ha di fronte', () => {
		const { game, beast } = alone()
		const at = (angle: number) => ({ x: beast.x + Math.sin(beast.heading + angle) * 10, z: beast.z + Math.cos(beast.heading + angle) * 10 })
		expect(game.bears(beast, at(0.3))).toBe(true)
		expect(game.bears(beast, at(Math.PI / 2))).toBe(false)
		expect(game.bears(beast, at(Math.PI))).toBe(false)
	})
})

describe('merce dei mercantili nemici', () => {
	it('viene dal porto più vicino e metà resta a galla', () => {
		const game = new Game(1)
		const prey = game.world.ships.find(s => s.owner === 'enemy' && s.category === 'cargo' && s.guards === null)!
		const [good, amount] = Object.entries(prey.cargo).find(([, n]) => n > 0)!
		expect(amount).toBeGreaterThanOrEqual(2)
		const player = game.player!
		player.level = 3
		prey.hp = 1
		game['damage'](prey, { damage: 5, fromId: player.id, end: prey, look: 'ball' } as unknown as Shot)
		const barrel = game.world.barrels.find(b => b.good?.id === good)!
		expect(barrel.good!.amount).toBe(Math.floor(amount / 2))
		expect(barrel.drawn).toBe(true)
	})

	it('la merce ingombrante non supera la stiva', () => {
		const game = new Game(1)
		const player = game.player!
		player.cargo = { ...NO_GOODS }
		const amount = 9999
		game.world.barrels = [{ id: 1, x: player.x, z: player.z, gold: 0, good: { id: 'cannon', amount }, life: 50, drawn: false }]
		run(game, 0.1)
		expect(player.cargo.cannon).toBeGreaterThan(0)
		expect(cargoUsed(player.cargo)).toBeLessThanOrEqual(statsFor(player).hold)
	})
})

describe('ammiraglio e mari', () => {
	/** Una partita con quasi tutti i porti di un mare, e gli ammiragli di quelli prima già battuti. */
	const ruler = (sea = 1) => {
		const game = new Game(3)
		const seas = Array.from({ length: sea }, (_, i) => ({ number: i + 1, map: 3 + i, generated: true, beaten: i + 1 < sea, lairs: [] }))
		const ports = [1, 2, 3, 5, 6, 7, 8, 9].map(id => ({ id: idIn(sea, id, PORTS_EACH), owner: 'player' as const, chest: 0, stock: { ...NO_GOODS }, levels: { store: 1, work: 1 } }))
		return new Game(3, { map: 3, seas, player: { ...game.player!, ...moved(game.player!, originOf(sea)), dockPort: null }, routes: [], ports })
	}
	const bossOf = (game: Game, sea = 1) => game.bossNear(originOf(sea))
	const portsOf = (game: Game, sea: number) => game.world.ports.filter(p => p.sea === sea)

	it('con otto porti arriva, con la scorta, lontano da coste e porti', () => {
		expect(bossOf(new Game(3))).toBeUndefined()
		for (const map of [1, 2, 3, 4, 5]) {
			const game = new Game(map)
			for (const port of game.world.ports.slice(0, 8)) port.owner = 'player'
			game['summonBoss'](1)
			const boss = bossOf(game)!
			expect(boss.fierce).toBe(true)
			expect(seaAt(boss)).toBe(1)
			expect(shoreDistance(game.world.islands, boss)).toBeGreaterThan(20)
			expect(Math.min(...game.world.ports.map(p => distance(p.dock, boss)))).toBeGreaterThan(80)
			expect(game.world.ships.filter(s => inSuite(s, boss))).toHaveLength(3)
			game['summonBoss'](1)
			expect(game.world.ships.filter(s => s.category === 'boss')).toHaveLength(1)
		}
	})

	it('chi tocca la scorta li ha contro tutti, e affondarlo apre il mare dopo', () => {
		const game = ruler()
		const boss = bossOf(game)!
		const mate = game.world.ships.find(s => s !== boss && inSuite(s, boss))!
		const shot = (end: Point) => ({ damage: 1, fromId: game.player!.id, end, look: 'ball' }) as unknown as Shot
		game['damage'](mate, shot(mate))
		expect(boss.targetId).toBe(game.player!.id)
		expect(game.world.seas.map(s => s.open)).toEqual([true, false, false])
		expect(portsOf(game, 2)).toHaveLength(0)
		const strangers = () => game.world.ships.filter(s => seaAt(s) === 2).length
		expect(strangers()).toBe(0)
		boss.hp = 1
		game['damage'](boss, shot(boss))
		expect(game.world.seas.map(s => [s.beaten, s.open])).toEqual([[true, true], [false, true], [false, false]])
		expect(game.world.tally.sunk).toBe(1)
		expect(game.world.events.some(e => e.type === 'bossBeaten')).toBe(true)
		expect(portsOf(game, 2).filter(p => p.owner === 'player').map(p => p.id)).toEqual([11])
		expect(strangers()).toBeGreaterThan(30)
		game['summonBoss'](1)
		expect(bossOf(game)).toBeUndefined()
	})

	it('battuto il terzo ammiraglio il mondo cresce, e ciò che si era visto resta', () => {
		const game = ruler(3)
		const seen = { x: game.player!.x, z: game.player!.z }
		const boss = bossOf(game, 3)!
		expect(game.world.seas).toHaveLength(4)
		boss.hp = 1
		game['damage'](boss, { damage: 1, fromId: game.player!.id, end: boss, look: 'ball' } as unknown as Shot)
		expect(game.world.seas).toHaveLength(5)
		expect(game.world.seas[3].open).toBe(true)
		expect(game.vision.knows(seen)).toBe(true)
		run(game, 2)
		expect(seaAt(game.shores[4].islands[0].center)).toBe(5)
	})

	it('nei mari dopo tutto è più forte, ma solo i cacciatori attaccano per primi', () => {
		const near = new Game(3)
		const far = ruler(2)
		const fierce = (g: Game, sea: number) => g.world.ships.filter(s => s.fierce && seaAt(s.home) === sea && !(bossOf(g, sea) && inSuite(s, bossOf(g, sea)!))).length
		expect(fierce(far, 2)).toBe(fierce(near, 1))
		expect(portsOf(far, 2)[3].defence.level).toBe(near.world.ports[3].defence.level + 5)
		expect(Math.min(...far.world.lairs.filter(l => l.sea === 2).map(l => l.level))).toBeGreaterThan(5)
		expect(goodsIn(near.world)).not.toContain('cloth')
		expect(goodsIn(far.world)).toContain('cloth')
	})

	it('ogni regola cambia il suo mare e non gli altri', () => {
		const { world } = ruler(6)
		const lairsOf = (sea: number) => world.lairs.filter(l => l.sea === sea).length
		for (const time of [0, 100, 200, 400]) expect(nightIn(time, world.seas[3])).toBe(true)
		expect(nightIn(100, world.seas[0])).toBe(false)
		expect(Math.min(...world.ports.filter(p => p.sea === 5).map(p => p.prices.water ?? 0))).toBeGreaterThan(2)
		expect(lairsOf(6)).toBeGreaterThan(lairsOf(4))
	})

	it('chi segue ed è rimasto in un altro mare ricompare accanto al giocatore', () => {
		const base = ruler()
		base.setLevel(8)
		const mate = { x: 0, z: 0, heading: 0, hp: 50, level: 2, points: pointsFor('ward', 2), category: 'ward' as const, post: { kind: 'follow' as const, id: 0 } }
		const seas = [1, 2].map(number => ({ number, map: number, generated: true, beaten: number === 1, lairs: [] }))
		const game = new Game(9, { map: 9, seas, player: { ...base.player!, dockPort: 11 }, routes: [], fleet: [mate, mate], ports: [{ id: 11, owner: 'player', chest: 0, stock: { ...NO_GOODS }, levels: { store: 1, work: 1 } }] })
		expect(game.player!.docked).toBe(true)
		expect(seaAt(game.player!)).toBe(2)
		for (const ship of game.squadron.ships) expect(distance(ship, game.player!)).toBeLessThan(70)
	})
})

describe('fazioni', () => {
	const brawl = (level = 6) => {
		const game = new Game(3)
		game.setLevel(level)
		const player = game.player!
		Object.assign(player, { docked: false, dockPort: null })
		for (let i = 0; i < 40 && !game.world.ships.some(s => s.brawler); i++) {
			Object.assign(player, game['navigator'].nearestSea({ x: -400 + i * 20, z: 400 - i * 13 }))
			game['vision'].look(game['eyes']())
			game.factions.launch(player)
		}
		return game
	}
	const fighters = (game: Game) => game.world.ships.filter(s => s.brawler)

	it('due contro due si combattono tra loro e chi affonda lascia barili', () => {
		const game = brawl()
		expect(fighters(game)).toHaveLength(4)
		run(game, 100, () => {
			for (const ship of fighters(game)) if (ship.targetId !== null) expect(game.ship(ship.targetId)?.faction).not.toBe(ship.faction)
			return fighters(game).length < 4
		})
		expect(fighters(game).length).toBeLessThan(4)
		expect(game.world.barrels.length).toBeGreaterThan(0)
		expect(game.world.respawns).toHaveLength(0)
	})

	it('chi si mette in mezzo a volte li ritrova alleati', () => {
		let united = 0
		for (let seed = 1; seed <= 40; seed++) {
			const game = brawl()
			game.world.seed = seed * 991
			const [victim] = fighters(game)
			game['damage'](victim, { damage: 1, fromId: game.player!.id, end: victim, look: 'ball' } as unknown as Shot)
			expect(victim.targetId).toBe(game.player!.id)
			if (fighters(game).every(s => s.targetId === game.player!.id)) united++
		}
		expect(united).toBeGreaterThan(6)
		expect(united).toBeLessThan(28)
	})

	it('finita la battaglia i superstiti se ne vanno', () => {
		const game = brawl()
		Object.assign(game.player!, game['navigator'].nearestSea({ x: 480, z: -480 }))
		run(game, 260, () => fighters(game).length === 0)
		expect(fighters(game)).toHaveLength(0)
	})
})

describe('strumenti di prova', () => {
	const NONE = { heal: false, hold: false, supplies: false, clock: false }

	it('con la vita infinita una bordata enorme non affonda, e in un secondo si guarisce', () => {
		const game = new Game(5)
		const player = game.player!
		const { maxHp } = statsFor(player)
		game.setTrials({ ...NONE, heal: true })
		const lair = game.world.lairs[0]
		Object.assign(player, { x: lair.x, z: lair.z, docked: false, dockPort: null })
		game.world.ships = [player]
		const shot = { fromId: -1, targetId: player.id, delay: 0, damage: maxHp * 50, from: player, end: { ...player }, time: 9, flight: 1, look: 'ball' } as unknown as Shot
		game.world.shots.push(shot)
		game.step(1 / 30)
		expect(game.player).toBe(player)
		expect(player.hp).toBeLessThan(maxHp / 2)
		run(game, 1.1)
		expect(player.hp).toBe(maxHp)
	})

	it('spenta la stiva infinita il carico resta, ma non se ne aggiunge altro', () => {
		const game = new Game(5)
		const player = game.player!
		game.setTrials({ ...NONE, hold: true })
		player.cargo.wood = 5000
		game.setTrials(NONE)
		run(game, 1)
		expect(player.cargo.wood).toBe(5000)
		expect(cargoUsed(player.cargo)).toBeGreaterThan(statsFor(player).hold)
		player.docked = true
		player.dockPort = 1
		player.gold = 1000
		expect(game.trade({ ...NO_TRADE, water: 1 })).toBe(false)
		expect(game.moveGoods('wood', -10)).toBe(-10)
	})

	it('le provviste ferme non calano in mare', () => {
		const game = new Game(5)
		const player = game.player!
		const lair = game.world.lairs[0]
		game.setTrials({ ...NONE, supplies: true, heal: true })
		Object.assign(player, { x: lair.x, z: lair.z, docked: false, dockPort: null })
		const { water } = player.cargo
		run(game, 20)
		expect(player.cargo.water).toBe(water)
	})

	it("l'ora scelta porta la notte e i mostri di notte", () => {
		const game = new Game(5)
		game.setTrials({ ...NONE, clock: true })
		game.setHour(13)
		run(game, 8)
		game.setHour(1)
		expect(dayTime(game.world.time)).toMatchObject({ night: true, dark: 1 })
		run(game, 8)
		expect(dayTime(game.world.time).hour).toBeCloseTo(1)
		const beasts = game.world.ships.filter(s => isBeast(s.category))
		expect(beasts.length).toBeGreaterThan(0)
		for (const beast of beasts) expect(CATEGORIES[beast.category].beast!.night).not.toBe(false)
	})

	it('un porto ridato al nemico torna difeso e senza torri del giocatore', () => {
		const game = new Game(5)
		const port = game.world.ports.find(p => p.owner === 'enemy' && p.defence.towers > 0)!
		expect(game.surrender(1)).toBe(false)
		expect(game.surrender(port.id)).toBe(false)
		game.world.ships = game.world.ships.filter(s => s.guards !== port.id)
		port.owner = 'player'
		port.levels.tower = 1
		game.sieges.raise(port)
		expect(game.surrender(port.id)).toBe(true)
		expect(port.owner).toBe('enemy')
		const guards = game.world.ships.filter(s => s.guards === port.id)
		expect(guards.length).toBe(port.defence.towers + port.defence.ships.length)
		expect(guards.every(s => s.owner === 'enemy')).toBe(true)
	})
})
