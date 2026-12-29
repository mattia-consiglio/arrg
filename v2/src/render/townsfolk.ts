import * as THREE from 'three'
import type { GoodId, Point } from '../sim/types'
import { climb, doorstep, garden, MOLDS, RAILS } from './buildings'
import { Crop } from './crops'
import { crowdOf, type Body, type Crowd, type Disc } from './crowd'
import { ANVIL, drawPerson, LITTER, loadOf, lookOf, PACE, type Cast, type Gesture, type Load, type Look, type Pose, type Trade } from './figures'
import { Minecart, SPILL, STOP, TIPPING } from './minecart'
import { Forge, PILE as INGOTS } from './forge'
import { March } from './gait'
import type { IslandMaterials } from './islandSkin'
import type { Particles } from './particles'
import { DECK, ELBOWS, facing, SLIP_SIDE, type Quarter, type Terrain } from './terrain'
import { Course } from './trails'
import { hash } from './voxel'

/** Unità al secondo: a mani vuote, carichi, falciando e correndo. */
const PACES = { walk: 1.32, laden: 1.12, reap: 0.62, run: 2.7, late: 1.6 }
/** Quanto in fretta si prende velocità e ci si ferma. */
const PUSH = 4
/** Quanto la falce arriva davanti ai piedi. */
const BLADE = 1.35
/** Quanto si tiene la destra sui sentieri, per non venirsi addosso. */
const RIGHT = 0.5
/** Mezza larghezza di una persona di taglia 1: con le braccia lungo i fianchi, oppure con la gonna che ondeggia. */
const GIRTH = { arms: 0.35, skirt: 0.38 }
/** Un carico lungo sporge davanti e dietro, gli altri un po' tutto attorno. */
const LONG_LOAD = 0.58
const WIDE_LOAD = 0.45
/** Quanto ci si può allontanare dalla propria strada per girare attorno a qualcuno. */
const DETOUR = 1.7
/** Di quanto si gira un passo quando davanti c'è qualcuno: prima da una parte, poi dall'altra, poi di traverso. */
const VEERS = [0.6, -0.6, 1.2, -1.2, 1.8, -1.8]
/** Le due corsie del portone del magazzino: si entra da una, si esce dall'altra. */
const GATE = 0.78
/** Fin dove arriva un attrezzo in movimento: quanto è avanti il centro, e quanto è largo il giro. */
const REACH: Partial<Record<Gesture, [number, number]>> = { pick: [0.85, 0.5], axe: [0.8, 0.5], hammer: [0.55, 0.35], scythe: [0.95, 0.75], broom: [0.8, 0.4], ladle: [1.1, 0.5], can: [0.75, 0.3], push: [1.5, 0.75] }
/** Covoni a terra al massimo: oltre, chi falcia si ferma a portarli via. */
const PILE = 9
/** Dopo un'assenza si rifanno in fretta gli ultimi secondi, così nessuno compare dal nulla. */
const CATCH_UP = 75
const CATCH_STEP = 0.25
/** Millisecondi per fotogramma da dedicare a recuperare. */
const CATCH_BUDGET = 3
/** Altezza del terreno da cui in su si cammina all'asciutto. */
const DRY = 0.6

/** Colori delle foglie secche, e quante ne cadono davanti a una porta. */
const DEAD = [0xb5732e, 0xc9973c, 0x8f5a2c, 0xa8442c]
const FALLEN = 26
const DUST = 0xcdb48c
const DROPS = 0x9fd4e6
const INGOT = loadOf('ingot')

/** Ciò che si può fare, un gesto dopo l'altro. */
type Act =
	/** Camminare fino a un punto girando attorno agli ostacoli, o lungo una linea precisa. */
	| { to: Point; pace?: number }
	| { along: Point[]; pace?: number; /** In fila: davanti a una porta stretta si aspetta il proprio turno. */ file?: boolean; gesture?: Gesture; chips?: number; each?: (done: number) => void }
	/** Un gesto sul posto, guardando un punto. */
	| { do: Gesture; secs: number; face?: Point; chips?: number; /** Non si sposta per far passare. */ firm?: boolean }
	/** Stare al chiuso, finché `until` non dice di uscire. */
	| { inside: number; until?: () => boolean }
type Routine = Generator<Act, void>

/** Un fascio appena falciato, che aspetta chi lo porti via. */
interface Sheaf extends Point {
	crop: Crop
	/** Nel campo: lungo il solco e di traverso. */
	local: Point
	yaw: number
	taken: boolean
}

export interface Hour {
	rest: boolean
	working: { work: boolean; step: boolean }
	/** C'è una nave al molo. */
	ship: boolean
}

/** Il terreno per chi ci cammina. */
interface Ground {
	/** Trova la strada. */
	reach: (a: Point, b: Point) => Point[]
	/** Dove poggiano i piedi. */
	floor: (p: Point) => number
	/** C'è posto per tenere la destra, qui e poco più avanti? */
	open: (p: Point, heading: number) => boolean
	/** Qui si possono mettere i piedi? */
	dry: (p: Point) => boolean
	crowd: Crowd
}

class Person implements Pose, Body {
	x = 0
	y = 0
	z = 0
	heading = 0
	readonly march = new March()
	private speed = 0
	gesture: Gesture | null = null
	beat: number
	load: Load | null = null
	hidden = true
	/** Dove sarebbe senza farsi da parte, e quanto si è scostato: lo scarto cambia sempre piano, anche nelle curve strette. */
	private readonly line: Point = { x: 0, z: 0 }
	private readonly aside: Point = { x: 0, z: 0 }
	seen = -Infinity
	stuck = 0
	push = 0
	/** Per quanto ancora chiede strada. */
	private urge = 0
	/** Da dove, e da quanto, insiste senza avanzare; e per quanto poi lascia passare tutti. */
	private readonly held = { x: 0, z: 0, secs: 0, truce: 0 }
	/** Da che parte gira attorno a chi incontra. */
	private veer = 1
	private readonly disc: Disc = { x: 0, z: 0, r: 0, core: 0 }
	readonly discs = [this.disc]
	readonly sweep: Disc = { x: 0, z: 0, r: 0, core: 0 }
	/** Metri fatti per raggiungere l'inizio di una linea precisa. */
	private lead = 0
	private act: Act | null = null
	private course: Course | null = null
	private gone = 0
	/** Per quanti metri si resta sulla linea esatta, senza tenere la destra: dopo un angolo stretto. */
	private tight = 0
	private left = 0
	routine!: Routine

	constructor(readonly look: Look, readonly luck: number) {
		this.beat = luck * 7
	}

