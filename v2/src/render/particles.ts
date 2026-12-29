import * as THREE from 'three'
import { FLAME, FLASH, Puffs, type Puff } from './puffs'
import { Shards } from './shards'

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
	color: number
	/** Colore finale: il fuoco diventa fumo. */
	to: number
	/** Più di 1 per ciò che brilla. */
	glow: number
	/** Secondi di attesa prima di comparire. */
	delay: number
}

/** In alta definizione i cubetti sono di più, più piccoli e durano di più. */
const QUALITY = {
	high: { most: 2600, amount: 1, size: 0.8, life: 1.15 },
	low: { most: 700, amount: 0.4, size: 1.15, life: 0.8 },
}
const MAX = QUALITY.high.most
const SOOT = [0x2b2826, 0x3a3634, 0x54504d]
const WOOD = [0x8a5230, 0xc08f58, 0x5e3620, 0xd8b380, 0x3b2216]
const ACID = [0xc8f04a, 0x8fd128, 0x5a9a1a]
const pick = (colors: number[]) => colors[Math.floor(Math.random() * colors.length)]

/** Numeri per ogni cubetto: partenza e nascita, velocità e peso, aria e misura e crescita e durata, colore, colore finale. */
const STRIDE = 18

const VERTEX_HEAD = `
attribute vec4 aFrom;
attribute vec4 aVel;
attribute vec4 aShape;
attribute vec3 aTint;
attribute vec3 aEnd;
uniform float uTime;
varying vec3 vTint;
`

/** Tutto il volo si ricava dall'età: il processore scrive un cubetto quando nasce e poi non lo tocca più. */
const VERTEX_BODY = `
	float t = uTime - aFrom.w;
	// La durata è negativa per ciò che sta schiacciato sull'acqua.
	float life = abs(aShape.w);
	float age = t / life;
	float k = aShape.x;
	// Con l'aria che frena, la caduta tende a una velocità costante.
	float glide = k > 0.0 ? (1.0 - exp(-k * t)) / k : t;
	float fall = k > 0.0 ? (t - glide) / k : 0.5 * t * t;
	vec3 at = aFrom.xyz + aVel.xyz * glide;
	at.y -= aVel.w * fall;
	float size = t < 0.0 || age >= 1.0 ? 0.0 : aShape.y * (1.0 + aShape.z * age) * min(1.0, (1.0 - age) * 2.2);
	vTint = mix(aTint, aEnd, clamp(age, 0.0, 1.0));
	vec3 transformed = at + position * vec3(size, aShape.w < 0.0 ? min(size, 0.08) : size, size);
`

/** Fumo, schiuma, schegge e fiammate: cubetti in un'unica chiamata di disegno. */
export class Particles {
	readonly mesh: THREE.Mesh
	private readonly geometry = new THREE.InstancedBufferGeometry()
	private readonly data = new THREE.InstancedInterleavedBuffer(new Float32Array(MAX * STRIDE), STRIDE)
	private readonly time = { value: 0 }
	private readonly color = new THREE.Color()
	/** Quando svanisce ogni cubetto: il posto di chi è svanito si riusa, così si disegnano solo i vivi. */
	private readonly ends = new Float64Array(MAX)
	/** Prima di qui i posti sono tutti presi. */
	private free = 0
	/** A chi tocca lasciare il posto quando sono troppi. */
	private oldest = 0
	private quality = QUALITY.high
	private readonly puffs = new Puffs()
	private readonly shards = new Shards()
	/** Ciò che va messo nella scena. */
	readonly meshes: THREE.Object3D[]

