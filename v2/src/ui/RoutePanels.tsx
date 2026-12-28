import { useState } from 'react'
import { GOOD_IDS, GOODS } from '../sim/data'
import { cargoUsed, unitsOf } from '../sim/progress'
import { Gold, HoldBar, IconButton, Tabs } from './controls'
import { FleetTab, PortsTab, YardLine } from './FleetPanels'
import { capacity, clock } from './format'
import { Icon, type IconName } from './Icon'
import { Costs, Panel, type Props } from './Panels'
import { FlowTab } from './Flow'
import { callersOf, PortLink, stateOf, type Links } from './PortPage'
import { Summary } from './RouteEditor'
import { RouteMap } from './RouteMap'
import { Select } from './Select'
import { ShipDeals } from './ShipDeals'
import { SeasTab } from './Seas'
import type { GoodId } from '../sim/types'
import type { Hud, Session } from './session'

type RouteInfo = Hud['routes'][number]

/** Chi compra di contrabbando può aver speso più di quanto ha incassato. */
const gained = (gold: number) => (gold < 0 ? `−${-gold}` : `+${gold}`)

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
		{route.caught !== null && (
			<span className="coins bad" title="Probabilità che in un giro il contrabbando venga scoperto">
				<Icon name="danger" size={22} />
				<span>
					{Math.round(route.caught * 100)}% <small>scoperto</small>
				</span>
			</span>
		)}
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

type CompanyProps = Props & Links & { tab: FleetTabId; setTab: (tab: FleetTabId) => void; good: GoodId | null }

/** Tutto ciò che lavora per il giocatore: mercantili, navi da guerra e porti. */
export function CompanyPanel({ hud, session, close, tab, setTab, good, ...links }: CompanyProps) {
	return (
		<Panel
			key={tab}
			wide
			title="Flotta"
			side={
				<>
					<Tabs tabs={TABS} value={tab} change={setTab} />
					<Gold value={hud.gold} />
				</>
			}
			close={close}
		>
			{tab === 'routes' && <RoutesTab hud={hud} session={session} close={close} {...links} />}
			{tab === 'flow' && <FlowTab key={good} first={good} hud={hud} session={session} close={close} openPort={links.openPort} />}
			{tab === 'fleet' && <FleetTab hud={hud} session={session} close={close} />}
			{tab === 'ports' && <PortsTab hud={hud} session={session} close={close} openPort={links.openPort} />}
			{tab === 'seas' && <SeasTab hud={hud} session={session} close={close} />}
		</Panel>
	)
}

/** Tutti i mercantili, o solo quelli che toccano un porto. Stando in un porto si comincia dai suoi. */
function RoutesTab({ hud, session, close, edit, openPort }: Props & Links) {
	const [portId, setPortId] = useState(hud.port?.friendly ? hud.port.id : 0)
	const place = hud.ports.find(p => p.id === portId)
	const shown = place ? callersOf(hud, place.id) : hud.routes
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
			{hud.routes.length > 0 && hud.ports.length > 1 && (
				<div className="row">
					<Select
						label="Mercantili da mostrare"
						value={place?.id ?? 0}
						options={[
							{ value: 0, label: `Tutti i mercantili (${hud.routes.length})` },
							...hud.ports.map(p => ({ value: p.id, label: `Passano da ${p.name} (${callersOf(hud, p.id).length})` })),
						]}
						change={setPortId}
					/>
					{place && (
						<button onClick={() => setPortId(0)}>
							Mostra tutti
						</button>
					)}
				</div>
			)}
			{place && hud.routes.length > 0 && !shown.length && <p className="lead">Nessun mercantile passa da {place.name}.</p>}
			{shown.map(route => (
				<RouteCard key={route.id} route={route} hud={hud} session={session} close={close} edit={edit} openPort={openPort} />
			))}
		</>
	)
}

/** Un mercantile: dove va, cosa porta e tutto ciò che si può farne. */
export function RouteCard({ route, hud, session, close, edit, openPort }: Props & Omit<Links, 'openGood'> & { route: RouteInfo }) {
	const { ports } = session.game.world
	return (
		<article className="route">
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
						{gained(route.earned)} <small>finora</small>
					</span>
				</span>
			</div>
			<div className="voyage">
				<div>
					{route.stops.length > 1 && (
						<p className="stops">
							{route.stops.map(({ portId }, i) => (
								<span key={i}>
									{i > 0 && ' ► '}
									<PortLink port={ports.find(p => p.id === portId)!} open={openPort} />
								</span>
							))}
						</p>
					)}
					{route.stops.length > 1 && <Summary stops={route.stops} session={session} />}
					{route.state !== 'lost' && <Aboard route={route} session={session} />}
				</div>
				<RouteMap route={route} session={session} />
			</div>
			<div className="row">
				{!route.selling && (
					<IconButton icon="map" label="Scegli porti, carichi e percorso sulla mappa" fire={route.stops.length < 2} act={() => edit(route.id)}>
						{route.stops.length > 1 ? 'Modifica rotta' : 'Scegli la rotta'}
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
				{route.state !== 'lost' && !route.selling && <Upgrade route={route} hud={hud} session={session} />}
				{route.state === 'lost' && (
					<IconButton icon="close" label="Elimina questa rotta" act={() => session.dropRoute(route.id)}>
						Elimina rotta
					</IconButton>
				)}
			</div>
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
	)
}

/** Ciò che la nave ha a bordo adesso. */
function Aboard({ route: { cargo, gold, hold, stops }, session }: { route: RouteInfo; session: Session }) {
	const goods = GOOD_IDS.filter(id => unitsOf(cargo, id) > 0)
	return (
		<div className="aboard" aria-label="A bordo adesso">
			<span title="Stiva">
				<Icon name="hold" size={24} /> {cargoUsed(cargo)}/{capacity(hold)}
			</span>
			{goods.map(id => (
				<span key={id}>
					<Icon name={id} size={24} /> <b>{unitsOf(cargo, id)}</b> <small>{GOODS[id].name.toLowerCase()}</small>
				</span>
			))}
			{gold > 0 && (
				<span>
					<Icon name="gold" size={24} /> <b>{gold}</b> <small>tuo all'arrivo a {session.game.world.ports.find(p => p.id === stops[0].portId)?.name}</small>
				</span>
			)}
			{!goods.length && !gold && <small>Stiva vuota</small>}
		</div>
	)
}

function Upgrade({ route, hud, session }: { route: RouteInfo; hud: Hud; session: Session }) {
	if (route.level >= hud.level)
		return <small>Nave al livello massimo per ora: non può superare il tuo ({hud.level}).</small>
	const bill = session.game.shipQuote({ category: 'cargo', level: route.level })
	return (
		<>
			<IconButton
				icon="ship"
				label={`Porta il mercantile al livello ${route.level + 1}`}
				act={() => session.afford(bill, () => session.upgradeTrader(route.id))}
			>
				Migliora al livello {route.level + 1}
			</IconButton>
			<Costs bill={bill} gold={hud.gold} />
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
		['gold', 'guadagnati', gained(route.earned)],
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