	update(dt: number, ground: Ground, chip: ((p: Pose, color: number) => void) | null) {
		const { floor, open } = ground
		this.room()
		if ((this.urge -= dt) <= 0) this.push = 0
		this.relent(dt)
		if (!this.act) this.begin(ground.reach)
		const act = this.act!
		let aim = this.heading
		const was = [this.x, this.z, this.heading]
		const before = this.beat
		if ('inside' in act) {
			this.left -= dt
			if (this.left <= 0 && (act.until?.() ?? true)) this.act = null
			return
		}
		// Con qualcuno sotto l'attrezzo ci si ferma, e si riprende quando è passato.
		const held = 'do' in act && this.sweep.r > 0 && ground.crowd.crossed(this)
		if (this.gesture && !held) this.beat += dt * PACE[this.gesture]
		// Le schegge saltano quando l'attrezzo arriva giù; la polvere e l'acqua di continuo.
		const often = this.gesture === 'can' ? 14 : this.gesture === 'broom' ? 4 : 1
		if (chip && !held && 'chips' in act && act.chips !== undefined && Math.floor(before * often) !== Math.floor(this.beat * often)) chip(this, act.chips)
		if ('do' in act) {
			if (act.face) aim = Math.atan2(act.face.x - this.x, act.face.z - this.z)
			if ((this.left -= dt) <= 0) this.act = null
		} else {
			const course = this.course!
			const pace = act.pace ?? (this.load ? PACES.laden : PACES.walk) * (0.92 + this.luck * 0.16)
			const left = course.long - this.gone
			// Si parte e ci si ferma in un paio di passi, non di colpo.
			this.speed = Math.min(pace, this.speed + dt * PUSH, Math.sqrt(2 * PUSH * left) + 0.15)
			const step = Math.min(left, dt * this.speed)
			const at = course.at(this.gone + step)
			// Sui sentieri ognuno tiene la sua destra; ai capi si arriva giusti.
			let [ax, az] = [0, 0]
			if ('to' in act && this.gone > this.tight && open(this.line, at.heading)) {
				const wide = Math.min(1, this.gone / 2, (course.long - this.gone) / 2) * (RIGHT + (this.luck - 0.5) * 0.5)
				;[ax, az] = [-Math.cos(at.heading) * wide, Math.sin(at.heading) * wide]
			}
			// Chi si era scostato molto rientra piano, senza scatti.
			const ease = Math.min(1, dt * 2.5, (dt * 1.2) / (Math.hypot(ax - this.aside.x, az - this.aside.z) || 1))
			const next = { x: at.x + this.aside.x + (ax - this.aside.x) * ease, z: at.z + this.aside.z + (az - this.aside.z) * ease }
			// Chi si è scostato non finisce dentro le cose mentre rientra.
			const clear = ground.dry(next) || !ground.dry(at)
			if (!clear && 'to' in act && this.gone > 0.3) {
				// Scostandosi si è finiti dietro a qualcosa: si cerca la strada da qui.
				this.stop()
				this.retry = [act]
				this.tight = 5
			} else if (clear && ground.crowd.free(this, this.disc, next)) {
				this.gone += step
				this.stuck = 0
				this.settle(at, next)
			} else {
				const round = this.busy || ('along' in act && act.file && this.stuck < 2) ? null : this.around(ground, course, at.heading, Math.max(step, dt * 0.5))
				if (round) {
					// Chi in fila ha dovuto dare strada continua a farlo finché il passaggio non è libero.
					if ('to' in act) this.stuck = Math.max(0, this.stuck - dt * 0.5)
				} else {
					this.speed = 0
					this.stuck += dt
				}
			}
			// Ognuno insiste con la sua forza, sempre diversa; chi è su una linea precisa non può cambiare strada, quindi passa prima.
			if (this.stuck > 1) this.insist(this.luck + ('to' in act ? 1 : 2))
			if (course.long > 0.05) aim = at.heading
			if ('along' in act && act.gesture && this.gone >= this.lead) this.gesture = act.gesture
			if ('each' in act && this.gone > this.lead) act.each?.(this.gone - this.lead)
			// Se il posto è già di qualcuno ci si ferma accanto; se la strada è chiusa se ne cerca un'altra.
			if (this.gone > this.tight) this.tight = 0
			if (this.gone >= course.long - 1e-4 || ('to' in act && this.stuck > 0.6 && left < 1.3)) this.stop()
			else if ('to' in act && this.stuck > 2.5) {
				this.veer = -this.veer
				this.stuck = 0
				this.stop()
				this.retry = [act]
			} else if ('along' in act && !act.gesture && this.stuck > (act.file ? 3 : 6) && Math.hypot(act.along[0].x - this.x, act.along[0].z - this.z) > 0.9) {
				// Spinto lontano dal percorso, o bloccato a metà: ci torna girando attorno alle cose, e poi riprende.
				this.stop()
				this.retry = [{ to: act.along[0] }, act]
			} else if ('along' in act && act.gesture && act.gesture !== 'push' && this.stuck > 4) {
				// Qualcuno non si toglie da dove si deve lavorare: si smette, e si ricomincia altrove.
				this.stop()
			} else if ('to' in act && ground.crowd.pressed(this, this.disc)) {
				// In una strettoia si torna indietro, si lascia passare e si riprova.
				this.stop()
				this.retry = [act]
				this.act = { do: 'wait', secs: 1.4 }
				this.left = 1.4
			}
		}
		if ('do' in act && !this.busy && !act.firm) {
			// Chi sta fermo senza attrezzi in mano fa posto a chi deve passare.
			const pressed = ground.crowd.pressed(this, this.disc)
			if (pressed) {
				// A ogni passaggio l'insistenza cala: così l'ultimo della catena non la rimanda indietro.
				this.insist(pressed.push - 0.25)
				if (this.retry.length) this.left = Math.max(this.left, 0.8)
			}
			const away = pressed ?? ground.crowd.yield(this, this.disc)
			if (away) {
				const turn = Math.atan2(away.x, away.z)
				for (const veer of [0, ...VEERS, 2.5, -2.5]) {
					const next = { x: this.x + Math.sin(turn + veer) * dt * 0.7, z: this.z + Math.cos(turn + veer) * dt * 0.7 }
					if ((!ground.dry(next) && ground.dry(this)) || !ground.crowd.free(this, this.disc, next)) continue
					this.settle(next, next)
					break
				}
			}
		}
		this.heading += Math.atan2(Math.sin(aim - this.heading), Math.cos(aim - this.heading)) * Math.min(1, dt * 7)
		if (!this.act || 'do' in this.act) this.speed = 0
		// Le gambe seguono i metri fatti davvero. Anche girarsi sul posto è fare dei passetti.
		this.march.step(Math.hypot(this.x - was[0], this.z - was[1]) + Math.min(0.02, Math.abs(this.heading - was[2]) * 0.12), dt, this.look.size)
		const y = floor(this)
		this.y += (y - this.y) * Math.min(1, dt * 9)
	}

	/** Quanto posto prende adesso. */
	private room() {
		const { size, broad, skirt } = this.look
		const load = this.load && (this.load.hold !== 'shoulder' ? WIDE_LOAD : LONG_LOAD)
		const core = (skirt ? GIRTH.skirt : GIRTH.arms) * size * broad
		Object.assign(this.disc, { x: this.x, z: this.z, r: Math.max(core + 0.04, load ?? 0), core })
		const [ahead, wide] = (!this.hidden && this.gesture && REACH[this.gesture]) || [0, 0]
		Object.assign(this.sweep, { x: this.x + Math.sin(this.heading) * ahead * size, z: this.z + Math.cos(this.heading) * ahead * size, r: wide * size })
	}

