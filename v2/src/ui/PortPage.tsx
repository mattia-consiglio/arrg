import { useState } from 'react'
import { GOODS, isAmmo, SUPPLY_IDS, WORKSHOPS } from '../sim/data'
import { madeWith, makesHere, tripsOf } from '../sim/itinerary'
import { DAWN_HOUR } from '../sim/monsters'
import { lackingOf } from '../sim/materials'
import { balanceOf, missingFor, outputOf, portLevel, stepOf, stockUsed, storeSize, towardsNext, WORKS_PER_LEVEL, worksLevel, type Output } from '../sim/production'
import { sellPrice } from '../sim/progress'
import type { GoodId, Port, WorksId } from '../sim/types'
import { Armoury, inputText } from './Ammo'
import { Gold, IconButton, Tabs } from './controls'
import { decimal, listed } from './format'
import { Icon, type IconName } from './Icon'
import { Improvements, Market, Panel, Store, Yard, type Props } from './Panels'
import { RouteCard } from './RoutePanels'
import type { Hud, Session } from './session'

const lower = (id: GoodId) => GOODS[id].name.toLowerCase()

/** I collegamenti tra una schermata e l'altra. */
export interface Links {
	/** Apre la rotta di un mercantile sulla mappa. */
	edit: (routeId: number) => void
	openPort: (portId: number) => void
	/** Apre la scheda di una merce tra le filiere. */
	openGood: (good: GoodId) => void
}

type Tab = 'port' | 'ships' | 'goods' | 'store' | 'yard'
const TABS: Record<Tab, { label: string; icon: IconName }> = {
	port: { label: 'Porto', icon: 'port' },
	ships: { label: 'Navi', icon: 'ship' },
	goods: { label: 'Negozio', icon: 'shop' },
	store: { label: 'Magazzino', icon: 'store' },
	yard: { label: 'Cantiere', icon: 'repair' },
}
/** Da lontano si guarda soltanto: per comprare e migliorare bisogna essere lì. */
const FAR_TABS = { port: TABS.port, ships: TABS.ships } as typeof TABS

/** Tutto su un porto del giocatore, da dentro o da lontano. */
export function PortPanel({ portId, hud, session, close, ...links }: Props & Links & { portId: number }) {
	const [tab, setTab] = useState<Tab>('port')
	const port = session.game.world.ports.find(p => p.id === portId)
	if (!port) return null
	const here = !!hud.port?.friendly && hud.port.id === portId
	const shown = here || tab in FAR_TABS ? tab : 'port'
	return (
		<Panel
			key={shown}
			wide
			title={
				<>
					{port.name} <small>Liv {portLevel(port)}</small>
				</>
			}
			name={port.name}
			side={
				<>
					<Tabs tabs={here ? TABS : FAR_TABS} value={shown} change={setTab} />
					{here ? (
						<Gold value={hud.gold} />
					) : (
						<IconButton
							icon="port"
							label={`Salpa verso ${port.name}`}
							fire
							act={() => {
								session.sailToPort(portId)
								close()
							}}
						>
							Vai
						</IconButton>
					)}
				</>
			}
			close={close}
		>
			{shown === 'port' && <Overview port={port} hud={hud} session={session} close={close} links={links} showShips={() => setTab('ships')} here={here} />}
			{shown === 'ships' && <PortRoutes port={port} hud={hud} session={session} close={close} links={links} />}
			{shown === 'goods' && <Market hud={hud} session={session} />}
			{shown === 'store' && <Store hud={hud} session={session} />}
			{shown === 'yard' && <Yard hud={hud} session={session} />}
		</Panel>
	)
}

interface OverviewProps extends Props {
	port: Port
	links: Links
	showShips: () => void
	/** Il giocatore è in questo porto, e può migliorarlo. */
	here: boolean
}

