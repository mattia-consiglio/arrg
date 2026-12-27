import { describe, expect, it } from 'vitest'
import { pointsFor, statsFor } from '../sim/data'
import { Game } from '../sim/game'
import { parseSave } from './save'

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
})
