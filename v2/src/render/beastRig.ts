import * as THREE from 'three'
import { TEMPO } from '../sim/assault'
import type { BeastId, Point, Ship } from '../sim/types'
import { clamp, mix, smooth, type P } from './sculpt'

/** Quanto misura un'unità dei modelli in un mostro di livello 1. Poi cresce con il livello, come le navi. */
export const UNIT = 0.2
const TAU = Math.PI * 2

/** Un braccio come catena di punti: la pelle ci scorre sopra, quindi può prendere qualunque forma. */
export interface Chain {
	points: P[]
	/** L'asse attorno a cui si piega in ogni punto: decide da che parte guardano le ventose. */
	sides: P[]
}
/** Punti di una catena. Lo stesso numero sta nella texture letta dalla pelle. */
export const LINKS = 14
const LAST = LINKS - 1

interface Tentacle {
	angle: number
	/** Da che distanza dal centro parte, e quanto è lungo. */
	from: number
	length: number
	thick: number
	/** Verso in cui si arriccia. */
	curl: number
	phase: number
	/** Punta allargata, da calamaro. */
	club?: number
}

const ring = (n: number, make: (i: number) => Omit<Tentacle, 'angle' | 'curl' | 'phase'>): Tentacle[] =>
	Array.from({ length: n }, (_, i) => ({ angle: ((i + 0.5) / n) * TAU, curl: i % 2 ? 1 : -1, phase: i * 2.4, ...make(i) }))

export const TENTACLES: Partial<Record<BeastId, Tentacle[]>> = {
	octopus: ring(8, i => ({ from: 6, length: 38 + (i % 3) * 4, thick: 4 })),
	kraken: ring(10, i => (i === 1 || i === 8 ? { from: 9, length: 72, thick: 4.6, club: 2 } : { from: 9, length: 52 + (i % 4) * 4, thick: 6 })),
	jelly: ring(8, i => ({ from: 9, length: 38 + (i % 3) * 5, thick: 0.95 })),
}

/** Come sta un tentacolo quando nessuno lo comanda: si alza, si stende, si arriccia, ognuno per conto suo. */
function idle({ angle, from, length, curl, phase }: Tentacle, time: number, trailing: boolean): Chain {
	const step = length / LAST
	const lifted = 0.5 + 0.5 * Math.sin(time * 0.5 + phase)
	const points: P[] = [[Math.sin(angle) * from, trailing ? 1 : -0.5, Math.cos(angle) * from]]
	const sides: P[] = []
	for (let i = 0; i <= LAST; i++) {
		const t = i / LAST
		const wave = Math.sin(time * 1.5 + phase - t * 4.6) * t
		const yaw = angle + curl * (0.45 * Math.sin(time * 0.37 + phase * 1.3) * t + 1.5 * smooth(0.45, 1, t) * (1 - lifted)) + wave * 0.4
		// Disteso sull'acqua con la punta che gira di lato, oppure alto con la punta avvolta su sé stessa.
		const low = 0.62 * Math.cos(t * 3.1) - 0.1
		const high = 0.35 + 0.85 * smooth(0, 0.35, t) + 3.6 * smooth(0.5, 1.05, t) ** 1.4
		const pitch = trailing ? -0.55 * Math.cos(t * 2.7) + wave * 0.35 : mix(low, high, lifted) + wave * 0.45
		sides.push([Math.cos(yaw), 0, -Math.sin(yaw)])
		if (i === LAST) break
		const [x, y, z] = points[i]
		points.push([x + Math.sin(yaw) * Math.cos(pitch) * step, y + Math.sin(pitch) * step, z + Math.cos(yaw) * Math.cos(pitch) * step])
	}
	return { points, sides }
}

/** Il braccio di un granchio, dalla spalla alla chela che guarda avanti. */
function armOfCrab(k: number, time: number): Chain {
	const bob = Math.sin(time * 1.3 + k)
	const joints: P[] = [[k * 10, 3, 4], [k * 17.5, 6.4, 5], [k * 19.6, 8 + bob * 0.5, 9], [k * (19 + bob * 0.3), 8.6 + bob * 0.9, 13.5]]
	return along(joints)
}

