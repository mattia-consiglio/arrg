import { COMMON_IDS, GOODS } from '../sim/data'
import { cargoUsed, traderUpgradeCost } from '../sim/progress'
import type { GoodId, Stop } from '../sim/types'
import { Gold, HoldBar, IconButton, Tabs } from './controls'
import { FleetTab, PortsTab } from './FleetPanels'
import { Icon, type IconName } from './Icon'
import { Panel, type Props } from './Panels'
import { Select, type Option } from './Select'
import type { Hud, Session } from './session'

type RouteInfo = Hud['routes'][number]

const stateOf = ({ state, place }: RouteInfo) =>
	({
		lost: "Nave affondata: comprane un'altra al cantiere",
		fleeing: 'In fuga da un nemico',
		idle: `Fermo a ${place}, senza rotta`,
		docked: `In porto: ${place}`,
		sailing: `Verso ${place}`,
	})[state]

const time = (seconds: number) => `${Math.floor(seconds / 60)}:${String(Math.round(seconds % 60)).padStart(2, '0')}`

/** Durata di un giro e probabilità che fili liscio. */
const Odds = ({ route }: { route: RouteInfo }) => (
	<>
		<span className="coins" title="Durata di un giro">
			<Icon name="clock" size={22} />
			<span>
				{time(route.seconds)} <small>a giro</small>
			</span>
		</span>
		<span
			className={`coins ${route.chance < 0.7 ? 'bad' : route.quiet ? 'good' : ''}`}
			title="Probabilità di un giro senza attacchi"
		>
			<Icon name="danger" size={22} />
			<span>
				{Math.round(route.chance * 100)}% <small>senza attacchi</small>
			</span>
		</span>
	</>
)

export type FleetTabId = 'routes' | 'fleet' | 'ports'
const TABS: Record<FleetTabId, { label: string; icon: IconName }> = {
	routes: { label: 'Mercantili', icon: 'ship' },
	fleet: { label: 'Navi da guerra', icon: 'ward' },
	ports: { label: 'Porti', icon: 'port' },
}

type CompanyProps = Props & { edit: (id: number) => void; tab: FleetTabId; setTab: (tab: FleetTabId) => void }

/** Tutto ciò che lavora per il giocatore: mercantili, navi da guerra e porti. */
export function CompanyPanel({ hud, session, close, edit, tab, setTab }: CompanyProps) {
	return (
		<Panel
			title="Flotta"
			side={
				<>
					<Tabs tabs={TABS} value={tab} change={setTab} />
					<Gold value={hud.gold} />
				</>
			}
			close={close}
		>
			{tab === 'routes' && <RoutesTab hud={hud} session={session} close={close} edit={edit} />}
			{tab === 'fleet' && <FleetTab hud={hud} session={session} close={close} />}
			{tab === 'ports' && <PortsTab hud={hud} session={session} close={close} />}
		</Panel>
	)
}

function RoutesTab({ hud, session, close, edit }: Props & { edit: (id: number) => void }) {
	return (
		<>
			{!hud.routes.length && (
				<p className="lead">
					{hud.owned.length < 2
						? 'Una rotta collega due porti tuoi. Conquista il secondo, poi compra un mercantile al cantiere.'
						: `Compra un mercantile al cantiere: ce l'hanno ${hud.shipyards.join(' e ')}. Poi scegli qui la sua rotta.`}
				</p>
			)}
			{hud.routes.map(route => (
				<article className="route" key={route.id}>
					<div className="row">
						<Icon name="ship" size={32} />
						<span className="name">
							{route.state === 'lost' ? 'Mercantile' : `Mercantile Liv ${route.level}`}
							<small>{stateOf(route)}</small>
						</span>
						{route.state !== 'lost' && (
							<span className="coins">
								<Icon name="life" size={22} /> {route.hp}/{route.maxHp}
							</span>
						)}
						{route.stops.length > 1 && <Odds route={route} />}
						<span className="coins" title="Guadagno totale">
							<Icon name="gold" size={22} />
							<span>
								+{route.earned} <small>finora</small>
							</span>
						</span>
					</div>
					<div className="row">
						{route.stops.length > 1 && (
							<IconButton icon="map" label="Modifica il percorso sulla mappa" act={() => edit(route.id)}>
								Percorso
							</IconButton>
						)}
						{route.state !== 'lost' && (
							<IconButton
								icon="center"
								label="Mostra il mercantile e seguilo con la telecamera"
								act={() => {
									session.watch(route.shipId)
									close()
								}}
							>
								Mostra
							</IconButton>
						)}
						{route.state !== 'lost' && (
							<Upgrade route={route} hud={hud} act={() => session.upgradeTrader(route.id)} />
						)}
					</div>
					{route.stops.length > 1 ? (
						<Stops route={route} owned={hud.owned} change={stops => session.setStops(route.id, stops)} />
					) : (
						<FirstRoute route={route} owned={hud.owned} start={id => session.startRoute(route, id)} />
					)}
				</article>
			))}
		</>
	)
}

function Upgrade({ route, hud, act }: { route: RouteInfo; hud: Hud; act: () => void }) {
	const cost = traderUpgradeCost(route.level)
	if (route.level >= hud.level)
		return <small>Nave al livello massimo per ora: non può superare il tuo ({hud.level}).</small>
	return (
		<>
			<IconButton
				icon="ship"
				label={`Porta il mercantile al livello ${route.level + 1} per ${cost} oro`}
				disabled={hud.gold < cost}
				act={act}
			>
				Porta al livello {route.level + 1} <Gold value={cost} />
			</IconButton>
			{hud.gold < cost && <small>Ti mancano {cost - hud.gold} oro</small>}
		</>
	)
}