	constructor() {
		const box = new THREE.BoxGeometry(1, 1, 1)
		this.geometry.setAttribute('position', box.getAttribute('position'))
		this.geometry.setAttribute('normal', box.getAttribute('normal'))
		this.geometry.setIndex(box.getIndex())
		this.data.setUsage(THREE.DynamicDrawUsage)
		for (const [name, size, offset] of [['aFrom', 4, 0], ['aVel', 4, 4], ['aShape', 4, 8], ['aTint', 3, 12], ['aEnd', 3, 15]] as const)
			this.geometry.setAttribute(name, new THREE.InterleavedBufferAttribute(this.data, size, offset))
		this.geometry.instanceCount = 0
		const material = new THREE.MeshLambertMaterial({ name: 'cubetti' })
		material.onBeforeCompile = shader => {
			shader.uniforms.uTime = this.time
			shader.vertexShader = VERTEX_HEAD + shader.vertexShader.replace('#include <begin_vertex>', VERTEX_BODY)
			shader.fragmentShader = `varying vec3 vTint;\n${shader.fragmentShader.replace('#include <color_fragment>', 'diffuseColor.rgb *= vTint;')}`
		}
		this.mesh = new THREE.Mesh(this.geometry, material)
		this.mesh.frustumCulled = false
		this.mesh.visible = false
		this.meshes = [this.mesh, this.shards.mesh, ...this.puffs.meshes]
	}

	setRich(on: boolean) {
		this.quality = on ? QUALITY.high : QUALITY.low
	}

	/** Un posto libero, il primo che c'è. Se sono troppi se ne va uno dei più vecchi. */
	private place() {
		const { most } = this.quality
		while (this.free < most && this.ends[this.free] > this.time.value) this.free++
		if (this.free < most) return this.free++
		return (this.oldest = (this.oldest + 1) % most)
	}

	add({ x, y, z, vx = 0, vy = 0, vz = 0, gravity = 0, drag = 0, size = 0.3, grow = 0, flat = false, life = 1, color, to = color, glow = 1, delay = 0 }: Partial<Particle> & { x: number; y: number; z: number; color: number }) {
		const i = this.place()
		const born = this.time.value + delay
		const { array } = this.data
		const start = i * STRIDE
		array.set([x, y, z, born, vx, vy, vz, gravity, drag, size, grow, flat ? -life : life], start)
		this.color.setHex(color).multiplyScalar(glow).toArray(array, start + 12)
		this.color.setHex(to).multiplyScalar(glow).toArray(array, start + 15)
		this.geometry.instanceCount = Math.max(this.geometry.instanceCount, i + 1)
		this.ends[i] = born + life
		this.send(start)
	}

	/** Alla scheda video va solo il tratto cambiato dall'ultimo disegno, che three.js svuota dopo averlo mandato. */
	private send(start: number) {
		const [range] = this.data.updateRanges
		if (range) {
			const end = Math.max(range.start + range.count, start + STRIDE)
			range.start = Math.min(range.start, start)
			range.count = end - range.start
		} else this.data.addUpdateRange(start, STRIDE)
		this.data.needsUpdate = true
	}

	private burst(n: number, make: (r: () => number) => Parameters<Particles['add']>[0]) {
		const r = () => Math.random() * 2 - 1
		const { amount, size, life } = this.quality
		for (let i = 0; i < Math.max(1, Math.round(n * amount)); i++) {
			const p = make(r)
			this.add({ ...p, size: (p.size ?? 0.3) * size, life: (p.life ?? 1) * life })
		}
	}

	/** Sbuffi morbidi: con pochi effetti sono meno, ma un po' più grandi. */
	private smoke(n: number, make: (r: () => number, i: number) => Puff) {
		const r = () => Math.random() * 2 - 1
		const rich = this.quality === QUALITY.high
		const count = Math.max(1, Math.round(n * (rich ? 1 : 0.5)))
		for (let i = 0; i < count; i++) {
			const puff = make(r, i / count)
			this.puffs.add(rich ? puff : { ...puff, to: puff.to * 1.15, life: puff.life * 0.75 })
		}
	}

	/** Pezzi di legno: tante schegge sottili e qualche tavola. `dx` e `dz` dicono da che parte saltano. */
	private splinters(n: number, x: number, y: number, z: number, power: number, dx = 0, dz = 0, delay = 0) {
		const r = () => Math.random() * 2 - 1
		const rich = this.quality === QUALITY.high
		for (let i = 0; i < n * (rich ? 1 : 0.45); i++) {
			const plank = i % 6 === 0
			const haste = 0.4 + Math.random() * 1.1
			this.shards.add(
				[x + r() * 0.3, y + r() * 0.25, z + r() * 0.3],
				[(dx * 4 + r() * 3.4) * haste * power, (2.2 + Math.random() * 5.5) * power ** 0.5, (dz * 4 + r() * 3.4) * haste * power],
				plank ? 0.7 + Math.random() * 0.7 : 0.2 + Math.random() * 0.4, plank ? 0.17 : 0.05 + Math.random() * 0.06,
				(plank ? 4.5 : 2.2) + Math.random() * 1.5, pick(WOOD), delay,
			)
		}
	}

