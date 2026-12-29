import * as THREE from 'three'
import { expect, it, vi } from 'vitest'

vi.mock('./puffs', () => ({ SMOKE: 0, FLAME: 1, FLASH: 2, Puffs: class { meshes = []; add() {} update() {} } }))
import { Particles } from './particles'

const count = (p: Particles) => (p.mesh.geometry as THREE.InstancedBufferGeometry).instanceCount
const drop = { x: 0, y: 0, z: 0, color: 0xffffff }

it('si disegnano solo i cubetti vivi, e i posti lasciati liberi si riusano', () => {
	const particles = new Particles()
	for (let i = 0; i < 10; i++) particles.add({ ...drop, life: i < 9 ? 0.5 : 2 })
	expect(count(particles)).toBe(10)
	particles.update(1)
	particles.add({ ...drop, life: 5 })
	expect(count(particles)).toBe(10)
	particles.update(1.5)
	expect(count(particles)).toBe(1)
	expect(particles.mesh.visible).toBe(true)
	particles.update(5)
	expect(particles.mesh.visible).toBe(false)
})

it('non superano mai il massimo', () => {
	const particles = new Particles()
	particles.setRich(false)
	for (let i = 0; i < 2000; i++) particles.add({ ...drop, life: 5 })
	expect(count(particles)).toBe(700)
})
