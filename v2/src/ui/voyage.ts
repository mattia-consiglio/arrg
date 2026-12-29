import { boundsOf, seaAt } from '../sim/chart'
import { CATEGORIES, NO_GOODS, pointsFor, statsFor, type WarshipId } from '../sim/data'
import { Game, SEA_CELLS, type SavedGame } from '../sim/game'
import { DAWN_HOUR, DAY } from '../sim/monsters'
import { nextRandom } from '../sim/random'
import type { BeastId, CategoryId, Circle, GoodId, Point, Ship, Stop } from '../sim/types'
import { FOG_CELL } from '../sim/vision'

/** Il mondo dello stress test: sempre questo, qualunque partita abbia chi gioca. */
const SEED = 21
/** Secondi: il gioco avanza a passi tutti uguali, così va allo stesso modo a 30 come a 144 fotogrammi al secondo. */
export const STEP = 1 / 60
/** Un fotogramma lunghissimo non fa saltare un pezzo di viaggio. */
const MOST = 0.1
const LEVEL = 10
const HOME = 1
const LIGHTHOUSE = 4
/** Dal molo al centro del villaggio. */
const VILLAGE = 22
/** Il banco di nebbia che la nave attraversa di notte. */
const FOG = { x: [-190, -45], z: [120, 330] }

/** Le navi della parata, dalla più piccola alla più grande, e la loro fila: abbastanza lontane da girarci attorno. */
const PARADE: [CategoryId, number][] = [['flagship', 1], ['cargo', 3], ['bomb', 5], ['ward', 7], ['flagship', 10], ['boss', 10]]
export const GAP = 40
export const berth = (i: number): Point => ({ x: 255, z: 90 + i * GAP })
/** Dove guarda la prua: di traverso rispetto alla fila. */
export const ABEAM = Math.PI / 2
/** Secondi: quanto la telecamera libera dedica a ogni nave, a ogni porto e all'isola vista dall'alto. */
export const PER_SHIP = 8
export const PER_PORT = 9
export const OVERVIEW = 4

/** Un posto fermo, o la nave ovunque sia. */
type Place = Point | 'nave'
/** A che secondo della scena, dove guarda la telecamera e quanti metri di mare si vedono. */
type Shot = [at: number, place: Place, height: number]

/** Ciò che inquadra la telecamera libera: un'isola coi suoi porti, un paese al tramonto, dei porti di notte, o le navi in fila. */
export type Film = { kind: 'isola'; id: number; ports: number[] } | { kind: 'tramonto'; port: number } | { kind: 'notte'; ports: number[] } | { kind: 'navi'; back: boolean }

export interface Scene {
	name: string
	seconds: number
	/** Ora all'inizio e alla fine, contate dal primo giorno. */
	hours: [from: number, to: number]
	/** Scena cinematografica: la gira `Director`, da angoli e distanze che nel gioco non esistono. */
	film?: Film
	/** Comincia con uno stacco. */
	cut?: boolean
	/** Tappe della telecamera del gioco: tra l'una e l'altra il movimento non si ferma e non fa angoli. */
	shots?: Shot[]
	/** Lo stesso, per la mappa. */
	map?: Shot[]
	/** Ciò che succede a un certo secondo. */
	cues?: [at: number, act: () => void][]
	/** La telecamera scorre: si misura se il movimento è regolare. */
	pans?: boolean
}

