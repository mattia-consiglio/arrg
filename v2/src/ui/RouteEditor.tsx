import { useState } from 'react'
import { GOODS } from '../sim/data'
import { needs, tripsOf } from '../sim/itinerary'
import { stepOf } from '../sim/production'
import type { GoodId, Port, Stop } from '../sim/types'
import { IconButton } from './controls'
import { listed } from './format'
import { Icon } from './Icon'
import { PortName } from './PortCards'
import { Odds } from './RoutePanels'
import { Select, type Option } from './Select'
import type { Hud, Session } from './session'

const lower = (id: GoodId) => GOODS[id].name.toLowerCase()

const madeFrom = (port: Port, good: GoodId) => (port.turns?.from === good ? port.turns.to : stepOf(port)!.good)

/** Il giro raccontato a frasi: cosa si porta, da dove a dove, e a cosa serve. */
function storyOf(stops: Stop[], portOf: (id: number) => Port) {
	const at = (i: number) => portOf(stops[i].portId)
	const lines = tripsOf(stops, portOf).map(({ good, from, to, fate }) => {
		const end = fate === 'sell' ? 'dove si vende' : needs(at(to), good) ? `che ne fa ${lower(madeFrom(at(to), good))}` : 'e resta in magazzino'
		return `Porta ${lower(good)} da ${at(from).name} a ${at(to).name}, ${end}.`
	})
	const chests = stops.filter((s, i) => s.collect && i > 0).map(s => portOf(s.portId).name)
	if (chests.length)
		lines.push(`Ritira l'oro dalle casse di ${chests.length > 3 ? `${chests.length} porti` : listed(chests)} e lo porta a ${at(0).name}.`)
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
			{!lines.length && <li className="bad">Questo giro non porta niente: scegli cosa caricare.</li>}
		</ul>
	)
}

const RULES: Option<Stop['deliver']>[] = [
	{ value: 'auto', label: 'Decide da solo' },
	{ value: 'sell', label: 'Vende tutto' },
	{ value: 'store', label: 'Deposita tutto' },
	{ value: 'keep', label: 'Non scarica' },
]

interface EditorProps {
	route: Hud['routes'][number]
	hud: Hud
	session: Session
}

/** Accanto alla mappa mentre si sceglie una rotta: una scheda per ogni tappa. */
export function RouteEditor({ route, hud, session }: EditorProps) {
	const { stops } = route
	const { ports } = session.game.world
	const change = (next: Stop[]) => session.setStops(route.id, next)
	const patch = (i: number, next: Partial<Stop>) => change(stops.map((s, k) => (k === i ? { ...s, ...next } : s)))
	/** Cambiando l'ordine i punti intermedi non valgono più. */
	const reorder = (next: Stop[]) => change(next.map(s => ({ ...s, via: [] })))
	const trips = tripsOf(stops, id => ports.find(p => p.id === id)!)
	const spare = hud.ports.filter(p => stops.every(s => s.portId !== p.id))
	const ready = stops.length > 1
	const collecting = stops.some((s, i) => s.collect && i > 0)
	const [open, setOpen] = useState<number | null>(null)
	return (
		<section className="panel editor" role="dialog" aria-label="Rotta del mercantile">
			<header>
				<h2>Rotta del mercantile</h2>
				<IconButton icon="check" label="Rotta pronta" fire act={() => session.editRoute(null)}>
					Fatto
				</IconButton>
			</header>
			<div className="body">
				{ready ? (
					<>
						<Summary stops={stops} session={session} />
						<div className="row odds">
							<Odds route={route} />
						</div>
					</>
				) : (
					<p className="lead">
						Il mercantile aspetta a {hud.ports.find(p => p.id === stops[0].portId)?.name}. Tocca sulla mappa il porto dove mandarlo.
					</p>
				)}
				<ol className="cards">
					{stops.map((stop, i) => {
						const port = hud.ports.find(p => p.id === stop.portId)
						if (!port) return null
						const arriving = trips.filter(t => t.to === i)
						const here = ports.find(p => p.id === stop.portId)!
						return (
							<li key={stop.portId}>
								<div className="row">
									<PortName port={port} place={i + 1} />
									{ready && <IconButton icon="close" label={`Togli ${port.name} dalla rotta`} act={() => reorder(stops.filter((_, k) => k !== i))} />}
								</div>
								{ready && (
									<>
										<div className="duty">
											<span>Lascia</span>
											<p>
												{arriving.map(({ good, fate }) => (
													<span key={good}>
														<Icon name={good} size={22} /> {lower(good)}:{' '}
														{fate === 'sell' ? 'la vende' : needs(here, good) ? `per fare ${lower(madeFrom(here, good))}` : 'in magazzino'}
													</span>
												))}
												{!i && collecting && (
													<span>
														<Icon name="gold" size={22} /> l'oro raccolto
													</span>
												)}
												{!arriving.length && !(!i && collecting) && 'niente'}
											</p>
										</div>
										<div className="duty">
											<span>Carica</span>
											<p>
												{stop.load && (
													<span>
														<Icon name={stop.load} size={22} /> {lower(stop.load)}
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
									</>
								)}
								{ready && open === i && (
									<div className="choices">
										<label>
											Cosa carica
											<Select label="Merce da caricare" value={stop.load ?? ''} options={loadsFor(port, session.goods)} change={id => patch(i, { load: id || null })} />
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
				{spare.length > 0 && (
					<p className="lead">Tocca un tuo porto sulla mappa per aggiungere una tappa, oppure sceglilo qui:</p>
				)}
				{spare.length > 0 && (
					<Select
						label="Aggiungi una tappa"
						value={0}
						options={[{ value: 0, label: 'Aggiungi una tappa' }, ...spare.map(p => ({ value: p.id, label: `${p.name}, ${p.specialty.name.toLowerCase()}` }))]}
						change={id => session.addStop(route.id, id)}
					/>
				)}
				{hud.ports.length > 1 && (
					<div className="row">
						<span className="name">
							Raccolta dell'oro
							<small>Un giro di tutti i tuoi porti che porta le casse a {hud.ports.find(p => p.id === stops[0].portId)?.name}. Con l'oro a bordo attira più nemici</small>
						</span>
						<IconButton icon="gold" label="Imposta il giro che raccoglie l'oro" act={() => session.collectGold(route.id)}>
							Imposta
						</IconButton>
					</div>
				)}
				{ready && <p className="lead">Sulla mappa trascina un + per deviare il percorso, tocca un punto per toglierlo.</p>}
			</div>
		</section>
	)
}

/** Prima ciò che il porto fa, poi tutto il resto. */
function loadsFor(port: Hud['ports'][number], goods: GoodId[]): Option<GoodId | ''>[] {
	const own = [port.step?.good, port.output?.good].filter(id => !!id) as GoodId[]
	const option = (id: GoodId) => ({ value: id, label: `${GOODS[id].name}${own.includes(id) ? ', fatto qui' : ''}`, icon: id })
	return [...own.map(option), { value: '', label: 'Niente' }, ...goods.filter(id => !own.includes(id)).map(option)]
}
