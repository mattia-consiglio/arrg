import { ABEAM, berth, GAP, OVERVIEW, PER_PORT, PER_SHIP, type Film, type Voyage } from './voyage'
import { shipLength } from '../sim/data'
import { shipHeight } from '../render/shipModel'
import type { Angle, View } from '../render/view'
import type { Point } from '../sim/types'

/** Che cosa inquadra la telecamera libera, quanto è largo il quadro e da dove guarda. */
export type Pose = Point & Angle & { height: number }
type Settlement = NonNullable<ReturnType<View['settlement']>>
type Person = Settlement['folk']['people'][number]
/** Una ripresa: `t` va da 0 a 1. */
interface Cut {
	seconds: number
	/** Si prepara quando comincia, perché chi si inquadra nel frattempo si è mosso. */
	roll: () => (t: number) => Pose
}

const TURN = Math.PI * 2
const rad = (degrees: number) => (degrees * Math.PI) / 180
const mix = (a: number, b: number, t: number) => a + (b - a) * t
const smooth = (a: number, b: number, v: number) => {
	const t = Math.max(0, Math.min(1, (v - a) / (b - a)))
	return t * t * (3 - 2 * t)
}
/** Da dove guarda il gioco: le riprese sulle isole restano da queste parti, perché da qui è pensata la luce. */
const USUAL = Math.PI / 4
/** Più in là di così, tra chi si riprende e la telecamera, non c'è più niente di abbastanza alto da coprirlo. */
const TALLEST = 5

/** Gira le scene cinematografiche dello stress test: stacchi sulle isole e un volo attorno alle navi in fila. */
export class Director {
	private scene = -1
	private cuts: Cut[] = []
	private cut = -1
	private frame: ((t: number) => Pose) | null = null
	/** Chi si è già visto, per non inquadrare sempre lo stesso. */
	private readonly seen = new Set<Person>()

	constructor(private readonly voyage: Voyage, private readonly view: View) {}

	/** L'inquadratura di adesso, null nelle scene viste come nel gioco. */
	pose(): Pose | null {
		const { voyage } = this
		const { film } = voyage.scenes[voyage.scene]
		if (!film) return null
		if (film.kind === 'navi') return this.slalom(film.back)
		if (this.scene !== voyage.scene) {
			this.scene = voyage.scene
			this.cuts = this.script(film)
			this.cut = -1
		}
		let left = voyage.into
		let at = 0
		while (at < this.cuts.length - 1 && left >= this.cuts[at].seconds) left -= this.cuts[at++].seconds
		if (at !== this.cut || !this.frame) {
			this.cut = at
			this.frame = this.cuts[at].roll()
		}
		return this.frame(Math.min(1, left / this.cuts[at].seconds))
	}

	/** Come un drone: davanti alla prua, poi su e dietro, poi giù sull'altro fianco, e già davanti alla nave dopo. */
	private slalom(back: boolean): Pose {
		const { voyage, view } = this
		const { parade } = voyage
		const count = parade.length || 1
		const way = Math.min(count, voyage.into / PER_SHIP)
		// Al ritorno si gira al contrario: tra andata e ritorno ogni nave si vede da tutte e due le parti.
		const turns = back ? count - way : way
		const [now, part] = [Math.min(count - 1, Math.floor(turns)), turns - Math.min(count - 1, Math.floor(turns))]
		// Si passa da una nave all'altra quando sono affiancate davanti alla telecamera.
		const along = Math.max(0, Math.min(count - 1, now + 0.5 * smooth(0.8, 1.2, part) - 0.5 * (1 - smooth(-0.2, 0.2, part))))
		const yaw = ABEAM + part * TURN
		const [a, b] = [parade[Math.floor(along)], parade[Math.ceil(along)]]
		const share = along - Math.floor(along)
		const size = (pick: (level: number) => number) => (a && b ? mix(pick(a.level), pick(b.level), share) : 10)
		const up = Math.sin(Math.PI * smooth(0.05, 0.85, part)) ** 2
		const at = berth(along)
		view.absent.clear()
		parade.forEach((ship, i) => {
			// Chi sta tra la telecamera e la nave inquadrata la coprirebbe.
			if (Math.cos(yaw) * (i - along) * GAP > 14) view.absent.add(ship.id)
		})
		return { ...at, lift: size(shipHeight) * mix(0.4, 0.3, up), height: size(shipHeight) * 1.3 + size(shipLength) * mix(0.2, 0.6, up), yaw, pitch: rad(mix(13, 44, up)) }
	}

	private script(film: Exclude<Film, { kind: 'navi' }>): Cut[] {
		this.view.absent.clear()
		if (film.kind === 'isola') return [this.above(film.id, OVERVIEW), ...film.ports.flatMap(id => this.tour(id))]
		if (film.kind === 'tramonto') return [this.around(film.port, 14)]
		return film.ports.map((id, i) => (film.ports.indexOf(id) < i ? this.lantern(id, 5) : this.around(id, 5, i % 2 ? -1 : 1, 13)))
	}

	/** Tutta l'isola dall'alto, scendendo piano. */
	private above(id: number, seconds: number): Cut {
		const { center, radius } = this.voyage.game.world.islands.find(i => i.id === id)!
		return { seconds, roll: () => t => ({ ...center, lift: 0, height: radius * mix(1.5, 1.15, t), yaw: USUAL + mix(-0.18, 0.12, t), pitch: rad(mix(56, 46, t)) }) }
	}

	/** Un giro lento attorno al paese. */
	private around(id: number, seconds: number, side = 1, height = 20): Cut {
		return {
			seconds,
			roll: () => {
				const { quarter, terrain } = this.view.settlement(id)!
				const at = quarter.at(14, 0)
				const lift = terrain.ground(at)
				return t => ({ ...at, lift, height: height * mix(1.25, 0.9, t), yaw: USUAL + side * mix(-0.35, 0.35, t), pitch: rad(mix(38, 27, t)) })
			},
		}
	}