	private settle(line: Point, { x, z }: Point) {
		this.line.x = line.x
		this.line.z = line.z
		this.aside.x = x - line.x
		this.aside.z = z - line.z
		this.disc.x = this.x = x
		this.disc.z = this.z = z
	}

	/** Un passo di lato, per girare attorno a chi sta davanti senza perdere la strada. */
	private around({ crowd, dry }: Ground, course: Course, heading: number, step: number) {
		for (const veer of this.stuck > 1.5 ? [...VEERS, 2.6, -2.6] : VEERS) {
			const turn = heading - veer * this.veer
			const next = { x: this.x + Math.sin(turn) * step, z: this.z + Math.cos(turn) * step }
			const gone = Math.min(course.long, this.gone + step * Math.max(0, Math.cos(veer)))
			const line = course.at(gone)
			if (Math.hypot(next.x - line.x, next.z - line.z) > DETOUR || !dry(next) || !crowd.free(this, this.disc, next)) continue
			if (veer < 0) this.veer = -this.veer
			this.gone = gone
			this.settle(line, next)
			return true
		}
		return false
	}

	/** Chi insiste a lungo e non si muove ha davanti qualcuno che non può spostarsi: smette per un po', così la calca si scioglie da un'altra parte. */
	private relent(dt: number) {
		const { held } = this
		held.truce -= dt
		if (Math.hypot(this.x - held.x, this.z - held.z) > 1.5) Object.assign(held, { x: this.x, z: this.z, secs: 0 })
		// Tra un'insistenza e l'altra il conto cala piano, non si azzera: due che si danno il cambio non si sbloccherebbero mai.
		else if (!this.push) held.secs = Math.max(0, held.secs - dt * 0.4)
		else if ((held.secs += dt) > 9) {
			Object.assign(held, { secs: 0, truce: 5 + this.luck * 8 })
			this.push = 0
		}
	}

	/** Bloccato da un pezzo: stringe i gomiti e passa anche sfiorando gli altri. */
	get narrow() {
		return this.held.secs > 5 || this.held.truce > 0
	}

	private insist(push: number) {
		if (this.held.truce > 0) return
		this.push = Math.max(this.push, push)
		this.urge = 2
	}

	/** Finito di camminare: si riparte da dove si è davvero. */
	private stop() {
		this.act = null
		this.stuck = 0
		this.settle(this, this)
	}
	private retry: Act[] = []

	get busy() {
		return this.gesture !== null && this.gesture !== 'talk' && this.gesture !== 'wait' && this.gesture !== 'lift'
	}

	/** Messo in un punto da zero, senza strascichi. */
	place({ x, z }: Point, y: number) {
		const p = { x, z }
		Object.assign(this, p, { y })
		Object.assign(this.line, p)
	}

	private begin(reach: (a: Point, b: Point) => Point[]) {
		const act = (this.act = this.retry.shift() ?? (this.routine.next().value as Act))
		this.hidden = 'inside' in act
		this.gone = 0
		this.gesture = 'do' in act ? act.do : 'along' in act ? (act.gesture ?? null) : null
		if ('inside' in act) this.left = act.inside
		else if ('do' in act) this.left = act.secs
		else {
			// Chi ha dovuto scostarsi riprende il giro da dov'è.
			const away = 'along' in act ? Math.hypot(act.along[0].x - this.line.x, act.along[0].z - this.line.z) : 0
			this.lead = away > 0.05 ? away : 0
			// Per raggiungere il posto di lavoro si cammina e basta: l'attrezzo si usa da lì in poi.
			if (this.lead > 0.25) this.gesture = null
			this.course = new Course('to' in act ? reach({ ...this.line }, act.to) : this.lead ? [{ ...this.line }, ...('file' in act ? act.along.slice(1) : act.along)] : act.along)
		}
	}
}

/** Chi abita un porto: ognuno ha un mestiere, una casa e una giornata. */
export class Townsfolk {
	readonly group = new THREE.Group()
	readonly people: Person[] = []
	/** La fonderia, se il porto ne ha una. */
	private forge: Forge | null = null
	/** Il carrello, se il porto ha una miniera. */
	private cart: Minecart | null = null
	private forgeJob: 'work' | 'step' = 'work'
	/** Le foglie cadute davanti a una porta, in attesa della scopa. */
	private leaves: { x: number; z: number; since: number; turn: number }[] = []
	/** Chi aspetta compagnia per parlare, e chi gli sta andando incontro. */
	private readonly lonely = new Set<Person>()
	private readonly met = new Map<Person, Person>()
	private readonly crops: Crop[] = []
	private readonly sheaves: Sheaf[] = []
	private readonly homes: { door: Point; inner: Point; yaw: number; y: number; plants: { stand: Point; face: Point } | null }[]
	private readonly crowd: Crowd
	/** Chi sta tornando a ogni casa: gli si lascia libera la porta. */
	private readonly bound: Set<Person>[]
	/** Quando è uscito l'ultimo, da ogni casa. */
	private readonly left: number[]
	/** Quante persone stanno passando da ogni porta. */
	private readonly doors: number[]
	/** I ceppi su cui battono gli artigiani. */
	private readonly blocks: THREE.Matrix4[] = []
	private readonly good: GoodId | null
	private hour: Hour = { rest: false, working: { work: true, step: true }, ship: false }
	private clock = 0
	/** Secondi ancora da recuperare, e quando si è visto il porto l'ultima volta. */
	private behind = CATCH_UP
	private seen: number | null = null
	private readonly matrix = new THREE.Matrix4()
	private readonly flat = new THREE.Matrix4().makeRotationX(Math.PI / 2)

