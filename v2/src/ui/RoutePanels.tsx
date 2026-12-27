import { cargoUsed, traderUpgradeCost } from '../sim/progress'
import { Gold, HoldBar, IconButton, Tabs } from './controls'
import { FleetTab, PortsTab, YardLine } from './FleetPanels'
import { clock } from './format'
import { Icon, type IconName } from './Icon'
import { Panel, type Props } from './Panels'
import { FlowTab } from './Flow'
import { Summary } from './RouteEditor'
import { ShipDeals } from './ShipDeals'
import { SeasTab } from './Seas'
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

/** Durata di un giro e probabilità che fili liscio. */
export const Odds = ({ route }: { route: RouteInfo }) => (
	<>
		<span className="coins" title="Durata di un giro">
			<Icon name="clock" size={22} />
			<span>
				{clock(route.seconds)} <small>a giro</small>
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

export type FleetTabId = 'routes' | 'flow' | 'fleet' | 'ports' | 'seas'
const TABS: Record<FleetTabId, { label: string; icon: IconName }> = {
	routes: { label: 'Mercantili', icon: 'ship' },
	flow: { label: 'Risorse', icon: 'flow' },
	fleet: { label: 'Da guerra', icon: 'ward' },
	ports: { label: 'Porti', icon: 'port' },
	seas: { label: 'Mari', icon: 'sea' },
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
			{tab === 'flow' && <FlowTab hud={hud} session={session} close={close} />}
			{tab === 'fleet' && <FleetTab hud={hud} session={session} close={close} />}
			{tab === 'ports' && <PortsTab hud={hud} session={session} close={close} />}
			{tab === 'seas' && <SeasTab hud={hud} session={session} />}
		</Panel>
	)
}

function RoutesTab({ hud, session, close, edit }: Props & { edit: (id: number) => void }) {
	return (
		<>
			<YardLine yard={hud.yard} />
			{!hud.routes.length && (
				<p className="lead">
					{hud.owned.length < 2
						? 'Una rotta collega due porti tuoi. Conquista il secondo, poi compra un mercantile al cantiere.'
						: `Compra un mercantile al cantiere: ce l'hanno ${hud.shipyards.join(' e ')}. Poi scegli cosa trasporta e dove portarlo.`}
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
					{route.stops.length > 1 && <Summary stops={route.stops} session={session} />}
					<div className="row">
						<IconButton icon="map" label="Scegli porti, carichi e percorso sulla mappa" fire={route.stops.length < 2} act={() => edit(route.id)}>
							{route.stops.length > 1 ? 'Modifica rotta' : 'Scegli la rotta'}
						</IconButton>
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
						{route.state === 'lost' && (
							<IconButton icon="close" label="Elimina questa rotta" act={() => session.dropRoute(route.id)}>
								Elimina rotta
							</IconButton>
						)}
					</div>
					{route.gold > 0 && (
						<p className="lead with-icon">
							<Icon name="gold" size={22} /> A bordo: {route.gold} oro, tuo all'arrivo a {hud.owned.find(p => p.id === route.stops[0].portId)?.name}
						</p>
					)}
					{route.state !== 'lost' && <ShipDeals shipId={route.shipId} session={session} />}
					{route.stops.length > 1 && (
						<label className="row">
							<span className="name">
								Rimpiazza se affonda
								<small>
									{route.suspended
										? 'Sospeso: due navi perse di fila. Spegni e riaccendi per riprovare'
										: 'Il cantiere ne costruisce un\'altra dello stesso livello, a tue spese, e la manda sulla rotta'}
								</small>
							</span>
							<input type="checkbox" checked={route.renew} onChange={e => session.renew(route.id, e.target.checked)} />
						</label>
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
