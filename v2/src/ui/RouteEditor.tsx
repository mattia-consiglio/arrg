import { useState, type ReactNode } from 'react'
import { GOODS } from '../sim/data'
import { loadsAt, madeWith, makesHere, needs, tripsOf } from '../sim/itinerary'
import { balanceOf } from '../sim/production'
import { sellPrice } from '../sim/progress'
import { forecast, type Reason } from '../sim/advice'
import { limitOf, noticeOf, offersOf, smuggledCost, smuggledPrice, wantsOf } from '../sim/smuggling'
import { lackingOf } from '../sim/materials'
import type { GoodId, Port, Stop } from '../sim/types'
import { IconButton, Stepper } from './controls'
import { clock, decimal, listed } from './format'
import { dealText } from './dealText'
import { Icon } from './Icon'
import { PortName } from './PortCards'
import { Callers, Outlets, Wants, Works } from './PortPage'
import { ShipDeals } from './ShipDeals'
import { GoodGrid } from './Search'
import { Odds } from './RoutePanels'
import { Select, type Option } from './Select'
import { Bazaar, Caution, DealLines, DealSheet, percent, Trust } from './Smuggling'
import type { CargoPick, Hud, Session } from './session'

const lower = (id: GoodId) => GOODS[id].name.toLowerCase()

/** Il giro raccontato a frasi: cosa si porta, da dove a dove, e a cosa serve. */
function storyOf(stops: Stop[], portOf: (id: number) => Port) {
	const at = (i: number) => portOf(stops[i].portId)
	const trips = tripsOf(stops, portOf)
	const lines = stops.flatMap(({ load }, from) => {
		const mine = trips.filter(t => t.from === from)
		if (!load || !mine.length) return []
		const ends = mine.map(({ to, fate }) => {
			const made = madeWith(at(to), load)
			return fate === 'sell' ? null : made ? `a ${at(to).name}, che ne fa ${lower(made)}` : `a ${at(to).name}, in magazzino`
		})
		const enemy = (port: Port) => port.owner === 'enemy'
		const sold = mine.filter(t => t.fate === 'sell').map(t => `${at(t.to).name}${enemy(at(t.to)) ? ' (contrabbando)' : ''}`)
		if (sold.length) ends.push(`a ${listed(sold)}, dove si vende${sold.length > 1 ? ' in parti uguali' : ''}`)
		const stocked = mine.filter(t => t.fate === 'sell' && !enemy(at(t.to)) && stops[t.to].deliver === 'auto' && lackingOf(at(t.to), load)).map(t => at(t.to).name)
		const { least } = stops[from]
		return [`${enemy(at(from)) ? `Compra ${lower(load)} di contrabbando a ${at(from).name} e ne porta` : `Porta ${lower(load)} da ${at(from).name}`} ${listed(ends.filter(e => !!e) as string[])}.${least && !enemy(at(from)) ? ` Parte solo con almeno ${least} a bordo.` : ''}${stocked.length ? ` Prima ne lascia la scorta per i miglioramenti a ${listed(stocked)}.` : ''}`]
	})
	const chests = stops.filter((s, i) => s.collect && i > 0).map(s => portOf(s.portId).name)
	if (chests.length)
		lines.push(`Ritira l'oro dalle casse di ${chests.length > 3 ? `${chests.length} porti` : listed(chests)}. L'oro resta a bordo e diventa tuo quando la nave arriva a ${at(0).name}.`)
	return lines
}

export function Summary({ stops, session }: { stops: Stop[]; session: Session }) {
	const { ports } = session.game.world
	const lines = storyOf(stops, id => ports.find(p => p.id === id)!)
	return (
		<ul className="story">
			{lines.map(line => (
				<li key={line}>{line}</li>
			))}
			{!lines.length && <li className="bad">Questo giro non porta niente: nessuna tappa compra ciò che si carica.</li>}
		</ul>
	)
}

const RULES: Option<Stop['deliver']>[] = [
	{ value: 'auto', label: 'Decide da solo' },
	{ value: 'sell', label: 'Vende tutto' },
	{ value: 'store', label: 'Deposita tutto' },
	{ value: 'keep', label: 'Non scarica' },
]