/** Una partita che esiste solo per lo stress test: una flotta, quattro porti, tre rotte, e un pezzo di mare mai visto. */
export function voyageGame() {
	const { x, z } = boundsOf(1)
	const explored = Uint8Array.from({ length: SEA_CELLS ** 2 }, (_, i) => {
		const at = { x: x + ((i % SEA_CELLS) + 0.5) * FOG_CELL, z: z + (Math.floor(i / SEA_CELLS) + 0.5) * FOG_CELL }
		const inFog = at.x > FOG.x[0] && at.x < FOG.x[1] && at.z > FOG.z[0] && at.z < FOG.z[1]
		return Number(!inFog && at.x < 330 && at.z > -430)
	})
	const { ports } = new Game(SEED).world
	const dock = (id: number) => ports.find(p => p.id === id)!.dock
	const afloat = (category: CategoryId, level: number, at: Point) => {
		const points = pointsFor(category, level)
		return { ...at, heading: 0, level, points, hp: statsFor({ category, level, points }).maxHp }
	}
	const stop = (portId: number, load: GoodId | null): Stop => ({ portId, deliver: 'auto', load, via: [] })
	const route = (level: number, from: number, to: number) => ({
		stops: [stop(from, 'food'), stop(to, null)], next: 1, earned: 0, renew: true,
		ship: { ...afloat('cargo', level, dock(from)), gear: { hull: 0, guns: 0, sails: 0, armour: 0 }, cargo: { ...NO_GOODS, food: 20 } },
	})
	const mate = (category: WarshipId, level: number, i: number) => ({ ...afloat(category, level, { x: dock(HOME).x - 14 - i * 9, z: dock(HOME).z + (i % 2 ? 16 : -16) }), category, post: { kind: 'follow' as const, id: 0 } })
	const saved: SavedGame = {
		map: SEED,
		seas: [{ number: 1, map: SEED, generated: true, beaten: false, lairs: [], explored }],
		player: {
			...afloat('flagship', LEVEL, dock(HOME)),
			gold: 1e6, xp: 0, mood: 90, freeRespec: false, dockPort: HOME,
			gear: { hull: 0, guns: 0, sails: 0, armour: 0 },
			cargo: { ...NO_GOODS, food: 20, water: 20, rum: 10 },
		},
		ports: [HOME, 5, 9, LIGHTHOUSE].map(id => ({ id, chest: 0, stock: { ...NO_GOODS, food: 30 }, levels: { store: 5, work: 5, step: 3, tower: 4 }, garrison: { ward: 1, bomb: 1, level: 4, losses: 0 } })),
		routes: [route(4, HOME, 5), route(6, 5, 9), route(8, 9, LIGHTHOUSE)],
		fleet: [mate('ward', 7, 0), mate('bomb', 6, 1), mate('ward', 4, 2)],
	}
	return new Game(SEED, saved)
}

/** Il caso della grafica (gente, fumo, onde) riparte sempre dallo stesso punto. Restituisce come rimettere quello vero. */
export function loadedDice() {
	const real = Math.random
	const state = { seed: SEED }
	Math.random = () => nextRandom(state)
	return () => void (Math.random = real)
}

/** Una curva che passa per tutti i punti senza mai superarli: due tappe uguali di fila sono una sosta. */
export function glide(times: number[], values: number[], t: number) {
	const last = times.length - 1
	if (t <= times[0]) return values[0]
	if (t >= times[last]) return values[last]
	const i = times.findIndex((_, n) => t < times[n + 1])
	const slope = (n: number) => (values[n + 1] - values[n]) / (times[n + 1] - times[n])
	const tangent = (n: number) => {
		if (n === 0 || n === last) return 0
		const [a, b] = [slope(n - 1), slope(n)]
		return a * b <= 0 ? 0 : (2 * a * b) / (a + b)
	}
	const long = times[i + 1] - times[i]
	const u = (t - times[i]) / long
	const [u2, u3] = [u * u, u ** 3]
	return (2 * u3 - 3 * u2 + 1) * values[i] + (u3 - 2 * u2 + u) * long * tangent(i) + (3 * u2 - 2 * u3) * values[i + 1] + (u3 - u2) * long * tangent(i + 1)
}

/** Le tappe di tutte le scene in fila, coi secondi contati dall'inizio del viaggio. */
class Track {
	private readonly times: number[]
	constructor(private readonly shots: Shot[]) {
		this.times = shots.map(([at]) => at)
	}

	at(t: number, ship: Point) {
		const { times, shots } = this
		// Bastano le tappe vicine: due prima e due dopo.
		const next = times.findIndex(s => s > t)
		const from = Math.max(0, (next < 0 ? times.length : next) - 2)
		const near = shots.slice(from, from + 4)
		const beats = near.map(([at]) => at)
		const places = near.map(([, place]) => (place === 'nave' ? ship : place))
		return {
			x: glide(beats, places.map(p => p.x), t),
			z: glide(beats, places.map(p => p.z), t),
			height: Math.exp(glide(beats, near.map(([, , h]) => Math.log(h)), t)),
		}
	}
}