	/** Una cannonata: vampata, getto di fumo che si gonfia e si ferma, scintille di polvere ancora accesa. `size` cresce con la nave, `share` cala se sparano in tanti. */
	muzzle(x: number, y: number, z: number, dx: number, dz: number, size = 1, share = 1) {
		this.puffs.add({ x: x + dx * 0.35, y, z: z + dz * 0.35, from: 1.5 * size, to: 1.9 * size, life: 0.13, color: 0xff9a3a, kind: FLASH })
		this.smoke(3 * share, (r, i) => ({ x: x + dx * (0.2 + i), y: y + r() * 0.08, z: z + dz * (0.2 + i), vx: dx * 9, vz: dz * 9, drag: 9, from: 0.35 * size, to: 0.5 * size, life: 0.16 + i * 0.05, color: 0xff8a2a, kind: FLASH }))
		// Il getto: i primi sbuffi arrivano lontano, gli ultimi restano davanti alla bocca.
		this.smoke(8 * share, (r, i) => ({
			x: x + dx * 0.25, y, z: z + dz * 0.25,
			vx: (dx * (15 - i * 11) + r() * 1.3) * size ** 0.5, vy: r() * 0.7, vz: (dz * (15 - i * 11) + r() * 1.3) * size ** 0.5,
			drag: 4.2, rise: 0.22 + Math.random() * 0.25, from: 0.22 * size, to: (0.95 + Math.random() * 0.5) * size, life: 1.7 + Math.random() * 1.5, color: pick([0xc6c0b4, 0xb4aea4, 0xa19b92]), thick: 0.78,
		}))
		this.burst(7 * share, r => ({ x: x + dx * 0.4, y, z: z + dz * 0.4, vx: dx * (8 + Math.random() * 9) + r() * 2.2, vy: r() * 1.6 + 0.8, vz: dz * (8 + Math.random() * 9) + r() * 2.2, drag: 2.5, gravity: 7, size: 0.07, life: 0.45, color: 0xffd76a, to: 0xe2501e, glow: 2.4 }))
	}

	/** Il filo di fumo che una palla si lascia dietro. */
	trail(x: number, y: number, z: number) {
		if (this.quality === QUALITY.high && Math.random() < 0.3) this.puffs.add({ x, y, z, from: 0.14, to: 0.4, life: 0.55, color: 0xcfcac2, thick: 0.34 })
	}

	/** Gocce d'acido che cadono da una palla in volo, e il vapore che lascia. */
	drip(x: number, y: number, z: number, size: number) {
		if (Math.random() < 0.75)
			this.burst(1, r => ({
				x: x + r() * size * 0.5, y: y - size * 0.3, z: z + r() * size * 0.5, vx: r() * 0.8, vy: -0.5, vz: r() * 0.8, gravity: 9, size: 0.2 * size + 0.06, life: 0.7, color: pick(ACID), glow: 1.4,
			}))
		if (Math.random() < 0.5) this.burst(1, r => ({ x, y, z, vx: r() * 0.3, vy: 0.6, vz: r() * 0.3, size: 0.3 * size, grow: 1.4, life: 0.6, color: 0xb9d98a, to: 0xdfe9cc }))
	}

	/** L'acido scoppia, schizza e continua a friggere sul legno. */
	corrode(x: number, y: number, z: number) {
		this.burst(46, r => ({ x, y, z, vx: r() * 6, vy: 2 + Math.random() * 5, vz: r() * 6, gravity: 12, size: 0.16 + Math.random() * 0.22, life: 0.9, color: pick(ACID), glow: 1.5 }))
		this.burst(16, r => ({ x: x + r() * 1.4, y: y + r() * 0.4, z: z + r() * 1.4, vy: 1.1 + Math.random(), size: 0.3, grow: 2, life: 1.3, delay: Math.random() * 1.1, color: 0xb9d98a, to: 0xe3e8d8 }))
		this.burst(14, r => ({ x: x + r() * 2.2, y: 0.08, z: z + r() * 2.2, size: 0.5, flat: true, life: 1.8, color: pick(ACID) }))
	}

