import * as THREE from 'three'

interface Particle {
	x: number
	y: number
	z: number
	vx: number
	vy: number
	vz: number
	gravity: number
	drag: number
	size: number
	/** Quanto cresce prima di svanire: positivo per il fumo. */
	grow: number
	/** Schiacciato sull'acqua, come la schiuma. */
	flat: boolean
	life: number
	age: number
	color: number
}

const MAX = 900

/** Fumo, schiuma, schegge e fiammate: cubetti in un'unica chiamata di disegno. */
export class Particles {
	readonly mesh: THREE.InstancedMesh
	private readonly list: Particle[] = []
	private readonly matrix = new THREE.Matrix4()
	private readonly color = new THREE.Color()

	constructor() {
		this.mesh = new THREE.InstancedMesh(
			new THREE.BoxGeometry(1, 1, 1),
			new THREE.MeshLambertMaterial(),
			MAX,
		)
		this.mesh.frustumCulled = false
		this.mesh.count = 0
		// Crea il buffer dei colori prima della prima compilazione.
		this.mesh.setColorAt(0, this.color)
	}

	add(p: Partial<Particle> & { x: number; y: number; z: number; color: number }) {
		if (this.list.length >= MAX) this.list.shift()
		this.list.push({ vx: 0, vy: 0, vz: 0, gravity: 0, drag: 0, size: 0.3, grow: 0, flat: false, life: 1, age: 0, ...p })
	}

	private burst(n: number, make: (r: () => number) => Parameters<Particles['add']>[0]) {
		const r = () => Math.random() * 2 - 1
		for (let i = 0; i < n; i++) this.add(make(r))
	}

	muzzle(x: number, y: number, z: number, dx: number, dz: number) {
		this.burst(5, r => ({
			x: x + dx * 0.4, y, z: z + dz * 0.4,
			vx: dx * 9 + r() * 2, vy: r() * 1.5, vz: dz * 9 + r() * 2,
			drag: 6, size: 0.42, life: 0.16, color: Math.random() > 0.5 ? 0xffe07a : 0xff9a3c,
		}))
		this.burst(9, r => ({
			x: x + dx * 0.6, y, z: z + dz * 0.6,
			vx: dx * (3 + Math.random() * 5) + r(), vy: 0.6 + Math.random(), vz: dz * (3 + Math.random() * 5) + r(),
			drag: 3, size: 0.34, grow: 1.2, life: 0.9 + Math.random() * 0.7, color: Math.random() > 0.5 ? 0xe9e6df : 0xc9c6c0,
		}))
	}

	splash(x: number, z: number) {
		this.burst(16, r => ({
			x, y: 0, z, vx: r() * 2.2, vy: 5 + Math.random() * 5, vz: r() * 2.2,
			gravity: 15, size: 0.34, life: 0.9, color: Math.random() > 0.4 ? 0xe4f5f3 : 0x9ed6da,
		}))
	}

	impact(x: number, y: number, z: number) {
		this.burst(14, r => ({
			x, y, z, vx: r() * 6, vy: 2 + Math.random() * 6, vz: r() * 6,
			gravity: 16, size: 0.28, life: 0.9, color: [0x8a5230, 0xc08f58, 0x5e3620][Math.floor(Math.random() * 3)],
		}))
		this.burst(5, r => ({
			x, y, z, vx: r() * 3, vy: r() * 3, vz: r() * 3, drag: 4, size: 0.5, life: 0.2, color: 0xffb24a,
		}))
	}

	wake(x: number, z: number, strength: number) {
		this.add({
			x: x + (Math.random() - 0.5) * 0.8, y: 0.03, z: z + (Math.random() - 0.5) * 0.8,
			size: 0.34, grow: 0.9, flat: true, life: 2.4 * strength + 0.4, color: Math.random() > 0.3 ? 0xd9f0ee : 0xa9dadb,
		})
	}

	/** Spruzzi alzati dalla prua. `dx` e `dz` puntano verso l'esterno. */
	spray(x: number, z: number, dx: number, dz: number) {
		this.burst(2, r => ({
			x, y: 0.2, z, vx: dx * 2 + r() * 0.6, vy: 1.6 + Math.random() * 1.6, vz: dz * 2 + r() * 0.6,
			gravity: 9, size: 0.17, life: 0.5, color: 0xe4f5f3,
		}))
	}

	update(dt: number) {
		let n = 0
		for (let i = 0; i < this.list.length; i++) {
			const p = this.list[i]
			p.age += dt
			if (p.age >= p.life) continue
			const slow = Math.max(0, 1 - p.drag * dt)
			p.vx *= slow
			p.vz *= slow
			p.vy = p.vy * slow - p.gravity * dt
			p.x += p.vx * dt
			p.y += p.vy * dt
			p.z += p.vz * dt
			this.list[n] = p
			const t = p.age / p.life
			const s = p.size * (1 + p.grow * t) * Math.min(1, (1 - t) * 2.2)
			this.matrix.makeScale(s, p.flat ? 0.08 : s, s).setPosition(p.x, p.y, p.z)
			this.mesh.setMatrixAt(n, this.matrix)
			this.mesh.setColorAt(n, this.color.setHex(p.color))
			n++
		}
		this.list.length = n
		this.mesh.count = n
		this.mesh.instanceMatrix.needsUpdate = true
		if (this.mesh.instanceColor) this.mesh.instanceColor.needsUpdate = true
	}
}
