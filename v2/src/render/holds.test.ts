import { writeFileSync } from 'node:fs'
import * as THREE from 'three'
import { describe, expect, it } from 'vitest'
import { GOODS } from '../sim/data'
import { fingersOf, FIST, HANDLE, HANDS, HOLDS, THICK, thumbOf, type Hold } from './body'
import { Builder } from './builder'
import { forearm } from './clothes'
import { Cast, drawPerson, loadOf, lookOf, LITTER, type Gesture, RIM, type Load, type Part } from './figures'
import { HELD } from './held'
import { March } from './gait'
import { type IslandMaterials } from './islandSkin'

Builder.sealed = true
const plain = new THREE.MeshBasicMaterial()
const cast = new Cast({ solid: plain, shadow: plain, clothes: () => ({ solid: plain, shadow: plain }) } as unknown as IslandMaterials)
const { parts, clothes, bones } = cast as unknown as { parts: Record<Part, THREE.InstancedMesh>; clothes: Record<string, THREE.InstancedMesh>; bones: Float32Array }
const PALMS = Object.keys(HANDS) as Part[]

/** Le facce di un oggetto, e quanto un punto ci sta dentro: l'angolo solido di tutte le facce viste da lì è un giro intero solo dall'interno. */
class Solid {
	private readonly corners: Float64Array
	readonly box = new THREE.Box3()
	/** Solo le facce che stanno vicino alla mano, già nel suo sistema. */
	constructor(geometry: THREE.BufferGeometry, place?: THREE.Matrix4) {
		if (place) geometry = geometry.clone().applyMatrix4(place)
		const [index, position] = [geometry.index!, geometry.getAttribute('position')]
		// In fondo all'indice ci sono le versioni semplici, che si vedono solo da lontano.
		const count = Math.min(index.count, geometry.drawRange.count)
		this.corners = new Float64Array(count * 3)
		const p = new THREE.Vector3()
		for (let i = 0; i < count; i++) this.box.expandByPoint(p.fromBufferAttribute(position, index.getX(i)).toArray(this.corners, i * 3) && p)
	}
	close(far: number) {
		const c = this.corners
		return Array.from({ length: c.length / 9 }, (_, i) => c.slice(i * 9, i * 9 + 9)).filter(f => new THREE.Box3().setFromArray(f).distanceToPoint(new THREE.Vector3(0, -0.08, 0)) < far).flatMap(f => [...f])
	}
	inside({ x, y, z }: THREE.Vector3Like) {
		const c = this.corners
		let turn = 0
		for (let i = 0; i < c.length; i += 9) {
			const [ax, ay, az, bx, by, bz, dx, dy, dz] = [c[i] - x, c[i + 1] - y, c[i + 2] - z, c[i + 3] - x, c[i + 4] - y, c[i + 5] - z, c[i + 6] - x, c[i + 7] - y, c[i + 8] - z]
			const [a, b, d] = [Math.hypot(ax, ay, az), Math.hypot(bx, by, bz), Math.hypot(dx, dy, dz)]
			turn += Math.atan2(ax * (by * dz - bz * dy) + ay * (bz * dx - bx * dz) + az * (bx * dy - by * dx), a * b * d + (ax * bx + ay * by + az * bz) * d + (ax * dx + ay * dy + az * dz) * b + (bx * dx + by * dy + bz * dz) * a)
		}
		return turn / (2 * Math.PI) > 0.5
	}
	/** La distanza dalla faccia più vicina. */
	depth(p: THREE.Vector3, c = this.corners) {
		let best = Infinity
		const [face, near] = [new THREE.Triangle(), new THREE.Vector3()]
		for (let i = 0; i < c.length; i += 9) {
			face.a.fromArray(c, i); face.b.fromArray(c, i + 3); face.c.fromArray(c, i + 6)
			best = Math.min(best, face.closestPointToPoint(p, near).distanceTo(p))
		}
		return best
	}
}
/** Quanto un punto della mano è lontano dall'oggetto, negativo se è dentro: si misura una volta sola su una griglia fitta. */
class Field {
	private readonly solids: Solid[]
	private readonly near: Float64Array
	private readonly known = new Map<number, number>()
	constructor(shapes: [THREE.BufferGeometry, THREE.Matrix4][]) {
		this.solids = shapes.map(([geometry, place]) => new Solid(geometry, place))
		this.near = Float64Array.from(this.solids.flatMap(solid => solid.close(0.3)))
	}
	private node(i: number, j: number, k: number) {
		const key = (i + 512) * 1048576 + (j + 512) * 1024 + k + 512
		const known = this.known.get(key)
		if (known !== undefined) return known
		const p = new THREE.Vector3(i, j, k).multiplyScalar(STEP)
		const far = this.solids[0].depth(p, this.near)
		const value = this.solids.some(solid => solid.box.containsPoint(p) && solid.inside(p)) ? -far : far
		this.known.set(key, value)
		return value
	}
	at([x, y, z]: readonly number[]) {
		const [u, v, w] = [x / STEP, y / STEP, z / STEP]
		const [i, j, k] = [Math.floor(u), Math.floor(v), Math.floor(w)]
		const [a, b, c] = [u - i, v - j, w - k]
		let sum = 0
		for (let n = 0; n < 8; n++) sum += (n & 1 ? a : 1 - a) * (n & 2 ? b : 1 - b) * (n & 4 ? c : 1 - c) * this.node(i + (n & 1), j + ((n >> 1) & 1), k + (n >> 2))
		return sum
	}
}
const STEP = 0.003
const solids = new Map<Part, Solid>()
const solidOf = (part: Part) => solids.get(part) ?? solids.set(part, new Solid(parts[part].geometry)).get(part)!

