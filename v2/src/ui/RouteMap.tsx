import type { Point } from '../sim/types'
import type { Hud, Session } from './session'

type RouteInfo = Hud['routes'][number]

/** Il lato più lungo del disegno, senza i margini. */
const SIZE = { width: 140, height: 92 }
const MARGIN = 10

/** Le isole toccate da un giro e la strada della nave, viste dall'alto come sulla mappa grande. */
export function RouteMap({ route, session }: { route: RouteInfo; session: Session }) {
	const { fleet, world } = session.game
	const real = world.routes.find(r => r.id === route.id)
	if (!real || route.stops.length < 2) return null
	const { legs } = fleet.plan(real)
	const ship = fleet.shipOf(real)
	const ports = [...new Set(route.stops.map(s => s.portId))].map(id => world.ports.find(p => p.id === id)!)
	const islands = world.islands.filter(i => ports.some(p => p.islandId === i.id))
	const line = [legs[legs.length - 1].at(-1)!, ...legs.flat()]
	const land = islands.flatMap(i => i.land)

	// Tutto in pixel del disegno, così linee e porti hanno lo stesso spessore in ogni giro.
	const edges = [...line.map(p => ({ ...p, r: 0 })), ...land]
	const left = Math.min(...edges.map(p => p.x - p.r))
	const top = Math.min(...edges.map(p => p.z - p.r))
	const wide = Math.max(...edges.map(p => p.x + p.r)) - left
	const tall = Math.max(...edges.map(p => p.z + p.r)) - top
	const scale = Math.min(SIZE.width / wide, SIZE.height / tall)
	const at = (p: Point) => ({ x: (p.x - left) * scale, y: (p.z - top) * scale })
	const circle = (p: Point) => ({ cx: at(p).x, cy: at(p).y })
	const box = [-MARGIN, -MARGIN, wide * scale + MARGIN * 2, tall * scale + MARGIN * 2].map(n => n.toFixed(1)).join(' ')

	return (
		<svg className="route-map" viewBox={box} role="img" aria-label={`Rotta: ${ports.map(p => p.name).join(', ')}`}>
			{(['shore', 'land'] as const).map(kind => (
				<g key={kind} className={kind}>
					{land.map((c, i) => (
						<circle key={i} {...circle(c)} r={c.r * scale + (kind === 'shore' ? 2 : 0)} />
					))}
				</g>
			))}
			<polyline className="under" points={line.map(p => `${at(p).x},${at(p).y}`).join(' ')} />
			<polyline points={line.map(p => `${at(p).x},${at(p).y}`).join(' ')} />
			{ports.map(p => (
				<circle key={p.id} className="stop" {...circle(p.dock)} r={4.5}>
					<title>{p.name}</title>
				</circle>
			))}
			{ship && (
				<path
					className="ship"
					d="M0 -8 L5 6 L0 3 L-5 6 Z"
					transform={`translate(${at(ship).x} ${at(ship).y}) rotate(${180 - (ship.heading * 180) / Math.PI})`}
				/>
			)}
		</svg>
	)
}
