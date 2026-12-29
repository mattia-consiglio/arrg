import * as THREE from 'three'
import { attribute, cameraProjectionMatrix, cameraViewMatrix, cos, float, floor, Fn, fract, If, instancedArray, instanceIndex, int, length, Loop, max, min, mix, normalWorld, positionGeometry, positionWorld, sin, smoothstep, uniform, uniformArray, varying, vec2, vec3, vec4 } from 'three/tsl'
import { BundleGroup, MeshPhongNodeMaterial, NodeMaterial, type Node } from 'three/webgpu'
import { hash } from '../render/voxel'
import type { Engine } from './engines'
import { FINE, TALL, WALK, type Ground } from './ground'
import { CROWD, type Throng } from './throng'

/**
 * Ciò che dà vita all'isola: il mare con le onde delle navi, il fuoco, e tante lampade che fanno ombra davvero.
 * L'ombra di una lampada si cerca camminando dal punto alla lampada sopra la mappa delle altezze: chi sta in mezzo la ferma.
 */

export const SHIPS = 6
const FIRES = 24
const LAMPS = 150
/** Ogni riquadro di mondo sa quali lampade lo raggiungono: lato in metri, e quante al massimo. */
const TILE = 4
const TILES = TALL / TILE
const MOST = 12
/** Passi fatti verso la lampada per cercare chi fa ombra. */
const PACES = 10
/** Caselle dell'acqua mossa. */
const POOL = 256
const FLAMES = 26
const DENSE = FINE / TALL

export interface Living {
	group: THREE.Group
	/** Le navi, da muovere: x, z, direzione. */
	boats: { x: number; z: number; heading: number }[]
	step(n: number, engine: Engine, throng: Throng): void
}

/** Sei tratti di mare dove una nave può girare in tondo. */
export function basins({ x, z, top }: Ground) {
	const wet = (px: number, pz: number) => {
		const [i, j] = [Math.floor((px - x + TALL / 2) * DENSE), Math.floor((pz - z + TALL / 2) * DENSE)]
		return i >= 0 && j >= 0 && i < FINE && j < FINE && top[j * FINE + i] < -0.2
	}
	const found: { x: number; z: number; r: number }[] = []
	const places = Array.from({ length: 30 * 30 }, (_, k) => ({ x: x + ((k % 30) - 14.5) * 4, z: z + (Math.floor(k / 30) - 14.5) * 4 })).sort((a, b) => Math.hypot(a.x - x, a.z - z) - Math.hypot(b.x - x, b.z - z))
	for (const r of [6, 4])
		for (const p of places) {
			if (found.length >= SHIPS) break
			if (found.some(f => Math.hypot(f.x - p.x, f.z - p.z) < f.r + r + 7)) continue
			if (Array.from({ length: 24 }, (_, k) => k).every(k => wet(p.x + Math.cos(k * 0.262) * (r + 4), p.z + Math.sin(k * 0.262) * (r + 4)))) found.push({ ...p, r })
		}
	return found
}
const sail = (rounds: ReturnType<typeof basins>, n: number, boats: Living['boats']) => rounds.forEach(({ x, z, r }, i) => {
	const turn = n * (0.045 / r) + i * 2
	boats[i] = { x: x + Math.cos(turn) * r, z: z + Math.sin(turn) * r, heading: -turn }
})

/** Dove una nave alza l'acqua, con la prua, e dove la lascia scendere, con la poppa: il centro, e quanto distano da lì. */
const pushing = ({ x, z, heading }: Living['boats'][number], into: THREE.Vector4) => into.set(x, z, Math.sin(heading) * 2.6, Math.cos(heading) * 2.6)

