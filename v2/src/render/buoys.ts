import * as THREE from 'three'
import { DOCKING } from '../sim/data'
import { shoreDistance } from '../sim/path'
import type { Island, Port } from '../sim/types'
import { Builder } from './builder'
import { LAMPLIGHT, type Lights } from './lights'
import { GLOW_ORDER } from './night'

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
	b.lathe([0, 0.26, 0], [[0.82, 0], [0.86, 0.05], [0.82, 0.12]], 12, { skin: 'plain', color: 0xc2ab7c }, false)
	for (let i = 0; i < 4; i++) {
		const [x, z] = [Math.sin((i * Math.PI) / 2 + 0.78), Math.cos((i * Math.PI) / 2 + 0.78)]
		b.beam([x * 0.27, 1.18, z * 0.27], [x * 0.32, 2.3, z * 0.32], 0.05, 0.05, { skin: 'plain', color: 0x35373c })
	}
	b.lathe([0, 1.76, 0], [[0.24, 0], [0.24, 0.5]], 8, { skin: 'plain', color: 0xeec25a })
	b.lathe([0, 2.26, 0], [[0.44, 0], [0.12, 0.26], [0.05, 0.4]], 8, { skin: 'plain', color: 0x35373c })
	return b.geometry()
}

/** Le boe con la lanterna davanti ai porti del giocatore: dentro si attracca. */
export class Buoys {
	readonly group = new THREE.Group()
	private readonly spots: { port: Port; x: number; z: number; phase: number }[] = []
	private readonly body: THREE.InstancedMesh
	private readonly lamp: THREE.InstancedMesh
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
		this.body = new THREE.InstancedMesh(
			buoy(),
			material,
			this.spots.length,
		)
		this.lamp = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.27, 0.27, 0.48, 8).translate(0, 2.02, 0), light, this.spots.length)
		this.lamp.renderOrder = GLOW_ORDER
		this.body.name = 'boe'
		for (const mesh of [this.body, this.lamp]) {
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
			if (port.owner !== 'player') continue
			const swell = time * 1.4 + phase
			this.matrix.makeRotationFromEuler(this.tilt.set(Math.sin(swell) * 0.13, 0, Math.cos(swell * 0.8) * 0.13))
			this.matrix.setPosition(x, Math.sin(swell * 1.1) * 0.12, z)
			this.body.setMatrixAt(n, this.matrix)
			this.lamp.setMatrixAt(n++, this.matrix)
		}
		for (const mesh of [this.body, this.lamp]) {
			mesh.count = n
			mesh.instanceMatrix.needsUpdate = true
		}
	}
}