type RouteInfo = Hud['routes'][number]
interface EditorProps {
	route: RouteInfo
	hud: Hud
	session: Session
}

const Side = ({ title, action, children }: { title: string; action: ReactNode; children: ReactNode }) => (
	<section className="panel editor" role="dialog" aria-label={title}>
		<header>
			<h2>{title}</h2>
			{action}
		</header>
		<div className="body">{children}</div>
	</section>
)

/** Accanto alla mappa mentre si sceglie una rotta: prima la merce, poi da dove e dove. */
export function RouteEditor({ route, hud, session }: EditorProps) {
	const back = (act: () => void) => (
		<IconButton icon="undo" label="Torna alla rotta" act={act}>
			Indietro
		</IconButton>
	)
	if (hud.pick?.to !== undefined)
		return (
			<Side title="Contrabbando" action={back(() => session.startPick(null))}>
				<DealSheet session={session} />
			</Side>
		)
	if (hud.pick)
		return (
			<Side title={GOODS[hud.pick.good].name} action={back(() => session.startPick(null))}>
				<Suggested key={`${hud.pick.good} ${hud.pick.from}`} pick={hud.pick} route={route} session={session} />
				<Picker pick={hud.pick} session={session} />
			</Side>
		)
	if (hud.chosen !== null)
		return (
			<Side title="Porto" action={back(() => session.choosePort(null))}>
				<PortSheet portId={hud.chosen} hud={hud} session={session} />
			</Side>
		)
	return (
		<Side
			title="Rotta del mercantile"
			action={
				<IconButton icon="check" label="Rotta pronta" fire act={() => session.editRoute(null)}>
					Fatto
				</IconButton>
			}
		>
			{route.stops.length > 1 ? <Round route={route} hud={hud} session={session} /> : <FirstCargo route={route} hud={hud} session={session} />}
		</Side>
	)
}

/** Le merci che si possono caricare in un porto del giocatore. */
const loadable = (session: Session) => session.goods.filter(id => session.sourcesOf(id).length > 0)
/** Quelle che nessun suo porto ha, ma che un porto nemico vende di nascosto. */
const smuggled = (session: Session) => session.goods.filter(id => !session.sourcesOf(id).length && session.smugglersOf(id).length > 0)

const CargoGrid = ({ session }: { session: Session }) => (
	<>
		<GoodGrid
		goods={loadable(session)}
		act={id => session.startPick(id)}
		note={id => {
			const sources = session.sourcesOf(id)
			return sources.length > 1 ? `da ${sources.length} porti` : `da ${sources[0].name}`
		}}
	/>
	{smuggled(session).length > 0 && (
		<>
			<h3>Di contrabbando, dai porti nemici</h3>
			<p className="lead">Costa di più e si rischia, ma è merce che i tuoi porti non hanno.</p>
			<GoodGrid
				goods={smuggled(session)}
				act={id => session.startPick(id)}
				note={id => {
					const [cheapest] = session.smugglersOf(id)
					return `a ${decimal(smuggledCost(id, cheapest))} oro da ${cheapest.name}`
				}}
			/>
		</>
	)}
	</>
)

/** Un mercantile fermo: si parte dalla merce, oppure da un giro già pronto. */
function FirstCargo({ route, hud, session }: EditorProps) {
	return (
		<>
			<p className="lead">
				Il mercantile aspetta a {hud.ports.find(p => p.id === route.stops[0].portId)?.name}. <b>Cosa deve trasportare?</b> Scegli una merce, oppure tocca un tuo porto sulla mappa.
			</p>
			<CargoGrid session={session} />
			<ReadyRounds route={route} hud={hud} session={session} />
			<ShipDeals shipId={route.shipId} session={session} />
		</>
	)
}

