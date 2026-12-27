import { useEffect, useState } from 'react'
import { CATEGORIES, WARSHIP_IDS, type WarshipId } from '../sim/data'
import { cargoWorth, refitCost, shipWorth } from '../sim/progress'
import { Gold, IconButton } from './controls'
import { Select } from './Select'
import type { Session } from './session'

type Kind = 'cargo' | WarshipId
const KINDS: Kind[] = ['cargo', ...WARSHIP_IDS]
const nameOf = (kind: Kind) => (kind === 'cargo' ? 'Mercantile' : CATEGORIES[kind].name)
const PROBLEMS = {
	busy: 'La nave sta combattendo: aspetta che sia al sicuro',
	full: 'Hai già il massimo di navi di quel tipo',
	gold: 'Non hai abbastanza oro',
}

/** Vendere una nave o cambiarle tipo. Si conferma con un secondo tocco, perché non si torna indietro gratis. */
export function ShipDeals({ shipId, session }: { shipId: number; session: Session }) {
	const [plan, setPlan] = useState<'sell' | Kind | null>(null)
	// Senza conferma si lascia perdere da soli.
	useEffect(() => {
		if (!plan) return
		const timer = window.setTimeout(() => setPlan(null), 8000)
		return () => window.clearTimeout(timer)
	}, [plan])
	const ship = session.game.ship(shipId)
	if (!ship) return null
	const kind = ship.category as Kind
	const aboard = ship.gold + cargoWorth(ship.cargo)
	const problem = plan && plan !== 'sell' ? session.game.refitProblem(shipId, plan) : null
	const route = kind === 'cargo' && session.game.world.routes.some(r => r.shipId === shipId && r.stops.length > 1)
	const trader = session.game.world.routes.find(r => r.shipId === shipId)
	const moored = session.game.mooredAt(ship)
	const worth = <Gold value={`+${shipWorth(kind, ship.level) + aboard}`} />
	if (trader?.selling)
		return (
			<div className="row deals">
				<span className="name">
					In vendita
					<small>Appena attracca ricevi l'oro</small>
				</span>
				{worth}
				<button onClick={() => session.retire(trader.id)}>Non venderla più</button>
			</div>
		)
	const act = () => {
		if (plan === 'sell') session.sellShip(shipId)
		else if (plan) session.refit(shipId, plan)
		setPlan(null)
	}
	return (
		<div className="row deals">
			{plan ? (
				<>
					<span className="name">
						{plan === 'sell' ? 'Vendere questa nave?' : `Trasformarla in ${nameOf(plan).toLowerCase()}?`}
						<small className={problem ? 'bad' : ''}>
							{problem
								? PROBLEMS[problem]
								: [plan === 'sell' && !moored && 'Prima va nel porto più vicino: si vende appena attracca', plan === 'sell' && `Prezzo d'acquisto più metà dei miglioramenti`, plan !== 'sell' && `Resta al livello ${ship.level}`, route && 'La sua rotta si cancella', aboard > 0 && `Il carico ti rende ${aboard} oro`].filter(Boolean).join('. ')}
						</small>
					</span>
					<button className="fire with-icon" disabled={!!problem} onClick={act}>
						Conferma <Gold value={plan === 'sell' ? `+${shipWorth(kind, ship.level) + aboard}` : `−${refitCost(plan, ship.level)}`} />
					</button>
					<button onClick={() => setPlan(null)}>Annulla</button>
				</>
			) : (
				<>
					<Select
						label="Cambia tipo di nave"
						value={kind}
						options={KINDS.map(id => ({ value: id, label: id === kind ? `Tipo: ${nameOf(id).toLowerCase()}` : `Trasforma in ${nameOf(id).toLowerCase()}, ${refitCost(id, ship.level)} oro` }))}
						change={next => next !== kind && setPlan(next)}
					/>
					{route && (
						<IconButton icon="close" label="Togli il mercantile da questa rotta: aspetterà ordini in porto" act={() => session.retire(trader!.id)}>
							Togli dalla rotta
						</IconButton>
					)}
					<button className="with-icon" disabled={!trader && !moored} onClick={() => setPlan('sell')}>
						Vendi {worth}
					</button>
					{!trader && !moored && <small>Si vende in un tuo porto: mandala a difenderne uno</small>}
				</>
			)}
		</div>
	)
}
