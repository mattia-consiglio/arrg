import { CATEGORIES, isBeast, shipLength, statsFor } from './data'
import { distance } from './path'
import type { Assault, BeastId, HitLook, Point, Ship, Style } from './types'

const TAU = Math.PI * 2
export const angleDelta = (from: number, to: number) => {
	const d = (((to - from) % TAU) + TAU) % TAU
	return d > Math.PI ? d - TAU : d
}
export const headingTo = (a: Point, b: Point) => Math.atan2(b.x - a.x, b.z - a.z)

/** Quanto in fretta gira un mostro, e quanto ci mette a cominciare: radianti al secondo. */
const MOST_SPIN = 1
const SPIN_UP = 1.6

/** Un mostro comincia e finisce di girare un po' alla volta. `keen` è quanto è più agile del solito. */
export function swerve(beast: Ship, turn: number, dt: number, keen = 1) {
	const wanted = Math.max(-MOST_SPIN * keen, Math.min(MOST_SPIN * keen, turn * 1.4 * keen))
	beast.spin += Math.max(-SPIN_UP * keen * dt, Math.min(SPIN_UP * keen * dt, wanted - beast.spin))
	beast.heading += beast.spin * dt
}

/** Il corpo di ogni mostro a livello 1, come cerchi: di lato, in avanti, raggio. I tentacoli sono morbidi e non contano. */
const BODIES: Record<BeastId, [number, number, number][]> = {
	crab: [[0, 0, 3.6], [3.8, 3.6, 1.9], [-3.8, 3.6, 1.9], [4.5, -0.5, 1.4], [-4.5, -0.5, 1.4]],
	shark: [[0, 4.4, 1.1], [2.2, 4.4, 1], [-2.2, 4.4, 1], [0, 1, 1.4], [0, -3, 1.1], [0, -6.6, 0.9]],
	octopus: [[0, 0, 4.4]],
	jelly: [[0, 0, 3.6]],
	angler: [[0, -0.6, 2.9], [0, 2.3, 2.4], [0, -5, 1.1]],
	serpent: [[0, 5.6, 1.6], [0, 2.4, 1.5], [0, -1, 1.5], [0, -5, 1.2], [0, -9, 0.8]],
	kraken: [[0, 0, 7]],
}
/** Acqua che resta sempre tra un mostro e il fasciame. */
const ROOM = 0.35

/** Il pezzo di chiglia più vicino a un punto, e quanto è largo lo scafo attorno. `along` sposta verso prua. */
function keel(ship: Ship, p: Point, along = 0) {
	const length = shipLength(ship.level)
	const half = (length * CATEGORIES[ship.category].beam) / 2
	const most = length / 2 - half
	const [sin, cos] = [Math.sin(ship.heading), Math.cos(ship.heading)]
	const at = Math.max(-most, Math.min(most, (p.x - ship.x) * sin + (p.z - ship.z) * cos + along * length))
	return { x: ship.x + sin * at, z: ship.z + cos * at, half }
}

/** Quanto manca perché un mostro tocchi lo scafo, negativo se ci è dentro, e da che parte sta. */
export function gapTo(beast: Ship, ship: Ship) {
	const size = shipLength(beast.level) / shipLength(1)
	const [sin, cos] = [Math.sin(beast.heading), Math.cos(beast.heading)]
	let best = { gap: Infinity, nx: 1, nz: 0 }
	for (const [side, ahead, r] of BODIES[beast.category as BeastId]) {
		const p = { x: beast.x + (cos * side + sin * ahead) * size, z: beast.z + (cos * ahead - sin * side) * size }
		const near = keel(ship, p)
		const d = distance(p, near)
		const gap = d - near.half - r * size - ROOM
		if (gap >= best.gap) continue
		best = d > 0.01 ? { gap, nx: (p.x - near.x) / d, nz: (p.z - near.z) / d } : { gap, nx: Math.cos(ship.heading), nz: -Math.sin(ship.heading) }
	}
	return best
}

/** Il punto della fiancata da cui un mostro raggiunge la nave. */
export function flank(ship: Ship, from: Point, along = 0): Point {
	const near = keel(ship, from, along)
	const d = distance(near, from) || 1
	return { x: near.x + ((from.x - near.x) / d) * near.half, z: near.z + ((from.z - near.z) / d) * near.half }
}

/** Quando arrivano i colpi e quanto dura tutto l'attacco, in secondi. `lock` è quanto prima il punto è ormai deciso. */
interface Tempo {
	first: number
	apart: number
	after: number
	lock: number
}
export const TEMPO: Record<'slap' | 'claw' | 'shock' | 'spit', Tempo> = {
	slap: { first: 1.35, apart: 0.6, after: 1.1, lock: 0.2 },
	claw: { first: 0.95, apart: 0, after: 1.7, lock: 0.24 },
	shock: { first: 1.5, apart: 0.24, after: 0.9, lock: 0.05 },
	spit: { first: 1.15, apart: 0.95, after: 0.6, lock: 0 },
}
/** Quanta acqua può esserci tra il corpo e lo scafo perché un tentacolo, che non si allunga, arrivi, e quanta ne vuole il mostro. A livello 1. */
const GRASP: Partial<Record<Style, { far: number; near: number }>> = { slap: { far: 2.2, near: 1 }, shock: { far: 4.8, near: 3.2 } }
/** Chi ha tentacoli si avvicina a spinte, come una medusa: quanto va veloce rispetto a una nave tra una spinta e l'altra, e quanto in più nella spinta. */
const JET = { calm: 0.8, burst: 1.2, every: 1.5 }
/** Dove cadono i tentacoli lungo la nave, dal primo al terzo e poi da capo. */
const SPREAD = [-0.24, 0.26, 0.02]
/** Quanto può spostarsi la nave dopo che il colpo è partito prima di averlo schivato. */
const DODGE = 2.6

