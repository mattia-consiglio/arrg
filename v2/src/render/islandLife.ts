import * as THREE from 'three'
import { isWorking } from '../sim/production'
import type { GoodId, Point } from '../sim/types'
import { patched, type Atmosphere } from './materials'
import type { Particles } from './particles'
import { CHIMNEY, CUBE, LAMP_HEIGHT, MILL_AT, MILL_HEIGHT, type Quarter, type Terrain, type Work } from './terrain'

const MAX = 260
const MAX_GULLS = 40
/** Oltre questa distanza dalla visuale un porto non si anima. */
const NEAR = 110
const WALK = 2.6
/** Altezza del terreno da cui in su si cammina all'asciutto. */
const DRY = 0.6
const SHIRTS = [0xd9583f, 0x3f78b5, 0xe8c25a, 0x5f9b57, 0xb06fb0, 0xf0e6d0]
const LOAD: Partial<Record<GoodId, number>> = { food: 0xe0b440, water: 0x4aa7c4, rum: 0x8a4424, cane: 0x7fae45, wood: 0xb98550, iron: 0x8d9aa6, grain: 0xe0b440, flour: 0xf3ead6, biscuit: 0xd79a4e, plank: 0xc99a5c, ingot: 0xc4cdd4, cannon: 0x3a3d44, ration: 0xb5763f, cotton: 0xf6f3ea, cloth: 0xe6dcc6, nugget: 0xe0b040, bullion: 0xf5c840, jewel: 0xc23a5a }

/** Un gesto ripetuto: quante volte al secondo, e quanto si alza l'attrezzo. */
interface Gesture {
	pace: number
	swing: number
	/** Colore della testa dell'attrezzo. */
	tool: number
	/** Schegge che saltano a ogni colpo. */
	chips: number | null
}
const HOE: Gesture = { pace: 0.7, swing: 1.5, tool: 0x9fb0ba, chips: 0x8b6236 }
const AXE: Gesture = { pace: 1, swing: 1.9, tool: 0xd4dde2, chips: 0xe3bd82 }
const PICK: Gesture = { pace: 0.9, swing: 1.9, tool: 0x55656f, chips: 0xb9c6cf }
const HAMMER: Gesture = { pace: 1.7, swing: 1.2, tool: 0x3a3c42, chips: null }

interface Worker {
	/** Fermo in un punto con un attrezzo, oppure avanti e indietro con un carico. */
	gesture: Gesture | null
	path: Point[]
	load: number
	shirt: number
	phase: number
	/** Lavora solo se la produzione va. */
	needsWork: boolean
}

interface Settlement {
	quarter: Quarter
	terrain: Terrain
	workers: Worker[]
	chimney: THREE.Vector3 | null
	smoke: number
}

/** Chi lavora sul posto, per mestiere: attrezzo e punti rispetto al molo (verso l'interno, di lato). */
const CREWS: Partial<Record<Work, { gesture: Gesture; spots: [number, number][] }>> = {
	cane: { gesture: HOE, spots: [[26, -17], [30, -9], [27, 2], [32, 8], [41, -8], [44, 0]] },
	grain: { gesture: HOE, spots: [[26, -17], [30, -9], [27, 2], [32, 8], [41, -8], [44, 0]] },
	distillery: { gesture: HAMMER, spots: [[26, 7], [27, 12]] },
	sawmill: { gesture: AXE, spots: [[24, 7], [41, -7], [44, 4], [30, -11], [36, 11]] },
	mine: { gesture: PICK, spots: [[24, 5], [25, -6], [29, 9], [22, 0]] },
	arsenal: { gesture: HAMMER, spots: [[26, 5], [27, -4], [25, 0]] },
}

const box = (w: number, h: number, d: number, x: number, y: number, z: number, hex: number) => {
	const g = new THREE.BoxGeometry(w, h, d).toNonIndexed().translate(x, y, z)
	const color = new THREE.Color(hex)
	const n = g.getAttribute('position').count
	g.setAttribute('color', new THREE.Float32BufferAttribute(Array.from({ length: n }, () => color.toArray()).flat(), 3))
	return g
}

