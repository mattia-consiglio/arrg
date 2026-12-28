import { describe, expect, it } from 'vitest'
import { boundsOf, GATE, moved, originOf, PITCH, seaAt, sidesOf, WALL, wallDistance } from './chart'
import { FIRST_ATLAS, generateAtlas } from './atlas'
import { distance, Navigator, shoreDistance } from './path'
import type { Point } from './types'

const lands = (sea: number) => {
	const { islands } = sea === 1 ? FIRST_ATLAS : generateAtlas(sea)
	return islands.map(i => ({ ...i, center: moved(i.center, originOf(sea)), land: i.land.map(c => moved(c, originOf(sea))) }))
}
const world = (...seas: number[]) => {
	const navigator = new Navigator()
	for (const sea of seas) navigator.open(sea, lands(sea))
	return { navigator, islands: seas.flatMap(lands) }
}
/** Il punto più vicino a coste e mura lungo una rotta. */
function tightest({ navigator, islands }: ReturnType<typeof world>, from: Point, path: Point[]) {
	let least = Infinity
	let at = from
	for (const to of path) {
		const steps = Math.ceil(distance(at, to) / 2)
		for (let i = 0; i <= steps; i++) {
			const p = { x: at.x + ((to.x - at.x) * i) / (steps || 1), z: at.z + ((to.z - at.z) * i) / (steps || 1) }
			least = Math.min(least, shoreDistance(islands, p), navigator.wallAt(p))
		}
		at = to
	}
	return least
}

describe('la mappa dei mari', () => {
	it('ogni mare ha un posto suo e confina con quello prima', () => {
		const at = Array.from({ length: 60 }, (_, i) => originOf(i + 1))
		expect(new Set(at.map(p => `${p.x},${p.z}`)).size).toBe(60)
		at.forEach((p, i) => {
			expect(seaAt({ x: p.x + 500, z: p.z - 500 })).toBe(i + 1)
			if (i) expect(distance(p, at[i - 1])).toBe(PITCH)
			if (i) expect(sidesOf(i + 1).some(s => s.beyond === i)).toBe(true)
		})
		expect(boundsOf(3)).toEqual({ x: -PITCH / 2, z: -PITCH / 2, width: PITCH * 2, depth: PITCH * 2 })
	})

	it('le mura chiudono tutto, e aprendo un varco si passa solo da lì', () => {
		const edge = PITCH / 2
		const shut = () => false
		expect(wallDistance({ x: edge - WALL - 3, z: 0 }, shut)).toBeCloseTo(3)
		expect(wallDistance({ x: edge - 1, z: 0 }, shut)).toBeLessThan(0)
		const open = () => true
		expect(wallDistance({ x: edge, z: 0 }, open)).toBeCloseTo(GATE)
		expect(wallDistance({ x: edge, z: GATE + 8 }, open)).toBeLessThan(0)
		expect(wallDistance({ x: edge - WALL - 3, z: 300 }, open)).toBeCloseTo(3)
	})
})

describe('rotte tra i mari', () => {
	it('con il varco chiuso non si esce', () => {
		const shut = world(1)
		const path = shut.navigator.find({ x: 500, z: 0 }, originOf(2))
		expect(seaAt(path[path.length - 1])).toBe(1)
		expect(tightest(shut, { x: 500, z: 0 }, path)).toBeGreaterThan(3)
	})

	it('con i varchi aperti si arriva ovunque senza toccare mura né coste', () => {
		const wide = world(1, 2, 3, 4, 5, 6)
		const spots = [1, 2, 3, 4, 5, 6].flatMap(sea => [[-560, -540], [570, 530], [-30, 575]].map(([x, z]) => wide.navigator.nearestSea(moved({ x, z }, originOf(sea)))))
		for (const from of spots)
			for (const to of spots) {
				if (from === to) continue
				const path = wide.navigator.find(from, to)
				expect(distance(path[path.length - 1], to)).toBeLessThan(6)
				expect(tightest(wide, from, path)).toBeGreaterThan(2)
			}
	}, 30_000)

	it('chi è già in linea con il varco tira dritto', () => {
		const { navigator } = world(1, 2)
		expect(navigator.find({ x: 560, z: 2 }, { x: 640, z: -3 })).toHaveLength(1)
		expect(navigator.clear({ x: 560, z: 200 }, { x: 640, z: 200 })).toBe(false)
	})

	it('anche passando da un mare all\'altro si aggira ciò che ingombra', () => {
		const { navigator } = world(1, 2)
		const from = { x: 540, z: 0 }
		const rocks = [{ x: 565, z: 0, r: 12 }, { x: 640, z: -4, r: 12 }]
		const path = [from, ...navigator.find(from, { x: 670, z: 0 }, rocks)]
		expect(seaAt(path[path.length - 1])).toBe(2)
		for (let i = 1; i < path.length; i++) {
			for (let t = 0; t <= 1; t += 0.02) {
				const at = { x: path[i - 1].x + (path[i].x - path[i - 1].x) * t, z: path[i - 1].z + (path[i].z - path[i - 1].z) * t }
				for (const rock of rocks) expect(distance(at, rock)).toBeGreaterThan(rock.r - 0.2)
			}
		}
	})

	it('chi naviga lungo le mura tiene la scorta dalla sua parte', () => {
		const { navigator } = world(1, 2)
		const lead = { x: 582, z: 300 }
		expect(seaAt(navigator.nearestTo({ x: 606, z: 305 }, lead))).toBe(1)
		expect(seaAt(navigator.nearestSea({ x: 606, z: 305 }))).toBe(2)
	})

	it('una nave spinta contro le mura torna in acqua, e nel varco passa', () => {
		const { navigator } = world(1, 2)
		const pushed = { x: 599, z: 100 }
		navigator.offWall(pushed, 2.5)
		expect(navigator.wallAt(pushed)).toBeGreaterThan(2.4)
		const passing = { x: 599, z: 5 }
		navigator.offWall(passing, 2.5)
		expect(passing).toEqual({ x: 599, z: 5 })
		for (const west of [599, 601]) {
			const scraping = { x: west, z: GATE + 1 }
			navigator.offWall(scraping, 2.5)
			expect(scraping).toEqual({ x: west, z: GATE - 2.5 })
		}
	})
})
