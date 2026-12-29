import * as THREE from 'three'
import { attribute, cos, dot, float, Fn, fract, floor, instancedArray, instanceIndex, max, mix, normalize, positionGeometry, sin, smoothstep, uniform, uniformArray, uv, vec2, vec3, vec4 } from 'three/tsl'
import { MeshBasicNodeMaterial, MeshPhongNodeMaterial, NodeMaterial, type Node } from 'three/webgpu'
import { Buoys } from '../render/buoys'
import { Cast, drawPerson, loadOf, lookOf, type Pose } from '../render/figures'
import { March } from '../render/gait'
import { IslandMesh } from '../render/islandMesh'
import type { IslandMaterials } from '../render/islandSkin'
import { lod } from '../render/lod'
import { shipGeometry } from '../render/shipModel'
import { Terrain } from '../render/terrain'
import { hash } from '../render/voxel'
import { cropModel, sown } from '../render/flora'
import { Game } from '../sim/game'
import type { Ship } from '../sim/types'
import { clustered, culledMesh, type Cluster } from './clusters'
import { crowdByCard, culledByCard, recorded, walkedByCard } from './deep'
import type { Engine } from './engines'
import { GOALS, groundOf, type Ground } from './ground'
import { basins, livingByCard, livingByHand } from './living'
import { throngByCard, throngByHand } from './throng'

/** Una scena pronta: `step` la manda avanti di un fotogramma. */
export interface Sample {
	scene: THREE.Scene
	camera: THREE.OrthographicCamera
	step(frame: number, engine: Engine): void
}
export interface Trial {
	name: string
	why: string
	build(engine: Engine): Sample
	/** La stessa scena, disegnata come conviene di più a quel motore. */
	/** Questa scena esiste solo nel modo che conviene di più a ogni motore. */
	best?: true
	deep?: Partial<Record<Engine['name'], (engine: Engine) => Sample>>
}

/** La visuale del gioco, larga `height` metri in altezza. */
function view(height: number, x = 0, z = 0) {
	const half = height / 2
	const wide = (half * innerWidth) / innerHeight
	const camera = new THREE.OrthographicCamera(-wide, wide, half, -half, 1, 600)
	const aim = (x: number, z: number) => {
		camera.position.set(x + 100, 141, z + 100)
		camera.lookAt(x, 0, z)
	}
	aim(x, z)
	return { camera, aim }
}

/** Il sole del gioco, con le sue ombre. */
function lit(x = 0, z = 0) {
	const scene = new THREE.Scene()
	const sun = new THREE.DirectionalLight(0xfff0d0, 2.4)
	sun.castShadow = true
	sun.shadow.mapSize.set(2048, 2048)
	Object.assign(sun.shadow.camera, { left: -70, right: 70, top: 70, bottom: -70, near: 1, far: 320 })
	sun.shadow.normalBias = 0.12
	sun.position.set(x + 35, 105, z + 75)
	sun.target.position.set(x, 0, z)
	scene.add(sun, sun.target, new THREE.HemisphereLight(0xdcecff, 0x8a7a68, 1.6))
	return Object.assign(scene, { sun })
}

/** Materiali semplici, uguali per i due motori: la pelle vera del gioco esiste solo per WebGL, e il confronto non sarebbe alla pari. */
const plain = () => {
	const make = (side: THREE.Side) => new THREE.MeshPhongMaterial({ vertexColors: true, side, shadowSide: side, shininess: 34, specular: 0x6f7f86 })
	const [ground, solid] = [make(THREE.FrontSide), make(THREE.DoubleSide)]
	return { ground, solid, tower: solid, shadow: undefined, clothes: () => ({ solid, shadow: undefined }) } as unknown as IslandMaterials
}

const { islands, ports } = new Game(3).world
const big = islands.reduce((a, b) => (b.radius > a.radius ? b : a))
let ready: { terrain: Terrain; shapes: { ground: boolean; geometry: THREE.BufferGeometry; clusters: Cluster[] }[] } | null = null