function Overview({ port, hud, session, close, links, showShips, here }: OverviewProps) {
	const { island, towers, warships, chest } = hud.ports.find(p => p.id === port.id)!
	const done = towardsNext(port)
	const facts: [IconName, string, string][] = [
		['store', `${Math.floor(stockUsed(port))}/${storeSize(port)}`, 'magazzino'],
		['gold', `${chest}`, `in cassa, +${port.income} al minuto`],
		['tower', `${towers}`, towers === 1 ? 'torre' : 'torri'],
		['ward', `${warships}`, warships === 1 ? 'nave a difesa' : 'navi a difesa'],
	]
	return (
		<>
			<div className="facts-line port-facts">
				<span className="level-line" title={`Ogni ${WORKS_PER_LEVEL} miglioramenti il porto sale di livello`}>
					<b>Livello {portLevel(port)}</b>
					<i aria-hidden="true">
						{Array.from({ length: WORKS_PER_LEVEL }, (_, i) => (
							<s key={i} className={i < done ? 'done' : ''} />
						))}
					</i>
					<small>
						{WORKS_PER_LEVEL - done === 1 ? 'manca 1 miglioramento' : `mancano ${WORKS_PER_LEVEL - done} miglioramenti`} al {portLevel(port) + 1}
					</small>
				</span>
			</div>
			<div className="facts-line port-facts">
				{facts.map(([icon, value, name]) => (
					<span key={name}>
						<Icon name={icon} size={22} /> {value} <small>{name}</small>
					</span>
				))}
				<small>{island}</small>
			</div>
			<h3>Cosa si lavora qui</h3>
			<Works port={port} level={hud.level} openGood={links.openGood} />
			{here ? (
				<>
					<h3>Migliora ogni risorsa</h3>
					<Improvements hud={hud} session={session} />
				</>
			) : (
				<p className="lead">Per migliorare le lavorazioni devi essere in questo porto.</p>
			)}
			<h3>Palle per difendersi</h3>
			<Armoury port={port} session={session} />
			<Shortages port={port} session={session} close={close} links={links} />
			<div className="columns market">
				<div>
					<h3>A chi vendere</h3>
					<Outlets port={port} session={session} close={close} openPort={links.openPort} />
				</div>
				<div>
					<h3>Cosa compra</h3>
					<Wants port={port} session={session} close={close} openPort={links.openPort} />
				</div>
			</div>
			<h3>Navi che passano di qui</h3>
			<Callers port={port} hud={hud} session={session} act={showShips} />
		</>
	)
}

/** I materiali che mancano per i prossimi miglioramenti, chi li fa e come farli arrivare. */
function Shortages({ port, session, close, links }: Pick<OverviewProps, 'port' | 'session' | 'close' | 'links'>) {
	const works: WorksId[] = ['work', 'step', 'store', 'tower']
	const missing = new Map<GoodId, { need: number; have: number }>()
	for (const id of works) {
		if (worksLevel(id, port) > session.game.player!.level) continue
		for (const { good, need, have } of session.game.worksQuote(id, port).materials)
			if (have < need && need > (missing.get(good)?.need ?? 0)) missing.set(good, { need, have })
	}
	if (!missing.size) return null
	return (
		<>
			<h3>Materiali da portare qui</h3>
			{[...missing].map(([good, { need, have }]) => {
				const sources = session.sourcesOf(good)
				const [source] = sources.filter(p => p.id !== port.id)
				const makers = session.dealers(good).filter(d => d.makes).map(d => d.port)
				const [maker] = makers
				return (
					<div className="row" key={good}>
						<Icon name={good} size={32} />
						<span className="name">
							{GOODS[good].name}{' '}
							<small className="inline">
								{have} di {need}
							</small>
							<small>
								{sources.some(p => p.id === port.id) ? (
									'si fanno qui: la scorta resta da parte da sola'
								) : source ? (
									<>
										da <PortLink port={source} open={links.openPort} />
										{shipsText(carriers(session, good, source.id, port.id)) && `, ${shipsText(carriers(session, good, source.id, port.id))}`}
									</>
								) : maker ? (
									<>
										{maker.owner === 'player' ? 'si fanno a ' : 'prima conquista '}
										<PortLink port={maker} open={links.openPort} />
										{maker.owner === 'player' && ', se ci costruisci la lavorazione'}
									</>
								) : (
									'nessun porto conosciuto li fa: esplora ancora'
								)}
							</small>
						</span>
						{source && !sources.some(p => p.id === port.id) ? (
							<IconButton icon="route" label={`Nuova rotta: porta ${lower(good)} a ${port.name}`} act={() => session.routeFor(good, source.id, port.id) && close()}>
								Rotta
							</IconButton>
						) : (
							<IconButton icon="search" label={`Chi produce ${lower(good)}`} act={() => links.openGood(good)}>
								Chi produce
							</IconButton>
						)}
					</div>
				)
			})}
			<p className="lead">Dal livello 3 ogni miglioramento del porto chiede materiali. I mercantili ne lasciano qui quanto serve al prossimo, e vendono il resto.</p>
		</>
	)
}

