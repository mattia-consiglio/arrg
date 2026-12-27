import { pointsFor, NO_GEAR, STARTING_MOOD, STARTING_SUPPLIES } from '../sim/data'
import type { SavedGame, SavedPlayer } from '../sim/game'
import type { Ship } from '../sim/types'

const KEY = 'arrg2.save'
const SETTINGS_KEY = 'arrg2.settings'
/** Da aumentare quando cambia il formato, insieme a una conversione dal precedente. */
const VERSION = 2

/** Dalla versione 1, che salvava solo posizione, vita e oro. */
function fromVersion1(old: Pick<SavedPlayer, 'x' | 'z' | 'heading' | 'hp' | 'gold'>): SavedGame {
	return {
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

function isValid({ map, player: p }: SavedGame) {
	return [
		map, p.x, p.z, p.heading, p.hp, p.gold, p.level, p.xp, p.mood,
		p.points.life, p.points.attack, p.points.hold,
		p.gear.hull, p.gear.guns, p.gear.sails,
		p.supplies.food, p.supplies.water, p.supplies.rum,
	].every(Number.isFinite)
}

export function loadSave(): SavedGame | undefined {
	try {
		const save = JSON.parse(localStorage.getItem(KEY) ?? 'null')
		if (!save) return undefined
		const game: SavedGame = save.version === 1 ? fromVersion1(save.player) : save
		return (save.version === 1 || save.version === VERSION) && isValid(game) ? game : undefined
	} catch {
		return undefined
	}
}

export function writeSave(map: number, ship: Ship) {
	const { x, z, heading, hp, gold, level, xp, points, gear, supplies, mood, freeRespec } = ship
	const player: SavedPlayer = {
		x, z, heading, hp, gold, level, xp, points, gear, supplies, mood, freeRespec,
		// Conta solo se è già in porto, non se ci sta andando.
		dockIsland: ship.docked ? ship.dockIsland : null,
	}
	try {
		localStorage.setItem(KEY, JSON.stringify({ version: VERSION, map, player }))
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
