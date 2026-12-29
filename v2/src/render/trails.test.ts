import { expect, it } from 'vitest'
import { Trails } from './trails'

it('la strada fino alla punta di un molo si trova senza guardare tutta l\'isola', () => {
	// Un prato con un muro in mezzo, e il mare oltre x = 60: il molo è occupato come l'acqua.
	const looked = new Set<string>()
	const trails = new Trails((x, z) => {
		looked.add(`${x},${z}`)
		return { y: 0, toil: x > 60 ? 60 : Math.abs(x - 30) < 1.7 && z < 20 ? 400 : 1 }
	}, 1.6, () => true)
	const path = trails.path({ x: 0, z: 0 }, { x: 64, z: 0 })
	expect(path[0]).toEqual({ x: 0, z: 0 })
	expect(path.at(-1)).toEqual({ x: 64, z: 0 })
	// Ha girato attorno al muro.
	expect(Math.max(...path.map(p => p.z))).toBeGreaterThan(18)
	expect(looked.size).toBeLessThan(2500)
})
