import * as THREE from 'three'
import { describe, expect, it } from 'vitest'
import { Game } from '../sim/game'
import { Cast } from './figures'
import type { IslandMaterials } from './islandSkin'
import type { Particles } from './particles'
import { Terrain } from './terrain'
import { Townsfolk } from './townsfolk'
import { wagonsOf } from './wagons'

describe('chi abita le isole', () => {
	const { islands, ports } = new Game(3).world
	const plain = new THREE.MeshBasicMaterial()
	const materials = { solid: plain, shadow: plain } as unknown as IslandMaterials
	const particles = { add: () => {}, chimney: () => {}, sparks: () => {} } as unknown as Particles
	const cast = new Cast(materials)

	for (const island of islands) {
		const terrain = new Terrain(island, ports)
		it(`sull'isola ${island.id} i carretti avanzano piano, si caricano e di notte si fermano`, () => {
			for (const { port } of terrain.quarters) port.owner = 'player'
			const wagons = wagonsOf(terrain)
			const dt = 0.1
			const gone = wagons.map(() => 0)
			let worst = 0
			for (let i = 0; i < 6000; i++) {
				const rest = i > 3000
				wagons.forEach((wagon, k) => {
					const { x, z } = wagon
					wagon.update(i * dt, dt, rest, wagons, cast)
					const step = Math.hypot(wagon.x - x, wagon.z - z)
					worst = Math.max(worst, step)
					gone[k] += step
					// Dopo mezza notte sono tutti alla fermata.
					if (i > 5900) expect(step).toBeLessThan(0.001)
				})
			}
			expect(worst).toBeLessThan(0.3)
			for (const far of gone) expect(far).toBeGreaterThan(60)
		})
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

	it('chi falcia si ferma alla fine del campo', () => {
		let seen = 0
		for (const island of islands) {
			const terrain = new Terrain(island, ports)
			for (const quarter of terrain.quarters) {
				const plots = terrain.plots(quarter)
				if (!plots.length) continue
				const folk = new Townsfolk(quarter, terrain, materials, particles)
				for (let i = 0; i < 3000; i++) {
					folk.update(i * 0.1, 0.1, { rest: false, working: { work: true, step: true }, ship: false }, cast)
					for (const p of folk.people) {
						if (p.gesture !== 'scythe') continue
						seen++
						// La recinzione sta a 0,6 dal bordo.
						const inside = plots.some(({ middle, yaw, area }) => {
							const [dx, dz] = [p.x - middle.x, p.z - middle.z]
							const [x, z] = [dx * Math.cos(yaw) - dz * Math.sin(yaw), dx * Math.sin(yaw) + dz * Math.cos(yaw)]
							return x > area.x0 - 0.5 && x < area.x1 + 0.5 && z > area.z0 && z < area.z1
						})
						// E mai nell'acqua.
						expect(terrain.ground(p)).toBeGreaterThan(0.6)
						expect(inside).toBe(true)
					}
				}
			}
		}
		expect(seen).toBeGreaterThan(500)
	})
})
