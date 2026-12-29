import { useEffect, useRef, useState, type ReactNode } from 'react'
import {
	CATEGORIES,
	WARSHIP_IDS,
	WARSHIPS,
	attackOf,
	ENDLESS_HOLD,
	ABILITIES,
	ABILITY_IDS,
	GEAR,
	GEAR_IDS,
	GOOD_IDS,
	gearBonus,
	statsFor,
	GOODS,
	SUPPLY_IDS,
	underLoad,
} from '../sim/data'
import { missingFor, QUALITIES, qualityAt, stockUsed, type Output } from '../sim/production'
import {
	autoAssign,
	canTrade,
	maxPerStat,
	mostOf,
	NO_TRADE,
	pricesAt,
	provisionsFor,
	respecCost,
	spentPoints,
	STATS,
	tradeCost,
	sellPrice,
	buysHere,
	sellsHere,
	tradeSize,
	unitsOf,
	type Trade,
} from '../sim/progress'
import type { Bill } from '../sim/game'
import type { StatPoints, GoodId, WorksId } from '../sim/types'
import { Gold, HoldBar, IconButton, Stepper } from './controls'
import { capacity, decimal, listed } from './format'
import { Icon, type IconName } from './Icon'
import { Select } from './Select'
import type { SyncResult } from './cloud'
import { presetOf, PRESETS, type Quality } from '../render/quality'
import { openSave, shelved, type FoundSave } from './save'
import type { Hud, Session } from './session'

export type PanelName = 'ship' | 'shop' | 'routes' | 'settings' | 'harbours'

export interface Props {
	hud: Hud
	session: Session
	close: () => void
}

interface PanelProps {
	title: ReactNode
	/** Il titolo a parole, se non è solo testo. */
	name?: string
	side?: ReactNode
	wide?: boolean
	close: () => void
	children: ReactNode
}

