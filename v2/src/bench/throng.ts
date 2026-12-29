import * as THREE from 'three'
import { atomicAdd, atomicLoad, atomicStore, attribute, faceDirection, float, floor, Fn, If, instancedArray, instanceIndex, int, length, Loop, max, min, mix, normalGeometry, positionGeometry, select, storage, transformNormalToView, uint, uniformArray, vec2, vec3, vec4 } from 'three/tsl'
import { MeshPhongNodeMaterial, StorageBufferAttribute, type Node } from 'three/webgpu'
import { Cast, drawPerson, loadOf, lookOf, type Pose } from '../render/figures'
import { March } from '../render/gait'
import { lod } from '../render/lod'
import type { IslandMaterials } from '../render/islandSkin'
import { hash } from '../render/voxel'
import type { Engine } from './engines'
import { GOALS, WALK, type Ground } from './ground'

/**
 * Una folla che si va incontro sull'isola. Ognuno segue la strada più corta verso la sua meta, attorno a case e alberi,
 * e si sposta per non entrare negli altri. Le stesse regole per i due motori: con WebGL le segue il processore,
 * con WebGPU la scheda video, che poi disegna senza che i dati passino dal processore.
 */

export const CROWD = 1000
/** Persone diverse tra loro. */
const LOOKS = 4
/** Pose di un passo intero. */
const POSES = 32
/** Giri di calcolo delle strade a ogni fotogramma: le mete si spostano, quindi non finiscono mai. */
const SWEEPS = 6
/** Quanti stanno in una casella: gli altri non li si vede. */
const SEATS = 6
const FAR = 1e5
const [SPEED, STEP] = [1.25, 1 / 60]
/** Distanza a cui ci si comincia a scansare, e quella sotto cui ci si toccherebbe. */
const [WARY, TOUCH] = [1.05, 0.62]
/** Metri fatti in un giro di passo. */
const PACE = 1.125
const ROUND: [number, number, number][] = [[1, 0, 1], [-1, 0, 1], [0, 1, 1], [0, -1, 1], [1, 1, Math.SQRT2], [1, -1, Math.SQRT2], [-1, 1, Math.SQRT2], [-1, -1, Math.SQRT2]]

interface Model {
	/** Tutti i pezzi in una geometria sola: `part` dice a quale pezzo appartiene ogni punto. */
	geometry: THREE.BufferGeometry
	parts: number
	/** Posa dopo posa, una matrice per ogni pezzo. */
	poses: Float32Array
}

let models: Model[] | null = null
/** Persone vere del gioco, con le pose del passo già calcolate. */
function people(materials: IslandMaterials): Model[] {
	if (models) return models
	const cast = new Cast(materials)
	// Da questa distanza bastano i modelli semplici: il gioco fa lo stesso.
	const before = { ...lod }
	Object.assign(lod, { grain: 1, slack: 0.2 })
	models = Array.from({ length: LOOKS }, (_, i) => {
		const look = lookOf(i * 7 + 2)
		const march = new March()
		const pose = { x: 0, y: 0, z: 0, heading: 0, march, gesture: null, beat: 0, load: i === 1 ? loadOf('grain') : null } as Pose
		for (let n = 0; n < 60; n++) march.step(SPEED / 60, STEP, look.size)
		const meshes: THREE.InstancedMesh[] = []
		const frames = Array.from({ length: POSES }, () => {
			march.step((PACE * look.size) / POSES, (PACE * look.size) / POSES / SPEED, look.size)
			cast.begin()
			drawPerson(cast, look, pose)
			cast.end()
			meshes.length = 0
			cast.group.traverse(thing => thing instanceof THREE.InstancedMesh && thing.count && thing.instanceColor && meshes.push(thing))
			return meshes.flatMap(m => Array.from(m.instanceMatrix.array.slice(0, m.count * 16)))
		})
		const [position, normal, color, part, index]: number[][] = [[], [], [], [], []]
		let parts = 0
		for (const mesh of meshes) {
			const { geometry } = mesh
			const pass = [null, null, null, geometry] as unknown as [never, never, never, THREE.BufferGeometry, never, never]
			mesh.updateMatrixWorld()
			mesh.onBeforeRender(...pass)
			const { start, count } = geometry.drawRange
			const chosen = geometry.getIndex()!.array.slice(start, start + count)
			mesh.onAfterRender(...pass)
			const [at, out, paint] = ['position', 'normal', 'color'].map(name => geometry.getAttribute(name))
			for (let k = 0; k < mesh.count; k++, parts++) {
				const known = new Map<number, number>()
				for (const v of chosen) {
					let mine = known.get(v)
					if (mine === undefined) {
						known.set(v, (mine = part.length))
						position.push(at.getX(v), at.getY(v), at.getZ(v))
						normal.push(out.getX(v), out.getY(v), out.getZ(v))
						for (let c = 0; c < 3; c++) color.push(paint.getComponent(v, c) * mesh.instanceColor!.array[k * 3 + c])
						part.push(parts)
					}
					index.push(mine)
				}
			}
		}
		const geometry = new THREE.BufferGeometry()
		geometry.setAttribute('position', new THREE.Float32BufferAttribute(position, 3))
		geometry.setAttribute('normal', new THREE.Float32BufferAttribute(normal, 3))
		geometry.setAttribute('color', new THREE.Float32BufferAttribute(color, 3))
		geometry.setAttribute('part', new THREE.Float32BufferAttribute(part, 1))
		geometry.setIndex(index)
		return { geometry, parts, poses: new Float32Array(frames.flat()) }
	})
	Object.assign(lod, before)
	return models
}

