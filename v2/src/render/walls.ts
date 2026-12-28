import * as THREE from 'three'
import { GATE, GATE_GAP, GATES, originOf, PITCH, sidesOf } from '../sim/chart'
import type { Point } from '../sim/types'
import { Builder, type Paint } from './builder'
import { ensign } from './buildings'
import type { IslandMaterials } from './islandSkin'
import { sourcesOf, type Lights } from './lights'
import { GLOW_ORDER } from './night'
import type { P } from './sculpt'
import { hash } from './voxel'

const TAU = Math.PI * 2
const SIDES = [-1, 1]
/** Raggio dei torrioni ai lati di un varco: il muro comincia dietro di loro. */
const KEEP = 5
const START = GATE + KEEP
/** Tratti di muro ai due fianchi di ogni varco, disegnati insieme: arrivano all'angolo, o a metà strada verso il varco vicino. */
const PIECES = 8
const LONG = (GATE_GAP / 2 - START) / PIECES
const TALL = 7.4
/** Secondi che ci mette lo sbarramento a calare, e di quanto. */
const SINKING = 7
const DEEP = 9

const STONE: Paint = { skin: 'stone', color: 0xa69f93, foot: 0.5 }
const EDGE: Paint = { skin: 'stone', color: 0xbdb5a6 }
const WEED: Paint = { skin: 'stone', color: 0x59634a, foot: 0.7 }
const ROCK: Paint = { skin: 'rock', color: 0x7d7871, foot: 0.4 }
const IRON: Paint = { skin: 'plain', color: 0x33353a }
const BRASS: Paint = { skin: 'plain', color: 0xd9a53c, foot: 0.7 }
const TIMBER: Paint = { skin: 'bark', color: 0x6a4d35, foot: 0.45 }

const once = <T>(make: () => T) => {
	let known: T | undefined
	return () => (known ??= make())
}

/** Un merlo ogni due passi, su tutti e due i lati del camminamento. */
function battlements(b: Builder, long: number, out: number, y: number) {
	const n = Math.round(long / 2.4)
	for (const s of SIDES) {
		b.box([0, y, s * out], [long, 0.55, 0.7], EDGE)
		for (let i = 0; i < n; i++) b.box([((i + 0.5) / n - 0.5) * long, y + 0.55, s * out], [long / n / 1.8, 0.85, 0.7], { ...EDGE, foot: 0.85 })
	}
}

/** Un tratto di muro, uguale visto dai due mari. `x` corre lungo il muro. */
function piece(seed: number) {
	const b = new Builder()
	const h = LONG / 2
	for (const s of SIDES) {
		// Il piede è inclinato, poi il muro sale dritto.
		const face = (low: number, wide: number, top: number, narrow: number, paint: Paint) => {
			const points: P[] = [[-h, low, wide], [h, low, wide], [h, top, narrow], [-h, top, narrow]]
			b.poly(s > 0 ? points : points.map(([x, y, z]): P => [-x, y, -z]), paint)
		}
		face(-1.2, 4.1, 0.9, 3.7, WEED)
		face(0.9, 3.7, 2.2, 3.3, { ...STONE, foot: 0.75 })
		face(2.2, 3.3, TALL, 3.2, { ...STONE, foot: 0.86 })
		b.box([0, TALL - 0.75, s * 3.25], [LONG, 0.35, 0.4], EDGE)
		for (const x of [-LONG / 4, LONG / 4]) {
			// Contrafforti, con una feritoia in mezzo.
			b.box([x, -1, s * 3.5], [1.7, 5.4, 1.5], { ...STONE, foot: 0.45 })
			b.box([x, 4.4, s * 3.35], [1.3, 1.1, 1], STONE)
			b.box([x + LONG / 4 - 1.2, 4.6, s * 3.2], [0.32, 1.3, 0.12], { skin: 'plain', color: 0x17181a }, 'y')
		}
		// Gli scogli su cui è fondato.
		for (let i = 0; i < 9; i++) {
			const [luck, size] = [hash(i, seed, s + 2), 0.55 + hash(i, seed, s + 5) * 0.75]
			b.blob([((i + luck) / 9 - 0.5) * LONG, -0.25 + luck * 0.2, s * (3.9 + luck * 0.5)], [size * 1.3, size * 0.8, size], 1, 0.5, seed * 31 + i * 2 + s, { ...ROCK, color: i % 3 ? 0x86817a : 0x67655f })
		}
	}
	b.box([0, TALL - 0.1, 0], [LONG, 0.1, 6.4], { skin: 'stone', color: 0x8d867b })
	battlements(b, LONG, 2.95, TALL)
	return b.geometry()
}