/** I pezzi dell'isola più grande, con ogni filo d'erba, come si vedono da vicino. Si costruiscono una volta sola. */
export function* raiseIsland() {
	const terrain = new Terrain(big, ports)
	yield
	const materials = plain()
	const mesh = new IslandMesh(terrain, materials, new THREE.MeshBasicMaterial())
	for (const _ of mesh.raise()) yield void _
	const everywhere = new THREE.Frustum(...Array.from({ length: 6 }, () => new THREE.Plane(new THREE.Vector3(0, 1, 0), 1e6)))
	const middle = new THREE.Vector3(big.center.x, 0, big.center.z)
	do {
		mesh.update(everywhere, middle, true, performance.now() + 20, false, 200, () => true)
		yield
	} while (mesh.waiting)
	const shapes = []
	for (const { geometry, material } of mesh.targets) {
		shapes.push({ ground: material === materials.ground, geometry, clusters: clustered(geometry) })
		yield
	}
	ready = { terrain, shapes }
}

type Way = 'plain' | 'clusters' | 'card'
function island(height: number, way: Way = 'plain'): Trial['build'] {
	return () => {
		// Nessuna semplificazione: qui si misura il peso pieno.
		Object.assign(lod, { slack: 0, shade: 0 })
		const { x, z } = height > 100 ? big.center : ready!.terrain.quarters[0].at(14, 0)
		const scene = lit(x, z)
		const { camera, aim } = view(height, x, z)
		const materials = plain()
		const models = ready!.shapes.map(({ ground, geometry, clusters }) => ({ geometry, clusters, material: ground ? materials.ground : materials.solid }))
		const before = way === 'card' ? culledByCard(scene, camera, scene.sun, models) : null
		if (!before)
			for (const { geometry, material, clusters } of models) {
				const mesh = way === 'clusters' ? culledMesh(geometry, material, clusters) : new THREE.Mesh(geometry, material)
				mesh.castShadow = mesh.receiveShadow = true
				scene.add(mesh)
			}
		return {
			scene, camera,
			step(n, engine) {
				aim(x + Math.sin(n * 0.02) * 6, z + Math.cos(n * 0.02) * 6)
				before?.(engine)
			},
		}
	}
}

/** Campi coltivati tutto attorno, più di quanti se ne inquadrano. */
function fields(way: 'plain' | 'card'): Trial['build'] {
	return () => {
		const scene = lit()
		const { camera, aim } = view(46)
		const floor = new THREE.Mesh(new THREE.PlaneGeometry(140, 140).rotateX(-Math.PI / 2), new THREE.MeshPhongMaterial({ color: 0x77512f }))
		floor.receiveShadow = true
		scene.add(floor)
		const { solid } = plain()
		const area = { x0: -7.2, x1: 7.2, z0: -5.4, z1: 5.4 }
		const models = [0, 1, 2].map(variant => {
			const whole = cropModel('cane', variant)
			const geometry = new THREE.BufferGeometry()
			for (const name of ['position', 'normal', 'color']) geometry.setAttribute(name, whole.getAttribute(name).clone())
			geometry.setIndex(Array.from(whole.getIndex()!.array.slice(0, whole.drawRange.count)))
			return { geometry, spots: [] as number[] }
		})
		const matrix = new THREE.Matrix4()
		for (let i = 0; i < 30; i++) {
			const [x, z] = [((i % 6) - 2.5) * 16, (Math.floor(i / 6) - 2) * 12.5]
			const plants = sown('cane', i, () => 0, area)
			for (const [variant, { geometry, spots }] of models.entries()) {
				const mine = plants.filter(p => p.variant === variant)
				spots.push(...mine.flatMap(p => [x + p.x, 0, z + p.z, p.yaw]))
				if (way === 'card') continue
				const mesh = new THREE.InstancedMesh(geometry, solid, mine.length)
				mine.forEach((p, k) => mesh.setMatrixAt(k, matrix.makeRotationY(p.yaw).setPosition(x + p.x, 0, z + p.z)))
				mesh.castShadow = mesh.receiveShadow = true
				scene.add(mesh)
			}
		}
		const before = way === 'card' ? crowdByCard(scene, camera, scene.sun, models) : null
		return {
			scene, camera,
			step(n, engine) {
				aim(Math.sin(n * 0.02) * 6, Math.cos(n * 0.02) * 6)
				before?.(engine)
			},
		}
	}
}