/**
 * Il viaggio dello stress test, scena per scena: chi naviga dove, chi attacca chi e che cosa inquadra la telecamera.
 * Non sa nulla di grafica, e a ogni prova va nello stesso identico modo.
 */
export class Voyage {
	readonly scenes: Scene[]
	/** A che secondo comincia ogni scena. */
	readonly starts: number[]
	readonly seconds: number
	/** Secondi di viaggio passati. */
	time = 0
	scene = 0
	mapOpen = false
	private rest = 0
	private readonly cues: [at: number, act: () => void][]
	private readonly takes: { from: number; track: Track }[]
	private readonly chart: Track
	/** Dove deve ancora passare la nave, in fila. */
	private legs: (Point | number)[] = []
	/** Dov'è la nave, o dov'è affondata. */
	private spot: Point = { x: 0, z: 0 }
	/** Un passo fa. */
	private was: Point = { x: 0, z: 0 }
	private lost = false
	private foes: { ship: Ship; until: number }[] = []
	private readonly before = new Map<Ship, Point & { heading: number }>()

	constructor(readonly game: Game) {
		this.track()
		this.was = this.spot
		this.scenes = this.plan()
		this.starts = this.scenes.map((_, i) => this.scenes.slice(0, i).reduce((sum, s) => sum + s.seconds, 0))
		this.seconds = this.scenes.reduce((sum, s) => sum + s.seconds, 0)
		const inRow = <T extends [number, ...unknown[]]>(pick: (scene: Scene) => T[] | undefined) =>
			this.scenes.flatMap((scene, i) => (pick(scene) ?? []).map(([at, ...rest]) => [this.starts[i] + at, ...rest] as unknown as T))
		this.cues = inRow(s => s.cues).sort((a, b) => a[0] - b[0])
		// Ogni stacco comincia una ripresa nuova.
		const takes: { from: number; shots: Shot[] }[] = []
		this.scenes.forEach(({ shots, cut }, i) => {
			if (!shots) return
			if (cut || !takes.length) takes.push({ from: this.starts[i], shots: [] })
			takes[takes.length - 1].shots.push(...shots.map(([at, ...rest]): Shot => [this.starts[i] + at, ...rest]))
		})
		this.takes = takes.map(({ from, shots }) => ({ from, track: new Track(shots) }))
		this.chart = new Track(inRow(s => s.map))
		this.toughen(1)
		this.shine()
	}

	/** Un punto del villaggio di un porto: metri dal molo verso terra, e di lato. */
	private town(id: number, inland = VILLAGE, side = 0): Point {
		const { dock, dockHeading: a } = this.game.world.ports.find(p => p.id === id)!
		return { x: dock.x - Math.sin(a) * inland + Math.cos(a) * side, z: dock.z - Math.cos(a) * inland - Math.sin(a) * side }
	}