/** Stende una catena su pochi snodi. */
function along(joints: P[]): Chain {
	const spots = Array.from({ length: LINKS }, (_, i) => {
		const s = (i / LAST) * (joints.length - 1)
		const k = Math.min(joints.length - 2, Math.floor(s))
		return curve([joints[Math.max(0, k - 1)], joints[k], joints[k + 1], joints[Math.min(joints.length - 1, k + 2)]], s - k).at
	})
	return { points: spots, sides: sidesOf(spots) }
}

/** L'asse di ogni punto, orizzontale e di traverso alla direzione del braccio vista dall'alto. */
const sidesOf = (points: P[]) =>
	points.map((_, i): P => {
		const [a, b] = [points[Math.max(0, i - 1)], points[Math.min(points.length - 1, i + 1)]]
		const [dx, dz] = [b[0] - a[0], b[2] - a[2]]
		const l = Math.hypot(dx, dz) || 1
		return [dz / l, 0, -dx / l]
	})

function curve([a, b, c, d]: P[], u: number) {
	const each = (f: (k: number) => number) => [0, 1, 2].map(f) as P
	return {
		at: each(k => 0.5 * (2 * b[k] + (c[k] - a[k]) * u + (2 * a[k] - 5 * b[k] + 4 * c[k] - d[k]) * u * u + (3 * b[k] - a[k] - 3 * c[k] + d[k]) * u ** 3)),
		way: each(k => 0.5 * (c[k] - a[k] + 2 * (2 * a[k] - 5 * b[k] + 4 * c[k] - d[k]) * u + 3 * (3 * b[k] - a[k] - 3 * c[k] + d[k]) * u * u)),
	}
}

const unit = (v: P): P => {
	const l = Math.hypot(...v) || 1
	return [v[0] / l, v[1] / l, v[2] / l]
}

/** Punto e orientamento lungo una catena. È lo stesso conto che fa la pelle nel suo shader. */
export function frameAt({ points, sides }: Chain, t: number) {
	const s = clamp(t) * LAST
	const i = Math.min(LAST - 1, Math.floor(s))
	const pick = (k: number) => points[clamp(k, 0, LAST)]
	const { at, way } = curve([pick(i - 1), pick(i), pick(i + 1), pick(i + 2)], s - i)
	const ahead = unit(way)
	const rough = [0, 1, 2].map(k => mix(sides[i][k], sides[i + 1][k], s - i)) as P
	const lean = rough[0] * ahead[0] + rough[1] * ahead[1] + rough[2] * ahead[2]
	const side = unit(rough.map((v, k) => v - ahead[k] * lean) as P)
	const back: P = [ahead[1] * side[2] - ahead[2] * side[1], ahead[2] * side[0] - ahead[0] * side[2], ahead[0] * side[1] - ahead[1] * side[0]]
	return { at, ahead, side, back }
}

/** Le braccia di un mostro a riposo, in unità di modello. */
export function restingArms(kind: BeastId, time = 0): Chain[] {
	if (kind === 'crab') return [1, -1].map(k => armOfCrab(k, time))
	return (TENTACLES[kind] ?? []).map(arm => idle(arm, time, kind === 'jelly'))
}

/** Le ossa: 0 piega il tronco, le altre aprono bocca e chele. */
export const BONES = 5
const HINGES: Partial<Record<BeastId, { trunk?: P; jaws: P[] }>> = {
	serpent: { trunk: [0, 9, 11], jaws: [[0, 26, 15.5]] },
	angler: { jaws: [[0, 5, 3]] },
	crab: { jaws: [[0, 1.6, 6.4], [0, -1.6, 6.4], [0, 1.6, 6.4], [0, -1.6, 6.4]] },
}
/** Dove nasce l'acido, in unità di modello. */
const MOUTH: P = [0, 24.6, 28]

/** Ciò che serve sapere della nave sotto attacco. */
export interface Prey {
	ship: Ship
	/** Altezza del ponte e mezza larghezza dello scafo, nel mondo. */
	deck: number
	/** Altezza degli alberi. */
	top: number
	beam: number
}

/** Muove braccia, chele, collo e bocca di un mostro. Scrive ciò che la pelle legge. */
export class BeastRig {
	readonly arms: THREE.DataTexture
	readonly bones = Array.from({ length: BONES }, () => new THREE.Matrix4())
	/** Punte che stanno scaricando, nel mondo: da lì partono le scosse. */
	readonly tips: THREE.Vector3[] = []
	private readonly data: Float32Array
	private readonly shown: Float32Array
	private readonly inverse = new THREE.Matrix4()
	private readonly spot = new THREE.Vector3()
	private fresh = true
	private jaw = 0
	private readonly claws = [0, 0]
	private neck = { pitch: 0, yaw: 0 }

