import { expect, it } from 'vitest'
import { Game } from '../sim/game'
import { Terrain } from './terrain'

it('su qualunque mappa i campi stanno sull’asciutto, e ogni porto agricolo ne ha', () => {
	for (let seed = 1; seed <= 24; seed++) {
		const { islands, ports } = new Game(seed).world
		for (const island of islands) {
			const terrain = new Terrain(island, ports)
			for (const quarter of terrain.quarters) {
				const plots = terrain.plots(quarter)
				if (['cane', 'grain', 'cotton'].includes(quarter.work)) expect(plots.length, `mappa ${seed}, ${quarter.port.name}`).toBeGreaterThan(0)
				for (const { middle, yaw, area } of plots)
					for (let x = area.x0 - 0.6; x <= area.x1 + 0.6; x += 0.8)
						for (let z = area.z0 - 0.6; z <= area.z1 + 1.4; z += 0.8) {
							const p = { x: middle.x + x * Math.cos(yaw) + z * Math.sin(yaw), z: middle.z + z * Math.cos(yaw) - x * Math.sin(yaw) }
							expect(terrain.ground(p), `mappa ${seed}, ${quarter.port.name}`).toBeGreaterThan(0.6)
						}
			}
		}
	}
}, 60000)
