import * as THREE from 'three'
import type { Owner } from '../sim/types'
import { flagCloth, hash, Voxels } from './voxel'

const SIZE = 31
const TOWER_VOXEL = 0.3
const STONE = [0xa9a39a, 0x9b958c, 0xb5afa5]
const ROCK = [0x7b7975, 0x8d8a86, 0x6f6d6a]

const cache = new Map<Owner, THREE.BufferGeometry>()
const FLAG: Record<Owner, number> = { player: 0x3f9e55, enemy: 0xc8402f }

/** Un fortino di pietra su uno scoglio, con cannoni e la bandiera di chi lo tiene. */
export function towerGeometry(owner: Owner) {
	const known = cache.get(owner)
	if (known) return known
	const v = new Voxels(SIZE, 46, SIZE)
	const c = (SIZE - 1) / 2
	const disc = (y: number, r: number, color: (x: number, z: number) => number, hole = 0) => {
		for (let z = 0; z < SIZE; z++)
			for (let x = 0; x < SIZE; x++) {
				const d = Math.hypot(x - c, z - c)
				if (d <= r && d >= hole) v.set(x, y, z, color(x, z))
			}
	}
	for (let y = 0; y < 6; y++)
		disc(y, 14 - y * 0.6, (x, z) => ROCK[Math.floor(hash(x >> 1, z >> 1, y >> 1) * 3)])
	for (let y = 6; y < 23; y++)
		disc(y, y < 8 ? 10 : 9, (x, z) => STONE[Math.floor(hash((x + (y >> 1)) >> 1, z >> 1, y >> 1) * 3)])
	disc(23, 11, () => 0x8f8981)
	disc(24, 11, () => 0x8f8981)
	for (let y = 25; y < 28; y++)
		for (let a = 0; a < 12; a++) {
			const angle = (a / 12) * Math.PI * 2
			const x = Math.round(c + Math.sin(angle) * 10)
			const z = Math.round(c + Math.cos(angle) * 10)
			v.box(x - 1, y, z - 1, x + 1, y, z + 1, STONE[a % 3])
		}
	// Bocche dei cannoni a metà altezza, su tutti i lati.
	for (let a = 0; a < 8; a++) {
		const angle = (a / 8) * Math.PI * 2
		for (let d = 8; d <= 12; d++)
			v.box(
				Math.round(c + Math.sin(angle) * d), 15, Math.round(c + Math.cos(angle) * d),
				Math.round(c + Math.sin(angle) * d), 16, Math.round(c + Math.cos(angle) * d),
				0x26272c,
			)
	}
	v.box(c, 25, c, c, 44, c, 0x6a4527)
	for (let i = 1; i <= 10; i++) v.box(c, 37, c - i, c, 43, c - i, FLAG[owner] + flagCloth(i / 10))
	const geometry = v.toGeometry(TOWER_VOXEL, { x: c + 0.5, y: 2, z: c + 0.5 })
	cache.set(owner, geometry)
	return geometry
}

/** Bocca del cannone rivolto più vicino a una direzione, rispetto al centro della torre. */
export function towerMuzzle(heading: number) {
	const angle = Math.round(heading / (Math.PI / 4)) * (Math.PI / 4)
	return new THREE.Vector3(Math.sin(angle) * 13, 13.8, Math.cos(angle) * 13).multiplyScalar(TOWER_VOXEL)
}