/** Quanto mani e braccia entrano in ciò che tengono, in metri, e quanto ne sta lontano il dito più vicino. */
function sink(things: Part[]) {
	const worst: Record<string, number> = {}
	const [at, frame, p, q] = [new THREE.Matrix4(), new THREE.Matrix4(), new THREE.Vector3(), new THREE.Vector3()]
	const inner = things.filter(t => parts[t].count).map(part => { parts[part].getMatrixAt(0, at); return { part, solid: solidOf(part), back: at.clone().invert(), scale: at.getMaxScaleOnAxis() } })
	const test = (name: string) => {
		for (const { part, solid, back, scale } of inner) {
			q.copy(p).applyMatrix4(back)
			if (!solid.box.containsPoint(q) || !solid.inside(q)) continue
			const key = `${name} in ${part}`
			worst[key] = Math.max(worst[key] ?? 0, solid.depth(q) * scale)
		}
	}
	for (const hand of PALMS)
		for (let n = 0; n < parts[hand].count; n++) {
			parts[hand].getMatrixAt(n, at)
			const points = parts[hand].geometry.getAttribute('position')
			for (let i = 0; i < points.count; i++) { p.fromBufferAttribute(points, i).applyMatrix4(at); test(hand) }
		}
	clothes.arms.getMatrixAt(0, frame)
	const { position, aBone, aLoad } = clothes.arms.geometry.attributes
	for (let i = 0; i < position.count; i++) {
		p.set(0, 0, 0)
		const [x, y, z] = [position.getX(i), position.getY(i), position.getZ(i)]
		for (let k = 0; k < 4; k++) {
			const load = aLoad.getComponent(i, k)
			if (!load) continue
			const m = bones.subarray(aBone.getComponent(i, k) * 12)
			p.x += load * (m[0] * x + m[1] * y + m[2] * z + m[3])
			p.y += load * (m[4] * x + m[5] * y + m[6] * z + m[7])
			p.z += load * (m[8] * x + m[9] * y + m[10] * z + m[11])
		}
		p.applyMatrix4(frame)
		test('braccio')
	}
	return worst
}
function pose(gesture: Gesture | null, beat: number, load: Load | null, woman = false) {
	const march = new March()
	for (let i = 0; i < (load ? 40 : 1); i++) march.step(load ? 0.02 : 0, 1 / 60, 1)
	march.phase = beat % 1
	cast.begin()
	drawPerson(cast, { ...lookOf(1), size: 1, broad: 1, woman, manner: 0.2 }, { x: 0, y: 0, z: 0, heading: 0, march, gesture, beat, load })
}
type Q = readonly number[]
/** La distanza più piccola tra un osso, grosso `r`, e l'oggetto. */
const gap = (field: Field, a: Q, b: Q, r: number, from = 0) => {
	let least = Infinity
	for (let i = from; i <= 5; i++) least = Math.min(least, field.at(a.map((v, n) => v + ((b[n] - v) * i) / 5)) - r)
	return least
}
/** Dove i due ossi più si avvicinano, più o meno. */
const apart = (a: Q, b: Q, c: Q, d: Q) => {
	let least = Infinity
	for (let i = 0; i <= 4; i++) for (let j = 0; j <= 4; j++) least = Math.min(least, Math.hypot(...a.map((v, n) => v + ((b[n] - v) * i) / 4 - c[n] - ((d[n] - c[n]) * j) / 4)))
	return least
}
const palmOf = (s: number) => {
	const b = new Builder()
	forearm(b, s)
	const at = b.geometry().getAttribute('position')
	return Array.from({ length: at.count }, (_, i) => [at.getX(i), at.getY(i), at.getZ(i)]).filter(([, y]) => y < 0.04)
}
/** La pelle si schiaccia di mezzo millimetro contro ciò che tocca. */
const SKIN = -0.0005
/**
 * Chiude una mano su un oggetto come farebbe una mano vera: il palmo si accosta finché tocca, poi ogni dito si piega una falange
 * alla volta e ognuna si ferma al primo contatto. Il pollice cerca la posa che aderisce di più. `under`: le dita reggono da sotto; `fist`: il pollice scavalca il manico.
 */
