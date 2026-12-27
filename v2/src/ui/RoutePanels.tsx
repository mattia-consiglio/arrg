import { GOOD_IDS, GOODS } from '../sim/data'
import type { GoodId, Stop } from '../sim/types'
import { Gold, IconButton } from './controls'
import { Icon } from './Icon'
import { Panel, type Props } from './Panels'
import type { Hud } from './session'

type RouteInfo = Hud['routes'][number]

const STATES: Record<RouteInfo['state'], string> = {
	lost: 'Nave affondata: comprane un\'altra al cantiere',
	fleeing: 'In fuga da un nemico',
	docked: 'In porto',
	sailing: 'In viaggio',
}

const time = (seconds: number) => `${Math.floor(seconds / 60)}:${String(Math.round(seconds % 60)).padStart(2, '0')}`

/** Durata di un giro e probabilità che fili liscio. */
const Odds = ({ route }: { route: RouteInfo }) => (
	<>
		<span className="coins" title="Durata di un giro">
			<Icon name="clock" size={22} /> {time(route.seconds)}
		</span>
		<span
			className={`coins ${route.chance < 0.7 ? 'bad' : route.quiet ? 'good' : ''}`}
			title="Probabilità di un giro senza attacchi"
		>
			<Icon name="danger" size={22} /> {Math.round(route.chance * 100)}%
		</span>
	</>
)

export function RoutesPanel({ hud, session, close, edit }: Props & { edit: (id: number) => void }) {
	return (
		<Panel title="Rotte" side={<Gold value={hud.gold} />} close={close}>
			{!hud.routes.length && (
				<p className="lead">
					{hud.owned.length < 2
						? 'Una rotta collega due isole tue. Conquista la seconda, poi compra un mercantile al cantiere.'
						: `Compra un mercantile al cantiere: ce l'hanno ${hud.shipyards.join(' e ')}. Comincerà subito a commerciare.`}
				</p>
			)}
			{hud.routes.map(route => (
				<article className="route" key={route.id}>
					<div className="row">
						<Icon name="ship" size={32} />
						<span className="name">
							{route.state === 'lost' ? 'Mercantile' : `Mercantile Liv ${route.level}`}
							<small>{STATES[route.state]}</small>
						</span>
						{route.state !== 'lost' && (
							<span className="coins">
								<Icon name="life" size={22} /> {route.hp}/{route.maxHp}
							</span>
						)}
						<Odds route={route} />
						<span className="coins" title="Guadagno totale">
							<Icon name="gold" size={22} /> +{route.earned}
						</span>
						<IconButton icon="map" label="Modifica il percorso sulla mappa" act={() => edit(route.id)} />
					</div>
					<Stops route={route} owned={hud.owned} change={stops => session.setStops(route.id, stops)} />
				</article>
			))}
		</Panel>
	)
}

function Stops({ route, owned, change }: { route: RouteInfo; owned: Hud['owned']; change: (stops: Stop[]) => void }) {
	const { stops } = route
	const patch = (i: number, next: Partial<Stop>) => change(stops.map((s, k) => (k === i ? { ...s, ...next } : s)))
	/** Scegliere l'isola di un'altra tappa le scambia. I punti intermedi non valgono più. */
	const moveTo = (i: number, islandId: number) => {
		const twin = stops.findIndex(s => s.islandId === islandId)
		change(
			stops.map((s, k) => ({
				...s,
				via: [],
				islandId: k === i ? islandId : k === twin ? stops[i].islandId : s.islandId,
			})),
		)
	}
	const spare = owned.find(o => stops.every(s => s.islandId !== o.id))
	return (
		<ol className="stops">
			{stops.map((stop, i) => (
				<li key={i}>
					<select
						aria-label={`Isola della tappa ${i + 1}`}
						value={stop.islandId}
						onChange={e => moveTo(i, Number(e.target.value))}
					>
						{owned.map(({ id, name }) => (
							<option key={id} value={id}>
								{name}
							</option>
						))}
					</select>
					<button
						className="with-icon"
						onClick={() => patch(i, { deliver: stop.deliver === 'sell' ? 'store' : 'sell' })}
					>
						<Icon name={stop.deliver === 'sell' ? 'gold' : 'store'} />
						{stop.deliver === 'sell' ? 'Vendi' : 'Deposita'}
					</button>
					<label className="load">
						{stop.load && <Icon name={stop.load} />}
						Carica
						<select
							value={stop.load ?? ''}
							onChange={e => patch(i, { load: (e.target.value || null) as GoodId | null })}
						>
							<option value="">niente</option>
							{GOOD_IDS.map(id => (
								<option key={id} value={id}>
									{GOODS[id].name}
								</option>
							))}
						</select>
					</label>
					{stops.length > 2 && (
						<IconButton icon="close" label="Togli la tappa" act={() => change(stops.filter((_, k) => k !== i))} />
					)}
				</li>
			))}
			{spare && (
				<li>
					<IconButton
						icon="plus"
						label="Aggiungi una tappa"
						act={() =>
							change([
								// Dalla tappa finale si va ora verso quella nuova.
								...stops.map((s, i) => (stops.length === 2 || i === stops.length - 1 ? { ...s, via: [] } : s)),
								{ islandId: spare.id, deliver: 'sell', load: null, via: [] },
							])
						}
					>
						Tappa
					</IconButton>
				</li>
			)}
		</ol>
	)
}

/** In basso mentre si trascinano i punti sulla mappa. */
export const RouteBar = ({ route, done }: { route: RouteInfo; done: () => void }) => (
	<section className="target route-bar" aria-label="Modifica della rotta">
		<p>
			Trascina <b>+</b> per deviare, tocca un punto per toglierlo
		</p>
		<Odds route={route} />
		<IconButton icon="check" label="Fatto" fire act={done} />
	</section>
)

export function AwayPanel({ away, close }: { away: NonNullable<Hud['away']>; close: () => void }) {
	const minutes = Math.round(away.seconds / 60)
	return (
		<Panel title="Mentre eri via" close={close}>
			<p className="lead">
				Sono passati {minutes < 90 ? `${minutes} minuti` : `${Math.round(minutes / 60)} ore`}
				{away.seconds >= 86_400 && ', il massimo che si recupera'}.
			</p>
			<dl className="facts">
				<div>
					<dt>
						<Icon name="route" size={22} /> Portato dalle rotte, già tuo
					</dt>
					<dd>
						<Gold value={`+${away.sold}`} />
					</dd>
				</div>
				<div>
					<dt>
						<Icon name="port" size={22} /> Nelle casse dei porti, da ritirare
					</dt>
					<dd>
						<Gold value={away.chests} />
					</dd>
				</div>
			</dl>
		</Panel>
	)
}