	constructor(private readonly kind: BeastId) {
		const count = Math.max(1, restingArms(kind).length)
		this.data = new Float32Array(LINKS * 2 * count * 4)
		this.shown = new Float32Array(LINKS * 2 * count * 3)
		this.arms = new THREE.DataTexture(this.data, LINKS, count * 2, THREE.RGBAFormat, THREE.FloatType)
	}

	dispose() {
		this.arms.dispose()
	}

	/** `group` ha già la posizione di questo fotogramma. */
	update(dt: number, time: number, ship: Ship, prey: Prey | null, group: THREE.Object3D) {
		group.updateMatrixWorld()
		this.inverse.copy(group.matrixWorld).invert()
		this.tips.length = 0
		this.bend(dt, time, ship, prey)
		const chains = restingArms(this.kind, time)
		if (!chains.length) return
		const { assault } = ship
		if (assault?.phase === 'strike' && prey) {
			if (this.kind === 'crab') this.grapple(chains, ship, prey, assault.age, assault.aims[0])
			else this.reach(chains, ship, prey, time, group)
		}
		const follow = this.fresh ? 1 : 1 - Math.exp(-dt * 24)
		this.fresh = false
		const put = (row: number, i: number, [x, y, z]: P) => {
			const from = (row * LINKS + i) * 3
			const to = (row * LINKS + i) * 4
			for (const [k, v] of [x, y, z].entries()) this.data[to + k] = this.shown[from + k] = mix(this.shown[from + k], v, follow)
		}
		chains.forEach(({ points, sides }, arm) => {
			for (let i = 0; i < LINKS; i++) {
				put(arm * 2, i, points[i].map(v => v * UNIT) as P)
				put(arm * 2 + 1, i, sides[i])
			}
		})
		this.arms.needsUpdate = true
	}

	/** Un punto del mondo visto dal mostro, in unità di modello. */
	private local(p: Point, y: number): P {
		this.spot.set(p.x, y, p.z).applyMatrix4(this.inverse).multiplyScalar(1 / UNIT)
		return [this.spot.x, this.spot.y, this.spot.z]
	}

	/** Le braccia più vicine alla nave, dalla più adatta. */
	private nearest(to: P) {
		const facing = Math.atan2(to[0], to[2])
		const off = (a: number) => Math.abs(Math.atan2(Math.sin(a - facing), Math.cos(a - facing)))
		return TENTACLES[this.kind]!.map((arm, i) => ({ i, off: off(arm.angle) })).sort((a, b) => a.off - b.off).map(a => a.i)
	}