	private plan(): Scene[] {
		const island = (id: number) => this.game.world.islands.find(i => i.id === id)!.center
		const go = (...legs: (Point | number)[]) => () => {
			this.legs = legs
			// La rotta di prima non vale più.
			if (this.game.player) this.game.player.path = []
		}
		const map = (open: boolean) => () => void (this.mapOpen = open)
		const tough = (share: number) => () => this.toughen(share)
		const [near, wide] = [7, 75]
		/** La via del paese, che sta più in alto del mare: per averla al centro si guarda un po' più in là. */
		const street = (inland: number) => {
			const { x, z } = this.town(HOME, inland, 1)
			return { x: x - 3.2, z: z - 3.2 }
		}
		/** Identica all'inizio e alla fine. */
		const dawn = (name: string, day: number): Scene => ({
			name, seconds: 16, pans: true, cut: true, hours: [day * 24 + 6.4, day * 24 + 8],
			shots: [[0, street(11), near], [6, street(20), near], [11, street(29), 9], [16, street(20), 14]],
		})
		const isle = (name: string, id: number, ports: number[], hours: [number, number]): Scene => ({ name, hours, seconds: OVERVIEW + ports.length * PER_PORT, film: { kind: 'isola', id, ports } })
		const row = (name: string, back: boolean, hours: [number, number]): Scene => ({
			name, hours, seconds: PARADE.length * PER_SHIP, film: { kind: 'navi', back },
			cues: back ? [[PARADE.length * PER_SHIP - 0.1, () => this.dismiss()]] : [[0, () => this.muster()]],
		})
		return [
			dawn('alba al porto, la gente da vicino', 0),
			{
				name: 'la nave salpa e la visuale si alza', seconds: 12, hours: [8, 9],
				cues: [[0, go(
					{ x: -58, z: 10 }, { x: -30, z: -45 }, { x: 40, z: -80 }, { x: 60, z: -140 }, { x: -20, z: -165 }, { x: -110, z: -150 }, { x: -175, z: -120 }, { x: -120, z: -100 },
					{ x: -50, z: -120 }, { x: 20, z: -170 }, { x: 100, z: -200 }, { x: 150, z: -150 }, { x: 110, z: -110 }, { x: 60, z: -140 }, { x: 0, z: -190 }, { x: 80, z: -220 }, { x: 60, z: -150 },
				)]],
				shots: [[6, 'nave', 34], [12, 'nave', 60]],
			},
			isle('campi e granai', 1, [HOME, 5], [9, 11]),
			isle('arsenale, miniera, distilleria e piantagione', 3, [3, 8, 9, 10], [11, 14.5]),
			isle('cantiere, segheria e sorgente', 2, [2, 6, 7], [14.5, 17]),
			isle('il faro e il mulino', 4, [LIGHTHOUSE], [17, 18.5]),
			{ name: 'tramonto sul paese', seconds: 14, hours: [19.6, 22.8], film: { kind: 'tramonto', port: HOME } },
			{ name: 'le isole di notte', seconds: 32, hours: [23, 26], film: { kind: 'notte', ports: [HOME, 5, 3, 8, 2, 6, LIGHTHOUSE, LIGHTHOUSE] } },
			{
				name: 'dalla notte all’alba in mare aperto, con la scorta', seconds: 14, cut: true, hours: [28.6, 32],
				cues: [[0, go({ x: -20, z: -165 }, { x: -110, z: -150 }, { x: -175, z: -120 }, { x: -215, z: -90 }, { x: -225, z: -30 }, { x: -235, z: 40 }, { x: -190, z: 60 }, { x: -170, z: 0 }, { x: -130, z: 60 }, { x: -170, z: 90 }, { x: -230, z: 60 }, { x: -170, z: 20 }, { x: -120, z: 70 }, { x: -200, z: 100 }, { x: -230, z: 50 }, { x: -170, z: 40 })]],
				shots: [[0, 'nave', 34], [7, 'nave', 50], [14, 'nave', 30]],
			},
			{
				name: 'zoom veloce avanti e indietro', seconds: 8, hours: [32, 33],
				shots: [[1, 'nave', 92], [2, 'nave', 28], [3, 'nave', 92], [4, 'nave', 28], [5, 'nave', 92], [6, 'nave', 28], [7, 'nave', 80], [8, 'nave', 60]],
			},
			{
				name: 'volo da un’isola all’altra', seconds: 14, pans: true, hours: [33, 35],
				shots: [[3, 'nave', wide], [9, { x: -215, z: -60 }, wide], [14, this.town(10, 10), 30]],
			},
			row('le navi in fila, di giorno', false, [36, 43]),
			row('le navi in fila, dal tramonto alla notte', true, [43, 50]),
			{
				name: 'al tramonto arrivano i nemici', seconds: 26, cut: true, hours: [66, 69.5],
				cues: [
					[0, go({ x: -170, z: 110 }, { x: -205, z: 150 }, { x: -235, z: 110 }, { x: -200, z: 80 }, { x: -165, z: 115 }, { x: -205, z: 150 })],
					[1, () => this.ambush(14, 22)],
					[1, tough(0.6)],
				],
				shots: [[0, 'nave', 34], [5, 'nave', 60], [12, 'nave', 44], [19, 'nave', 32], [26, 'nave', 70]],
			},
			{
				name: 'la nave in fiamme tra quelle che affondano', seconds: 18, hours: [69.5, 71.5],
				cues: [[0, tough(0.24)], [0, () => this.wound(0.25)], [14, () => { this.disperse(); go({ x: -205, z: 200 }, { x: -150, z: 235 }, { x: -110, z: 225 })() }]],
				shots: [[5, 'nave', 28], [12, 'nave', 34], [18, 'nave', 60]],
			},
			{
				name: 'dentro la nebbia', seconds: 12, hours: [71.5, 73],
				cues: [[4, () => this.game.repairNow()]],
				shots: [[5, 'nave', 80], [12, 'nave', 48]],
			},
			{
				name: 'i mostri della notte', seconds: 24, hours: [73, 76],
				cues: [[0, () => this.rouse()], [6, go({ x: -90, z: 195 }, { x: -130, z: 190 }, { x: -120, z: 235 }, { x: -85, z: 215 }, { x: -115, z: 185 })], [3, tough(0.7)], [10, tough(0.5)], [17, tough(0.36)], [22, () => this.disperse()]],
				shots: [[4, 'nave', 40], [12, 'nave', 28], [18, 'nave', 36], [24, 'nave', 70]],
			},
			{
				name: 'la mappa, da lontano e da vicino', seconds: 22, hours: [76, 84],
				cues: [[0.5, map(true)], [2, go({ x: -80, z: 140 }, { x: -75, z: 105 }, { x: -130, z: 70 }, { x: -110, z: 30 }, { x: -80, z: 70 })], [17.5, map(false)], [19, map(true)], [20.5, map(false)]],
				map: [[0, 'nave', 420], [3, 'nave', 420], [7, island(3), 300], [10, island(2), 340], [13.5, { x: 300, z: 0 }, 2400], [17, 'nave', 280], [22, 'nave', 300]],
				shots: [[2, 'nave', 60], [22, 'nave', 60]],
			},
			{
				name: 'tutto insieme, con un altro tramonto', seconds: 24, hours: [84, 94],
				cues: [[0, () => { this.ambush(12, 40); this.rouse(['octopus', 'angler', 'shark', 'serpent']) }], [4, go({ x: -80, z: 75 }, { x: -110, z: 100 }, { x: -85, z: 120 }, { x: -70, z: 90 }, { x: -110, z: 80 })], [8, tough(0.24)], [11, map(true)], [13, map(false)]],
				map: [[11, 'nave', 320], [13, 'nave', 260]],
				shots: [[4, 'nave', 40], [8, 'nave', 28], [12, 'nave', 80], [16, 'nave', 28], [20, 'nave', 80], [24, 'nave', 34]],
			},
			{
				name: 'la nave affonda', seconds: 12, hours: [94, 96],
				cues: [[1, () => this.doom()], [8, () => this.disperse()], [11.9, () => { this.game.setLevel(LEVEL); go(HOME)() }]],
				shots: [[4, 'nave', 30], [12, 'nave', 26]],
			},
			dawn('di nuovo l’alba al porto, col dispositivo caldo', 4),
		]
	}

