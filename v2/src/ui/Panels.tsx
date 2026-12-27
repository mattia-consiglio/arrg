import { useState, type ReactNode } from 'react'
import {
	CATEGORIES,
	WARSHIP_IDS,
	WARSHIPS,
	attackOf,
	ABILITIES,
	ABILITY_IDS,
	GEAR,
	GEAR_IDS,
	GOOD_IDS,
	gearBonus,
	SELL_SHARE,
	statsFor,
	GOODS,
	SUPPLY_IDS,
} from '../sim/data'
import { worksCost } from '../sim/production'
import {
	autoAssign,
	canTrade,
	gearCost,
	maxPerStat,
	mostOf,
	NO_TRADE,
	pricesAt,
	provisionsFor,
	respecCost,
	spentPoints,
	STATS,
	tradeCost,
	TRADER_PRICE,
	unitsOf,
	type Trade,
} from '../sim/progress'
import type { StatPoints, GoodId } from '../sim/types'
import { Gold, HoldBar, IconButton, Stepper, Tabs } from './controls'
import { decimal } from './format'
import { Icon, type IconName } from './Icon'
import { shelved } from './save'
import type { Hud, Session } from './session'

export type PanelName = 'ship' | 'shop' | 'routes' | 'settings'

export interface Props {
	hud: Hud
	session: Session
	close: () => void
}

export function Panel({ title, side, close, children }: { title: string; side?: ReactNode; close: () => void; children: ReactNode }) {
	return (
		<section className="panel" role="dialog" aria-label={title}>
			<header>
				<h2>{title}</h2>
				{side}
				<button className="square" onClick={close} aria-label="Chiudi">
					<Icon name="close" size={22} />
				</button>
			</header>
			<div className="body">{children}</div>
		</section>
	)
}

const minutes = (n: number) => (n < 1 ? 'meno di 1 min' : `${Math.floor(n)} min`)

// --- Nave e punti ---

const STAT_NAMES = { life: 'Vita', attack: 'Attacco', hold: 'Stiva' }
const PROBLEMS = {
	invalid: 'Distribuzione non valida',
	port: 'Per spostare punti già assegnati devi essere nel tuo porto',
	gold: 'Non hai abbastanza oro per spostare i punti',
	hold: 'La stiva sarebbe troppo piccola per il carico a bordo',
}