/** Dove parte ognuno: x, y, z, a che punto è il passo. E poi: verso, meta. */
function start({ x, z, floor, open }: Ground) {
	const [spots, ways] = [new Float32Array(CROWD * 4), new Float32Array(CROWD * 4)]
	for (let i = 0; i < CROWD; i++) {
		const k = open[Math.floor(hash(i, 5) * open.length)]
		spots.set([x - WALK / 2 + (k % WALK) + 0.2 + hash(i, 6) * 0.6, floor[k], z - WALK / 2 + Math.floor(k / WALK) + 0.2 + hash(i, 7) * 0.6, hash(i, 8)], i * 4)
		ways.set([hash(i, 9) - 0.5, hash(i, 10) - 0.5, i % GOALS, 0], i * 4)
	}
	return { spots, ways }
}

/** Le mete girano piano attorno al loro posto, così le strade vanno rifatte di continuo. */
const drift = (goals: Ground['goals'], n: number, into: THREE.Vector4[]) => goals.forEach(([i, j], g) => into[g].set(i + Math.sin(n * 0.01 + g) * 2, j + Math.cos(n * 0.013 + g) * 2, 0, 0))

export interface Throng {
	group: THREE.Group
	/** Dove sono tutti. Solo se li muove il processore. */
	spots?: Float32Array
	/** Dove sono tutti, nella memoria della scheda video. */
	seats?: { element(i: unknown): unknown }
	step(n: number, engine: Engine): void
}