export function merge(parts: THREE.BufferGeometry[]) {
	const merged = new THREE.BufferGeometry()
	for (const name of ['position', 'normal', 'color']) {
		const all = parts.flatMap(p => Array.from(p.getAttribute(name).array))
		merged.setAttribute(name, new THREE.Float32BufferAttribute(all, 3))
	}
	return merged
}

/** Abitanti, mulini, fumo, gabbiani e faro: si capisce da lontano cosa fa ogni porto, e se è fermo. */
export class IslandLife {
	readonly group = new THREE.Group()
	private readonly settlements: Settlement[] = []
	private readonly people: Record<'body' | 'shirt' | 'tool' | 'load', THREE.InstancedMesh>
	private readonly gulls: THREE.InstancedMesh
	private readonly flocks: { center: Point; radius: number }[] = []
	private readonly blades: { mesh: THREE.Mesh; settlement: Settlement }[] = []
	private readonly beams: { mesh: THREE.Mesh; dock: Point }[] = []
	private readonly matrix = new THREE.Matrix4()
	private readonly local = new THREE.Matrix4()
	private readonly turn = new THREE.Quaternion()
	private readonly place = new THREE.Vector3()
	private readonly one = new THREE.Vector3(1, 1, 1)
	private readonly color = new THREE.Color()
	private readonly up = new THREE.Vector3(0, 1, 0)
	private count = { people: 0, tools: 0, loads: 0 }

	constructor(
		terrains: Terrain[],
		atmosphere: Atmosphere,
		private readonly particles: Particles,
	) {
		const material = patched(new THREE.MeshLambertMaterial({ name: 'vita sulle isole', vertexColors: true }), atmosphere.fog)
		const crowd = (parts: THREE.BufferGeometry[], max = MAX) => {
			const mesh = new THREE.InstancedMesh(merge(parts), material, max)
			mesh.frustumCulled = false
			mesh.castShadow = true
			mesh.count = 0
			mesh.setColorAt(0, this.color.setHex(0xffffff))
			this.group.add(mesh)
			return mesh
		}
		this.people = {
			body: crowd([
				box(0.2, 0.55, 0.24, -0.15, 0.28, 0, 0x4a3a30),
				box(0.2, 0.55, 0.24, 0.15, 0.28, 0, 0x4a3a30),
				box(0.44, 0.42, 0.44, 0, 1.46, 0, 0xd9a273),
				box(0.86, 0.1, 0.86, 0, 1.7, 0, 0xd8b45c),
				box(0.46, 0.2, 0.46, 0, 1.84, 0, 0xc9a24c),
			]),
			shirt: crowd([box(0.64, 0.72, 0.42, 0, 0.9, 0, 0xffffff)]),
			// Il manico parte dalle spalle: ruotandolo si alza e si abbassa.
			tool: crowd([box(0.12, 0.12, 1.25, 0, 0, 0.62, 0x8a5f38), box(0.5, 0.3, 0.2, 0, -0.08, 1.2, 0xffffff)]),
			load: crowd([box(0.72, 0.56, 0.6, 0, 0, 0, 0xffffff)]),
		}
		this.gulls = crowd([box(0.3, 0.2, 0.9, 0, 0, 0, 0xffffff), box(1.1, 0.08, 0.4, 0.6, 0, 0, 0xf4f4f0), box(0.4, 0.08, 0.34, 1.3, 0, 0, 0x55585c)], MAX_GULLS * 2)
		for (const terrain of terrains) {
			for (const quarter of terrain.quarters) this.settle(terrain, quarter, material)
			this.flocks.push({ center: terrain.island.center, radius: terrain.island.radius })
		}
	}