export function ShipPanel({ hud, session, close }: Props) {
	const [draft, setDraft] = useState<StatPoints>(hud.points)
	const player = session.game.player
	if (!player) return null
	const total = spentPoints(hud.points) + hud.freePoints
	const left = total - spentPoints(draft)
	const limit = maxPerStat(hud.level)
	const stats = statsFor({ ...player, points: draft })
	const values = { life: stats.maxHp, attack: attackOf(stats), hold: stats.hold }
	const move = (stat: keyof StatPoints, by: number) => {
		const most = Math.min(limit, draft[stat] + Math.max(0, left))
		setDraft({ ...draft, [stat]: Math.max(0, Math.min(most, draft[stat] + by)) })
	}
	const changed = STATS.some(s => draft[s] !== hud.points[s])
	const problem = changed ? session.game.pointsProblem(draft) : null
	const cost = session.game.movesPoints(draft) && !hud.freeRespec ? respecCost(hud.level) : 0

	const facts: [IconName, string, string | number][] = [
		['life', 'Vita', `${hud.hp}/${hud.maxHp}`],
		['attack', 'Attacco a bordata', hud.attack],
		['sails', 'Velocità', decimal(hud.speed)],
		['range', 'Raggio di tiro', hud.range],
		['mood', 'Umore', `${hud.mood}%`],
		['clock', 'Provviste per', minutes(hud.endurance)],
	]

	return (
		<Panel title={`La tua nave · Liv ${hud.level}`} side={<Gold value={hud.gold} />} close={close}>
			<div className="columns">
				<div>
					<dl className="facts">
						{facts.map(([icon, name, value]) => (
							<div key={name}>
								<dt>
									<Icon name={icon} size={22} /> {name}
								</dt>
								<dd>{value}</dd>
							</div>
						))}
					</dl>
					<ul className="cargo">
						{ABILITY_IDS.map(id => {
							const { name, level, effect } = ABILITIES[id]
							return (
								<li key={id} className={hud.level < level ? 'locked' : ''} title={effect}>
									<Icon name="star" size={22} /> {name}
									<span>{hud.level < level ? `dal livello ${level}` : 'attiva'}</span>
								</li>
							)
						})}
					</ul>
					<h3 className="hold-title">
						<Icon name="hold" size={22} /> Stiva <span>{hud.loaded}/{hud.hold}</span>
					</h3>
					<HoldBar cargo={hud.cargo} hold={hud.hold} />
					<ul className="cargo">
						{GOOD_IDS.filter(id => SUPPLY_IDS.includes(id) || hud.cargo[id] > 0).map(id => (
							<li key={id}>
								<Icon name={id} size={22} /> {GOODS[id].name}
								<span>
									{unitsOf(hud.cargo, id)} ({Math.round((unitsOf(hud.cargo, id) / hud.hold) * 100)}%)
								</span>
							</li>
						))}
						<li>
							<i className="free" /> Libera
							<span>{Math.max(0, hud.hold - hud.loaded)}</span>
						</li>
					</ul>
				</div>
				<div>
					<p className="lead">
						{left > 0 ? <b>{left} punti da assegnare.</b> : 'Punti tutti assegnati.'}{' '}
						Ancora {hud.xpNext - hud.xp} XP al livello {hud.level + 1}.
					</p>
					{STATS.map(stat => (
						<div className="row stat" key={stat}>
							<span className="name">
								<Icon name={stat} /> {values[stat]}
								<small>{STAT_NAMES[stat]}</small>
							</span>
							<Stepper
								label={`Togli un punto a ${STAT_NAMES[stat]}`}
								disabled={draft[stat] === 0}
								act={() => move(stat, -1)}
							>
								−
							</Stepper>
							<span className="points">{draft[stat]}</span>
							<Stepper
								label={`Aggiungi un punto a ${STAT_NAMES[stat]}`}
								disabled={left === 0 || draft[stat] >= limit}
								act={() => move(stat, 1)}
							>
								+
							</Stepper>
						</div>
					))}
					<p className="note" role="status">
						{problem
							? PROBLEMS[problem]
							: hud.freeRespec
								? 'Dopo la sconfitta puoi ridistribuire tutti i punti gratis, una volta.'
								: cost
									? `Spostare punti già assegnati costa ${cost} oro.`
									: `Al massimo ${limit} punti nella stessa voce.`}
					</p>
					<div className="actions">
						<IconButton
							icon="auto"
							label="Assegna in automatico"
							disabled={left === 0}
							act={() => setDraft(autoAssign(player.category, hud.level, draft))}
						/>
						<IconButton icon="undo" label="Annulla" disabled={!changed} act={() => setDraft(hud.points)} />
						<IconButton
							icon="check"
							label="Conferma"
							fire
							disabled={!changed || !!problem}
							act={() => session.assignPoints(draft)}
						>
							{cost > 0 && <Gold value={cost} />}
						</IconButton>
					</div>
				</div>
			</div>
		</Panel>
	)
}

// --- Negozio ---

type Port = NonNullable<Hud['port']>
type Tab = 'goods' | 'store' | 'yard'
const TABS: Record<Tab, { label: string; icon: IconName }> = {
	goods: { label: 'Negozio', icon: 'shop' },
	store: { label: 'Magazzino', icon: 'store' },
	yard: { label: 'Cantiere', icon: 'repair' },
}

const VOYAGES = [10, 20, 30]

export function ShopPanel({ hud, session, close }: Props) {
	const [tab, setTab] = useState<Tab>('goods')
	const { port } = hud
	if (!port) return null
	return (
		<Panel
			title={port.name}
			side={
				<>
					<Tabs tabs={TABS} value={tab} change={setTab} />
					<Gold value={hud.gold} />
				</>
			}
			close={close}
		>
			{tab === 'goods' && <Market hud={hud} session={session} />}
			{tab === 'store' && <Store hud={hud} session={session} />}
			{tab === 'yard' && <Yard hud={hud} session={session} />}
		</Panel>
	)
}

