import { recipeOf } from './finder'
import { describe, expect, it } from 'vitest'
import { FAR_GOODS, GOODS, NO_GOODS, PORTS, RECIPES, SHIP_NEEDS } from './data'
import { Game } from './game'
import { farGoods, lackingOf, materialsFor, reserveOf, worksGold, worksMaterials } from './materials'
import { storeSize, worksCost } from './production'
import { paceIn, portInSea, seaOf } from './seas'
import type { GoodId, Port, WorksId } from './types'

const WORKS: WorksId[] = ['store', 'work', 'step', 'tower']
const portsOf = (sea: number) =>
	PORTS.map(plan => ({ ...portInSea(plan, seaOf(sea)), levels: { store: 1, work: 1, step: 0, tower: 0 }, stock: { ...NO_GOODS } }))

/** Un gioco con un solo porto, dove il giocatore è attraccato. */
const docked = (levels: Partial<Record<WorksId, number>> = {}) => {
	const game = new Game(3)
	const port = game.world.ports.find(p => p.id === 1)!
	game.dockAt(1)
	for (let i = 0; i < 90; i++) game.step(1 / 30)
	Object.assign(game.player!, { gold: 100_000, level: 20, cargo: { ...NO_GOODS } })
	Object.assign(port, { stock: { ...NO_GOODS } })
	Object.assign(port.levels, levels)
	return { game, port, player: game.player! }
}

describe('materiali per crescere', () => {
	it('i primi due livelli costano solo oro, dal terzo senza materiali non si sale', () => {
		const { game, port, player } = docked()
		expect(game.upgrade('work')).toBe(true)
		expect(game.upgrade('work')).toBe(false)
		expect(port.levels.work).toBe(2)
		const [[good, need]] = worksMaterials('work', port)
		expect(good).toBe('plank')
		port.stock.plank = 2
		player.cargo.plank = need - 2
		const { gold } = player
		expect(game.upgrade('work')).toBe(true)
		expect(port.levels.work).toBe(3)
		expect(port.stock.plank + player.cargo.plank).toBe(0)
		expect(gold - player.gold).toBeLessThan(worksCost('work', 2))
	})

	it('ciò che serve si può sempre produrre nello stesso mare, partendo dal solo oro', () => {
		for (const sea of [1, 2, 3, 4, 5, 6]) {
			const ports = portsOf(sea)
			// I passaggi si costruiscono con il solo oro: si aggiungono finché ne nascono di nuovi.
			const made = new Set<GoodId>(ports.flatMap(p => (p.makes ? [p.makes.good] : [])))
			for (let size = -1; size < made.size; ) {
				size = made.size
				for (const { turns, step, levels } of ports) {
					expect(levels.step).toBe(0)
					if (turns && made.has(turns.from)) made.add(turns.to)
					if (step && (Object.keys(step.from) as GoodId[]).every(id => made.has(id))) made.add(step.to)
				}
			}
			for (const port of ports) {
				expect(worksMaterials('step', port)).toEqual([])
				for (const id of WORKS)
					for (let level = 2; level < 40; level++)
						for (const [good] of worksMaterials(id, { ...port, levels: { ...port.levels, [id]: level } })) expect(made, `mare ${sea}, porto ${port.id}, ${id} ${level}`).toContain(good)
			}
			for (const needs of [RECIPES.hull, RECIPES.guns, RECIPES.sails, ...Object.values(SHIP_NEEDS)])
				for (const [good] of materialsFor(needs, 40, sea > 1 ? FAR_GOODS : [])) expect(made).toContain(good)
		}
	})

	it('nel primo mare non si chiedono tela e oro, nel secondo sì', () => {
		const at = (sea: number) => {
			const mill = portsOf(sea).find(p => p.id === 5)!
			return worksMaterials('step', { ...mill, levels: { ...mill.levels, step: 9 } }).map(([good]) => good)
		}
		expect(at(1).some(good => FAR_GOODS.includes(good))).toBe(false)
		expect(at(2)).toEqual(['plank', 'cloth', 'bullion'])
		expect(materialsFor(RECIPES.sails, 5, FAR_GOODS).map(([good]) => good)).toContain('cloth')
	})

	it('il magazzino può sempre contenere ciò che serve per ingrandirsi, e il prezzo in oro non aumenta mai', () => {
		for (const sea of [1, 2])
			for (const port of portsOf(sea))
				for (let level = 1; level < 40; level++) {
					const levels = { store: level, work: level, step: level, tower: level }
					const size = worksMaterials('store', { ...port, levels }).reduce((sum, [good, n]) => sum + n * GOODS[good].size, 0)
					expect(size).toBeLessThan(storeSize({ ...port, levels }))
					for (const id of WORKS) expect(worksGold(id, { ...port, levels })).toBeLessThanOrEqual(worksCost(id, level))
				}
	})

	it('la scorta trova posto anche a magazzino pieno', () => {
		const { game, port, player } = docked({ work: 2 })
		port.stock.cane = storeSize(port)
		player.cargo.plank = 50
		const need = reserveOf(port, 'plank')
		expect(need).toBeGreaterThan(0)
		expect(game.moveGoods('plank', -50)).toBe(-need)
		expect(lackingOf(port, 'plank')).toBe(0)
		expect(game.upgrade('work')).toBe(true)
	})

	it('un mercantile lascia la scorta e vende il resto, e non porta via quella che serve', () => {
		const own = (id: number) => ({ id, chest: 0, stock: { ...NO_GOODS }, levels: { store: 1, work: 1 } })
		const game = new Game(3, { map: 1, player: new Game(1).player!, ports: [own(1), own(2), own(6)], routes: [] })
		game.world.ships = game.world.ships.filter(s => s.owner === 'player')
		const [home, yard, mill] = [1, 2, 6].map(id => game.world.ports.find(p => p.id === id)!)
		Object.assign(game.player!, { x: yard.dock.x, z: yard.dock.z, gold: 5000 })
		game.dockAt(2)
		for (let i = 0; i < 90; i++) game.step(1 / 30)
		const route = game.buyTrader()!
		const ship = game.fleet.shipOf(route)!
		home.levels.work = 2
		mill.levels.work = 2
		mill.makes = null
		const keep = reserveOf(mill, 'plank')
		mill.stock.plank = keep + 10
		game.setStops(route.id, [{ portId: 6, deliver: 'auto', load: 'plank', via: [] }, { portId: 1, deliver: 'auto', load: null, via: [] }])
		const need = reserveOf(home, 'plank')
		for (let i = 0; i < 400 * 30 && !route.earned; i++) game.step(1 / 30)
		expect(route.earned).toBeGreaterThan(0)
		expect(home.stock.plank).toBe(need)
		expect(mill.stock.plank).toBe(keep)
		expect(ship.cargo.plank).toBe(0)
	})
})