/** I giri che toccano tutti i porti. */
function ReadyRounds({ route, hud, session }: EditorProps) {
	if (hud.ports.length < 2) return null
	const collecting = route.stops.some((s, i) => s.collect && i > 0)
	const rum = session.sourcesOf('rum').find(p => makesHere(p).includes('rum'))
	const centre = route.stops[0].portId
	return (
		<>
			<h3>Giri già pronti</h3>
			<div className="row">
				<Icon name="gold" size={32} />
				<span className="name">
					Raccolta dell'oro
					<small>Passa da tutti i tuoi porti, svuota le casse e porta l'oro nel porto che scegli: lì diventa tuo. Con l'oro a bordo attira più nemici</small>
				</span>
			</div>
			<div className="row">
				<Select
					label="Porto in cui arriva l'oro"
					value={collecting ? centre : 0}
					options={[
						...(collecting ? [] : [{ value: 0, label: 'Porta l\'oro a…' }]),
						...hud.ports.map(p => ({ value: p.id, label: `Porta l'oro a ${p.name}` })),
					]}
					change={id => id && session.collectGold(route.id, id)}
				/>
			</div>
			{rum && session.game.fleet.distribution('rum', rum.id).length > 1 && (
				<div className="row">
					<Icon name="rum" size={32} />
					<span className="name">
						Distribuisci il rum
						<small>Da {rum.name} a tutti i tuoi porti che non lo fanno, in parti uguali</small>
					</span>
					<button onClick={() => session.distribute('rum', rum.id)}>Imposta</button>
				</div>
			)}
		</>
	)
}

/** Perché conviene, in poche parole. */
function why({ kind, port, amount }: Reason, good: GoodId) {
	const name = lower(good)
	switch (kind) {
		case 'stopped':
			return `${port.name} è fermo: è senza ${name}`
		case 'build':
			return `Per migliorare ${port.name}: ${amount} ${name}`
		case 'full':
			return `Il magazzino di ${port.name} è pieno e la produzione è ferma`
		case 'works':
			return `${port.name} ne fa ${lower(madeWith(port, good)!)}`
		case 'sell':
			return `${port.name} paga ${decimal(port.owner === 'enemy' ? smuggledPrice(good, port) : sellPrice(good, port))} oro l'unità`
	}
}

/** Le rotte complete che convengono di più per la merce scelta. Si calcolano una volta sola: cercare la strada costa. */
function Suggested({ pick: { good, from }, route, session }: { pick: CargoPick; route: RouteInfo; session: Session }) {
	const [list] = useState(() => session.suggest(route.id, good, from))
	const portOf = (id: number) => session.game.world.ports.find(p => p.id === id)!
	if (!list.length) return null
	return (
		<>
			<h3>Rotte suggerite</h3>
			{list.map(({ from, to, reasons, back, seconds, chance, gold, later, served, caught }) => (
				<div className="row suggested" key={`${from} ${to}`}>
					<span className="name">
						{portOf(from).name} ► {portOf(to).name}
						{caught > 0 && <small className="bad">Contrabbando: {percent(caught)} di essere scoperto</small>}
						{reasons.map(reason => (
							<small key={reason.kind}>{why(reason, good)}</small>
						))}
						{back && (
							<small className="with-icon">
								Al ritorno porta <Icon name={back} size={20} /> {lower(back)}
							</small>
						)}
						{served > 0 && <small>{served === 1 ? 'La porta già una nave' : `La portano già ${served} navi`}</small>}
						<small className="odds-line">
							<span>
								<Icon name="clock" size={20} /> {clock(seconds)}
							</span>
							<span className={chance < 0.7 ? 'bad' : ''}>
								<Icon name="danger" size={20} /> {Math.round((1 - chance) * 100)}% di rischio
							</span>
							<span title={later ? 'Contando ciò che il porto ne ricava lavorandola' : undefined}>
								<Icon name="gold" size={20} /> {gold < 0 ? `costa circa ${-gold}` : `circa ${gold}`} a giro{later && ', dopo la lavorazione'}
							</span>
						</small>
					</span>
					<button className="fire" onClick={() => session.carry(good, from, to)} aria-label={`Imposta la rotta da ${portOf(from).name} a ${portOf(to).name}`}>
						{caught > 0 ? 'Valuta' : 'Imposta'}
					</button>
				</div>
			))}
			<h3>Oppure scegli tu</h3>
		</>
	)
}