/** Si prepara lo scambio e si conferma una volta sola: cambiare una merce non tocca le altre. */
function Market({ hud, session }: Omit<Props, 'close'>) {
	const [trade, setTrade] = useState<Trade>(NO_TRADE)
	const { port } = hud
	const player = session.game.player
	if (!port || !player) return null
	const prices = pricesAt(port)
	const cost = tradeCost(trade, port)
	const after = hud.loaded + GOOD_IDS.reduce((sum, id) => sum + trade[id], 0)
	const touched = GOOD_IDS.some(id => trade[id] !== 0)
	const set = (id: GoodId, amount: number) => {
		const most = mostOf(id, player, trade, port)
		const least = -unitsOf(hud.cargo, id)
		setTrade({ ...trade, [id]: Math.max(least, Math.min(most, amount)) })
	}

	return (
		<>
			<div className="hold-line">
				<Icon name="hold" size={24} />
				<HoldBar cargo={hud.cargo} hold={hud.hold} trade={trade} />
				<span>
					{after}/{hud.hold}
				</span>
			</div>
			<p className="lead">Con + compri, con − vendi quello che hai a bordo. Poi conferma.</p>
			{GOOD_IDS.filter(id => !GOODS[id].rare || hud.cargo[id] > 0).map(id => {
				const held = unitsOf(hud.cargo, id)
				const now = held + trade[id]
				const most = mostOf(id, player, trade, port)
				const { name, rare } = GOODS[id]
				return (
					<div className="row goods" key={id}>
						<Icon name={id} size={32} />
						<span className="name">
							{name}
							<small className="coins">
								<Icon name="gold" size={16} /> {!rare && prices[id]}
								<span className="sells">vendi a {decimal(prices[id] * SELL_SHARE)}</span>
							</small>
						</span>
						<Stepper label={`Meno ${name}`} disabled={now === 0} act={step => set(id, trade[id] - step)}>
							−
						</Stepper>
						<span className="amount">
							<b>{now}</b>
							<Reach held={held} now={now} most={held + most} hold={hud.hold} supply={id} />
							<small>{trade[id] ? `${trade[id] > 0 ? '+' : '−'}${Math.abs(trade[id])}` : `fino a ${held + most}`}</small>
						</span>
						<Stepper label={`Più ${name}`} disabled={trade[id] >= most} act={step => set(id, trade[id] + step)}>
							+
						</Stepper>
						<button className="max" disabled={trade[id] >= most} onClick={() => set(id, most)} aria-label={`Massimo ${name}`}>
							Max
						</button>
					</div>
				)
			})}
			<div className="actions stay">
				<span className="voyages">
					<Icon name="clock" size={24} />
					{VOYAGES.map(m => (
						<button
							key={m}
							aria-label={`Provviste per ${m} minuti di mare`}
							title={`Provviste per ${m} minuti di mare`}
							onClick={() => setTrade(provisionsFor(m, player, port))}
						>
							{m} min
						</button>
					))}
				</span>
				<IconButton icon="undo" label="Annulla" disabled={!touched} act={() => setTrade(NO_TRADE)} />
				<IconButton
					icon="check"
					label="Conferma lo scambio"
					fire
					disabled={!touched || !canTrade(player, trade, port)}
					act={() => {
						if (session.trade(trade)) setTrade(NO_TRADE)
					}}
				>
					Conferma {touched && <Gold value={cost > 0 ? `−${cost}` : `+${-cost}`} />}
				</IconButton>
			</div>
		</>
	)
}

/** Quanto c'è di una merce, quanto se ne aggiunge e fin dove si può arrivare. */
function Reach({ held, now, most, hold, supply }: { held: number; now: number; most: number; hold: number; supply: GoodId }) {
	const share = (n: number) => `${Math.min(100, (n / hold) * 100)}%`
	return (
		<span className={`reach ${supply}`} aria-hidden="true">
			<i className="most" style={{ width: share(most) }} />
			<i className="new" style={{ width: share(now) }} />
			<i style={{ width: share(Math.min(held, now)) }} />
		</span>
	)
}

