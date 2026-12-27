import { useState, type ReactNode } from 'react'
import {
	attackOf,
	GEAR,
	GEAR_IDS,
	gearBonus,
	SELL_SHARE,
	statsFor,
	SUPPLIES,
	SUPPLY_IDS,
} from '../sim/data'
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
	unitsOf,
	type Trade,
} from '../sim/progress'
import type { StatPoints, SupplyId } from '../sim/types'
import { Gold, HoldBar, IconButton, Stepper } from './controls'
import { Icon, type IconName } from './Icon'
import type { Hud, Session } from './session'

export type PanelName = 'ship' | 'shop' | 'settings'

interface Props {
	hud: Hud
	session: Session
	close: () => void
}

function Panel({ title, side, close, children }: { title: string; side?: ReactNode; close: () => void; children: ReactNode }) {
	return (
		<section className="panel" role="dialog" aria-label={title}>
			<header>
				<h2>{title}</h2>
				{side}
				<button className="square" onClick={close} aria-label="Chiudi">
					<Icon name="close" size={18} />
				</button>
			</header>
			<div className="body">{children}</div>
		</section>
	)
}

const decimal = (n: number) => n.toLocaleString('it', { maximumFractionDigits: 1 })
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
	const move = (stat: keyof StatPoints, by: number) => setDraft({ ...draft, [stat]: draft[stat] + by })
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
									<Icon name={icon} size={18} /> {name}
								</dt>
								<dd>{value}</dd>
							</div>
						))}
					</dl>
					<h3 className="hold-title">
						<Icon name="hold" size={18} /> Stiva <span>{hud.cargo}/{hud.hold}</span>
					</h3>
					<HoldBar supplies={hud.supplies} hold={hud.hold} />
					<ul className="cargo">
						{SUPPLY_IDS.map(id => (
							<li key={id}>
								<Icon name={id} size={18} /> {SUPPLIES[id].name}
								<span>
									{unitsOf(hud.supplies, id)} ({Math.round((unitsOf(hud.supplies, id) / hud.hold) * 100)}%)
								</span>
							</li>
						))}
						<li>
							<i className="free" /> Libera
							<span>{Math.max(0, hud.hold - hud.cargo)}</span>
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

const VOYAGES = [10, 20, 30]

export function ShopPanel({ hud, session, close }: Props) {
	const [tab, setTab] = useState<'goods' | 'yard'>('goods')
	const { port } = hud
	if (!port) return null
	return (
		<Panel
			title={port.name}
			side={
				<>
					<div className="tabs" role="tablist">
						{(['goods', 'yard'] as const).map(name => {
							const label = name === 'goods' ? 'Merci' : 'Cantiere'
							return (
								<button
									key={name}
									className="square"
									role="tab"
									aria-selected={tab === name}
									aria-label={label}
									title={label}
									onClick={() => setTab(name)}
								>
									<Icon name={name === 'goods' ? 'hold' : 'repair'} />
								</button>
							)
						})}
					</div>
					<Gold value={hud.gold} />
				</>
			}
			close={close}
		>
			{tab === 'goods' ? <Goods hud={hud} session={session} /> : <Yard hud={hud} session={session} />}
		</Panel>
	)
}

/** Si prepara lo scambio e si conferma una volta sola: cambiare una merce non tocca le altre. */
function Goods({ hud, session }: Omit<Props, 'close'>) {
	const [trade, setTrade] = useState<Trade>(NO_TRADE)
	const { port } = hud
	const player = session.game.player
	if (!port || !player) return null
	const prices = pricesAt(port)
	const cost = tradeCost(trade, port)
	const after = hud.cargo + SUPPLY_IDS.reduce((sum, id) => sum + trade[id], 0)
	const touched = SUPPLY_IDS.some(id => trade[id] !== 0)
	const set = (id: SupplyId, amount: number) => {
		const most = mostOf(id, player, trade, port)
		const least = -unitsOf(hud.supplies, id)
		setTrade({ ...trade, [id]: Math.max(least, Math.min(most, amount)) })
	}

	return (
		<>
			<div className="hold-line">
				<Icon name="hold" size={20} />
				<HoldBar supplies={hud.supplies} hold={hud.hold} trade={trade} />
				<span>
					{after}/{hud.hold}
				</span>
			</div>
			{SUPPLY_IDS.map(id => {
				const held = unitsOf(hud.supplies, id)
				const now = held + trade[id]
				const most = mostOf(id, player, trade, port)
				const name = SUPPLIES[id].name
				return (
					<div className="row goods" key={id}>
						<Icon name={id} size={26} />
						<span className="name">
							{name}
							<small className="coins">
								<Icon name="gold" size={12} /> {prices[id]}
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
			<div className="actions">
				<span className="voyages">
					<Icon name="clock" size={20} />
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
					{touched && <Gold value={cost > 0 ? `−${cost}` : `+${-cost}`} />}
				</IconButton>
			</div>
		</>
	)
}

/** Quanto c'è di una merce, quanto se ne aggiunge e fin dove si può arrivare. */
function Reach({ held, now, most, hold, supply }: { held: number; now: number; most: number; hold: number; supply: SupplyId }) {
	const share = (n: number) => `${Math.min(100, (n / hold) * 100)}%`
	return (
		<span className={`reach ${supply}`} aria-hidden="true">
			<i className="most" style={{ width: share(most) }} />
			<i className="new" style={{ width: share(now) }} />
			<i style={{ width: share(Math.min(held, now)) }} />
		</span>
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
		<Icon name={icon} size={26} />
		<span className="name">
			{name}
			<small>{detail}</small>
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
					<small>Ombre e massima risoluzione. Spegnili se il gioco scatta</small>
				</span>
				<input
					type="checkbox"
					checked={settings.richEffects}
					onChange={e => session.change({ richEffects: e.target.checked })}
				/>
			</label>
		</Panel>
	)
}