/** La merce è scelta: si vedono solo i porti adatti, qui e sulla mappa. */
function Picker({ pick: { good, from }, session }: { pick: CargoPick; session: Session }) {
	const choose = (port: Port, text: string) => (
		<div className="row" key={port.id}>
			<span className="name">
				{port.name}
				<small>{text}</small>
			</span>
			<button onClick={() => session.pickPort(port.id)}>Scegli</button>
		</div>
	)
	const smugglers = session.smugglersOf(good)
	if (from === null)
		return (
			<>
				<p className="lead">
					<b>Da dove la prendi?</b> Tocca un porto evidenziato sulla mappa, o scegli qui.
				</p>
				{session.sourcesOf(good).map(p => choose(p, makesHere(p).includes(good) ? 'la produce' : `${Math.floor(p.stock[good])} in magazzino`))}
				{smugglers.length > 0 && <h3>Di contrabbando</h3>}
				{smugglers.map(p => choose(p, `nemico, la vende a ${decimal(smuggledCost(good, p))} oro`))}
			</>
		)
	const others = session.dealers(good).filter(d => d.port.id !== from && d.buys)
	const own = others.filter(d => d.port.owner === 'player').sort((a, b) => sellPrice(good, b.port) - sellPrice(good, a.port))
	const works = own.filter(d => madeWith(d.port, good))
	const buys = own.filter(d => !madeWith(d.port, good))
	const start = session.game.world.ports.find(p => p.id === from)!
	const enemy = start.owner === 'enemy' ? [] : others.filter(d => d.port.owner === 'enemy' && wantsOf(d.port).includes(good)).sort((a, b) => smuggledPrice(good, b.port) - smuggledPrice(good, a.port))
	return (
		<>
			<p className="lead">
				{start.owner === 'enemy' ? 'Si compra di contrabbando' : 'Si carica'} a {start.name}. <b>Dove la porti?</b> Tocca un porto evidenziato sulla mappa, o scegli qui.
			</p>
			{works.length > 0 && <h3>La lavorano</h3>}
			{works.map(d => choose(d.port, dealText(d, good)))}
			{buys.length > 0 && <h3>La comprano</h3>}
			{buys.map(d => choose(d.port, dealText(d, good)))}
			{buys.length > 1 && start.owner === 'player' && (
				<button className="with-icon" onClick={() => session.distribute(good, from)}>
					<Icon name="route" size={22} /> A tutti, in parti uguali
				</button>
			)}
			{!own.length && <p className="lead">Per ora nessun altro tuo porto vuole questa merce.</p>}
			{enemy.length > 0 && <h3>Di contrabbando</h3>}
			{enemy.map(d => choose(d.port, `nemico, la compra a ${decimal(smuggledPrice(good, d.port))} oro`))}
		</>
	)
}