	/** Schegge e acqua di un colpo dato con il corpo. `power` da 0,5 a 2. */
	slam(x: number, y: number, z: number, power: number) {
		this.burst(26 * power, r => ({
			x: x + r() * 0.6, y, z: z + r() * 0.6, vx: r() * 6, vy: 3 + Math.random() * 6 * power, vz: r() * 6, gravity: 16, size: 0.12 + Math.random() * 0.2, life: 1.1, color: pick([0x8a5230, 0xc08f58, 0x5e3620, 0xe0b985]),
		}))
		this.burst(44 * power, r => ({
			x: x + r() * 1.2, y: 0.1, z: z + r() * 1.2, vx: r() * 4.5 * power, vy: 4 + Math.random() * 6 * power, vz: r() * 4.5 * power, gravity: 14, size: 0.14 + Math.random() * 0.2, life: 1.1, color: Math.random() > 0.4 ? 0xe4f5f3 : 0x9ed6da,
		}))
		this.ripple(x, z, 26, 5 * power)
	}

	/** Un tentacolo che schiaffeggia l'acqua: una corona di schizzi, una colonna e una pioggia di goccioline. */
	crash(x: number, z: number, power: number) {
		const white = () => pick([0xffffff, 0xe4f5f3, 0xbfe6e6, 0x9ed6da])
		let i = 0
		this.burst(40 * power, r => {
			const a = (i++ * 2.399) % (Math.PI * 2)
			const out = (2.6 + Math.random() * 3.2) * power ** 0.6
			return { x: x + Math.sin(a) * 0.5, y: 0.1, z: z + Math.cos(a) * 0.5, vx: Math.sin(a) * out + r() * 0.5, vy: (3 + Math.random() * 4.5) * power ** 0.6, vz: Math.cos(a) * out + r() * 0.5, gravity: 13, size: 0.07 + Math.random() * 0.16, life: 1.2, color: white() }
		})
		this.burst(26 * power, r => ({ x: x + r() * 0.5, y: 0.1, z: z + r() * 0.5, vx: r() * 1.2, vy: (5 + Math.random() * 6) * power ** 0.5, vz: r() * 1.2, gravity: 13, size: 0.1 + Math.random() * 0.2, life: 1.4, color: white() }))
		this.burst(12 * power, r => ({ x: x + r() * 1.6, y: 0.5 + Math.random(), z: z + r() * 1.6, vx: r() * 1.2, vy: 0.8 + Math.random() * 1.2, vz: r() * 1.2, drag: 1.5, size: 0.2, grow: 1.5, life: 0.8, color: 0xd9eeee, to: 0xf2fbfa }))
	}

	/** Gocce d'acido che la bocca raccoglie nella palla che sta crescendo. `size` è quanto è già grande. */
	gather(x: number, y: number, z: number, size: number) {
		this.burst(3, r => {
			const [dx, dy, dz] = [r() * 1.5, r() * 1.2, r() * 1.5]
			// Partono da fuori e arrivano al centro proprio quando finiscono.
			return { x: x + dx, y: y + dy, z: z + dz, vx: -dx / 0.35, vy: -dy / 0.35, vz: -dz / 0.35, size: 0.1 + size * 0.1, life: 0.33, color: pick(ACID), glow: 1.6 }
		})
		if (Math.random() < 0.6) this.burst(1, r => ({ x: x + r() * size * 0.4, y: y - size * 0.7, z: z + r() * size * 0.4, vy: -0.6, gravity: 9, size: 0.13, life: 0.9, color: pick(ACID), glow: 1.4 }))
		if (Math.random() < 0.4) this.burst(1, r => ({ x, y: y + size * 0.6, z, vx: r() * 0.4, vy: 1, vz: r() * 0.4, size: 0.24, grow: 1.6, life: 0.7, color: 0xb9d98a, to: 0xdfe9cc }))
	}