	constructor(private readonly quarter: Quarter, private readonly terrain: Terrain, materials: IslandMaterials, private readonly particles: Particles) {
		const { port, work, site, yaw, annex } = quarter
		this.homes = terrain.homes(quarter).filter(home => {
			// Una casa con la porta sull'acqua resta vuota: per rientrare si dovrebbe fare il giro dell'isola.
			const [side, ahead] = doorstep(home.seed)
			return terrain.ground(home) >= 0.35 && terrain.ground(facing(home, home.yaw, side, ahead + 2.2)) >= 0.35
		}).map(home => {
			const [side, ahead] = doorstep(home.seed)
			const { stand, face } = garden(home.seed)
			const beside = facing(home, home.yaw, ...stand)
			return { door: facing(home, home.yaw, side, ahead + 1.3), inner: facing(home, home.yaw, side, ahead - 0.15), yaw: home.yaw, y: terrain.ground(home), plants: terrain.free(beside) ? { stand: beside, face: facing(home, home.yaw, ...face) } : null }
		})
		// Senza case all'asciutto si dorme in magazzino.
		if (!this.homes.length) this.homes.push({ door: this.yard(), inner: this.yard(), yaw, y: terrain.ground(this.yard()), plants: null })
		this.doors = this.homes.map(() => 0)
		this.left = this.homes.map(() => -9)
		this.bound = this.homes.map(() => new Set())
		this.crowd = crowdOf(terrain)
		this.ground = { reach: this.reach, floor: this.floor, open: this.open, dry: this.tread, crowd: this.crowd }
		this.good = port.makes?.good ?? port.turns?.to ?? null

		for (const { kind, middle, base, yaw, seed, lift, area } of terrain.plots(quarter)) {
			const crop = new Crop(kind, middle, yaw, seed, base, lift, area, materials)
			this.crops.push(crop)
			this.group.add(crop.group)
			// Le file sono a punti diversi: qualcuna è appena falciata, qualcuna ricresce.
			crop.rows.forEach((_, row) => row < 6 && crop.started(row, 0, (3 - Math.floor(row / 2)) * 50))
		}
		const front = (side: number, ahead: number) => facing(site, yaw, side, ahead)
		if (this.crops.length) {
			for (let i = 0; i < 2; i++) this.hire(me => this.reap(me, i), 'field')
			for (let i = 0; i < 3; i++) this.hire(me => this.gather(me), 'field')
		} else if (work === 'lumber') {
			for (const at of terrain.stumps(quarter).slice(0, 3)) this.hire(me => this.chop(me, at), 'rough')
		} else if (work === 'spring') {
			for (let i = 0; i < 4; i++) this.hire(me => this.fetch(me, i % 2 ? front(4.4, 4.6) : front(-1.5 - i, 5.4), i % 2 ? front(6, 2.6) : front(-1, 0)))
		} else if (work === 'mine') {
			this.cart = new Minecart(new THREE.Matrix4().makeRotationY(yaw).setPosition(site.x, terrain.ground(site), site.z), port.makes?.good === 'nugget' ? 0xe6b840 : 0x8f7a68)
			for (const side of [-1, 1]) this.hire(me => this.dig(me, this.cart!, side), 'mine')
			for (const ahead of [-0.9, 0.9]) this.hire(me => this.scoop(me, this.cart!, front(SPILL.x - 1.5, SPILL.z + ahead), front(SPILL.x, SPILL.z)), 'mine')
			// Chi stacca la vena a cielo aperto batte sulla parete, accanto all'ingresso.
			this.hire(me => this.stand(me, 'pick', front(6, 3.1), front(4.8, 1.6), 'work', 0xb9c6cf), 'mine')
		} else if (work === 'craft') {
			const raw = port.turns ? [port.turns.from] : []
			if (this.good === 'ingot') this.smelt(site, yaw, raw, 'work', materials)
			else {
				this.bench(front(3.4, 6), yaw, 'work')
				this.bench(front(-5, 6.4), yaw, 'work')
				for (let i = 0; i < 3; i++) this.hire(me => this.supply(me, front(0.6 + i * 0.7, 6.4), front(0.6, 0), raw, this.good, 'work'))
			}
		} else if (work === 'lighthouse') {
			this.hire(me => this.stand(me, 'broom', facing(site, port.dockHeading, 2, 4), site, null))
			const mill = quarter.at(20, -11)
			if (this.good) for (let i = 0; i < 3; i++) this.hire(me => this.supply(me, facing(mill, yaw, i - 1, 4.4), mill, port.turns ? [port.turns.from] : [], this.good, 'work'))
		}
		if (annex && port.step) {
			const { step } = port
			const by = (side: number, ahead: number) => facing(annex.spot, yaw, side, ahead)
			const raw = Object.keys(step.from) as GoodId[]
			if (step.to === 'ingot' && port.levels.step) this.smelt(annex.spot, yaw, raw, 'step', materials)
			else {
				for (let i = 0; i < 2; i++) this.hire(me => this.supply(me, by(0.6 + i * 0.8, 6), annex.spot, raw, step.to, 'step'))
				if (port.levels.step) this.bench(by(-2.8, 6), yaw, 'step')
			}
		}
		if (port.shipyard)
			for (const [ahead, side] of [[-1, 3.8], [2, -3.8]]) this.hire(me => this.stand(me, 'hammer', this.dry(quarter.slip + ahead, SLIP_SIDE + side), quarter.at(quarter.slip + ahead, SLIP_SIDE), null), 'rough')
		for (let i = 0; i < 2; i++) this.hire(me => this.load(me, i), 'rough')
		this.hire(me => this.fish(me), 'rough')
		this.hire(me => this.sweep(me))
		for (let i = 0; i < 2; i++) this.hire(me => this.idle(me))
		for (let i = 0; i < 2; i++) this.hire(() => this.play(), 'child')
		// Ceppi e forme sono ostacoli nuovi.
		terrain.walks.forget()
	}

	/** Si chiama solo per i porti vicini a chi guarda: negli altri non si muove nessuno. */
	update(time: number, dt: number, hour: Hour, cast: Cast) {
		this.hour = hour
		if (this.seen !== null && time - this.seen > 3) this.behind = Math.min(CATCH_UP, time - this.seen)
		this.seen = time
		this.crowd.mark(time, this.people)
		if (this.behind > 0) {
			const start = performance.now()
			while (this.behind > 0 && performance.now() - start < CATCH_BUDGET) {
				this.tick(CATCH_STEP, false)
				this.behind -= CATCH_STEP
			}
			if (this.behind > 0) return
		}
		this.tick(dt, true)
		this.draw(cast)
		this.forge?.draw(cast, dt)
		this.cart?.draw(cast)
	}

	private tick(dt: number, live: boolean) {
		this.clock += dt
		for (const crop of this.crops) crop.update(this.clock, dt)
		this.cart?.tick(dt)
		this.forge?.tick(dt, this.hour.working[this.forgeJob])
		for (const person of this.people) person.update(dt, this.ground, live ? this.chip : null)
	}

	private draw(cast: Cast) {
		const { matrix } = this
		for (const person of this.people) if (!person.hidden) drawPerson(cast, person.look, person)
		this.doors.forEach((busy, i) => {
			const { inner, yaw, y } = this.homes[i]
			if (busy) cast.put('doorway', matrix.makeRotationY(yaw).setPosition(inner.x + Math.sin(yaw) * 0.15, y + 0.38, inner.z + Math.cos(yaw) * 0.15))
		})
		for (const block of this.blocks) cast.put('block', block)
		for (const { x, z, since, turn } of this.leaves) {
			// Cadono piano, dondolando.
			const high = Math.max(0, 1 - Math.max(0, this.clock - since) / 5)
			const drift = Math.sin(high * 9 + turn) * high * 0.5
			if (this.clock > since) cast.put('dead', matrix.makeRotationY(turn + high * 5).setPosition(x + drift, this.terrain.ground({ x, z }) + 0.05 + high * 3.2, z), DEAD[Math.floor(turn * 7) % DEAD.length])
		}
		if (!this.crops.length) return
		const { part, color, basket } = loadOf(this.crops[0].kind)
		for (const { x, z, yaw } of this.sheaves) {
			matrix.makeRotationY(yaw).setPosition(x, this.terrain.ground({ x, z }) + 0.36, z)
			if (basket) {
				cast.put('basket', matrix)
				cast.put(part, matrix, color)
			} else cast.put(part, matrix.multiply(this.flat), color)
		}
	}