/** Fotogrammi di camminata già pronti, che poi si ripetono. */
const STRIDES = 32

/**
 * Le stesse persone, ma il processore non le muove più: le pose sono già nella memoria della scheda video, e a ogni
 * fotogramma le si dice solo quale usare.
 */
function posed(engine: Engine): Sample {
	const sample = people()
	const baked = new Map<THREE.InstancedMesh, Float32Array[]>()
	for (let n = 0; n < STRIDES; n++) {
		sample.step(n, engine)
		sample.scene.traverse(thing => {
			if (!(thing instanceof THREE.InstancedMesh) || !thing.count || !thing.instanceColor) return
			const poses = baked.get(thing) ?? []
			poses.push(thing.instanceMatrix.array.slice(0, thing.count * 16) as Float32Array)
			baked.set(thing, poses)
		})
	}
	if (engine.compute) return { ...sample, step: walkedByCard(sample.scene, baked) }
	const ready = [...baked].map(([mesh, poses]) => ({ mesh, poses: poses.map(p => new THREE.InstancedBufferAttribute(p, 16)) }))
	return { ...sample, step: n => ready.forEach(({ mesh, poses }) => (mesh.instanceMatrix = poses[n % STRIDES])) }
}

/** La stessa scena, con i comandi registrati una volta sola. */
const replayed = (build: () => Sample) => () => {
	const sample = build()
	recorded(sample.scene, false)
	return sample
}

function people(): Sample {
	const scene = lit()
	const cast = new Cast(plain())
	const floor = new THREE.Mesh(new THREE.PlaneGeometry(90, 90).rotateX(-Math.PI / 2), new THREE.MeshPhongMaterial({ color: 0xb8a26a }))
	floor.receiveShadow = true
	scene.add(cast.group, floor)
	const goods = ['grain', 'cane', 'food', 'wood', 'ration', 'water'] as const
	const crowd = Array.from({ length: 200 }, (_, i) => {
		const march = new March()
		return { look: lookOf(i), march, pose: { x: ((i % 20) - 9.5) * 2.2, y: 0, z: (Math.floor(i / 20) - 4.5) * 3, heading: hash(i, 1) * 6, march, gesture: null, beat: 0, load: i % 3 ? null : loadOf(goods[i % goods.length]) } as Pose }
	})
	return {
		scene, camera: view(34).camera,
		step() {
			cast.begin()
			for (const { look, march, pose } of crowd) {
				march.step(1.2 / 60, 1 / 60, look.size)
				drawPerson(cast, look, pose)
			}
			cast.end()
		},
	}
}

function fleet(): Sample {
	const scene = lit()
	const { solid } = plain()
	const ships = Array.from({ length: 40 }, (_, i) => {
		const mesh = new THREE.Mesh(shipGeometry({ category: 'flagship', level: 1 + (i % 10), owner: i % 2 ? 'enemy' : 'player', faction: null } as unknown as Ship), solid)
		mesh.position.set(((i % 8) - 3.5) * 13, 0, (Math.floor(i / 8) - 2) * 22)
		mesh.castShadow = mesh.receiveShadow = true
		scene.add(mesh)
		return mesh
	})
	return { scene, camera: view(80).camera, step: n => ships.forEach((ship, i) => ship.rotation.set(Math.sin(n * 0.03 + i) * 0.05, i, Math.cos(n * 0.03 + i) * 0.05)) }
}

