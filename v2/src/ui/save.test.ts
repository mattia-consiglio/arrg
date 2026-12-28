import { afterEach, describe, expect, it, vi } from 'vitest'
import { pointsFor, statsFor } from '../sim/data'
import { originOf, seaAt } from '../sim/chart'
import { Game } from '../sim/game'
import { parseSave, writeSave } from './save'

/** Prima delle corazze l'equipaggiamento aveva tre voci. */
const OLD_GEAR = { hull: 1, guns: 0, sails: 0 }
const OLD_CARGO = { food: 5, water: 5, rum: 1, cane: 0 }

const ship = (level: number) => ({ x: 0, z: 0, heading: 0, hp: 50, level, points: pointsFor('cargo', level), gear: OLD_GEAR, cargo: OLD_CARGO, gold: 3 })
const captain = { x: 0, z: 0, heading: 0, hp: 60, gold: 70, level: 4, xp: 5, points: pointsFor('flagship', 4), gear: OLD_GEAR, cargo: OLD_CARGO, mood: 60, freeRespec: false }
const levels = { store: 1, work: 1 }

const version5 = () => ({
	version: 5, map: 3, player: { ...captain, dockPort: null }, explored: '',
	ports: [{ id: 1, chest: 4, stock: {}, levels }, { id: 2, chest: 0, stock: {}, levels }],
	routes: [{ stops: [{ portId: 1, deliver: 'auto', load: null, via: [] }, { portId: 2, deliver: 'auto', load: null, via: [] }], next: 0, earned: 9, ship: ship(4) }],
	fleet: [{ x: 0, z: 0, heading: 0, hp: 40, level: 2, points: pointsFor('ward', 2), category: 'ward', post: { kind: 'follow', id: 0 } }],
})

/** Riapre una partita come farebbe il gioco, passando dal testo: lì un NaN diventa null. */
function reopen(save: object) {
	const saved = parseSave(JSON.parse(JSON.stringify(save)))
	expect(saved).toBeDefined()
	const game = new Game(1, saved!.game)
	for (let t = 0; t < 2; t += 0.05) game.step(0.05)
	return game
}

function expectHealthy(game: Game) {
	for (const s of game.world.ships) {
		const { maxHp } = statsFor(s)
		expect(Number.isFinite(maxHp), `vita massima di ${s.category}`).toBe(true)
		expect(s.hp).toBeGreaterThan(0)
		expect(s.hp).toBeLessThanOrEqual(maxHp)
	}
}

