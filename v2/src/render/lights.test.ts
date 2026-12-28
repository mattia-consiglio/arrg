import { describe, expect, it } from 'vitest'
import * as THREE from 'three'
import { Builder } from './builder'
import { sourcesOf } from './lights'

const lit = (draw: (b: Builder) => void) => {
	const b = new Builder()
	draw(b)
	return sourcesOf(b.lampGeometry()!)
}

describe('luci', () => {
	it('i vetri della stessa finestra sono una luce sola, che guarda fuori', () => {
		const [window, ...others] = lit(b => [-0.2, 0.2].forEach(x => [1, 1.5].forEach(y => b.lamp([x, y, 0], 0.3, 0.4))))
		expect(others).toEqual([])
		expect(window.out.distanceTo(new THREE.Vector3(0, 0, 1))).toBeLessThan(1e-6)
		expect(window.area).toBeCloseTo(4 * 0.3 * 0.4)
	})

	it('una lanterna fa luce tutto attorno', () => {
		const sources = lit(b => [0, 1, 2, 3].forEach(k => b.at(5, 2, 5, (k * Math.PI) / 2, () => b.lamp([0, 0, 0.12], 0.2, 0.26))))
		expect(sources).toHaveLength(1)
		expect(sources[0].out.length()).toBe(0)
	})

	it('finestre lontane o su muri diversi restano separate', () => {
		expect(lit(b => [0, 6].forEach(x => b.lamp([x, 1, 0], 0.3, 0.4)))).toHaveLength(2)
		expect(lit(b => [0, Math.PI / 2].forEach(turn => b.at(0, 0, 0, turn, () => b.lamp([0, 1, 2], 0.3, 0.4))))).toHaveLength(2)
	})
})
