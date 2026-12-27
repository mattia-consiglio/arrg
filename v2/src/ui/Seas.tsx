import { BOSS_PORTS } from '../sim/seas'
import { IconButton } from './controls'
import { upper } from './format'
import { Icon, type IconName } from './Icon'
import type { Hud, SeaCard, Session } from './session'

function stateOf(sea: SeaCard) {
	if (!sea.open) return "Si apre battendo l'ammiraglio del mare prima"
	if (sea.owned === null) return 'Mai esplorato'
	const ports = `Porti tuoi: ${sea.owned} di 10`
	if (sea.beaten) return `${ports}. ${upper(sea.admiral)} è in fondo al mare`
	return sea.owned >= BOSS_PORTS ? `${ports}. ${upper(sea.admiral)} ti aspetta: è la corona sulla mappa` : `${ports}. Con ${BOSS_PORTS} arriva ${sea.admiral}`
}

/** I mari: dove si è, dove si è stati e il prossimo da aprire. */
export function SeasTab({ hud, session }: { hud: Hud; session: Session }) {
	return (
		<>
			<p className="lead">
				Ogni mare ha le sue isole e il suo ammiraglio. Quando parti, il mare che lasci continua a produrre e a commerciare. Vengono con te la nave, il
				carico, l'oro e le navi che ti seguono.
			</p>
			{hud.seas.map(sea => (
				<article className="route" key={sea.number}>
					<div className="row">
						<Icon name={sea.beaten ? 'crown' : 'sea'} size={36} />
						<span className="name">
							{sea.name} {sea.rise > 0 && <small>nemici +{sea.rise} livelli</small>}
							<small>{sea.about}</small>
							<small>{stateOf(sea)}</small>
						</span>
						{sea.here ? (
							<span className="coins">Sei qui</span>
						) : (
							sea.open && (
								<IconButton icon="ship" label={`Salpa verso ${sea.name}`} fire disabled={!hud.canLeave} act={() => session.sailToSea(sea.number)}>
									Salpa
								</IconButton>
							)
						)}
					</div>
				</article>
			))}
			{!hud.canLeave && hud.seas.some(s => s.open && !s.here) && (
				<p className="lead">Per cambiare mare attracca in un tuo porto, senza assalti in corso.</p>
			)}
		</>
	)
}

const hours = (seconds: number) => {
	const minutes = Math.round(seconds / 60)
	return minutes < 90 ? `${minutes} minuti` : `${Math.floor(minutes / 60)} ore e ${minutes % 60} minuti`
}

interface VictoryProps {
	victory: NonNullable<Hud['victory']>
	session: Session
	openSeas: () => void
}

/** L'ammiraglio è affondato. Con l'ultimo della campagna finisce la storia, e si aprono i mari ignoti. */
export function Victory({ victory: { sea, next, finale, tally }, session, openSeas }: VictoryProps) {
	const facts: [IconName, string, string | number][] = [
		['map', 'In mare per', hours(tally.seconds)],
		['attack', 'Navi affondate', tally.sunk],
		['danger', 'Mostri battuti', tally.beasts],
		['port', 'Porti conquistati', tally.conquered],
		['ship', 'Volte che ti hanno affondato', tally.lost],
	]
	return (
		<section className="hint victory" role="dialog" aria-label={finale ? 'Hai finito la campagna' : 'Ammiraglio battuto'}>
			<h1>
				<Icon name="crown" size={36} /> {finale ? 'I sette mari sono tuoi' : `${sea.name} è tuo`}
			</h1>
			<p>
				{upper(sea.admiral)} è in fondo al mare.{' '}
				{finale
					? 'La campagna finisce qui, il tuo impero no: oltre l\'orizzonte ci sono i mari ignoti, ognuno con una regola diversa e una merce che altrove non esiste.'
					: `Si apre il ${next.name}.`}
			</p>
			{finale && (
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
			)}
			<div className="row">
				<button onClick={session.closeVictory}>Resto qui</button>
				<button
					className="fire"
					onClick={() => {
						session.closeVictory()
						openSeas()
					}}
				>
					Guarda i mari
				</button>
			</div>
		</section>
	)
}
