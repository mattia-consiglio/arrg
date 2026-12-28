import { useEffect, useRef, useState, useSyncExternalStore } from 'react'
import { GOODS, SUPPLY_IDS } from '../sim/data'
import { DAWN_HOUR, DUSK_HOUR } from '../sim/monsters'
import { unitsOf } from '../sim/progress'
import type { GoodId } from '../sim/types'
import { Gold, HoldBar, IconButton } from './controls'
import { Icon, type IconName } from './Icon'
import { AwayPanel, CompanyPanel, TraderCard, type FleetTabId } from './RoutePanels'
import { HarbourPanel } from './PortCards'
import { RouteEditor } from './RouteEditor'
import { SearchPanel } from './Search'
import { PortPanel, type Links } from './PortPage'
import { SettingsPanel, ShipPanel, type PanelName } from './Panels'
import { DashButton, WarshipCard } from './FleetPanels'
import { Lacking } from './Lacking'
import { Bench } from './Bench'
import { MissionCard, MissionsPanel, Party } from './Missions'
import { finish, report } from './loading'
import { capacity, clock, decimal, fixed } from './format'
import { Victory } from './Seas'
import { Session, type Hud } from './session'

const HINT_KEY = 'arrg2.hint'

export function App() {
	const canvas = useRef<HTMLCanvasElement>(null)
	const overlay = useRef<HTMLDivElement>(null)
	const [session, setSession] = useState<Session | null>(null)
	const [failed, setFailed] = useState(false)

	useEffect(() => {
		let created: Session | undefined
		const open = async () => {
			try {
				created = new Session(canvas.current!, overlay.current!)
				// Per provare il gioco dalla console durante lo sviluppo.
				if (import.meta.env.DEV) Object.assign(window, { arrg: created })
				if (!(await created.start(report))) return
				setSession(created)
				finish()
			} catch (error) {
				console.error(error)
				setFailed(true)
				finish()
			}
		}
		report('Apro la partita', 0)
		// Il primo lavoro è lungo: prima si lascia comparire la scritta.
		const timer = window.setTimeout(() => void open(), 30)
		return () => {
			window.clearTimeout(timer)
			created?.dispose()
		}
	}, [])

	return (
		<>
			<canvas ref={canvas} className="sea" />
			<div ref={overlay} className="tags" aria-hidden="true" />
			{session && <Panels session={session} />}
			{/* Il dito che indica dove toccare sta davanti a tutto, anche ai pannelli. */}
			{session && (
				<div className="guide" ref={session.guide.hold} aria-hidden="true" hidden>
					<i />
					<span>
						<img alt="" />
						<img className="arrow" alt="" onClick={session.guide.follow} />
					</span>
					<p onClick={session.guide.follow}>
						<b />
						<small />
					</p>
				</div>
			)}
			{session?.diagnosing && <DiagnosisCard session={session} />}
			{failed && <Failure />}
		</>
	)
}

/** Ciò che la diagnosi ha trovato finora, da copiare. */
function DiagnosisCard({ session }: { session: Session }) {
	const { diagnosis: read, stress } = session
	const [text, setText] = useState('')
	const [copied, setCopied] = useState(false)
	const card = useRef<HTMLElement>(null)
	useEffect(() => {
		// Finché la prova dura si può toccare solo questo riquadro: nave e telecamera le muove lei.
		const lock = (on: boolean) => {
			for (const el of card.current?.parentElement?.children ?? []) if (el !== card.current) el.toggleAttribute('inert', on)
			document.body.classList.toggle('testing', on)
		}
		const refresh = () => {
			setText(read())
			lock(session.testing)
		}
		refresh()
		const timer = window.setInterval(refresh, 500)
		return () => {
			window.clearInterval(timer)
			lock(false)
		}
	}, [read, session])
	const copy = () =>
		navigator.clipboard.writeText(text).then(
			() => setCopied(true),
			() => setCopied(false),
		)
	return (
		<section ref={card} className={`diagnosis ${stress?.running ? 'slim' : ''}`} aria-label="Diagnosi della grafica">
			<button onClick={copy}>{copied ? 'Copiata' : 'Copia la diagnosi'}</button>
			{stress?.running && <button onClick={stress.stop}>Ferma</button>}
			<a href="/v2/">Torna al gioco</a>
			<pre>{stress?.running ? text.split('\n').find(line => line.startsWith('In corso')) : text}</pre>
			{session.testing && <p>Durante la prova i comandi sono bloccati e lo schermo resta acceso.</p>}
		</section>
	)
}

