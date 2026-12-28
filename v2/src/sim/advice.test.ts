import { expect, describe, it } from 'vitest'
import { suggestRoutes } from './advice'
import { NO_GOODS } from './data'
import { Game } from './game'
import type { GoodId, Port } from './types'

/** Tutti i porti del giocatore, e un mercantile fermo nel porto 2. */
const realm = () => {
	const ports = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map(id => ({ id, chest: 0, stock: { ...NO_GOODS }, levels: { store: 1, work: 1 } }))
	const game = new Game(3, { map: 1, player: new Game(1).player!, ports, routes: [] })
	game.world.ships = game.world.ships.filter(s => s.owner === 'player')
	const at = (id: number) => game.world.ports.find(p => p.id === id)!
	Object.assign(game.player!, { x: at(2).dock.x, z: at(2).dock.z, gold: 9000 })
	game.dockAt(2)
	for (let i = 0; i < 90; i++) game.step(1 / 30)
	for (const port of game.world.ports) port.stock = { ...NO_GOODS }
	const route = game.buyTrader()!
	const suggest = (good: GoodId, ...from: Port[]) => suggestRoutes(game, route, good, from)
	return { game, at, route, suggest }
}

describe('rotte suggerite', () => {
	it('per prima quella che fa ripartire un porto fermo', () => {
		const { at, suggest } = realm()
		at(8).levels.step = 1
		at(8).stock.ingot = 100
		at(8).stock.iron = 10
		const [first, ...others] = suggest('ingot', at(8))
		expect(first).toMatchObject({ from: 8, to: 3, later: true })
		expect(first.reasons[0].kind).toBe('stopped')
		expect(first.seconds).toBeGreaterThan(10)
		expect(first.gold).toBeGreaterThan(0)
		expect(others.length).toBeLessThan(4)
	})

	it('chi aspetta materiali per un miglioramento viene prima di chi compra soltanto', () => {
		const { at, suggest } = realm()
		at(6).levels.step = 1
		at(6).stock.wood = 50
		at(6).stock.plank = 50
		at(7).levels.work = 2
		const [first] = suggest('plank', at(6))
		expect(first.to).toBe(7)
		expect(first.reasons[0]).toMatchObject({ kind: 'build', amount: 6 })
	})

	it('dice se il magazzino di partenza è pieno, e non propone ciò che non avanza', () => {
		const { at, suggest } = realm()
		at(6).stock.wood = 120
		expect(suggest('wood', at(6))[0].reasons.map(r => r.kind)).toContain('full')
		expect(suggest('ingot', at(8))).toEqual([])
	})

	it('provare una rotta non cambia quella del mercantile', () => {
		const { game, at, route, suggest } = realm()
		const before = JSON.stringify([route, game.world.routes])
		expect(suggest('cane', at(1), at(10)).length).toBeGreaterThan(1)
		expect(JSON.stringify([route, game.world.routes])).toBe(before)
	})
})