/** Cosa fa il porto, a parole, e perché eventualmente è fermo. */
function works({ output, turns, stock, storeSize }: Port) {
	if (!output) return "Questo porto non produce merci, ma può conservarle."
	const good = GOODS[output.good].name.toLowerCase()
	const rate = `${decimal(output.perMinute)} al minuto`
	const full = GOOD_IDS.reduce((sum, id) => sum + stock[id], 0) >= storeSize - 0.01
	if (!turns) return `Questo porto produce ${good}: ${full ? 'ora è fermo, il magazzino è pieno' : rate}.`
	const from = GOODS[turns.from].name.toLowerCase()
	const state = stock[turns.from] < 0.05 ? `ora è fermo, manca ${from}` : rate
	return `Questo porto trasforma ${from} in ${good}: ${state}. Per ogni unità di ${good} ne servono ${turns.ratio} di ${from}.`
}

/** La merce del porto è già del giocatore: si carica e si scarica gratis, senza conferma. */
function Store({ hud, session }: Omit<Props, 'close'>) {
	const { port } = hud
	if (!port) return null
	const { output, turns, stock, next } = port
	const used = GOOD_IDS.reduce((sum, id) => sum + stock[id], 0)
	const shown = GOOD_IDS.filter(
		id => stock[id] >= 1 || hud.cargo[id] > 0 || id === output?.good || id === turns?.from,
	)
	const aboardFull = hud.loaded >= hud.hold
	const storeFull = used >= port.storeSize - 0.01
	return (
		<>
			<p className="lead">{works(port)}</p>
			<div className="places">
				<div>
					<Icon name="store" size={28} />
					<span>
						Nel porto
						<small>
							{Math.floor(used)} di {port.storeSize}
							{storeFull && ', pieno'}
						</small>
					</span>
					<HoldBar cargo={stock} hold={port.storeSize} />
				</div>
				<div>
					<HoldBar cargo={hud.cargo} hold={hud.hold} />
					<span>
						Sulla tua nave
						<small>
							{hud.loaded} di {hud.hold}
							{aboardFull && ', piena'}
						</small>
					</span>
					<Icon name="ship" size={28} />
				</div>
			</div>
			{shown.map(id => {
				const { name } = GOODS[id]
				const aboard = unitsOf(hud.cargo, id)
				const stored = Math.floor(stock[id])
				const canLoad = stored > 0 && !aboardFull
				const canUnload = aboard > 0 && !storeFull
				return (
					<div className="row transfer" key={id}>
						<b aria-label={`Nel porto: ${stored}`}>{stored}</b>
						<button disabled={!canUnload} onClick={() => session.moveGoods(id, -aboard)} aria-label={`Scarica tutto: ${name}`}>
							Tutto
						</button>
						<Stepper label={`Scarica ${name}`} wide disabled={!canUnload} act={step => session.moveGoods(id, -step)}>
							◄ Scarica
						</Stepper>
						<span className="name">
							<Icon name={id} size={30} />
							<small>{name}</small>
						</span>
						<Stepper label={`Carica ${name}`} wide disabled={!canLoad} act={step => session.moveGoods(id, step)}>
							Carica ►
						</Stepper>
						<button disabled={!canLoad} onClick={() => session.moveGoods(id, stored)} aria-label={`Carica tutto: ${name}`}>
							Tutto
						</button>
						<b aria-label={`Sulla nave: ${aboard}`}>{aboard}</b>
					</div>
				)
			})}
			<h3>Migliora il porto</h3>
			<div className="columns">
				<Offer
					icon="store"
					name={`Magazzino, livello ${port.levels.store}`}
					detail={`Spazio da ${port.storeSize} a ${next.storeSize}`}
					cost={worksCost('store', port.levels.store)}
					gold={hud.gold}
					locked={false}
					act={() => session.upgrade('store')}
				/>
				{output && (
					<Offer
						icon={output.good}
						name={`Produzione, livello ${port.levels.work}`}
						detail={`Da ${decimal(output.perMinute)} a ${decimal(next.perMinute)} al minuto`}
						cost={worksCost('work', port.levels.work)}
						gold={hud.gold}
						locked={false}
						act={() => session.upgrade('work')}
					/>
				)}
			</div>
		</>
	)
}