/** Le lampade ferme: prima i fuochi, poi quelle sui pali. */
function lampsOf({ x, z, floor, open }: Ground) {
	const list: { x: number; y: number; z: number; reach: number; color: [number, number, number] }[] = []
	for (let i = 0; i < 6000 && list.length < LAMPS - SHIPS * 2; i++) {
		const k = open[Math.floor(hash(i, 21) * open.length)]
		const p = { x: x - WALK / 2 + (k % WALK) + 0.5, z: z - WALK / 2 + Math.floor(k / WALK) + 0.5 }
		const fire = list.length < FIRES
		if (list.some(l => Math.hypot(l.x - p.x, l.z - p.z) < (fire ? 9 : 3.6))) continue
		list.push({ ...p, y: floor[k] + (fire ? 1.1 : 2.4), reach: fire ? 9.5 : 6.5, color: fire ? [2.4, 1, 0.3] : [1.35, 0.85, 0.4] })
	}
	return list
}
/** Riempie i dati delle lampade di questo istante: posto e raggio, poi colore. Le fiamme tremano, le lanterne seguono le navi. */
function kindle(lamps: ReturnType<typeof lampsOf>, boats: Living['boats'], n: number, into: Float32Array) {
	lamps.forEach(({ x, y, z, reach, color }, i) => {
		const flame = 0.88 + 0.12 * Math.sin(n * 0.21 + i * 2.1) * Math.sin(n * 0.13 + i)
		into.set([x, y, z, reach, color[0] * flame, color[1] * flame, color[2] * flame, 0], i * 8)
	})
	boats.forEach(({ x, z, heading }, i) => {
		for (const [s, side] of [-1, 1].entries()) into.set([x + Math.sin(heading) * 3.4 * side, 2.6, z + Math.cos(heading) * 3.4 * side, 9, 1.5, 0.95, 0.45, 0], (lamps.length + i * 2 + s) * 8)
	})
	return lamps.length + boats.length * 2
}
/** Le fiamme: da dove salgono, e a che punto partono. */
const flamesOf = (lamps: ReturnType<typeof lampsOf>) => new Float32Array(lamps.slice(0, FIRES).flatMap(({ x, y, z }, i) => Array.from({ length: FLAMES }, (_, k) => [x, y - 0.8, z, hash(i * FLAMES + k, 31)]).flat()))
const quad = (spots: Float32Array) => {
	const geometry = new THREE.InstancedBufferGeometry()
	const flat = new THREE.PlaneGeometry(2, 2)
	geometry.setAttribute('position', flat.getAttribute('position'))
	geometry.setIndex(flat.getIndex())
	geometry.setAttribute('spot', new THREE.InstancedBufferAttribute(spots, 4))
	geometry.instanceCount = spots.length / 4
	return geometry
}
const GLARE = { transparent: true, blending: THREE.AdditiveBlending, depthWrite: false } as const
const surface = () => new THREE.PlaneGeometry(TALL, TALL, 200, 200).rotateX(-Math.PI / 2)
/** Le onde del mare: verso, lunghezza, altezza, fretta. */
const WAVES = [[0.8, 0.6, 0.55, 0.1, 1.1], [-0.5, 0.86, 0.9, 0.06, 1.6], [0.95, -0.3, 1.7, 0.035, 2.3], [-0.8, -0.6, 2.9, 0.018, 3.1]]