/** Chi si lancia contro la nave: da quanto lontano parte e quanto va più veloce del solito. */
const RUNS = { ram: { run: 15, fast: 2.3, keen: 1.9 }, bite: { run: 5.5, fast: 2, keen: 1.6 } }
const isRunner = (style: Style): style is 'ram' | 'bite' => style === 'ram' || style === 'bite'
export const styleOf = (ship: Ship) => CATEGORIES[ship.category].beast!.style

interface Field {
	ship: (id: number | null) => Ship | undefined
	hurt: (target: Ship, blow: { damage: number; fromId: number; end: Point; look: HitLook }) => void
	miss: (at: Point) => void
	/** Lancia qualcosa che vola, dopo `delay` secondi. */
	spit: (beast: Ship, target: Ship, delay: number) => void
	isSafe: (ship: Ship) => boolean
	/** Il tempo del gioco, in secondi. */
	now: () => number
	/** Il bersaglio è a tiro e di fronte. */
	reaches: (beast: Ship, target: Ship) => boolean
	random: () => number
	started: (beast: Ship) => void
}

/** Gli attacchi dei mostri: ognuno ha il suo, con una preparazione, il colpo e il ritorno. */
export class Assaults {
	constructor(private readonly field: Field) {}

	/** Fa avanzare l'attacco di un mostro che colpisce da fermo. */
	step(beast: Ship, dt: number) {
		const style = styleOf(beast)
		if (isRunner(style)) return
		const { field } = this
		const target = field.ship(beast.targetId)
		const stats = statsFor(beast)
		if (beast.assault) {
			const { assault } = beast
			assault.age += dt
			if (assault.age > assault.length || !target || target.id !== assault.targetId || field.isSafe(target) || distance(beast, target) > stats.range * 1.35 || this.beyond(beast, target, 2.6)) {
				beast.assault = undefined
				return
			}
			if (style === 'spit') return
			const { first, apart, lock } = TEMPO[style]
			for (let i = assault.dealt; i < stats.cannons; i++) if (assault.age < first + i * apart - lock) assault.aims[i] = flank(target, beast, this.spread(style, i))
			if (assault.dealt >= stats.cannons || assault.age < first + assault.dealt * apart) return
			const at = assault.aims[assault.dealt++]
			if (distance(flank(target, at), at) < DODGE && !this.beyond(beast, target, 1.5)) field.hurt(target, { damage: stats.damage, fromId: beast.id, end: at, look: style })
			else field.miss(at)
			return
		}
		if (!target || beast.reloadLeft > 0 || field.isSafe(target) || !field.reaches(beast, target) || this.beyond(beast, target, 1)) return
		const { first, apart, after } = TEMPO[style]
		const length = first + (stats.cannons - 1) * apart + after
		beast.reloadLeft = Math.max(stats.reload, length + 0.5)
		beast.assault = { phase: 'strike', age: 0, length, targetId: target.id, dealt: 0, side: field.random() < 0.5 ? -1 : 1, aims: Array.from({ length: stats.cannons }, (_, i) => flank(target, beast, this.spread(style, i))) }
		field.started(beast)
		if (style === 'spit') for (let i = 0; i < stats.cannons; i++) field.spit(beast, target, first + i * apart)
	}

	/** Vero se lo scafo è più lontano di dove arrivano i tentacoli, contati `share` volte. */
	private beyond(beast: Ship, target: Ship, share: number) {
		const grasp = GRASP[styleOf(beast)]
		return grasp !== undefined && gapTo(beast, target).gap > grasp.far * share * (shipLength(beast.level) / shipLength(1))
	}

	/** Chi ha tentacoli va addosso alla nave a spinte, e quando è a un braccio di distanza le resta accanto. */
	private close(beast: Ship, target: Ship, room: number, dt: number) {
		const { speed } = statsFor(beast)
		const near = room * (shipLength(beast.level) / shipLength(1))
		const off = angleDelta(beast.heading, headingTo(beast, target))
		swerve(beast, off, dt, 1.5)
		const thrust = Math.max(0, Math.sin((this.field.now() / JET.every + beast.id * 0.37) * TAU)) ** 1.5
		const most = (speed / CATEGORIES[beast.category].speed) * (JET.calm + JET.burst * thrust)
		// Vicino conta quanto la nave si allontana: le sta dietro senza finirle addosso.
		const leaving = target.speed * Math.cos(angleDelta(target.heading, beast.heading))
		const wanted = Math.max(0, Math.min(most, (gapTo(beast, target).gap - near) * 1.6 + leaving)) * Math.max(0.1, Math.cos(off))
		beast.speed += Math.max(-9 * dt, Math.min(9 * dt, wanted - beast.speed))
		beast.x += Math.sin(beast.heading) * beast.speed * dt
		beast.z += Math.cos(beast.heading) * beast.speed * dt
	}