// --- La catena di lavorazione ---

/** Una merce nella catena: quanta se ne fa, quanta se ne usa e quanta ce n'è. */
function Node({ port, good, work, state, bad, openGood }: { port: Port; good: GoodId; work: string; state: string; bad?: boolean; openGood?: (good: GoodId) => void }) {
	const text = (
		<>
			<Icon name={good} size={38} />
			<span>
				<small className="work">{work}</small>
				{GOODS[good].name}
				<small className={bad ? 'bad' : ''}>{state}</small>
				{port.owner === 'player' && <small>{Math.floor(port.stock[good])} in magazzino</small>}
			</span>
		</>
	)
	return openGood ? (
		<button className="node on" onClick={() => openGood(good)} aria-label={`${GOODS[good].name}: chi la produce e chi la compra`}>
			{text}
		</button>
	) : (
		<div className="node on">{text}</div>
	)
}

const Arrow = ({ text, on }: { text: string; on: boolean }) => (
	<span className={`link ${on ? 'on' : 'todo'}`}>
		<small>{text}</small>
		<i aria-hidden="true" />
	</span>
)

/** Perché adesso i numeri sono più bassi. */
export const NightNote = () => (
	<p className="lead with-icon">
		<Icon name="moon" size={22} /> Di notte la gente riposa: si lavora a metà ritmo. Alle {DAWN_HOUR} torna quello pieno.
	</p>
)

