import { cargoUsed, freePoints, xpToNext } from './progress'
import { GEAR, GEAR_IDS, GOODS, isBeast, statsFor } from './data'
import { distance } from './path'
import { seaAt } from './chart'
import { BOSS_PORTS } from './seas'
import type { Game } from './game'
import type { GameEvent, GearId, GoodId, Island, Point, Port, Ship } from './types'

/**
 * Le missioni sono righe di `MISSIONS`: aggiungerne una non chiede altre regole. La principale è la prima della storia
 * non ancora compiuta, ed è sempre in corso; le altre le accetta il giocatore, quando ne ha i requisiti. Si compiono solo
 * quelle in corso, ma ciò che si è già fatto conta. I premi aspettano finché il giocatore non li riscuote.
 */

export interface Reward {
	gold?: number
	goods?: Partial<Record<GoodId, number>>
	/** Un livello di equipaggiamento già montato. */
	gear?: GearId
}

/** Ciò che resta salvato. */
export interface MissionLog {
	/** Compiute, nell'ordine in cui è successo. */
	met: string[]
	/** Quelle di cui si è già preso il premio. */
	claimed: string[]
	/** Quante volte è successo ciò che non lascia traccia nel mondo. */
	counts: Counts
	/** Le missioni che esistevano: quelle aggiunte dopo si danno per fatte a chi le ha già superate. */
	known: string[]
	/** Quelle a scelta che il giocatore ha accettato. Manca nelle partite di quando partivano da sole. */
	taken?: string[]
	/** Quelle a scelta già viste nell'elenco: le altre si segnalano come nuove. */
	seen?: string[]
}
/** `sunk-2` sono le navi di livello 2 affondate dal giocatore o da chi lo segue. */
type Count = 'barrels' | `sunk-${number}`
type Counts = Partial<Record<Count, number>>

/** Dove si compie una missione. */
export interface Aim {
	at: Point
	/** La nave da raggiungere, se in questo momento si vede. */
	shipId?: number
}

interface Needs {
	/** Missioni da compiere prima. */
	done: string[]
	/** Livello della nave. */
	level?: number
}
/** Un requisito a parole. */
export interface Need {
	text: string
	ok: boolean
}
/** `free` si può accettare, `locked` non ancora. */
export type MissionState = 'done' | 'taken' | 'free' | 'locked'

export interface Mission {
	id: string
	chapter: number
	title: string
	text: (game: Game) => string
	reward: Reward
	met: (game: Game) => boolean
	/** A scelta: si può accettare quando ci sono questi requisiti. Senza, fa parte della storia. */
	needs?: Needs
	/** A che punto si è, e quanto serve. */
	progress?: (game: Game) => [now: number, goal: number]
	aim?: (game: Game) => Aim | undefined
}

/** Ogni capitolo ha un nome, e un livello da cui non insegna più niente a una partita cominciata prima delle missioni. */
export const CHAPTERS: { name: string; outgrown: number }[] = [
	{ name: 'Primi passi', outgrown: 4 },
	{ name: 'Il primo porto', outgrown: 7 },
	{ name: 'La tua isola', outgrown: 10 },
	{ name: 'Signore del mare', outgrown: Infinity },
	{ name: 'Oltre il Mare di Casa', outgrown: Infinity },
]

// --- Domande sul mondo ---

const admiralsBeaten = ({ world }: Game) => world.seas.filter(s => s.beaten).length
/** L'ammiraglio di un mare, se si è fatto vedere. */
const admiralOf = (game: Game, sea: number) => game.ship(game.world.seas[sea - 1]?.bossId ?? null)
const mine = ({ world }: Game) => world.ports.filter(p => p.owner === 'player')
const portsOf = ({ world }: Game, { id }: Island) => world.ports.filter(p => p.islandId === id)
const held = (game: Game, island: Island) => portsOf(game, island).filter(p => p.owner === 'player').length
const isWhole = (game: Game, island: Island) => held(game, island) === portsOf(game, island).length
/** Con un porto solo non è una conquista a pezzi. */
const isLarge = (game: Game, island: Island) => portsOf(game, island).length > 1
const isFar = (game: Game, island: Island) => portsOf(game, island).some(p => p.far)