/** Secondi: Chrome toglie il blocco due minuti dopo l'errore. */
const BLOCKED_FOR = 125

/** La grafica non parte: quasi sempre il browser l'ha bloccata dopo un errore della scheda video. */
function Failure() {
	const [left, setLeft] = useState(BLOCKED_FOR)
	useEffect(() => {
		const until = Date.now() + BLOCKED_FOR * 1000
		const timer = window.setInterval(() => {
			setLeft(Math.max(0, Math.ceil((until - Date.now()) / 1000)))
			if (Date.now() >= until) location.reload()
		}, 1000)
		return () => window.clearInterval(timer)
	}, [])
	return (
		<section className="hint" role="alertdialog" aria-label="La grafica 3D non parte">
			<h1>La grafica 3D non parte</h1>
			<ul>
				<li>La partita è al sicuro: i progressi sono salvati.</li>
				<li>Dopo due errori della scheda video il browser la blocca per due minuti. Lascia aperta questa finestra: riprovo da solo.</li>
				<li>Se succede ancora, apri <a href="/diagnosi.html">la diagnosi</a> e copia quello che dice. Funziona anche senza grafica 3D.</li>
				<li>Se non basta, controlla che nelle impostazioni del browser sia attiva l'accelerazione grafica.</li>
			</ul>
			<button className="fire" onClick={() => location.reload()}>
				Riprova adesso ({left} s)
			</button>
		</section>
	)
}

