import * as THREE from 'three'
import { GLOW_ORDER } from './night'

/** Quante luci si vedono insieme, al massimo. */
const MAX = 480
/** Quante ombre. Ogni luce ne fa una per ogni cosa che ha vicino: due lampade, due ombre. */
const MOST_SHADES = 700
/** La luce è sempre sfumata: basta un'immagine piccola, un punto ogni tre. */
const SHRINK = 3
/** Verso chi guarda: la camera del gioco non gira mai. */
const VIEWER = new THREE.Vector3(1, 1, 1).normalize()

/** Una luce accesa. Rischiara il piano su cui cade, a quota `floor`, e ciò che ha attorno. */
export interface Lamp {
	x: number
	y: number
	z: number
	floor: number
	reach: number
	color: THREE.Color
	/** Da 0 a 1. */
	power: number
	/** Da dove parte la luce, se cade più in là: una finestra. Senza, da `x` e `z`. */
	from?: { x: number; z: number }
	/** Non fa ombre: è il chiarore di un fascio che passa. */
	vague?: boolean
}

/** Ciò che ferma la luce: una persona, un tronco, una casa. */
export interface Blocker {
	x: number
	z: number
	floor: number
	/** Mezza larghezza e altezza. */
	r: number
	high: number
}

export const LAMPLIGHT = new THREE.Color().setRGB(1, 0.6, 0.25, THREE.LinearSRGBColorSpace)

/** Un gruppo di vetri accesi vicini, che da lontano sono una luce sola. */
export interface Source {
	at: THREE.Vector3
	/** Da che parte guarda, lunghezza zero se fa luce tutto attorno. */
	out: THREE.Vector3
	area: number
}

const known = new WeakMap<THREE.BufferGeometry, Source[]>()

/** Trova le luci in un modello fatto solo di vetri: finestre dello stesso muro insieme, lanterne da sole. */
export function sourcesOf(geometry: THREE.BufferGeometry): Source[] {
	const before = known.get(geometry)
	if (before) return before
	const at = geometry.getAttribute('position')
	const { index } = geometry
	const corner = (i: number, p: THREE.Vector3) => p.fromBufferAttribute(at, index ? index.getX(i) : i)
	const [a, b, c] = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()]
	const found: { sum: THREE.Vector3; at: THREE.Vector3; normal: THREE.Vector3; area: number }[] = []
	for (let i = 0; i < (index?.count ?? at.count); i += 3) {
		corner(i, a)
		corner(i + 1, b)
		corner(i + 2, c)
		const middle = new THREE.Vector3().add(a).add(b).add(c).divideScalar(3)
		const normal = b.sub(a).cross(c.sub(a))
		const area = normal.length() / 2
		if (area < 1e-6) continue
		const near = found.find(o => {
			const d = o.at.distanceTo(middle)
			return d < 0.7 || (d < 2.4 && o.normal.dot(normal) > 0.8 * o.normal.length() * normal.length())
		})
		const group = near ?? { sum: new THREE.Vector3(), at: new THREE.Vector3(), normal: new THREE.Vector3(), area: 0 }
		if (!near) found.push(group)
		group.area += area
		group.sum.addScaledVector(middle, area)
		group.at.copy(group.sum).divideScalar(group.area)
		group.normal.add(normal)
	}
	const sources = found.map(({ at, normal, area }) => {
		const flat = normal.length() / 2 / area
		return { at, area, out: flat > 0.6 ? normal.normalize() : new THREE.Vector3() }
	})
	known.set(geometry, sources)
	return sources
}

/** Quanto conta una luce per chi guarda: quelle dietro ai muri non devono schiarire il tetto. */
const seen = (out: THREE.Vector3) => (out.lengthSq() ? Math.max(0, Math.min(1, 0.25 + out.dot(VIEWER) * 2)) : 1)

/**
 * Tutte le luci della notte. Si disegnano in un'immagine piccola, che il velo della notte
 * legge per sapere dove scurire di meno: così schiariscono acqua, terra, case e scafi
 * senza che nessun materiale ne sappia niente, e cento luci costano quasi come una.
 */