/** L'isola grande più vicina a essere tutta del giocatore. */
const closestToWhole = (game: Game, wanted: (island: Island) => boolean = () => true) => {
	const left = (island: Island) => portsOf(game, island).length - held(game, island)
	return game.world.islands.filter(i => isLarge(game, i) && !isWhole(game, i) && wanted(i)).sort((a, b) => left(a) - left(b) || held(game, b) - held(game, a))[0]
}

const here = (game: Game): Point => game.player ?? game.nearestPort().dock

/** Il porto nemico più debole, e a parità il più vicino. */
const weakestPort = (game: Game, wanted: (port: Port) => boolean = () => true) =>
	game.world.ports
		.filter(p => p.owner === 'enemy' && wanted(p))
		.sort((a, b) => a.defence.level - b.defence.level || distance(a.dock, here(game)) - distance(b.dock, here(game)))[0]

/** Da questa distanza si indicano i difensori uno per uno, prima il porto. */
const ASSAULT = 90

const atSea = (game: Game, ship: Ship): Aim => {
	// Nella nebbia non si svela dov'è: si indica la zona in cui naviga di solito.
	const seen = game.sees(ship)
	return { at: seen ? { x: ship.x, z: ship.z } : ship.home, shipId: seen ? ship.id : undefined }
}

const aimAtPort = (game: Game, port: Port | undefined): Aim | undefined => {
	if (!port) return undefined
	const [guard] = game.guardsOf(port.id).sort((a, b) => distance(a, here(game)) - distance(b, here(game)))
	return port.owner === 'enemy' && guard && distance(port.dock, here(game)) < ASSAULT && game.sees(guard) ? atSea(game, guard) : { at: port.dock }
}
const aimAtAdmiral = (game: Game, sea: number) => {
	const admiral = admiralOf(game, sea)
	return admiral ? atSea(game, admiral) : aimAtPort(game, weakestPort(game, p => p.sea === sea))
}
const aimHome = (game: Game): Aim => ({ at: game.nearestPort().dock })
const aimYard = (game: Game): Aim | undefined => {
	const [yard] = mine(game).filter(p => p.shipyard).sort((a, b) => distance(a.dock, here(game)) - distance(b.dock, here(game)))
	return yard && { at: yard.dock }
}

/** Una nave in mare aperto alla portata del giocatore: la più debole, poi la più vicina. Con `level` solo di quel livello. */
const prey = (game: Game, level?: number): Aim | undefined => {
	const { player, world } = game
	const picked = player && game.ship(player.targetId)
	const from = here(game)
	const roaming = world.ships.filter(s => s.owner === 'enemy' && !s.guards && s.raids === null && !s.brawler && !isBeast(s.category) && s.category !== 'boss' && (level === undefined || s.level === level))
	// Finché ne insegue una si resta su quella.
	const best = picked && roaming.includes(picked) ? picked : roaming.sort((a, b) => a.level - b.level || distance(a.home, from) - distance(b.home, from) || a.id - b.id)[0]
	return best && atSea(game, best)
}

const lair = (game: Game): Aim | undefined => {
	const from = here(game)
	const known = game.world.lairs.filter(l => game.vision.knows(l))
	const best = (known.length ? known : [...game.world.lairs]).sort((a, b) => a.level - b.level || distance(a, from) - distance(b, from))[0]
	if (!best) return undefined
	const beast = game.ship(best.shipId)
	return beast && game.sees(beast) ? atSea(game, beast) : { at: { x: best.x, z: best.z } }
}

const barrel = (game: Game): Aim | undefined => {
	const from = here(game)
	const [near] = [...game.world.barrels].sort((a, b) => distance(a, from) - distance(b, from))
	return near ? { at: { x: near.x, z: near.z } } : prey(game)
}

/** Appena fuori dalla zona sicura, verso il largo. */
const openSea = (game: Game): Aim => {
	const { dock, dockHeading, safeRadius } = game.nearestPort()
	const far = safeRadius + 10
	return { at: game.navigator.nearestSea({ x: dock.x + Math.sin(dockHeading) * far, z: dock.z + Math.cos(dockHeading) * far }) }
}

