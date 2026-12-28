import { useEffect, useRef } from 'react'
import { CATEGORIES, GOODS, isBeast } from '../sim/data'
import type { Bill } from '../sim/game'
import { recipeOf } from '../sim/finder'
import type { CategoryId, GoodId } from '../sim/types'
import { IconButton } from './controls'
import { listed } from './format'
import { Icon } from './Icon'
import { Panel } from './Panels'
import type { Hud, Search, Session } from './session'

const lower = (id: GoodId) => GOODS[id].name.toLowerCase()

/** Dove si trova un materiale, a parole, e la ricerca che lo mostra. Senza ricerca, nel mare conosciuto non c'è. */
function whereabouts(good: GoodId, session: Session): { text: string; search?: Search } {
	const beast = (Object.keys(CATEGORIES) as CategoryId[]).find(id => isBeast(id) && CATEGORIES[id].beast!.good === good)
	if (beast) return { text: `La lascia un mostro: ${CATEGORIES[beast].name.toLowerCase()}. Va affondato`, search: { kind: 'beasts', good: null, level: null } }
	const all = session.dealers(good)
	const search: Search = { kind: 'goods', good, level: null }
	const stored = all.filter(d => d.stock > 0 && d.port.id !== session.game.port?.id)
	if (stored.length) return { text: `In magazzino: ${listed(stored.map(d => `${d.stock} a ${d.port.name}`))}`, search }
	const makers = all.filter(d => d.makes).map(d => d.port)
	const mine = makers.filter(p => p.owner === 'player')
	if (mine.length) {
		const built = mine.some(p => p.step?.to !== good || p.levels.step)
		return { text: `Porti tuoi che possono farne: ${listed(mine.map(p => p.name))}${built ? '' : '. La lavorazione è ancora da costruire'}`, search }
	}
	if (makers.length) return { text: `Porti nemici che possono farne: ${listed(makers.map(p => p.name))}. Vanno conquistati, oppure un mercantile la compra lì di contrabbando`, search }
	const from = recipeOf(session.game, good)
	return { text: `Nessun porto conosciuto ce l'ha. ${from.length ? `Si fa lavorando ${listed(from.map(lower))}: esplora` : 'Esplora'} per trovare chi lo produce` }
}

interface LackingProps {
	bill: Bill
	hud: Hud
	session: Session
	/** Lascia il posto alla mappa. */
	find: (search: Search) => void
	close: () => void
}

/** Ciò che manca per costruire: una riga per risorsa, con il modo di trovarla. */
export function Lacking({ bill, hud, session, find, close }: LackingProps) {
	const box = useRef<HTMLDivElement>(null)
	useEffect(() => box.current?.focus(), [])
	const missing = bill.materials.filter(m => m.have < m.need)
	return (
		<div className="lacking" ref={box} tabIndex={-1} onClick={e => e.target === e.currentTarget && close()} onKeyDown={e => e.key === 'Escape' && close()}>
			<Panel title={missing.length ? 'Non hai questi materiali' : 'Non hai abbastanza oro'} close={close}>
				{missing.map(({ good, need, have }) => {
					const { text, search } = whereabouts(good, session)
					const { level = 1 } = GOODS[good]
					return (
						<div className="row" key={good}>
							<Icon name={good} size={40} />
							<span className="name">
								{GOODS[good].name}{' '}
								<b className="bad">
									{have} di {need}
								</b>
								<small>
									{text}.{level > hud.level && ` La lavorazione si costruisce dal livello ${level}.`}
								</small>
							</span>
							{search && (
								<IconButton icon="search" label={`Trova sulla mappa: ${lower(good)}`} fire act={() => find(search)}>
									Trova sulla mappa
								</IconButton>
							)}
						</div>
					)
				})}
				{hud.gold < bill.cost && (
					<div className="row">
						<Icon name="gold" size={40} />
						<span className="name">
							Oro{' '}
							<b className="bad">
								{hud.gold} di {bill.cost}
							</b>
							<small>Lo portano le rotte, le merci vendute e le navi affondate.</small>
						</span>
					</div>
				)}
			</Panel>
		</div>
	)
}