/** Il porto toccato sulla mappa: cosa si carica, cosa ci si porta. */
export function PortSheet({ portId, hud, session }: { portId: number; hud: Hud; session: Session }) {
	const port = session.game.world.ports.find(p => p.id === portId)!
	const info = hud.ports.find(p => p.id === portId)
	const editing = hud.editing !== null
	if (!session.game.vision.knows(port.dock)) return <p className="lead">Un porto mai visto da vicino: avvicinati per sapere cosa fa.</p>
	const tradable = port.buys.filter(id => session.goods.includes(id))
	/** Merci del giocatore che un porto nemico compra di nascosto. */
	const sellable = editing && !info ? wantsOf(port).filter(id => session.goods.includes(id) && session.sourcesOf(id).length > 0) : []
	const bring = editing && info ? tradable.filter(id => session.sourcesOf(id).some(p => p.id !== portId) && !makesHere(port).includes(id)) : []
	return (
		<>
			{info ? (
				<div className="row">
					<PortName port={info} />
				</div>
			) : (
				<>
					<p className="lead">
						<b>{port.name}</b> è nemico, difesa di livello {port.defence.level}. {editing ? 'Puoi commerciarci di contrabbando.' : 'Va conquistato, ma un tuo mercantile può commerciarci di contrabbando.'}
					</p>
					<Trust port={port} />
				</>
			)}
			{!info && !editing && <Bazaar port={port} session={session} />}
			{editing && !info && (
				<>
					<h3>Cosa compri qui?</h3>
					<GoodGrid goods={offersOf(port).filter(id => session.goods.includes(id))} act={id => session.startPick(id, portId)} note={id => `a ${decimal(smuggledCost(id, port))} oro l'una`} />
					{sellable.length > 0 && <h3>O cosa ci vendi?</h3>}
					<GoodGrid goods={sellable} act={id => session.carry(id, session.sourcesOf(id)[0].id, portId)} note={id => `a ${decimal(smuggledPrice(id, port))} oro l'una`} />
				</>
			)}
			{editing && info && loadsAt(port).length > 0 && (
				<>
					<h3>Cosa carichi qui?</h3>
					<GoodGrid
						goods={loadsAt(port)}
						act={id => session.startPick(id, portId)}
						note={id => `${makesHere(port).includes(id) ? 'fatto qui, ' : ''}${Math.floor(port.stock[id])} pronti`}
					/>
				</>
			)}
			{bring.length > 0 && (
				<>
					<h3>O cosa ci porti?</h3>
					<GoodGrid
						goods={bring}
						act={id => session.carry(id, session.sourcesOf(id).find(p => p.id !== portId)!.id, portId)}
						note={id => (needs(port, id) ? `ne fa ${lower(madeWith(port, id)!)}` : `la compra a ${decimal(sellPrice(id, port))}`)}
					/>
				</>
			)}
			<h3>Cosa si lavora qui</h3>
			<Works port={port} level={hud.level} />
			{!editing && info && (
				<>
					<h3>A chi vendere</h3>
					<Outlets port={port} session={session} />
				</>
			)}
			{!editing && info && (
				<>
					<h3>Cosa compra</h3>
					<Wants port={port} session={session} />
				</>
			)}
			{editing && info && <p className="lead">Compra: {listed(tradable.map(lower))}.</p>}
			{info && (
				<>
					<h3>Navi che passano di qui</h3>
					<Callers port={port} hud={hud} session={session} />
				</>
			)}
		</>
	)
}

/** Quanta merce aspettare prima di ripartire: così ogni viaggio porta abbastanza da lavorare. */
function Least({ route, place, port, session }: { route: RouteInfo; place: number; port: Port; session: Session }) {
	const { load, least = 0 } = route.stops[place]
	if (!load) return null
	// A un porto nemico se ne vende poca: caricarne di più non serve.
	const most = Math.min(Math.floor(route.hold / GOODS[load].size), session.game.fleet.cap(route.stops, place))
	const now = Math.min(least, most)
	const set = (amount: number) => session.setLeast(route.id, place, Math.max(0, Math.min(most, amount)))
	const made = balanceOf(port).find(b => b.good === load)
	const wait = made?.left ? Math.ceil(now / made.left) : null
	return (
		<div className="duty least">
			<span>Parte</span>
			<p>
				<span>{now ? `con almeno ${now} di ${most}` : 'subito, anche con poco'}</span>
				{now > 0 && <small>{wait ? `il porto li fa in circa ${wait} min` : made?.made ? 'il porto li lavora tutti: non ne avanza' : 'qui non si produce: conta solo la scorta'}</small>}
			</p>
			<span className="count">
				<Stepper label="Aspetta meno merce" disabled={now === 0} act={step => set(now - step * 5)}>
					−
				</Stepper>
				<Stepper label="Aspetta più merce" disabled={now >= most} act={step => set(now + step * 5)}>
					+
				</Stepper>
				<button disabled={now >= most} onClick={() => set(most)}>
					Pieno
				</button>
			</span>
		</div>
	)
}

