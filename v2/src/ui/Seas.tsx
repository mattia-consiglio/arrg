import { BOSS_PORTS } from '../sim/seas'
import { IconButton } from './controls'
import { upper } from './format'
import { Icon, type IconName } from './Icon'
import type { Hud, SeaCard, Session } from './session'

function stateOf(sea: SeaCard) {
	if (sea.owned === null) return "I varchi sono chiusi: si aprono battendo l'ammiraglio del mare prima"
	const ports = `Porti tuoi: ${sea.owned} di 10`
	if (sea.beaten) return `${ports}. ${upper(sea.admiral)} è in fondo al mare`
	return sea.owned >= BOSS_PORTS ? `${ports}. ${upper(sea.admiral)} ti aspetta: è la corona sulla mappa` : `${ports}. Con ${BOSS_PORTS} arriva ${sea.admiral}`
}

/** I mari del mondo: dove si è, quelli aperti e quelli oltre le mura. */
export function SeasTab({ hud, session, close }: { hud: Hud; session: Session; close: () => void }) {
	return (
		<>
			<p className="lead">
				I mari stanno uno accanto all'altro sulla stessa mappa, divisi da mura. Battuto l'ammiraglio di un mare, gli sbarramenti dei varchi calano e si passa
				navigando. Le navi e le rotte possono andare da un mare aperto all'altro.
			</p>
			{hud.seas.map(sea => (
				<article className="route" key={sea.number}>
					<div className="row">
						<Icon name={sea.beaten ? 'crown' : sea.open ? 'sea' : 'lock'} size={36} />
						<span className="name">
							{sea.name} {sea.rise > 0 && <small>nemici +{sea.rise} livelli</small>}
							<small>{sea.about}</small>
							<small>{stateOf(sea)}</small>
						</span>
						{sea.here && <span className="coins">Sei qui</span>}
						<IconButton
							icon="map"
							label={`Guarda ${sea.name} sulla mappa`}
							act={() => {
								session.showSea(sea.number)
								close()
							}}
						>
							Vedi
						</IconButton>
					</div>
				</article>
			))}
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
}

/** L'ammiraglio è affondato. Con l'ultimo della campagna finisce la storia, e si aprono i mari ignoti. */
export function Victory({ victory: { sea, next, finale, tally }, session }: VictoryProps) {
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
					? 'La campagna finisce qui, il tuo impero no: oltre le mura ci sono i mari ignoti, ognuno con una regola diversa e una merce che altrove non esiste.'
					: `I varchi verso il ${next.name} si stanno aprendo, e di là un porto amico ti aspetta.`}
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
						session.showSea(next.number)
					}}
				>
					Guarda sulla mappa
				</button>
			</div>
		</section>
	)
}
