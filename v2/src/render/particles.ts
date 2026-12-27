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
const FIRE = [0xfff3b0, 0xffc94a, 0xff8a2a, 0xe2501e]
const SMOKE = [0x3a3634, 0x54504d, 0x6e6a66]
const ACID = [0xc8f04a, 0x8fd128, 0x5a9a1a]
const pick = (colors: number[]) => colors[Math.floor(Math.random() * colors.length)]

/** Fumo, schiuma, schegge e fiammate: cubetti in un'unica chiamata di disegno. */
export class Particles {
	readonly mesh: THREE.InstancedMesh
	private readonly list: Particle[] = []
	private readonly matrix = new THREE.Matrix4()
	private readonly color = new THREE.Color()
	private readonly end = new THREE.Color()
	private quality = QUALITY.high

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

	setRich(on: boolean) {
		this.quality = on ? QUALITY.high : QUALITY.low
	}

	add(p: Partial<Particle> & { x: number; y: number; z: number; color: number }) {
		if (this.list.length >= this.quality.most) this.list.shift()
		this.list.push({ vx: 0, vy: 0, vz: 0, gravity: 0, drag: 0, size: 0.3, grow: 0, flat: false, life: 1, age: 0, to: p.color, glow: 1, delay: 0, ...p })
	}

	private burst(n: number, make: (r: () => number) => Parameters<Particles['add']>[0]) {
		const r = () => Math.random() * 2 - 1
		const { amount, size, life } = this.quality
		for (let i = 0; i < Math.max(1, Math.round(n * amount)); i++) {
			const p = make(r)
			this.add({ ...p, size: (p.size ?? 0.3) * size, life: (p.life ?? 1) * life })
		}
	}

	/** Lampo e nuvola di fumo di un cannone. */
	muzzle(x: number, y: number, z: number, dx: number, dz: number) {
		this.burst(12, r => ({
			x: x + dx * 0.4, y, z: z + dz * 0.4,
			vx: dx * (6 + Math.random() * 8) + r() * 2, vy: r() * 1.6, vz: dz * (6 + Math.random() * 8) + r() * 2,
			drag: 6, size: 0.42, life: 0.2, color: pick(FIRE), to: 0xe2501e, glow: 2,
		}))
		this.burst(20, r => ({
			x: x + dx * 0.6, y, z: z + dz * 0.6,
			vx: dx * (2 + Math.random() * 6) + r(), vy: 0.5 + Math.random(), vz: dz * (2 + Math.random() * 6) + r(),
			drag: 3, size: 0.32, grow: 1.6, life: 1 + Math.random() * 0.9, color: 0xe9e6df, to: 0x9c9a97,
		}))
	}