/** La torretta di guardia ogni quattro tratti. */
const turret = once(() => {
	const b = new Builder()
	b.blob([0, -0.6, 0], [5.2, 1.6, 5.2], 2, 0.3, 5, ROCK)
	b.masonry([0, -1, 0], [[4.9, 0], [4.5, 2.4], [4.2, 2.6], [4.05, 9.2], [4.6, 10], [4.6, 10.7]], STONE, 1, 0.72)
	for (let i = 0; i < 12; i++) b.at(Math.sin((i / 12) * TAU) * 4.25, 9.7, Math.cos((i / 12) * TAU) * 4.25, (i / 12) * TAU, () => b.box([0, 0, 0], [1.25, 0.95, 0.6], { ...EDGE, foot: 0.85 }))
	return b.geometry()
})

/** I due torrioni di un varco. `x` corre lungo il muro. */
function keeps(open: boolean) {
	const b = new Builder()
	for (const s of SIDES)
		b.at(s * START, 0, 0, 0, () => {
			b.blob([0, -0.6, 0], [6, 1.9, 6], 2, 0.3, 9 + s, ROCK)
			b.masonry([0, -1, 0], [[5.3, 0], [4.9, 2.8], [4.6, 3], [4.4, 11.6], [5.1, 12.5], [5.1, 13.3]], STONE, 2, 0.72)
			b.lathe([0, 6.4, 0], [[4.62, 0], [4.7, 0.15], [4.6, 0.4]], 24, EDGE, false)
			for (let i = 0; i < 14; i++) b.at(Math.sin((i / 14) * TAU) * 4.75, 12.3, Math.cos((i / 14) * TAU) * 4.75, (i / 14) * TAU, () => b.box([0, 0, 0], [1.15, 1, 0.6], { ...EDGE, foot: 0.85 }))
			// La guardiola sul tetto, con la bandiera di chi comanda il passaggio.
			b.lathe([0, 12.2, 0], [[2.5, 0], [2.4, 3]], 14, { skin: 'plaster', color: 0xe2cba0, foot: 0.7 }, false)
			b.lathe([0, 15, 0], [[3.2, 0], [1.6, 1.7], [0.05, 3.9]], 14, { skin: 'tile', color: open ? 0x3c7478 : 0x9a4a38, foot: 0.8 }, false)
			b.lathe([0, 18.6, 0], [[0.12, 0], [0.07, 4.4]], 6, TIMBER)
			ensign(b, [0, 21, 0.05], 3.2, 1.9, open ? 'player' : 'enemy')
			for (let i = 0; i < 4; i++)
				b.at(0, 0, 0, (i / 4) * TAU + Math.PI / 4, () => {
					b.box([0, 13, 2.42], [0.7, 1, 0.12], TIMBER, 'y')
					b.lamp([0, 13.1, 2.52], 0.5, 0.8)
				})
			// Il fanale verso il varco e l'argano delle catene.
			b.at(0, 0, 0, (-s * Math.PI) / 2, () => {
				b.beam([0, 9.2, 4.2], [0, 9.6, 7], 0.35, 0.35, TIMBER)
				b.lathe([0, 7.9, 6.8], [[0.3, 0], [0.42, 0.2], [0.42, 0.9], [0.1, 1.3]], 8, BRASS)
				for (let i = 0; i < 4; i++) b.at(0, 0, 6.8, (i / 4) * TAU, () => b.lamp([0, 8.1, 0.45], 0.5, 0.6))
				b.box([0, 4.2, 4.6], [2.4, 1.6, 0.8], { ...STONE, color: 0x8d867b })
				b.box([0, 4.6, 5], [1.2, 0.8, 0.12], { skin: 'plain', color: 0x17181a })
			})
		})
	return { body: b.geometry(), lamps: b.lampGeometry()! }
}