/** Una tappa di contrabbando: cosa si scambia, quanto costa e quanto si rischia. */
function EnemyStop({ route, place, session, patch, remove }: { route: RouteInfo; place: number; session: Session; patch: (next: Partial<Stop>) => void; remove: () => void }) {
	const { game } = session
	const { stops } = route
	const stop = stops[place]
	const port = game.world.ports.find(p => p.id === stop.portId)!
	const ship = game.ship(route.shipId)
	const deal = ship && forecast(game, ship, stops, route.seconds).deals.find(d => d.portId === port.id)
	const canWait = game.world.ports.find(p => p.id === stops[(place + stops.length - 1) % stops.length].portId)?.owner === 'player'
	const notice = noticeOf(port)
	return (
		<li className="smuggling">
			<div className="row">
				<Icon name="danger" size={36} />
				<span className="name">
					<b className="number">{place + 1}</b> {port.name} <small className="inline bad">nemico, contrabbando</small>
					<small>{notice > 0.05 ? `Trattato da poco: ${percent(Math.min(1, notice))} dei suoi ${limitOf(port)} di stiva. Si rifornisce in 5 minuti` : 'Pronto a trattare'}</small>
				</span>
				<IconButton icon="close" label={`Togli ${port.name} dalla rotta`} act={remove} />
			</div>
			{deal ? <DealLines deal={deal} dark={!!stop.dark && canWait} /> : <p className="lead bad">Qui non si scambia niente: scegli cosa comprare, o porta qualcosa che il porto compra.</p>}
			<label className="buying">
				Cosa compra qui
				<Select
					label="Merce da comprare di contrabbando"
					value={stop.load ?? ''}
					options={[{ value: '', label: 'Niente' }, ...offersOf(port).map(id => ({ value: id, label: GOODS[id].name, icon: id }))]}
					change={id => patch({ load: (id || null) as GoodId | null })}
				/>
			</label>
			<Caution stop={stop} canWait={canWait} change={patch} />
			<Trust port={port} />
		</li>
	)
}