/** Ogni riga va da ciò che entra a ciò che esce, con il nome dell'edificio che lo fa. */
export function Works({ port, level, openGood }: { port: Port; /** Il livello del giocatore. */ level: number; openGood?: (good: GoodId) => void }) {
	const main = outputOf(port)
	const own = port.owner === 'player'
	/** Livello della nave a cui si può costruire il passaggio successivo. */
	const unlock = worksLevel('step', port)
	const built = port.levels.step > 0
	const step = port.step && stepOf(port, Math.max(1, port.levels.step))
	if (!main && !step) return <p className="lead">Qui non si produce niente: il porto può conservare merci e comprarle.</p>
	const balance = balanceOf(port)
	const full = own && stockUsed(port) >= storeSize(port) - 0.01
	const makes = ({ good, perMinute }: Output) => `${decimal(balance.find(b => b.good === good)?.made || perMinute)} al minuto${port.pace < 1 ? ', è notte' : ''}`
	/** Le merci che entrano in una lavorazione e non nascono in questa riga. */
	const inputs = (output: Output, skip?: GoodId) =>
		output.from
			.filter(([id]) => id !== skip)
			.map(([id, ratio]) => {
				const local = main?.good === id
				const lacking = own && port.stock[id] < 0.05
				return (
					<Node
						key={id}
						port={port}
						good={id}
						work={local ? 'Fatto qui' : 'Arriva con una nave'}
						state={lacking && !local ? 'manca, va portato' : `ne servono ${decimal(ratio * output.perMinute)} al minuto`}
						bad={lacking && !local}
						openGood={openGood}
					/>
				)
			})
	const joined = !!main && !!step?.from.some(([id]) => id === main.good)
	const stopped = (output: Output) => (own ? missingFor(port, output) : null)
	const second = step && (
		<>
			{inputs(step, joined ? main?.good : undefined)}
			<Arrow text={inputText(step.from)} on={built && !stopped(step) && step.perMinute > 0} />
			<Node
				port={port}
				good={step.good}
				work={`${WORKSHOPS[step.good] ?? 'Lavorazione'}${built ? ` · Liv ${port.levels.step}` : ''}`}
				state={!built ? (unlock > level ? `si sblocca con la nave al livello ${unlock}` : own ? 'sbloccata, da costruire' : 'da costruire') : port.refit > 0 ? 'in allestimento' : !step.perMinute ? 'ferma per tua scelta' : stopped(step) ? `ferma, manca ${lower(stopped(step)!)}` : makes(step)}
				bad={own && built && !!stopped(step)}
				openGood={openGood}
			/>
		</>
	)
	return (
		<div className="flow">
			{port.pace < 1 && <NightNote />}
			{main && (
				<div className="chain">
					{inputs(main)}
					{main.from.length > 0 && <Arrow text={main.from.map(([id, n]) => `${n} ${lower(id)}`).join(' + ')} on={!stopped(main)} />}
					<Node
						port={port}
						good={main.good}
						work={`${WORKSHOPS[main.good] ?? 'Lavorazione'}${own ? ` · Liv ${port.levels.work}` : ''}`}
						state={stopped(main) ? `ferma, manca ${lower(stopped(main)!)}` : full && !main.from.length ? 'ferma, magazzino pieno' : makes(main)}
						bad={!!stopped(main) || (full && !main.from.length)}
						openGood={openGood}
					/>
					{joined && second}
				</div>
			)}
			{!joined && second && <div className="chain">{second}</div>}
			{own && balance.some(b => b.used && b.made) && (
				<p className="lead">
					{balance
						.filter(b => b.used && b.made)
						.map(b => `${GOODS[b.good].name}: ${decimal(b.made)} al minuto, ${decimal(b.used)} si lavorano qui, ${b.left > 0.05 ? `${decimal(b.left)} restano da spedire` : 'non ne avanza'}.`)
						.join(' ')}
				</p>
			)}
		</div>
	)
}

// --- Chi compra e da chi arriva ---

const FIRST = 3
/** I primi di un elenco, e il resto con un tocco. */
function Short<T>({ list, row }: { list: T[]; row: (item: T) => React.ReactNode }) {
	const [all, setAll] = useState(false)
	return (
		<>
			{(all ? list : list.slice(0, FIRST)).map(row)}
			{list.length > FIRST && !all && (
				<button className="more" onClick={() => setAll(true)}>
					Altri {list.length - FIRST}
				</button>
			)}
		</>
	)
}

interface MarketProps {
	port: Port
	session: Session
	/** Chiude il pannello quando si passa alla mappa. */
	close?: () => void
	openPort?: (portId: number) => void
}

/** Quante navi portano già una merce da un porto a un altro. */
function carriers(session: Session, good: GoodId, from: number | null, to: number | null) {
	const { routes, ports } = session.game.world
	const portOf = (id: number) => ports.find(p => p.id === id)!
	return routes.filter(
		r =>
			session.game.fleet.shipOf(r) &&
			tripsOf(r.stops, portOf).some(t => t.good === good && (from === null || r.stops[t.from].portId === from) && (to === null || r.stops[t.to].portId === to)),
	).length
}
const shipsText = (n: number) => (n ? (n === 1 ? 'già servito da 1 nave' : `già servito da ${n} navi`) : null)

