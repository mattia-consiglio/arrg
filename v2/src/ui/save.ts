import type { SavedPlayer } from '../sim/game'

const KEY = 'arrg2.save'
/** Da aumentare quando cambia il formato, insieme a una conversione dal precedente. */
const VERSION = 1

interface Save {
	version: number
	player: SavedPlayer
}

export function loadSave(): SavedPlayer | undefined {
	try {
		const save = JSON.parse(localStorage.getItem(KEY) ?? 'null') as Save | null
		if (save?.version !== VERSION) return undefined
		const { x, z, heading, hp, gold } = save.player
		return [x, z, heading, hp, gold].every(Number.isFinite) ? save.player : undefined
	} catch {
		return undefined
	}
}

export function writeSave(player: SavedPlayer) {
	const { x, z, heading, hp, gold } = player
	try {
		localStorage.setItem(KEY, JSON.stringify({ version: VERSION, player: { x, z, heading, hp, gold } }))
	} catch {
		// Memoria piena o navigazione privata: si gioca lo stesso, senza salvare.
	}
}

export function loadEffects() {
	return localStorage.getItem('arrg2.effects') !== 'low'
}

export function writeEffects(rich: boolean) {
	localStorage.setItem('arrg2.effects', rich ? 'high' : 'low')
}