const level = (game: Game) => game.player?.level ?? 0
const reach = (goal: number): Pick<Mission, 'met' | 'progress' | 'aim'> => ({
	met: game => level(game) >= goal,
	progress: game => {
		const { player } = game
		// Verso il livello dopo si contano i punti esperienza, altrimenti i livelli.
		return player && player.level === goal - 1 ? [player.xp, xpToNext(player.level)] : [level(game), goal]
	},
	aim: game => prey(game),
})
const tallyOf = (game: Game, what: Count) => game.missions.log.counts[what] ?? 0
/** Un obiettivo di quantità. */
const amount = (goal: number, now: (game: Game) => number): Pick<Mission, 'met' | 'progress'> => ({
	met: game => now(game) >= goal,
	progress: game => [Math.min(goal, now(game)), goal],
})
const sinkOf = (level: number, goal: number): Pick<Mission, 'met' | 'progress' | 'aim' | 'title' | 'text'> => ({
	title: `Affonda ${goal} navi di livello ${level}`,
	text: () => 'Contano anche quelle affondate da chi ti segue',
	...amount(goal, game => tallyOf(game, `sunk-${level}`)),
	aim: game => prey(game, level),
})
/** Un porto si nomina solo se si è già visto. */
const nameOf = (game: Game, port: Port | undefined) => (port && game.vision.knows(port.dock) ? port.name : 'un porto nemico')