/** Il nome di un porto, che apre la sua scheda se è del giocatore. */
export const PortLink = ({ port, open }: { port: Port; open?: (portId: number) => void }) =>
	open && port.owner === 'player' ? (
		<button className="link-to" onClick={() => open(port.id)}>
			{port.name}
		</button>
	) : (
		<>{port.name}</>
	)

/** Per ogni merce fatta qui, i porti che la prendono. */
export function Outlets({ port, session, close, openPort }: MarketProps) {
	const goods = [...new Set([...makesHere(port), ...session.goods.filter(id => !madeWith(port, id) && port.stock[id] >= 1)])]
	if (!goods.length) return <p className="lead">Niente da spedire: qui non si produce e il magazzino è vuoto.</p>
	return goods.map(good => {
		const takers = session
			.dealers(good)
			.filter(d => d.buys && d.port.id !== port.id && !makesHere(d.port).includes(good))
			.sort((a, b) => Number(b.port.owner === 'player') - Number(a.port.owner === 'player') || Number(!!madeWith(b.port, good)) - Number(!!madeWith(a.port, good)) || sellPrice(good, b.port) - sellPrice(good, a.port))
		return (
			<div className="deal" key={good}>
				<p className="with-good">
					<Icon name={good} size={26} /> {GOODS[good].name} <small>{Math.floor(port.stock[good])} pronti</small>
				</p>
				<Short
					list={takers}
					row={({ port: to }) => {
						const made = madeWith(to, good)
						return (
							<div className="row" key={to.id}>
								<span className="name">
									<PortLink port={to} open={openPort} />
									<small>
										{to.owner === 'enemy'
											? 'nemico, prima va conquistato'
											: [made ? `ne fa ${lower(made)}` : isAmmo(good) ? (lackingOf(to, good) ? `ne mancano ${lackingOf(to, good)} alla sua scorta` : 'ha la scorta completa') : `paga ${decimal(sellPrice(good, to))} oro l'unità`, shipsText(carriers(session, good, port.id, to.id))].filter(Boolean).join(', ')}
									</small>
								</span>
								{to.owner === 'player' && (
									<IconButton icon="route" label={`Nuova rotta: ${lower(good)} da ${port.name} a ${to.name}`} act={() => session.routeFor(good, port.id, to.id) && close?.()}>
										Rotta
									</IconButton>
								)}
							</div>
						)
					}}
				/>
				{!takers.length && <small>Nessun porto conosciuto la compra.</small>}
			</div>
		)
	})
}

/** Ciò che il porto compra o lavora, e da quali porti del giocatore può arrivare. */
export function Wants({ port, session, close, openPort }: MarketProps) {
	const made = makesHere(port)
	// Le palle le prendono tutti: si elencano solo se c'è da dove portarle.
	const wanted = (id: GoodId) => !isAmmo(id) || session.sourcesOf(id).some(p => p.id !== port.id)
	const goods = port.buys.filter(id => session.goods.includes(id) && wanted(id) && !SUPPLY_IDS.includes(id) && !made.includes(id))
	const worked = goods.filter(id => madeWith(port, id))
	return (
		<>
			{[...worked, ...goods.filter(id => !worked.includes(id))].map(good => {
				const sources = session.sourcesOf(good).filter(p => p.id !== port.id)
				const use = madeWith(port, good)
				return (
					<div className="row" key={good}>
						<Icon name={good} size={32} />
						<span className="name">
							{GOODS[good].name} <small className="inline">{use ? `per fare ${lower(use)}` : isAmmo(good) && port.owner === 'player' ? 'per la scorta' : `a ${decimal(sellPrice(good, port))} oro`}</small>
							<small>
								{sources.length ? (
									<>
										da{' '}
										{sources.map((p, i) => (
											<span key={p.id}>
												{i > 0 && ', '}
												<PortLink port={p} open={openPort} />
											</span>
										))}
									</>
								) : (
									'ancora nessun tuo porto ne produce'
								)}
								{shipsText(carriers(session, good, null, port.id)) && `, ${shipsText(carriers(session, good, null, port.id))}`}
								{port.owner === 'player' && lackingOf(port, good) > 0 && `, i primi ${lackingOf(port, good)} restano per ${isAmmo(good) ? 'difendersi' : 'i miglioramenti'}`}
							</small>
						</span>
						{sources.length > 0 && port.owner === 'player' && (
							<IconButton icon="route" label={`Nuova rotta: porta ${lower(good)} a ${port.name}`} act={() => session.routeFor(good, sources[0].id, port.id) && close?.()}>
								Rotta
							</IconButton>
						)}
					</div>
				)
			})}
			<p className="lead">
				Come tutti i porti compra anche {listed(SUPPLY_IDS.filter(id => !made.includes(id)).map(lower))}, le palle di cannone e i trofei dei mostri.
			</p>
		</>
	)
}