export function Panel({ title, name, side, wide, close, children }: PanelProps) {
	return (
		<section className={wide ? 'panel roomy' : 'panel'} role="dialog" aria-label={name ?? String(title)}>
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

	const slowed = Math.round((1 - underLoad(hud.loaded / hud.hold)) * 100)
	const facts: [IconName, string, string | number][] = [
		['life', 'Vita', `${hud.hp}/${hud.maxHp}`],
		['attack', `Attacco, ${stats.cannons} cannoni per lato`, hud.attack],
		['sails', 'Velocità', slowed ? `${decimal(hud.speed)} (carico −${slowed}%)` : decimal(hud.speed)],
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
						<Icon name="hold" size={22} /> Stiva <span>{hud.loaded}/{capacity(hud.hold)}</span>
					</h3>
					<HoldBar cargo={hud.cargo} hold={hud.hold} />
					<ul className="cargo">
						{GOOD_IDS.filter(id => SUPPLY_IDS.includes(id) || hud.cargo[id] > 0).map(id => (
							<li key={id}>
								<Icon name={id} size={22} /> {GOODS[id].name}
								<span>
									{unitsOf(hud.cargo, id)}
									{hud.hold < ENDLESS_HOLD && ` (${Math.round(((unitsOf(hud.cargo, id) * GOODS[id].size) / hud.hold) * 100)}%)`}
								</span>
							</li>
						))}
						<li>
							<i className="free" /> Libera
							<span>{hud.hold < ENDLESS_HOLD ? Math.max(0, hud.hold - hud.loaded) : capacity(hud.hold)}</span>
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
const VOYAGES = [10, 20, 30]

/** Si prepara lo scambio e si conferma una volta sola: cambiare una merce non tocca le altre. */
export function Market({ hud, session }: Omit<Props, 'close'>) {
	const [trade, setTrade] = useState<Trade>(NO_TRADE)
	const { port } = hud
	const player = session.game.player
	if (!port || !player) return null
	const prices = pricesAt(port)
	const cost = tradeCost(trade, port)
	const after = hud.loaded + tradeSize(trade)
	const unwanted = GOOD_IDS.filter(id => hud.cargo[id] >= 1 && !buysHere(port, id))
	const cargoOnly = GOOD_IDS.filter(id => hud.cargo[id] > 0 && !SUPPLY_IDS.includes(id) && buysHere(port, id))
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
					{after}/{capacity(hud.hold)}
				</span>
			</div>
			<p className="lead">Con + compri, con − vendi quello che hai a bordo. Poi conferma.</p>
			{unwanted.length > 0 && (
				<p className="lead">
					Questo porto non compra:{' '}
					{unwanted
						.map(id => {
							const ports = session.game.world.ports.filter(p => p.owner === 'player' && p.buys.includes(id)).map(p => p.name)
							return `${lower(id)} (${ports.length ? `vendila a ${listed(ports)}` : 'nessun tuo porto la vuole ancora'})`
						})
						.join(', ')}
					. Puoi lasciarla nel magazzino.
				</p>
			)}
			{GOOD_IDS.filter(id => sellsHere(port, id) || (hud.cargo[id] > 0 && buysHere(port, id))).map(id => {
				const held = unitsOf(hud.cargo, id)
				const now = held + trade[id]
				const most = mostOf(id, player, trade, port)
				const { name, size } = GOODS[id]
				const quality = qualityName(port.quality[id])
				return (
					<div className="row goods" key={id}>
						<Icon name={id} size={32} />
						<span className="name">
							{name}
							<small className="coins">
								<Icon name="gold" size={16} /> {sellsHere(port, id) && prices[id]}
								<span className="sells">
									vendi a {decimal(sellPrice(id, port))}
									{quality && `, qualità ${quality}`}
									{size > 1 && `, occupa ${size}`}
								</span>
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
						<button className="max" disabled={now === 0} onClick={() => set(id, -held)} aria-label={`Vendi tutto: ${name}`}>
							Vendi tutto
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
				{cargoOnly.length > 0 && (
					<button onClick={() => setTrade({ ...trade, ...Object.fromEntries(cargoOnly.map(id => [id, -unitsOf(hud.cargo, id)])) })}>Vendi tutto il carico</button>
				)}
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
function Reach({ held, now, most, hold: room, supply }: { held: number; now: number; most: number; hold: number; supply: GoodId }) {
	const hold = room < ENDLESS_HOLD ? room : Math.max(1, most)
	const share = (n: number) => `${Math.min(100, (n / hold) * 100)}%`
	return (
		<span className={`reach ${supply}`} aria-hidden="true">
			<i className="most" style={{ width: share(most) }} />
			<i className="new" style={{ width: share(now) }} />
			<i style={{ width: share(Math.min(held, now)) }} />
		</span>
	)
}

const lower = (id: GoodId) => GOODS[id].name.toLowerCase()
/** Nulla se la merce è comune. */
const qualityName = (value = 1) => (value > 1 ? QUALITIES[Math.round((value - 1) / 0.25)] : null)
const recipe = ({ from, good }: Output) => `${from.map(([id, n]) => `${n} ${lower(id)}`).join(' + ')} per 1 ${lower(good)}`

/** Cosa fa una lavorazione, a parole, e perché eventualmente è ferma. */
function works(port: Port, output: Output | null) {
	if (!output) return 'Questo porto non produce merci, ma può conservarle.'
	const missing = missingFor(port, output)
	const state = missing ? `ferma, manca ${lower(missing)}` : `${decimal(output.perMinute)} al minuto${port.night ? ', a metà ritmo perché è notte' : ''}`
	if (output.from.length) return `${GOODS[output.good].name}: ${state} (${recipe(output)}).`
	const full = stockUsed(port) >= port.storeSize - 0.01
	return `${GOODS[output.good].name}: ${full ? 'produzione ferma, il magazzino è pieno' : state}.`
}

/** Il conto del prossimo livello di una struttura del porto in cui si è. */
const billFor = (session: Session, id: WorksId) => session.game.worksQuote(id, session.game.port!)

/** Il passaggio successivo della filiera: si costruisce, si migliora e si regola quanto lavora. */
function NextStep({ hud, session }: Omit<Props, 'close'>) {
	const port = hud.port!
	const { step } = port
	if (!step) return null
	const { built, output, next, share } = step
	const needed = built ? 0 : (GOODS[output.good].level ?? 1)
	const locked = hud.level < needed
	return (
		<>
			<Offer
				icon={output.good}
				name={built ? `${GOODS[output.good].name}, livello ${port.levels.step}` : `Lavorazione: ${lower(output.good)}`}
				detail={
					locked
						? `Si sblocca quando la tua nave arriva al livello ${needed}. Ora è al ${hud.level}`
						: built
							? `${share ? `Da ${decimal(output.perMinute / share)} a` : 'Fino a'} ${decimal(next)} al minuto`
							: `Sbloccata: puoi costruirla. ${decimal(next)} al minuto, ${recipe(output)}`
				}
				verb={built ? undefined : 'Costruisci'}
				bill={billFor(session, 'step')}
				gold={hud.gold}
				locked={locked}
				afford={session.afford}
				act={() => session.upgrade('step')}
			/>
			{built && (
				<div className="row">
					<span className="name">
						Quanta lavorarne qui
						<small>Quello che non lavori resta da spedire</small>
					</span>
					<Select
						label="Quanto lavora"
						value={share}
						options={[
							{ value: 0, label: 'Niente' },
							{ value: 0.5, label: 'Metà' },
							{ value: 1, label: 'Al massimo' },
						]}
						change={session.setShare}
					/>
				</div>
			)}
		</>
	)
}

/** Ogni merce del porto ha il suo livello, e sale per conto suo. In fondo il magazzino, che serve a tutte. */
export function Improvements({ hud, session }: Omit<Props, 'close'>) {
	const { port } = hud
	if (!port) return null
	const { output, next } = port
	return (
		<>
			{output && (
				<Offer
					icon={output.good}
					name={`${GOODS[output.good].name}, livello ${port.levels.work}`}
					detail={`Da ${decimal(output.perMinute)} a ${decimal(next.perMinute)} al minuto${qualityAt(port.levels.work + 1) > qualityAt(port.levels.work) ? `, qualità ${QUALITIES[qualityAt(port.levels.work + 1)]}` : ''}`}
					bill={billFor(session, 'work')}
					gold={hud.gold}
					locked={false}
					afford={session.afford}
					act={() => session.upgrade('work')}
				/>
			)}
			<NextStep hud={hud} session={session} />
			<Offer
				icon="store"
				name={`Magazzino, livello ${port.levels.store}`}
				detail={`Spazio da ${port.storeSize} a ${next.storeSize}`}
				bill={billFor(session, 'store')}
				gold={hud.gold}
				locked={false}
				afford={session.afford}
				act={() => session.upgrade('store')}
			/>
		</>
	)
}

/** La merce del porto è già del giocatore: si carica e si scarica gratis, senza conferma. */
export function Store({ hud, session }: Omit<Props, 'close'>) {
	const { port } = hud
	if (!port) return null
	const { output, step, stock } = port
	const used = stockUsed(port)
	const making = [output, step?.built ? step.output : null].flatMap(o => (o ? [o.good, ...o.from.map(([id]) => id)] : []))
	const shown = GOOD_IDS.filter(
		id => stock[id] >= 1 || hud.cargo[id] > 0 || making.includes(id),
	)
	const aboardFull = hud.loaded >= hud.hold
	const storeFull = used >= port.storeSize - 0.01
	return (
		<>
			<p className="lead">
				{works(port, output)} {step?.built && works(port, step.output)}
			</p>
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
							{hud.loaded} di {capacity(hud.hold)}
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
							<small>
								{name}
								{qualityName(port.quality[id]) && `, qualità ${qualityName(port.quality[id])}`}
							</small>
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
		</>
	)
}

function Shipyard({ hud, session }: Omit<Props, 'close'>) {
	const limit = hud.owned.length
	const quote = session.game.quote('trader')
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
					: `${hud.traders ? '' : 'Il primo si può comprare anche solo con l\'oro. '}Resta fermo in questo porto finché non gli dai una rotta. Ne hai ${hud.traders} su ${limit}`)
			}
			verb="Costruisci"
			bill={quote}
			gold={hud.gold}
			locked={!!blocked}
			afford={session.afford}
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
			verb="Costruisci"
			bill={session.game.quote(id)}
			gold={hud.gold}
			locked={full}
			afford={session.afford}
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
			name={level ? `Torri di difesa, livello ${level}` : 'Torri di difesa'}
			verb={level ? undefined : 'Costruisci'}
			detail={`${risk}. ${locked ? `Per il livello ${level + 1} serve la nave al livello ${level + 1}` : state}`}
			bill={billFor(session, 'tower')}
			gold={hud.gold}
			locked={locked}
			afford={session.afford}
			act={() => session.upgrade('tower')}
		/>
	)
}

export function Yard({ hud, session }: Omit<Props, 'close'>) {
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
					verb="Ripara"
					bill={{ cost: hud.repairCost, materials: [], ready: true }}
					gold={hud.gold}
					locked={!hud.repairCost}
					afford={session.afford}
					act={session.repairNow}
				/>
				{GEAR_IDS.map(id => {
					const level = hud.gear[id]
					const quote = session.game.quote(id, level)
					const gain = Math.round((gearBonus(id, level + 1) - 1) * 100)
					return (
						<Offer
							key={id}
							icon={id}
							name={`${GEAR[id].name}${level ? ` ${level}` : ''}`}
							detail={level >= hud.level ? `Serve la nave al livello ${level + 1}` : `${GEAR[id].effect} +${gain}% in tutto`}
							bill={quote}
							gold={hud.gold}
							locked={level >= hud.level}
							afford={session.afford}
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
	/** Cosa dice il pulsante. */
	verb?: string
	bill: Bill
	gold: number
	locked: boolean
	/** Con ciò che serve costruisce, altrimenti mostra cosa manca. */
	afford: Session['afford']
	act: () => void
}

/** Un prezzo, una riga per ogni cosa che serve: in cima ciò che manca. */
export function Costs({ bill: { cost, materials }, gold }: { bill: Bill; gold: number }) {
	const lines: { id: 'gold' | GoodId; name: string; need: number; have: number }[] = [
		...materials.map(({ good, need, have }) => ({ id: good, name: GOODS[good].name, need, have })),
		...(cost ? [{ id: 'gold' as const, name: 'Oro', need: cost, have: gold }] : []),
	]
	const lacks = ({ have, need }: (typeof lines)[number]) => have < need
	return (
		<ul className="costs" aria-label="Cosa serve">
			{[...lines.filter(lacks), ...lines.filter(l => !lacks(l))].map(line => (
				<li key={line.id} className={lacks(line) ? 'short' : 'got'}>
					<Icon name={line.id} size={22} /> {line.name}
					<b>{lacks(line) ? `${line.have} di ${line.need}` : line.need}</b>
				</li>
			))}
		</ul>
	)
}

const Offer = ({ icon, name, detail, verb = 'Migliora', bill, gold, locked, afford, act }: OfferProps) => (
	<div className="row offer">
		<Icon name={icon} size={32} />
		<span className="name">
			{name}
			<small>{detail}</small>
		</span>
		<Costs bill={bill} gold={gold} />
		<button disabled={locked} onClick={() => afford(bill, act)} aria-label={`${verb}: ${name}`}>
			{verb}
		</button>
	</div>
)

// --- Impostazioni ---

/** Le voci della grafica, da quella che pesa di più. */
const KNOBS: { key: keyof Quality; name: string; help: string; choices: [string, Quality[keyof Quality]][] }[] = [
	{ key: 'detail', name: 'Dettagli in lontananza', help: 'Quanto restano precisi alberi, case, persone e navi quando sono piccoli o ai bordi dello schermo', choices: [['Pochi', 0], ['Normali', 1], ['Tutti', 2]] },
	{ key: 'shadows', name: 'Ombre del sole', help: 'Spente, ne resta una leggera sotto ai piedi', choices: [['Spente', 0], ['Semplici', 1], ['Precise', 2]] },
	{ key: 'lampShadows', name: 'Ombre delle lampade', help: 'Di notte persone, case e alberi fermano la luce di ogni lampada', choices: [['Spente', false], ['Accese', true]] },
	{ key: 'sea', name: 'Mare', help: 'Ricco: creste di schiuma e riflessi del sole. Semplice: senza onde lunghe dietro le navi e spruzzi sugli scogli', choices: [['Semplice', 0], ['Normale', 1], ['Ricco', 2]] },
	{ key: 'sharp', name: 'Nitidezza', help: 'Quanti punti si disegnano. Bassa aiuta molto i telefoni lenti', choices: [['Bassa', false], ['Alta', true]] },
	{ key: 'smoothing', name: 'Bordi morbidi', help: "Leviga ombre e scalette. Spenti, l'immagine cambia del tutto al prossimo avvio", choices: [['Spenti', 0], ['Normali', 1], ['Massimi', 2]] },
	{ key: 'richEffects', name: 'Fumo ed esplosioni', help: 'Schegge, scintille e sbuffi in battaglia', choices: [['Pochi', false], ['Tanti', true]] },
	{ key: 'cubeFog', name: 'Nebbia a strati', help: 'Nuvole con spessore sul mare mai visto', choices: [['Spenta', false], ['Accesa', true]] },
]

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
			<div className="row knob">
				<span className="name">
					Grafica
					<small>{presetOf(settings) ? 'Scelte pronte, dalla più veloce alla più ricca' : 'Su misura: tocca una scelta pronta per tornare indietro'}</small>
				</span>
				<span className="choices">
					{PRESETS.map(({ name, set }) => (
						<button key={name} aria-pressed={presetOf(settings) === name} onClick={() => session.change(set)}>
							{name}
						</button>
					))}
				</span>
			</div>
			<details className="tuning">
				<summary>Regola la grafica voce per voce</summary>
				{KNOBS.map(({ key, name, help, choices }) => (
					<div className="row knob" key={key}>
						<span className="name">
							{name}
							<small>{help}</small>
						</span>
						<span className="choices">
							{choices.map(([label, value]) => (
								<button key={label} aria-label={`${name}: ${label}`} aria-pressed={settings[key] === value} onClick={() => session.change({ [key]: value })}>
									{label}
								</button>
							))}
						</span>
					</div>
				))}
			</details>
			<label className="row">
				<span className="name">
					Danni in numeri
					<small>A ogni colpo: in oro quelli che fai, in rosso quelli che ricevi</small>
				</span>
				<input type="checkbox" checked={settings.damageNumbers} onChange={e => session.change({ damageNumbers: e.target.checked })} />
			</label>
			{(['music', 'effects'] as const).map(id => {
				const { sound } = settings
				const on = !sound.muted && !(id === 'music' ? sound.noMusic : sound.noEffects)
				const name = id === 'music' ? 'Musica' : 'Effetti sonori'
				return (
					<div className="row track" key={id}>
						<span className="name">
							{name}
							<small>{id === 'music' ? 'Temi di navigazione e di battaglia' : 'Mare, cannoni, monete e tocchi sui pulsanti'}</small>
						</span>
						<input
							type="range"
							aria-label={`Volume: ${name}`}
							disabled={!on}
							min={0.05}
							max={1}
							step={0.05}
							value={sound[id]}
							style={{ '--fill': `${sound[id] * 100}%` } as React.CSSProperties}
							onChange={e => session.change({ sound: { ...sound, [id]: Number(e.target.value) } })}
						/>
						<IconButton icon={on ? 'sound' : 'mute'} label={`${on ? 'Spegni' : 'Accendi'}: ${name}`} act={() => session.toggleTrack(id)} />
					</div>
				)
			})}
			<label className="row">
				<span className="name">
					Modalità debug
					<small>Un pulsante in più a destra apre gli strumenti per provare il gioco</small>
				</span>
				<input
					type="checkbox"
					checked={settings.debug}
					onChange={e => session.change({ debug: e.target.checked })}
				/>
			</label>
			<Games session={session} />
			<GameFile session={session} />
			<CloudCopy session={session} />
		</Panel>
	)
}

const canShare = (file: File) => !!navigator.canShare?.({ files: [file] })

/** La partita in un file, per continuarla su un altro dispositivo. */
function GameFile({ session }: Pick<Props, 'session'>) {
	const [found, setFound] = useState<FoundSave | string | null>(null)
	const [sharing] = useState(() => canShare(new File(['{}'], 'arrg.json', { type: 'application/json' })))
	const picker = useRef<HTMLInputElement>(null)
	const download = () => {
		const file = session.gameFile()
		const link = document.createElement('a')
		link.href = URL.createObjectURL(file)
		link.download = file.name
		link.click()
		window.setTimeout(() => URL.revokeObjectURL(link.href), 10_000)
	}
	const pick = async (e: React.ChangeEvent<HTMLInputElement>) => {
		const file = e.target.files?.[0]
		e.target.value = ''
		if (file) setFound(openSave(await file.text()))
	}
	return (
		<>
			<div className="row">
				<span className="name">
					Partita su file
					<small>Salvala qui e aprila su un altro dispositivo. Dopo, i due vanno avanti separati</small>
				</span>
				{/* Chi chiude la finestra di condivisione senza scegliere non ha sbagliato nulla. */}
				{sharing && <button onClick={() => navigator.share({ files: [session.gameFile()] }).catch(() => {})}>Condividi</button>}
				<button onClick={download}>Salva file</button>
				<button onClick={() => picker.current?.click()}>Apri file</button>
				<input ref={picker} type="file" accept=".json,application/json" hidden onChange={pick} aria-label="File della partita" />
			</div>
			{typeof found === 'string' && <p className="warning" role="alert">{found}</p>}
			{found && typeof found !== 'string' && (
				<div className="row">
					<span className="name">
						Aprire la partita di livello {found.level}?
						<small>
							Porti: {found.ports}, salvata il {new Date(found.at).toLocaleString('it-IT', { dateStyle: 'short', timeStyle: 'short' })}. Quella in corso si
							mette da parte, al posto di un'eventuale altra già da parte
						</small>
					</span>
					<button onClick={() => setFound(null)}>Annulla</button>
					<button className="fire" onClick={() => session.openGame(found)}>
						Apri
					</button>
				</div>
			)}
		</>
	)
}

/** La partita su Google Drive, per ritrovarla su ogni dispositivo. */
function CloudCopy({ session }: Pick<Props, 'session'>) {
	const [state, setState] = useState<SyncResult | 'working' | null>(null)
	useEffect(() => {
		session.cloud.prepare().catch(() => {})
	}, [session])
	const sync = async (force = false) => {
		setState('working')
		setState(await session.syncCloud(force))
	}
	const result = state === 'working' ? null : state
	return (
		<>
			<div className="row">
				<span className="name">
					Google Drive
					<small>
						{result?.type === 'saved'
							? 'Copia aggiornata. Finché giochi si rinnova da sola ogni due minuti, per circa un\'ora'
							: 'Tiene la partita nel tuo Drive, in una cartella che vede solo il gioco'}
					</small>
				</span>
				<button disabled={state === 'working'} onClick={() => sync()}>
					{state === 'working' ? 'Un momento' : session.cloud.connected ? 'Aggiorna' : 'Sincronizza'}
				</button>
			</div>
			{result?.type === 'failed' && <p className="warning" role="alert">{result.why}</p>}
			{result?.type === 'clash' && (
				<div className="row">
					<span className="name">
						Su Drive c'è una partita di un altro dispositivo
						<small>
							Livello {result.found.level}, porti: {result.found.ports}, salvata il{' '}
							{new Date(result.found.at).toLocaleString('it-IT', { dateStyle: 'short', timeStyle: 'short' })}. Se la prendi, quella di qui si mette da
							parte
						</small>
					</span>
					<button onClick={() => sync(true)}>Tieni questa</button>
					<button className="fire" onClick={() => session.takeCloud(result.found, result.mark)}>
						Prendi quella
					</button>
				</div>
			)}
		</>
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