export const MISSIONS: Mission[] = [
	{
		id: 'salpa', chapter: 0, title: 'Prendi il largo', reward: { gold: 30 },
		text: () => 'Tocca il mare fuori dalla zona sicura',
		met: game => !!game.player && !game.sheltered,
		aim: openSea,
	},
	{
		id: 'affonda', chapter: 0, title: 'Affonda la tua prima nave', reward: { gold: 60 },
		text: () => 'Cercane una sulla mappa e attaccala',
		met: ({ world }) => world.tally.sunk > 0,
		aim: game => prey(game),
	},
	{
		id: 'bottino', chapter: 0, title: 'Raccogli il bottino', reward: { goods: { food: 6, water: 6 } },
		text: () => 'Passa sopra i barili delle navi affondate',
		met: game => tallyOf(game, 'barrels') > 0,
		aim: barrel,
	},
	{
		id: 'porto', chapter: 0, title: 'Torna in porto', reward: { gold: 40, goods: { plank: 3 } },
		text: game => `Attracca a ${game.nearestPort().name}: la nave si ripara da sola`,
		met: ({ player, port }) => !!player && !!port && player.hp >= statsFor(player).maxHp - 0.5,
		aim: aimHome,
	},
	{
		id: 'rinforza', chapter: 0, title: 'Rinforza la nave', reward: { gold: 50 },
		text: () => 'In porto, dal Cantiere: servono oro e assi',
		// Chi ha venduto le assi del premio non deve restare fermo qui: all'inizio non saprebbe dove trovarne altre.
		met: game => level(game) > 2 || (!!game.player && GEAR_IDS.some(id => game.player!.gear[id] > 0)),
		aim: aimHome,
	},
	{
		id: 'livello-2', chapter: 0, title: 'Arriva al livello 2', reward: { gear: 'guns' },
		text: () => 'Affonda navi per guadagnare esperienza',
		...reach(2),
	},
	{
		id: 'punti', chapter: 0, title: 'Assegna i tuoi punti', reward: { gold: 40 },
		text: () => 'Scegli tra vita, attacco e stiva, poi conferma',
		met: ({ player }) => !!player && player.level > 1 && freePoints(player) === 0,
	},
	{
		id: 'affonda-2', chapter: 0, title: 'Affonda una nave di livello 2', reward: { gold: 80 },
		text: () => 'Più forte, ma ora lo sei anche tu',
		met: game => tallyOf(game, 'sunk-2') > 0,
		aim: game => prey(game, 2),
	},
	{ id: 'cinque-1', chapter: 0, needs: { done: ['affonda'] }, reward: { gold: 100 }, ...sinkOf(1, 5) },
	{
		id: 'dieci-barili', chapter: 0, needs: { done: ['bottino'] }, title: 'Raccogli 10 barili', reward: { gold: 80, goods: { rum: 6 } },
		text: () => 'Li lasciano le navi che affondi',
		...amount(10, game => tallyOf(game, 'barrels')),
		aim: barrel,
	},
	{ id: 'dieci-2', chapter: 0, needs: { done: ['affonda-2'] }, reward: { gold: 250, goods: { plank: 4 } }, ...sinkOf(2, 10) },
	{
		id: 'conquista', chapter: 1, title: 'Conquista un porto', reward: { gold: 100, goods: { plank: 8 } },
		text: game => `Batti le difese di ${nameOf(game, weakestPort(game))}, poi tocca Conquista`,
		met: game => mine(game).length > 1,
		aim: game => aimAtPort(game, weakestPort(game)),
	},
	{
		id: 'tre-porti', chapter: 1, needs: { done: ['conquista'] }, title: 'Conquista 3 porti', reward: { gold: 200, goods: { ingot: 2 } },
		text: () => 'Più porti hai, più mercantili puoi avere',
		// Quello di partenza non conta.
		...amount(3, game => mine(game).length - 1),
		aim: game => aimAtPort(game, weakestPort(game)),
	},
	{
		id: 'migliora', chapter: 1, needs: { done: ['conquista'] }, title: 'Migliora un porto', reward: { gold: 80 },
		text: () => 'Entra in un tuo porto e alza il livello di qualcosa',
		met: game => mine(game).some(({ levels }) => levels.store > 1 || levels.work > 1 || levels.step > 0 || levels.tower > 0),
		aim: aimHome,
	},
	{
		id: 'cantiere', chapter: 1, title: 'Prendi un porto con cantiere', reward: { gold: 150 },
		text: game => `Solo lì si costruiscono navi: punta su ${nameOf(game, weakestPort(game, p => p.shipyard))}`,
		met: game => mine(game).some(p => p.shipyard),
		aim: game => aimAtPort(game, weakestPort(game, p => p.shipyard)),
	},
	{
		id: 'mercantile', chapter: 1, title: 'Costruisci un mercantile', reward: { gold: 120 },
		text: () => 'Dal Cantiere di un porto che costruisce navi',
		met: game => game.traders > 0,
		aim: aimYard,
	},
	{
		id: 'livello-4', chapter: 2, title: 'Arriva al livello 4', reward: { gold: 150, goods: { ingot: 3 } },
		text: () => 'Sblocchi lo Scatto, per inseguire e per scappare',
		...reach(4),
	},
	{
		id: 'isola', chapter: 2, title: "Prendi un'isola intera", reward: { gold: 250, goods: { plank: 10, ingot: 3 } },
		text: game => {
			const island = closestToWhole(game)
			return island && held(game, island) ? `Conquista tutti i porti di ${island.name}` : "Conquista tutti i porti di un'isola grande"
		},
		met: game => game.world.islands.some(i => isLarge(game, i) && isWhole(game, i)),
		progress: game => {
			const island = closestToWhole(game)
			return island ? [held(game, island), portsOf(game, island).length] : [0, 1]
		},
		aim: game => aimAtPort(game, weakestPort(game, p => p.islandId === closestToWhole(game)?.id)),
	},
	{
		id: 'guerra', chapter: 2, needs: { done: ['cantiere'], level: 4 }, title: 'Aggiungi una nave da guerra', reward: { gold: 200, goods: { cannon: 1 } },
		text: () => 'Costruisci al Cantiere un Vascello o una Bombarda: combatte con te',
		met: game => game.squadron.ships.length > 0,
		aim: aimYard,
	},
	{
		id: 'mostro', chapter: 2, needs: { done: ['conquista'], level: 4 }, title: 'Batti un mostro', reward: { gold: 250, goods: { ration: 6 } },
		text: () => 'Cercane uno alla tua portata nel suo covo',
		met: ({ world }) => world.tally.beasts > 0,
		aim: lair,
	},
	{
		id: 'cinque-mostri', chapter: 2, needs: { done: ['mostro'], level: 6 }, title: 'Batti 5 mostri', reward: { gold: 500, goods: { cannon: 1 } },
		text: () => 'Ognuno lascia un trofeo che si vende bene',
		...amount(5, ({ world }) => world.tally.beasts),
		aim: lair,
	},
	{
		id: 'livello-8', chapter: 3, title: 'Arriva al livello 8', reward: { gold: 400, goods: { cannon: 2 } },
		text: () => 'Le navi più lontane da casa valgono di più',
		...reach(8),
	},
	{
		id: 'due-isole', chapter: 3, title: 'Prendi due isole intere', reward: { gold: 500, goods: { ingot: 10 } },
		text: () => 'Un porto dopo l\'altro, fino all\'ultimo',
		met: game => admiralsBeaten(game) > 0 || game.world.islands.filter(i => isWhole(game, i)).length > 1,
		progress: game => [game.world.islands.filter(i => isWhole(game, i)).length, 2],
		aim: game => aimAtPort(game, weakestPort(game, p => p.islandId === closestToWhole(game)?.id)),
	},
	{
		id: 'ammiraglio', chapter: 3, title: "Affonda l'ammiraglio", reward: { gold: 1000, goods: { bullion: 6 } },
		text: game => (admiralOf(game, 1) ? 'È in mare: cerca la corona sulla mappa' : `Si fa vedere quando hai ${BOSS_PORTS} porti`),
		met: game => admiralsBeaten(game) > 0,
		progress: game => [Math.min(BOSS_PORTS, mine(game).filter(p => p.sea === 1).length), BOSS_PORTS],
		aim: game => aimAtAdmiral(game, 1),
	},
	{
		id: 'altro-mare', chapter: 4, title: 'Passa in un altro mare', reward: { gold: 500, goods: { cloth: 10 } },
		text: () => 'Il varco nelle mura è aperto: di là ti aspetta un porto amico',
		met: game => !!game.player && seaAt(game.player) > 1,
		aim: game => {
			const landing = mine(game).find(p => p.far)
			return landing && { at: landing.dock }
		},
	},
	{
		id: 'isola-lontana', chapter: 4, title: "Un'isola intera, più lontano", reward: { gold: 800, goods: { jewel: 2 } },
		text: () => "Oltre il Mare di Casa, prendi tutti i porti di un'isola grande",
		met: game => game.world.islands.some(i => isLarge(game, i) && isFar(game, i) && isWhole(game, i)),
		progress: game => {
			const island = closestToWhole(game, i => isFar(game, i))
			return island ? [held(game, island), portsOf(game, island).length] : [0, 1]
		},
		aim: game => aimAtPort(game, weakestPort(game, p => p.far && p.islandId === closestToWhole(game, i => isFar(game, i))?.id)),
	},
	{
		id: 'ammiraglio-2', chapter: 4, title: 'Affonda il secondo ammiraglio', reward: { gold: 2000, goods: { jewel: 6 } },
		text: game => (admiralOf(game, 2) ? 'È in mare: cerca la corona sulla mappa' : `Nel secondo mare si fa vedere quando hai ${BOSS_PORTS} porti`),
		met: game => admiralsBeaten(game) > 1,
		aim: game => aimAtAdmiral(game, 2),
	},
]

