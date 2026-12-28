import { boundsOf, idIn, moved, originOf, PORTS_EACH } from '../sim/chart'
import { isWarship, type WarshipId, NO_GEAR, NO_GOODS, pointsFor, STARTING_MOOD, STARTING_GOODS, statsFor, WORLD_SIZE } from '../sim/data'
import type { SavedSea } from '../sim/founding'
import type { Volumes } from '../audio/sound'
import { SEA_CELLS, type Game, type SavedGame, type SavedGuard, type SavedPlayer, type SavedPort, type SavedRoute, type SavedWarship } from '../sim/game'
import type { Gear, GoodId, Goods, Ship, Trials } from '../sim/types'
import { FOG_CELL } from '../sim/vision'

const KEY = 'arrg2.save'
const SHELF_KEY = 'arrg2.previous'
/** Una partita che non si è riusciti a leggere. */
const UNREAD_KEY = `${KEY}.unread`
const SETTINGS_KEY = 'arrg2.settings'
/** Da aumentare quando cambia il formato, insieme a una conversione dal precedente. */
const VERSION = 6

/** La partita com'era prima che i mari diventassero una mappa sola, messa al sicuro la prima volta che si converte. */
const APART_KEY = 'arrg2.before6'

/** Quanto è cresciuto il mondo con la versione 5, che ha isole più grandi. */
const GROWN = 1.2

/** Il formato della versione 5, quando ogni mare era una mappa a sé, con il centro in 0 e i porti da 1 a 10. */
interface Sea5 {
	map: number
	generated?: boolean
	sea?: number
	beaten?: boolean
	lairs?: number[]
	/** Un quadrato di caselle largo `CELLS5`, otto per carattere. */
	explored?: string
	ports: SavedPort[]
	routes: SavedRoute[]
	fleet?: SavedWarship[]
	guards?: SavedGuard[]
	chains?: boolean
	/** Quando il giocatore se n'è andato. */
	at?: number
}
interface Version5 extends Sea5, Pick<SavedGame, 'player' | 'time' | 'tally'> {
	/** I mari da cui si è passati, così come erano alla partenza. */
	others?: Sea5[]
}
const CELLS5 = Math.ceil(WORLD_SIZE / FOG_CELL)

/** Il formato della versione 4, quando ogni isola aveva un porto solo. */
interface Version4 {
	map: number
	player: Omit<SavedPlayer, 'dockPort'> & { dockIsland: number | null }
	islands: SavedPort[]
	routes: (Omit<SavedRoute, 'stops'> & {
		stops: { islandId: number; deliver: 'store' | 'sell'; load: GoodId | null }[]
	})[]
}

/** Prima della versione 3 il giocatore aveva solo l'isola di partenza. */
const HOME = { id: 1, chest: 0 }

/** Prima della versione 4 le isole non avevano magazzino. */
const withStore = (island: { id: number; chest: number }) => ({
	...island,
	stock: { ...NO_GOODS },
	levels: { store: 1, work: 1 },
})

/** Dalla versione 1, che salvava solo posizione, vita e oro. */
function fromVersion1(old: Pick<SavedPlayer, 'x' | 'z' | 'heading' | 'hp' | 'gold'>): Version4 {
	return {
		islands: [withStore(HOME)],
		routes: [],
		map: Date.now() | 0,
		player: {
			...old,
			level: 1,
			xp: 0,
			points: pointsFor('flagship', 1),
			gear: { ...NO_GEAR },
			cargo: { ...STARTING_GOODS },
			mood: STARTING_MOOD,
			freeRespec: false,
			dockIsland: null,
		},
	}
}

/** Dalle versioni 2 e 3, che chiamavano `supplies` il carico. */
function fromVersion3(old: {
	map: number
	islands?: { id: number; chest: number }[]
	player: Omit<Version4['player'], 'cargo'> & { supplies: Partial<Goods> }
}): Version4 {
	const { supplies, ...player } = old.player
	return {
		map: old.map,
		player: { ...player, cargo: { ...NO_GOODS, ...supplies } },
		islands: (old.islands ?? [HOME]).map(withStore),
		routes: [],
	}
}