	/** Le navi della parata, dalla prima all'ultima della fila. */
	parade: Ship[] = []

	/** Un tipo per nave, ogni volta più grande: ferme in fila, di fianco una all'altra. */
	private muster() {
		this.parade = PARADE.map(([category, level], i) => this.game.summon({ category, level, home: berth(i), roam: 0 }))
	}

	private dismiss() {
		this.game.banish(new Set(this.parade.map(s => s.id)))
		this.parade = []
	}

	/** Dove si vede anche senza navi proprie: ciò che inquadra la telecamera libera. */
	private get lookouts(): Circle[] {
		const { film } = this.scenes[this.scene] ?? {}
		// Quando la nave è a fondo si continua a vedere chi l'ha affondata.
		if (!film) return this.lost && !this.scenes[this.scene].cut ? [{ ...this.spot, r: 110 }] : []
		const { islands, ports } = this.game.world
		const around = (id: number) => islands.filter(i => i.id === id).map(({ center, radius }) => ({ ...center, r: radius + 80 }))
		if (film.kind === 'navi') return [{ ...berth((PARADE.length - 1) / 2), r: 240 }]
		if (film.kind === 'isola') return around(film.id)
		return (film.kind === 'tramonto' ? [film.port] : film.ports).flatMap(id => around(ports.find(p => p.id === id)!.islandId))
	}

