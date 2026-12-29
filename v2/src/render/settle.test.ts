import * as THREE from 'three'
import { expect, it } from 'vitest'
import { settle } from './settle'

it('i modelli spenti restano fermi e si rimettono a posto appena si riaccendono', () => {
	const scene = new THREE.Scene()
	const [island, house] = [new THREE.Group(), new THREE.Mesh()]
	scene.add(island.add(house))
	house.position.x = 1
	settle(scene)
	island.visible = false
	island.position.x = 10
	settle(scene)
	expect(house.matrixWorld.elements[12]).toBe(1)
	island.visible = true
	settle(scene)
	expect(house.matrixWorld.elements[12]).toBe(11)
})
