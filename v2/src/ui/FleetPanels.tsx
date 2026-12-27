import { ABILITIES, CATEGORIES, GOODS, WARSHIPS } from '../sim/data'
import { warshipUpgradeCost } from '../sim/progress'
import type { Post } from '../sim/types'
import { Gold, IconButton } from './controls'
import { decimal } from './format'
import { Icon } from './Icon'
import type { Props } from './Panels'
import { Select } from './Select'
import type { Hud, Session } from './session'

type Warship = Hud['fleet'][number]

const keyOf = ({ kind, id }: Post) => `${kind}-${id}`

/** L'ordine di una nave: si vedono solo quelli che hanno ancora posto, più il suo. */
function Orders({ ship, hud, session }: { ship: Warship; hud: Hud; session: Session }) {
	const options = hud.posts.filter(({ post, used, most }) => used < most || keyOf(post) === keyOf(ship.post))
	return (
		<Select
			label={`Ordine per ${CATEGORIES[ship.category].name}`}
			value={keyOf(ship.post)}
			options={options.map(({ post, name, used, most }) => ({ value: keyOf(post), label: `${name} (${used}/${most})` }))}
			change={key => session.order(ship.id, options.find(o => keyOf(o.post) === key)!.post)}
		/>
	)
}

function Upgrade({ ship, hud, session }: { ship: Warship; hud: Hud; session: Session }) {
	const cost = warshipUpgradeCost(ship.level)
	if (ship.level >= hud.level) return <small>Livello massimo per ora: non può superare il tuo ({hud.level}).</small>
	return (
		<IconButton
			icon={ship.category}
			label={`Porta la nave al livello ${ship.level + 1} per ${cost} oro`}
			disabled={hud.gold < cost}
			act={() => session.upgradeWarship(ship.id)}
		>
			Livello {ship.level + 1} <Gold value={cost} />
		</IconButton>
	)
}

/** Le navi da guerra e i loro ordini. */
export function FleetTab({ hud, session, close }: Props) {
	const follow = hud.posts.find(p => p.post.kind === 'follow')!
	return (
		<>
			<p className="lead">
				{hud.fleet.length
					? `Navi da guerra: ${hud.fleet.length} su ${hud.fleetMost}. Al tuo livello possono seguirti in ${follow.most}. Se la tua nave affonda, chi ti segue è perduto.`
					: `Vascelli e bombarde si comprano al cantiere: ce l'hanno ${hud.shipyards.join(' e ')}. Ti seguono, difendono un porto o scortano un mercantile.`}
			</p>
			{hud.fleet.map(ship => (
				<article className="route" key={ship.id}>
					<div className="row">
						<Icon name={ship.category} size={32} />
						<span className="name">
							{CATEGORIES[ship.category].name} Liv {ship.level}
							<small>{ship.fighting ? 'In combattimento' : WARSHIPS[ship.category].use}</small>
						</span>
						<span className="coins" title="Vita">
							<Icon name="life" size={22} /> {ship.hp}/{ship.maxHp}
						</span>
						<span className="coins" title="Attacco">
							<Icon name="attack" size={22} /> {ship.attack}
						</span>
					</div>
					<div className="row">
						<Orders ship={ship} hud={hud} session={session} />
						<IconButton
							icon="center"
							label="Mostra la nave e seguila con la telecamera"
							act={() => {
								session.watch(ship.id)
								close()
							}}
						>
							Mostra
						</IconButton>
						<Upgrade ship={ship} hud={hud} session={session} />
					</div>
				</article>
			))}
		</>
	)
}

/** Tutti i porti del giocatore in una schermata, con ciò che chiede attenzione. */
export function PortsTab({ hud, session, close }: Props) {
	return (
		<>
			{hud.ports.map(port => {
				const alerts = [
					port.full && 'Magazzino pieno: la produzione è ferma',
					port.missing && `Manca ${GOODS[port.missing].name.toLowerCase()}: la lavorazione è ferma`,
					port.exposed && !port.towers && !port.warships && 'Può essere attaccato e non ha difese',
					port.affordable && 'Puoi permetterti un miglioramento',
				].filter(Boolean)
				return (
					<article className="route" key={port.id}>
						<div className="row">
							<Icon name={port.output?.good ?? 'port'} size={32} />
							<span className="name">
								{port.name} {alerts.length > 0 && <em className="alert">!</em>}
								<small>
									{port.island}. {port.specialty}
									{port.output && `, ${GOODS[port.output.good].name.toLowerCase()} ${decimal(port.output.perMinute)} al minuto`}
									{port.step && `, ${GOODS[port.step.good].name.toLowerCase()} ${decimal(port.step.perMinute)} al minuto`}
								</small>
							</span>
							<span className="coins" title="Magazzino">
								<Icon name="store" size={22} /> {port.stored}/{port.storeSize}
							</span>
							<span className="coins" title="Oro in cassa">
								<Icon name="gold" size={22} /> {port.chest}
							</span>
							<span className="coins" title="Torri in piedi">
								<Icon name="tower" size={22} /> {port.towers}
							</span>
							<span className="coins" title="Navi da guerra a difesa">
								<Icon name="ward" size={22} /> {port.warships}
							</span>
							<IconButton
								icon="port"
								label={`Salpa verso ${port.name}`}
								act={() => {
									session.defend(port.id)
									close()
								}}
							>
								Vai
							</IconButton>
						</div>
						{alerts.map(text => (
							<small className="alert-line" key={text as string}>
								<em className="alert">!</em> {text}
							</small>
						))}
					</article>
				)
			})}
		</>
	)
}

/** Una nave da guerra toccata: come sta e che ordine ha. */
export function WarshipCard({ ship, hud, session, openFleet }: { ship: Warship; hud: Hud; session: Session; openFleet: () => void }) {
	return (
		<section className="target trader-card" aria-label="Nave da guerra selezionata">
			<div>
				<h2>
					{CATEGORIES[ship.category].name} <small>Liv {ship.level}</small>
				</h2>
				<div className="bar" style={{ '--hp': ship.hp / ship.maxHp } as React.CSSProperties}>
					<span>
						<Icon name="life" size={16} /> {ship.hp}/{ship.maxHp}
					</span>
				</div>
				<p className="facts-line">
					<span>
						<Icon name="attack" size={20} /> {ship.attack} <small>attacco</small>
					</span>
				</p>
			</div>
			<div>
				<small>Ordine</small>
				<Orders ship={ship} hud={hud} session={session} />
			</div>
			<div className="side">
				<IconButton icon="close" label="Chiudi" act={session.release} />
				<IconButton icon="route" label="Apri la flotta" act={openFleet} />
			</div>
		</section>
	)
}

/** Lo scatto: pronto, in corso o in ricarica. */
export function DashButton({ dash, act }: { dash: NonNullable<Hud['dash']>; act: () => void }) {
	const { active, left } = dash
	return (
		<button className={`dash with-icon ${active ? 'on' : ''}`} disabled={left > 0} onClick={act} aria-label={ABILITIES.dash.name}>
			<Icon name="sails" />
			{active ? 'Via!' : left > 0 ? `${left} s` : 'Scatto'}
		</button>
	)
}