/** Lo sbarramento che chiude il varco: pali appuntiti, catene e un lucchetto grande come una barca. */
const barrage = once(() => {
	const b = new Builder()
	const n = 40
	const wide = (GATE * 2) / n
	for (let i = 0; i < n; i++) {
		const [x, tip] = [(i + 0.5 - n / 2) * wide, 4.6 + hash(i, 3) * 0.7]
		b.lathe([x, -2, (hash(i, 4) - 0.5) * 0.25], [[wide * 0.52, 0], [wide * 0.48, 2 + tip], [0.06, 3.2 + tip]], 7, { ...TIMBER, color: [0x6a4d35, 0x5c422d, 0x77593e][i % 3] })
	}
	for (const s of SIDES) {
		for (const y of [1.5, 3.7]) b.box([0, y, s * 0.72], [GATE * 2, 0.5, 0.18], IRON)
		// Due catene che scendono dai torrioni e si incontrano nel lucchetto.
		for (const k of SIDES) {
			const links = 24
			for (let i = 0; i < links; i++) {
				const t = (i + 0.5) / links
				const at = (u: number): P => [k * (GATE - (GATE - 1.6) * u), 5.2 - Math.sin(u * Math.PI * 0.5) * 2.1 - Math.sin(u * Math.PI) * 0.8, s * 1.05]
				const [a, c] = [at(t - 0.56 / links), at(t + 0.56 / links)]
				b.beam(a, c, i % 2 ? 0.5 : 0.18, i % 2 ? 0.18 : 0.5, { ...IRON, color: 0x4a4d54 })
			}
		}
		b.at(0, 0, s * 1.15, s > 0 ? 0 : Math.PI, () => {
			b.box([0, 1.1, 0.1], [2.9, 2.5, 0.7], BRASS)
			b.box([0, 1.0, 0.1], [3.1, 0.25, 0.85], IRON)
			b.box([0, 3.45, 0.1], [3.1, 0.25, 0.85], IRON)
			b.tube([[-0.95, 3.5, 0.1], [-0.9, 4.9, 0.1], [0, 5.5, 0.1], [0.9, 4.9, 0.1], [0.95, 3.5, 0.1]], () => 0.24, 8, 12, IRON)
			b.lathe([0, 2.35, 0.42], [[0.36, 0], [0.36, 0.08]], 12, { skin: 'plain', color: 0x17181a })
			b.box([0, 1.6, 0.44], [0.3, 0.7, 0.06], { skin: 'plain', color: 0x17181a })
		})
	}
	return b.geometry()
})

/** Sulla mappa le mura sono una sola striscia per lato, con le torri. */
const distant = once(() => {
	const b = new Builder()
	for (const gate of GATES)
		for (const s of SIDES) {
			b.box([gate + s * (START + (PIECES * LONG) / 2), -1, 0], [PIECES * LONG, 1 + TALL, 8], { ...EDGE, foot: 1 })
			for (let i = 0; i <= PIECES; i += 4) b.box([gate + s * (START + i * LONG), -1, 0], i ? [10, 11, 10] : [14, 14, 14], { ...EDGE, foot: 1 })
		}
	return b.geometry()
})
const distantBar = once(() => {
	const b = new Builder()
	for (const gate of GATES) b.box([gate, -1, 0], [GATE * 2, 6, 5], { ...TIMBER, foot: 1 })
	return b.geometry()
})
const pieces = [once(() => piece(1)), once(() => piece(2))]
const gates = { open: once(() => keeps(true)), closed: once(() => keeps(false)) }

/** Un lato di un mare, visto da entrambe le parti. */
interface Edge {
	/** I centri dei varchi. */
	at: Point[]
	between: [number, number]
	near: THREE.Group
	far: THREE.Group
	keeps: THREE.Mesh[]
	lamps: THREE.Mesh[]
	bars: THREE.Mesh[]
	open: boolean
	/** Quanto sono calati gli sbarramenti, da 0 a 1. */
	sunk: number
}

/** Le mura tra un mare e l'altro, con tre varchi per lato che si aprono insieme al mare che c'è oltre. */
export class Walls {
	readonly group = new THREE.Group()
	private readonly edges = new Map<string, Edge>()
	private readonly corners = new Set<string>()

	constructor(
		private readonly materials: IslandMaterials,
		private readonly light: THREE.Material,
		private readonly joined: (a: number, b: number) => boolean,
	) {}

	/** Alza le mura attorno a un mare, dove non ci sono già. */
	surround(sea: number) {
		const { x, z } = originOf(sea)
		for (const { dx, dz, beyond } of sidesOf(sea)) {
			const at = { x: x + (dx * PITCH) / 2, z: z + (dz * PITCH) / 2 }
			const key = `${at.x},${at.z}`
			if (!this.edges.has(key)) this.edges.set(key, this.raise(at, dx !== 0, [sea, beyond]))
		}
	}

	private mesh(geometry: THREE.BufferGeometry, into: THREE.Object3D) {
		const mesh = new THREE.Mesh(geometry, this.materials.solid)
		mesh.customDepthMaterial = this.materials.shadow
		mesh.castShadow = mesh.receiveShadow = true
		into.add(mesh)
		return mesh
	}