/** Tanti oggetti piccoli, ognuno per conto suo: qui pesa soprattutto il processore, che li comanda uno per uno. */
function crates(): Sample {
	const scene = lit()
	const buoys = new Buoys([{ id: 1, owner: 'player', dock: { x: 0, z: 0 }, dockHeading: 0 } as never], [], new THREE.MeshBasicMaterial(), new THREE.MeshBasicMaterial())
	const shapes = [new THREE.BoxGeometry(1, 1, 1), new THREE.CylinderGeometry(0.5, 0.5, 1.2, 12), new THREE.IcosahedronGeometry(0.6, 1), buoys['lamp'].geometry]
	const skins = [0xa77a4a, 0x7a5a46, 0x8a8d92, 0xffc94a].map(color => new THREE.MeshPhongMaterial({ color }))
	const all = Array.from({ length: 1500 }, (_, i) => {
		const mesh = new THREE.Mesh(shapes[i % shapes.length], skins[(i * 7) % skins.length])
		mesh.position.set(((i % 50) - 24.5) * 1.6, 0.6, (Math.floor(i / 50) - 14.5) * 1.8)
		mesh.castShadow = mesh.receiveShadow = true
		scene.add(mesh)
		return mesh
	})
	return { scene, camera: view(60).camera, step: n => all.forEach((mesh, i) => (mesh.rotation.y = n * 0.02 + i)) }
}

type Plane = Node<'vec2'>
const OCTAVES = 6
/** Un mare calcolato punto per punto, che pesa solo sulla scheda video. La stessa formula nelle due lingue. */
function sea(engine: Engine): Sample {
	const scene = new THREE.Scene()
	const shape = new THREE.PlaneGeometry(2, 2)
	const wide = innerWidth / innerHeight
	let move: (time: number) => void
	let material: THREE.Material
	if (engine.name === 'WebGL') {
		const shader = new THREE.ShaderMaterial({
			uniforms: { time: { value: 0 }, wide: { value: wide } }, depthTest: false,
			vertexShader: 'varying vec2 at; void main() { at = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
			fragmentShader: `
varying vec2 at; uniform float time; uniform float wide;
float rough(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
float noise(vec2 p) {
	vec2 i = floor(p); vec2 f = fract(p); f = f * f * (3.0 - 2.0 * f);
	return mix(mix(rough(i), rough(i + vec2(1.0, 0.0)), f.x), mix(rough(i + vec2(0.0, 1.0)), rough(i + vec2(1.0)), f.x), f.y);
}
float swell(vec2 p) {
	float sum = 0.0; float k = 0.5;
	for (int i = 0; i < ${OCTAVES}; i++) { sum += noise(p + time * (0.2 + k)) * k; p = p * 2.03 + 7.1; k *= 0.5; }
	return sum;
}
void main() {
	vec2 p = at * vec2(wide, 1.0) * 9.0;
	float here = swell(p);
	vec3 slope = normalize(vec3(here - swell(p + vec2(0.02, 0.0)), 0.05, here - swell(p + vec2(0.0, 0.02))));
	float glint = pow(max(dot(slope, normalize(vec3(0.4, 0.8, 0.5))), 0.0), 24.0);
	gl_FragColor = vec4(mix(vec3(0.02, 0.12, 0.2), vec3(0.1, 0.42, 0.5), here) + glint * 0.35 + smoothstep(0.62, 0.72, here) * 0.4, 1.0);
}`,
		})
		material = shader
		move = time => (shader.uniforms.time.value = time)
	} else {
		const time = uniform(0)
		const node = new NodeMaterial()
		const rough = Fn(([p]: [Plane]) => fract(sin(dot(p, vec2(12.9898, 78.233))).mul(43758.5453)))
		const noise = Fn(([p]: [Plane]) => {
			const i = floor(p).toVar()
			const f = fract(p).toVar()
			f.assign(f.mul(f).mul(vec2(3).sub(f.mul(2))))
			return mix(mix(rough(i), rough(i.add(vec2(1, 0))), f.x), mix(rough(i.add(vec2(0, 1))), rough(i.add(vec2(1, 1))), f.x), f.y)
		})
		const swell = Fn(([start]: [Plane]) => {
			const p = vec2(start).toVar()
			const sum = float(0).toVar()
			for (let i = 0, k = 0.5; i < OCTAVES; i++, k *= 0.5) {
				sum.addAssign(noise(p.add(time.mul(0.2 + k))).mul(k))
				p.assign(p.mul(2.03).add(7.1))
			}
			return sum
		})
		node.vertexNode = vec4(positionGeometry.xy, 0, 1)
		node.fragmentNode = Fn(() => {
			const p = uv().mul(vec2(wide, 1)).mul(9).toVar()
			const here = swell(p).toVar()
			const slope = normalize(vec3(here.sub(swell(p.add(vec2(0.02, 0)))), 0.05, here.sub(swell(p.add(vec2(0, 0.02))))))
			const glint = max(dot(slope, normalize(vec3(0.4, 0.8, 0.5))), 0).pow(24)
			return vec4(mix(vec3(0.02, 0.12, 0.2), vec3(0.1, 0.42, 0.5), here).add(glint.mul(0.35)).add(smoothstep(0.62, 0.72, here).mul(0.4)), 1)
		})()
		node.depthTest = false
		material = node
		move = t => (time.value = t)
	}
	const mesh = new THREE.Mesh(shape, material)
	mesh.frustumCulled = false
	scene.add(mesh)
	return { scene, camera: view(40).camera, step: n => move(n / 60) }
}