export class Lights {
	/** Un velo di luce calda nell'aria e sull'acqua attorno a ogni lampada, che si disegna sopra la notte. */
	readonly haze: THREE.Mesh
	readonly map: THREE.WebGLRenderTarget
	private readonly scene = new THREE.Scene()
	private readonly places = new THREE.InstancedBufferAttribute(new Float32Array(MAX * 4), 4)
	private readonly colors = new THREE.InstancedBufferAttribute(new Float32Array(MAX * 4), 4)
	/** Dal centro della luce a terra alla lampada: l'alone nell'aria sta attorno al vetro, non dove cade la luce. */
	private readonly backs = new THREE.InstancedBufferAttribute(new Float32Array(MAX * 2), 2)
	private readonly geometry = new THREE.InstancedBufferGeometry()
	private readonly size = new THREE.Vector2()
	private readonly clear = new THREE.Color()
	private readonly spot = new THREE.Vector3()
	private readonly outward = new THREE.Vector3()
	private count = 0
	private readonly shades = new THREE.InstancedBufferGeometry()
	private readonly casts = ['aPool', 'aBase', 'aTint'].map(() => new THREE.InstancedBufferAttribute(new Float32Array(MOST_SHADES * 4), 4))
	private readonly lamps: Lamp[] = []
	private readonly blockers: Blocker[] = []

	constructor() {
		this.map = new THREE.WebGLRenderTarget(1, 1, { depthBuffer: false, generateMipmaps: false })
		const { geometry } = this
		// Due quadrati per luce: uno steso a terra, l'altro girato verso chi guarda.
		const corners = [[-1, -1], [1, -1], [1, 1], [-1, 1]]
		geometry.setAttribute('position', new THREE.Float32BufferAttribute([0, 1].flatMap(kind => corners.flatMap(([x, y]) => [x, y, kind])), 3))
		geometry.setIndex([0, 1, 2, 0, 2, 3, 4, 5, 6, 4, 6, 7])
		geometry.setAttribute('aPlace', this.places)
		geometry.setAttribute('aColor', this.colors)
		geometry.setAttribute('aBack', this.backs)
		for (const attribute of [this.places, this.colors, this.backs]) attribute.setUsage(THREE.DynamicDrawUsage)
		// `aPlace.w` è il raggio, `aColor.w` quanto la lampada sta sopra il terreno.
		const material = (name: string, air: boolean) =>
			new THREE.ShaderMaterial({
				name,
				vertexShader: `
				attribute vec4 aPlace, aColor;
				attribute vec2 aBack;
				varying vec2 vAt;
				varying vec3 vColor;
				void main() {
					vAt = position.xy;
					vColor = aColor.rgb * (position.z > 0.5 ? ${air ? '0.20 : 0.13' : '0.55 : 1.0'});
					vec4 at = viewMatrix * vec4(aPlace.xyz + vec3(aBack.x, 0.0, aBack.y), 1.0);
					if (position.z > 0.5) at.xy += position.xy * aPlace.w * ${air ? '0.36' : '0.5'};
					else at = viewMatrix * vec4(aPlace.x + position.x * aPlace.w, aPlace.y - aColor.w, aPlace.z - position.y * aPlace.w, 1.0);
					gl_Position = projectionMatrix * at;
					// Una luce sotto o sopra i limiti della camera si vede lo stesso.
					gl_Position.z = 0.0;
				}`,
				fragmentShader: `
				varying vec2 vAt;
				varying vec3 vColor;
				void main() {
					float fall = max(0.0, 1.0 - dot(vAt, vAt));
					gl_FragColor = vec4(vColor * fall * fall, 1.0);
				}`,
				blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor,
				transparent: true, depthTest: false, depthWrite: false, side: THREE.DoubleSide,
			})
		const pools = new THREE.Mesh(geometry, material('luci', false))
		this.haze = new THREE.Mesh(geometry, material('aloni', true))
		this.haze.renderOrder = GLOW_ORDER + 1
		pools.frustumCulled = this.haze.frustumCulled = false
		this.scene.add(pools, this.shadesMesh())
	}