	private readonly reach = (a: Point, b: Point) => this.terrain.walks.path(a, this.terrain.obstacles.free(b, ELBOWS))

	/** Dove si poggiano i piedi: il ponte del molo, il pavimento del magazzino oppure il terreno. */
	private readonly floor = (p: Point) => {
		const { port, depot } = this.quarter
		const { dock, dockHeading } = port
		const [sin, cos] = [Math.sin(dockHeading), Math.cos(dockHeading)]
		const [dx, dz] = [p.x - dock.x, p.z - dock.z]
		let ground = this.terrain.ground(p)
		if (this.cart) {
			// Dentro la galleria il pavimento sale.
			const { site, yaw } = this.quarter
			const [mx, mz] = [p.x - site.x, p.z - site.z]
			const deep = mx * Math.sin(yaw) + mz * Math.cos(yaw)
			if (deep < 2.3 && Math.abs(mx * Math.cos(yaw) - mz * Math.sin(yaw)) < 1.5) ground += climb(deep)
		}
		if (-(dx * sin + dz * cos) - 9 < 5.2 && Math.abs(dx * cos - dz * sin) < 1.8) return Math.max(ground, DECK)
		return depot && Math.hypot(p.x - depot.spot.x, p.z - depot.spot.z) < 2.4 ? ground + 0.22 : ground
	}

	private readonly open = ({ x, z }: Point, heading: number) => {
		const [sin, cos] = [Math.sin(heading), Math.cos(heading)]
		return [0, 0.8, 1.6].every(ahead => !this.terrain.obstacles.hit(x + sin * ahead - cos * RIGHT, z + cos * ahead + sin * RIGHT, ELBOWS + 0.2))
	}
	private readonly tread = (p: Point) => !this.terrain.obstacles.hit(p.x, p.z, 0.25) && this.floor(p) > 0.35
	private readonly ground: Ground

	private readonly chip = ({ x, y, z, heading, gesture }: Pose, color: number) => {
		const [sin, cos] = [Math.sin(heading), Math.cos(heading)]
		const r = () => Math.random() - 0.5
		if (gesture === 'can') return this.particles.add({ x: x + sin * 1.05, y: y + 1.05, z: z + cos * 1.05, vx: sin * 0.7 + r() * 0.5, vy: 0.2, vz: cos * 0.7 + r() * 0.5, gravity: 7, size: 0.055, life: 0.5, color })
		if (gesture === 'broom') {
			for (let i = 0; i < 3; i++) this.particles.add({ x: x + sin * 1.2 + r() * 0.7, y: y + 0.08, z: z + cos * 1.2 + r() * 0.7, vx: sin * 0.7 + r() * 0.5, vy: 0.2 + Math.random() * 0.3, vz: cos * 0.7 + r() * 0.5, drag: 1, size: 0.05, grow: 0.9, life: 0.7, color })
			return
		}
		for (let i = 0; i < 3; i++)
			this.particles.add({ x: x + sin * 1.2, y: y + 0.4, z: z + cos * 1.2, vx: r() * 3, vy: 2 + Math.random() * 1.5, vz: r() * 3, gravity: 12, size: 0.1, life: 0.45, color })
	}

	private hire(day: (me: Person) => Routine, trade: Trade = null) {
		const id = this.people.length
		const seed = this.quarter.port.id * 31 + id
		const me = new Person(lookOf(seed, trade), hash(seed, 5))
		const home = id % this.homes.length
		me.place(this.homes[home].inner, this.homes[home].y)
		me.routine = this.live(me, home, day)
		this.people.push(me)
		this.crowd.join(me)
	}

	/** La fonderia: chi porta il minerale, chi cola, chi svuota le forme sotto la tettoia e chi da lì porta tutto in magazzino. */
	private smelt(spot: Point, yaw: number, raw: GoodId[], job: 'work' | 'step', { solid }: IslandMaterials) {
		const forge = (this.forge = new Forge(new THREE.Matrix4().makeRotationY(yaw).setPosition(spot.x, this.terrain.ground(spot), spot.z), solid, this.particles))
		this.forgeJob = job
		// Canale e forme sono bassi, ma nessuno ci deve passare: scottano.
		for (let x = -3.4; x <= -0.6; x += 0.7) for (let z = 2.6; z <= 5.8; z += 0.8) this.terrain.obstacles.add({ ...forge.place(x, z), trunk: 0.5 })
		this.group.add(forge.metal, forge.flames)
		this.hire(me => this.supply(me, forge.place(-5.6, 6.6), forge.place(-4.8, 3), raw, null, job), 'fire')
		this.hire(me => this.stand(me, 'ladle', forge.place(-4.9, 5), forge.place(-3, 4.55), job), 'fire')
		this.hire(me => this.unmold(me, forge), 'fire')
		for (let i = 0; i < 2; i++) this.hire(me => this.clear(me, forge, i), 'fire')
	}

	/** Un artigiano al suo ceppo, di fianco alla bottega. */
	private bench(spot: Point, yaw: number, job: 'work' | 'step') {
		this.terrain.obstacles.add({ ...spot, trunk: 0.45 })
		this.blocks.push(new THREE.Matrix4().makeRotationY(yaw).setPosition(spot.x, this.terrain.ground(spot), spot.z))
		this.hire(me => this.stand(me, 'hammer', facing(spot, yaw, 0, ANVIL.ahead), spot, job), 'fire')
	}

	/** La vita di una persona: di giorno il suo mestiere, di notte a casa. */
	private *live(me: Person, home: number, day: (me: Person) => Routine): Routine {
		const { door, inner } = this.homes[home]
		for (;;) {
			// Ognuno si sveglia con i suoi tempi.
			yield { inside: 1 + me.luck * 14, until: () => !this.hour.rest && this.vacant(home) }
			yield* this.cross(me, home, [inner, door])
			while (!this.hour.rest) yield* day(me)
			yield { do: 'wait', secs: me.luck * 6 }
			yield* this.knock(me, home)
			me.load = null
			yield* this.cross(me, home, [this.within(me, home) ? { x: me.x, z: me.z } : door, inner])
		}
	}

	/** Si può uscire: davanti non c'è nessuno, e nessuno sta per entrare. */
	private vacant(home: number) {
		const { door, inner } = this.homes[home]
		// Se un altro ha appena avuto il permesso di uscire, si aspetta che sia fuori.
		if (this.clock - this.left[home] < 2) return false
		const free = [inner, door].every(p => this.crowd.vacant(p, 0.45)) && ![...this.bound[home]].some(o => !o.hidden && Math.hypot(o.x - door.x, o.z - door.z) < 4)
		if (free) this.left[home] = this.clock
		return free
	}