	/** I tentacoli si immergono, corrono sott'acqua fino alla nave, si alzano accanto al fianco e colpiscono. */
	private reach(chains: Chain[], ship: Ship, { deck, top, beam }: Prey, time: number, group: THREE.Object3D) {
		const { age, aims } = ship.assault!
		const shock = this.kind === 'jelly'
		const tempo = TEMPO[shock ? 'shock' : 'slap']
		const size = group.scale.y * UNIT
		const order = this.nearest(this.local(aims[0], 0))
		aims.forEach((aim, n) => {
			const arm = TENTACLES[this.kind]![order[n]]
			const chain = chains[order[n]]
			const blow = tempo.first + (shock ? 0 : n * tempo.apart)
			const leave = shock ? tempo.first + aims.length * tempo.apart + 0.1 : blow + 0.6
			const share = smooth(blow - 1.5, blow - 0.95, age) * (1 - smooth(leave, leave + 0.6, age))
			if (share <= 0) return
			const rise = smooth(blow - 1.05, blow - 0.35, age)
			const goal = this.local(aim, 0)
			const base = chain.points[0]
			// Uno accanto all'altro anche quando la nave mostra solo la poppa.
			const beside = (n - (aims.length - 1) / 2) * (shock ? 4.5 : arm.thick * 0.9)
			const away = Math.hypot(goal[0], goal[2]) || 1
			;[goal[0], goal[2]] = [goal[0] + (goal[2] / away) * beside, goal[2] - (goal[0] / away) * beside]
			const d = Math.hypot(goal[0] - base[0], goal[2] - base[2]) || 1
			const [dx, dz] = [(goal[0] - base[0]) / d, (goal[2] - base[2]) / d]
			const clear = arm.thick * 0.75 + 1.4 / size
			// Quanto ne esce accanto alla nave: abbastanza da scavalcare il ponte e coprirlo tutto.
			// Schiaccia vele e sartie, poi la punta ricade oltre l'altro fianco.
			const over = (deck + 0.8 + (shock ? 0 : (top - deck) * 0.22)) / size
			const out = Math.max(arm.length * (shock ? 0.55 : 0.92), over + (beam * 2) / size + clear + 5)
			const door: P = [goal[0] - dx * clear, -5, goal[2] - dz * clear]
			const pitch = (u: number) => {
				const up = 1.57 + (shock ? -0.75 * smooth(0.35, 1, u) : 0.5 * u + 1.7 * smooth(0.5, 1, u)) + Math.sin(time * 5 + n * 2 - u * 3) * 0.1 * u
				if (shock) return up
				// La frustata parte dalla base e arriva alla punta un attimo dopo.
				const slam = clamp((age - (blow - 0.2) - u * 0.06) / 0.16) ** 2
				return mix(up, mix(1.5, -0.1, smooth(over / out - 0.1, over / out + 0.14, u)) - 0.95 * smooth(0.72, 1, u), slam)
			}
			const under = 5
			const rows: P[] = []
			for (let i = 0; i <= under; i++) {
				const t = i / under
				rows.push([mix(base[0], door[0], t), i ? -5 - Math.sin(t * Math.PI) * 1.5 : base[1], mix(base[2], door[2], t)])
			}
			const step = (out * Math.max(0.04, rise)) / (LAST - under)
			for (let i = under; i < LAST; i++) {
				const [x, y, z] = rows[i]
				const a = pitch((i - under) / (LAST - under))
				rows.push([x + dx * Math.cos(a) * step, y + Math.sin(a) * step, z + dz * Math.cos(a) * step])
			}
			for (let i = 0; i < LINKS; i++) {
				chain.points[i] = chain.points[i].map((v, k) => mix(v, rows[i][k], share)) as P
				chain.sides[i] = chain.sides[i].map((v, k) => mix(v, [dz, 0, -dx][k], share)) as P
			}
			if (shock && age > blow - 0.25 && age < leave) this.tips.push(new THREE.Vector3(...rows[LAST]).multiplyScalar(UNIT).applyMatrix4(group.matrixWorld))
		})
	}

	/** La chela si carica, parte come un rampino, stringe la fiancata e torna indietro. */
	private grapple(chains: Chain[], ship: Ship, { deck }: Prey, age: number, aim: Point) {
		const goal = this.local(aim, Math.min(deck, 2.2))
		const arm = goal[0] * 4 + ship.assault!.side > 0 ? 0 : 1
		const k = arm ? -1 : 1
		const { first } = TEMPO.claw
		const wind = smooth(0, first - 0.4, age) * (1 - smooth(first - 0.32, first - 0.2, age))
		const out = clamp((age - (first - 0.32)) / 0.32) ** 1.6 * (1 - smooth(first + 0.85, first + 1.5, age))
		const chain = chains[arm]
		const [base, rest] = [chain.points[0], chain.points[LAST]]
		const d = Math.hypot(goal[0] - rest[0], goal[2] - rest[2]) || 1
		// Si ferma prima: tra la fine del braccio e la nave c'è la chela.
		const far = Math.max(0, 1 - 15 / d) * out
		const end: P = [mix(rest[0], goal[0], far), mix(rest[1], goal[1] + 1.5, far), mix(rest[2], goal[2], far)]
		const drawn: P = [rest[0] + k * 3 * wind, rest[1] + 4 * wind, rest[2] - 9 * wind]
		const tip = out > 0 ? end : drawn
		const flat = along([base, chain.points[5].map((v, i) => v + [k * 2, 2, -4][i] * wind) as P, tip])
		chain.points = Array.from({ length: LINKS }, (_, i): P => {
			const t = i / LAST
			const bow = Math.sin(t * Math.PI) * d * 0.1 * far
			const line = (j: number) => mix(base[j], tip[j], t)
			const w = smooth(0, 0.5, out)
			const bent = wind > 0 || out > 0 ? flat.points[i] : chain.points[i]
			return [mix(bent[0], line(0), w), mix(bent[1], line(1) + bow, w), mix(bent[2], line(2), w)]
		})
		// Mentre si carica la chela resta puntata sulla nave.
		if (out <= 0 && wind > 0) {
			const [px, py, pz] = chain.points[LAST]
			chain.points[LAST - 1] = [px - ((goal[0] - rest[0]) / d) * 2.4, py - 0.3, pz - ((goal[2] - rest[2]) / d) * 2.4]
		}
		chain.sides = sidesOf(chain.points)
	}

