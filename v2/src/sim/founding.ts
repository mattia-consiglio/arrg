import { FIRST_ATLAS, generateAtlas } from './atlas'
import { idIn, ISLANDS_EACH, LAIRS_EACH, moved, originOf, PORTS_EACH } from './chart'
import { AGGRESSIVE_LEVEL, NO_GOODS } from './data'
import { GOAL, shelfSize } from './ammo'
import { placeLairs } from './monsters'
import { farIslandNames, farPortNames, islandNames, portNames } from './names'
import { mapOfSea, portInSea, seaOf } from './seas'
import type { EnemySpawn, Island, Lair, Port, Sea } from './types'

/** Ciò che si ricorda di un mare da una partita all'altra. Porti, navi e rotte stanno con quelli degli altri mari. */
export interface SavedSea {
	number: number
	/** Seme della sua mappa. */
	map: number
	/** Falso per il primo mare delle partite cominciate quando la mappa era uguale per tutti. */
	generated: boolean
	beaten: boolean
	/** Secondi di attesa di ogni covo. */
	lairs: number[]
	/** Il mare già esplorato: un quadrato di caselle da un muro all'altro. */
	explored?: Uint8Array
	/** Secondi di produzione ancora da recuperare, per i mari lasciati quando ognuno era una mappa a sé. */
	owed?: number
}

export interface Founding {
	sea: Sea
	islands: Island[]
	ports: Port[]
	/** Chi ci vive. Si calcola solo quando il mare si apre. */
	dwellers: () => { lairs: Lair[]; spawns: EnemySpawn[] }
}

/** Fa nascere un mare al suo posto nel mondo. Lo stesso numero di partenza dà sempre lo stesso mondo. */
export function foundSea(number: number, firstMap: number, open: boolean, saved?: SavedSea): Founding {
	const info = seaOf(number)
	const map = saved?.map ?? (number === 1 ? firstMap : mapOfSea(firstMap, number))
	const generated = saved?.generated ?? true
	const atlas = generated ? generateAtlas(map) : FIRST_ATLAS
	const at = originOf(number)
	const lands = number === 1 ? islandNames(map, ISLANDS_EACH) : farIslandNames(firstMap, number, ISLANDS_EACH)
	const harbours = number === 1 ? portNames(map, PORTS_EACH) : farPortNames(firstMap, number, PORTS_EACH)
	return {
		sea: { ...info, map, generated, open, beaten: saved?.beaten ?? false, bossId: null },
		islands: atlas.islands.map((island, i) => ({
			...island,
			id: idIn(number, island.id, ISLANDS_EACH),
			sea: number,
			name: lands[i],
			center: moved(island.center, at),
			land: island.land.map(c => moved(c, at)),
		})),
		ports: atlas.ports.map(plan => portInSea(plan, info)).map((port, i) => ({
			...port,
			id: idIn(number, port.id, PORTS_EACH),
			islandId: idIn(number, port.islandId, ISLANDS_EACH),
			sea: number,
			name: harbours[i],
			dock: moved(port.dock, at),
			// Oltre un varco chiuso non c'è ancora nessuno ad aspettare.
			owner: open ? port.owner : 'enemy',
			chest: 0,
			stock: { ...NO_GOODS },
			levels: { store: 1, work: 1, step: 0, tower: 0 },
			share: 1,
			refit: 0,
			shelf: shelfSize(port),
			goal: GOAL,
			workshop: null,
			pace: 1,
			quality: {},
			truceUntil: 0,
			garrison: { ward: 0, bomb: 0, level: 1, losses: 0 },
		})),
		dwellers: () => ({
			// La posa dei covi si calcola attorno al centro, com'è sempre stata: così non si spostano nelle partite già cominciate.
			lairs: placeLairs(map, atlas, info).map((lair, i) => ({ ...moved(lair, at), id: idIn(number, lair.id, LAIRS_EACH), sea: number, left: saved?.lairs[i] ?? 0 })),
			spawns: atlas.spawns.map(spawn => ({ ...spawn, home: moved(spawn.home, at), level: spawn.level + info.rise, fierce: spawn.level >= AGGRESSIVE_LEVEL })),
		}),
	}
}