function Panels({ session }: { session: Session }) {
	const hud = useSyncExternalStore(session.subscribe, session.snapshot)
	const [panel, setPanel] = useState<PanelName | null>(null)
	const [tab, setTab] = useState<FleetTabId>('routes')
	/** Il porto di cui si guarda la scheda, null per quello in cui si è. */
	const [place, setPlace] = useState<number | null>(null)
	const [good, setGood] = useState<GoodId | null>(null)
	const openFleet = (tab: FleetTabId, good: GoodId | null = null) => {
		setTab(tab)
		setGood(good)
		setPanel('routes')
	}
	const close = () => setPanel(null)
	const links: Links = {
		edit: id => {
			close()
			session.editRoute(id)
		},
		openPort: id => {
			setPlace(id)
			setPanel('shop')
		},
		openGood: good => openFleet('flow', good),
	}
	const toggle = (name: PanelName) => setPanel(panel === name ? null : name)
	const editing = hud.routes.find(r => r.id === hud.editing)
	const trader = hud.trader && hud.routes.find(r => r.id === hud.trader!.routeId)
	const warship = hud.fleet.find(s => s.id === hud.warship)
	const canShop = !!hud.port?.friendly
	const docked = canShop ? hud.ports.find(p => p.id === hud.port!.id) : undefined
	// Salpando o affondando il pannello non ha più senso.
	const portId = place ?? (canShop ? hud.port!.id : null)
	if ((panel === 'shop' && !hud.ports.some(p => p.id === portId)) || (panel === 'ship' && hud.sunk)) setPanel(null)

	const gear = <Tool icon="settings" label="Impostazioni" on={panel === 'settings'} act={() => toggle('settings')} />

	return (
		<div className="hud">
			<Status hud={hud} openShip={() => toggle('ship')} repair={session.repairNow} />
			{/* Solo con il telefono in verticale, dove la scheda della nave è lontana dal pollice. */}
			<div className="quick">
				<Quick hud={hud} openShip={() => toggle('ship')} repair={session.repairNow} />
			</div>
			<button
				className="square sound"
				onClick={session.toggleSound}
				aria-label={hud.settings.sound.muted ? 'Accendi i suoni' : 'Togli i suoni'}
				aria-pressed={!hud.settings.sound.muted}
			>
				<Icon name={hud.settings.sound.muted ? 'mute' : 'sound'} />
			</button>
			{/* Con il telefono in verticale le impostazioni stanno in alto, fuori dalla barra. */}
			<div className="corner">{gear}</div>
			<DayClock day={hud.day} />
			<nav className="tools">
				<Tool icon="map" label={hud.mapOpen ? 'Chiudi mappa' : 'Mappa'} on={hud.mapOpen} act={session.toggleMap} />
				<Tool icon="ship" label="La tua nave" on={panel === 'ship'} alert={hud.freePoints > 0} act={() => toggle('ship')} />
				<Tool
					icon="route"
					label="Flotta, rotte e porti"
					on={panel === 'routes'}
					alert={hud.routes.some(r => r.state === 'lost' || r.state === 'fleeing') || hud.routes.some(r => r.useless) || hud.ports.some(p => p.full || p.missing)}
					act={() => toggle('routes')}
				/>
				<Tool icon="port" label="Torna in porto" on={panel === 'harbours'} act={() => (hud.ports.length > 1 ? toggle('harbours') : session.goHome())} />
				{gear}
				{hud.settings.debug && (
					<Tool icon="bench" label="Strumenti di prova" on={hud.settings.bench} act={() => session.change({ bench: !hud.settings.bench })} />
				)}
				{(!hud.following || hud.mapOpen) && (
					<Tool icon="center" label="Centra sulla nave" act={session.center} />
				)}
			</nav>
			{hud.settings.debug && hud.settings.bench && !panel && !editing && !hud.search && <Bench hud={hud} session={session} />}
			{editing && <RouteEditor route={editing} hud={hud} session={session} />}
			{!editing && hud.search && <SearchPanel search={hud.search} hud={hud} session={session} />}
			{!editing && !hud.search && !panel && hud.mapOpen && !hud.target && !trader && !warship && (
				<button className="with-icon seek" onClick={() => session.openSearch({ kind: 'goods', good: null, level: null })}>
					<Icon name="search" /> Cerca
				</button>
			)}
			{hud.loot.length > 0 && !panel && (
				<ul className="loot" role="status" aria-label="Appena caricato a bordo">
					{hud.loot.map(({ id, icon, amount, full }) => (
						<li key={id}>
							+{amount} {icon === 'gold' ? 'oro' : GOODS[icon].name.toLowerCase()} <Icon name={icon} size={26} />
							{full && <small>stiva piena</small>}
						</li>
					))}
				</ul>
			)}
			{!panel && !editing && !hud.mapOpen && !hud.sunk && hud.prize && (
				<div className="ashore" ref={session.prizeButton.hold}>
					<button className="fire with-icon conquer" onClick={session.conquer}>
						<Icon name="land" size={44} />
						<span>
							Conquista
							<small>{hud.prize}</small>
						</span>
					</button>
				</div>
			)}
			{!panel && !editing && <Target hud={hud} session={session} />}
			{!panel && !editing && !hud.search && !hud.target && !trader && !warship && hud.quarry && (
				<section className="target" aria-label="Caccia in corso">
					<div>
						<h2>
							{hud.quarry.name} <small>Liv {hud.quarry.level}</small>
						</h2>
						<p>
							{hud.quarry.left > 0 && hud.quarry.far <= 5
								? `Torna tra ${clock(hud.quarry.left)}: si aspetta qui`
								: `${hud.quarry.seen || hud.quarry.left > 0 ? 'Mancano' : 'Nella nebbia, mancano circa'} ${hud.quarry.far} m${hud.quarry.calm ? '' : ', poi si attacca'}`}
						</p>
					</div>
					<IconButton icon="close" label="Rinuncia" act={session.release} />
				</section>
			)}
			{!panel && !editing && trader && (
				<TraderCard route={trader} trader={hud.trader!} session={session} openRoutes={() => session.editRoute(trader.id)} />
			)}
			{!panel && !editing && warship && (
				<WarshipCard ship={warship} hud={hud} session={session} openFleet={() => openFleet('fleet')} />
			)}
			{!panel && !editing && !hud.mapOpen && hud.dash && !hud.sunk && <DashButton dash={hud.dash} act={session.dash} />}
			{!panel && !editing && !hud.search && !hud.target && !hud.quarry && !trader && !warship && hud.port && (
				<section className="target port" aria-label="Porto">
					<div>
						<h2>
							{hud.port.name} <small>{docked ? `Liv ${docked.level} · ` : ''}{hud.port.island}</small>
						</h2>
						<p>
							{hud.port.friendly
								? hud.hp < hud.maxHp
									? 'Riparazione in corso'
									: 'Equipaggio a terra, provviste ferme'
								: hud.port.guards
									? `Porto nemico, difensori: ${hud.port.guards}`
									: 'Senza difensori: puoi conquistarlo'}
						</p>
						{!!docked?.balance.some(b => b.made) && (
							<ul className="crew known">
								{docked.balance
									.filter(b => b.made)
									.map(({ good, made }) => (
										<li key={good}>
											<Icon name={good} size={20} /> {GOODS[good].name} {decimal(made)} al min
										</li>
									))}
							</ul>
						)}
					</div>
					{canShop && hud.repairCost > 0 && (
						<IconButton
							icon="repair"
							label={`Ripara ora per ${hud.repairCost} oro`}
							disabled={hud.gold < hud.repairCost}
							act={session.repairNow}
						>
							Ripara ora <Gold value={hud.repairCost} />
						</IconButton>
					)}
					{canShop && (
						<IconButton icon="shop" label="Entra in porto: lavorazioni, navi, negozio, magazzino e cantiere" fire act={() => links.openPort(hud.port!.id)}>
							Entra
						</IconButton>
					)}
				</section>
			)}
			{!panel && !editing && !hud.search && !hud.sunk && <MissionCard hud={hud} session={session} open={() => setPanel('missions')} />}
			{hud.party && !panel && !editing && !hud.search && <Party key={hud.party.id} prize={hud.party} session={session} />}
			{hud.siege && !panel && !editing && (
				<button className={`siege with-icon ${hud.siege.arrived ? 'hot' : ''}`} onClick={() => session.defend(hud.siege!.portId)}>
					<Icon name="danger" size={24} />
					<span>
						{hud.siege.seizing > 0
							? `Stanno prendendo ${hud.siege.name}: ${Math.round(hud.siege.seizing * 100)}%`
							: hud.siege.arrived
								? `${hud.siege.name} sotto attacco`
								: `Nemici verso ${hud.siege.name}`}
						<small>
							Navi {hud.siege.enemies}, torri {hud.siege.towers}. Tocca per andarci
						</small>
					</span>
				</button>
			)}
			{hud.levelUp && !panel && (
				<LevelUp key={hud.levelUp.level} {...hud.levelUp} close={session.closeLevelUp} assign={() => setPanel('ship')} />
			)}
			<div className="messages" role="status">
				{hud.message && !((hud.levelUp || hud.party) && !panel) && <p key={hud.message.id}>{hud.message.text}</p>}
				{hud.shelter > 0 && !hud.sunk && !hud.party && (
					<p className="shelter">
						<b>Intoccabile per {clock(hud.shelter)}</b>
						<small>Allontanati, o approfittane per attaccare</small>
					</p>
				)}
				{hud.sunk && <p className="lost">La tua nave è affondata</p>}
			</div>
			{panel === 'ship' && !hud.sunk && (
				// Livello e punti confermati fanno ripartire la bozza da capo.
				<ShipPanel key={`${hud.level} ${Object.values(hud.points)}`} hud={hud} session={session} close={close} />
			)}
			{panel === 'shop' && portId !== null && <PortPanel key={portId} portId={portId} hud={hud} session={session} close={close} {...links} />}
			{panel === 'harbours' && <HarbourPanel hud={hud} session={session} close={close} />}
			{panel === 'missions' && <MissionsPanel hud={hud} session={session} close={close} />}
			{panel === 'settings' && <SettingsPanel hud={hud} session={session} close={close} />}
			{panel === 'routes' && (
				<CompanyPanel
					tab={tab}
					setTab={setTab}
					hud={hud}
					session={session}
					close={close}
					good={good}
					{...links}
				/>
			)}
			{hud.lacking && (
				<Lacking
					bill={hud.lacking}
					hud={hud}
					session={session}
					close={session.closeLacking}
					find={search => {
						session.closeLacking()
						close()
						session.openSearch(search)
					}}
				/>
			)}
			{hud.victory && <Victory victory={hud.victory} session={session} />}
			{hud.away && <AwayPanel away={hud.away} close={session.closeAway} />}
			{!session.diagnosing && <Hint />}
			{hud.superseded && (
				<section className="hint" role="alertdialog" aria-label="Partita aperta altrove">
					<h1>Partita aperta in un'altra finestra</h1>
					<p>Qui è in pausa, così i progressi non si sovrascrivono.</p>
					<button className="fire" onClick={() => location.reload()}>
						Continua qui
					</button>
				</section>
			)}
		</div>
	)
}