/** Ogni isola diventa il suo porto con lo stesso numero, e le navi si spostano con la mappa. */
function fromVersion4({ map, player: { dockIsland, ...player }, islands, routes }: Version4): Version5 {
	const grown = <T extends { x: number; z: number; cargo: Goods }>(ship: T): T => ({
		...ship,
		x: ship.x * GROWN,
		z: ship.z * GROWN,
		cargo: { ...NO_GOODS, ...ship.cargo },
	})
	return {
		map,
		player: { ...grown(player), dockPort: dockIsland },
		ports: islands.map(island => ({ ...island, stock: { ...NO_GOODS, ...island.stock } })),
		// Le deviazioni erano disegnate attorno alle isole vecchie.
		chains: true,
		routes: routes.map(({ stops, ship, ...route }) => growGrain({
			...route,
			ship: ship && grown(ship),
			stops: stops.map(({ islandId, ...stop }) => ({ ...stop, portId: islandId, via: [] })),
		})),
	}
}

/** Prima delle filiere il porto 5 produceva direttamente cibo, ora grano. */
const growGrain = <T extends { stops: SavedRoute['stops'] }>(route: T): T => ({
	...route,
	stops: route.stops.map(stop => (stop.portId === 5 && stop.load === 'food' ? { ...stop, load: 'grain' as const } : stop)),
})

/** Ogni mare prende il suo posto nell'unica mappa: porti, navi, rotte e nebbia si spostano con lui. */
function fromVersion5({ player, time, tally, others = [], ...here }: Version5): SavedGame {
	const all = [here, ...others.filter(o => (o.sea ?? 1) !== (here.sea ?? 1))]
	const seaOf5 = ({ sea = 1 }: Sea5) => sea
	const first = all.find(s => seaOf5(s) === 1) ?? here
	const game: SavedGame = {
		map: first.map,
		time,
		tally,
		player: { ...moved(player, originOf(seaOf5(here))), dockPort: player.dockPort && idIn(seaOf5(here), player.dockPort, PORTS_EACH) },
		seas: all.map((s): SavedSea => ({
			number: seaOf5(s),
			map: s.map,
			generated: !!s.generated,
			beaten: !!s.beaten,
			lairs: s.lairs ?? [],
			explored: widened(unpack(s.explored ?? '', CELLS5)),
			// I mari lontani continuavano a produrre: ciò che manca si recupera al primo avvio.
			owed: s === here ? 0 : Math.max(0, ((here.at ?? 0) - (s.at ?? here.at ?? 0)) / 1000),
		})),
		ports: [],
		routes: [],
		fleet: [],
		guards: [],
	}
	for (const s of all) {
		const by = originOf(seaOf5(s))
		const port = (id: number) => idIn(seaOf5(s), id, PORTS_EACH)
		const before = game.routes.length
		game.ports.push(...s.ports.map(p => ({ ...p, id: port(p.id) })))
		game.routes.push(...(s.chains ? s.routes : s.routes.map(growGrain)).map(route => ({
			...route,
			ship: route.ship && moved(route.ship, by),
			stops: route.stops.map(stop => ({ ...stop, portId: port(stop.portId), via: stop.via.map(p => moved(p, by)) })),
		})))
		game.fleet!.push(...(s.fleet ?? []).map(ship => {
			const { kind, id } = ship.post
			return { ...moved(ship, by), post: { kind, id: kind === 'guard' ? port(id) : kind === 'escort' ? before + id : id } }
		}))
		game.guards!.push(...(s.guards ?? []).map(guard => ({ ...moved(guard, by), port: port(guard.port) })))
	}
	return game
}