	private settle(terrain: Terrain, quarter: Quarter, material: THREE.Material) {
		const { port, work, site } = quarter
		/** Dove la costa rientra il posto finirebbe in mare: si va verso l'interno finché c'è terra. */
		const at = (inland: number, side: number) => {
			let spot = quarter.at(inland, side)
			for (let more = 1; more < 24 && terrain.ground(spot) < DRY; more++) spot = quarter.at(inland + more, side)
			return spot
		}
		const seed = port.id * 7.3
		const crew = CREWS[work]
		const workers: Worker[] = (crew?.spots ?? []).map(([inland, side], i) => ({
			gesture: crew!.gesture,
			// Ogni tanto si sposta di qualche passo.
			path: [at(inland, side), at(inland + 2.5, side + 1.5), at(inland + 1, side - 2)],
			load: 0,
			shirt: SHIRTS[(i + port.id) % SHIRTS.length],
			phase: seed + i * 2.17,
			needsWork: true,
		}))
		if (port.shipyard)
			for (const [i, [inland, side]] of [[3, -16], [7, -22], [9, -17]].entries())
				workers.push({ gesture: HAMMER, path: [at(inland, side)], load: 0, shirt: SHIRTS[(i + 3) % 6], phase: seed + i * 1.3, needsWork: false })
		// I portatori vanno dal posto di lavoro alla punta del molo, e tornano a mani vuote.
		const good = port.makes?.good ?? port.turns?.to
		const lanes = [at(24, 2), at(13, 1.6), quarter.at(2, 0.6), quarter.at(-5, 0.5)]
		if (good)
			for (let i = 0; i < 4; i++)
				workers.push({ gesture: null, path: lanes, load: LOAD[good] ?? 0x8a5f38, shirt: SHIRTS[(i * 2 + port.id) % 6], phase: seed + i * 7.9, needsWork: true })
		// Chi passeggia per il paese c'è sempre.
		for (let i = 0; i < 2; i++)
			workers.push({
				gesture: null,
				path: [at(4, 4 + i * 2), at(12, 3), at(12, -5 - i * 2), at(4, -5)],
				load: 0,
				shirt: SHIRTS[(i + 1 + port.id) % 6],
				phase: seed + i * 11,
				needsWork: false,
			})
		const base = terrain.ground(site)
		const chimney =
			work === 'distillery' || work === 'arsenal'
				? new THREE.Vector3(site.x + CHIMNEY.x * CUBE, base + CHIMNEY.y * CUBE, site.z + CHIMNEY.z * CUBE)
				: null
		const settlement: Settlement = { quarter, terrain, workers, chimney, smoke: 0 }
		this.settlements.push(settlement)

		if (work === 'grain' || work === 'lighthouse') {
			const mill = quarter.at(...MILL_AT[work])
			const arms = [0, 1, 2, 3].flatMap(i => {
				const turned = (g: THREE.BufferGeometry) => g.rotateZ((i * Math.PI) / 2)
				return [turned(box(0.2, 4.6, 0.2, 0, 2.3, 0, 0x6a4527)), turned(box(0.95, 3.3, 0.1, 0.5, 2.8, 0, 0xf4ead2))]
			})
			const mesh = new THREE.Mesh(merge(arms), material)
			mesh.position.set(mill.x, terrain.ground(mill) + MILL_HEIGHT * CUBE, mill.z + 2.7)
			mesh.castShadow = true
			this.group.add(mesh)
			this.blades.push({ mesh, settlement })
		}
		if (work === 'lighthouse') {
			const glow = new THREE.MeshBasicMaterial({ color: 0xfff0b0, transparent: true, opacity: 0.16, depthWrite: false, side: THREE.DoubleSide })
			const cone = new THREE.CylinderGeometry(4.5, 0.5, 34, 8, 1, true).translate(0, 17, 0).rotateX(Math.PI / 2)
			const mesh = new THREE.Mesh(cone, glow)
			mesh.position.set(site.x, base + LAMP_HEIGHT * CUBE, site.z)
			this.group.add(mesh)
			this.beams.push({ mesh, dock: port.dock })
		}
	}