const DROPS = 30_000
const [HIGH, WIDE] = [14, 36]
/** Gocce che salgono e ricadono: `share` da 0 a 1 è il loro posto nel giro. */
const seedOf = (i: number) => [hash(i, 1), hash(i, 2), hash(i, 3)] as const

/** Come si fa oggi: il processore sposta le gocce una per una e le manda alla scheda video. */
function drops(): Sample {
	const scene = new THREE.Scene()
	const mesh = new THREE.InstancedMesh(new THREE.OctahedronGeometry(0.09), new THREE.MeshBasicMaterial({ color: 0xe8f6ff }), DROPS)
	mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage)
	mesh.frustumCulled = false
	scene.add(mesh)
	const seeds = Array.from({ length: DROPS }, (_, i) => seedOf(i))
	const matrix = new THREE.Matrix4()
	return {
		scene, camera: view(40).camera,
		step(n) {
			seeds.forEach(([a, b, c], i) => {
				const t = (n * 0.008 + a) % 1
				const far = Math.sqrt(b) * WIDE * t
				mesh.setMatrixAt(i, matrix.makeTranslation(Math.cos(c * Math.PI * 2) * far, HIGH * 4 * t * (1 - t), Math.sin(c * Math.PI * 2) * far))
			})
			mesh.instanceMatrix.needsUpdate = true
		},
	}
}

/** Le stesse gocce con WebGL: ognuna ha partenza e verso, e la scheda video calcola dov'è mentre la disegna. Non può ricordare dov'era. */
function thrownDrops(): Sample {
	const scene = new THREE.Scene()
	const shape = new THREE.OctahedronGeometry(0.09)
	const geometry = new THREE.InstancedBufferGeometry()
	geometry.setAttribute('position', shape.getAttribute('position'))
	geometry.setAttribute('seed', new THREE.InstancedBufferAttribute(new Float32Array(Array.from({ length: DROPS }, (_, i) => seedOf(i)).flat()), 3))
	geometry.instanceCount = DROPS
	const material = new THREE.ShaderMaterial({
		uniforms: { now: { value: 0 }, color: { value: new THREE.Color(0xe8f6ff) } },
		vertexShader: `
attribute vec3 seed; uniform float now;
void main() {
	float t = fract(now * 0.008 + seed.x);
	float far = sqrt(seed.y) * ${WIDE}.0 * t;
	float turn = seed.z * ${Math.PI * 2};
	vec3 at = position + vec3(cos(turn) * far, ${HIGH * 4}.0 * t * (1.0 - t), sin(turn) * far);
	gl_Position = projectionMatrix * modelViewMatrix * vec4(at, 1.0);
}`,
		fragmentShader: 'uniform vec3 color; void main() { gl_FragColor = vec4(color, 1.0);\n#include <colorspace_fragment>\n}',
	})
	const mesh = new THREE.Mesh(geometry, material)
	mesh.frustumCulled = false
	scene.add(mesh)
	return { scene, camera: view(40).camera, step: n => (material.uniforms.now.value = n) }
}