/** Il quadrato di nebbia di una volta, al centro di quello di oggi che arriva fino alle mura. */
function widened(old: Uint8Array) {
	const rim = (SEA_CELLS - CELLS5) / 2
	const cells = new Uint8Array(SEA_CELLS ** 2)
	old.forEach((on, i) => (cells[(Math.floor(i / CELLS5) + rim) * SEA_CELLS + rim + (i % CELLS5)] = on))
	return cells
}

const orElse = (value: unknown, fallback: number) => (Number.isFinite(value) ? (value as number) : fallback)

/**
 * Riempie ciò che manca o non è un numero: un potenziamento aggiunto dopo il salvataggio, o un NaN che
 * nel file è diventato null. Un solo valore rovinato non deve costare la partita.
 */
function mend(game: SavedGame): SavedGame {
	const whole = (gear: Partial<Gear> | undefined): Gear =>
		({ ...NO_GEAR, ...Object.fromEntries(Object.entries(gear ?? {}).map(([id, level]) => [id, orElse(level, 0)])) })
	const goods = (cargo: Partial<Goods> | undefined): Goods =>
		({ ...NO_GOODS, ...Object.fromEntries(Object.entries(cargo ?? {}).map(([id, amount]) => [id, orElse(amount, 0)])) })
	const { player } = game
	return {
		...game,
		player: {
			...player,
			// Una vita illeggibile torna piena: il gioco la limita al massimo della nave.
			hp: orElse(player.hp, FULL),
			gold: orElse(player.gold, 0),
			xp: orElse(player.xp, 0),
			mood: orElse(player.mood, STARTING_MOOD),
			gear: whole(player.gear),
			cargo: goods(player.cargo),
		},
		ports: game.ports.map(port => ({ ...port, chest: orElse(port.chest, 0), stock: goods(port.stock) })),
		routes: game.routes.map(route => ({
			...route,
			stops: route.stops.map(stop => (stop.least === undefined ? stop : { ...stop, least: orElse(stop.least, 0) })),
			earned: orElse(route.earned, 0),
			ship: route.ship && { ...route.ship, hp: orElse(route.ship.hp, FULL), gold: orElse(route.ship.gold, 0), gear: whole(route.ship.gear), cargo: goods(route.ship.cargo) },
		})),
		fleet: game.fleet?.map(ship => ({ ...ship, hp: orElse(ship.hp, FULL) })),
	}
}
const FULL = 1e9

function convert(save: { version: number; player: unknown }): SavedGame {
	if (save.version === 1) return fromVersion5(fromVersion4(fromVersion1(save.player as Parameters<typeof fromVersion1>[0])))
	if (save.version < 4) return fromVersion5(fromVersion4(fromVersion3(save as unknown as Parameters<typeof fromVersion3>[0])))
	if (save.version === 4) return fromVersion5(fromVersion4(save as unknown as Version4))
	if (save.version === 5) return fromVersion5(save as unknown as Version5)
	const { seas, ...game } = save as unknown as Omit<SavedGame, 'seas'> & { seas: (Omit<SavedSea, 'explored'> & { explored: string })[] }
	return { ...game, seas: seas.map(sea => ({ ...sea, explored: unpack(sea.explored, SEA_CELLS) })) }
}

/** Le caselle esplorate, otto per carattere. */
function pack(cells: Uint8Array) {
	let text = ''
	for (let i = 0; i < cells.length; i += 8) {
		let byte = 0
		for (let bit = 0; bit < 8; bit++) byte |= (cells[i + bit] ?? 0) << bit
		text += String.fromCharCode(byte)
	}
	return btoa(text)
}

/** Le caselle di un quadrato largo `side`. */
function unpack(text: string, side: number) {
	const bytes = atob(text)
	return Uint8Array.from({ length: side ** 2 }, (_, i) => (bytes.charCodeAt(i >> 3) >> (i & 7)) & 1)
}