describe('partite salvate', () => {
	it('i mercantili salvati prima delle corazze hanno una vita valida', () => {
		const game = reopen(version5())
		expect(game.world.ships.some(s => s.owner === 'player' && s.category === 'cargo')).toBe(true)
		expectHealthy(game)
	})

	it('anche la nave di una partita di una versione più vecchia', () => {
		const { map, player, routes } = version5()
		expectHealthy(reopen({
			version: 4, map, player: { ...player, dockIsland: null }, islands: [{ id: 1, chest: 0, stock: {}, levels }],
			routes: routes.map(route => ({ ...route, stops: [{ islandId: 1, deliver: 'store', load: null }] })),
		}))
		expectHealthy(reopen({ version: 3, map, player: { ...captain, supplies: OLD_CARGO, dockIsland: null } }))
	})

	it('una partita già colpita si recupera senza perdere i progressi', () => {
		const save = version5()
		save.player.hp = NaN
		save.routes[0].ship.hp = NaN
		save.fleet[0].hp = NaN
		const game = reopen(save)
		expectHealthy(game)
		expect(game.player!.level).toBe(4)
		expect(game.player!.gold).toBeGreaterThanOrEqual(70)
		expect(game.world.routes[0].earned).toBeGreaterThanOrEqual(9)
	})

	it('le partite di prima delle munizioni ripartono armate, e le scelte sulle palle si ritrovano riaprendo', () => {
		const memory = new Map<string, string>()
		vi.stubGlobal('localStorage', { getItem: (k: string) => memory.get(k) ?? null, setItem: (k: string, v: string) => memory.set(k, v), removeItem: (k: string) => memory.delete(k) })
		const game = reopen(version5())
		const player = game.player!
		const [port] = game.world.ports.filter(p => p.owner === 'player')
		expect(player.cargo.ball).toBeGreaterThan(0)
		expect(port.stock.ball).toBe(port.goal * 2)
		player.cargo.ball = 0
		player.cargo.scrap = 7
		Object.assign(player, { prefers: 'scrap', quota: 5 })
		game.setLevel(4)
		game.world.ports.forEach(p => (p.levels.step = p.id === port.id ? 2 : p.levels.step))
		Object.assign(player, { gold: 10_000, dockPort: port.id, docked: true, x: port.dock.x, z: port.dock.z })
		player.cargo.ball = 0
		expect(game.chooseCraft('ball')).toBe(true)
		game.setArms(port.id, { goal: 200, workshop: 'both' })
		port.shelf = 3
		game.squadron.ships[0].cargo.ball = 1
		expect(writeSave(game, player)).toBe(true)
		const again = new Game(1, parseSave(JSON.parse(memory.get('arrg2.save')!))!.game)
		expect(again.player).toMatchObject({ prefers: 'scrap', quota: 5, cargo: { ball: 0 } })
		const same = again.world.ports.find(p => p.id === port.id)!
		expect(same).toMatchObject({ goal: 200, workshop: 'both', shelf: 3, step: { to: 'ball' }, levels: { step: 2 } })
		expect(same.refit).toBeGreaterThan(0)
		expect(same.buys).toContain('ingot')
		expect(again.squadron.ships[0].cargo.ball).toBe(1)
	})

	it('i difensori affondati restano affondati ricaricando, e quelli colpiti restano colpiti', () => {
		const memory = new Map<string, string>()
		vi.stubGlobal('localStorage', { getItem: (k: string) => memory.get(k) ?? null, setItem: (k: string, v: string) => memory.set(k, v), removeItem: (k: string) => memory.delete(k) })
		const game = new Game(5)
		const port = game.world.ports.find(p => p.owner === 'enemy' && p.defence.towers + p.defence.ships.length > 2)!
		const [down, hurt, ...well] = game.guardsOf(port.id)
		game.world.ships = game.world.ships.filter(s => s !== down)
		game.world.respawns.push({ spawn: { category: down.category, level: down.level, home: down.home, roam: 0, guards: port.id }, left: 200 })
		hurt.hp = 20
		writeSave(game, game.player!)
		const again = new Game(1, parseSave()!.game)
		const guards = again.guardsOf(port.id)
		expect(guards).toHaveLength(1 + well.length)
		expect(guards.some(g => g.hp === 20)).toBe(true)
		for (let t = 0; t < 10; t += 0.05) again.step(0.05)
		expect(again.guardsOf(port.id)).toHaveLength(1 + well.length)
	})

	it('i mari che erano mappe separate finiscono uno accanto all\'altro, senza perdere nulla', () => {
		const memory = new Map<string, string>()
		vi.stubGlobal('localStorage', { getItem: (k: string) => memory.get(k) ?? null, setItem: (k: string, v: string) => memory.set(k, v), removeItem: (k: string) => memory.delete(k) })
		const at = Date.now() - 60_000
		const via = [{ x: 10, z: 20 }]
		// Il giocatore è nel secondo mare; nel primo ha lasciato due porti, una rotta con la scorta e un presidio.
		const away = {
			...version5(), sea: 1, beaten: true, at: at - 3_600_000, chains: true, lairs: [0, 90], player: undefined,
			routes: [{ ...version5().routes[0], stops: [{ portId: 1, deliver: 'auto', load: null, via }, { portId: 2, deliver: 'auto', load: null, via: [] }] }],
			fleet: [
				{ ...version5().fleet[0], post: { kind: 'guard', id: 2 } },
				{ ...version5().fleet[0], post: { kind: 'escort', id: 0 } },
			],
			guards: [{ x: 5, z: 6, port: 3, hp: 20 }],
		}
		const here = {
			...version5(), sea: 2, map: 77, generated: true, beaten: false, at, chains: true, others: [away],
			player: { ...captain, x: 7, z: 8, dockPort: null },
			ports: [{ id: 1, chest: 9, stock: {}, levels: { store: 3, work: 2 } }],
			routes: [{ ...version5().routes[0], stops: [{ portId: 1, deliver: 'auto', load: null, via: [] }] }],
			fleet: [version5().fleet[0], { ...version5().fleet[0], post: { kind: 'escort', id: 0 } }],
		}
		const saved = parseSave(JSON.parse(JSON.stringify(here)))!
		const east = originOf(2)
		expect(saved.joined).toBe(true)
		expect(saved.game.map).toBe(3)
		expect(saved.game.player).toMatchObject({ x: 7 + east.x, z: 8 + east.z })
		expect(saved.game.ports.map(p => p.id).sort((a, b) => a - b)).toEqual([1, 2, 11])
		expect(saved.game.seas!.map(s => [s.number, s.map, s.beaten, Math.round(s.owed!)])).toEqual([[2, 77, false, 0], [1, 3, true, 3600]])
		// Le rotte del secondo mare vengono prima: la scorta lasciata nel primo segue ancora la sua.
		expect(saved.game.routes.map(r => r.stops.map(s => s.portId))).toEqual([[11], [1, 2]])
		expect(saved.game.routes[1].stops[0].via).toEqual(via)
		expect(saved.game.fleet!.map(s => s.post)).toEqual([{ kind: 'follow', id: 0 }, { kind: 'escort', id: 0 }, { kind: 'guard', id: 2 }, { kind: 'escort', id: 1 }])
		expect(saved.game.guards).toEqual([{ x: 5, z: 6, port: 3, hp: 20 }])

		const game = new Game(1, saved.game)
		expect(game.world.seas.map(s => s.open)).toEqual([true, true, false])
		expect(seaAt(game.player!)).toBe(2)
		expect(game.world.ports.filter(p => p.owner === 'player').map(p => p.id)).toEqual([1, 2, 11])
		expect(game.world.lairs[1].left).toBe(90)
		expectHealthy(game)

		// Salvata e riaperta è la stessa partita.
		writeSave(game, game.player!)
		const again = parseSave()!
		expect(again.joined).toBe(false)
		expect(again.game.ports.map(p => p.id)).toEqual([1, 2, 11])
		expect(again.game.seas!.map(s => [s.number, s.map, s.beaten])).toEqual([[1, 3, true], [2, 77, false], [3, game.world.seas[2].map, false]])
		const twin = new Game(1, again.game)
		expect(twin.vision.known).toBeGreaterThanOrEqual(game.vision.known)
		expect(twin.world.routes.map(r => r.stops)).toEqual(game.world.routes.map(r => r.stops))
		expect(twin.world.ships.filter(s => s.owner === 'player').length).toBe(game.world.ships.filter(s => s.owner === 'player').length)
	})

	it('il carico minimo e la vendita di un mercantile restano salvati, e chi non li ha riparte come prima', () => {
		const memory = new Map<string, string>()
		vi.stubGlobal('localStorage', { getItem: (k: string) => memory.get(k) ?? null, setItem: (k: string, v: string) => memory.set(k, v), removeItem: (k: string) => memory.delete(k) })
		const game = reopen(version5())
		expect(game.world.routes[0].stops[0].least).toBeUndefined()
		expect(game.world.routes[0].selling).toBeFalsy()
		game.world.routes[0].stops[0].least = 35
		game.world.routes[0].selling = true
		writeSave(game, game.player!)
		const { routes } = parseSave()!.game
		expect(routes[0]).toMatchObject({ selling: true, stops: [{ least: 35 }, {}] })
		// Un numero rovinato vale come nessun minimo.
		routes[0].stops[0].least = NaN
		expect(parseSave(JSON.parse(JSON.stringify({ ...version5(), routes })))!.game.routes[0].stops[0].least).toBe(0)
	})

	afterEach(() => vi.unstubAllGlobals())
})
