import * as THREE from 'three'
import { describe, expect, it } from 'vitest'
import { Game } from '../sim/game'
import { Cast } from './figures'
import type { IslandMaterials } from './islandSkin'
import type { Particles } from './particles'
import { Terrain } from './terrain'
import { Townsfolk } from './townsfolk'

describe('chi abita le isole', () => {
	const { islands, ports } = new Game(3).world
	const plain = new THREE.MeshBasicMaterial()
	const materials = { solid: plain, shadow: plain } as unknown as IslandMaterials
	const particles = { add: () => {} } as unknown as Particles
	const cast = new Cast(materials)

	for (const island of islands) {
		const terrain = new Terrain(island, ports)
		for (const quarter of terrain.quarters)
			it(`a ${quarter.port.name} nessuno salta da un posto all'altro`, () => {
				const folk = new Townsfolk(quarter, terrain, materials, particles)
				const dt = 0.1
				let time = 0
				const hour = { rest: false, working: { work: true, step: true }, ship: false }
				for (let i = 0; i < 200; i++) folk.update((time += dt), dt, hour, cast)
				let last = folk.people.map(p => ({ x: p.x, z: p.z }))
				let worst = 0
				for (let i = 0; i < 6000; i++) {
					// Il lavoro si ferma e riparte di continuo, le navi vanno e vengono, e a un certo punto cala la notte.
					hour.working.work = hour.working.step = i % 70 < 35
					hour.ship = i % 900 > 400
					hour.rest = i > 3000 && i < 4800
					folk.update((time += dt), dt, hour, cast)
					folk.people.forEach((p, k) => (worst = Math.max(worst, Math.hypot(p.x - last[k].x, p.z - last[k].z))))
					last = folk.people.map(p => ({ x: p.x, z: p.z }))
					if (i === 4700) expect(folk.people.filter(p => !p.hidden).length).toBe(0)
				}
				// Nessuno va più svelto di un bambino che corre.
				expect(worst).toBeLessThan(0.6)
			})
	}
})