function isValid({ map, player: p, ports, routes, fleet = [], seas = [] }: SavedGame) {
	return (
		ports.some(i => i.owner !== 'enemy') &&
		routes.every(route => route.stops.length > 0) &&
		[
			...ports.flatMap(i => [i.id, i.chest, ...Object.values(i.stock), ...Object.values(i.levels)]),
			...routes.flatMap(({ next, earned, ship }) => [next, earned, ship?.hp ?? 0, ship?.level ?? 0]),
			...fleet.flatMap(s => [s.x, s.z, s.heading, s.hp, s.level, s.post.id]),
			...seas.flatMap(s => [s.number, s.map, ...s.lairs]),
			map, p.x, p.z, p.heading, p.hp, p.gold, p.level, p.xp, p.mood,
			...Object.values(p.points), ...Object.values(p.gear), ...Object.values(p.cargo),
		].every(Number.isFinite)
	)
}

/** Questa finestra: salva solo l'ultima aperta, altrimenti una più vecchia cancellerebbe i progressi. */
const OPENED = Date.now()

const read = () => JSON.parse(localStorage.getItem(KEY) ?? 'null')

/** Falso se la partita è passata a un'altra finestra o a una versione più nuova del gioco. */
function ownsSave() {
	try {
		const save = read()
		return !save || (save.version <= VERSION && !(save.opened > OPENED))
	} catch {
		return true
	}
}

export interface LoadedGame {
	game: SavedGame
	/** Secondi passati dall'ultimo salvataggio. */
	away: number
	/** Viene da quando ogni mare era una mappa a sé. */
	joined: boolean
}

/** La partita salvata, solo da guardare: a salvare resta la finestra che la sta giocando. */
export const peekSave = () => parseSave()

/** La partita salvata e i secondi passati da allora. Da qui in poi è questa finestra a salvare. */
export function loadSave(): LoadedGame | undefined {
	const saved = parseSave()
	try {
		const text = localStorage.getItem(KEY)
		if (saved?.joined && text) localStorage.setItem(APART_KEY, text)
		if (saved) localStorage.setItem(KEY, JSON.stringify({ ...read(), opened: OPENED }))
		// Una partita che non si riesce a leggere si mette da parte invece di perderla.
		else if (text) localStorage.setItem(UNREAD_KEY, text)
		// Se nel frattempo il gioco ha imparato a leggerla, si può riprendere dalle Impostazioni.
		const unread = localStorage.getItem(UNREAD_KEY)
		if (unread && !localStorage.getItem(SHELF_KEY) && parseSave(JSON.parse(unread))) {
			localStorage.setItem(SHELF_KEY, unread)
			localStorage.removeItem(UNREAD_KEY)
		}
	} catch {
		// Memoria piena: la partita letta resta buona.
	}
	return saved
}

/** La partita messa da parte quando se ne comincia un'altra. */
export function shelved(): { level: number; ports: number } | null {
	try {
		const save = JSON.parse(localStorage.getItem(SHELF_KEY) ?? 'null')
		return save && { level: save.player.level, ports: save.ports.filter((p: SavedPort) => p.owner !== 'enemy').length }
	} catch {
		return null
	}
}

/** Mette da parte la partita in corso e riprende l'altra, oppure ne lascia cominciare una nuova. */
export function swapSave(fresh: boolean) {
	const current = localStorage.getItem(KEY)
	const other = fresh ? null : localStorage.getItem(SHELF_KEY)
	if (current) localStorage.setItem(SHELF_KEY, current)
	if (other) localStorage.setItem(KEY, JSON.stringify({ ...JSON.parse(other), opened: 0 }))
	else localStorage.removeItem(KEY)
}

const FILE_KIND = 'arrg2'

export const saveText = () => JSON.stringify({ kind: FILE_KIND, save: read() })