	/** Scintille di una scossa. */
	zap(x: number, y: number, z: number) {
		this.burst(22, r => ({ x, y, z, vx: r() * 8, vy: 2 + r() * 5, vz: r() * 8, drag: 2, gravity: 6, size: 0.13, life: 0.45, color: pick([0xffffff, 0x9ff6ff, 0x58c8ff]), glow: 2.4 }))
	}

	/** Lo spruzzo che esce dalla bocca insieme alla palla d'acido. */
	gush(x: number, y: number, z: number, dx: number, dz: number) {
		this.burst(22, r => ({ x, y, z, vx: dx * (4 + Math.random() * 8) + r() * 1.6, vy: r() * 2, vz: dz * (4 + Math.random() * 8) + r() * 1.6, gravity: 8, drag: 1.5, size: 0.12 + Math.random() * 0.16, life: 0.7, color: pick(ACID), glow: 1.4 }))
	}

	/** Bolle che salgono dal fondo di un covo. */
	bubbles(x: number, z: number) {
		this.burst(4, r => ({
			x: x + r(), y: 0.1, z: z + r(), vy: 0.5 + Math.random() * 0.4, size: 0.24, grow: 0.7, life: 0.9, delay: Math.random() * 0.6, color: 0xd9f0ee,
		}))
	}

	/** L'acqua si apre: qualcosa di grosso emerge o si immerge. */
	upheaval(x: number, z: number) {
		for (let i = 0; i < 5; i++) {
			const a = (i / 5) * Math.PI * 2
			this.splash(x + Math.sin(a) * 3, z + Math.cos(a) * 3)
		}
		this.ripple(x, z, 40, 9)
	}

	/** Gocce o zolle che saltano dove si tocca. */
	drops(x: number, y: number, z: number, ground?: number) {
		this.burst(10, r => ({
			x, y: y + 0.1, z, vx: r() * 1.8, vy: 2.5 + Math.random() * 2, vz: r() * 1.8,
			gravity: 12, size: 0.26, life: 0.5, delay: 0.42, color: ground ?? pick([0xe4f5f3, 0x9ed6da]),
		}))
	}

	/** Una palla che cade in mare: colonna alta e stretta, corona bassa, e la nebbiolina che resta in aria. */
	splash(x: number, z: number) {
		const white = () => pick([0xffffff, 0xe4f5f3, 0xbfe6e6])
		this.burst(24, r => ({ x: x + r() * 0.15, y: 0, z: z + r() * 0.15, vx: r() * 0.7, vy: 4 + Math.random() * 6.5, vz: r() * 0.7, gravity: 14, size: 0.09 + Math.random() * 0.14, life: 1.2, color: white() }))
		this.burst(16, r => ({ x: x + r() * 0.2, y: 0, z: z + r() * 0.2, vx: r() * 3, vy: 1.8 + Math.random() * 2.4, vz: r() * 3, gravity: 13, size: 0.06 + Math.random() * 0.1, life: 0.7, color: white() }))
		this.smoke(4, (r, i) => ({ x: x + r() * 0.15, y: 0.4 + i * 1.6, z: z + r() * 0.15, vy: 3.4 - i, drag: 3.5, from: 0.28, to: 0.85, life: 0.75 + Math.random() * 0.35, color: 0xeaf7f7, thick: 0.6 }))
	}

	/** Tre anelli di scintille d'oro che salgono attorno a una nave, poi una pioggia dall'alto. */
	celebrate(x: number, z: number, length: number) {
		const gold = [0xffd75e, 0xfff1b8, 0xf2a93b]
		for (let ring = 0; ring < 3; ring++) {
			let i = 0
			this.burst(36, () => {
				const angle = (i++ / (36 * this.quality.amount)) * Math.PI * 2 + ring * 0.3
				const sin = Math.sin(angle)
				const cos = Math.cos(angle)
				return {
					x: x + sin * length * 0.6, y: 0.4, z: z + cos * length * 0.6,
					vx: cos * 5 + sin * 2, vy: 7 + ring * 2, vz: -sin * 5 + cos * 2,
					drag: 0.8, gravity: 4, size: 0.34, life: 1.7, delay: ring * 0.22, color: pick(gold), glow: 1.8,
				}
			})
		}
		this.burst(60, r => ({
			x: x + r() * length * 0.9, y: 12 + r() * 3, z: z + r() * length * 0.9, vx: r(), vy: -1, vz: r(),
			gravity: 3, drag: 0.6, size: 0.26, life: 2, delay: 0.7 + Math.random() * 0.8, color: pick(gold), glow: 1.6,
		}))
	}

