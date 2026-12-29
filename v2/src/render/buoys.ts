import * as THREE from 'three'
import { DOCKING } from '../sim/data'
import { shoreDistance } from '../sim/path'
import type { Island, Port } from '../sim/types'
import { Builder, type Paint } from './builder'
import { gaze } from './gaze'
import { LAMPLIGHT, type Lights } from './lights'
import { graded, grade } from './lod'
import { GLOW_ORDER } from './night'

const IRON: Paint = { skin: 'iron', color: 0x4a4c51 }
const RUSTY: Paint = { skin: 'iron', color: 0x7a5a46 }

/** Vetro soffiato: di giorno si vede attraverso, con i riflessi del cielo sul bordo. */
const glass = () => new THREE.MeshPhongMaterial({ name: 'vetro', color: 0xbfdcdc, transparent: true, opacity: 0.26, shininess: 120, specular: 0xffffff, depthWrite: false })

/** Quanto ingombra una boa che dondola, attorno al suo mezzo. */
const SIZE = { y: 1.2, r: 2.3 }

/** Metri tra una boa e l'altra, e quanta acqua vuole ognuna. */
const EVERY = 10
const AFLOAT = 5

/** Una boa di legno dipinto, consumata dal sale, con la gabbia e la lanterna. */
function buoy() {
	const b = new Builder()
	const [red, white] = [0xb5402e, 0xece2cc]
	b.lathe([0, -0.5, 0], [[0.5, 0], [0.82, 0.45], [0.8, 0.8]], 12, { skin: 'plank', color: red, foot: 0.45 }, false)
	b.lathe([0, 0.3, 0], [[0.8, 0], [0.62, 0.42]], 12, { skin: 'plank', color: white }, false)
	b.lathe([0, 0.72, 0], [[0.62, 0], [0.36, 0.44], [0.3, 0.5]], 12, { skin: 'plank', color: red })
	b.lathe([0, 0.26, 0], [[0.82, 0], [0.86, 0.05], [0.82, 0.12]], 12, { skin: 'plank', color: 0xc2ab7c }, false)
	// La piastra imbullonata, la gabbia di ferro con i suoi cerchi, il cappello con lo sfiato e l'anello per issarla.
	b.lathe([0, 1.2, 0], [[0.38, 0], [0.38, 0.05], [0.3, 0.08]], 12, IRON)
	for (let i = 0; i < 6; i++) {
		const [x, z] = [Math.sin((i * Math.PI) / 3 + 0.26), Math.cos((i * Math.PI) / 3 + 0.26)]
		b.beam([x * 0.31, 1.24, z * 0.31], [x * 0.31, 2.3, z * 0.31], 0.036, 0.036, IRON)
		b.blob([x * 0.34, 1.27, z * 0.34], [0.03, 0.03, 0.03], 0, 0, 1, RUSTY)
	}
	for (const y of [1.66, 2.0, 2.24]) b.lathe([0, y, 0], [[0.325, 0], [0.345, 0.015], [0.325, 0.04]], 12, IRON, false)
	b.lathe([0, 1.26, 0], [[0.2, 0], [0.2, 0.28], [0.26, 0.34], [0.26, 0.4]], 12, RUSTY)
	b.lathe([0, 2.26, 0], [[0.42, 0], [0.44, 0.03], [0.3, 0.16], [0.15, 0.25], [0.12, 0.28], [0.12, 0.36], [0.17, 0.38], [0.05, 0.46]], 12, IRON)
	b.tube([[-0.07, 2.7, 0], [-0.06, 2.83, 0], [0, 2.88, 0], [0.06, 2.83, 0], [0.07, 2.7, 0]], () => 0.016, 5, 8, IRON)
	// Dentro il vetro: il serbatoio di ottone, lo stoppino e il tubicino.
	b.within(() => {
		b.lathe([0, 1.66, 0], [[0.1, 0], [0.13, 0.03], [0.12, 0.11], [0.05, 0.14], [0.045, 0.19]], 10, { skin: 'copper', color: 0xd8a850 })
		b.lathe([0, 1.85, 0], [[0.014, 0], [0.012, 0.07]], 5, { skin: 'plain', color: 0xe8dfca })
	})
	return grade(b.geometry(), [0.05, 0.1, 0.2], b.inside)
}

/** Le boe con la lanterna davanti ai porti del giocatore: dentro si attracca. */
export class Buoys {
	readonly group = new THREE.Group()
	private readonly spots: { port: Port; x: number; z: number; phase: number }[] = []
	private readonly body: THREE.InstancedMesh
	private readonly lamp: THREE.InstancedMesh
	private readonly glass: THREE.InstancedMesh
	private readonly matrix = new THREE.Matrix4()
	private readonly tilt = new THREE.Euler()

	constructor(ports: Port[], islands: Island[], material: THREE.Material, light: THREE.Material) {
		for (const port of ports) {
			const step = EVERY / DOCKING
			for (let i = -Math.floor(Math.PI / 2 / step); i <= Math.PI / 2 / step; i++) {
				const angle = port.dockHeading + i * step
				const at = { x: port.dock.x + Math.sin(angle) * DOCKING, z: port.dock.z + Math.cos(angle) * DOCKING }
				if (shoreDistance(islands, at) > AFLOAT) this.spots.push({ port, ...at, phase: port.id * 3 + i * 1.7 })
			}
		}
		this.body = graded(new THREE.InstancedMesh(buoy(), material, this.spots.length))
		this.lamp = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.27, 0.27, 0.48, 8).translate(0, 2.02, 0), light, this.spots.length)
		this.lamp.renderOrder = GLOW_ORDER
		this.glass = new THREE.InstancedMesh(new THREE.LatheGeometry([[0.19, 1.67], [0.255, 1.74], [0.275, 1.9], [0.262, 2.1], [0.2, 2.25]].map(([x, y]) => new THREE.Vector2(x, y)), 18), glass(), this.spots.length)
		this.body.name = 'boe'
		for (const mesh of [this.body, this.lamp, this.glass]) {
			mesh.frustumCulled = false
			this.group.add(mesh)
		}
		this.body.castShadow = true
	}

	/** La lanterna di ogni boa fa un cerchio di luce sull'acqua. */
	shine(lights: Lights, power: number, focus: { x: number; z: number }, reach: number) {
		if (!this.group.visible) return
		for (const { port, x, z, phase } of this.spots)
			if (port.owner === 'player' && Math.hypot(x - focus.x, z - focus.z) < reach) lights.add({ x, y: 2, z, floor: 0, reach: 5, color: LAMPLIGHT, power: power * (0.62 + 0.04 * Math.sin(phase * 9)) })
	}

	update(time: number, visible: boolean) {
		this.group.visible = visible
		if (!visible) return
		let n = 0
		for (const { port, x, z, phase } of this.spots) {
			if (port.owner !== 'player' || !gaze.meets(x, SIZE.y, z, SIZE.r)) continue
			const swell = time * 1.4 + phase
			this.matrix.makeRotationFromEuler(this.tilt.set(Math.sin(swell) * 0.13, 0, Math.cos(swell * 0.8) * 0.13))
			this.matrix.setPosition(x, Math.sin(swell * 1.1) * 0.12, z)
			this.body.setMatrixAt(n, this.matrix)
			this.lamp.setMatrixAt(n, this.matrix)
			this.glass.setMatrixAt(n++, this.matrix)
		}
		for (const mesh of [this.body, this.lamp, this.glass]) {
			mesh.count = n
			mesh.visible = n > 0
			mesh.instanceMatrix.needsUpdate = true
		}
	}
}