/** Orologio di un giorno intero: la parte scura è la notte, la lancetta l'ora. In mezzo il sole diventa luna. */
function DayClock({ day: { hour, night, dark, endless } }: Pick<Hud, 'day'>) {
	const minutes = Math.floor((hour % 1) * 6) * 10
	return (
		<p className="day" title="Di notte i mostri sono più forti">
			<i aria-hidden="true" style={{ '--hour': `${hour * 15 + 180}deg`, '--dark': dark } as React.CSSProperties}>
				<b />
				<u />
			</i>
			<span>
				{Math.floor(hour)}:{String(minutes).padStart(2, '0')}
				<small>{endless ? 'notte senza fine' : night ? `alba alle ${DAWN_HOUR}` : `notte alle ${DUSK_HOUR}`}</small>
			</span>
		</p>
	)
}

interface ToolProps {
	icon: IconName
	label: string
	on?: boolean
	alert?: boolean
	act: () => void
}

const Tool = ({ icon, label, on, alert, act }: ToolProps) => (
	<button className="square" onClick={act} aria-label={label} title={label} aria-pressed={on}>
		<Icon name={icon} />
		{alert && <em>!</em>}
	</button>
)

interface QuickProps {
	hud: Hud
	openShip: () => void
	repair: () => void
}

