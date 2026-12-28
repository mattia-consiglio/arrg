import * as THREE from 'three'
import { describe, expect, it } from 'vitest'
import { Game } from '../sim/game'
import { Cast, type Look } from './figures'
import type { IslandMaterials } from './islandSkin'
import type { Particles } from './particles'
import { Terrain } from './terrain'
import { Townsfolk } from './townsfolk'
import { wagonsOf } from './wagons'

/** Mezza larghezza di una persona, con le braccia o la gonna. */
const width = ({ size, broad, skirt }: Look) => (skirt ? 0.35 : 0.31) * size * broad

describe('chi abita le isole', () => {
	const { islands, ports } = new Game(3).world
	const plain = new THREE.MeshBasicMaterial()
	const materials = { solid: plain, shadow: plain, clothes: () => ({ solid: plain, shadow: plain }) } as unknown as IslandMaterials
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
					if (i === 4790) expect(folk.people.filter(p => !p.hidden).length).toBe(0)
				}
				// Nessuno va più svelto di un bambino che corre.
				expect(worst).toBeLessThan(0.6)
			})
	}

	for (const island of islands)
		it(`sull'isola ${island.id} nessuno attraversa le cose, né le altre persone, né i carretti`, () => {
			const terrain = new Terrain(island, ports)
			for (const { port } of terrain.quarters) port.owner = 'player'
			const folks = terrain.quarters.map(quarter => new Townsfolk(quarter, terrain, materials, particles))
			const wagons = wagonsOf(terrain)
			const everyone = folks.flatMap(folk => folk.people)
			let [walked, through, merged, run, stuck, hit] = [0, 0, 0, 0, 0, 0]
			for (let i = 0; i < 4000; i++) {
				// Una notte in mezzo: tutti a casa insieme, e al mattino fuori.
				const rest = i > 2200 && i < 3000
				const hour = { rest, working: { work: true, step: true }, ship: i % 900 > 300 }
				for (const folk of folks) folk.update(i * 0.1, 0.1, hour, cast)
				for (const wagon of wagons) wagon.update(i * 0.1, 0.1, rest, wagons, cast)
				if (i < 20) continue
				const seen = everyone.filter(p => !p.hidden)
				seen.forEach((p, k) => {
					const act = p['act']
					if (p.stuck > 8) stuck++
					if (act && 'to' in act) {
						walked++
						// Dentro gli edifici si entra apposta, lungo una linea; chi va da un posto all'altro gira attorno a tutto.
						if (terrain.obstacles.hit(p.x, p.z, 0.15)) through++
					}
					// La larghezza vera dei corpi, spalle e gonne: anche alla porta del magazzino, anche chi sta fermo.
					for (const o of seen.slice(k + 1)) if (Math.hypot(o.x - p.x, o.z - p.z) < width(p.look) + width(o.look)) merged++
					// Nessuno passa sotto un attrezzo mentre cala.
					if (!p.sweep.r) for (const o of seen) if (o !== p && o.sweep.r && Math.hypot(o.sweep.x - p.x, o.sweep.z - p.z) < o.sweep.r + width(p.look) - 0.12) hit++
					for (const wagon of wagons) if (wagon.discs.slice(0, 6).some(d => Math.hypot(d.x - p.x, d.z - p.z) < d.r + width(p.look) - 0.15)) run++
				})
			}
			expect(walked).toBeGreaterThan(2000)
			expect(through / walked).toBeLessThan(0.01)
			expect(merged).toBe(0)
			// Chi scende dal carretto può sfiorare chi è lì accanto.
			expect(run / walked).toBeLessThan(0.004)
			// Capita solo a chi c'era già quando il lavoro comincia, e il lavoro lo aspetta.
			expect(hit / walked).toBeLessThan(0.01)
			// E nessuno resta bloccato per sempre a dare la precedenza.
			expect(stuck / walked).toBeLessThan(0.02)
		})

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
							return x > area.x0 - 0.5 && x < area.x1 + 0.5 && z > area.z0 && z < area.z1 + 0.01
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

	it('dalla miniera escono in due spingendo il carrello pieno, e di notte resta dentro', () => {
		const quarter = islands.flatMap(island => new Terrain(island, ports).quarters.map(q => ({ q, island }))).find(({ q }) => q.work === 'mine')!
		const terrain = new Terrain(quarter.island, ports)
		const folk = new Townsfolk(terrain.quarters.find(q => q.port === quarter.q.port)!, terrain, materials, particles)
		const cart = folk['cart']!
		const hour = { rest: false, working: { work: true, step: true }, ship: false }
		let [trips, out] = [0, false]
		// Appena arrivati si recupera il tempo perso, tutto in una volta.
		for (let i = -200; i < 0; i++) folk.update(i * 0.1, 0.1, hour, cast)
		for (let i = 0; i < 4000; i++) {
			const before = cart.z
			folk.update(i * 0.1, 0.1, hour, cast)
			// Si muove solo se qualcuno lo spinge.
			if (Math.abs(cart.z - before) > 0.01) expect(folk.people.filter(p => p.gesture === 'push').length).toBeGreaterThan(0)
			if (cart.z > 4 && !out) trips++
			out = cart.z > 4
		}
		expect(trips).toBeGreaterThan(4)
		hour.rest = true
		hour.working.work = hour.working.step = false
		for (let i = 4000; i < 5700; i++) folk.update(i * 0.1, 0.1, hour, cast)
		expect(cart.z).toBeLessThan(-5)
		expect(folk.people.filter(p => !p.hidden).length).toBe(0)
	})

	it('in fonderia nessuno cammina sul metallo rovente', () => {
		let seen = 0
		for (let seed = 1; seed < 40 && seen < 3; seed++) {
			const world = new Game(seed).world
			for (const island of world.islands) {
				const terrain = new Terrain(island, world.ports)
				for (const quarter of terrain.quarters) {
					const annex = quarter.annex?.good === 'ingot'
					if ((!annex && quarter.port.turns?.to !== 'ingot') || seen > 2) continue
					seen++
					if (annex) quarter.port.levels.step = 1
					const { spot, yaw } = { spot: annex ? quarter.annex!.spot : quarter.site, yaw: quarter.yaw }
					const folk = new Townsfolk(quarter, terrain, materials, particles)
					for (let i = 0; i < 3500; i++) {
						folk.update(i * 0.1, 0.1, { rest: false, working: { work: true, step: true }, ship: false }, cast)
						for (const p of folk.people) {
							const [dx, dz] = [p.x - spot.x, p.z - spot.z]
							const [x, z] = [dx * Math.cos(yaw) - dz * Math.sin(yaw), dx * Math.sin(yaw) + dz * Math.cos(yaw)]
							// Dal canale fino al bordo delle forme.
							if (!p.hidden) expect(x > -3.6 && x < -0.4 && z > 2.2 && z < 6.1, `mappa ${seed}, ${quarter.port.name}: ${x.toFixed(1)} ${z.toFixed(1)}`).toBe(false)
						}
					}
				}
			}
		}
		expect(seen).toBeGreaterThan(0)
	})
})
