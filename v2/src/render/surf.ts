import * as THREE from 'three'
import type { Point, Port } from '../sim/types'
import { pierPosts } from './buildings'
import { patched, SEA_NOISE, type Atmosphere, type Shader } from './materials'
import type { Particles } from './particles'
import { PACE, SURF } from './surfShader'
import { DECK, type Terrain } from './terrain'

/** Come in `SURF`, ma per gli spruzzi, che non li disegna la scheda video. */
const fract = (v: number) => v - Math.floor(v)
const seaHash = (x: number, y: number) => {
	let [a, b] = [fract(x * 0.1031), fract(y * 0.103)]
	const d = a * (b + 33.33) + b * (a + 33.33)
	a += d
	b += d
	return fract((a + b) * a)
}
const seaNoise = (x: number, y: number) => {
	const i = Math.floor(x)
	const j = Math.floor(y)
	const u = (x - i) ** 2 * (3 - 2 * (x - i))
	const v = (y - j) ** 2 * (3 - 2 * (y - j))
	const near = seaHash(i, j) * (1 - u) + seaHash(i + 1, j) * u
	const far = seaHash(i, j + 1) * (1 - u) + seaHash(i + 1, j + 1) * u
	return near * (1 - v) + far * v
}
const surfTurn = ({ x, z }: Point, time: number) => time * PACE + seaNoise(x * 0.021, z * 0.021) * 3 + seaNoise(x * 0.09, z * 0.09) * 0.4

/** Un punto della costa dove l'onda sbatte, e verso dove rimbalza. */
interface Reef extends Point {
	dx: number
	dz: number
	turn: number
}
const EVERY = 3.2
const MAX_RINGS = 260
/** Oltre questa distanza dalla visuale gli spruzzi non si vedono. */
const NEAR = 75

/** Gli spruzzi sugli scogli e la schiuma attorno ai pali dei moli e alle torri. */
export class Surf {
	readonly mesh: THREE.InstancedMesh
	private readonly reefs: Reef[] = []
	private readonly posts: { x: number; z: number; r: number }[]
	private towers = -1
	/** Le onde che si rompono sugli scogli alzano spruzzi. Vale per tutti i mari. */
	static spraying = true
	private readonly matrix = new THREE.Matrix4()