/** Ciò che si può fare subito per la nave: ripararla in mare e assegnare i punti. */
const Quick = ({ hud, openShip, repair }: QuickProps) => (
	<>
		{!hud.sunk && !hud.port?.friendly && hud.repairCost > 0 && (
			<IconButton
				icon="repair"
				label={`Ripara in mare per ${hud.repairCost} oro`}
				disabled={hud.gold < hud.repairCost}
				act={repair}
			>
				<Gold value={hud.repairCost} />
			</IconButton>
		)}
		{hud.freePoints > 0 && (
			<IconButton icon="star" label={`Assegna ${hud.freePoints} punti`} fire act={openShip}>
				+{hud.freePoints}
			</IconButton>
		)}
	</>
)

function Status({ hud, openShip, repair }: QuickProps) {
	return (
		// I pulsanti qui dentro fanno la loro parte, tutto il resto apre la scheda della nave.
		<section className="status" aria-label="La tua nave" onClick={e => (e.target as Element).closest('button') || openShip()}>
			<p className="level">Liv {hud.level}</p>
			<div className="bar" style={{ '--hp': hud.hp / hud.maxHp } as React.CSSProperties}>
				<span>
					<Icon name="life" size={16} /> {hud.hp}/{hud.maxHp}
				</span>
			</div>
			<div className="bar xp" style={{ '--hp': hud.xp / hud.xpNext } as React.CSSProperties}>
				<span>
					XP {hud.xp}/{hud.xpNext}
				</span>
			</div>
			<ul className="crew">
				<li aria-label="Oro">
					<Icon name="gold" size={20} /> {hud.gold}
				</li>
				<li aria-label="Attacco">
					<Icon name="attack" size={20} /> {hud.attack}
				</li>
				<li className={hud.mood < 50 ? 'low' : ''} aria-label="Umore dell'equipaggio">
					<Icon name="mood" size={20} /> {hud.mood}%
				</li>
			</ul>
			<ul className="crew">
				{SUPPLY_IDS.map(id => (
					<li key={id} className={hud.cargo[id] <= 2 ? 'low' : ''} aria-label={GOODS[id].name}>
						<Icon name={id} size={20} /> {unitsOf(hud.cargo, id)}
					</li>
				))}
				<li aria-label="Stiva occupata">
					<Icon name="hold" size={20} /> {hud.loaded}/{capacity(hud.hold)}
				</li>
			</ul>
			<HoldBar cargo={hud.cargo} hold={hud.hold} />
			{hud.voyage && (
				<ul className="crew voyage">
					<li aria-label="Tempo all'arrivo">
						<Icon name="clock" size={20} /> Arrivo tra {clock(hud.voyage.seconds)}
					</li>
					<li aria-label="Velocità">
						<Icon name="sails" size={20} /> {fixed(hud.voyage.speed)}
					</li>
				</ul>
			)}
			<Quick hud={hud} openShip={openShip} repair={repair} />
		</section>
	)
}

