import * as THREE from 'three'
import { describe, expect, it } from 'vitest'
import { GOODS } from '../sim/data'
import { fingersOf, FORE, UPPER, type Grip } from './body'
import { BONE } from './clothes'
import { Cast, drawPerson, loadOf, lookOf, SHOULDERED, type Load } from './figures'
import { March } from './gait'
import { BONES, type IslandMaterials } from './islandSkin'

/** Quanto è grosso il braccio in ogni punto, meno un dito: la pelle può sfiorare il carico, non entrarci. */
const ARM = 0.026
const plain = new THREE.MeshBasicMaterial()
const cast = new Cast({ solid: plain, shadow: plain, clothes: () => ({ solid: plain, shadow: plain }) } as unknown as IslandMaterials)

/** Mette in posa chi porta `load` e misura quanto braccia, mani e testa stanno lontane dal carico. */
function measure(load: Load, woman = false) {
	const march = new March()
	march.step(0, 1 / 60, 1)
	cast.begin()
	drawPerson(cast, { ...lookOf(1), size: 1, broad: 1, woman }, { x: 0, y: 0, z: 0, heading: 0, march, gesture: null, beat: 0, load })
	const { parts, clothes, bones } = cast as unknown as { parts: Record<string, THREE.InstancedMesh>; clothes: Record<string, THREE.InstancedMesh>; bones: Float32Array }
	const [frame, at] = [new THREE.Matrix4(), new THREE.Matrix4()]
	clothes.arms.getMatrixAt(0, frame)
	const bone = (i: number, p: THREE.Vector3) => {
		const m = bones.subarray(i * 12, i * 12 + 12)
		return p.set(m[0] * p.x + m[1] * p.y + m[2] * p.z + m[3], m[4] * p.x + m[5] * p.y + m[6] * p.z + m[7], m[8] * p.x + m[9] * p.y + m[10] * p.z + m[11]).applyMatrix4(frame)
	}
	const faces: THREE.Triangle[] = []
	for (const part of load.basket ? ['basket', load.part] : [load.part]) {
		parts[part].getMatrixAt(0, at)
		const { index, attributes: { position } } = parts[part].geometry
		const corner = (i: number) => new THREE.Vector3().fromBufferAttribute(position, index!.getX(i)).applyMatrix4(at)
		for (let i = 0; i < index!.count; i += 3) faces.push(new THREE.Triangle(corner(i), corner(i + 1), corner(i + 2)))
	}
	const near = new THREE.Vector3()
	const gap = (p: THREE.Vector3) => Math.min(...faces.map(face => face.closestPointToPoint(p, near).distanceTo(p)))
	const steps = [0, 0.15, 0.3, 0.45, 0.6, 0.75, 0.9, 1]
	return (load.hold === 'arms' || SHOULDERED[load.part]?.other ? [0, 1] : [1]).map(side => {
		const s = side ? 1 : -1
		const grip = (['open', 'rest', 'fist', 'hook', 'rim'] as Grip[]).find(name => parts[`${name}${s < 0 ? 'L' : 'R'}`].count)!
		const tips = fingersOf(s, grip).map(({ joints, r }) => gap(bone(BONE.wrist + 4 + side, new THREE.Vector3(...joints[4]))) - r)
		return {
			fore: Math.min(...steps.map(t => gap(bone(BONE.wrist + side, new THREE.Vector3(0, 0.03 + (FORE - 0.03) * t, 0))))),
			upper: Math.min(...steps.map(t => { const [x, y] = [0.62, -0.7846]; return gap(bone(BONE.arm + side, new THREE.Vector3(s * (0.198 + x * UPPER * (0.35 + t * 0.65)), 1.36 + y * UPPER * (0.35 + t * 0.65), 0))) })),
			tips, grip,
			palm: gap(bone(BONE.wrist + 4 + side, new THREE.Vector3(0, -0.07, 0))),
			bend: (() => { const [a, b, c] = [bone(BONE.wrist + side, new THREE.Vector3(0, 0.1, 0)), bone(BONE.wrist + side, new THREE.Vector3()), bone(BONE.wrist + 4 + side, new THREE.Vector3(0, -0.1, 0))]; return Math.round(new THREE.Vector3().subVectors(b, a).angleTo(new THREE.Vector3().subVectors(c, b)) * 57.3) })(),
			head: Math.min(...[1.56, 1.62, 1.68, 1.74].map(y => gap(new THREE.Vector3(0, y, 0)))),
		}
	})
}

describe('chi porta un carico', () => {
	it('ha una riga di ossa per ogni persona', () => expect(BONES).toBe(BONE.wrist + 10))
	for (const good of Object.keys(GOODS) as (keyof typeof GOODS)[]) {
		const load = loadOf(good)
		it(`${good}: nessun braccio attraversa il carico, e la mano lo tocca`, () => {
			for (const { fore, upper, palm, bend, head, tips, grip } of [...measure(load), ...measure(load, true)]) {
				if (process.env.SHOW) console.log(good.padEnd(8), load.part.padEnd(9), 'avambraccio', fore.toFixed(3), 'braccio', upper.toFixed(3), 'palmo', palm.toFixed(3), 'polso', bend, 'testa', head.toFixed(3), grip, 'dita', tips.map(t => t.toFixed(3)).join(' '))
				expect(fore, 'avambraccio').toBeGreaterThan(ARM)
				expect(upper, 'braccio').toBeGreaterThan(ARM)
				expect(palm, 'palmo').toBeLessThan(0.06)
				// Le dita lo toccano: almeno una ci posa sopra, e nessuna resta per aria.
				expect(Math.min(...tips), 'dita').toBeLessThan(0.016)
				expect(Math.max(...tips), 'dita').toBeLessThan(0.045)
				expect(bend, 'polso').toBeLessThan(75)
				if (load.hold === 'shoulder') expect(head, 'testa').toBeGreaterThan(0.115)
			}
		})
	}
})