	/** Una cerchia di nemici che arriva da fuori dello schermo. `until` è dopo quanti secondi il primo può affondare. */
	private ambush(count: number, until: number) {
		const kinds: CategoryId[] = ['flagship', 'ward', 'bomb', 'flagship', 'cargo']
		for (let i = 0; i < count; i++) this.enlist(kinds[i % kinds.length], 1 + ((i * 3) % LEVEL), (i / count) * Math.PI * 2 + 0.4, 62, until + i * 1.6)
	}

	/** Di solito un mostro per tipo, e qualcuno in più: emergono già attorno alla nave. */
	private rouse(kinds: BeastId[] = ['jelly', 'crab', 'octopus', 'angler', 'shark', 'serpent', 'kraken', 'shark', 'jelly']) {
		kinds.forEach((kind, i) => {
			const [low, high] = CATEGORIES[kind].beast!.levels
			// Non dalla parte di chi guarda, altrimenti coprirebbero la nave.
			const angle = Math.PI / 4 + 1.3 + ((Math.PI * 2 - 2.6) * i) / (kinds.length - 1)
			const ship = this.enlist(kind, Math.max(low, Math.min(high, 6 + i)), angle, 30 + (i % 3) * 7, Infinity)
			this.game.world.events.push({ type: 'emerge', at: { x: ship.x, z: ship.z } })
		})
	}

	private enlist(category: CategoryId, level: number, angle: number, far: number, until: number) {
		const ship = this.game.summon({ category, level, home: { x: this.spot.x + Math.sin(angle) * far, z: this.spot.z + Math.cos(angle) * far }, roam: 15, fierce: true })
		this.foes.push({ ship, until: this.time + until })
		return ship
	}

	/** Chi combatte resta con poca vita: fumo, fuoco e poi i primi che affondano. */
	private wound(share: number) {
		for (const { ship } of this.foes) ship.hp = Math.min(ship.hp, statsFor(ship).maxHp * share)
	}

	/** Si spara a chi è più vicino, e prima di tutti a chi può già affondare. */
	private aim(player: Ship) {
		this.foes = this.foes.filter(({ ship }) => this.game.ship(ship.id))
		const far = ({ ship, until }: { ship: Ship; until: number }) => Math.hypot(ship.x - player.x, ship.z - player.z) + (this.time < until ? 40 : 0)
		const target = this.game.ship(player.targetId)
		const [best] = [...this.foes].sort((a, b) => far(a) - far(b))
		// Non si cambia bersaglio a ogni passo, solo quando un altro è decisamente meglio.
		const now = this.foes.find(f => f.ship === target)
		if (best && (!now || far(best) < far(now) - 15)) player.targetId = best.ship.id
	}

	/** Al prossimo colpo la nave va a fondo. */
	private doom() {
		const { player } = this.game
		this.toughen(0)
		this.legs = []
		if (player) player.hp = 1
	}

	/** Sotto questa parte di vita la nave non scende: il viaggio passa per tutti i suoi danni, e affonda solo quando è ora. */
	private toughen(least: number) {
		this.least = least
		this.help()
	}

	private least = 1
	private help() {
		this.game.setTrials({ heal: false, hold: false, supplies: true, clock: true, least: this.least, lookouts: this.lookouts })
	}

	/** I nemici chiamati per la battaglia se ne vanno. */
	private disperse() {
		const gone = new Set(this.foes.map(f => f.ship.id))
		this.foes = []
		this.game.banish(gone)
	}

	/** L'ora va avanti con regolarità dentro ogni scena. */
	private shine() {
		const { hours: [from, to], seconds } = this.scenes[this.scene]
		this.game.world.time = (DAY * (from + ((to - from) * this.into) / seconds - DAWN_HOUR)) / 24
	}

	private track() {
		const { player } = this.game
		// Dopo l'affondamento la telecamera resta lì, anche se la nave rinasce in porto.
		if (!player && !this.lost) {
			this.lost = true
			this.help()
		} else if (!player) return
		else if (!this.lost) this.spot = { x: player.x, z: player.z }
	}

