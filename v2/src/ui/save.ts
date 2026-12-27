import { NO_GEAR, NO_GOODS, pointsFor, STARTING_MOOD, STARTING_GOODS } from '../sim/data'
import type { SavedGame, SavedPlayer, SavedRoute } from '../sim/game'
import type { Goods, Ship, World } from '../sim/types'

const KEY = 'arrg2.save'
const SETTINGS_KEY = 'arrg2.settings'
/** Da aumentare quando cambia il formato, insieme a una conversione dal precedente. */
const VERSION = 4

/** Prima della versione 3 il giocatore aveva solo l'isola di partenza. */
const HOME = { id: 1, chest: 0 }

/** Prima della versione 4 le isole non avevano magazzino. */
const withStore = (island: { id: number; chest: number }) => ({
	...island,
	stock: { ...NO_GOODS },
	levels: { store: 1, work: 1 },
})

/** Dalla versione 1, che salvava solo posizione, vita e oro. */
function fromVersion1(old: Pick<SavedPlayer, 'x' | 'z' | 'heading' | 'hp' | 'gold'>): SavedGame {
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
	player: Omit<SavedPlayer, 'cargo'> & { supplies: Partial<Goods> }
}): SavedGame {
	const { supplies, ...player } = old.player
	return {
		map: old.map,
		player: { ...player, cargo: { ...NO_GOODS, ...supplies } },
		islands: (old.islands ?? [HOME]).map(withStore),
		routes: [],
	}
}

function isValid({ map, player: p, islands, routes }: SavedGame) {
	return (
		islands.length > 0 &&
		routes.every(route => route.stops.length > 1) &&
		[
			...islands.flatMap(i => [i.id, i.chest, ...Object.values(i.stock), ...Object.values(i.levels)]),
			...routes.flatMap(({ next, earned, ship }) => [next, earned, ship?.hp ?? 0, ship?.level ?? 0]),
			map, p.x, p.z, p.heading, p.hp, p.gold, p.level, p.xp, p.mood,
			...Object.values(p.points), ...Object.values(p.gear), ...Object.values(p.cargo),
		].every(Number.isFinite)
	)
}

/** Questa finestra: salva solo l'ultima aperta, altrimenti una più vecchia cancellerebbe i progressi. */
const WINDOW = Math.random().toString(36).slice(2)

const read = () => JSON.parse(localStorage.getItem(KEY) ?? 'null')

/** Falso se la partita è passata a un'altra finestra o a una versione più nuova del gioco. */
function ownsSave() {
	try {
		const save = read()
		return !save || (save.version <= VERSION && (!save.by || save.by === WINDOW))
	} catch {
		return true
	}
}

/** La partita salvata e i secondi passati da allora. Da qui in poi è questa finestra a salvare. */
export function loadSave(): { game: SavedGame; away: number } | undefined {
	const saved = parseSave()
	try {
		const text = localStorage.getItem(KEY)
		if (saved) localStorage.setItem(KEY, JSON.stringify({ ...read(), by: WINDOW }))
		// Una partita che non si riesce a leggere si mette da parte invece di perderla.
		else if (text) localStorage.setItem(`${KEY}.unread`, text)
	} catch {
		// Memoria piena: la partita letta resta buona.
	}
	return saved
}

function parseSave(): { game: SavedGame; away: number } | undefined {
	try {
		const save = read()
		if (!save || ![1, 2, 3, VERSION].includes(save.version)) return undefined
		const game: SavedGame =
			save.version === 1 ? fromVersion1(save.player) : save.version < 4 ? fromVersion3(save) : save
		if (!isValid(game)) return undefined
		return { game, away: Math.max(0, (Date.now() - (save.at ?? Date.now())) / 1000) }
	} catch {
		return undefined
	}
}

/** Falso se questa finestra non può più salvare. */
export function writeSave({ map, islands, routes, ships }: World, ship: Ship) {
	if (!ownsSave()) return false
	const { x, z, heading, hp, gold, level, xp, points, gear, cargo, mood, freeRespec } = ship
	const player: SavedPlayer = {
		x, z, heading, hp, gold, level, xp, points, gear, cargo, mood, freeRespec,
		// Conta solo se è già in porto, non se ci sta andando.
		dockIsland: ship.docked ? ship.dockIsland : null,
	}
	try {
		localStorage.setItem(KEY, JSON.stringify({
			version: VERSION,
			by: WINDOW,
			at: Date.now(),
			map,
			player,
			islands: islands.filter(i => i.owner === 'player').map(({ id, chest, stock, levels }) => ({ id, chest, stock, levels })),
			routes: routes.map(({ stops, next, earned, shipId }): SavedRoute => {
				const trader = ships.find(s => s.id === shipId)
				if (!trader) return { stops, next, earned, ship: null }
				const { x, z, heading, hp, level, points, gear, cargo } = trader
				return { stops, next, earned, ship: { x, z, heading, hp, level, points, gear, cargo } }
			}),
		}))
	} catch {
		// Memoria piena o navigazione privata: si gioca lo stesso, senza salvare.
	}
	return true
}

export interface Settings {
	/** Dopo un trascinamento la visuale torna sulla nave. */
	autoCenter: boolean
	richEffects: boolean
	/** Mostra gli strumenti per provare il gioco. */
	debug: boolean
}

export function loadSettings(): Settings {
	const defaults: Settings = {
		autoCenter: true,
		// Chiave usata dalla prima versione del prototipo.
		richEffects: localStorage.getItem('arrg2.effects') !== 'low',
		debug: false,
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
