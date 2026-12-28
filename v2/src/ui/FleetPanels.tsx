import { ABILITIES, CATEGORIES, GOODS, WARSHIP_IDS, WARSHIPS } from '../sim/data'
import { GUARD_LIMIT } from '../sim/squadron'
import type { Post } from '../sim/types'
import { FEW } from './Ammo'
import { IconButton, Stepper } from './controls'
import { PortName } from './PortCards'
import { listed } from './format'
import { Icon } from './Icon'
import { Costs, type Props } from './Panels'
import { Select } from './Select'
import { ShipDeals } from './ShipDeals'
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
	if (ship.level >= hud.level) return <small>Livello massimo per ora: non può superare il tuo ({hud.level}).</small>
	const bill = session.game.shipQuote(ship)
	return (
		<>
			<IconButton
				icon={ship.category}
				label={`Porta la nave al livello ${ship.level + 1}`}
				act={() => session.afford(bill, () => session.upgradeWarship(ship.id))}
			>
				Migliora al livello {ship.level + 1}
			</IconButton>
			<Costs bill={bill} gold={hud.gold} />
		</>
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
						<span className={`coins ${ship.volleys <= FEW ? 'low' : ''}`} title="Bordate a bordo">
							<Icon name="ball" size={22} /> {ship.volleys}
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
					<ShipDeals shipId={ship.id} session={session} />
				</article>
			))}
		</>
	)
}

/** Ciò che il cantiere sta costruendo da solo. */
export const YardLine = ({ yard }: Pick<Hud, 'yard'>) =>
	yard && (
		<p className="lead with-icon">
			<Icon name={yard.category === 'cargo' ? 'ship' : yard.category} size={24} />
			Il cantiere {yard.left === null ? 'aspetta' : 'prepara'} {CATEGORIES[yard.category].name.toLowerCase()} Liv {yard.level} per {yard.port}:{' '}
			{yard.left === null ? `mancano ${listed([...yard.missing.map(([good, amount]) => `${amount} ${GOODS[good].name.toLowerCase()}`), ...(yard.short ? [`${yard.short} oro`] : [])])}` : `${yard.cost} oro, tra ${yard.left} s`}
		</p>
	)

/** Quante navi deve avere un porto: quelle che mancano le costruisce il cantiere. */
function GarrisonRow({ port, hud, session }: { port: Hud['ports'][number]; hud: Hud; session: Session }) {
	const { garrison } = port
	const wanted = garrison.ward + garrison.bomb
	const set = (change: Partial<typeof garrison>) => session.garrison(port.id, change)
	return (
		<div className="row garrison">
			<span className="name">
				Difesa fissa
				<small>
					{garrison.suspended && wanted
						? 'Sospesa: due navi perse di fila. Cambia un numero per riprovare'
						: wanted
							? 'Il cantiere costruisce le navi che mancano'
							: 'Scegli quante navi deve avere sempre'}
				</small>
			</span>
			{WARSHIP_IDS.map(id => (
				<span className="count" key={id}>
					<Stepper label={`Meno: ${CATEGORIES[id].name}`} disabled={!garrison[id]} act={() => set({ [id]: garrison[id] - 1 })}>
						−
					</Stepper>
					<span title={CATEGORIES[id].name}>
						<Icon name={id} size={26} /> {garrison[id]}
					</span>
					<Stepper label={`Più: ${CATEGORIES[id].name}`} disabled={wanted >= GUARD_LIMIT} act={() => set({ [id]: garrison[id] + 1 })}>
						+
					</Stepper>
				</span>
			))}
			{wanted > 0 && (
				<span className="count">
					<Stepper label="Livello più basso" disabled={garrison.level < 2} act={() => set({ level: garrison.level - 1 })}>
						−
					</Stepper>
					<span>Liv {garrison.level}</span>
					<Stepper label="Livello più alto" disabled={garrison.level >= hud.level} act={() => set({ level: garrison.level + 1 })}>
						+
					</Stepper>
				</span>
			)}
		</div>
	)
}

/** Tutti i porti del giocatore in una schermata, con ciò che chiede attenzione. */
export function PortsTab({ hud, session, close, openPort }: Props & { openPort: (portId: number) => void }) {
	return (
		<>
			<YardLine yard={hud.yard} />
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
							<PortName port={port} />
							<IconButton icon="port" label={`Apri la scheda di ${port.name}: lavorazioni, commercio e navi`} fire act={() => openPort(port.id)}>
								Apri
							</IconButton>
							{alerts.length > 0 && <em className="alert">!</em>}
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
								icon="ship"
								label={`Salpa verso ${port.name}`}
								act={() => {
									session.defend(port.id)
									close()
								}}
							>
								Vai
							</IconButton>
						</div>
						{port.stock.length > 0 && (
							<p className="stocked">
								{port.stock.map(({ good, amount }) => (
									<span key={good}>
										<Icon name={good} size={22} /> {amount} <small>{GOODS[good].name.toLowerCase()}</small>
									</span>
								))}
							</p>
						)}
						<GarrisonRow port={port} hud={hud} session={session} />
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
					<span className={ship.volleys <= FEW ? 'low' : ''}>
						<Icon name="ball" size={20} /> {ship.volleys} <small>bordate</small>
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