	/** `knows` dice se un punto è già stato esplorato: nella nebbia non si vede nessuno. */
	update(time: number, dt: number, focus: Point, visible: boolean, knows: (p: Point) => boolean) {
		this.group.visible = visible
		if (!visible) return
		this.count = { people: 0, tools: 0, loads: 0 }
		for (const settlement of this.settlements) {
			const { quarter, workers, chimney } = settlement
			if (Math.hypot(quarter.site.x - focus.x, quarter.site.z - focus.z) > NEAR || !knows(quarter.site)) continue
			// Nei porti nemici si lavora sempre: del loro magazzino non si sa nulla.
			const working = quarter.port.owner === 'enemy' || isWorking(quarter.port)
			for (const worker of workers) this.drawWorker(worker, settlement.terrain, time, dt, working || !worker.needsWork)
			settlement.smoke -= dt
			if (chimney && working && settlement.smoke <= 0) {
				settlement.smoke = 0.28
				this.particles.add({
					x: chimney.x, y: chimney.y, z: chimney.z, vx: 0.5 + Math.random() * 0.5, vy: 1.6, vz: (Math.random() - 0.5) * 0.4,
					size: 0.55, grow: 2, life: 3.2, drag: 0.4, color: 0xb9b4ae, to: 0xe4e2de,
				})
			}
		}
		for (const { mesh, settlement } of this.blades) if (isWorking(settlement.quarter.port)) mesh.rotation.z -= dt * 0.9
		for (const { mesh, dock } of this.beams) {
			mesh.visible = knows(dock)
			mesh.rotation.y = time * 0.7
		}
		this.drawGulls(time)
		const { people, tools, loads } = this.count
		const counts = { body: people, shirt: people, tool: tools, load: loads }
		for (const [name, mesh] of Object.entries(this.people)) {
			mesh.count = counts[name as keyof typeof counts]
			mesh.instanceMatrix.needsUpdate = true
			mesh.instanceColor!.needsUpdate = true
		}
	}