// --- Le navi di un porto ---

/** Le rotte che toccano un porto. */
export const callersOf = (hud: Hud, portId: number) => hud.routes.filter(r => r.stops.some(s => s.portId === portId))

/** Cosa fa in un porto ogni nave che ci passa. */
export function Callers({ port, hud, session, act }: { port: Port; hud: Hud; session: Session; act?: (routeId: number) => void }) {
	const portOf = (id: number) => session.game.world.ports.find(p => p.id === id)!
	const routes = callersOf(hud, port.id)
	if (!routes.length) return <p className="lead">Nessun mercantile passa di qui.</p>
	return routes.map(route => {
		const { stops } = route
		const i = stops.findIndex(s => s.portId === port.id)
		const trips = tripsOf(stops, portOf)
		const leaves = trips.filter(t => t.to === i).map(t => t.good)
		const loads = trips.some(t => t.from === i) ? stops[i].load : null
		return (
			<div className="row" key={route.id}>
				<Icon name="ship" size={30} />
				<span className="name">
					Mercantile Liv {route.level} <small className="inline">{stateOf(route)}</small>
					<small className="with-goods">
						{leaves.map(id => (
							<span key={id}>
								lascia <Icon name={id} size={20} /> {lower(id)}
							</span>
						))}
						{loads && (
							<span>
								carica <Icon name={loads} size={20} /> {lower(loads)}
							</span>
						)}
						{stops[i].collect && i > 0 && (
							<span>
								ritira <Icon name="gold" size={20} /> l'oro
							</span>
						)}
						{!leaves.length && !loads && !(stops[i].collect && i > 0) && <span>{stops.length > 1 ? 'fa solo sosta' : 'senza rotta'}</span>}
					</small>
				</span>
				{act && (
					<button onClick={() => act(route.id)} aria-label={`Gestisci il mercantile di livello ${route.level}`}>
						Gestisci
					</button>
				)}
			</div>
		)
	})
}

type RouteInfo = Hud['routes'][number]
export const stateOf = ({ state, place, awaits, selling }: RouteInfo) =>
	selling
		? `Va a ${place}, dove sarà venduto`
		: awaits
			? `A ${place}, aspetta il carico: ${awaits.aboard} di ${awaits.need} ${lower(awaits.good)}`
			: {
					lost: "Nave affondata: comprane un'altra al cantiere",
					fleeing: 'In fuga da un nemico',
					idle: `Fermo a ${place}, senza rotta`,
					docked: `In porto: ${place}`,
					sailing: `Verso ${place}`,
				}[state]

function PortRoutes({ port, hud, session, close, links }: Props & { port: Port; links: Links }) {
	const routes = callersOf(hud, port.id)
	return (
		<>
			{!routes.length && <p className="lead">Nessun mercantile passa di qui. Nella scheda Porto trovi a chi vendere e cosa portare.</p>}
			{routes.map(route => (
				<RouteCard key={route.id} route={route} hud={hud} session={session} close={close} edit={links.edit} openPort={links.openPort} />
			))}
		</>
	)
}