/** Perché un premio non si può riscuotere adesso. */
export type ClaimProblem = { kind: 'sunk' } | { kind: 'hold'; need: number; free: number } | { kind: 'gear'; level: number }

/** Secondi tra un controllo e l'altro. */
const EVERY = 0.25

export class Missions {
	readonly log: MissionLog = { met: [], claimed: [], counts: {}, known: MISSIONS.map(m => m.id), taken: [], seen: [] }
	private left = 0

	constructor(private readonly game: Game) {}

	/**
	 * Riprende una partita. Una di prima delle missioni non riceve quelle che ha già superato, né i loro premi.
	 */
	resume(log: MissionLog | undefined) {
		const exists = (id: string) => MISSIONS.some(m => m.id === id)
		this.log.met = (log?.met ?? []).filter(exists)
		this.log.claimed = (log?.claimed ?? []).filter(exists)
		this.log.counts = { ...log?.counts }
		const { game } = this
		const veteran = admiralsBeaten(game) > 0
		const added = MISSIONS.filter(m => !log?.known?.includes(m.id) && !this.log.met.includes(m.id))
		const done = added.filter(
			({ chapter, met, id }) => (veteran && chapter < 4) || level(game) >= CHAPTERS[chapter].outgrown || (id !== 'salpa' && met(game)),
		)
		for (const { id } of done) {
			this.log.met.push(id)
			this.log.claimed.push(id)
		}
		// Prima partivano da sole: quelle in corso restano in corso.
		this.log.taken = log && !log.taken ? MISSIONS.filter(m => this.stateOf(m) === 'free').map(m => m.id) : (log?.taken ?? []).filter(exists)
		this.log.seen = (log?.seen ?? []).filter(exists)
	}

	/** La missione principale. */
	get current(): Mission | undefined {
		return MISSIONS.find(m => !m.needs && !this.log.met.includes(m.id))
	}

	/** Quelle a scelta in corso, nell'ordine in cui sono state accettate. */
	get sides(): Mission[] {
		return this.log.taken!.filter(id => !this.log.met.includes(id)).map(id => MISSIONS.find(m => m.id === id)!)
	}

