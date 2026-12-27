import type * as THREE from 'three'
import { shoreDistance } from '../sim/path'
import type { Island } from '../sim/types'
import { hash, noise, Voxels } from './voxel'

export const ISLAND_VOXEL = 0.4

const SAND = 0xecd59a
const WET_SAND = 0xcdb27a
const ROCK = [0x8d8a86, 0x7b7975, 0x9b9892]
const GRASS: Record<Island['biome'], number[]> = {
	farm: [0x8fbf4d, 0x83b445, 0x9ac956],
	forest: [0x4f8f45, 0x468340, 0x5a9b4c],
	mountain: [0x74a552, 0x6a9a4a, 0x80b05b],
	rock: [0x7f9a62, 0x758f5a, 0x8aa56b],
}
const HEIGHT: Record<Island['biome'], number> = { farm: 7, forest: 11, mountain: 42, rock: 22 }

/** Il modello dell'isola nasce dagli stessi cerchi che fermano le navi. */
export function buildIsland(island: Island): { geometry: THREE.BufferGeometry; x: number; z: number } {
	let minX = Infinity
	let maxX = -Infinity
	let minZ = Infinity
	let maxZ = -Infinity
	for (const c of island.land) {
		minX = Math.min(minX, c.x - c.r)
		maxX = Math.max(maxX, c.x + c.r)
		minZ = Math.min(minZ, c.z - c.r)
		maxZ = Math.max(maxZ, c.z + c.r)
	}
	// Spazio per il molo, che esce dalla costa.
	const pad = 12
	const size = ISLAND_VOXEL
	const w = Math.ceil((maxX - minX + pad * 2) / size)
	const d = Math.ceil((maxZ - minZ + pad * 2) / size)
	const v = new Voxels(w, 84, d)
	const x0 = minX - pad
	const z0 = minZ - pad
	const only = [island]
	const heights = new Int16Array(w * d)
	const world = (x: number, z: number) => ({ x: x0 + (x + 0.5) * size, z: z0 + (z + 0.5) * size })

	for (let z = 0; z < d; z++)
		for (let x = 0; x < w; x++) {
			const p = world(x, z)
			const wobble = (noise(p.x * 0.16, p.z * 0.16) - 0.5) * 5
			const inland = -shoreDistance(only, p) + wobble - 0.5
			if (inland < 0) continue
			const beach = 4.5
			let h = 2 + Math.min(inland / beach, 1)
			let color = inland < 1 ? WET_SAND : SAND
			if (inland > beach) {
				const rise = Math.min(1, (inland - beach) / 15)
				const bumps = noise(p.x * 0.07 + 40, p.z * 0.07)
				h = 4 + rise * HEIGHT[island.biome] * (0.25 + bumps * 0.95)
				if (island.biome !== 'mountain' && island.biome !== 'rock') h = 4 + Math.round((h - 4) / 2) * 2
				const pick = Math.floor(hash(x >> 1, z >> 1) * 3)
				color = h > 21 || (island.biome === 'rock' && h > 12) ? ROCK[pick] : GRASS[island.biome][pick]
				if (h > 37) color = 0xf2f4f5
			}
			const top = Math.round(h)
			heights[z * w + x] = top
			for (let y = 0; y <= top; y++)
				v.set(x, y, z, y === top ? color : top > 5 && y < top - 1 ? (y % 4 ? 0x9a7a52 : 0x8a6c47) : color)
		}

	const cell = (px: number, pz: number) => ({
		x: Math.floor((px - x0) / size),
		z: Math.floor((pz - z0) / size),
	})
	const dock = cell(island.dock.x, island.dock.z)
	const nearDock = (x: number, z: number, r: number) => Math.hypot(x - dock.x, z - dock.z) < r

	if (island.biome === 'farm') {
		// Campi di grano e canna da zucchero a strisce.
		for (const [ox, oz, kind] of [[-9, 8, 0], [11, -8, 1], [-15, -14, 0]] as const) {
			const c = cell(island.center.x + ox, island.center.z + oz)
			for (let z = -13; z <= 13; z++)
				for (let x = -16; x <= 16; x++) {
					const h = heights[(c.z + z) * w + c.x + x]
					if (h < 4) continue
					v.set(c.x + x, h, c.z + z, 0x8b6236)
					if (z % 3 === 0) continue
					const tall = kind ? 3 : 2
					for (let y = 1; y <= tall; y++)
						v.set(c.x + x, h + y, c.z + z, kind ? (y === 3 ? 0x9ccc55 : 0x5f9b3a) : y === 2 ? 0xf0c54a : 0xcf9f35)
				}
		}
	}

	const trees = { farm: 0.0013, forest: 0.0095, mountain: 0.0032, rock: 0.0012 }[island.biome]
	for (let z = 5; z < d - 5; z++)
		for (let x = 5; x < w - 5; x++) {
			const h = heights[z * w + x]
			if (h < 3 || h > 24 || nearDock(x, z, 46) || hash(x, z, 9) > trees) continue
			if (v.get(x, h + 1, z)) continue
			if (h <= 4 || island.biome === 'farm') palm(v, x, h, z)
			else pine(v, x, h, z)
		}

	port(v, island, cell, heights, w)
	return { geometry: v.toGeometry(size, { x: 0, y: 2, z: 0 }, { jitter: 0.035, fixed: true }), x: x0, z: z0 }
}

