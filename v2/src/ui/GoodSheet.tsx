import { GOODS, isAmmo } from '../sim/data'
import type { Dealer } from '../sim/finder'
import type { GoodId } from '../sim/types'
import { listed } from './format'
import { IconButton } from './controls'
import { dealText } from './dealText'
import { Icon } from './Icon'
import { PortLink } from './PortPage'
import type { Session } from './session'

const lower = (id: GoodId) => GOODS[id].name.toLowerCase()

/** Tutto su una merce: chi la produce, chi la lavora, chi la compra e chi la trasporta. */
interface SheetProps {
	good: GoodId
	session: Session
	/** Porta la mappa su un punto. */
	show?: (at: { x: number; z: number }) => void
	/** Chiude il pannello che la contiene, quando si passa alla mappa. */
	leave?: () => void
	openPort?: (portId: number) => void
}

export function GoodSheet({ good, session, show, leave, openPort }: SheetProps) {
	const all = session.dealers(good)
	const { routes } = session.game.world
	const carried = routes.filter(r => r.stops.some(s => s.load === good)).length
	const groups: [string, Dealer[]][] = [
		['Chi la produce', all.filter(d => d.makes)],
		['Chi ce l\'ha in magazzino', all.filter(d => !d.makes && d.stock)],
		['Chi la lavora', all.filter(d => !d.makes && !d.stock && d.works)],
		[isAmmo(good) ? 'Gli altri porti' : 'Chi la compra e basta', all.filter(d => !d.makes && !d.stock && !d.works && d.buys)],
	]
	const canCarry = session.sourcesOf(good).length > 0
	/** I propri porti che potrebbero imparare a farla. */
	const able = session.game.world.ports.filter(p => p.owner === 'player' && p.step?.to !== good && p.crafts.some(c => c.to === good))
	return (
		<>
			<div className="row">
				<Icon name={good} size={36} />
				<span className="name">
					{GOODS[good].name}
					<small>{carried ? `Mercantili che la trasportano: ${carried}` : 'Nessun mercantile la trasporta'}</small>
				</span>
				{canCarry && (
					<IconButton icon="route" label={`Nuova rotta per ${lower(good)}`} act={() => session.routeFor(good) && leave?.()}>
						Nuova rotta
					</IconButton>
				)}
			</div>
			{able.length > 0 && (
				<p className="lead">
					{able.length > 3 ? `${able.length} tuoi porti possono` : `${listed(able.map(p => p.name))} ${able.length > 1 ? 'possono' : 'può'}`} imparare a farne: entra in porto e cambia la seconda lavorazione.
				</p>
			)}
			{groups.map(
				([title, list]) =>
					list.length > 0 && (
						<div key={title}>
							<h3>{title}</h3>
							{list.map(dealer => (
								<div className="row" key={dealer.port.id}>
									<span className="name">
										<PortLink port={dealer.port} open={openPort} /> {dealer.port.owner === 'enemy' && <small className="inline bad">nemico</small>}
										<small>{dealText(dealer, good)}</small>
									</span>
									{!session.boundFor(dealer.port.id) && (
										<IconButton icon="sails" label={`Vai a ${dealer.port.name}`} act={() => {
											session.goThere({ portId: dealer.port.id }, dealer.port.name)
											leave?.()
										}}>
											Vai lì
										</IconButton>
									)}
									{show && (
										<IconButton icon="center" label={`Mostra ${dealer.port.name} sulla mappa`} act={() => show(dealer.port.dock)} />
									)}
								</div>
							))}
						</div>
					),
			)}
			{!all.length && <p className="lead">{GOODS[good].rare ? 'La lasciano i mostri.' : 'Nessun porto conosciuto ha a che fare con questa merce. Esplora ancora.'}</p>}
		</>
	)
}