function Shipyard({ hud, session }: Omit<Props, 'close'>) {
	const limit = hud.owned.length
	const blocked =
		limit < 2
			? 'Prima conquista un secondo porto'
			: hud.traders >= limit
				? `Ne hai già ${hud.traders}, uno per porto. Conquistane altri per averne di più`
				: null
	return (
		<Offer
			icon="ship"
			name="Mercantile, livello 1"
			detail={
				blocked ??
				(hud.routes.some(r => r.state === 'lost')
					? `Riprende la rotta di quello affondato. Ne hai ${hud.traders} su ${limit}`
					: `Resta fermo in questo porto finché non gli dai una rotta. Ne hai ${hud.traders} su ${limit}`)
			}
			cost={TRADER_PRICE}
			gold={hud.gold}
			locked={!!blocked}
			act={session.buyTrader}
		/>
	)
}

function Warships({ hud, session }: Omit<Props, 'close'>) {
	const full = hud.fleet.length >= hud.fleetMost
	return WARSHIP_IDS.map(id => (
		<Offer
			key={id}
			icon={id}
			name={`${CATEGORIES[id].name}, livello 1`}
			detail={full ? `Hai già ${hud.fleet.length} navi da guerra, il massimo per ora` : WARSHIPS[id].use}
			cost={WARSHIPS[id].price}
			gold={hud.gold}
			locked={full}
			act={() => session.buyWarship(id)}
		/>
	))
}

function Towers({ hud, session }: Omit<Props, 'close'>) {
	const { towers, truce, levels } = hud.port!
	const level = levels.tower
	const locked = level >= hud.level
	const risk =
		truce === null
			? 'Questo porto non può essere attaccato'
			: truce
				? `Tregua: nessun attacco per ${truce} ${truce === 1 ? 'ora' : 'ore'}`
				: 'I nemici possono attaccare questo porto mentre giochi'
	const state = level ? `In piedi ${towers.standing} su ${towers.most}` : `${towers.most === 1 ? 'Una torre spara' : `${towers.most} torri sparano`} a chi attacca`
	return (
		<Offer
			icon="tower"
			name={level ? `Torri di difesa, livello ${level}` : 'Costruisci le torri di difesa'}
			detail={`${risk}. ${locked ? `Per il livello ${level + 1} serve la nave al livello ${level + 1}` : state}`}
			cost={worksCost('tower', level)}
			gold={hud.gold}
			locked={locked}
			act={() => session.upgrade('tower')}
		/>
	)
}

function Yard({ hud, session }: Omit<Props, 'close'>) {
	const { port } = hud
	if (!port) return null
	return (
		<>
			<p className="lead">
				{port.specialty.name}: {port.specialty.effect.toLowerCase()}. Tasse: {port.income} oro al minuto.
			</p>
			{port.shipyard && <Shipyard hud={hud} session={session} />}
			{port.shipyard && <Warships hud={hud} session={session} />}
			<Towers hud={hud} session={session} />
			<div className="columns">
				<Offer
					icon="repair"
					name="Riparazione"
					detail={hud.repairCost ? 'Subito. Gratis, ma lenta, restando in porto' : 'La nave è intatta'}
					cost={hud.repairCost}
					gold={hud.gold}
					locked={!hud.repairCost}
					act={session.repairNow}
				/>
				{GEAR_IDS.map(id => {
					const level = hud.gear[id]
					const locked = level >= hud.level
					const gain = Math.round((gearBonus(id, level + 1) - 1) * 100)
					return (
						<Offer
							key={id}
							icon={id}
							name={`${GEAR[id].name}${level ? ` ${level}` : ''}`}
							detail={locked ? `Serve la nave al livello ${level + 1}` : `${GEAR[id].effect} +${gain}% in tutto`}
							cost={gearCost(id, level, port)}
							gold={hud.gold}
							locked={locked}
							act={() => session.buyGear(id)}
						/>
					)
				})}
			</div>
		</>
	)
}

interface OfferProps {
	icon: IconName
	name: string
	detail: string
	cost: number
	gold: number
	locked: boolean
	act: () => void
}

const Offer = ({ icon, name, detail, cost, gold, locked, act }: OfferProps) => (
	<div className="row">
		<Icon name={icon} size={32} />
		<span className="name">
			{name}
			<small>
				{detail}
				{!locked && gold < cost && <em>. Ti mancano {cost - gold} oro</em>}
			</small>
		</span>
		<button disabled={locked || gold < cost} onClick={act} aria-label={`${name}, ${cost} oro`}>
			<Gold value={cost} />
		</button>
	</div>
)