/** Il giro già composto: cosa succede a ogni tappa, e come continua. */
function Round({ route, hud, session }: EditorProps) {
	const { stops } = route
	const { ports } = session.game.world
	const portOf = (id: number) => ports.find(p => p.id === id)!
	const change = (next: Stop[]) => session.setStops(route.id, next)
	const patch = (i: number, next: Partial<Stop>) => change(stops.map((s, k) => (k === i ? { ...s, ...next } : s)))
	/** Cambiando l'ordine i punti intermedi non valgono più. */
	const reorder = (next: Stop[]) => change(next.map(s => ({ ...s, via: [] })))
	const trips = tripsOf(stops, portOf)
	const collecting = stops.some((s, i) => s.collect && i > 0)
	const [open, setOpen] = useState<number | null>(null)
	const [more, setMore] = useState(false)
	// Una tappa che riparte vuota può portare via ciò che produce, se qualcuno lo vuole.
	const ideas = stops.flatMap(({ portId, load }) =>
		load ? [] : makesHere(portOf(portId)).filter(id => portOf(portId).owner === 'player' && hud.ports.some(p => p.id !== portId && portOf(p.id).buys.includes(id) && !makesHere(portOf(p.id)).includes(id))).map(good => ({ good, portId })),
	)
	return (
		<>
			<Summary stops={stops} session={session} />
			<div className="row odds">
				<Odds route={route} />
			</div>
			{route.gold > 0 && (
				<p className="lead with-icon">
					<Icon name="gold" size={22} /> A bordo adesso: {route.gold} oro, tuo all'arrivo a {portOf(stops[0].portId).name}
				</p>
			)}
			<ol className="cards">
				{stops.map((stop, i) => {
					const port = hud.ports.find(p => p.id === stop.portId)
					const remove = () => reorder(stops.filter((_, k) => k !== i))
					if (!port) return <EnemyStop key={stop.portId} route={route} place={i} session={session} patch={next => patch(i, next)} remove={remove} />
					const here = portOf(stop.portId)
					const arriving = trips.filter(t => t.to === i)
					const loads = stop.load && trips.some(t => t.from === i)
					const loadsHere = loadsAt(here)
					const choices = stop.load && !loadsHere.includes(stop.load) ? [stop.load, ...loadsHere] : loadsHere
					return (
						<li key={stop.portId}>
							<div className="row">
								<PortName port={port} place={i + 1} />
								<IconButton icon="close" label={`Togli ${port.name} dalla rotta`} act={remove} />
							</div>
							<div className="duty">
								<span>Lascia</span>
								<p>
									{arriving.map(({ good, fate }) => {
										const made = madeWith(here, good)
										return (
											<span key={good}>
												<Icon name={good} size={22} /> {lower(good)}: {fate === 'sell' ? (stop.deliver === 'auto' && lackingOf(here, good) ? `${lackingOf(here, good)} per i miglioramenti, il resto si vende` : 'da vendere') : made ? `per fare ${lower(made)}` : 'in magazzino'}
											</span>
										)
									})}
									{!i && collecting && (
										<span>
											<Icon name="gold" size={22} /> l'oro raccolto, che diventa tuo
										</span>
									)}
									{!arriving.length && !(!i && collecting) && 'niente'}
								</p>
							</div>
							<div className="duty">
								<span>Carica</span>
								<p>
									{stop.load && (
										<span className={loads ? '' : 'bad'}>
											<Icon name={stop.load} size={22} /> {lower(stop.load)}
											{!loads && ': nessuna tappa la compra'}
										</span>
									)}
									{stop.collect && i > 0 && (
										<span>
											<Icon name="gold" size={22} /> l'oro della cassa
										</span>
									)}
									{!stop.load && !(stop.collect && i > 0) && 'niente'}
								</p>
								<button aria-expanded={open === i} onClick={() => setOpen(open === i ? null : i)}>
									Cambia
								</button>
							</div>
							{loads && <Least route={route} place={i} port={here} session={session} />}
							{open === i && (
								<div className="choices">
									<label>
										Cosa carica
										<Select
											label="Merce da caricare"
											value={stop.load ?? ''}
											options={[
												{ value: '', label: 'Niente' },
												...choices.map(id => ({ value: id, label: `${GOODS[id].name}${makesHere(here).includes(id) ? ', fatto qui' : ', in magazzino'}`, icon: id })),
											]}
											change={id => patch(i, { load: (id || null) as GoodId | null, least: 0 })}
										/>
									</label>
									<label>
										Quando arriva
										<Select label="Cosa fare con la merce che arriva" value={stop.deliver} options={RULES} change={deliver => patch(i, { deliver })} />
									</label>
									<button className="with-icon" aria-pressed={!!stop.collect} onClick={() => patch(i, { collect: !stop.collect })}>
										<Icon name="gold" /> Ritira l'oro della cassa
									</button>
									{i > 0 && stops.length > 2 && (
										<button onClick={() => reorder(stops.map((s, k) => (k === i ? stops[i - 1] : k === i - 1 ? stops[i] : s)))}>Fallo prima</button>
									)}
								</div>
							)}
						</li>
					)
				})}
			</ol>
			{ideas.map(({ good, portId }) => (
				<button className="with-icon wide" key={`${good}-${portId}`} onClick={() => session.startPick(good, portId)}>
					<Icon name={good} size={26} /> Porta anche {lower(good)} da {portOf(portId).name}
				</button>
			))}
			<div className="actions">
				<button aria-expanded={more} onClick={() => setMore(!more)}>
					Aggiungi una merce
				</button>
				<IconButton icon="undo" label="Cancella il giro e ricomincia" act={() => session.clearRoute(route.id)}>
					Ricomincia
				</IconButton>
			</div>
			{more && <CargoGrid session={session} />}
			<p className="lead">Tocca un porto sulla mappa per aggiungerlo. Trascina un + per deviare il percorso, tocca un punto per toglierlo.</p>
			<ReadyRounds route={route} hud={hud} session={session} />
			{route.state !== 'lost' && <ShipDeals shipId={route.shipId} session={session} />}
		</>
	)
}
