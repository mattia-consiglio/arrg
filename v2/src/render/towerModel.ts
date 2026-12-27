import * as THREE from 'three'
import type { Owner } from '../sim/types'
import { Builder, type Paint } from './builder'
import { ensign } from './buildings'
import type { P } from './sculpt'
import { hash } from './voxel'

const TAU = Math.PI * 2
const GUNS = 8
/** Quota dei cannoni e quanto sporge la bocca. */
const MUZZLE = { y: 4.14, out: 3.9 }
const STONE: Paint = { skin: 'stone', color: 0xa69f93 }
const IRON: Paint = { skin: 'plain', color: 0x33353a }
const WOOD: Paint = { skin: 'bark', color: 0x5f4530 }

const cache = new Map<Owner, THREE.BufferGeometry>()

/** Un fortino di pietra su uno scoglio, con cannoni e la bandiera di chi lo tiene. */
export function towerGeometry(owner: Owner) {
	const known = cache.get(owner)
	if (known) return known
	const b = new Builder()
	// Lo scoglio: massi ammucchiati, più larghi in basso.
	b.blob([0, -0.35, 0], [4, 1.7, 4], 2, 0.4, 3, { skin: 'rock', color: 0x7d7871, foot: 0.4 })
	for (let i = 0; i < 13; i++) {
		const [a, s] = [(i / 13) * TAU + hash(i, 1) * 0.3, 0.75 + hash(i, 2) * 0.65]
		b.blob([Math.sin(a) * 3.5, hash(i, 3) * 0.45 - 0.2, Math.cos(a) * 3.5], [s, s * 0.85, s], 1, 0.7, i, { skin: 'rock', color: i % 3 ? 0x86817a : 0x6f6c68, foot: 0.4 })
	}
	b.lathe([0, 0.7, 0], [[3.15, 0], [2.95, 0.9], [2.72, 1], [2.55, 5.1], [3.1, 5.8], [3.1, 6.3]], 20, { ...STONE, foot: 0.55 })
	b.lathe([0, 3.15, 0], [[2.72, 0], [2.78, 0.1], [2.7, 0.22]], 20, { ...STONE, color: 0x8d867b }, false)
	b.lathe([0, 7, 0], [[2.6, 0], [2.6, 0.04]], 16, { skin: 'plank', color: 0x8d6d4a })
	for (let i = 0; i < 12; i++) {
		const a = (i / 12) * TAU
		b.at(Math.sin(a) * 2.84, 7, Math.cos(a) * 2.84, a, () => b.box([0, 0, 0], [0.86, 0.85, 0.48], { ...STONE, foot: 0.8 }))
	}
	// Bocche dei cannoni a metà altezza, su tutti i lati.
	for (let i = 0; i < GUNS; i++) {
		const a = (i / GUNS) * TAU
		b.at(0, 0, 0, a, () => {
			b.box([0, MUZZLE.y - 0.5, 2.6], [1, 1, 0.22], WOOD)
			b.box([0, MUZZLE.y - 0.36, 2.66], [0.74, 0.74, 0.2], { skin: 'plain', color: 0x141416 })
			b.at(0, MUZZLE.y, 2.3, 0, () => b.lathe([0, 0, 0], [[0.27, 0], [0.21, 1.25], [0.28, 1.32], [0.27, 1.6], [0.14, 1.6], [0.13, 1.3]], 10, IRON), [Math.PI / 2, 0])
		})
	}
	for (let i = 0; i < 4; i++) {
		const a = (i / 4) * TAU + 0.39
		b.at(Math.sin(a) * 2.62, 5, Math.cos(a) * 2.62, a, () => b.box([0, 0, 0], [0.24, 0.72, 0.12], { skin: 'plain', color: 0x17181a }, 'y'))
	}
	b.at(0, 1.5, 2.84, 0, () => {
		b.box([0, 0, 0], [1.05, 1.7, 0.16], { skin: 'plank', color: 0x6b4a2e }, 'y')
		for (const y of [0.3, 1.2]) b.box([0, y, 0.08], [0.95, 0.08, 0.04], IRON)
	})
	b.lathe([0, 7, 0], [[0.13, 0], [0.08, 6.2]], 8, WOOD)
	const pole: P = [0, 11, 0.05]
	ensign(b, pole, 3.4, 2, owner)
	const geometry = b.geometry()
	cache.set(owner, geometry)
	return geometry
}

/** Bocca del cannone rivolto più vicino a una direzione, rispetto al centro della torre. */
export function towerMuzzle(heading: number) {
	const angle = Math.round(heading / (TAU / GUNS)) * (TAU / GUNS)
	return new THREE.Vector3(Math.sin(angle) * MUZZLE.out, MUZZLE.y, Math.cos(angle) * MUZZLE.out)
}