/** `dress` completa il materiale delle persone, per esempio con la luce delle lampade. */
export function throngByHand(ground: Ground, materials: IslandMaterials, dress: (material: THREE.Material) => void): Throng {
	const { x: cx, z: cz, shut, floor: heights, goals } = ground
	const { spots, ways } = start(ground)
	const count = WALK * WALK
	const far = new Float32Array(GOALS * count).fill(FAR)
	const aims = goals.map(() => new THREE.Vector4())
	const [used, seated] = [new Uint8Array(count), new Uint16Array(count * SEATS)]
	const old = new Float32Array(CROWD * 4)
	const [left, near] = [cx - WALK / 2, cz - WALK / 2]
	const cell = (x: number, z: number) => Math.floor(z - near) * WALK + Math.floor(x - left)

	/** Ogni casella impara dalle vicine quanto manca alla meta. Metà dei giri si fanno al contrario, così la notizia corre. */
	const sweep = (g: number, back: boolean) => {
		const base = g * count
		for (let n = 0; n < count; n++) {
			const k = back ? count - 1 - n : n
			if (shut[k]) continue
			let best = Math.hypot((k % WALK) - aims[g].x, Math.floor(k / WALK) - aims[g].y) < 1.6 ? 0 : FAR
			for (const [a, b, long] of ROUND) best = Math.min(best, far[base + k + a + b * WALK] + long)
			far[base + k] = best
		}
	}
	const move = (i: number) => {
		const at = i * 4
		let [x, z] = [old[at], old[at + 2]]
		const here = cell(x, z)
		const goal = ways[at + 2]
		const base = goal * count
		let [dx, dz, px, pz, hx, hz] = [0, 0, 0, 0, 0, 0]
		for (const [a, b, long] of ROUND) {
			const down = Math.max(0, far[base + here] - far[base + here + a + b * WALK]) / long
			dx += (a / long) * down
			dz += (b / long) * down
		}
		for (let b = -1; b <= 1; b++)
			for (let a = -1; a <= 1; a++) {
				const there = here + a + b * WALK
				for (let s = 0; s < Math.min(SEATS, used[there]); s++) {
					const j = seated[there * SEATS + s]
					if (j === i) continue
					const [ax, az] = [x - old[j * 4], z - old[j * 4 + 2]]
					const gap = Math.max(0.001, Math.sqrt(ax * ax + az * az))
					if (gap >= WARY) continue
					const close = 1 - gap / WARY
					// Ci si scansa di lato, tenendo la destra: di fronte nessuno si blocca.
					px += ((ax - az * 0.7) / gap) * close
					pz += ((az + ax * 0.7) / gap) * close
					const over = Math.max(0, TOUCH - gap) * 0.5
					hx += (ax / gap) * over
					hz += (az / gap) * over
				}
			}
		const long = Math.max(0.001, Math.sqrt(dx * dx + dz * dz))
		let [vx, vz] = [(dx / long) * SPEED + px * 3, (dz / long) * SPEED + pz * 3]
		const fast = Math.max(1, Math.sqrt(vx * vx + vz * vz) / 1.6)
		vx = ways[at] + (vx / fast - ways[at]) * 0.15
		vz = ways[at + 1] + (vz / fast - ways[at + 1]) * 0.15
		const [nx, nz] = [x + vx * STEP + hx, z + vz * STEP + hz]
		if (!shut[cell(nx, nz)]) [x, z] = [nx, nz]
		else if (!shut[cell(nx, z)]) x = nx
		else if (!shut[cell(x, nz)]) z = nz
		spots[at] = x
		spots[at + 2] = z
		spots[at + 1] += (heights[cell(x, z)] - spots[at + 1]) * 0.15
		spots[at + 3] = (spots[at + 3] + (Math.sqrt(vx * vx + vz * vz) * STEP) / PACE) % 1
		ways[at] = vx
		ways[at + 1] = vz
		if (Math.hypot(x - left - 0.5 - aims[goal].x, z - near - 0.5 - aims[goal].y) < 4) ways[at + 2] = goal % 2 ? goal - 1 : goal + 1
	}

	const group = new THREE.Group()
	const loose = [new THREE.InstancedBufferAttribute(new Float32Array(CROWD * 4), 4), new THREE.InstancedBufferAttribute(new Float32Array(CROWD * 4), 4)]
	const each = CROWD / LOOKS
	const sets = people(materials).map(({ geometry, parts, poses }) => {
		const own = new THREE.InstancedBufferGeometry()
		for (const [name, values] of Object.entries(geometry.attributes)) own.setAttribute(name, values.clone())
		own.setIndex(geometry.getIndex()!.clone())
		own.instanceCount = each
		const [who, way] = loose.map(() => new THREE.InstancedBufferAttribute(new Float32Array(each * 4), 4).setUsage(THREE.DynamicDrawUsage))
		own.setAttribute('who', who)
		own.setAttribute('way', way)
		const poster = new THREE.DataTexture(poses, parts * 4, POSES, THREE.RGBAFormat, THREE.FloatType)
		poster.needsUpdate = true
		const pose = (material: THREE.Material) => {
			const before = material.onBeforeCompile
			material.onBeforeCompile = (shader, renderer) => {
				before.call(material, shader, renderer)
				shader.uniforms.poster = { value: poster }
				shader.vertexShader = shader.vertexShader
					.replace('#include <common>', `#include <common>
attribute float part; attribute vec4 who; attribute vec4 way; uniform sampler2D poster;
mat4 stance() {
	int row = int(who.w * ${POSES}.0) % ${POSES}; int c = int(part + 0.5) * 4;
	return mat4(texelFetch(poster, ivec2(c, row), 0), texelFetch(poster, ivec2(c + 1, row), 0), texelFetch(poster, ivec2(c + 2, row), 0), texelFetch(poster, ivec2(c + 3, row), 0));
}
vec3 turned(vec3 v) { vec2 d = way.xy / max(0.001, length(way.xy)); return vec3(v.x * d.y + v.z * d.x, v.y, v.z * d.y - v.x * d.x); }`)
					.replace('#include <beginnormal_vertex>', 'vec3 objectNormal = turned(mat3(stance()) * normal);')
					.replace('#include <begin_vertex>', 'vec3 transformed = turned((stance() * vec4(position, 1.0)).xyz) + who.xyz;')
			}
			material.customProgramCacheKey = () => `folla ${before !== THREE.Material.prototype.onBeforeCompile}`
			return material
		}
		const skin = new THREE.MeshPhongMaterial({ vertexColors: true, side: THREE.DoubleSide, shadowSide: THREE.DoubleSide, shininess: 34, specular: 0x6f7f86 })
		dress(skin)
		const mesh = new THREE.Mesh(own, pose(skin))
		mesh.customDepthMaterial = pose(new THREE.MeshDepthMaterial({ side: THREE.DoubleSide }))
		mesh.frustumCulled = false
		mesh.castShadow = mesh.receiveShadow = true
		group.add(mesh)
		return { who, way }
	})
	const roads = (n: number) => {
		for (let k = 0; k < SWEEPS / 2; k++) for (let g = 0; g < GOALS; g++) sweep(g, (n + k) % 2 === 0)
	}
	drift(goals, 0, aims)
	for (let n = 0; n < 30; n++) roads(n)
	return {
		group, spots,
		step(n) {
			drift(goals, n, aims)
			roads(n)
			used.fill(0)
			old.set(spots)
			for (let i = 0; i < CROWD; i++) {
				const k = cell(old[i * 4], old[i * 4 + 2])
				if (used[k] < SEATS) seated[k * SEATS + used[k]++] = i
			}
			for (let i = 0; i < CROWD; i++) move(i)
			sets.forEach(({ who, way }, look) => {
				who.array.set(spots.subarray(look * each * 4, (look + 1) * each * 4))
				way.array.set(ways.subarray(look * each * 4, (look + 1) * each * 4))
				who.needsUpdate = way.needsUpdate = true
			})
		},
	}
}