function close(field: Field, s: number, under: boolean, fist = false): Hold {
	let palm = palmOf(s)
	let [out, down] = [0, 0]
	/** Lo spostamento della mano, nel suo sistema: `out` verso il dorso, `down` verso le dita. */
	const moved = (p: Q) => [p[0] + s * out, p[1] - down, p[2]]
	const START = under ? [88, 2, 0] : [-14, 0, 0]
	const straight = (turns: Q): Hold => ({ out: 0, down: 0, fingers: [turns, turns, turns, turns], thumb: [0, 0, 0, 0] })
	const clear = () => Math.min(...palm.map(p => field.at(moved(p))), ...(under ? [] : fingersOf(s, straight(START)).flatMap(({ joints, r }) => [2, 3, 4].map(k => gap(field, moved(joints[k - 1]), moved(joints[k]), r)))))
	const settle = () => { for (out = 0.07; out > -0.05 && clear() > SKIN; out -= 0.001); }
	const whole = palm
	if (under) palm = palm.filter(([, y]) => y > -0.05)
	settle()
	if (under) for (down = 0.06; down > -0.06 && Math.min(...fingersOf(s, straight(START)).flatMap(({ joints, r }) => [2, 3, 4].map(k => gap(field, moved(joints[k - 1]), moved(joints[k]), r, k === 2 ? 1 : 0)))) > SKIN; down -= 0.001);
	// Una volta trovato il fondo si riaccosta tutto il palmo, fino alle nocche.
	palm = whole
	if (under) settle()
	const fingers = [0, 1, 2, 3].map(i => {
		const turns = [...START]
		const [most, pace] = [[under ? 100 : 88, 100, 62], [1, 1.15, 0.75]]
		let held = 0
		while (held < 3) {
			for (let k = held; k < 3; k++) turns[k] += pace[k]
			const { joints, r } = fingersOf(s, straight(turns))[i]
			for (let k = 2; k >= held; k--) if (gap(field, moved(joints[k + 1]), moved(joints[k + 2]), r, 1) < SKIN) {
				for (let j = held; j < 3; j++) turns[j] -= pace[j]
				held = k + 1
				break
			}
			for (let k = held; k < 3; k++) if (turns[k] >= most[k]) { turns[k] = most[k]; if (k === held) held++ }
		}
		return turns
	})
	// Un dito che non trova niente da stringere segue quello accanto.
	const loose = fingers.map(([a, b, c]) => a >= 85 && b >= 99 && c >= 61)
	for (const i of [1, 2, 3, 2, 1, 0]) if (loose[i]) { const near = [i - 1, i + 1].find(n => n >= 0 && n < 4 && !loose[n]); if (near !== undefined) { fingers[i] = [...fingers[near]]; loose[i] = false } }
	const others = fingersOf(s, { out, down, fingers, thumb: [] })
	let [best, thumb] = [Infinity, [0, 0, 0, 0]]
	for (let wide = -30; wide <= 30; wide += 10) for (let a = fist ? 32 : -10; a <= 80; a += 6) for (let b = -48; b <= 48; b += 8) for (let c = fist ? -60 : -40; c <= 40; c += 10) {
		const turns = [wide, a, b, c]
		const joints = thumbOf(s, { out, down, fingers, thumb: turns })
		const gaps = [1, 2, 3].map(k => gap(field, moved(joints[k - 1]), moved(joints[k]), THICK, k === 1 ? 3 : 0))
		if (Math.min(...gaps) < SKIN) continue
		const cost = gaps[1] + 2 * gaps[2] + 2 * Math.max(0, field.at(moved(joints[3])) - THICK) + 0.00012 * (Math.abs(wide) + 0.5 * Math.abs(a - 6) + Math.abs(b) + Math.abs(c))
		if (cost >= best) continue
		if (others.some(({ joints: q, r }) => [2, 3, 4].some(k => [2, 3].some(n => apart(q[k - 1], q[k], joints[n - 1], joints[n]) < r + THICK - 0.001)))) continue
		;[best, thumb] = [cost, turns]
	}
	const tidy = (v: number) => Math.round(v * 10) / 10
	return { out: Math.round(out * 1e4) / 1e4, down: Math.round(down * 1e4) / 1e4, fingers: fingers.map(f => f.map(tidy)), thumb }
}