function palm(v: Voxels, x: number, h: number, z: number) {
	const tall = 7 + Math.floor(hash(x, z, 3) * 4)
	const lean = hash(x, z, 5) > 0.5 ? 1 : -1
	for (let y = 1; y <= tall; y++) v.set(x + (y > tall * 0.6 ? lean : 0), h + y, z, y % 2 ? 0x9a6b3c : 0x855a30)
	const tx = x + lean
	for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, -1], [1, -1], [-1, 1]])
		for (let i = 0; i <= 4; i++)
			v.set(tx + dx * i, h + tall + (i < 2 ? 1 : i < 4 ? 0 : -1), z + dz * i, i % 2 ? 0x4fa04a : 0x3f8d40)
	v.set(tx, h + tall, z + 1, 0x7a4a22)
}

function pine(v: Voxels, x: number, h: number, z: number) {
	const tall = 9 + Math.floor(hash(x, z, 3) * 6)
	v.box(x, h + 1, z, x, h + 3, z, 0x6a4527)
	for (let y = 3; y <= tall; y++) {
		const r = (1 - (y - 3) / (tall - 2)) * 3.4 * (y % 3 === 0 ? 1.15 : 0.8)
		for (let dz = -4; dz <= 4; dz++)
			for (let dx = -4; dx <= 4; dx++)
				if (Math.hypot(dx, dz) <= r) v.set(x + dx, h + y, z + dz, y % 3 === 0 ? 0x2f6b3a : 0x3a7d45)
	}
}

function port(
	v: Voxels,
	island: Island,
	cell: (x: number, z: number) => { x: number; z: number },
	heights: Int16Array,
	w: number,
) {
	const { dock } = island
	// Il molo va dal punto di terra più vicino verso il punto di attracco.
	const c = island.land.reduce((a, b) =>
		Math.hypot(a.x - dock.x, a.z - dock.z) - a.r < Math.hypot(b.x - dock.x, b.z - dock.z) - b.r ? a : b,
	)
	const length = Math.hypot(dock.x - c.x, dock.z - c.z)
	const dx = (dock.x - c.x) / length
	const dz = (dock.z - c.z) / length
	const shore = c.r
	for (let s = shore - 7; s < length - 3; s += 0.2)
		for (let side = -1.4; side <= 1.4; side += 0.2) {
			const p = cell(c.x + dx * s - dz * side, c.z + dz * s + dx * side)
			v.set(p.x, 4, p.z, Math.floor(s * 1.6) % 2 ? 0xb98550 : 0xa67443)
			if (Math.abs(side) > 1.2 && Math.floor(s) % 3 === 0) v.box(p.x, 0, p.z, p.x, 5, p.z, 0x6a4527)
		}

	const roof = island.owner === 'player' ? 0x2f7f86 : 0xb0402f
	const wall = [0xf0e2c4, 0xe3cfa6, 0xd9c39a]
	const spots = [[-9, -4], [-9, 4], [-14, -1], [-14, -8], [-14, 7], [-19, -5], [-19, 3]]
	spots.forEach(([along, side], i) => {
		const p = cell(c.x + dx * (shore + along) - dz * side, c.z + dz * (shore + along) + dx * side)
		const h = heights[p.z * w + p.x]
		if (h < 2) return
		house(v, p.x, h, p.z, 5 + (i % 2), 4, 6 + (i % 3), wall[i % 3], roof)
	})

	// Torre con la bandiera: si vede da lontano di chi è il porto.
	const t = cell(c.x + dx * (shore - 6) - dz * 11, c.z + dz * (shore - 6) + dx * 11)
	const h = Math.max(3, heights[t.z * w + t.x])
	v.box(t.x - 3, 0, t.z - 3, t.x + 3, h + 12, t.z + 3, 0xa9a39a)
	v.box(t.x - 4, h + 12, t.z - 4, t.x + 4, h + 13, t.z + 4, 0x8f8981)
	for (let a = -4; a <= 4; a += 2)
		for (const b of [-4, 4]) {
			v.set(t.x + a, h + 14, t.z + b, 0xa9a39a)
			v.set(t.x + b, h + 14, t.z + a, 0xa9a39a)
		}
	v.box(t.x, h + 14, t.z, t.x, h + 25, t.z, 0x6a4527)
	v.box(t.x + 1, h + 20, t.z, t.x + 8, h + 25, t.z, island.owner === 'player' ? 0x1c1d22 : 0xc8402f)
	if (island.owner === 'player') v.box(t.x + 3, h + 22, t.z, t.x + 5, h + 24, t.z, 0xf4ead2)
}

function house(v: Voxels, x: number, h: number, z: number, hw: number, hd: number, tall: number, wall: number, roof: number) {
	v.box(x - hw, Math.max(0, h - 3), z - hd, x + hw, h + tall, z + hd, wall)
	for (let i = 0; i <= hd + 1; i++)
		v.box(x - hw - 1, h + tall + 1 + i, z - hd - 1 + i, x + hw + 1, h + tall + 1 + i, z + hd + 1 - i, i % 2 ? roof : darker(roof))
	for (const s of [-1, 1]) {
		v.box(x - 1, h + 1, z + s * hd, x, h + 3, z + s * hd, 0x5e3a20)
		v.box(x + hw * s, h + 3, z - 1, x + hw * s, h + 4, z, 0x7ec3d6)
	}
}

const darker = (c: number) =>
	(((c >> 16) * 0.86) << 16) | ((((c >> 8) & 255) * 0.86) << 8) | ((c & 255) * 0.86)