	/** Scia di fumo di una palla in volo, solo in alta definizione. */
	trail(x: number, y: number, z: number, color = 0xd8d5cf) {
		if (this.quality === QUALITY.high) this.add({ x, y, z, size: 0.2, grow: 0.8, life: 0.35, color })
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

	/** Colonna d'acqua dove cade una palla. */
	splash(x: number, z: number) {
		this.burst(26, r => ({
			x: x + r() * 0.3, y: 0, z: z + r() * 0.3, vx: r() * 1.7, vy: 4 + Math.random() * 7, vz: r() * 1.7,
			gravity: 15, size: 0.3, life: 1, color: Math.random() > 0.4 ? 0xe4f5f3 : 0x9ed6da,
		}))
		this.ripple(x, z, 14, 3)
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

	/** Palla di fuoco che diventa fumo. `power` 1 per un colpo a segno, di più per uno scoppio. */
	blast(x: number, y: number, z: number, power: number, delay = 0) {
		this.burst(18 * power, r => ({
			x: x + r() * 0.3, y: y + r() * 0.3, z: z + r() * 0.3,
			vx: r() * 5 * power, vy: r() * 3 + 2 * power, vz: r() * 5 * power,
			drag: 5, size: 0.42 * power, grow: 0.7, life: 0.35 + Math.random() * 0.25,
			color: pick(FIRE), to: 0x7a2c14, glow: 2.2, delay,
		}))
		this.burst(14 * power, r => ({
			x: x + r() * 0.5, y: y + 0.3, z: z + r() * 0.5,
			vx: r() * 2 * power, vy: 1.5 + Math.random() * 2 * power, vz: r() * 2 * power,
			drag: 1.8, size: 0.4 * power, grow: 1.3, life: 1 + Math.random() * 1.2,
			color: pick(SMOKE), to: 0x8f8b87, delay: delay + 0.08,
		}))
		// Scintille che ricadono.
		this.burst(10 * power, r => ({
			x, y, z, vx: r() * 9, vy: 4 + Math.random() * 7, vz: r() * 9,
			gravity: 14, size: 0.13, life: 0.7 + Math.random() * 0.4, color: 0xffd76a, to: 0xe2501e, glow: 2.2, delay,
		}))
	}

	/** Una palla che colpisce lo scafo: scoppio e schegge di legno. */
	impact(x: number, y: number, z: number) {
		this.blast(x, y, z, 1)
		this.burst(20, r => ({
			x, y, z, vx: r() * 7, vy: 2 + Math.random() * 7, vz: r() * 7,
			gravity: 16, size: 0.24, life: 1, color: pick([0x8a5230, 0xc08f58, 0x5e3620]),
		}))
	}

	/** Una nave che affonda: scoppi in fila lungo lo scafo, poi l'onda d'urto. */
	wreck(x: number, z: number, dx: number, dz: number, length: number) {
		for (let i = 0; i < 5; i++) {
			const along = (Math.random() - 0.5) * length * 0.8
			this.blast(x + dx * along, 1.2 + Math.random(), z + dz * along, i === 0 ? 2.2 : 1.3, i * 0.28)
		}
		this.ripple(x, z, 40, 9)
	}

	/** Fumo e fiammelle di una nave messa male. */
	burning(x: number, y: number, z: number) {
		this.burst(1, r => ({
			x: x + r() * 0.5, y, z: z + r() * 0.5, vx: r() * 0.4 + 0.5, vy: 2 + Math.random(), vz: r() * 0.4,
			drag: 0.4, size: 0.36, grow: 1.6, life: 1.6, color: pick(SMOKE), to: 0x9a9692,
		}))
		if (Math.random() < 0.6)
			this.add({
				x: x + (Math.random() - 0.5) * 0.9, y, z: z + (Math.random() - 0.5) * 0.9,
				vy: 1.4 + Math.random(), size: 0.26, life: 0.45, color: 0xffc94a, to: 0xe2501e, glow: 2,
			})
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
		// I vivi si raccolgono in testa alla lista, chi deve ancora comparire non si disegna.
		let kept = 0
		let n = 0
		for (const p of this.list) {
			if (p.delay > 0) {
				p.delay -= dt
				this.list[kept++] = p
				continue
			}
			p.age += dt
			if (p.age >= p.life) continue
			this.list[kept++] = p
			const slow = Math.max(0, 1 - p.drag * dt)
			p.vx *= slow
			p.vz *= slow
			p.vy = p.vy * slow - p.gravity * dt
			p.x += p.vx * dt
			p.y += p.vy * dt
			p.z += p.vz * dt
			const t = p.age / p.life
			const s = p.size * (1 + p.grow * t) * Math.min(1, (1 - t) * 2.2)
			this.matrix.makeScale(s, p.flat ? 0.08 : s, s).setPosition(p.x, p.y, p.z)
			this.mesh.setMatrixAt(n, this.matrix)
			this.color.setHex(p.color)
			if (p.to !== p.color) this.color.lerp(this.end.setHex(p.to), t)
			this.mesh.setColorAt(n++, this.color.multiplyScalar(p.glow))
		}
		this.list.length = kept
		this.mesh.count = n
		this.mesh.instanceMatrix.needsUpdate = true
		if (this.mesh.instanceColor) this.mesh.instanceColor.needsUpdate = true
	}
}