	get done() {
		return this.time >= this.seconds
	}

	/** Secondi dall'inizio della scena. */
	get into() {
		return this.time - this.starts[this.scene]
	}

	/** Manda avanti il viaggio, a passi sempre uguali. */
	advance(dt: number) {
		this.rest += Math.min(dt, MOST)
		while (this.rest >= STEP && !this.done) {
			this.rest -= STEP
			this.step()
		}
	}

	/** Arriva a un certo secondo senza disegnare nulla, per rivedere una scena sola. */
	skip(seconds: number) {
		while (this.time < seconds && !this.done) {
			this.step()
			this.game.world.events.length = 0
		}
	}

	private step() {
		const { game } = this
		this.before.clear()
		for (const ship of game.world.ships) this.before.set(ship, { x: ship.x, z: ship.z, heading: ship.heading })
		while (this.cues.length && this.cues[0][0] <= this.time) this.cues.shift()![1]()
		const { player } = game
		if (player) {
			for (const { ship, until } of this.foes) {
				if (ship.hp <= 0) continue
				Object.assign(ship, { targetId: player.id, chasing: true, aggro: 60 })
				if (this.time < until) ship.hp = Math.max(ship.hp, statsFor(ship).maxHp * 0.2)
			}
			this.aim(player)
			if (!player.path.length && this.legs.length) {
				const leg = this.legs.shift()!
				if (typeof leg === 'number') game.dockAt(leg)
				else game.sailTo(leg)
			}
			// L'esperienza farebbe crescere la nave a metà viaggio.
			player.xp = 0
		}
		this.parade.forEach((ship, i) => Object.assign(ship, berth(i), { heading: ABEAM, speed: 0, path: [], targetId: null, chasing: false, hp: statsFor(ship).maxHp }))
		game.step(STEP)
		this.was = this.spot
		this.track()
		this.time += STEP
		if (this.scene < this.scenes.length - 1 && this.time >= this.starts[this.scene + 1]) {
			this.scene++
			this.help()
		}
		this.shine()
	}

	/** Tra un passo e l'altro le navi si disegnano a metà strada: il movimento resta liscio su ogni schermo. */
	between(draw: () => void) {
		const share = this.rest / STEP
		const real: [Ship, Point & { heading: number }][] = []
		for (const [ship, was] of this.before) {
			if (Math.hypot(ship.x - was.x, ship.z - was.z) > 3) continue
			real.push([ship, { x: ship.x, z: ship.z, heading: ship.heading }])
			const turn = Math.atan2(Math.sin(ship.heading - was.heading), Math.cos(ship.heading - was.heading))
			ship.x = was.x + (ship.x - was.x) * share
			ship.z = was.z + (ship.z - was.z) * share
			ship.heading = was.heading + turn * share
		}
		try {
			draw()
		} finally {
			for (const [ship, now] of real) Object.assign(ship, now)
		}
	}

	/** Che cosa inquadra la telecamera. */
	get shot() {
		const { was, spot } = this
		const share = this.rest / STEP
		const ship = { x: was.x + (spot.x - was.x) * share, z: was.z + (spot.z - was.z) * share }
		const now = this.time - STEP + this.rest
		return this.takes.filter(take => take.from <= this.time).at(-1)!.track.at(now, ship)
	}

	get mapShot() {
		return this.chart.at(this.time, this.spot)
	}

	/** Un punto del mare a parole, per ritrovarlo. */
	tell({ x, z, height }: Point & { height: number }) {
		const { ports } = this.game.world
		const [near] = ports.filter(p => p.sea === seaAt(p.dock)).map(p => ({ name: p.name, far: Math.hypot(p.dock.x - x, p.dock.z - z) })).sort((a, b) => a.far - b.far)
		return `${this.mapOpen ? 'mappa, ' : ''}${near.far < 45 ? `a ${near.name}` : `a ${Math.round(near.far)} m da ${near.name}`} (${Math.round(x)}, ${Math.round(z)}), ${Math.round(height)} m di vista`
	}
}