	/** Collo, bocca e chele. */
	private bend(dt: number, time: number, ship: Ship, prey: Prey | null) {
		const hinges = HINGES[this.kind]
		if (!hinges) return
		const { assault } = ship
		const soft = (now: number, wanted: number, haste: number) => mix(now, wanted, 1 - Math.exp(-dt * haste))
		const turn = (index: number, pivot: P, x: number, y = 0) => {
			const [px, py, pz] = pivot.map(v => v * UNIT)
			this.bones[index].makeRotationFromEuler(new THREE.Euler(x, y, 0, 'YXZ')).multiply(new THREE.Matrix4().makeTranslation(-px, -py, -pz)).premultiply(new THREE.Matrix4().makeTranslation(px, py, pz))
		}
		if (this.kind === 'serpent') {
			let [pitch, jaw] = [Math.sin(time * 0.9) * 0.07, 0.04 + 0.05 * Math.sin(time * 1.7)]
			if (assault?.phase === 'strike') {
				const { first, apart } = TEMPO.spit
				const n = Math.round(clamp((assault.age - first) / apart, 0, assault.aims.length - 1))
				const off = assault.age - (first + n * apart)
				// Prima si inarca indietro e apre, poi scatta in avanti sputando.
				pitch = off < -0.2 ? -0.5 * smooth(-0.6, -0.35, off) : 0.36 * (1 - smooth(0.12, 0.5, off))
				jaw = 0.72 * smooth(-0.42, -0.12, off) * (1 - smooth(0.12, 0.4, off))
			}
			const goal = prey && this.local(prey.ship, 0)
			this.neck.pitch = soft(this.neck.pitch, pitch, 20)
			this.neck.yaw = soft(this.neck.yaw, goal ? clamp(Math.atan2(goal[0], goal[2]), -0.7, 0.7) : Math.sin(time * 0.6) * 0.25, 4)
			this.jaw = soft(this.jaw, jaw, 20)
			turn(0, hinges.trunk!, this.neck.pitch, this.neck.yaw)
			turn(1, hinges.jaws[0], this.jaw)
		}
		if (this.kind === 'angler') {
			const wide = { aim: 0.62, charge: 0.8, hold: 0.16 + 0.14 * Math.abs(Math.sin(time * 9)), recoil: 0.3, approach: 0.25, away: 0.2, strike: 0 }
			this.jaw = soft(this.jaw, assault ? wide[assault.phase] : 0.08 + 0.08 * Math.sin(time * 1.2), assault?.phase === 'hold' ? 32 : 9)
			turn(1, hinges.jaws[0], this.jaw)
		}
		if (this.kind === 'crab') {
			const { first } = TEMPO.claw
			const striking = assault?.phase === 'strike' && prey ? (this.local(assault.aims[0], 0)[0] * 4 + assault.side > 0 ? 0 : 1) : -1
			for (const arm of [0, 1]) {
				const snap = Math.max(0, Math.sin(time * 0.8 + arm * 2)) ** 12
				let open = 0.24 - 0.24 * snap
				if (arm === striking) open = assault!.age < first - 0.02 ? 0.62 * smooth(0, 0.4, assault!.age) : assault!.age < first + 0.9 ? -0.06 : 0.12
				this.claws[arm] = soft(this.claws[arm], open, arm === striking && assault!.age > first - 0.02 ? 40 : 10)
				turn(1 + arm * 2, hinges.jaws[0], -this.claws[arm] * 0.7)
				turn(2 + arm * 2, hinges.jaws[1], this.claws[arm])
			}
		}
	}

	/** La bocca nel mondo, adesso. */
	mouth(group: THREE.Object3D, into: THREE.Vector3) {
		return into.set(...MOUTH).multiplyScalar(UNIT).applyMatrix4(this.bones[0]).applyMatrix4(group.matrixWorld)
	}
}