	/** Anello di schiuma che si allarga sull'acqua. */
	private ripple(x: number, z: number, n: number, speed: number) {
		const start = Math.random()
		let i = 0
		this.burst(n, () => {
			const angle = ((start + i++) / (n * this.quality.amount)) * Math.PI * 2
			return {
				x, y: 0.06, z, vx: Math.sin(angle) * speed, vz: Math.cos(angle) * speed,
				drag: 1.6, size: 0.32, flat: true, life: 0.9, color: 0xd9f0ee,
			}
		})
	}

	/** Palla di fuoco che diventa fumo nero. `power` 1 per una polveriera piccola, di più per una grande. */
	private blast(x: number, y: number, z: number, power: number, delay = 0) {
		this.puffs.add({ x, y, z, from: 2 * power, to: 2.8 * power, life: 0.22, color: 0xffa040, kind: FLASH, delay })
		this.smoke(7 * power, r => ({ x: x + r() * 0.5, y: y - 0.3, z: z + r() * 0.5, vx: r() * 3 * power, vy: 1.5 + Math.random() * 2, vz: r() * 3 * power, drag: 4, from: 0.6 * power, to: 1.0 * power, life: 0.5 + Math.random() * 0.35, kind: FLAME, delay }))
		this.smoke(9 * power, r => ({ x: x + r() * 0.5, y: y + 0.3, z: z + r() * 0.5, vx: r() * 4 * power, vy: 2 + Math.random() * 2.5, vz: r() * 4 * power, drag: 2.6, rise: 0.8, from: 0.4 * power, to: (1.4 + Math.random() * 0.8) * power, life: 2 + Math.random() * 1.6, color: pick(SOOT), thick: 0.85, delay: delay + 0.06 }))
		this.burst(10 * power, r => ({ x, y, z, vx: r() * 8, vy: 4 + Math.random() * 7, vz: r() * 8, gravity: 13, size: 0.08, life: 0.8 + Math.random() * 0.4, color: 0xffd76a, to: 0xe2501e, glow: 2.4, delay }))
	}

	/** Una palla che sfonda lo scafo: legno che salta verso `dx`, `dz`, polvere e un lampo breve. */
	impact(x: number, y: number, z: number, dx = 0, dz = 0, share = 1) {
		this.puffs.add({ x: x + dx * 0.3, y, z: z + dz * 0.3, from: 0.9, to: 1.2, life: 0.11, color: 0xffb060, kind: FLASH })
		this.splinters(20 * share, x, y, z, 1, dx, dz)
		this.smoke(6 * share, r => ({ x: x + dx * 0.2, y, z: z + dz * 0.2, vx: dx * 3.5 + r() * 2, vy: 0.8 + r(), vz: dz * 3.5 + r() * 2, drag: 4, rise: 0.4, from: 0.2, to: 0.7 + Math.random() * 0.4, life: 0.9 + Math.random() * 0.8, color: pick([0x8d7a66, 0xa8957e, 0x5d534a]), thick: 0.75 }))
		this.burst(6 * share, r => ({ x, y, z, vx: dx * 5 + r() * 4, vy: 2 + Math.random() * 4, vz: dz * 5 + r() * 4, gravity: 13, size: 0.06, life: 0.6, color: 0xffd76a, to: 0xe2501e, glow: 2.2 }))
	}

	/** Una nave che affonda: scoppi in fila lungo lo scafo, tavole ovunque, poi l'onda d'urto. */
	wreck(x: number, z: number, dx: number, dz: number, length: number) {
		for (let i = 0; i < 5; i++) {
			const along = (Math.random() - 0.5) * length * 0.8
			const [px, py, pz] = [x + dx * along, 1.2 + Math.random(), z + dz * along]
			this.blast(px, py, pz, i === 0 ? 1.9 : 1.1, i * 0.28)
			this.splinters(i === 0 ? 34 : 18, px, py, pz, 1.3, 0, 0, i * 0.28)
		}
		this.ripple(x, z, 40, 9)
	}