type Vec4 = Node<'vec4'>
type Num = Node<'float'>
type Int = Node<'int'>

/** La stessa folla, con le stesse regole, ma strade, urti e passi li calcola la scheda video. */
export function throngByCard(ground: Ground, materials: IslandMaterials, dress: (material: MeshPhongNodeMaterial, color: Node<'vec3'>) => void, aims: ReturnType<typeof uniformArray>): Throng {
	const { x: cx, z: cz, shut, floor: heights, goals } = ground
	const first = start(ground)
	const count = WALK * WALK
	const [spots, old, ways] = [instancedArray(first.spots, 'vec4'), instancedArray(first.spots.slice(), 'vec4'), instancedArray(first.ways, 'vec4')]
	// Suolo in x, chiuso in y.
	const land = instancedArray(new Float32Array(Array.from({ length: count }, (_, k) => [heights[k], shut[k]]).flat()), 'vec2')
	const far = instancedArray(new Float32Array(GOALS * count).fill(FAR), 'float')
	const used = instancedArray(count, 'uint').toAtomic()
	const seated = instancedArray(count * SEATS, 'uint')
	const [left, near] = [cx - WALK / 2, cz - WALK / 2]
	const cell = (x: Num, z: Num) => int(floor(z.sub(near))).mul(WALK).add(int(floor(x.sub(left)))) as unknown as Int
	const aim = (g: Node) => aims.element(g as Node<'int'>) as unknown as Vec4

	const road = Fn(() => {
		const all = int(instanceIndex)
		const goal = all.div(count).toVar()
		const k = all.mod(count).toVar()
		If(land.element(k).y.lessThan(0.5), () => {
			const here = vec2(float(k.mod(WALK)), float(k.div(WALK)))
			const best = select(length(here.sub(aim(goal).xy)).lessThan(1.6), float(0), float(FAR)).toVar()
			for (const [a, b, long] of ROUND) best.assign(min(best, far.element(all.add(a + b * WALK)).add(long)))
			far.element(all).assign(best)
		})
	})().compute(GOALS * count)
	const clear = Fn(() => {
		atomicStore(used.element(instanceIndex), uint(0))
	})().compute(count)
	const sit = Fn(() => {
		const me = spots.element(instanceIndex)
		old.element(instanceIndex).assign(me)
		const k = cell(me.x, me.z).toVar()
		const seat = atomicAdd(used.element(k), uint(1)).toVar()
		If(seat.lessThan(uint(SEATS)), () => {
			seated.element(k.mul(SEATS).add(int(seat))).assign(instanceIndex)
		})
	})().compute(CROWD)
	const walk = Fn(() => {
		const me = old.element(instanceIndex).toVar()
		const way = ways.element(instanceIndex).toVar()
		const here = cell(me.x, me.z).toVar()
		const goal = int(way.z).toVar()
		const mine = goal.mul(count).add(here).toVar()
		const [down, push, hard] = [vec2(0).toVar(), vec2(0).toVar(), vec2(0).toVar()]
		const level = far.element(mine).toVar()
		for (const [a, b, long] of ROUND) down.addAssign(vec2(a / long, b / long).mul(max(0, level.sub(far.element(mine.add(a + b * WALK)))).div(long)))
		for (let b = -1; b <= 1; b++)
			for (let a = -1; a <= 1; a++) {
				const there = here.add(a + b * WALK).toVar()
				const sitting = int(atomicLoad(used.element(there))).toVar()
				Loop({ start: int(0), end: select(sitting.lessThan(SEATS), sitting, int(SEATS)), type: 'int', condition: '<' }, ({ i }) => {
					const j = seated.element(there.mul(SEATS).add(i)).toVar()
					If(j.notEqual(instanceIndex), () => {
						const away = me.xz.sub(old.element(j).xz).toVar()
						const gap = max(0.001, length(away)).toVar()
						If(gap.lessThan(WARY), () => {
							push.addAssign(away.add(vec2(away.y.negate(), away.x).mul(0.7)).div(gap).mul(float(1).sub(gap.div(WARY))))
							hard.addAssign(away.div(gap).mul(max(0, float(TOUCH).sub(gap)).mul(0.5)))
						})
					})
				})
			}
		const wish = down.div(max(0.001, length(down))).mul(SPEED).add(push.mul(3)).toVar()
		const pace = mix(way.xy, wish.div(max(1, length(wish).div(1.6))), 0.15).toVar()
		const next = me.xz.add(pace.mul(STEP)).add(hard).toVar()
		const free = (x: Num, z: Num) => land.element(cell(x, z)).y.lessThan(0.5)
		const at = me.xz.toVar()
		If(free(next.x, next.y), () => {
			at.assign(next)
		}).ElseIf(free(next.x, me.z), () => {
			at.x.assign(next.x)
		}).ElseIf(free(me.x, next.y), () => {
			at.y.assign(next.y)
		})
		const there = land.element(cell(at.x, at.y)).x
		spots.element(instanceIndex).assign(vec4(at.x, mix(me.y, there, 0.15), at.y, me.w.add(length(pace).mul(STEP / PACE)).fract()))
		const arrived = length(at.sub(vec2(left + 0.5, near + 0.5)).sub(aim(goal).xy)).lessThan(4)
		const other = select(goal.mod(2).equal(1), goal.sub(1), goal.add(1))
		ways.element(instanceIndex).assign(vec4(pace, float(select(arrived, other, goal)), 0))
	})().compute(CROWD)

	const group = new THREE.Group()
	const each = CROWD / LOOKS
	people(materials).forEach(({ geometry, parts, poses }, look) => {
		const material = new MeshPhongNodeMaterial({ side: THREE.DoubleSide, shadowSide: THREE.DoubleSide, shininess: 34, specular: 0x6f7f86 })
		const i = instanceIndex.add(look * each)
		const who = spots.element(i)
		const step = ways.element(i).xy
		const side = step.div(max(0.001, length(step))).toVar()
		const row = int(who.w.mul(POSES)).mod(POSES)
		const pose = storage(new StorageBufferAttribute(poses, 16), 'mat4').element(row.mul(parts).add(int((attribute('part', 'float') as Num).add(0.5)))).toVar()
		const turned = (v: Node<'vec3'>) => vec3(v.x.mul(side.y).add(v.z.mul(side.x)), v.y, v.z.mul(side.y).sub(v.x.mul(side.x)))
		material.positionNode = turned(pose.mul(vec4(positionGeometry, 1)).xyz).add(who.xyz)
		material.normalNode = transformNormalToView(turned(pose.mul(vec4(normalGeometry, 0)).xyz)).toVarying().mul(faceDirection)
		const color = attribute('color', 'vec3') as Node<'vec3'>
		material.colorNode = color
		dress(material, color)
		const own = geometry.clone()
		const mesh = Object.assign(new THREE.Mesh(own, material), { count: each })
		mesh.frustumCulled = false
		mesh.castShadow = mesh.receiveShadow = true
		group.add(mesh)
	})
	const chain = [...Array.from({ length: SWEEPS }, () => road), clear, sit, walk]
	let fresh = true
	return {
		group, seats: spots as unknown as Throng['seats'],
		step(n, engine) {
			drift(goals, n, aims.array as THREE.Vector4[])
			if (fresh) for (let k = 0; k < 40; k++) engine.compute!(road)
			fresh = false
			engine.compute!(chain)
		},
	}
}