/** Le stesse gocce, ma la scheda video le sposta con un calcolo a parte, e sa dove sono: con WebGL non si può. */
function computedDrops(): Sample {
	const scene = new THREE.Scene()
	const seeds = instancedArray(new Float32Array(Array.from({ length: DROPS }, (_, i) => [...seedOf(i), 0]).flat()), 'vec4')
	const spots = instancedArray(DROPS, 'vec4')
	const now = uniform(0)
	const move = Fn(() => {
		const seed = seeds.element(instanceIndex)
		const t = fract(now.mul(0.008).add(seed.x)).toVar()
		const far = seed.y.sqrt().mul(WIDE).mul(t)
		const turn = seed.z.mul(Math.PI * 2)
		spots.element(instanceIndex).assign(vec4(cos(turn).mul(far), t.mul(float(1).sub(t)).mul(HIGH * 4), sin(turn).mul(far), 0))
	})().compute(DROPS)
	const material = new MeshBasicNodeMaterial({ color: 0xe8f6ff })
	material.positionNode = positionGeometry.add(spots.element(instanceIndex).xyz)
	const mesh = new THREE.InstancedMesh(new THREE.OctahedronGeometry(0.09), material, DROPS)
	const still = new THREE.Matrix4()
	for (let i = 0; i < DROPS; i++) mesh.setMatrixAt(i, still)
	mesh.frustumCulled = false
	scene.add(mesh)
	return {
		scene, camera: view(40).camera,
		step(n, engine) {
			now.value = n
			engine.compute!(move)
		},
	}
}

/** L’isola già costruita, per le prove. */
export const landed = () => ready!

let land: Ground | null = null

/**
 * L'isola con tutto dentro: mille persone che si vanno incontro, navi che smuovono il mare, una fontana di gocce, e la
 * telecamera che gira attorno. Di notte anche fuochi e lampade, ognuna con le sue ombre. Ogni motore la fa come gli conviene di più.
 */