	/** Le fiamme di un punto che brucia. Va chiamata di continuo; `vx` e `vz` sono la corsa della nave, che le porta con sé. */
	flames(x: number, y: number, z: number, size: number, vx = 0, vz = 0) {
		const r = () => Math.random() * 2 - 1
		this.puffs.add({ x: x + r() * 0.35 * size, y: y + Math.random() * 0.15, z: z + r() * 0.35 * size, vx: vx + 0.25, vz: vz + 0.15, rise: 0.7, from: (0.5 + Math.random() * 0.45) * size, to: 0.4 * size, life: 0.5 + Math.random() * 0.35, kind: FLAME })
		if (Math.random() < 0.14) this.burst(1, () => ({ x, y: y + 0.6 * size, z, vx: vx + r() * 0.7, vy: 1.8 + Math.random() * 1.6, vz: vz + r() * 0.7, size: 0.055, life: 1.1, color: 0xffc94a, to: 0xe2501e, glow: 2.4 }))
	}

	/** Il fumo di una nave colpita: grigio e sottile se è solo danneggiata, nero e denso se brucia. */
	smoulder(x: number, y: number, z: number, size: number, black: boolean) {
		const r = () => Math.random() * 2 - 1
		this.puffs.add({ x: x + r() * 0.3, y, z: z + r() * 0.3, vx: r() * 0.3, vy: 0.6, vz: r() * 0.3, drag: 1, rise: black ? 1.5 : 1, from: 0.3 * size, to: (black ? 1.5 : 0.9) * size, life: (black ? 3 : 2.2) + Math.random(), color: black ? pick(SOOT) : 0x8f8a84, thick: black ? 0.72 : 0.36 })
	}

	/** Il fumo di un camino: esce denso, sale e si allarga portato dal vento. */
	chimney(x: number, y: number, z: number, size: number, color: number, thick = 0.5) {
		this.smoke(1, r => ({ x: x + r() * 0.12 * size, y, z: z + r() * 0.12 * size, vx: r() * 0.12, vy: 0.7, vz: r() * 0.12, drag: 0.9, rise: 0.75 + Math.random() * 0.25, from: 0.22 * size, to: (0.95 + Math.random() * 0.5) * size, life: 3.6 + Math.random() * 1.6, color, thick }))
	}

	/** Gocce di metallo fuso che schizzano e si spengono. */
	sparks(x: number, y: number, z: number) {
		this.burst(3, r => ({ x: x + r() * 0.2, y, z: z + r() * 0.2, vx: r() * 1.6, vy: 1.4 + Math.random() * 2.2, vz: r() * 1.6, gravity: 8, size: 0.05 + Math.random() * 0.04, life: 0.55, color: 0xffe08a, to: 0xe2501e, glow: 2.4 }))
	}

	/** Spruzzi alzati dalla prua. `dx` e `dz` puntano verso l'esterno. */
	spray(x: number, z: number, dx: number, dz: number, force = 1) {
		this.burst(Math.round(2 + force * 3), r => {
			const haste = 0.7 + Math.random() * 0.7
			return {
				x: x + r() * 0.3, y: 0.25, z: z + r() * 0.3, vx: (dx * 2.2 * force + r() * 0.7) * haste, vy: (1.3 + Math.random() * 1.7) * force ** 0.6, vz: (dz * 2.2 * force + r() * 0.7) * haste,
				gravity: 9, size: 0.06 + Math.random() * 0.1, life: 0.45 + force * 0.12, color: 0xe4f5f3,
			}
		})
	}

	update(dt: number) {
		this.puffs.update(dt)
		this.shards.update(dt)
		this.time.value += dt
		this.free = 0
		let count = this.geometry.instanceCount
		while (count > 0 && this.ends[count - 1] <= this.time.value) count--
		this.geometry.instanceCount = count
		this.mesh.visible = count > 0
	}
}