type LevelUpProps = NonNullable<Hud['levelUp']> & { close: () => void; assign: () => void }

function LevelUp({ level, points, abilities, close, assign }: LevelUpProps) {
	return (
		<section className="level-up" role="status" aria-label={`Sei salito al livello ${level}`}>
			<i className="rays" aria-hidden="true" />
			<p>Sei salito al livello</p>
			<strong>{level}</strong>
			{abilities.map(({ name, effect }) => (
				<p key={name}>
					Nuova abilità, {name}: {effect.toLowerCase()}
				</p>
			))}
			<button
				className="fire with-icon"
				onClick={() => {
					close()
					assign()
				}}
			>
				<Icon name="star" /> Hai {points} punti da assegnare
			</button>
		</section>
	)
}

const POINT_NAMES = { life: 'vita', attack: 'attacco', hold: 'stiva' }

function Target({ hud, session }: { hud: Hud; session: Session }) {
	const { target } = hud
	if (!target) return null
	return (
		<section className="target" aria-label="Nave selezionata">
			<div>
				<h2>
					{target.name} <small>{target.flag ? `${target.flag} · ` : ''}Liv {target.level}</small>
				</h2>
				<div className="bar enemy" style={{ '--hp': target.hp / target.maxHp } as React.CSSProperties}>
					<span>
						{target.hp}/{target.maxHp}
						{target.engaged && ` · ${hud.safe ? 'Sei in zona sicura' : !target.inRange ? 'Fuori tiro' : target.abeam ? 'A tiro' : 'Mostra il fianco'}`}
					</span>
				</div>
				{target.arms && (
					<ul className="crew known">
						<li aria-label="Attacco">
							<Icon name="attack" size={18} /> {target.arms.attack}
						</li>
						{(['life', 'attack', 'hold'] as const).map(id => (
							<li key={id} aria-label={`Punti in ${POINT_NAMES[id]}`} title={`Punti in ${POINT_NAMES[id]}`}>
								<Icon name={id} size={14} /> +{target.arms!.points[id]}
							</li>
						))}
					</ul>
				)}
				{target.freight && (target.freight.gold > 0 || target.freight.goods.length > 0) && (
					<ul className="crew known">
						<li aria-label="Oro a bordo">
							<Icon name="gold" size={18} /> {target.freight.gold}
						</li>
						{target.freight.goods.map(({ id, amount }) => (
							<li key={id} aria-label={GOODS[id].name}>
								<Icon name={id} size={18} /> {amount} {GOODS[id].name}
							</li>
						))}
					</ul>
				)}
			</div>
			{!target.engaged && (
				<IconButton icon="attack" label="Attacca" fire act={session.attack} />
			)}
			<IconButton
				icon={target.engaged ? 'retreat' : 'close'}
				label={target.engaged ? 'Ritirati' : 'Lascia'}
				act={session.release}
			/>
		</section>
	)
}

function Hint() {
	const [open, setOpen] = useState(() => localStorage.getItem(HINT_KEY) === null)
	if (!open) return null
	const close = () => {
		localStorage.setItem(HINT_KEY, 'seen')
		setOpen(false)
	}
	return (
		<section className="hint" role="dialog" aria-label="Come si gioca">
			<h1>Arrg 2</h1>
			<ul>
				<li>Tocca il mare per navigare, un porto per attraccare.</li>
				<li>Tocca una nave per selezionarla. Doppio tocco: attacca un nemico, segue un tuo mercantile.</li>
				<li>Affonda navi per salire di livello. Spendi l'oro nel negozio del tuo porto.</li>
				<li>Per conquistare un porto batti torri e difensori, poi tocca Conquista.</li>
				<li>Trascina per spostare la vista, due dita per lo zoom.</li>
			</ul>
			<button className="fire" onClick={close}>
				Salpa
			</button>
		</section>
	)
}
