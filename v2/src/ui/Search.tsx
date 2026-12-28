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
	if (isLair(f) && f.left > 0) return `Torna tra ${clock(f.left)}`
	const where = f.r ? 'Nella nebbia, ma in questa zona' : f.seen ? 'In vista' : 'Sempre qui'
	return !isLair(f) && f.guards ? `Difende ${f.guards}. ${where}` : where
}

/** Un nemico o un covo trovato, con il tasto che ci porta ad attaccarlo. */
function Foe({ foe, session, picked }: { foe: FoundShip | FoundLair; session: Session; picked?: boolean }) {
	const { category, level } = foe
	return (
		<div className={picked ? 'row foe picked' : 'row foe'}>
			{category && isBeast(category) ? <img className="icon" src={beastUrl(category)} width={38} height={38} alt="" /> : <Icon name={category === 'tower' ? 'tower' : isLair(foe) ? 'danger' : 'ship'} size={32} />}
			<span className="name">
				{category ? CATEGORIES[category].name : 'Mostro'} Liv {level}
				<small>
					{describe(foe)}, a {foe.r > 0 && 'circa '}{Math.round(foe.far)}{'\u00a0'}m
				</small>
			</span>
			<IconButton icon="center" label="Mostra sulla mappa" act={() => session.showFoe(foe)} />
			<IconButton icon="sails" label="Vai lì" act={() => session.approach(foe)} />
			<IconButton icon="attack" label="Vai ad attaccare" fire act={() => session.hunt(foe)} />
		</div>
	)
}

/** Accanto alla mappa: si cerca una merce, oppure nemici e mostri di un livello preciso. */
export function SearchPanel({ search, hud, session }: { search: Search; hud: Hud; session: Session }) {
	const { kind, good, level } = search
	const set = (patch: Partial<Search>) => session.openSearch({ ...search, ...patch })
	const all: (FoundShip | FoundLair)[] = kind === 'ships' ? enemyShips(session.game) : kind === 'beasts' ? lairs(session.game) : []
	const levels = [...new Set(all.map(f => f.level))].sort((a, b) => a - b)
	const picked = session.picked()
	const shown = all.filter(f => level === null || f.level === level)
	return (
		<section className="panel editor" role="dialog" aria-label="Cerca sulla mappa">
			<header>
				<h2>Cerca</h2>
				<IconButton icon="close" label="Chiudi la ricerca" act={() => session.openSearch(null)} />
			</header>
			<div className="body">
				<Tabs tabs={TABS} value={kind} change={next => set({ kind: next, good: null, level: null, picked: undefined })} />
				{picked && <Foe foe={picked} session={session} picked />}
				{hud.chosen !== null && !session.boundFor(hud.chosen) && (
					<button className="with-icon wide" onClick={() => session.goThere({ portId: hud.chosen! }, session.game.world.ports.find(p => p.id === hud.chosen)!.name)}>
						<Icon name="sails" size={24} /> Vai lì
					</button>
				)}
				{hud.chosen !== null && <PortSheet portId={hud.chosen} hud={hud} session={session} />}
				{kind === 'goods' && <p className="lead">Tocca qualsiasi punto o porto della mappa per andarci.</p>}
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
						<p className="lead">Con la vela lo raggiungi, con le spade lo attacchi, anche se si sposta. Chi è nella nebbia si trova di sicuro dentro il cerchio rosso. Si trova solo ciò che sta nel mare già esplorato.</p>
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
							<Foe key={f.key} foe={f} session={session} />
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
