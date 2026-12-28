import { afterEach, describe, expect, it, vi } from 'vitest'
import { pointsFor, statsFor } from '../sim/data'
import { Game } from '../sim/game'
import { loadSave, parseSave, sailAway, writeSave } from './save'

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

	it('i difensori affondati restano affondati ricaricando, e quelli colpiti restano colpiti', () => {
		const memory = new Map<string, string>()
		vi.stubGlobal('localStorage', { getItem: (k: string) => memory.get(k) ?? null, setItem: (k: string, v: string) => memory.set(k, v), removeItem: (k: string) => memory.delete(k) })
		const game = new Game(5)
		const port = game.world.ports.find(p => p.owner === 'enemy' && p.defence.towers + p.defence.ships.length > 2)!
		const [down, hurt, ...well] = game.guardsOf(port.id)
		game.world.ships = game.world.ships.filter(s => s !== down)
		game.world.respawns.push({ spawn: { category: down.category, level: down.level, home: down.home, roam: 0, guards: port.id }, left: 200 })
		hurt.hp = 20
		writeSave(game.world, game.player!)
		const again = new Game(1, parseSave()!.game)
		const guards = again.guardsOf(port.id)
		expect(guards).toHaveLength(1 + well.length)
		expect(guards.some(g => g.hp === 20)).toBe(true)
		for (let t = 0; t < 10; t += 0.05) again.step(0.05)
		expect(again.guardsOf(port.id)).toHaveLength(1 + well.length)
	})

	it('il carico minimo e la vendita di un mercantile restano salvati, e chi non li ha riparte come prima', () => {
		const memory = new Map<string, string>()
		vi.stubGlobal('localStorage', { getItem: (k: string) => memory.get(k) ?? null, setItem: (k: string, v: string) => memory.set(k, v), removeItem: (k: string) => memory.delete(k) })
		const game = reopen(version5())
		expect(game.world.routes[0].stops[0].least).toBeUndefined()
		expect(game.world.routes[0].selling).toBeFalsy()
		game.world.routes[0].stops[0].least = 35
		game.world.routes[0].selling = true
		writeSave(game.world, game.player!)
		const { routes } = parseSave()!.game
		expect(routes[0]).toMatchObject({ selling: true, stops: [{ least: 35 }, {}] })
		// Un numero rovinato vale come nessun minimo.
		routes[0].stops[0].least = NaN
		expect(parseSave(JSON.parse(JSON.stringify({ ...version5(), routes })))!.game.routes[0].stops[0].least).toBe(0)
	})

	it('le missioni e i premi da riscuotere restano salvati, anche cambiando mare', () => {
		const memory = new Map<string, string>()
		vi.stubGlobal('localStorage', { getItem: (k: string) => memory.get(k) ?? null, setItem: (k: string, v: string) => memory.set(k, v), removeItem: (k: string) => memory.delete(k) })
		const game = new Game(5)
		const log = { met: ['salpa', 'affonda'], claimed: ['salpa'], counts: { barrels: 3, 'sunk-1': 2 }, known: game.missions.log.known }
		Object.assign(game.missions.log, log)
		writeSave(game.world, game.player!, game.missions.log)
		expect(new Game(1, parseSave()!.game).missions.log).toEqual(log)
		sailAway(2)
		expect(new Game(1, loadSave()!.game).missions.log).toEqual(log)
	})

	afterEach(() => vi.unstubAllGlobals())
})