const alive = (night: boolean): Trial['build'] => engine => {
	Object.assign(lod, { slack: 0, shade: 0 })
	const { terrain, shapes } = ready!
	const { x, z } = terrain.quarters[0].at(6, 0)
	land ??= groundOf(terrain, shapes.map(s => s.geometry), x, z)
	const rounds = basins(land)
	const scene = lit(x, z)
	if (night) {
		scene.sun.color.set(0x8fa8ff)
		scene.sun.intensity = 0.55
		for (const thing of scene.children) if (thing instanceof THREE.HemisphereLight) thing.intensity = 0.28
	}
	const { camera } = view(50, x, z)
	const card = engine.name === 'WebGPU'
	const ships = rounds.map((_, i) => shipGeometry({ category: 'flagship', level: 3 + i, owner: i % 2 ? 'enemy' : 'player', faction: null } as unknown as Ship))
	let before: ((engine: Engine) => void) | null = null
	let [living, throng]: [ReturnType<typeof livingByHand> | ReturnType<typeof livingByCard> | null, ReturnType<typeof throngByHand> | null] = [null, null]
	let hull: THREE.Material
	if (card) {
		const own = livingByCard(land, rounds, night)
		living = own
		const skin = (side: THREE.Side) => {
			const material = new MeshPhongNodeMaterial({ side, shadowSide: side, shininess: 34, specular: 0x6f7f86 })
			const color = attribute('color', 'vec3') as Node<'vec3'>
			material.colorNode = color
			own.light(material, color)
			return material
		}
		const [soil, solid] = [skin(THREE.FrontSide), skin(THREE.DoubleSide)]
		hull = solid
		before = culledByCard(scene, camera, scene.sun, shapes.map(({ ground, geometry, clusters }) => ({ geometry, clusters, material: ground ? soil : solid })))
		throng = throngByCard(land, plain(), own.light, uniformArray(Array.from({ length: GOALS }, () => new THREE.Vector4()), 'vec4'))
	} else {
		const own = livingByHand(land, rounds, night)
		living = own
		const { ground: soil, solid } = plain()
		own.light(soil)
		own.light(solid)
		hull = solid
		for (const { ground, geometry, clusters } of shapes) {
			const mesh = culledMesh(geometry, ground ? soil : solid, clusters)
			mesh.castShadow = mesh.receiveShadow = true
			scene.add(mesh)
		}
		throng = throngByHand(land, plain(), own.light)
	}
	const fleet = ships.map(geometry => {
		const mesh = new THREE.Mesh(geometry, hull)
		mesh.scale.setScalar(0.75)
		mesh.castShadow = mesh.receiveShadow = true
		return mesh
	})
	const fountain = card ? computedDrops() : thrownDrops()
	const jet = fountain.scene.children[0]
	jet.position.set(x, 2, z)
	jet.scale.setScalar(0.5)
	scene.add(living.group, throng.group, jet, ...fleet)
	// Il sole di WebGPU guarda solo il suo livello: chi fa ombra deve starci.
	if (card) scene.traverse(thing => thing.layers.mask === 1 && (thing as THREE.Mesh).isMesh && thing.layers.enable(1))
	const { boats } = living
	return {
		scene, camera,
		step(n, engine) {
			const turn = Math.PI / 4 + n * 0.004
			camera.position.set(x + Math.cos(turn) * 141, 141, z + Math.sin(turn) * 141)
			camera.lookAt(x, 0, z)
			before?.(engine)
			throng.step(n, engine)
			living.step(n, engine, throng)
			fountain.step(n, engine)
			fleet.forEach((ship, i) => {
				ship.position.set(boats[i].x, Math.sin(n * 0.03 + i) * 0.08, boats[i].z)
				ship.rotation.set(Math.sin(n * 0.025 + i) * 0.03, boats[i].heading, Math.cos(n * 0.03 + i) * 0.04)
			})
		},
	}
}

export const TRIALS: Trial[] = [
	{ name: 'Porto da vicino', why: 'case, erba e alberi con le ombre, come si vede giocando', build: island(46), deep: { WebGL: island(46, 'clusters'), WebGPU: island(46, 'card') } },
	{ name: 'Isola intera', why: 'tutta l’isola più grande a dettagli pieni, con le ombre', build: island(150), deep: { WebGL: island(150, 'clusters'), WebGPU: island(150, 'card') } },
	{ name: 'Campi coltivati', why: 'novemila piante, un terzo inquadrate, con le ombre', build: fields('plain'), deep: { WebGPU: fields('card') } },
	{ name: '200 persone', why: 'corpi e carichi che si muovono, con le ombre', build: people, deep: { WebGL: posed, WebGPU: posed } },
	{ name: '40 navi', why: 'modelli grandi, ognuno per conto suo', build: fleet, deep: { WebGPU: replayed(fleet) } },
	{ name: '1500 oggetti separati', why: 'pesa comandarli uno per uno', build: crates, deep: { WebGPU: replayed(crates) } },
	{ name: 'Mare a tutto schermo', why: 'pesa solo il calcolo dei punti', build: sea },
	{ name: '30 mila gocce', why: 'le muove il processore; a fondo, la scheda video da partenza e velocità', build: drops, deep: { WebGL: thrownDrops, WebGPU: computedDrops } },
	{ name: 'Folla sull’isola', why: 'mille persone si vanno incontro e si scansano, con navi, onde, gocce e telecamera che gira', build: alive(false), best: true },
	{ name: 'Isola di notte', why: 'come sopra, più 24 fuochi e oltre cento lampade che fanno ombra', build: alive(true), best: true },
]
