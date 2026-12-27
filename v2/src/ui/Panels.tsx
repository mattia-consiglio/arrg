import { useState, type ReactNode } from 'react'
import { attackOf, gearBonus, GEAR, GEAR_IDS, statsFor, SUPPLIES, SUPPLY_IDS } from '../sim/data'
import { autoAssign, gearCost, maxPerStat, pricesAt, respecCost, spentPoints, STATS } from '../sim/progress'
import type { StatPoints } from '../sim/types'
import { Icon } from './Icon'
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

const Gold = ({ value }: { value: number }) => (
	<span className="coins">
		<Icon name="gold" size={16} /> {value}
	</span>
)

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
	const changed = STATS.some(s => draft[s] !== hud.points[s])
	const problem = changed ? session.game.pointsProblem(draft) : null
	const cost = session.game.movesPoints(draft) && !hud.freeRespec ? respecCost(hud.level) : 0

	return (
		<Panel title={`La tua nave · Liv ${hud.level}`} side={<Gold value={hud.gold} />} close={close}>
			<p className="lead">
				{left > 0 ? <b>{left} punti da assegnare.</b> : 'Tutti i punti sono assegnati.'}{' '}
				Mancano {hud.xpNext - hud.xp} XP al livello {hud.level + 1}.
			</p>
			{STATS.map(stat => (
				<div className="row stat" key={stat}>
					<span className="name">{STAT_NAMES[stat]}</span>
					<button
						className="square"
						aria-label={`Togli un punto a ${STAT_NAMES[stat]}`}
						disabled={draft[stat] === 0}
						onClick={() => setDraft({ ...draft, [stat]: draft[stat] - 1 })}
					>
						−
					</button>
					<span className="points">{draft[stat]}</span>
					<button
						className="square"
						aria-label={`Aggiungi un punto a ${STAT_NAMES[stat]}`}
						disabled={left === 0 || draft[stat] >= limit}
						onClick={() => setDraft({ ...draft, [stat]: draft[stat] + 1 })}
					>
						+
					</button>
					<span className="value">{values[stat]}</span>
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
				<button disabled={left === 0} onClick={() => setDraft(autoAssign(player.category, hud.level, draft))}>
					Automatico
				</button>
				<button disabled={!changed} onClick={() => setDraft(hud.points)}>
					Annulla
				</button>
				<button className="fire" disabled={!changed || !!problem} onClick={() => session.assignPoints(draft)}>
					Conferma{cost ? ` (${cost} oro)` : ''}
				</button>
			</div>
		</Panel>
	)
}

// --- Negozio ---

export function ShopPanel({ hud, session, close }: Props) {
	const { port } = hud
	if (!port) return null
	const space = hud.hold - hud.cargo
	const prices = pricesAt(port)
	const restockable = hud.restock.units > 0
	return (
		<Panel title={`Negozio · ${port.name}`} side={<Gold value={hud.gold} />} close={close}>
			<p className="lead">
				{port.specialty.name}: {port.specialty.effect.toLowerCase()}. Le tasse rendono {port.income} oro al minuto.
			</p>
			<div className="columns">
				<div>
					<h3>
						Provviste <small>stiva {hud.cargo}/{hud.hold}</small>
					</h3>
					{SUPPLY_IDS.map(id => (
						<div className="row" key={id}>
							<span className="name">
								<Icon name={id} size={18} /> {SUPPLIES[id].name}
								<small>
									{Math.ceil(hud.supplies[id])} a bordo, {prices[id]} oro l'uno
								</small>
							</span>
							<button
								disabled={space <= 0 || hud.gold < prices[id]}
								onClick={() => session.buySupply(id, 5)}
							>
								+5
							</button>
						</div>
					))}
					<button className="wide" disabled={!restockable || hud.gold === 0} onClick={session.restock}>
						{restockable ? `Rifornisci tutto (${hud.restock.cost} oro)` : 'Scorte al completo'}
					</button>
				</div>
				<div>
					<h3>Nave</h3>
					<div className="row">
						<span className="name">
							Riparazione
							<small>
								{hud.repairCost ? 'Subito, oppure gratis aspettando in porto' : 'La nave è intatta'}
							</small>
						</span>
						<button disabled={!hud.repairCost || hud.gold < hud.repairCost} onClick={session.repairNow}>
							{hud.repairCost ? `${hud.repairCost} oro` : 'Fatto'}
						</button>
					</div>
					{GEAR_IDS.map(id => {
						const level = hud.gear[id]
						const cost = gearCost(id, level, port)
						const capped = level >= hud.level
						const gain = Math.round((gearBonus(id, level + 1) - 1) * 100)
						return (
							<div className="row" key={id}>
								<span className="name">
									{GEAR[id].name} {level > 0 && `Liv ${level}`}
									<small>
										{capped
											? `Prossimo al livello ${level + 1} della nave`
											: `${GEAR[id].effect} +${gain}% in tutto`}
									</small>
								</span>
								<button disabled={capped || hud.gold < cost} onClick={() => session.buyGear(id)}>
									{cost} oro
								</button>
							</div>
						)
					})}
				</div>
			</div>
		</Panel>
	)
}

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
