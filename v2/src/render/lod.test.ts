import * as THREE from 'three'
import { describe, expect, it } from 'vitest'
import { Builder } from './builder'
import { grade, graded, lod, sparse, thin } from './lod'
import { fromOlder, FULL, LIGHT, NORMAL, presetOf, PRESETS } from './quality'

const never = () => false
const ball = () => {
	const sphere = new THREE.SphereGeometry(1, 40, 30)
	return { positions: sphere.getAttribute('position').array, normals: sphere.getAttribute('normal').array, index: sphere.getIndex()!.array, geometry: sphere }
}
const extent = (positions: ArrayLike<number>, index: ArrayLike<number>) => {
	const box = new THREE.Box3()
	for (let i = 0; i < index.length; i++) box.expandByPoint(new THREE.Vector3().fromArray(positions, index[i] * 3))
	return box.getSize(new THREE.Vector3())
}
/** Una foglia: un quadrato di due triangoli. */
const leaf = (size: number, x = 0) => ({ positions: [x, 0, 0, x + size, 0, 0, x + size, size, 0, x, size, 0], normals: [0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1], index: [0, 1, 2, 0, 2, 3] })

describe('livelli di dettaglio', () => {
	it('una forma semplificata ha molti meno triangoli ma la stessa sagoma', () => {
		const { positions, normals, index } = ball()
		const simple = thin(positions, normals, index, 0.3, never)
		expect(simple.length).toBeGreaterThan(0)
		expect(simple.length).toBeLessThan(index.length / 4)
		const [before, after] = [extent(positions, index), extent(positions, simple)]
		for (const axis of ['x', 'y', 'z'] as const) expect(Math.abs(before[axis] - after[axis])).toBeLessThan(0.3)
	})

	it('una foglia grande resta intera, una più piccola di quanto si vede sparisce', () => {
		const [big, small] = [leaf(1), leaf(0.05)]
		expect(thin(big.positions, big.normals, big.index, 0.2, never)).toEqual(big.index)
		expect(thin(small.positions, small.normals, small.index, 0.2, never)).toEqual([])
	})

	it('una bandiera non si tocca mai', () => {
		const small = leaf(0.05)
		expect(thin(small.positions, small.normals, small.index, 0.2, () => true)).toEqual(small.index)
	})

	it('una chioma rada ha meno foglie, più grandi', () => {
		const tree = new Builder()
		for (let n = 0; n < 12; n++) {
			const { positions, normals, index } = leaf(0.1, n)
			const first = tree.positions.length / 3
			tree.positions.push(...positions)
			tree.normals.push(...normals)
			for (let i = 0; i < 4; i++) {
				tree.colors.push(1, 1, 1)
				tree.skins.push(0, 0, 0)
				tree.wind.push(0, 0)
			}
			tree.index.push(...index.map(i => i + first))
		}
		const light = sparse(tree, 4, 2, 1)
		expect(light.index.length).toBe(tree.index.length / 4)
		expect(light.positions[3] - light.positions[0]).toBeCloseTo(0.2)
	})

	it('si disegna il livello giusto per quanto è grande sullo schermo, e poi il modello torna intero', () => {
		const { geometry, index } = ball()
		const mesh = graded(new THREE.Mesh(grade(geometry, [0.1, 0.4])))
		const drawn = () => {
			mesh.onBeforeRender(null!, null!, null!, geometry, null!, null!)
			const { count } = geometry.drawRange
			mesh.onAfterRender(null!, null!, null!, geometry, null!, null!)
			expect(geometry.drawRange).toEqual({ start: 0, count: index.length })
			return count
		}
		const before = { ...lod }
		try {
			expect(drawn()).toBe(index.length)
			Object.assign(lod, { slack: 2, grain: 100 })
			expect(drawn()).toBe(index.length)
			lod.grain = 15
			const middle = drawn()
			expect(middle).toBeLessThan(index.length)
			lod.grain = 4
			expect(drawn()).toBeLessThan(middle)
		} finally {
			Object.assign(lod, before)
		}
	})
})

describe('scelte della grafica', () => {
	it('ogni scelta pronta si riconosce, una regolata a mano no', () => {
		for (const { name, set } of PRESETS) expect(presetOf(set)).toBe(name)
		expect(presetOf({ ...NORMAL, sea: 0 })).toBeNull()
	})

	it('chi aveva già scelto la grafica ritrova la stessa', () => {
		for (const set of [LIGHT, NORMAL, FULL]) {
			const { richEffects, smoothing, cubeFog } = set
			const older = { richEffects, smoothing, cubeFog }
			expect({ ...NORMAL, ...fromOlder(older), ...older }).toEqual(set)
		}
		expect(fromOlder({})).toEqual({})
		expect(fromOlder(FULL)).toEqual({})
	})
})

it('l’interno di un modello c’è solo nel livello più fine', () => {
	const b = new Builder()
	b.lathe([0, 0, 0], [[1, 0], [1, 2]], 16, { skin: 'plain', color: 0xffffff })
	const outside = b.index.length
	b.within(() => b.lathe([0, 0.5, 0], [[0.5, 0], [0.5, 1]], 16, { skin: 'plain', color: 0xffffff }))
	const geometry = grade(b.geometry(), [0.01], b.inside)
	expect(geometry.drawRange.count).toBe(b.index.length)
	const coarser = Array.from(geometry.getIndex()!.array).slice(b.index.length)
	expect(coarser.length).toBeGreaterThan(0)
	expect(coarser.length).toBeLessThanOrEqual(outside)
	expect(Math.max(...coarser)).toBeLessThanOrEqual(Math.max(...b.index.slice(0, outside)))
})
