import { describe, expect, it } from 'vitest'
import { Game } from '../sim/game'
import { portInSea, seaOf } from '../sim/seas'
import { PORTS } from '../sim/data'
import { CRAFTS } from './buildings'
import { Terrain } from './terrain'

describe('villaggi', () => {
	it('ogni lavorazione ha il suo edificio, in tutti i mari', () => {
		for (let sea = 1; sea <= 6; sea++)
			for (const port of PORTS) {
				const { turns, step } = portInSea(port, seaOf(sea))
				for (const good of [turns?.to, step?.to]) if (good) expect(CRAFTS[good], good).toBeDefined()
			}
	})

	it.each([1, 2, 3, 4, 5, 6])('mappa %i: le lavorazioni stanno all’asciutto, in piano e lontane tra loro', seed => {
		const { islands, ports } = new Game(seed).world
		for (const island of islands) {
			const terrain = new Terrain(island, ports)
			const sites = terrain.quarters.flatMap(({ site, annex }) => [site, ...(annex ? [annex.spot] : [])])
			for (const { port, annex, yaw } of terrain.quarters) {
				expect(!!annex).toBe(!!port.step)
				if (!annex) continue
				const corners = [-4, 4].flatMap(x => [-3, 3].map(z => ({ x: annex.spot.x + Math.cos(yaw) * x + Math.sin(yaw) * z, z: annex.spot.z - Math.sin(yaw) * x + Math.cos(yaw) * z })))
				const heights = corners.map(p => terrain.ground(p))
				expect(Math.min(...heights), port.name).toBeGreaterThan(0.5)
				expect(Math.max(...heights) - Math.min(...heights), port.name).toBeLessThan(1.6)
				for (const other of sites) if (other !== annex.spot) expect(Math.hypot(other.x - annex.spot.x, other.z - annex.spot.z), port.name).toBeGreaterThan(12)
			}
		}
	})
})