/** Una pelle che preme cede di qualche millimetro: di più è una mano dentro all'oggetto. */
const GIVE = 0.004
/** Il carrello davanti a chi lo spinge, come in `townsfolk.ts`. */
const CART = new THREE.Matrix4().makeTranslation(0, 0, RIM.ahead + 0.92)
const LOADS = new Map([...(Object.keys(GOODS) as (keyof typeof GOODS)[]).map(loadOf), LITTER].map(load => [load.part, load]))
const report = (name: string, all: Record<string, number>) => { if (process.env.SHOW) console.log(name.padEnd(9), Object.entries(all).filter(([, v]) => v > 0.001).map(([k, v]) => `${k} ${(v * 1000).toFixed(0)}mm`).join(', ') || 'pulito') }
const merge = (into: Record<string, number>, more: Record<string, number>) => { for (const [k, v] of Object.entries(more)) into[k] = Math.max(into[k] ?? 0, v) }

it.runIf(process.env.FIT)('chiude le mani sugli oggetti veri', () => {
	const found: Record<string, Hold> = {}
	const [at, back] = [new THREE.Matrix4(), new THREE.Matrix4()]
	const fit = (name: string, shapes: [THREE.BufferGeometry, THREE.Matrix4][], under: boolean) => {
		if (!parts[name as Part]?.count || (process.env.FIT !== '1' && !name.startsWith(process.env.FIT!))) return
		// Si riparte da dove starebbe il polso senza correzioni.
		const s = name.endsWith('L') ? -1 : 1
		parts[name as Part].getMatrixAt(0, at)
		at.multiply(new THREE.Matrix4().makeTranslation(-s * HOLDS[name].out, HOLDS[name].down, 0))
		back.copy(at).invert()
		found[name] = close(new Field(shapes.map(([geometry, place]) => [geometry, back.clone().multiply(place)])), s, under)
	}
	for (const s of [-1, 1]) {
		const b = new Builder()
		b.tube([[-s * FIST.out, -FIST.down, -0.3], [-s * FIST.out, -FIST.down, 0.3]], () => HANDLE, 16, 4, { skin: 'plain', color: 0 })
		if (process.env.FIT === '1' || process.env.FIT === 'fist') found[s < 0 ? 'fistL' : 'fistR'] = close(new Field([[b.geometry(), new THREE.Matrix4()]]), s, false, true)
	}
	pose('push', 0, null)
	for (const s of 'LR') fit(`push${s}`, [[parts.cart.geometry, CART]], false)
	for (const [part, load] of LOADS) {
		if (load.basket && part !== 'fruit') continue
		pose(null, 0, load)
		const held: Part = load.basket ? 'basket' : part
		const place = new THREE.Matrix4()
		parts[held].getMatrixAt(0, place)
		for (const s of 'LR') fit(`${held}${s}`, [[parts[held].geometry, place]], load.hold === 'arms')
	}
	const rows = Object.entries({ ...HELD, ...found }).map(([name, { out, down, fingers, thumb }]) => `\t${name}: { out: ${out}, down: ${down}, fingers: [${fingers.map(f => `[${f.join(', ')}]`).join(', ')}], thumb: [${thumb.join(', ')}] },\n`)
	writeFileSync(new URL('./held.ts', import.meta.url), `/** Scritto da \`holds.test.ts\`: ogni dito chiuso finché tocca, sull'oggetto vero. Si rifà con \`FIT=1 npx vitest run holds\`, o con il nome di una sola presa al posto di 1. */\nexport const HELD = {\n${rows.join('')}} as const\n`)
	console.log(rows.join(''))
}, 600_000)

describe('le mani non entrano in ciò che tengono', () => {
	for (const [part, load] of LOADS)
		it(`carico: ${part}`, () => {
			const all: Record<string, number> = {}
			for (const woman of [false, true]) for (const beat of [0, 0.25, 0.5, 0.75]) { pose(null, beat, load, woman); merge(all, sink(load.basket ? ['basket', part] : [part])) }
			report(part, all)
			for (const [what, deep] of Object.entries(all)) expect(deep, what).toBeLessThan(GIVE)
		})
	const tools: [Gesture, Part[]][] = [['pick', ['pick']], ['axe', ['axe']], ['hammer', ['hammer', 'tongs']], ['scythe', ['scythe']], ['broom', ['broom']], ['ladle', ['ladle']], ['can', ['can']], ['rod', ['rod']]]
	for (const [gesture, things] of tools)
		it(`attrezzo: ${gesture}`, () => {
			const all: Record<string, number> = {}
			for (let i = 0; i < 12; i++) { pose(gesture, i / 12, null); merge(all, sink(things)) }
			report(gesture, all)
			for (const [what, deep] of Object.entries(all)) expect(deep, what).toBeLessThan(GIVE)
		})
})