	/** Torna a casa e aspetta che la porta sia libera. */
	private *knock(me: Person, home: number): Routine {
		const { door, yaw } = this.homes[home]
		this.bound[home].add(me)
		// È notte: si affretta il passo, anche perché i campi possono essere lontani.
		yield { to: facing(door, yaw, 0, 0.9), pace: this.hour.rest ? PACES.late : undefined }
		// Chi facendo posto è finito nel vano della porta entra per primo: da lì non potrebbe scansarsi.
		while (this.doors[home] && !this.within(me, home)) yield { do: 'wait', secs: 0.4, face: door }
	}

	/** Ha già passato la soglia? */
	private within(me: Point, home: number) {
		const { door, inner } = this.homes[home]
		const [dx, dz] = [inner.x - door.x, inner.z - door.z]
		const [ax, az] = [me.x - door.x, me.z - door.z]
		const long = Math.hypot(dx, dz)
		return (ax * dx + az * dz) / long > 0.15 && Math.abs(ax * dz - az * dx) / long < 0.6
	}

	/** Passa dalla porta di casa, che resta aperta finché serve. */
	private *cross(me: Person, home: number, along: Point[]): Routine {
		this.doors[home]++
		yield { along, pace: 1.3, file: true }
		this.doors[home]--
		this.bound[home].delete(me)
	}

	/** Un punto del paese all'asciutto: dove la costa rientra si va verso l'interno. */
	private dry(inland: number, side: number) {
		let spot = this.quarter.at(inland, side)
		for (let more = 1; more < 24 && this.terrain.ground(spot) < DRY; more++) spot = this.quarter.at(inland + more, side)
		return spot
	}

	private yard() {
		return this.quarter.depot?.yard ?? this.dry(18, 3)
	}

	/** Entra in magazzino, posa ciò che ha in mano e prende `take`. */
	private *store(me: Person, take: Load | null): Routine {
		// Calata la sera le consegne aspettano il mattino.
		if (this.hour.rest) return
		const { depot } = this.quarter
		if (!depot) {
			yield { to: this.yard() }
			yield { do: 'lift', secs: 1.6 }
			me.load = take
			return
		}
		// Una corsia per entrare e una per uscire: dentro si posa da una parte e si prende dall'altra, uno alla volta.
		const at = (side: number, ahead: number) => facing(depot.spot, depot.yaw, side * GATE, ahead)
		const { line, busy } = this.crowd.queue(depot)
		// Chi trova altri davanti fa la fila lungo la facciata, e avanza quando tocca a lui.
		const slot = (i: number) => at(3.4 + i * 1.35, 3.7)
		if (this.crowd.awake(line).length || this.crowd.awake(busy).length > 2) yield { to: slot(this.crowd.awake(line).length) }
		line.add(me)
		let waits = 0
		for (let place = -1; ; ) {
			const now = this.crowd.awake(line).indexOf(me)
			if (now <= 0 && this.crowd.awake(busy).length < 3) break
			if (now !== place && place >= 0) yield { to: slot(now) }
			else {
				yield { do: 'wait', secs: 0.5, face: at(0, 3) }
				// Di sera non si aspetta all'infinito: la consegna si fa domani.
				if (this.hour.rest && ++waits > 50) return void line.delete(me)
			}
			place = now
		}
		line.delete(me)
		busy.add(me)
		yield { to: at(1, 3.7) }
		yield { along: [at(1, 3.4), at(1, 0.2)], file: true }
		if (me.load) {
			me.load = null
			yield { do: 'lift', secs: 1.8, face: at(1, -3), firm: true }
		}
		yield { along: [at(1, 0.2), at(-1, 0.2)], file: true }
		if (take) {
			yield { do: 'lift', secs: 1.6, face: at(-1, -3), firm: true }
			me.load = take
		}
		yield { along: [at(-1, 0.2), at(-1, 3.4)], file: true }
		busy.delete(me)
	}

	/** Senza lavoro c'è sempre qualcosa da fare: le piante di casa, la spesa, due chiacchiere se c'è con chi. */
	private *idle(me: Person): Routine {
		// Calata la sera non si comincia più niente: si va a casa.
		if (this.hour.rest) return
		const host = [...this.lonely].find(p => p !== me)
		if (host) {
			this.lonely.delete(host)
			this.met.set(host, me)
			yield { to: { x: host.x + 0.9, z: host.z + 0.6 } }
			this.met.delete(host)
			return yield { do: 'talk', secs: 12, face: host }
		}
		const mine = this.people.indexOf(me) % this.homes.length
		const home = this.homes[mine]
		const luck = Math.random()
		if (luck < 0.45 && home.plants) {
			yield { to: home.plants.stand }
			return yield { do: 'can', secs: 8 + me.luck * 5, face: home.plants.face, chips: DROPS }
		}
		if (luck < 0.8) {
			yield* this.store(me, loadOf('food'))
			if (this.hour.rest) return
			yield* this.knock(me, mine)
			yield* this.cross(me, mine, [home.door, home.inner])
			me.load = null
			yield { inside: 6 + me.luck * 10, until: () => this.vacant(mine) }
			return yield* this.cross(me, mine, [home.inner, home.door])
		}
		yield { to: this.dry(12 + me.luck * 9, me.luck < 0.5 ? 3.8 : -3.2) }
		this.lonely.add(me)
		for (let i = 0; i < 6 && this.lonely.has(me); i++) yield { do: 'wait', secs: 1 }
		if (this.lonely.delete(me)) return
		// Qualcuno sta arrivando: lo si aspetta e si chiacchiera guardandosi in faccia.
		const guest = this.met.get(me)
		while (guest && this.met.has(me)) yield { do: 'wait', secs: 0.5, face: guest }
		yield { do: 'talk', secs: 12, face: guest }
	}

	/** Falcia due file per volta camminandoci in mezzo, e lascia i covoni dietro di sé. */
	private *reap(me: Person, turn: number): Routine {
		if (!this.hour.working.work) return yield* this.idle(me)
		const waiting = this.sheaves.filter(s => !s.taken).length
		if (waiting >= PILE) return yield* this.gather(me)
		// Prima il campo suo, poi quelli degli altri.
		for (let k = 0; k < this.crops.length; k++) {
			const crop = this.crops[(turn + k) % this.crops.length]
			const row = crop.rows.findIndex((_, row) => row % 2 === 0 && crop.ripe(row) && crop.ripe(row + 1) && !this.claimed.has(`${this.crops.indexOf(crop)},${row}`))
			if (row < 0) continue
			const claim = `${this.crops.indexOf(crop)},${row}`
			this.claimed.add(claim)
			const reach = [row, row + 1].flatMap(r => (crop.rows[r] ?? []).map(plant => plant.x))
			const z = crop.rowAt(row + 0.5)
			const [low, high] = [Math.min(...reach), Math.max(...reach)]
			const back = this.nearer(me, crop) > 0
			const way = back ? -1 : 1
			const cotton = crop.kind === 'cotton'
			const ahead = cotton ? 0.5 : BLADE
			// Ci si ferma quando la lama arriva sull'ultima pianta, non quando ci arrivano i piedi.
			const spot = (side: number, at?: number) => {
				const p = crop.margin(side, at)
				return crop.world(p.x, p.z)
			}
			const start = crop.margin(-way).x
			const stop = (back ? low : high) - way * (ahead - 0.15)
			yield { to: spot(-way) }
			yield { along: [spot(-way), spot(-way, z)] }
			let cut = start
			const long = high - low
			let dropped = 0
			yield {
				along: [crop.world(start, z), crop.world(stop, z)], pace: PACES.reap * (cotton ? 0.8 : 1), gesture: cotton ? 'gather' : 'scythe',
				each: gone => {
					const edge = start + way * (gone + ahead * Math.min(1, gone))
					if (Math.abs(edge - cut) > 0.12) {
						for (const r of [row, row + 1]) crop.reap(r, cut, edge, this.clock)
						cut = edge
					}
					// Due covoni per fila, di lato a dove è già passato.
					if (dropped < 2 && gone > long * (dropped ? 0.8 : 0.4)) {
						dropped++
						const local = { x: start + way * (gone - 1), z: z - 0.5 }
						this.sheaves.push({ ...crop.world(local.x, local.z), crop, local, yaw: hash(gone, row) * 6, taken: false })
					}
				},
			}
			for (const r of [row, row + 1]) crop.reap(r, crop.area.x0, crop.area.x1 + 0.2, this.clock)
			this.claimed.delete(claim)
			yield { do: 'wait', secs: 1.5 + me.luck * 2 }
			return yield { along: [crop.world(stop, z), spot(way, z), spot(way)] }
		}
		yield* this.idle(me)
	}
	private readonly claimed = new Set<string>()