	/**
	 * Le ombre della notte: strisce stese a terra dalla parte opposta alla lampada, che tolgono dall'immagine
	 * proprio la luce che quella lampada avrebbe portato lì. Le altre lampade restano, quindi le ombre si sommano come dal vero.
	 */
	private shadesMesh() {
		const { shades, casts } = this
		shades.setAttribute('position', new THREE.Float32BufferAttribute([-1, 0, 0, 1, 0, 0, 1, 1, 0, -1, 1, 0], 3))
		shades.setIndex([0, 1, 2, 0, 2, 3])
		;['aPool', 'aBase', 'aTint'].forEach((name, i) => shades.setAttribute(name, casts[i].setUsage(THREE.DynamicDrawUsage)))
		const mesh = new THREE.Mesh(shades, new THREE.ShaderMaterial({
			name: 'ombre delle luci',
			// `aPool`: centro e raggio della luce a terra, e quota. `aBase`: dove sta chi fa ombra e la punta dell'ombra. `aTint.w`: mezza larghezza.
			vertexShader: `
			attribute vec4 aPool, aBase, aTint;
			varying vec2 vAt, vFrom;
			varying vec3 vTint;
			void main() {
				vec2 along = aBase.zw - aBase.xy;
				vec2 aside = normalize(vec2(-along.y, along.x));
				// Si allarga allontanandosi, e verso la testa si stringe di nuovo.
				float wide = aTint.w * (1.0 + 0.75 * position.y);
				vec2 at = aBase.xy + along * position.y + aside * position.x * wide * 1.35;
				vAt = position.xy;
				vFrom = (at - aPool.xy) / aPool.z;
				vTint = aTint.rgb;
				gl_Position = projectionMatrix * viewMatrix * vec4(at.x, aPool.w, at.y, 1.0);
				gl_Position.z = 0.0;
			}`,
			fragmentShader: `
			varying vec2 vAt, vFrom;
			varying vec3 vTint;
			void main() {
				float fall = max(0.0, 1.0 - dot(vFrom, vFrom));
				float blur = 0.18 + 0.4 * vAt.y;
				float half_ = 0.86 - 0.3 * smoothstep(0.62, 0.95, vAt.y);
				float dark = (1.0 - smoothstep(half_ - blur, half_ + 0.14, abs(vAt.x))) * (1.0 - smoothstep(0.78, 1.0, vAt.y));
				gl_FragColor = vec4(vTint * fall * fall * dark * (1.0 - 0.35 * vAt.y), 0.0);
			}`,
			blending: THREE.CustomBlending, blendEquation: THREE.ReverseSubtractEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor,
			transparent: true, depthTest: false, depthWrite: false, side: THREE.DoubleSide,
		}))
		mesh.frustumCulled = false
		mesh.renderOrder = 1
		return mesh
	}

	/** Mette in conto qualcosa che ferma la luce. */
	block(blocker: Blocker) {
		this.blockers.push(blocker)
	}

	private castShades() {
		const [pools, bases, tints] = this.casts
		let n = 0
		for (const { x, y, z, floor, reach, color, power, from = { x, z } } of this.lamps) {
			const up = y - floor
			for (const { x: bx, z: bz, r, high, floor: under } of this.blockers) {
				const [dx, dz] = [bx - from.x, bz - from.z]
				const far = Math.hypot(dx, dz)
				// Una lampada appesa a un muro non è fermata dal suo muro.
				if (far > reach * 1.3 || far < r + 0.25 || Math.abs(under - floor) > 2 || n >= MOST_SHADES) continue
				// Se la luce sta più in alto l'ombra finisce; se sta più in basso esce dal chiarore.
				const long = Math.min(reach * 1.6 - far, up > high + 0.1 ? (high * far) / (up - high) : 99)
				if (long < 0.3) continue
				const [sx, sz] = [dx / far, dz / far]
				pools.setXYZW(n, x, z, reach, under)
				bases.setXYZW(n, bx, bz, bx + sx * long, bz + sz * long)
				tints.setXYZW(n++, color.r * power, color.g * power, color.b * power, r)
			}
		}
		this.shades.instanceCount = n
		for (const attribute of this.casts) {
			attribute.clearUpdateRanges()
			attribute.addUpdateRange(0, n * 4)
			attribute.needsUpdate = true
		}
	}

