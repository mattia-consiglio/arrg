import { CATEGORIES, GOODS, GOOD_IDS } from '../sim/data'
import { enemyShips, lairs, type FoundLair, type FoundShip } from '../sim/finder'
import type { GoodId } from '../sim/types'
import { IconButton, Tabs } from './controls'
import { clock } from './format'
import { GoodSheet } from './GoodSheet'
import { beastUrl, Icon, type IconName } from './Icon'
import { PortSheet } from './RouteEditor'
import type { Hud, Search, Session } from './session'
import { isBeast } from '../sim/data'

const TABS: Record<Search['kind'], { label: string; icon: IconName }> = {
	goods: { label: 'Risorse', icon: 'store' },
	ships: { label: 'Nemici', icon: 'attack' },
	beasts: { label: 'Mostri', icon: 'danger' },
}

const isLair = (f: FoundShip | FoundLair): f is FoundLair => 'left' in f

function describe(f: FoundShip | FoundLair) {
	if (isLair(f)) return f.left > 0 ? `Torna tra ${clock(f.left)}` : 'È nel suo covo'
	if (f.guards) return `Difende ${f.guards}`
	return f.seen ? 'In vista' : 'Nella nebbia: naviga di solito qui'
}

/** Accanto alla mappa: si cerca una merce, oppure nemici e mostri di un livello preciso. */
export function SearchPanel({ search, hud, session }: { search: Search; hud: Hud; session: Session }) {
	const { kind, good, level } = search
	const set = (patch: Partial<Search>) => session.openSearch({ ...search, ...patch })
	const all: (FoundShip | FoundLair)[] = kind === 'ships' ? enemyShips(session.game) : kind === 'beasts' ? lairs(session.game) : []
	const levels = [...new Set(all.map(f => f.level))].sort((a, b) => a - b)
	const shown = all.filter(f => level === null || f.level === level)
	return (
		<section className="panel editor" role="dialog" aria-label="Cerca sulla mappa">
			<header>
				<h2>Cerca</h2>
				<IconButton icon="close" label="Chiudi la ricerca" act={() => session.openSearch(null)} />
			</header>
			<div className="body">
				<Tabs tabs={TABS} value={kind} change={next => set({ kind: next, good: null, level: null })} />
				{hud.chosen !== null && <PortSheet portId={hud.chosen} hud={hud} session={session} />}
				{kind === 'goods' && !good && (
					<GoodGrid goods={[...session.goods, ...GOOD_IDS.filter(id => GOODS[id].rare && hud.cargo[id] > 0)]} act={id => set({ good: id })} />
				)}
				{kind === 'goods' && good && (
					<>
						<button className="with-icon" onClick={() => set({ good: null })}>
							<Icon name="undo" size={22} /> Altra risorsa
						</button>
						<GoodSheet good={good} session={session} show={session.show} />
					</>
				)}
				{kind !== 'goods' && (
					<>
						<p className="lead">Scegli il livello esatto. Si trova solo ciò che sta nel mare già esplorato.</p>
						<div className="levels" role="group" aria-label="Livello">
							<button aria-pressed={level === null} onClick={() => set({ level: null })}>
								Tutti
							</button>
							{levels.map(n => (
								<button key={n} aria-pressed={level === n} aria-label={`Livello ${n}`} onClick={() => set({ level: n })}>
									{n}
								</button>
							))}
						</div>
						{shown.map(f => (
							<div className="row" key={f.key}>
								{f.category && isBeast(f.category) ? <img className="icon" src={beastUrl(f.category)} width={38} height={38} alt="" /> : <Icon name={f.category === 'tower' ? 'tower' : isLair(f) ? 'danger' : 'ship'} size={32} />}
								<span className="name">
									{f.category ? CATEGORIES[f.category].name : 'Mostro'} Liv {f.level}
									<small>
										{describe(f)}, a {Math.round(f.far)} m
									</small>
								</span>
								<IconButton icon="center" label="Mostra sulla mappa" act={() => session.show(f.at)} />
							</div>
						))}
						{!shown.length && <p className="lead">Niente di questo livello nel mare che conosci.</p>}
					</>
				)}
			</div>
		</section>
	)
}

/** Le merci come tasti con l'icona. */
export const GoodGrid = ({ goods, act, note }: { goods: GoodId[]; act: (id: GoodId) => void; note?: (id: GoodId) => string }) => (
	<div className="good-grid">
		{goods.map(id => (
			<button key={id} onClick={() => act(id)}>
				<Icon name={id} size={34} />
				<span>
					{GOODS[id].name}
					{note && <small>{note(id)}</small>}
				</span>
			</button>
		))}
	</div>
)