/** Un mercantile senza rotta: si sceglie dove mandarlo, poi compaiono le tappe da modificare. */
function FirstRoute({ route, owned, start }: { route: RouteInfo; owned: Hud['owned']; start: (id: number) => void }) {
	const home = route.stops[0].portId
	return (
		<div className="row">
			<span>Rotta da {owned.find(o => o.id === home)?.name} a</span>
			<Select
				label="Porto di arrivo"
				value={0}
				options={[
					{ value: 0, label: 'Scegli un porto' },
					...owned.filter(o => o.id !== home).map(({ id, name }) => ({ value: id, label: name })),
				]}
				change={start}
			/>
		</div>
	)
}

const LOADS: Option<GoodId | ''>[] = [
	{ value: '', label: 'Niente' },
	...COMMON_IDS.map(id => ({ value: id, label: GOODS[id].name, icon: id })),
]

function Stops({ route, owned, change }: { route: RouteInfo; owned: Hud['owned']; change: (stops: Stop[]) => void }) {
	const { stops } = route
	const patch = (i: number, next: Partial<Stop>) => change(stops.map((s, k) => (k === i ? { ...s, ...next } : s)))
	/** Scegliere il porto di un'altra tappa le scambia. I punti intermedi non valgono più. */
	const moveTo = (i: number, portId: number) => {
		const twin = stops.findIndex(s => s.portId === portId)
		change(
			stops.map((s, k) => ({
				...s,
				via: [],
				portId: k === i ? portId : k === twin ? stops[i].portId : s.portId,
			})),
		)
	}
	const spare = owned.find(o => stops.every(s => s.portId !== o.id))
	return (
		<ol className="stops">
			{stops.map((stop, i) => (
				<li key={i}>
					<Select
						label={`Porto della tappa ${i + 1}`}
						value={stop.portId}
						options={owned.map(({ id, name }) => ({ value: id, label: name }))}
						change={id => moveTo(i, id)}
					/>
					<button
						className="with-icon"
						onClick={() => patch(i, { deliver: stop.deliver === 'sell' ? 'store' : 'sell' })}
					>
						<Icon name={stop.deliver === 'sell' ? 'gold' : 'store'} />
						{stop.deliver === 'sell' ? 'Vendi' : 'Deposita'}
					</button>
					<span className="load">Carica</span>
					<Select
						label={`Merce da caricare alla tappa ${i + 1}`}
						value={stop.load ?? ''}
						options={LOADS}
						change={id => patch(i, { load: id || null })}
					/>
					<IconButton
						icon="close"
						label={stops.length > 2 ? 'Togli la tappa' : 'Togli la tappa e ferma il mercantile nell\'altro porto'}
						act={() => change(stops.filter((_, k) => k !== i))}
					/>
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
								{ portId: spare.id, deliver: 'sell', load: null, via: [] },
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

interface TraderProps {
	route: RouteInfo
	trader: NonNullable<Hud['trader']>
	session: Session
	openRoutes: () => void
}

/** Il mercantile toccato: come sta, cosa porta e come seguirlo. */
export function TraderCard({ route, trader, session, openRoutes }: TraderProps) {
	const { watched, escorted } = trader
	const facts: [IconName, string, string | number][] = [
		['attack', 'attacco', route.attack],
		['sails', 'velocità', route.speed.toLocaleString('it', { maximumFractionDigits: 1 })],
		['gold', 'guadagnati', `+${route.earned}`],
	]
	return (
		<section className="target trader-card" aria-label="Mercantile selezionato">
			<div>
				<h2>
					Mio mercantile <small>Liv {route.level}</small>
				</h2>
				<small>{stateOf(route)}</small>
				<div className="bar" style={{ '--hp': route.hp / route.maxHp } as React.CSSProperties}>
					<span>
						<Icon name="life" size={16} /> {route.hp}/{route.maxHp}
					</span>
				</div>
			</div>
			<div>
				<p className="facts-line">
					{facts.map(([icon, name, value]) => (
						<span key={name}>
							<Icon name={icon} size={20} /> {value} <small>{name}</small>
						</span>
					))}
				</p>
				<div className="facts-line">
					<span>
						<Icon name="hold" size={20} /> {cargoUsed(route.cargo)}/{route.hold} <small>stiva</small>
					</span>
					<HoldBar cargo={route.cargo} hold={route.hold} />
				</div>
				<div className="follow">
					<small>Segui con</small>
					<button
						className="with-icon"
						aria-pressed={watched}
						aria-label="Segui con la telecamera"
						onClick={() => session.watch(watched ? null : route.shipId)}
					>
						<Icon name="center" /> Telecamera
					</button>
					<button
						className="with-icon"
						aria-pressed={escorted}
						aria-label="Segui con la tua nave"
						onClick={() => session.escort(escorted ? null : route.shipId)}
					>
						<Icon name="ship" /> Nave
					</button>
				</div>
			</div>
			<div className="side">
				<IconButton icon="close" label="Chiudi" act={session.release} />
				<IconButton icon="route" label="Apri la sua rotta" act={openRoutes} />
			</div>
		</section>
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
