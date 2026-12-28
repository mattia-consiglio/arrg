import { CATEGORIES, shipLength } from './data'
import { shoreDistance, type Land } from './path'
import type { Point, Port, Ship } from './types'

/** Il molo e il posto accanto dove si ormeggia. `side` è di lato, `forward` verso il largo dal centro del molo. */

type Quay = Pick<Port, 'dock' | 'dockHeading'>

/** Fin dove arriva il pontile verso il largo, e metà della sua larghezza. */
const PIER = { end: 4, half: 1.6 }
/** Acqua tra lo scafo e il pontile, e tra la poppa e la riva. */
const GAP = 0.7
const SHORE = 3

const place = ({ dock, dockHeading }: Quay, side: number, forward: number): Point => {
	const [sin, cos] = [Math.sin(dockHeading), Math.cos(dockHeading)]
	return { x: dock.x + sin * forward + cos * side, z: dock.z + cos * forward - sin * side }
}

/** Dove si trova un punto rispetto al molo. */
export function fromPier({ dock, dockHeading }: Quay, p: Point) {
	const [sin, cos] = [Math.sin(dockHeading), Math.cos(dockHeading)]
	const [dx, dz] = [p.x - dock.x, p.z - dock.z]
	return { side: dx * cos - dz * sin, forward: dx * sin + dz * cos }
}

/** Il pontile come terra per chi calcola le rotte, così nessuna nave ci passa sopra. */
export const pierLand = (port: Quay) => ({
	center: port.dock,
	radius: 12,
	land: [-8, -4, 0, PIER.end - PIER.half].map(forward => ({ ...place(port, 0, forward), r: PIER.half })),
})

const sides = new WeakMap<Point, number>()
/** Il lato del molo con più acqua: 1 o -1. Dall'altro si fermano i mercantili. */
export function openSide(islands: Land[], port: Quay) {
	let side = sides.get(port.dock)
	if (!side) {
		const water = (s: number) => shoreDistance(islands, place(port, s * 5, -4))
		side = water(1) >= water(-1) ? 1 : -1
		sides.set(port.dock, side)
	}
	return side
}

type Hull = Pick<Ship, 'level' | 'category'>

const offside = ({ level, category }: Hull) => PIER.half + GAP + (shipLength(level) * CATEGORIES[category].beam) / 2

/** Accanto al pontile, con la poppa verso riva. */
export function berthAt(islands: Land[], port: Quay, ship: Hull): Point {
	const side = openSide(islands, port) * offside(ship)
	const half = shipLength(ship.level) / 2
	let forward = 0
	while (forward < 12 && shoreDistance(islands, place(port, side, forward - half)) < SHORE) forward += 0.5
	return place(port, side, forward)
}

/** Dove si ferma il mercantile numero `index`: il lato migliore del molo resta alla nave del giocatore. */
export function traderBerth(islands: Land[], port: Quay, index: number) {
	const open = openSide(islands, port)
	return index ? place(port, (index % 2 ? 14 : -14) * open, 22 + 13 * Math.floor((index - 1) / 2)) : place(port, -11 * open, 4)
}

/** Una cala appartata, lontana dal molo e dai cannoni delle torri: qui i contrabbandieri aspettano le barche del porto. */
export function coveBerth(islands: Land[], port: Quay, index: number) {
	const open = openSide(islands, port)
	return place(port, -(40 + 13 * index) * open, 14)
}

/** Al largo del pontile, in linea con il posto di ormeggio: da qui si entra di poppa e si esce di prua. */
export const approachTo = (port: Quay, ship: Hull, side: number) =>
	place(port, Math.sign(side) * offside(ship), PIER.end + shipLength(ship.level) / 2 + 3)

/** Vero se girandosi la nave urterebbe il pontile. */
export function besidePier(port: Quay, ship: Hull & Point) {
	const { side, forward } = fromPier(port, ship)
	const half = shipLength(ship.level) / 2
	return Math.abs(side) < PIER.half + half && forward > -14 && forward < PIER.end + half
}