/** La partita salvata come file, da riaprire su un altro dispositivo. */
export function saveFile() {
	const save = read()
	const day = new Date(save.at).toLocaleDateString('sv')
	return new File([saveText()], `arrg-livello-${save.player.level}-${day}.json`, { type: 'application/json' })
}

export interface FoundSave {
	level: number
	ports: number
	at: number
	/** Il testo da passare a `adoptSave`. */
	text: string
}

/** Legge un file di partita, oppure dice perché non va bene. */
export function openSave(text: string): FoundSave | string {
	try {
		const { kind, save } = JSON.parse(text)
		if (kind !== FILE_KIND || !save) return 'Questo file non è una partita di Arrg'
		if (save.version > VERSION) return 'Questa partita viene da una versione più recente: chiudi e riapri il gioco per aggiornarlo'
		const game = parseSave(save)?.game
		if (!game) return 'Il file della partita è rovinato'
		const ports = game.ports.filter(p => p.owner !== 'enemy').length
		return { level: game.player.level, ports, at: save.at, text: JSON.stringify({ ...save, opened: 0 }) }
	} catch {
		return 'Questo file non è una partita di Arrg'
	}
}

/** La partita del file diventa quella in corso, e quella in corso si mette da parte. */
export function adoptSave({ text }: FoundSave) {
	const current = localStorage.getItem(KEY)
	if (current) localStorage.setItem(SHELF_KEY, current)
	localStorage.setItem(KEY, text)
}

export function parseSave(from?: ReturnType<typeof read>): LoadedGame | undefined {
	try {
		const save = from ?? read()
		if (!save || ![1, 2, 3, 4, 5, VERSION].includes(save.version)) return undefined
		const game = mend(convert(save))
		if (!isValid(game)) return undefined
		return { game, away: Math.max(0, (Date.now() - (save.at ?? Date.now())) / 1000), joined: save.version < 6 }
	} catch {
		return undefined
	}
}

/** Falso se questa finestra non può più salvare. */
export function writeSave({ world, map, vision }: Game, ship: Ship) {
	const { ports, routes, ships, time, lairs, seas, tally, respawns } = world
	if (!ownsSave()) return false
	const { x, z, heading, hp, gold, level, xp, points, gear, cargo, mood, freeRespec } = ship
	const player: SavedPlayer = {
		x, z, heading, hp, gold, level, xp, points, gear, cargo, mood, freeRespec,
		// Conta solo se è già in porto, non se ci sta andando.
		dockPort: ship.docked ? ship.dockPort : null,
	}
	try {
		localStorage.setItem(KEY, JSON.stringify({
			version: VERSION,
			opened: OPENED,
			at: Date.now(),
			map,
			time,
			tally,
			seas: seas.map(({ number, map, generated, beaten }) => ({
				number, map, generated, beaten,
				lairs: lairs.filter(lair => lair.sea === number).map(lair => (lair.shipId === null ? Math.max(0, lair.left) : 0)),
				explored: pack(vision.tile(boundsOf(number, number), SEA_CELLS)),
			})),
			player,
			ports: ports
				.filter(i => i.owner === 'player' || i.levels.store > 1 || i.levels.work > 1 || i.levels.step > 0)
				.map(({ id, owner, chest, stock, levels, share, truceUntil, garrison }): SavedPort => ({ id, owner, chest, stock, levels, share, truceUntil, garrison })),
			guards: [
				...ships
					.filter(s => s.owner === 'enemy' && s.guards && s.hp < statsFor(s).maxHp)
					.map(({ guards, home, hp }): SavedGuard => ({ ...home, port: guards!, hp })),
				...respawns.filter(r => r.spawn.guards).map(({ spawn, left }): SavedGuard => ({ ...spawn.home, port: spawn.guards!, left })),
			],
			fleet: ships
				.filter(s => s.owner === 'player' && isWarship(s))
				.map(({ x, z, heading, hp, level, points, category, post }): SavedWarship => ({
					x, z, heading, hp, level, points,
					category: category as WarshipId,
					post: post?.kind === 'escort' ? { ...post, id: routes.findIndex(r => r.id === post.id) } : (post ?? { kind: 'follow', id: 0 }),
				})),
			routes: routes.map(({ stops, next, earned, shipId, renew, losses, selling, level: last }): SavedRoute => {
				const trader = ships.find(s => s.id === shipId)
				if (!trader) return { stops, next, earned, renew, losses, level: last, ship: null }
				const { x, z, heading, hp, level, points, gear, cargo, gold } = trader
				return { stops, next, earned, renew, losses, selling, level: last, ship: { x, z, heading, hp, level, points, gear, cargo, gold } }
			}),
		}))
	} catch {
		// Memoria piena o navigazione privata: si gioca lo stesso, senza salvare.
	}
	return true
}

