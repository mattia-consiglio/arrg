import { ISLANDS, pointsFor, NO_GEAR, STARTING_MOOD, STARTING_SUPPLIES } from '../sim/data'
import type { SavedGame, SavedPlayer } from '../sim/game'
import type { Ship, World } from '../sim/types'

const KEY = 'arrg2.save'
const SETTINGS_KEY = 'arrg2.settings'
/** Da aumentare quando cambia il formato, insieme a una conversione dal precedente. */
const VERSION = 3

/** Prima della versione 3 il giocatore aveva solo l'isola di partenza. */
const HOME = { id: 1, chest: 0 }

/** Dalla versione 1, che salvava solo posizione, vita e oro. */
function fromVersion1(old: Pick<SavedPlayer, 'x' | 'z' | 'heading' | 'hp' | 'gold'>): SavedGame {
	return {
		islands: [HOME],
		map: Date.now() | 0,
		player: {
			...old,
			level: 1,
			xp: 0,
			points: pointsFor('flagship', 1),
			gear: { ...NO_GEAR },
			supplies: { ...STARTING_SUPPLIES },
			mood: STARTING_MOOD,
			freeRespec: false,
			dockIsland: null,
		},
	}
}

function isValid({ map, player: p, islands }: SavedGame) {
	return islands.length > 0 && [
		...islands.flatMap(i => [i.id, i.chest]),
		map, p.x, p.z, p.heading, p.hp, p.gold, p.level, p.xp, p.mood,
		p.points.life, p.points.attack, p.points.hold,
		p.gear.hull, p.gear.guns, p.gear.sails,
		p.supplies.food, p.supplies.water, p.supplies.rum,
	].every(Number.isFinite)
}

/** Le isole hanno continuato a incassare a gioco chiuso, fino a riempire la cassa. */
function earnWhileAway(game: SavedGame, minutes: number) {
	for (const owned of game.islands) {
		const island = ISLANDS.find(i => i.id === owned.id)
		if (island) owned.chest = Math.min(island.chestSize, owned.chest + island.income * Math.max(0, minutes))
	}
}

export function loadSave(): SavedGame | undefined {
	try {
		const save = JSON.parse(localStorage.getItem(KEY) ?? 'null')
		if (!save) return undefined
		if (![1, 2, VERSION].includes(save.version)) return undefined
		const game: SavedGame =
			save.version === 1 ? fromVersion1(save.player) : { islands: [HOME], ...save }
		if (!isValid(game)) return undefined
		earnWhileAway(game, (Date.now() - (save.at ?? Date.now())) / 60_000)
		return game
	} catch {
		return undefined
	}
}

export function writeSave({ map, islands }: World, ship: Ship) {
	const { x, z, heading, hp, gold, level, xp, points, gear, supplies, mood, freeRespec } = ship
	const player: SavedPlayer = {
		x, z, heading, hp, gold, level, xp, points, gear, supplies, mood, freeRespec,
		// Conta solo se è già in porto, non se ci sta andando.
		dockIsland: ship.docked ? ship.dockIsland : null,
	}
	try {
		localStorage.setItem(KEY, JSON.stringify({
			version: VERSION,
			at: Date.now(),
			map,
			player,
			islands: islands.filter(i => i.owner === 'player').map(({ id, chest }) => ({ id, chest })),
		}))
	} catch {
		// Memoria piena o navigazione privata: si gioca lo stesso, senza salvare.
	}
}

export interface Settings {
	/** Dopo un trascinamento la visuale torna sulla nave. */
	autoCenter: boolean
	richEffects: boolean
}

export function loadSettings(): Settings {
	const defaults: Settings = {
		autoCenter: true,
		// Chiave usata dalla prima versione del prototipo.
		richEffects: localStorage.getItem('arrg2.effects') !== 'low',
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