/** Con WebGL. L'acqua mossa si calcola disegnando un'immagine sull'altra; lampade e persone le prepara il processore. */
export function livingByHand(ground: Ground, rounds: ReturnType<typeof basins>, night: boolean): Living & { light(material: THREE.Material): void } {
	const { x: cx, z: cz } = ground
	const lamps = night ? lampsOf(ground) : []
	const boats: Living['boats'] = []
	sail(rounds, 0, boats)
	const data = new Float32Array(LAMPS * 8)
	const map = (values: Float32Array, wide: number, high: number, format: THREE.PixelFormat) => {
		const texture = new THREE.DataTexture(values, wide, high, format, THREE.FloatType)
		texture.needsUpdate = true
		return texture
	}
	const lit = map(data, 2, LAMPS, THREE.RGBAFormat)
	const lists = new Float32Array(TILES * MOST * TILES)
	const tiled = map(lists, TILES * (MOST / 4), TILES, THREE.RGBAFormat)
	const tops = ground.top.slice()
	const roofs = map(tops, FINE, FINE, THREE.RedFormat)
	const pools = [0, 1].map(() => new THREE.WebGLRenderTarget(POOL, POOL, { type: THREE.HalfFloatType, format: THREE.RGBAFormat, depthBuffer: false }))
	const time = { value: 0 }
	const corner = { value: new THREE.Vector2(cx - TALL / 2, cz - TALL / 2) }
	const shared = { lit: { value: lit }, tiled: { value: tiled }, roofs: { value: roofs }, pool: { value: pools[0].texture }, now: time, corner }
	const roof = `uniform sampler2D roofs; uniform vec2 corner;
float roof(vec2 p) { return texelFetch(roofs, clamp(ivec2((p - corner) * ${DENSE}.0), ivec2(0), ivec2(${FINE - 1})), 0).r; }`
	/** La stessa altezza, sfumata tra le caselle: la schiuma a riva non deve fare gradini. */
	const shore = `float shore(vec2 p) {
	vec2 at = p - ${0.5 / DENSE}; vec2 f = fract((at - corner) * ${DENSE}.0); const float one = ${1 / DENSE};
	#define dry(a, b) min(roof(at + vec2(a, b)), 0.5)
	return mix(mix(dry(0.0, 0.0), dry(one, 0.0), f.x), mix(dry(0.0, one), dry(one, one), f.x), f.y);
}`
	const glow = `uniform sampler2D lit; uniform sampler2D tiled;
vec3 lampsAt(vec3 p, vec3 n) {
	vec3 sum = vec3(0.0);
	ivec2 tile = ivec2((p.xz - corner) / ${TILE}.0);
	if (tile.x < 0 || tile.y < 0 || tile.x >= ${TILES} || tile.y >= ${TILES}) return sum;
	for (int i = 0; i < ${MOST}; i++) {
		float which = texelFetch(tiled, ivec2(tile.x * ${MOST / 4} + i / 4, tile.y), 0)[i % 4];
		if (which < 0.5) break;
		vec4 a = texelFetch(lit, ivec2(0, int(which) - 1), 0);
		vec3 to = a.xyz - p;
		float d = length(to);
		if (d >= a.w) continue;
		float fall = 1.0 - d * d / (a.w * a.w);
		float power = fall * fall * max(0.0, dot(n, to / d) * 0.8 + 0.2);
		if (power < 0.01) continue;
		float clear = 1.0;
		for (int s = 0; s < ${PACES}; s++) {
			vec3 q = p + to * mix(min(0.9 / d, 0.9), 0.97, float(s) / ${PACES - 1}.0);
			clear = min(clear, 1.0 - smoothstep(0.05, 0.5, roof(q.xz) - q.y));
		}
		sum += texelFetch(lit, ivec2(1, int(which) - 1), 0).rgb * power * clear;
	}
	return sum;
}`
	const light = (material: THREE.Material) => {
		if (!night) return
		material.onBeforeCompile = shader => {
			Object.assign(shader.uniforms, shared)
			shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vWhere;').replace('#include <project_vertex>', '#include <project_vertex>\nvWhere = (modelMatrix * vec4(transformed, 1.0)).xyz;')
			shader.fragmentShader = shader.fragmentShader
				.replace('#include <common>', `#include <common>\nvarying vec3 vWhere;\n${roof}\n${glow}`)
				.replace('#include <lights_fragment_end>', '#include <lights_fragment_end>\nreflectedLight.directDiffuse += diffuseColor.rgb * lampsAt(vWhere, inverseTransformDirection(normal, viewMatrix));')
		}
		material.customProgramCacheKey = () => 'lampade'
	}

	const group = new THREE.Group()
	const water = new THREE.MeshPhongMaterial({ color: 0x1d6f86, shininess: 90, specular: 0x8fb4c0 })
	water.onBeforeCompile = shader => {
		Object.assign(shader.uniforms, shared)
		const swell = `uniform sampler2D pool; uniform float now;
float swell(vec2 p) {
	float h = texture2D(pool, (p - corner) / ${TALL}.0).r;
	${WAVES.map(([a, b, k, high, fast]) => `h += sin(dot(p, vec2(${a.toFixed(3)}, ${b.toFixed(3)})) * ${k.toFixed(3)} + now * ${fast.toFixed(3)}) * ${high.toFixed(3)};`).join('\n\t')}
	return h;
}`
		shader.vertexShader = shader.vertexShader.replace('#include <common>', `#include <common>\nvarying vec3 vWhere; uniform vec2 corner;\n${swell}`)
			.replace('#include <begin_vertex>', `vec3 transformed = position; vec2 here = (modelMatrix * vec4(position, 1.0)).xz; transformed.y += swell(here);`)
			.replace('#include <project_vertex>', '#include <project_vertex>\nvWhere = (modelMatrix * vec4(transformed, 1.0)).xyz;')
		shader.fragmentShader = shader.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vWhere;\n${roof}\n${shore}\n${glow}\n${swell}`)
			.replace('#include <color_fragment>', `#include <color_fragment>
	float high = swell(vWhere.xz);
	vec3 wavy = normalize(vec3(high - swell(vWhere.xz + vec2(0.3, 0.0)), 0.3, high - swell(vWhere.xz + vec2(0.0, 0.3))));
	float churn = abs(texture2D(pool, (vWhere.xz - corner) / ${TALL}.0).r);
	float white = max(smoothstep(0.08, 0.3, churn), smoothstep(-0.7, 0.0, shore(vWhere.xz) - high) * 0.6);
	diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.8, 0.9, 0.92), white);`)
			.replace('#include <normal_fragment_maps>', 'normal = normalize((viewMatrix * vec4(wavy, 0.0)).xyz);')
			.replace('#include <lights_fragment_end>', `#include <lights_fragment_end>\n${night ? 'reflectedLight.directDiffuse += (diffuseColor.rgb + 0.12) * lampsAt(vWhere, wavy);' : ''}`)
	}
	const sea = new THREE.Mesh(surface(), water)
	sea.position.set(cx, 0, cz)
	sea.receiveShadow = true
	group.add(sea)

	const hulls = { value: Array.from({ length: SHIPS }, () => new THREE.Vector4(1e6, 1e6, 0, 0)) }
	const ripple = new THREE.ShaderMaterial({
		uniforms: { from: { value: null as THREE.Texture | null }, hulls, roofs: { value: roofs }, corner }, depthTest: false, depthWrite: false,
		vertexShader: 'void main() { gl_Position = vec4(position.xy, 0.0, 1.0); }',
		fragmentShader: `uniform sampler2D from; uniform vec4 hulls[${SHIPS}];\n${roof}
void main() {
	ivec2 at = ivec2(gl_FragCoord.xy);
	#define near(a, b) texelFetch(from, clamp(at + ivec2(a, b), ivec2(0), ivec2(${POOL - 1})), 0).r
	vec2 mine = texelFetch(from, at, 0).rg;
	float next = (2.0 * mine.x - mine.y + 0.25 * (near(1, 0) + near(-1, 0) + near(0, 1) + near(0, -1) - 4.0 * mine.x)) * 0.994;
	vec2 p = corner + gl_FragCoord.xy * ${TALL / POOL};
	for (int i = 0; i < ${SHIPS}; i++) next += 0.05 * (smoothstep(0.3, 1.4, distance(p, hulls[i].xy - hulls[i].zw)) - smoothstep(0.3, 1.4, distance(p, hulls[i].xy + hulls[i].zw)));
	if (roof(p) > 0.0) next = 0.0;
	gl_FragColor = vec4(next, mine.x, 0.0, 1.0);
}`,
	})
	const canvas = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), ripple)
	canvas.frustumCulled = false
	const stage = new THREE.Scene().add(canvas)
	const eye = new THREE.Camera()

	if (night) {
		const fire = new THREE.Mesh(quad(flamesOf(lamps)), new THREE.ShaderMaterial({
			...GLARE, uniforms: { now: time },
			vertexShader: `attribute vec4 spot; uniform float now; varying vec2 vAt; varying float vAge;
void main() {
	float t = fract(now * 0.9 + spot.w); vAge = t; vAt = position.xy;
	vec3 p = spot.xyz + vec3(sin(spot.w * 40.0 + now * 3.0) * 0.35 * (0.3 + t), t * 1.9, cos(spot.w * 57.0 + now * 2.3) * 0.35 * (0.3 + t));
	vec4 at = viewMatrix * vec4(p, 1.0);
	at.xy += position.xy * (0.5 * (1.0 - t) + 0.08);
	gl_Position = projectionMatrix * at;
}`,
			fragmentShader: `varying vec2 vAt; varying float vAge;
void main() { float soft = max(0.0, 1.0 - dot(vAt, vAt)); gl_FragColor = vec4(mix(vec3(1.0, 0.75, 0.3), vec3(0.9, 0.15, 0.02), vAge) * soft * soft * (1.0 - vAge), 1.0); }`,
		}))
		fire.frustumCulled = false
		group.add(fire)
	}

	return {
		group, boats, light,
		step(n, engine, { spots }) {
			time.value = n / 60
			sail(rounds, n, boats)
			boats.forEach((boat, i) => pushing(boat, hulls.value[i]))
			// Le persone fermano la luce delle lampade: si aggiungono alla mappa delle altezze.
			if (night && spots) {
				tops.set(ground.top)
				for (let i = 0; i < CROWD; i++) {
					const k = Math.floor((spots[i * 4 + 2] - corner.value.y) * DENSE) * FINE + Math.floor((spots[i * 4] - corner.value.x) * DENSE)
					tops[k] = Math.max(tops[k], spots[i * 4 + 1] + 1.6)
				}
				roofs.needsUpdate = true
				const count = kindle(lamps, boats, n, data)
				lit.needsUpdate = true
				lists.fill(0)
				const used = new Uint8Array(TILES * TILES)
				for (let l = 0; l < count; l++) {
					const [x, z, reach] = [data[l * 8] - corner.value.x, data[l * 8 + 2] - corner.value.y, data[l * 8 + 3]]
					const span = (v: number) => [Math.max(0, Math.floor((v - reach) / TILE)), Math.min(TILES - 1, Math.floor((v + reach) / TILE))]
					const [[i0, i1], [j0, j1]] = [span(x), span(z)]
					for (let j = j0; j <= j1; j++)
						for (let i = i0; i <= i1; i++) {
							const near = Math.hypot(Math.max(i * TILE - x, 0, x - (i + 1) * TILE), Math.max(j * TILE - z, 0, z - (j + 1) * TILE))
							const k = j * TILES + i
							if (near < reach && used[k] < MOST) lists[k * MOST + used[k]++] = l + 1
						}
				}
				tiled.needsUpdate = true
			}
			for (let k = 0; k < 2; k++) {
				ripple.uniforms.from.value = pools[k].texture
				engine.paint!(stage, eye, pools[1 - k])
			}
		},
	}
}