// --- Impostazioni ---

export function SettingsPanel({ hud, session, close }: Props) {
	const { settings } = hud
	return (
		<Panel title="Impostazioni" close={close}>
			<label className="row">
				<span className="name">
					Centratura automatica
					<small>Dopo aver trascinato la vista, torna da sola sulla nave</small>
				</span>
				<input
					type="checkbox"
					checked={settings.autoCenter}
					onChange={e => session.change({ autoCenter: e.target.checked })}
				/>
			</label>
			<label className="row">
				<span className="name">
					Effetti di alta qualità
					<small>Ombre, esplosioni dettagliate e massima risoluzione. Spegnili se il gioco scatta</small>
				</span>
				<input
					type="checkbox"
					checked={settings.richEffects}
					onChange={e => session.change({ richEffects: e.target.checked })}
				/>
			</label>
			<label className="row">
				<span className="name">
					Suoni
					<small>Mare, effetti e musica. Si accendono e spengono anche dal pulsante in alto</small>
				</span>
				<input type="checkbox" checked={!settings.sound.muted} onChange={session.toggleSound} />
			</label>
			{!settings.sound.muted &&
				(['music', 'effects'] as const).map(id => (
					<label className="row" key={id}>
						<span className="name">{id === 'music' ? 'Volume della musica' : 'Volume di mare ed effetti'}</span>
						<input
							type="range"
							min={0}
							max={1}
							step={0.05}
							value={settings.sound[id]}
							onChange={e => session.change({ sound: { ...settings.sound, [id]: Number(e.target.value) } })}
						/>
					</label>
				))}
			<label className="row">
				<span className="name">
					Modalità debug
					<small>Strumenti per provare il gioco</small>
				</span>
				<input
					type="checkbox"
					checked={settings.debug}
					onChange={e => session.change({ debug: e.target.checked })}
				/>
			</label>
			<Games session={session} />
			{settings.debug && <LevelChooser level={hud.level} session={session} />}
		</Panel>
	)
}

/** Partita nuova, con una mappa mai vista, e ritorno a quella di prima. */
function Games({ session }: Pick<Props, 'session'>) {
	const [asking, setAsking] = useState(false)
	const [other] = useState(shelved)
	return (
		<>
			<div className="row">
				<span className="name">
					{asking ? 'Cominciare una partita nuova?' : 'Partita nuova'}
					<small>
						{!asking
							? 'Isole, porti, nemici e mostri in posti sempre diversi'
							: other
								? `Questa si mette da parte, ma prende il posto di quella già da parte (livello ${other.level}), che si perde`
								: 'Quella in corso si mette da parte: potrai riprenderla da qui'}
					</small>
				</span>
				{asking && <button onClick={() => setAsking(false)}>Annulla</button>}
				<button className={asking ? 'fire' : ''} onClick={() => (asking ? session.switchGame(true) : setAsking(true))}>
					{asking ? 'Comincia' : 'Nuova'}
				</button>
			</div>
			{other && !asking && (
				<div className="row">
					<span className="name">
						Partita messa da parte
						<small>
							Livello {other.level}, porti: {other.ports}. Quella in corso prende il suo posto
						</small>
					</span>
					<button onClick={() => session.switchGame(false)}>Riprendi</button>
				</div>
			)}
		</>
	)
}

const TOP_DEBUG_LEVEL = 30

function LevelChooser({ level, session }: { level: number; session: Props['session'] }) {
	const [wanted, setWanted] = useState(level)
	const move = (by: number) => setWanted(Math.max(1, Math.min(TOP_DEBUG_LEVEL, wanted + by)))
	return (
		<div className="row">
			<Icon name="star" size={32} />
			<span className="name">
				Livello {wanted}
				<small>Punti distribuiti da soli, poi li sposti gratis una volta</small>
			</span>
			<Stepper label="Abbassa il livello" disabled={wanted <= 1} act={step => move(-step)}>
				−
			</Stepper>
			<Stepper label="Alza il livello" disabled={wanted >= TOP_DEBUG_LEVEL} act={move}>
				+
			</Stepper>
			<IconButton
				icon="check"
				label="Imposta il livello"
				fire
				disabled={wanted === level}
				act={() => session.setLevel(wanted)}
			/>
		</div>
	)
}