	/** Dal basso verso la lanterna del faro. */
	private lantern(id: number, seconds: number): Cut {
		return {
			seconds,
			roll: () => {
				const { quarter: { site }, terrain } = this.view.settlement(id)!
				const ground = terrain.ground(site)
				return t => ({ ...site, lift: ground + mix(3, 9, smooth(0, 1, t)), height: 14, yaw: USUAL + mix(0.5, -0.1, t), pitch: rad(16) })
			},
		}
	}

	/** Un porto in quattro stacchi: dove si lavora, chi lavora, chi trasporta, e la seconda bottega o il molo. */
	private tour(id: number): Cut[] {
		const place = (pick: (s: Settlement) => Point, height: number, seconds: number): Cut => ({
			seconds,
			roll: () => {
				const settlement = this.view.settlement(id)!
				const at = pick(settlement)
				const lift = settlement.terrain.ground(at) + 1
				const pitch = rad(30)
				const yaw = this.clearest(settlement, { ...at, y: lift }, pitch)
				return t => ({ ...at, lift, height: height * mix(1.15, 0.85, t), yaw: yaw + mix(-0.14, 0.14, t), pitch })
			},
		})
		return [
			place(s => s.quarter.site, 13, 2.4),
			this.follow(id, 2.4, ({ quarter: { site } }, p) => (p.gesture && p.gesture !== 'broom' ? 0 : 30) + Math.hypot(p.x - site.x, p.z - site.z), 3.4),
			this.follow(id, 2.4, (_, p) => (p.load ? 0 : 30), 3.8),
			place(s => (s.quarter.annex && s.quarter.port.levels.step ? s.quarter.annex.spot : s.quarter.at(-2, 0)), 10, PER_PORT - 7.2),
		]
	}

	/** Da vicino, accanto a una persona: quella col voto più basso tra chi si vede bene. */
	private follow(id: number, seconds: number, vote: (settlement: Settlement, person: Person) => number, height: number): Cut {
		return {
			seconds,
			roll: () => {
				const settlement = this.view.settlement(id)!
				const pitch = rad(24)
				// Si guarda con cura solo chi ha più speranze, perché la scelta deve stare in un fotogramma.
				const [best] = settlement.folk.people
					.filter(p => !p.hidden && !this.buried(settlement, p))
					.map(person => ({ person, score: vote(settlement, person) + (this.seen.has(person) ? 25 : 0) }))
					.sort((a, b) => a.score - b.score)
					.slice(0, 8)
					.map(({ person, score }) => {
						const yaw = this.clearest(settlement, person, pitch)
						return { person, yaw, score: score + this.cover(settlement, person, yaw, pitch) * 8 }
					})
					.sort((a, b) => a.score - b.score)
				if (!best) return this.around(id, seconds, 1, 9).roll()
				const { person, yaw } = best
				this.seen.add(person)
				const size = person.look.size
				const at = { x: person.x, y: person.y, z: person.z }
				return t => {
					// La telecamera resta un poco indietro, come tenuta a mano, e i passi non la fanno tremare.
					for (const key of ['x', 'y', 'z'] as const) at[key] += (person[key] - at[key]) * 0.12
					return { x: at.x, z: at.z, lift: at.y + 0.95 * size, height: height * size * mix(1.1, 0.85, t), yaw: yaw + mix(-0.12, 0.12, t), pitch }
				}
			},
		}
	}

	/** Sta dentro la galleria della miniera, dove la telecamera non arriva. */
	private buried({ quarter: { work, site, yaw } }: Settlement, { x, z }: Point) {
		if (work !== 'mine') return false
		const [dx, dz] = [x - site.x, z - site.z]
		return dx * Math.sin(yaw) + dz * Math.cos(yaw) < 3 && Math.abs(dx * Math.cos(yaw) - dz * Math.sin(yaw)) < 2.2
	}

	/** Quante cose stanno davanti a un punto, visto da una parte. */
	private cover({ terrain }: Settlement, { x, y, z }: { x: number; y: number; z: number }, yaw: number, pitch: number) {
		let hits = 0
		// Gli alberi coprono con la chioma, ben più larga del tronco, anche chi ci sta sotto.
		const [sin, cos] = [Math.sin(yaw), Math.cos(yaw)]
		for (const tree of terrain.blockers) {
			const [dx, dz] = [tree.x - x, tree.z - z]
			if (Math.abs(dx) > 11 || Math.abs(dz) > 11) continue
			const ahead = dx * sin + dz * cos
			const far = Math.max(0, ahead)
			if (ahead > -1.5 && far * Math.tan(pitch) < tree.high + 2 && Math.abs(dx * cos - dz * sin) < tree.r * 1.8 + 1) hits += 2
		}
		for (let far = 1.4; far * Math.tan(pitch) < TALLEST; far += 0.7) {
			const [px, pz] = [x + sin * far, z + cos * far]
			if (terrain.obstacles.hit(px, pz, 0.4) || terrain.ground({ x: px, z: pz }) > y + 0.8 + far * Math.tan(pitch)) hits++
		}
		return hits
	}

	/** Da dove si vede meglio, girando il meno possibile dalla parte solita. */
	private clearest(settlement: Settlement, at: { x: number; y: number; z: number }, pitch: number) {
		const yaws = [0, 0.4, -0.4, 0.8, -0.8, 1.2, -1.2].map(turn => ({ yaw: USUAL + turn, score: this.cover(settlement, at, USUAL + turn, pitch) + Math.abs(turn) }))
		return yaws.sort((a, b) => a.score - b.score)[0].yaw
	}
}