describe('merci dei mari lontani', () => {
	it('un solo porto oltre il varco non fa chiedere tela: serve chi la fa', () => {
		const ports = portsOf(2).map(p => ({ ...p, owner: 'enemy' }) as unknown as Port)
		const mill = ports.find(p => p.makes?.good === 'cotton')!
		const other = ports.find(p => !['cotton', 'nugget'].includes(p.makes?.good ?? ''))!
		other.owner = 'player'
		expect(farGoods(ports)).toEqual([])
		mill.owner = 'player'
		expect(farGoods(ports)).toEqual(['cotton', 'cloth'])
	})
})

describe('dove si trova un materiale', () => {
	it('di ogni materiale lavorato si sa da cosa si ricava', () => {
		const game = new Game(3)
		expect(recipeOf(game, 'plank')).toEqual(['wood'])
		expect(recipeOf(game, 'ingot')).toEqual(['iron'])
		expect(recipeOf(game, 'cannon')).toEqual(['ingot'])
		expect(recipeOf(game, 'wood')).toEqual([])
	})
})

describe('produzione di notte', () => {
	const NIGHT = 400
	it('di notte si lavora a metà ritmo, e all\'alba si riprende', () => {
		const { game, port } = docked()
		const made = (time: number) => {
			game.world.time = time
			port.stock = { ...NO_GOODS }
			for (let i = 0; i < 30 * 30; i++) game.step(1 / 30)
			return port.stock.cane
		}
		const day = made(10)
		expect(made(NIGHT) / day).toBeCloseTo(0.5, 1)
		expect(port.pace).toBe(0.5)
		expect(made(490) / day).toBeCloseTo(1, 1)
	})

	it('vale anche a gioco chiuso, senza togliere ciò che c\'era', () => {
		const { game, port } = docked({ store: 9 })
		const made = (time: number) => {
			game.world.time = time
			port.stock = { ...NO_GOODS, cane: 7, rum: 3 }
			game.away(60)
			expect(port.stock.rum).toBe(3)
			return port.stock.cane - 7
		}
		expect(made(10)).toBeCloseTo(12)
		expect(made(NIGHT)).toBeCloseTo(6)
		// Un giorno intero passa per il giorno e per la notte.
		game.world.time = 0
		port.stock = { ...NO_GOODS }
		game.away(480)
		expect(port.stock.cane).toBeCloseTo((12 * (300 + 180 / 2)) / 60, 0)
	})

	it('dove è sempre notte il ritmo non cala', () => {
		expect(paceIn(NIGHT, seaOf(4))).toBe(1)
		expect(paceIn(NIGHT, seaOf(1))).toBe(0.5)
	})
})