export const NO_TRIALS: Trials = { heal: false, hold: false, supplies: false, clock: false }

/** Bordi morbidi: spenti, normali, massimi. */
export type Smoothing = 0 | 1 | 2

export interface Settings {
	/** Dopo un trascinamento la visuale torna sulla nave. */
	autoCenter: boolean
	richEffects: boolean
	smoothing: Smoothing
	/** Nebbia a strati sul mare mai visto, invece di un velo piatto. */
	cubeFog: boolean
	/** I danni fatti e ricevuti, in numeri sopra le navi. */
	damageNumbers: boolean
	/** Mostra gli strumenti per provare il gioco. */
	debug: boolean
	/** Gli aiuti accesi per le prove. */
	trials: Trials
	/** La finestra delle prove è aperta. */
	bench: boolean
	sound: Volumes
}

/** Tre scelte pronte per la grafica. Ogni voce resta regolabile da sola. */
export const PRESETS: { name: string; set: Pick<Settings, 'richEffects' | 'cubeFog' | 'smoothing'> }[] = [
	{ name: 'Leggera', set: { richEffects: false, cubeFog: false, smoothing: 0 } },
	{ name: 'Normale', set: { richEffects: true, cubeFog: true, smoothing: 1 } },
	{ name: 'Massima', set: { richEffects: true, cubeFog: true, smoothing: 2 } },
]

export function loadSettings(): Settings {
	const defaults: Settings = {
		autoCenter: true,
		// Chiave usata dalla prima versione del prototipo.
		richEffects: localStorage.getItem('arrg2.effects') !== 'low',
		smoothing: 1,
		cubeFog: true,
		damageNumbers: true,
		debug: false,
		trials: NO_TRIALS,
		bench: false,
		// Si comincia in silenzio: chi vuole i suoni li accende con un tocco.
		sound: { muted: true, music: 0.6, effects: 0.7 },
	}
	try {
		return { ...defaults, ...JSON.parse(localStorage.getItem(SETTINGS_KEY) ?? '{}') }
	} catch {
		return defaults
	}
}

export function writeSettings(settings: Settings) {
	localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings))
}

const LOST_KEY = 'arrg2.gpuLost'
const BARE_KEY = 'arrg2.bare'

/** La scheda video è caduta anche con gli effetti ridotti: si toglie tutto il superfluo. */
export const isBare = () => localStorage.getItem(BARE_KEY) !== null
export const clearBare = () => localStorage.removeItem(BARE_KEY)

/** La scheda video si è interrotta: al prossimo avvio si parte leggeri, e si spiega perché. */
export function markLost() {
	if (!loadSettings().richEffects) localStorage.setItem(BARE_KEY, 'yes')
	writeSettings({ ...loadSettings(), richEffects: false, cubeFog: false, smoothing: 0 })
	localStorage.setItem(LOST_KEY, 'yes')
}

export function wasLost() {
	const lost = localStorage.getItem(LOST_KEY) !== null
	localStorage.removeItem(LOST_KEY)
	return lost
}