	private raise(at: Point, upright: boolean, between: [number, number]): Edge {
		const turn = upright ? Math.PI / 2 : 0
		const [near, far] = [new THREE.Group(), new THREE.Group()]
		for (const group of [near, far]) {
			group.position.set(at.x, 0, at.z)
			group.rotation.y = turn
			this.group.add(group)
		}
		const matrix = new THREE.Matrix4()
		const crowd = (geometry: THREE.BufferGeometry, spots: { x: number; flip: boolean }[]) => {
			if (!spots.length) return
			const mesh = new THREE.InstancedMesh(geometry, this.materials.solid, spots.length)
			mesh.customDepthMaterial = this.materials.shadow
			mesh.castShadow = mesh.receiveShadow = true
			spots.forEach(({ x, flip }, i) => mesh.setMatrixAt(i, matrix.makeRotationY(flip ? Math.PI : 0).setPosition(x, 0, 0)))
			near.add(mesh)
		}
		for (const s of SIDES)
			for (const gate of GATES) {
				const all = Array.from({ length: PIECES }, (_, n) => ({ x: gate + s * (START + (n + 0.5) * LONG), n, flip: hash(n, at.x + at.z + gate, s) > 0.5 }))
				pieces.forEach((geometry, k) => crowd(geometry(), all.filter(({ n }) => n % 2 === k)))
				const posts = all.filter(({ n }) => n % 4 === 3).map(({ n }) => ({ x: gate + s * (START + (n + 1) * LONG), n }))
				// All'angolo si incontrano quattro muri, a metà strada tra due varchi due tratti: la torre è una sola.
				crowd(turret(), posts.filter(({ x, n }) => n < PIECES - 1 || (Math.abs(x) < PITCH / 2 - 1 ? s > 0 : this.corner(at, upright, x))).map(({ x }) => ({ x, flip: false })))
			}
		const open = this.joined(...between)
		const model = open ? gates.open() : gates.closed()
		const along = <T extends THREE.Object3D>(gate: number, part: T) => {
			part.position.x = gate
			return part
		}
		const keeps = GATES.map(gate => along(gate, this.mesh(model.body, near)))
		const lamps = GATES.map(gate => along(gate, new THREE.Mesh(model.lamps, this.light)))
		for (const lamp of lamps) lamp.renderOrder = GLOW_ORDER
		near.add(...lamps)
		this.mesh(distant(), far)
		const bars = [...GATES.map(gate => along(gate, this.mesh(barrage(), near))), this.mesh(distantBar(), far)]
		const edge = { at: GATES.map(gate => ({ x: at.x + (upright ? 0 : gate), z: at.z + (upright ? gate : 0) })), between, near, far, keeps, lamps, bars, open, sunk: open ? 1 : 0 }
		this.settle(edge)
		return edge
	}

	private corner(at: Point, upright: boolean, along: number) {
		const key = [at.x + (upright ? 0 : along), at.z + (upright ? along : 0)].map(Math.round).map(Math.abs).join() + Math.sign(at.x + (upright ? 0 : along)) + Math.sign(at.z + (upright ? along : 0))
		if (this.corners.has(key)) return false
		this.corners.add(key)
		return true
	}

	private settle({ bars, sunk }: Edge) {
		for (const bar of bars) {
			bar.visible = sunk < 1
			bar.position.y = -DEEP * sunk * sunk
		}
	}

	/** `thick` ingrossa le mura sulla mappa. `knows` dice dove si è già stati: nella nebbia le luci dei torrioni non si vedono. */
	update(dt: number, detailed: boolean, thick: number, knows: (p: Point) => boolean, stir: (at: Point) => void) {
		for (const edge of this.edges.values()) {
			edge.near.visible = detailed
			edge.far.visible = !detailed
			edge.far.scale.z = thick
			edge.lamps.forEach((lamp, i) => (lamp.visible = this.light.visible && knows(edge.at[i])))
			if (!edge.open && this.joined(...edge.between)) {
				edge.open = true
				for (const keep of edge.keeps) keep.geometry = gates.open().body
			}
			if (!edge.open || edge.sunk >= 1) continue
			edge.sunk = Math.min(1, edge.sunk + dt / SINKING)
			this.settle(edge)
			// Mentre calano l'acqua ribolle tutto lungo i varchi.
			if (!detailed || Math.random() > dt * 30) continue
			const along = (Math.random() * 2 - 1) * GATE
			const upright = edge.near.rotation.y !== 0
			for (const { x, z } of edge.at) stir({ x: x + (upright ? 0 : along), z: z + (upright ? along : 0) })
		}
	}

	/** I torrioni rischiarano l'acqua dei varchi. */
	shine(lights: Lights, power: number, time: number, focus: Point, reach: number) {
		for (const { at, near, lamps } of this.edges.values()) {
			if (!near.visible) continue
			lamps.forEach((lamp, i) => {
				if (!lamp.visible || Math.hypot(at[i].x - focus.x, at[i].z - focus.z) > reach + GATE) return
				lamp.updateWorldMatrix(true, false)
				lights.addSources(sourcesOf(lamp.geometry), lamp.matrixWorld, 0.1, power, time)
			})
		}
	}
}