type Vec2 = Node<'vec2'>
type Vec3 = Node<'vec3'>
type Vec4 = Node<'vec4'>

/** Con WebGPU. Acqua mossa, elenchi delle lampade e ombre delle persone: tutto calcolato dalla scheda video. */
export function livingByCard(ground: Ground, rounds: ReturnType<typeof basins>, night: boolean): Living & { light(material: MeshPhongNodeMaterial, color: Vec3): void } {
	const { x: cx, z: cz } = ground
	const lamps = night ? lampsOf(ground) : []
	const boats: Living['boats'] = []
	sail(rounds, 0, boats)
	const corner = vec2(cx - TALL / 2, cz - TALL / 2)
	const now = uniform(0)
	const data = new Float32Array(LAMPS * 8)
	const lit = instancedArray(data, 'vec4')
	const many = uniform(0, 'int')
	const lists = instancedArray(TILES * TILES * MOST, 'uint')
	const [still, tops] = [instancedArray(ground.top.slice(), 'float'), instancedArray(ground.top.slice(), 'float')]
	const pools = [0, 1].map(() => instancedArray(new Float32Array(POOL * POOL * 2), 'vec2'))
	const hulls = uniformArray(Array.from({ length: SHIPS }, () => new THREE.Vector4(1e6, 1e6, 0, 0)), 'vec4')

	const spotOf = (p: Vec2) => {
		const at = p.sub(corner).mul(DENSE).clamp(0, FINE - 1)
		return int(at.y).mul(FINE).add(int(at.x))
	}
	const roof = (p: Vec2) => tops.element(spotOf(p))
	const shore = Fn(([p]: [Vec2]) => {
		const at = p.sub(0.5 / DENSE).toVar()
		const f = fract(at.sub(corner).mul(DENSE)).toVar()
		const dry = (a: number, b: number) => min(roof(at.add(vec2(a / DENSE, b / DENSE))), 0.5)
		return mix(mix(dry(0, 0), dry(1, 0), f.x), mix(dry(0, 1), dry(1, 1), f.x), f.y)
	})
	const lampsAt = Fn(([p, n]: [Vec3, Vec3]) => {
		const sum = vec3(0).toVar()
		const tile = floor(p.xz.sub(corner).div(TILE)).toVar()
		If(tile.x.greaterThanEqual(0).and(tile.y.greaterThanEqual(0)).and(tile.x.lessThan(TILES)).and(tile.y.lessThan(TILES)), () => {
			const from = int(tile.y).mul(TILES).add(int(tile.x)).mul(MOST).toVar()
			Loop({ start: int(0), end: int(MOST), type: 'int', condition: '<' }, ({ i: l }) => {
				const which = int(lists.element(from.add(l))).toVar()
				If(which.greaterThan(0), () => {
					const a = lit.element(which.sub(1).mul(2)).toVar()
					const to = a.xyz.sub(p).toVar()
					const d = length(to).toVar()
					const fall = max(0, float(1).sub(d.mul(d).div(a.w.mul(a.w))))
					const power = fall.mul(fall).mul(max(0, n.dot(to.div(d)).mul(0.8).add(0.2))).toVar()
					If(power.greaterThan(0.01), () => {
						const clear = float(1).toVar()
						const near = min(float(0.9).div(d), 0.9).toVar()
						Loop({ start: int(0), end: int(PACES), type: 'int', condition: '<' }, ({ i: s }) => {
							const q = p.add(to.mul(mix(near, float(0.97), float(s).div(PACES - 1)))).toVar()
							clear.assign(min(clear, float(1).sub(smoothstep(0.05, 0.5, roof(q.xz).sub(q.y)))))
						})
						sum.addAssign(lit.element(which.sub(1).mul(2).add(1)).xyz.mul(power).mul(clear))
					})
				})
			})
		})
		return sum
	})
	const light = (material: MeshPhongNodeMaterial, color: Vec3) => {
		if (night) material.emissiveNode = color.mul(lampsAt(positionWorld, normalWorld))
	}

	const pour = Fn(() => {
		const tile = vec2(float(instanceIndex.mod(TILES)), float(instanceIndex.div(TILES))).mul(TILE).add(corner).toVar()
		const n = int(0).toVar()
		const from = int(instanceIndex).mul(MOST).toVar()
		Loop({ start: int(0), end: many, type: 'int', condition: '<' }, ({ i: l }) => {
			const a = lit.element(l.mul(2)).toVar()
			const away = max(max(tile.sub(a.xz), a.xz.sub(tile.add(TILE))), 0)
			If(length(away).lessThan(a.w).and(n.lessThan(MOST)), () => {
				lists.element(from.add(n)).assign(l.add(1).toUint())
				n.addAssign(1)
			})
		})
		Loop({ start: n, end: int(MOST), type: 'int', condition: '<' }, ({ i: e }) => {
			lists.element(from.add(e)).assign(0)
		})
	})().compute(TILES * TILES)
	const bare = Fn(() => {
		tops.element(instanceIndex).assign(still.element(instanceIndex))
	})().compute(FINE * FINE)

	const ripple = pools.map((from, k) => Fn(() => {
		const i = int(instanceIndex)
		const [x, y] = [i.mod(POOL).toVar(), i.div(POOL).toVar()]
		const near = (a: number, b: number) => from.element(int(float(y).add(b).clamp(0, POOL - 1)).mul(POOL).add(int(float(x).add(a).clamp(0, POOL - 1)))).x
		const mine = from.element(i).toVar()
		const next = mine.x.mul(2).sub(mine.y).add(near(1, 0).add(near(-1, 0)).add(near(0, 1)).add(near(0, -1)).sub(mine.x.mul(4)).mul(0.25)).mul(0.994).toVar()
		const p = corner.add(vec2(float(x), float(y)).add(0.5).mul(TALL / POOL)).toVar()
		for (let s = 0; s < SHIPS; s++) {
			const hull = hulls.element(s) as unknown as Vec4
			const push = (at: Vec2) => float(1).sub(smoothstep(0.3, 1.4, length(p.sub(at))))
			next.addAssign(push(hull.xy.add(hull.zw)).sub(push(hull.xy.sub(hull.zw))).mul(0.05))
		}
		If(still.element(spotOf(p)).greaterThan(0), () => {
			next.assign(0)
		})
		pools[1 - k].element(i).assign(vec2(next, mine.x))
	})().compute(POOL * POOL))

	const group = new THREE.Group()
	/** L'acqua mossa in un punto, sfumata tra le caselle vicine. */
	const stir = Fn(([p]: [Vec2]) => {
		const at = p.sub(corner).mul(POOL / TALL).sub(0.5).clamp(0, POOL - 1.001).toVar()
		const k = int(at.y).mul(POOL).add(int(at.x)).toVar()
		const f = fract(at).toVar()
		return mix(mix(pools[0].element(k).x, pools[0].element(k.add(1)).x, f.x), mix(pools[0].element(k.add(POOL)).x, pools[0].element(k.add(POOL + 1)).x, f.x), f.y)
	})
	const swell = Fn(([p]: [Vec2]) => WAVES.reduce((h, [a, b, k, high, fast]) => h.add(sin(p.dot(vec2(a, b)).mul(k).add(now.mul(fast))).mul(high)), stir(p) as Node<'float'>))
	const water = new MeshPhongNodeMaterial({ shininess: 90, specular: 0x8fb4c0 })
	const flat = positionGeometry.xz.add(vec2(cx, cz))
	water.positionNode = positionGeometry.add(vec3(0, swell(flat), 0))
	const where = varying(vec3(flat.x, 0, flat.y))
	const here = where.xz
	const high = swell(here).toVar()
	const wavy = vec3(high.sub(swell(here.add(vec2(0.3, 0)))), 0.3, high.sub(swell(here.add(vec2(0, 0.3))))).normalize().toVar()
	const white = max(smoothstep(0.08, 0.3, stir(here).abs()), smoothstep(-0.7, 0, shore(here).sub(high)).mul(0.6))
	const tint = new THREE.Color(0x1d6f86)
	const paint = mix(vec3(tint.r, tint.g, tint.b), vec3(0.8, 0.9, 0.92), white).toVar()
	water.colorNode = paint
	water.normalNode = cameraViewMatrix.mul(vec4(wavy, 0)).xyz.normalize()
	if (night) water.emissiveNode = paint.add(0.12).mul(lampsAt(vec3(here.x, high, here.y), wavy))
	const sea = new THREE.Mesh(surface(), water)
	sea.position.set(cx, 0, cz)
	sea.receiveShadow = true
	group.add(sea)

	if (night) {
		const material = new NodeMaterial()
		Object.assign(material, GLARE)
		const spot = attribute('spot', 'vec4') as Vec4
		const t = fract(now.mul(0.9).add(spot.w))
		const p = spot.xyz.add(vec3(sin(spot.w.mul(40).add(now.mul(3))).mul(0.35).mul(t.add(0.3)), t.mul(1.9), cos(spot.w.mul(57).add(now.mul(2.3))).mul(0.35).mul(t.add(0.3))))
		const at = cameraViewMatrix.mul(vec4(p, 1))
		material.vertexNode = cameraProjectionMatrix.mul(at.add(vec4(positionGeometry.xy.mul(float(1).sub(t).mul(0.5).add(0.08)), 0, 0)))
		const [age, across] = [varying(t), varying(positionGeometry.xy)]
		const soft = max(0, float(1).sub(across.dot(across)))
		material.fragmentNode = vec4(mix(vec3(1, 0.75, 0.3), vec3(0.9, 0.15, 0.02), age).mul(soft).mul(soft).mul(float(1).sub(age)), 1)
		const fire = new THREE.Mesh(quad(flamesOf(lamps)), material)
		fire.frustumCulled = false
		// three.js esegue i comandi registrati dopo tutto il resto: il fuoco, che è trasparente, deve venire dopo l'isola.
		const last = new BundleGroup()
		last.add(fire)
		group.add(last)
	}

	let stand: unknown = null
	return {
		group, boats, light,
		step(n, engine, { seats }) {
			now.value = n / 60
			sail(rounds, n, boats)
			boats.forEach((boat, i) => pushing(boat, hulls.array![i] as THREE.Vector4))
			if (night && seats) {
				stand ??= Fn(() => {
					const me = seats.element(instanceIndex) as Vec4
					const k = spotOf(me.xz).toVar()
					tops.element(k).assign(max(tops.element(k), me.y.add(1.6)))
				})().compute(CROWD)
				many.value = kindle(lamps, boats, n, data)
				;(lit.value as THREE.BufferAttribute).needsUpdate = true
				engine.compute!([bare, stand, pour])
			}
			engine.compute!(ripple)
		},
	}
}
