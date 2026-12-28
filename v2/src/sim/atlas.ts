import { AGGRESSIVE_LEVEL, dockAt, ENEMY_SPAWNS, ISLANDS, makeIsland, PORTS, WORLD_SIZE } from './data'
import { distance, shoreDistance } from './path'
import { nextRandom } from './random'
import type { EnemySpawn, Point } from './types'

/** Dove stanno isole, porti e nemici. Nasce tutto da un numero salvato con la partita. */
export interface Atlas {
	islands: typeof ISLANDS
	ports: typeof PORTS
	spawns: EnemySpawn[]
}

/** La mappa disegnata a mano delle prime versioni: chi l'ha già iniziata la tiene. */
export const FIRST_ATLAS: Atlas = { islands: ISLANDS, ports: PORTS, spawns: ENEMY_SPAWNS }

const TAU = Math.PI * 2
const HALF = WORLD_SIZE / 2
/** Mare libero tra le coste di due isole, e tra una costa e il bordo del mondo. */
const STRAIT = 175
const MARGIN = 48
/** L'isola di partenza sta verso il centro, dove i mostri sono più deboli. */
const START_REACH = 130
/** La prima rotta non deve essere un viaggio infinito. */
const FIRST_TRIP = 500
/** Moli di porti diversi. */
const DOCKS_APART = 80

type Random = () => number
const between = (random: Random, low: number, high: number) => low + random() * (high - low)

/** Un nucleo, un giro di colline che ci si sovrappongono e qualche punta più al largo. */
function shapeFor(size: number, random: Random): [number, number, number][] {
	const core = size * between(random, 0.42, 0.52)
	const shape: [number, number, number][] = [[0, 0, core]]
	const lobes = size < 40 ? 2 : 4 + Math.floor(random() * 3)
	const turn = random() * TAU
	for (let i = 0; i < lobes; i++) {
		const angle = turn + ((i + between(random, -0.4, 0.4)) / lobes) * TAU
		const r = core * between(random, 0.55, 0.95)
		const out = core * between(random, 0.7, 1.15)
		shape.push([Math.sin(angle) * out, Math.cos(angle) * out, r])
		if (size < 40 || random() < 0.45) continue
		const tip = r * between(random, 0.55, 0.75)
		const far = Math.min(size - tip, out + r * 0.85)
		shape.push([Math.sin(angle) * far, Math.cos(angle) * far, tip])
	}
	return shape
}

/** Le stesse quattro isole con i loro porti, ma con forma, posto e moli sempre diversi. */
function draw(random: Random): Atlas | null {
	const islands: Atlas['islands'] = []
	for (const { id, biome, radius } of ISLANDS) {
		const shape = shapeFor(radius * between(random, 0.94, 1.04), random)
		let placed = false
		for (let tries = 0; tries < 80 && !placed; tries++) {
			const reach = id === 1 ? START_REACH : HALF
			const isle = makeIsland({ id, biome, shape, center: { x: between(random, -reach, reach), z: between(random, -reach, reach) } })
			const { center, radius: r } = isle
			placed =
				Math.max(Math.abs(center.x), Math.abs(center.z)) + r + MARGIN < HALF &&
				islands.every(other => distance(other.center, center) > other.radius + r + STRAIT)
			if (placed) islands.push(isle)
		}
		if (!placed) return null
	}
	// La seconda isola da conquistare è la più vicina alla partenza, tra le due grandi.
	const [start, second, third] = islands
	const near = distance(start.center, second.center)
	if (near > distance(start.center, third.center) || near > FIRST_TRIP) return null

	const ports: Atlas['ports'] = []
	for (const isle of islands) {
		const here = PORTS.filter(p => p.islandId === isle.id)
		const turn = random() * TAU
		for (const [i, port] of here.entries()) {
			const heading = turn + ((i + between(random, -0.18, 0.18)) / here.length) * TAU
			const dockHeading = Math.atan2(Math.sin(heading), Math.cos(heading))
			ports.push({ ...port, dock: dockAt(isle, dockHeading), dockHeading })
		}
	}
	if (ports.some(a => ports.some(b => a !== b && distance(a.dock, b.dock) < DOCKS_APART))) return null
	// Lo stesso ordine di sempre: da lì dipendono nomi e salvataggi.
	ports.sort((a, b) => PORTS.findIndex(p => p.id === a.id) - PORTS.findIndex(p => p.id === b.id))
	return { islands, ports, spawns: scatter(islands, ports, random) }
}

/** I nemici, più forti quanto più si è lontani dal porto di partenza. */
function scatter(islands: Atlas['islands'], ports: Atlas['ports'], random: Random): EnemySpawn[] {
	const home = ports.find(p => p.id === 1)!.dock
	const second = ports.find(p => p.id === 2)!.dock
	const edge = HALF - 50
	const most = Math.max(...[-edge, edge].flatMap(x => [-edge, edge].map(z => distance(home, { x, z }))))
	const spawns: EnemySpawn[] = []
	for (const spawn of ENEMY_SPAWNS) {
		const wanted = 120 + ((most - 200) * (spawn.level - 1)) / (AGGRESSIVE_LEVEL - 1)
		let best: { at: Point; cost: number } | null = null
		for (let tries = 0; tries < 160; tries++) {
			const at = { x: between(random, -edge, edge), z: between(random, -edge, edge) }
			if (shoreDistance(islands, at) < 24) continue
			let cost = Math.abs(distance(home, at) - wanted)
			for (const other of spawns) cost += Math.max(0, 110 - distance(other.home, at)) * 3
			// I cacciatori stanno alla larga dalla prima rotta di chiunque.
			if (spawn.level >= AGGRESSIVE_LEVEL) cost += Math.max(0, 230 - distance(second, at)) * 5
			if (!best || cost < best.cost) best = { at, cost }
		}
		spawns.push({ ...spawn, home: best!.at })
	}
	return spawns
}

/** La mappa di un codice: lo stesso numero dà sempre la stessa. */
export function generateAtlas(map: number): Atlas {
	const state = { seed: map * 104_729 + 71 }
	for (let tries = 0; tries < 400; tries++) {
		const atlas = draw(() => nextRandom(state))
		if (atlas) return atlas
	}
	return FIRST_ATLAS
}