	constructor(
		terrains: Terrain[],
		ports: Port[],
		atmosphere: Atmosphere,
		private readonly particles: Particles,
	) {
		for (const terrain of terrains) this.reefs.push(...reefsOf(terrain))
		this.posts = ports.flatMap(port => {
			const [sin, cos] = [Math.sin(port.dockHeading), Math.cos(port.dockHeading)]
			return pierPosts(DECK).map(([side, , along]) => {
				const forward = along - 14
				return { x: port.dock.x + sin * forward + cos * side, z: port.dock.z + cos * forward - sin * side, r: 0.2 }
			})
		}).filter(p => terrains.every(t => t.coast(p.x, p.z).inland < -0.4))
		const foam = (shader: Shader) => {
			shader.uniforms.uTime = atmosphere.time
			shader.vertexShader = shader.vertexShader
				.replace('#include <common>', '#include <common>\nvarying vec3 vRing;\nvarying vec2 vSea;')
				.replace('#include <begin_vertex>', '#include <begin_vertex>\nvRing = vec3(position.xz * length(instanceMatrix[0].xyz), length(instanceMatrix[0].xyz) - 1.5);\nvSea = (modelMatrix * instanceMatrix * vec4(position, 1.0)).xz;')
			shader.fragmentShader = shader.fragmentShader
				.replace('#include <common>', `#include <common>\nvarying vec3 vRing;\nvarying vec2 vSea;\nuniform float uTime;\n${SEA_NOISE}\n${SURF}`)
				.replace(
					'#include <color_fragment>',
					`#include <color_fragment>
					float turn = fract(surfTurn(vSea, uTime));
					// Quando passa l'onda l'acqua si gonfia attorno al palo, poi la schiuma si allarga e si rompe.
					float off = length(vRing.xy) - vRing.z + (seaNoise(vSea * 2.2 + uTime * 0.4) - 0.5) * 0.35;
					float collar = smoothstep(0.24 + surfRun(turn) * 0.3, 0.05, off) * 0.9;
					float ring = surfLace(vSea, (1.0 - turn) * 0.75) * smoothstep(1.35, 0.5, off) * step(0.05, turn);
					diffuseColor.a *= max(collar, ring * 0.7) * step(-0.25, off);`,
				)
		}
		const material = patched(new THREE.MeshBasicMaterial({ name: 'schiuma sui pali', color: 0xd4e9e6, transparent: true, depthWrite: false }), foam, atmosphere.fog)
		this.mesh = new THREE.InstancedMesh(new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2), material, MAX_RINGS)
		this.mesh.frustumCulled = false
		this.mesh.count = 0
	}

	private placeRings(towers: Point[]) {
		if (towers.length === this.towers) return
		this.towers = towers.length
		const rings = [...towers.map(({ x, z }) => ({ x, z, r: 4 })), ...this.posts].slice(0, MAX_RINGS)
		rings.forEach(({ x, z, r }, i) => this.mesh.setMatrixAt(i, this.matrix.makeScale(r + 1.5, 1, r + 1.5).setPosition(x, 0.07, z)))
		this.mesh.count = rings.length
		this.mesh.instanceMatrix.needsUpdate = true
	}

	update(time: number, focus: Point, visible: boolean, towers: Point[], knows: (p: Point) => boolean) {
		this.mesh.visible = visible
		this.placeRings(towers)
		if (!visible || !Surf.spraying) return
		for (const reef of this.reefs) {
			const turn = Math.floor(surfTurn(reef, time))
			const arrived = turn !== reef.turn
			reef.turn = turn
			if (!arrived || Math.hypot(reef.x - focus.x, reef.z - focus.z) > NEAR || Math.random() < 0.35 || !knows(reef)) continue
			this.crash(reef)
		}
	}

	/** L'onda si rompe sullo scoglio: un ventaglio di gocce che sale e ricade in mare. */
	private crash({ x, z, dx, dz }: Reef) {
		const strong = 0.6 + Math.random() * 0.7
		for (let i = 0; i < 9; i++) {
			const side = (Math.random() - 0.5) * 2.4
			this.particles.add({
				x: x - dz * side, y: 0.2, z: z + dx * side,
				vx: dx * (0.4 + Math.random()) - dz * side * 0.6, vy: (2.2 + Math.random() * 3.2) * strong, vz: dz * (0.4 + Math.random()) + dx * side * 0.6,
				gravity: 9, size: 0.1 + Math.random() * 0.13, life: 0.6 + Math.random() * 0.45, color: 0xf2fbfa, to: 0xbfe2e2, delay: Math.random() * 0.12,
			})
		}
	}
}

/** Cammina lungo la costa e segna gli scogli. */
function reefsOf(terrain: Terrain): Reef[] {
	const { center, radius } = terrain.island
	const reefs: Reef[] = []
	const n = Math.ceil((radius + 6) / EVERY)
	for (let j = -n; j <= n; j++)
		for (let i = -n; i <= n; i++) {
			let [x, z] = [center.x + i * EVERY, center.z + j * EVERY]
			const { inland, cliff } = terrain.coast(x, z)
			if (cliff < 0.5 || Math.abs(inland) > EVERY * 0.6) continue
			const [gx, gz] = [terrain.coast(x + 0.5, z).inland - terrain.coast(x - 0.5, z).inland, terrain.coast(x, z + 0.5).inland - terrain.coast(x, z - 0.5).inland]
			const steep = Math.hypot(gx, gz) || 1
			const [dx, dz] = [-gx / steep, -gz / steep]
			// Fino al bordo, poi un passo in mare.
			x += dx * (inland + 0.7)
			z += dz * (inland + 0.7)
			reefs.push({ x, z, dx, dz, turn: 0 })
		}
	return reefs
}
