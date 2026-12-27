import * as THREE from 'three'
import { DOCKING } from '../sim/data'
import { shoreDistance } from '../sim/path'
import type { Island, Port } from '../sim/types'
import { merge } from './islandLife'
import { GLOW_ORDER } from './night'

/** Metri tra una boa e l'altra, e quanta acqua vuole ognuna. */
const EVERY = 10
const AFLOAT = 5

const paint = (w: number, h: number, d: number, y: number, hex: number) => {
	const g = new THREE.BoxGeometry(w, h, d).toNonIndexed()
	g.translate(0, y, 0)
	const color = new THREE.Color(hex)
	const count = g.getAttribute('position').count
	g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(Array.from({ length: count }, () => color.toArray()).flat()), 3))
	return g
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
			merge([
				paint(1.5, 0.5, 1.5, 0.1, 0xc8402f),
				paint(1.1, 0.45, 1.1, 0.55, 0xf4ead2),
				paint(0.75, 0.45, 0.75, 1, 0xc8402f),
				paint(0.2, 0.7, 0.2, 1.5, 0x3a3c42),
				paint(0.55, 0.5, 0.55, 2.05, 0xf0c050),
				paint(0.75, 0.15, 0.75, 2.38, 0x3a3c42),
			]),
			material,
			this.spots.length,
		)
		this.lamp = new THREE.InstancedMesh(new THREE.BoxGeometry(0.62, 0.52, 0.62).translate(0, 2.05, 0), light, this.spots.length)
		this.lamp.renderOrder = GLOW_ORDER
		this.body.name = 'boe'
		for (const mesh of [this.body, this.lamp]) {
			mesh.frustumCulled = false
			this.group.add(mesh)
		}
		this.body.castShadow = true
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
