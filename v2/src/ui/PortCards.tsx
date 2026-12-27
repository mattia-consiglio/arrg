import { useState } from 'react'
import { GOODS } from '../sim/data'
import type { Output } from '../sim/production'
import { clock, decimal, listed } from './format'
import { Icon } from './Icon'
import { Panel, type Props } from './Panels'
import type { Hud } from './session'

type PortInfo = Hud['ports'][number]

const lower = (output: Output) => GOODS[output.good].name.toLowerCase()

/** Cosa fa un porto, a parole: ciò che produce e ciò che ne ricava. */
export function worksText({ output, step }: Pick<PortInfo, 'output' | 'step'>) {
	const line = (o: Output) =>
		`${o.from.length ? `trasforma ${listed(o.from.map(([id]) => GOODS[id].name.toLowerCase()))} in` : 'produce'} ${lower(o)} (${decimal(o.perMinute)} al minuto)`
	const lines = [output, step].filter(o => !!o).map(line)
	const text = lines.length ? listed(lines) : 'non produce merci'
	return text[0].toUpperCase() + text.slice(1)
}

/** Nome, isola e specialità di un porto: uguali in ogni schermata. */
export const PortName = ({ port, place }: { port: PortInfo; place?: number }) => (
	<>
		<Icon name={port.step?.good ?? port.output?.good ?? 'port'} size={36} />
		<span className="name">
			{place !== undefined && <b className="number">{place}</b>} {port.name} <small className="inline">Liv {port.level} · {port.island}</small>
			<small>
				<b>{port.specialty.name}</b>: {port.specialty.effect.toLowerCase()}
			</small>
			<small>{worksText(port)}</small>
		</span>
	</>
)

/** Dove tornare: i porti del giocatore, dal più vicino. */
export function HarbourPanel({ hud, session, close }: Props) {
	// La strada si calcola una volta sola, quando si apre.
	const [places] = useState(session.harbours)
	return (
		<Panel title="In quale porto?" close={close}>
			{places.map(({ id, length, seconds }) => {
				const port = hud.ports.find(p => p.id === id)
				if (!port) return null
				return (
					<div className="row harbour" key={id}>
						<PortName port={port} />
						<span className="far">
							{length ? `${Math.round(length)} m` : 'Sei qui'}
							{length > 0 && <small>{clock(seconds)} di viaggio</small>}
						</span>
						<button
							className="fire"
							disabled={!length}
							aria-label={`Salpa verso ${port.name}`}
							onClick={() => {
								session.sailToPort(id)
								close()
							}}
						>
							Vai
						</button>
					</div>
				)
			})}
		</Panel>
	)
}