	/** Da che capo di un campo conviene entrare: -1 o 1. */
	private nearer(me: Person, crop: Crop) {
		const [a, b] = [-1, 1].map(side => crop.world(crop.margin(side).x, crop.margin(side).z))
		return Math.hypot(a.x - me.x, a.z - me.z) < Math.hypot(b.x - me.x, b.z - me.z) ? -1 : 1
	}

	/** Raccoglie il covone più vicino e lo porta in magazzino. */
	private *gather(me: Person): Routine {
		if (!this.hour.working.work) return yield* this.idle(me)
		const free = this.sheaves.filter(s => !s.taken)
		if (!free.length) return yield { do: 'wait', secs: 3 }
		const sheaf = free.reduce((a, b) => (Math.hypot(a.x - me.x, a.z - me.z) < Math.hypot(b.x - me.x, b.z - me.z) ? a : b))
		sheaf.taken = true
		const { crop, local } = sheaf
		const edge = crop.margin(local.x * 2 < crop.area.x0 + crop.area.x1 ? -1 : 1)
		const way = [crop.world(edge.x, edge.z), crop.world(edge.x, local.z + 0.5), crop.world(local.x, local.z + 0.6)]
		yield { to: way[0] }
		yield { along: way }
		yield { do: 'lift', secs: 1.4, face: sheaf }
		this.sheaves.splice(this.sheaves.indexOf(sheaf), 1)
		me.load = loadOf(this.good ?? 'grain')
		yield { along: [...way].reverse(), pace: PACES.laden }
		yield* this.store(me, null)
	}

	/** Spacca un tronco, poi se lo porta via in spalla. */
	private *chop(me: Person, at: Point): Routine {
		if (!this.hour.working.work) return yield* this.idle(me)
		yield { to: { x: at.x + 1.1, z: at.z + 0.7 } }
		yield { do: 'axe', secs: 16 + me.luck * 8, face: at, chips: 0xe3bd82 }
		yield { do: 'lift', secs: 1.5, face: at }
		me.load = loadOf(this.good ?? 'wood')
		yield* this.store(me, null)
	}

	/** Riempie un secchio o una cesta in un punto, e porta tutto in magazzino. */
	private *fetch(me: Person, spot: Point, face: Point): Routine {
		if (!this.hour.working.work) return yield* this.idle(me)
		yield { to: spot }
		yield { do: 'gather', secs: 5 + me.luck * 3, face }
		me.load = loadOf(this.good ?? 'water')
		yield* this.store(me, null)
	}

	/** Aspetta il compagno: il carrello si muove solo in due. */
	private *together(me: Person, cart: Minecart, inside: boolean, face?: Point): Routine {
		const now = cart.arrive(me, this.hour.working.work)
		while (cart.beat === now) {
			// Se il compagno non arriva, perché si è fatta notte, si torna fuori.
			if (inside && !this.hour.working.work) {
				cart.leave(me)
				return
			}
			yield inside ? { inside: 0.1 } : { do: 'wait', secs: 0.1, face, firm: true }
		}
	}

	/** Entra a piedi nella galleria, scava al buio ed esce con il compagno spingendo il carrello pieno; poi lo riporta dentro. */
	private *dig(me: Person, cart: Minecart, side: number): Routine {
		if (!this.hour.working.work) return yield* this.idle(me)
		const { site, yaw } = this.quarter
		const at = (x: number, z: number) => facing(site, yaw, side * x, z)
		/** Quanto si sta dietro al carrello, e di lato. */
		const [back, half] = [1.55, 0.44]
		const deep = [at(1.12, -3), at(half, RAILS.in - back)]
		yield { to: at(1.12, 6) }
		yield { along: [at(1.12, 6), ...deep], pace: 1.5 }
		for (let trip = 0; trip < 4; trip++) {
			yield { inside: 5 + me.luck * 2 }
			const beat = cart.beat
			yield* this.together(me, cart, true)
			if (cart.beat === beat || !cart.more) break
			cart.full = 1
			yield { along: [at(half, RAILS.in - back), at(half, STOP - back)], pace: 1.15, gesture: 'push', each: gone => (cart.z = Math.max(cart.z, RAILS.in + gone)) }
			yield* this.together(me, cart, false, at(0, STOP))
			cart.tip()
			yield { do: 'push', secs: TIPPING, face: at(0, STOP) }
			// Un giro attorno al carrello, e lo si riporta dentro spingendo dall'altra parte.
			yield { along: [at(half, STOP - back), at(1.25, STOP - 1.1), at(1.25, STOP + 1.1), at(half, STOP + back)] }
			yield* this.together(me, cart, false, at(0, STOP))
			yield { along: [at(half, STOP + back), at(half, RAILS.in + back)], pace: 1.3, gesture: 'push', each: gone => (cart.z = Math.min(cart.z, STOP - gone)) }
			yield { along: [at(half, RAILS.in + back), at(half, RAILS.in - back)] }
		}
		yield { along: [at(half, RAILS.in - back), at(1.12, -3), at(1.12, 6)], pace: 1.5 }
		yield { to: at(3.4, 7.5) }
		yield { do: 'wait', secs: 5 + me.luck * 5 }
	}

	/** Prende il minerale dal mucchio accanto ai binari e lo porta in magazzino. */
	private *scoop(me: Person, cart: Minecart, spot: Point, face: Point): Routine {
		if (!this.hour.working.work) return yield* this.idle(me)
		if (Math.hypot(me.x - spot.x, me.z - spot.z) > 0.5) yield { to: spot }
		if (cart.heap < 1) return yield { do: 'wait', secs: 1.5, face }
		yield { do: 'gather', secs: 3.5 + me.luck * 2, face }
		if (cart.heap < 1) return
		cart.heap--
		me.load = loadOf(this.good ?? 'iron')
		yield* this.store(me, null)
	}