	begin() {
		this.count = this.lamps.length = this.blockers.length = 0
	}

	add(lamp: Lamp) {
		const { x, y, z, floor, reach, color, power } = lamp
		if (power < 0.01 || this.count >= MAX) return
		if (!lamp.vague && power > 0.06) this.lamps.push(lamp)
		this.places.setXYZW(this.count, x, y, z, reach)
		this.backs.setXY(this.count, lamp.from ? (lamp.from.x - x) * 0.85 : 0, lamp.from ? (lamp.from.z - z) * 0.85 : 0)
		this.colors.setXYZW(this.count++, color.r * power, color.g * power, color.b * power, y - floor)
	}

	/** Accende i vetri di un modello che sta in `matrix`. `floor` dice a che quota c'è terra, o acqua. */
	addSources(sources: Source[], matrix: THREE.Matrix4 | null, floor: number | ((x: number, z: number) => number), power: number, time: number) {
		const { spot, outward } = this
		// Un galeone ha decine di vetri: insieme fanno più luce di uno, ma non decine di volte tanto.
		power *= Math.min(1, Math.sqrt(5 / sources.length))
		for (const [i, { at, out, area }] of sources.entries()) {
			spot.copy(at)
			outward.copy(out)
			if (matrix) {
				spot.applyMatrix4(matrix)
				if (out.lengthSq()) outward.transformDirection(matrix)
			}
			const wide = Math.sqrt(area)
			const reach = 3.4 + Math.min(6, wide * 3.2)
			// La luce esce dalla finestra e cade un po' più in là.
			const [x, z] = [spot.x + outward.x * reach * 0.3, spot.z + outward.z * reach * 0.3]
			// Una fiamma non sta mai del tutto ferma.
			const flame = 0.94 + 0.06 * Math.sin(time * 5.3 + i * 2.1 + spot.x) * Math.sin(time * 3.1 + i + spot.z)
			this.add({ x, y: spot.y, z, floor: typeof floor === 'number' ? floor : floor(x, z), reach, color: LAMPLIGHT, from: { x: spot.x, z: spot.z }, power: power * seen(outward) * flame * Math.min(0.85, 0.4 + wide * 0.35) })
		}
	}

	/** Disegna l'immagine delle luci, prima del mondo. */
	render(renderer: THREE.WebGLRenderer, camera: THREE.Camera) {
		this.geometry.instanceCount = this.count
		this.haze.visible = this.count > 0
		this.castShades()
		for (const attribute of [this.places, this.colors, this.backs]) {
			attribute.clearUpdateRanges()
			attribute.addUpdateRange(0, this.count * attribute.itemSize)
			attribute.needsUpdate = true
		}
		const { x, y } = renderer.getDrawingBufferSize(this.size)
		const [w, h] = [x, y].map(v => Math.max(1, Math.ceil(v / SHRINK)))
		if (this.map.width !== w || this.map.height !== h) this.map.setSize(w, h)
		renderer.getClearColor(this.clear)
		const alpha = renderer.getClearAlpha()
		const shadows = renderer.shadowMap.autoUpdate
		renderer.shadowMap.autoUpdate = false
		renderer.setClearColor(0x000000, 1)
		renderer.setRenderTarget(this.map)
		renderer.clear()
		if (this.count) renderer.render(this.scene, camera)
		renderer.setRenderTarget(null)
		renderer.setClearColor(this.clear, alpha)
		renderer.shadowMap.autoUpdate = shadows
	}
}