	private drawWorker({ gesture, path, load, shirt, phase }: Worker, terrain: Terrain, time: number, dt: number, active: boolean) {
		if (this.count.people >= MAX) return
		let at: Point
		let heading: number
		let step = 0
		let carrying = false
		const clock = time + phase * 3
		if (gesture) {
			const stay = 9
			const turn = Math.floor(clock / stay)
			const [a, b] = [path[turn % path.length], path[(turn + 1) % path.length]]
			// Negli ultimi istanti cammina verso il punto dopo.
			const walk = active && path.length > 1 ? Math.max(0, ((clock % stay) - (stay - 1.4)) / 1.4) : 0
			at = { x: a.x + (b.x - a.x) * walk, z: a.z + (b.z - a.z) * walk }
			heading = walk ? Math.atan2(b.x - a.x, b.z - a.z) : phase + turn * 1.9
			step = walk ? Math.abs(Math.sin(clock * 9)) * 0.12 : 0
		} else if (!active) {
			// Senza lavoro si aspetta seduti all'ombra delle case.
			at = { x: path[1].x + Math.sin(phase * 5) * 2.4, z: path[1].z + Math.cos(phase * 5) * 2.4 }
			heading = phase
		} else {
			const lengths = path.slice(1).map((p, i) => Math.hypot(p.x - path[i].x, p.z - path[i].z))
			const total = lengths.reduce((a, b) => a + b, 0)
			const round = (clock * WALK) % (total * 2)
			const back = round > total
			let left = back ? total * 2 - round : round
			let i = 0
			while (i < lengths.length - 1 && left > lengths[i]) left -= lengths[i++]
			const [a, b] = [path[i], path[i + 1]]
			const t = Math.min(1, left / lengths[i])
			// Chi va e chi torna tiene ciascuno la sua destra.
			const [dx, dz] = [(b.x - a.x) / lengths[i], (b.z - a.z) / lengths[i]]
			const lane = back ? -0.6 : 0.6
			at = { x: a.x + (b.x - a.x) * t - dz * lane, z: a.z + (b.z - a.z) * t + dx * lane }
			heading = Math.atan2(dx, dz) + (back ? Math.PI : 0)
			step = Math.abs(Math.sin(clock * 9)) * 0.14
			carrying = load > 0 && !back
		}
		const ground = Math.max(1.2, terrain.ground(at))
		this.turn.setFromAxisAngle(this.up, heading)
		this.matrix.compose(this.place.set(at.x, ground + step, at.z), this.turn, this.one)
		const { body, shirt: shirts, tool, load: loads } = this.people
		const n = this.count.people++
		body.setMatrixAt(n, this.matrix)
		body.setColorAt(n, this.color.setHex(0xffffff))
		shirts.setMatrixAt(n, this.matrix)
		shirts.setColorAt(n, this.color.setHex(shirt))
		if (carrying) {
			this.local.makeTranslation(0, 2.05, 0.1)
			const k = this.count.loads++
			loads.setMatrixAt(k, this.local.premultiply(this.matrix))
			loads.setColorAt(k, this.color.setHex(load))
		}
		if (!gesture) return
		// L'attrezzo sale piano e scende di colpo.
		const beat = (clock * gesture.pace) % 1
		const lift = active ? (beat < 0.7 ? beat / 0.7 : 1 - (beat - 0.7) / 0.3) : 0
		this.local.makeRotationX(0.55 - lift * gesture.swing).setPosition(0.36, 1.05, 0.1)
		const k = this.count.tools++
		tool.setMatrixAt(k, this.local.premultiply(this.matrix))
		tool.setColorAt(k, this.color.setHex(gesture.tool))
		if (active && gesture.chips !== null && beat < dt * gesture.pace)
			for (let i = 0; i < 3; i++)
				this.particles.add({
					x: at.x + Math.sin(heading) * 1.2, y: ground + 0.3, z: at.z + Math.cos(heading) * 1.2,
					vx: (Math.random() - 0.5) * 3, vy: 2 + Math.random() * 1.5, vz: (Math.random() - 0.5) * 3,
					gravity: 12, size: 0.17, life: 0.45, color: gesture.chips,
				})
	}

	/** Gabbiani in cerchio sopra la costa: un'ala per istanza, specchiate. */
	private drawGulls(time: number) {
		let n = 0
		this.flocks.forEach(({ center, radius }, f) => {
			for (let i = 0; i < 6 && n < MAX_GULLS * 2; i++) {
				const spin = time * (0.16 + i * 0.012) + i * 2.4 + f
				const orbit = 9 + i * 2
				const around = f * 2 + i * 1.05
				const x = center.x + Math.sin(around) * radius * 0.85 + Math.sin(spin * 3) * orbit
				const z = center.z + Math.cos(around) * radius * 0.85 + Math.cos(spin * 3) * orbit
				this.turn.setFromAxisAngle(this.up, spin * 3 + Math.PI / 2)
				this.matrix.compose(this.place.set(x, 13 + i * 0.8 + Math.sin(time + i) * 0.8, z), this.turn, this.one)
				// Battono le ali a tratti, poi planano.
				const flap = Math.sin(time * 0.6 + i * 1.7) > 0 ? Math.sin(time * 11 + i) * 0.55 : 0.18
				for (const side of [0, Math.PI]) {
					this.local.makeRotationY(side).multiply(new THREE.Matrix4().makeRotationZ(flap))
					this.gulls.setMatrixAt(n++, this.local.premultiply(this.matrix))
				}
			}
		})
		this.gulls.count = n
		this.gulls.instanceMatrix.needsUpdate = true
	}
}