	private spread = (style: Style, i: number) => (style === 'claw' ? 0 : SPREAD[i % SPREAD.length])

	/** Chi ha tentacoli o si lancia nuota da sé. Chi si lancia: rincorsa, carica, colpo, rimbalzo e da capo, senza mai fermarsi. Falso se non è il suo caso. */
	swim(beast: Ship, dt: number) {
		const style = styleOf(beast)
		const grasp = GRASP[style]
		if (grasp !== undefined) {
			const target = this.field.ship(beast.targetId)
			if (!target || !beast.chasing) return false
			this.close(beast, target, grasp.near, dt)
			return true
		}
		if (!isRunner(style)) return false
		const target = this.field.ship(beast.targetId)
		if (!target || !beast.chasing) {
			beast.assault = undefined
			return false
		}
		const { run, fast, keen } = RUNS[style]
		const { speed, damage } = statsFor(beast)
		const assault = (beast.assault ??= { phase: 'approach', age: 0, length: 0, targetId: target.id, dealt: 0, side: 1, aims: [] })
		assault.age += dt
		const turnTo = (p: Point) => angleDelta(beast.heading, headingTo(beast, p))
		const pace = (wanted: number, haste: number) => {
			beast.speed += Math.max(-haste * dt, Math.min(haste * dt, wanted - beast.speed))
		}
		const go = (phase: Assault['phase']) => {
			assault.phase = phase
			assault.age = 0
		}
		const { gap } = gapTo(beast, target)
		// Mira a dove sarà la nave quando la raggiunge.
		const soon = Math.min(1.2, Math.max(0, gap) / (speed * fast))
		const ahead = { x: target.x + Math.sin(target.heading) * target.speed * soon, z: target.z + Math.cos(target.heading) * target.speed * soon }

		if (assault.phase === 'approach') {
			swerve(beast, turnTo(target), dt, keen)
			pace(speed, 6)
			if (gap < run * 1.25) go('aim')
		} else if (assault.phase === 'away') {
			// Si allontana di lato, in un giro largo, così la prossima testata arriva da un'altra parte.
			const bearing = headingTo(target, beast) + assault.side * 0.7
			const far = run + 12
			swerve(beast, turnTo({ x: target.x + Math.sin(bearing) * far, z: target.z + Math.cos(bearing) * far }), dt, keen)
			pace(speed * 1.15, 8)
			if (gap > run || assault.age > 4.5) go('aim')
		} else if (assault.phase === 'aim') {
			const turn = turnTo(ahead)
			swerve(beast, turn, dt, keen)
			// Lo squalo gira stretto, la rana arretra a bocca aperta senza perdere di vista la nave.
			pace(style === 'ram' ? speed * 0.55 : gap < run ? -speed * 0.55 : 0, 9)
			if (Math.abs(turn) < 0.22 && assault.age > 0.55 && (style === 'ram' || gap > run * 0.75 || assault.age > 2.2)) {
				go('charge')
				this.field.started(beast)
			}
		} else if (assault.phase === 'charge') {
			const turn = turnTo(ahead)
			swerve(beast, turn, dt, keen)
			pace(speed * fast, 26)
			if (gap <= 0.25) {
				const at = flank(target, beast)
				beast.speed = 0
				beast.spin = 0
				assault.side = this.field.random() < 0.5 ? -1 : 1
				go(style === 'ram' ? 'recoil' : 'hold')
				assault.aims = [at]
				if (!this.field.isSafe(target)) this.field.hurt(target, { damage, fromId: beast.id, end: at, look: style })
			} else if (assault.age > 3 || Math.abs(turn) > 1.5) go(style === 'ram' ? 'away' : 'aim')
		} else if (assault.phase === 'hold') {
			// Resta attaccata con i denti e si fa trascinare.
			beast.x += Math.sin(target.heading) * target.speed * dt
			beast.z += Math.cos(target.heading) * target.speed * dt
			swerve(beast, turnTo(assault.aims[0] = flank(target, beast)), dt, 1)
			if (assault.age > 0.9) go('recoil')
		} else {
			const left = Math.max(0, 1 - assault.age / 0.8)
			beast.speed = -7 * left
			if (!left) go(style === 'ram' ? 'away' : 'aim')
		}
		beast.x += Math.sin(beast.heading) * beast.speed * dt
		beast.z += Math.cos(beast.heading) * beast.speed * dt
		return true
	}
}

/** Vero se tra due scafi c'è di mezzo un solo mostro: allora contano le sagome, non due cerchi. */
export const beastAndShip = (a: Ship, b: Ship) => isBeast(a.category) !== isBeast(b.category) && a.category !== 'tower' && b.category !== 'tower'