	/** Lavora fermo al suo posto, e ogni tanto tira il fiato. */
	private *stand(me: Person, gesture: Gesture, spot: Point, face: Point, job: 'work' | 'step' | null, chips?: number): Routine {
		if (job && !this.hour.working[job]) return yield* this.idle(me)
		if (Math.hypot(me.x - spot.x, me.z - spot.z) > 0.5) yield { to: spot }
		yield { do: gesture, secs: 8 + me.luck * 9, face, chips }
		yield { do: 'wait', secs: 2 + me.luck * 2, face }
	}

	/** Toglie dalle forme i lingotti freddi e li accatasta sotto la tettoia. */
	private *unmold(me: Person, forge: Forge): Routine {
		const [corner, inside] = [forge.place(0.7, 6.7), forge.place(INGOTS.x - 0.5, INGOTS.z + 1.75)]
		const bend = forge.place(1.2, 3.4)
		const pile = forge.place(INGOTS.x, INGOTS.z)
		const mold = forge.full ? null : forge.ready()
		if (mold === null) {
			// Mentre il metallo si raffredda non c'è da avere fretta.
			if (Math.hypot(me.x - corner.x, me.z - corner.z) > 1) yield { to: corner }
			return yield { do: 'wait', secs: 1.5, face: forge.place(-2, 5.4) }
		}
		const [stand, face] = [forge.place(MOLDS[mold], 6.8), forge.place(MOLDS[mold], 5.4)]
		if (Math.hypot(me.x - corner.x, me.z - corner.z) > 1) yield { to: corner }
		yield { along: [{ x: me.x, z: me.z }, stand] }
		yield { do: 'lift', secs: 1.2, face }
		forge.take(mold)
		me.load = INGOT
		yield { do: 'wait', secs: 0.4, face }
		yield { along: [stand, corner, bend, inside], pace: 1.7 }
		yield { do: 'lift', secs: 0.9, face: pile }
		me.load = null
		forge.pile++
		yield { along: [inside, bend, corner] }
	}

	/** Dalla tettoia al magazzino, un lingotto per volta. */
	private *clear(me: Person, forge: Forge, i: number): Routine {
		if (!forge.pile) return yield* this.idle(me)
		const [street, inside] = [forge.place(5.4 + i * 0.8, 5.4), forge.place(INGOTS.x + 0.7 + i * 0.5, INGOTS.z + 1.8)]
		yield { to: street }
		yield { along: [street, inside] }
		yield { do: 'lift', secs: 1.3, face: forge.place(INGOTS.x, INGOTS.z) }
		if (forge.pile) {
			forge.pile--
			me.load = INGOT
		}
		yield { along: [inside, street] }
		if (me.load) yield* this.store(me, null)
	}

	/** Porta gli ingredienti dal magazzino alla bottega, e il prodotto dalla bottega al magazzino. */
	private *supply(me: Person, spot: Point, face: Point, from: GoodId[], to: GoodId | null, job: 'work' | 'step'): Routine {
		if (!this.hour.working[job]) return yield* this.idle(me)
		yield* this.store(me, from.length ? loadOf(from[Math.floor(this.clock) % from.length]) : null)
		yield { to: spot }
		if (me.load) {
			yield { do: 'lift', secs: 1.5, face }
			me.load = null
		}
		yield { do: 'talk', secs: 3 + me.luck * 3, face }
		if (!to) return
		yield { do: 'lift', secs: 1.5, face }
		me.load = loadOf(to)
	}

	/** Al molo si portano le merci solo se c'è una nave da caricare. */
	private *load(me: Person, i: number): Routine {
		if (!this.hour.ship) return yield* this.idle(me)
		yield* this.store(me, loadOf(this.good ?? 'food'))
		const lane = i % 2 ? 0.35 : -0.25
		const pier = [4.6, -9 + i * 2].map(inland => this.quarter.at(inland, lane))
		yield { to: pier[0] }
		// Arrivati quando è già sera, non si comincia.
		if (this.hour.rest) return
		yield { along: pier }
		yield { do: 'lift', secs: 1.8, face: this.quarter.at(-9 + i * 2, 6) }
		me.load = null
		yield { along: [...pier].reverse() }
	}

	private *fish(me: Person): Routine {
		const pier = [4.6, -11.9].map(inland => this.quarter.at(inland, 0.75))
		yield { to: pier[0] }
		// Arrivati quando è già sera, non si comincia.
		if (this.hour.rest) return
		yield { along: pier }
		for (let i = 0; i < 6 && !this.hour.rest; i++) yield { do: 'rod', secs: 12, face: this.quarter.at(-30, 0.75) }
		yield { along: [...pier].reverse() }
		yield* this.idle(me)
	}

	/** Spazza davanti a una porta: raduna le foglie cadute in un mucchio, lo raccoglie e lo porta via. */
	private *sweep(me: Person): Routine {
		// Meglio le porte girate verso chi guarda: dietro alle case il suo lavoro non si vedrebbe.
		const open = this.homes.filter(home => Math.cos(home.yaw - Math.PI / 4) > 0.3)
		const doors = open.length ? open : this.homes
		const { door, yaw } = doors[Math.floor(Math.random() * doors.length)]
		const at = (side: number, ahead = 0.5) => facing(door, yaw, side, ahead)
		const [from, to] = [-2.6, 1.8]
		const since = this.clock
		this.leaves = Array.from({ length: FALLEN }, () => ({ ...at(from + 0.8 + Math.random() * (to - from), 0.5 + (Math.random() - 0.5) * 1.5), since: since + Math.random() * 5, turn: Math.random() * 6 }))
		yield { to: at(from) }
		yield {
			along: [at(from), at(to)], pace: 0.32, gesture: 'broom', chips: DUST,
			each: gone => {
				// Le foglie arrivate sotto la scopa vengono spinte avanti, tutte insieme.
				const edge = from + gone + 0.95
				for (const leaf of this.leaves) {
					const [dx, dz] = [leaf.x - door.x, leaf.z - door.z]
					const [side, ahead] = [dx * Math.cos(yaw) - dz * Math.sin(yaw), dx * Math.sin(yaw) + dz * Math.cos(yaw)]
					const front = edge + (leaf.turn % 1) * 0.35
					if (side < front) Object.assign(leaf, at(front, 0.5 + (ahead - 0.5) * 0.985))
				}
			},
		}
		yield { do: 'lift', secs: 2, face: at(to + 1) }
		this.leaves = []
		me.load = LITTER
		yield { to: this.dry(26, 11) }
		me.load = null
		yield { do: 'lift', secs: 1.6 }
	}

	private *play(): Routine {
		const spot = this.dry(8 + Math.random() * 12, (Math.random() - 0.5) * 8)
		yield { to: spot, pace: PACES.run }
		if (Math.random() < 0.5) yield { do: 'wait', secs: 1 + Math.random() * 3 }
	}
}
