import { useState } from 'react'
import { GOODS } from '../sim/data'
import { CHAINS } from '../sim/finder'
import { madeWith, makesHere, tripsOf } from '../sim/itinerary'
import { outputOf, stepOf } from '../sim/production'
import type { GoodId, Port } from '../sim/types'
import { IconButton } from './controls'
import { decimal } from './format'
import { GoodSheet } from './GoodSheet'
import { Icon } from './Icon'
import type { Props } from './Panels'
import { NightNote } from './PortPage'
import type { Session } from './session'

type LinkState = 'on' | 'todo' | 'off'

/** Come una merce arriva a chi la lavora: sul posto, con una nave, o ancora no. */
function linkOf(from: GoodId, to: GoodId, own: Port[], session: Session): { state: LinkState; text: string } {
	const { routes, ports } = session.game.world
	const workers = own.filter(p => madeWith(p, from) === to)
	const local = workers.filter(p => makesHere(p).includes(from)).length
	const ships = routes.filter(r =>
		tripsOf(r.stops, id => ports.find(p => p.id === id)!).some(t => t.good === from && workers.some(w => w.id === r.stops[t.to].portId)),
	).length
	if (local || ships) return { state: 'on', text: [local && 'sul posto', ships && (ships === 1 ? '1 nave' : `${ships} navi`)].filter(Boolean).join(', ') }
	if (workers.length && own.some(p => makesHere(p).includes(from))) return { state: 'todo', text: 'manca la rotta' }
	return { state: 'off', text: '' }
}

function nodeOf(good: GoodId, own: Port[], session: Session) {
	const rate = own
		.flatMap(p => [outputOf(p), stepOf(p)])
		.reduce((sum, o) => sum + (o?.good === good ? o.perMinute : 0), 0)
	const stock = own.reduce((sum, p) => sum + Math.floor(p.stock[good]), 0)
	const makers = session.dealers(good).filter(d => d.makes)
	const at = own.filter(p => makesHere(p).includes(good)).map(p => p.name)
	const where = at.length > 1 ? `in ${at.length} porti` : at.length ? `a ${at[0]}` : ''
	const text = rate
		? `${decimal(rate)} al minuto`
		: makers.some(d => d.port.owner === 'player')
			? 'da costruire'
			: own.some(p => p.crafts.some(c => c.to === good))
				? 'un tuo porto può imparare a farla'
				: makers.length
					? 'in mano nemica'
					: 'da scoprire'
	return { rate, stock, text, where }
}

/** Le filiere, dalla materia prima al prodotto finito: cosa funziona e dove manca un passaggio. */
export function FlowTab({ hud, session, close, first, openPort }: Props & { first: GoodId | null; openPort: (portId: number) => void }) {
	const [good, setGood] = useState<GoodId | null>(first)
	const own = session.game.world.ports.filter(p => p.owner === 'player')
	const chains = CHAINS.filter(chain => session.goods.includes(chain[0]))
	return (
		<>
			<p className="lead">
				Ogni riga va dalla materia prima al prodotto finito, che vale di più. Tocca una merce per sapere chi la produce, chi la lavora e chi la compra.
			</p>
			{own.some(p => p.pace < 1) && <NightNote />}
			{good && (
				<article className="route sheet">
					<div className="actions">
						<IconButton icon="map" label={`Cerca ${GOODS[good].name.toLowerCase()} sulla mappa`} act={() => {
							session.openSearch({ kind: 'goods', good, level: null })
							close()
						}}>
							Sulla mappa
						</IconButton>
						<IconButton icon="close" label="Chiudi la scheda della merce" act={() => setGood(null)} />
					</div>
					<GoodSheet good={good} session={session} leave={close} openPort={openPort} />
				</article>
			)}
			<div className="flow">
				{chains.map(chain => (
					<div className="chain" key={chain.join()}>
						{chain.map((id, i) => {
							const { rate, stock, text, where } = nodeOf(id, own, session)
							const link = i > 0 && linkOf(chain[i - 1], id, own, session)
							return (
								<span className="step" key={id}>
									{link && (
										<span className={`link ${link.state}`}>
											<small>{link.text}</small>
											<i aria-hidden="true" />
										</span>
									)}
									<button className={rate ? 'node on' : 'node'} aria-pressed={good === id} onClick={() => setGood(good === id ? null : id)}>
										<Icon name={id} size={38} />
										<span>
											{GOODS[id].name}
											<small>{text}</small>
											{where && <small>{where}</small>}
											{stock > 0 && <small>{stock} da parte</small>}
										</span>
									</button>
								</span>
							)
						})}
					</div>
				))}
			</div>
			<p className="lead">
				Le razioni vogliono gallette e rum insieme. Cibo, acqua e rum si vendono in tutti i porti{hud.ports.length > 1 && ': un mercantile può distribuire il rum tra i tuoi, dalla scelta della rotta'}.
			</p>
		</>
	)
}