	/** Cosa serve per cominciare una missione. */
	needsOf(mission: Mission): Need[] {
		const { met } = this.log
		const story = MISSIONS.filter(m => !m.needs)
		const { done, level: least } = mission.needs ?? { done: story.slice(0, story.indexOf(mission)).slice(-1).map(m => m.id), level: undefined }
		return [
			...done.map(id => ({ text: `Compi «${MISSIONS.find(m => m.id === id)!.title}»`, ok: met.includes(id) })),
			...(least === undefined ? [] : [{ text: `Nave al livello ${least}`, ok: level(this.game) >= least }]),
		]
	}

	stateOf(mission: Mission): MissionState {
		const { met, taken } = this.log
		if (met.includes(mission.id)) return 'done'
		if (mission.needs ? taken!.includes(mission.id) : mission === this.current) return 'taken'
		return mission.needs && this.needsOf(mission).every(n => n.ok) ? 'free' : 'locked'
	}

	/** Quante si possono accettare e il giocatore non le ha ancora viste nell'elenco. */
	get fresh(): number {
		return this.free.filter(m => !this.log.seen!.includes(m.id)).length
	}
	private get free() {
		return MISSIONS.filter(m => this.stateOf(m) === 'free')
	}
	markSeen() {
		this.log.seen = [...new Set([...this.log.seen!, ...this.free.map(m => m.id)])]
	}

	accept(id: string): boolean {
		const mission = this.free.find(m => m.id === id)
		if (mission) this.log.taken!.push(id)
		return !!mission
	}

	/** Chi la lascia può riprenderla: i conti già fatti restano. */
	leave(id: string) {
		if (this.log.met.includes(id)) return
		this.log.taken = this.log.taken!.filter(t => t !== id)
		if (!this.log.seen!.includes(id)) this.log.seen!.push(id)
	}

	count(what: Count) {
		const { counts } = this.log
		counts[what] = (counts[what] ?? 0) + 1
	}

	/** Le missioni compiute con il premio ancora da prendere. */
	get owed(): Mission[] {
		return this.log.met.filter(id => !this.log.claimed.includes(id)).map(id => MISSIONS.find(m => m.id === id)!)
	}

	step(dt: number, events: GameEvent[]) {
		const { met } = this.log
		this.left -= dt
		if (this.left > 0) return
		this.left = EVERY
		for (const mission of MISSIONS) {
			if (this.stateOf(mission) !== 'taken' || !mission.met(this.game)) continue
			met.push(mission.id)
			events.push({ type: 'mission', id: mission.id })
		}
	}

	/** Cosa impedisce di prendere un premio, null se si può. */
	problem({ reward }: Mission): ClaimProblem | null {
		const { player } = this.game
		if (!player) return { kind: 'sunk' }
		const need = Object.entries(reward.goods ?? {}).reduce((sum, [id, n]) => sum + n * GOODS[id as GoodId].size, 0)
		const free = Math.max(0, statsFor(player).hold - cargoUsed(player.cargo))
		if (need > free) return { kind: 'hold', need, free }
		// Come al cantiere, l'equipaggiamento non supera il livello della nave.
		if (reward.gear && player.gear[reward.gear] >= player.level) return { kind: 'gear', level: player.gear[reward.gear] + 1 }
		return null
	}

	/** Prende il premio di una missione compiuta, tutto o niente. */
	claim(id: string): Reward | null {
		const mission = this.owed.find(m => m.id === id)
		const { player } = this.game
		if (!mission || !player || this.problem(mission)) return null
		const { gold = 0, goods = {}, gear } = mission.reward
		this.log.claimed.push(id)
		player.gold += gold
		for (const [good, amount] of Object.entries(goods)) player.cargo[good as GoodId] += amount
		if (gear) this.game.fitGear(gear)
		return mission.reward
	}
}

/** Un premio in parole e icone, nell'ordine in cui si mostra. */
export const rewardItems = ({ gold, goods = {}, gear }: Reward): { icon: GoodId | GearId | 'gold'; name: string; amount: number }[] => [
	...(gear ? [{ icon: gear, name: GEAR[gear].name, amount: 1 }] : []),
	...(Object.entries(goods) as [GoodId, number][]).map(([id, amount]) => ({ icon: id, name: GOODS[id].name, amount })),
	...(gold ? [{ icon: 'gold' as const, name: 'Oro', amount: gold }] : []),
]
