import { useState } from 'react'
import { HULL_LEAST, HULL_PRICE, QUOTA, WORKSHOP, ammoIn } from '../sim/ammo'
import { AMMO, AMMO_IDS, GOODS } from '../sim/data'
import { REFIT } from '../sim/game'
import type { AmmoId, GoodId, Port, WorkshopId } from '../sim/types'
import { Gold, IconButton, Stepper } from './controls'
import { clock, decimal, listed } from './format'
import { Icon } from './Icon'
import { Panel, type Props } from './Panels'
import { Select, type Option } from './Select'
import type { Hud, Session } from './session'

const lower = (id: GoodId) => GOODS[id].name.toLowerCase()
/** Sotto queste bordate il conto diventa rosso. */
export const FEW = 3
const volleysText = (n: number) => (n === 1 ? '1 bordata' : `${n} bordate`)

/** Come tira un tipo di palla rispetto a quelle vere. */
function force(id: AmmoId) {
	const { damage, range } = AMMO[id]
	return damage === 1 ? 'danno e gittata pieni' : `danno −${Math.round((1 - damage) * 100)}%, gittata −${Math.round((1 - range) * 100)}%`
}

/** Le palle rimaste, sempre a portata di pollice. Toccandolo si sceglie cosa sparare e con cosa farne altre. */
export function AmmoButton({ ammo, act }: { ammo: Hud['ammo']; act: () => void }) {
	const { kind, count, volleys, dry, stripping } = ammo
	const text = dry ? 'Finite' : stripping ? 'Scafo' : `${count}`
	return (
		<button
			className={`ammo with-icon ${dry || stripping || volleys <= FEW ? 'few' : ''}`}
			onClick={act}
			aria-label={dry ? 'Palle finite: fanne altre' : `Palle: ${count}, ${volleysText(volleys)}`}
		>
			<Icon name={kind ?? 'scrap'} />
			{text}
		</button>
	)
}

/** Tutto sulle palle della nave: quali usare, con cosa farne altre, quante caricarne in porto. */
export function AmmoPanel({ hud, session, close }: Props) {
	const { ammo } = hud
	const { volley, volleys, kinds, makings, dry, stripping, canStrip, quota, prefers } = ammo
	const owned = kinds.filter(k => k.count > 0)
	return (
		<Panel title="Palle di cannone" close={close}>
			<p className={dry ? 'lead bad' : 'lead'}>
				{dry
					? 'Non hai più niente da sparare. Puoi farne qui sotto con ciò che hai a bordo, o tornare in un tuo porto.'
					: `Ogni bordata ne usa ${volley}, una per cannone. Ne hai per ${volleysText(volleys)}.`}
			</p>
			{owned.map(({ id, count }) => (
				<div className="row" key={id}>
					<Icon name={id} size={32} />
					<span className="name">
						{count} {lower(id)}
						<small>{force(id)}</small>
					</span>
				</div>
			))}
			{owned.length > 1 && (
				<div className="row">
					<span className="name">
						Quali sparare prima
						<small>Le altre restano di riserva</small>
					</span>
					<Select
						label="Quali palle sparare prima"
						value={prefers ?? ''}
						options={[{ value: '', label: 'Le migliori' }, ...kinds.map(({ id }) => ({ value: id, label: GOODS[id].name, icon: id }))]}
						change={id => session.prefer((id || undefined) as AmmoId | undefined)}
					/>
				</div>
			)}

			<h3>Fanne altre con la stiva</h3>
			{makings.map(({ good, have, to, many }) => (
				<div className="row" key={good}>
					<Icon name={good} size={32} />
					<span className="name">
						{GOODS[good].name} <small className="inline">ne hai {have}</small>
						<small className="with-goods">
							<span>
								1 diventa {many} <Icon name={to} size={20} /> {lower(to)}
							</span>
						</small>
					</span>
					<Stepper label={`Sacrifica ${lower(good)}`} wide disabled={!have} act={step => session.scrap(good, step)}>
						Sacrificane 1
					</Stepper>
				</div>
			))}
			<p className="lead">
				{makings.length ? 'La merce sacrificata è persa. Tieni premuto per usarne di più.' : 'A bordo non hai niente di adatto: vanno bene legno, assi, ferro, lingotti, cannoni e, a malincuore, il rum.'}
			</p>

			<h3>Strappa pezzi di scafo</h3>
			<div className="row">
				<Icon name="life" size={32} />
				<span className="name">
					Ultima risorsa
					<small>
						Ogni bordata costa il {HULL_PRICE * 100}% della vita, e le palle sono deboli. Ti fermi da solo al {HULL_LEAST * 100}%
						{!canStrip && !stripping && `. ${ammo.count ? 'Solo quando hai finito le palle' : hud.safe ? 'Nelle acque di un tuo porto non serve' : 'La nave è già troppo danneggiata'}`}
					</small>
				</span>
				<button className={stripping ? '' : 'fire'} disabled={!canStrip && !stripping} aria-pressed={stripping} onClick={() => session.strip(!stripping)}>
					{stripping ? 'Smetti' : 'Usa lo scafo'}
				</button>
			</div>

			<h3>Quando attracchi</h3>
			<div className="row">
				<Icon name="port" size={32} />
				<span className="name">
					{quota ? `Carica fino a ${volleysText(quota)}` : 'Non caricare palle'}
					<small>
						{quota ? `${quota * volley} palle, ${Math.ceil(quota * volley * GOODS.ball.size)} di spazio in stiva. ` : ''}Le prende da sola dal magazzino del tuo porto, prima le migliori
					</small>
				</span>
				<span className="count">
					<Stepper label="Meno bordate a bordo" disabled={quota === 0} act={step => session.setQuota(quota - step)}>
						−
					</Stepper>
					<Stepper label="Più bordate a bordo" disabled={quota >= QUOTA * 5} act={step => session.setQuota(quota + step)}>
						+
					</Stepper>
				</span>
			</div>
			<div className="actions">
				<IconButton
					icon="search"
					label="Cerca palle di cannone sulla mappa"
					act={() => {
						session.openSearch({ kind: 'goods', good: 'ball', level: null })
						close()
					}}
				>
					Dove trovarle
				</IconButton>
			</div>
		</Panel>
	)
}

const WORKSHOP_OPTIONS: Option<WorkshopId | ''>[] = [
	{ value: '', label: 'Non farne' },
	{ value: 'wood', label: 'Con il legno', icon: 'scrap' },
	{ value: 'iron', label: 'Con il ferro', icon: 'scrap' },
	{ value: 'both', label: 'Legno e ferro', icon: 'bound' },
]

/** Le palle di un porto: quante ne ha, quante tenerne e se farne di fortuna. Si decide anche da lontano. */
export function Armoury({ port, session }: { port: Port; session: Session }) {
	const stored = ammoIn(port.stock)
	const recipe = port.workshop && WORKSHOP[port.workshop]
	const missing = recipe?.from.filter(id => port.stock[id] < 0.05) ?? []
	const full = stored >= port.goal
	return (
		<>
			<p className="lead">
				{stored ? 'Da qui si riforniscono la tua nave, la flotta, le torri e le navi a difesa.' : 'Senza scorta, torri e navi a difesa sparano solo rottami: poco danno, ma non restano mai disarmate.'}
			</p>
			<p className="stocked">
				{AMMO_IDS.map(id => (
					<span key={id}>
						<Icon name={id} size={22} /> {Math.floor(port.stock[id])} <small>{lower(id)}</small>
					</span>
				))}
			</p>
			<div className="row">
				<span className="name">
					Scorta da tenere: {port.goal}
					<small>{full ? 'Completa: il di più può partire con una rotta' : `Ne mancano ${port.goal - stored}. I mercantili che ne portano la completano da soli`}</small>
				</span>
				<span className="count">
					<Stepper label="Meno scorta di palle" disabled={port.goal === 0} act={step => session.setArms(port.id, { goal: port.goal - step * 10 })}>
						−
					</Stepper>
					<Stepper label="Più scorta di palle" disabled={port.goal >= 2000} act={step => session.setArms(port.id, { goal: port.goal + step * 10 })}>
						+
					</Stepper>
				</span>
			</div>
			<div className="row">
				<span className="name">
					Palle di fortuna
					<small>
						{!recipe
							? 'Più deboli, ma bastano legno o ferro. Con tutti e due vengono più forti'
							: `Da 1 ${recipe.from.map(lower).join(' + 1 ')} escono ${recipe.many} ${lower(recipe.to)}. ${full ? 'Ferme: la scorta è completa' : missing.length ? `Ferme: ${missing.length > 1 ? 'mancano' : 'manca'} ${listed(missing.map(lower))}` : 'In lavorazione, fino a completare la scorta'}`}
					</small>
				</span>
				<Select
					label="Con cosa fare le palle di fortuna"
					value={port.workshop ?? ''}
					options={WORKSHOP_OPTIONS}
					change={id => session.setArms(port.id, { workshop: id || null })}
				/>
			</div>
		</>
	)
}

/** Una ricetta a parole. Da un lingotto escono tante palle: si conta al contrario. */
export const recipeText = (from: [GoodId, number][], good: GoodId) =>
	from.length === 1 && from[0][1] < 1
		? `${Math.round(1 / from[0][1])} ${lower(good)} da 1 ${lower(from[0][0])}`
		: `${from.map(([id, n]) => `${decimal(n)} ${lower(id)}`).join(' + ')} per 1 ${lower(good)}`

/** Cosa entra in una lavorazione, sopra la freccia. */
export const inputText = (from: [GoodId, number][]) =>
	from.length === 1 && from[0][1] < 1 ? `1 ne fa ${Math.round(1 / from[0][1])}` : from.map(([id, n]) => `${decimal(n)} ${lower(id)}`).join(' + ')

/** La seconda lavorazione del porto: quella con cui nasce, o una imparata. */
export function CraftChoice({ hud, session }: Pick<Props, 'hud' | 'session'>) {
	const port = hud.port!
	const { crafts, step, craftCost, refit } = port
	const now = step?.output.good ?? null
	const [chosen, setChosen] = useState<GoodId | null>(null)
	const [first] = crafts
	if (!first || (crafts.length === 1 && now)) return null
	const pick = crafts.find(c => c.to === chosen && c.to !== now)
	const level = pick ? (GOODS[pick.to].level ?? 1) : 0
	if (refit > 0)
		return (
			<p className="lead with-icon">
				<Icon name="clock" size={22} /> Si prepara la nuova lavorazione, {lower(now!)}: pronta tra {clock(refit)}.
			</p>
		)
	return (
		<>
			<div className="row">
				<span className="name">
					Seconda lavorazione
					<small>
						{pick
							? level > hud.level
								? `Si sblocca con la nave al livello ${level}`
								: `${recipeText(Object.entries(pick.from) as [GoodId, number][], pick.to)}.${step?.built ? ` Il livello resta, ma il lavoro si ferma per ${REFIT / 60} minuti` : ' Finché non costruisci, scegliere è gratis'}`
							: 'Ogni porto ne ha una sola, ma puoi cambiarla'}
					</small>
				</span>
				<Select
					label="Seconda lavorazione"
					value={pick?.to ?? now ?? ''}
					options={[...(now ? [] : [{ value: '' as const, label: 'Scegli' }]), ...crafts.map(({ to }) => ({ value: to, label: GOODS[to].name, icon: to }))]}
					change={id => setChosen(id || null)}
				/>
				{pick && (
					<button className="fire with-icon" disabled={level > hud.level || hud.gold < craftCost} onClick={() => session.chooseCraft(pick.to)}>
						Cambia {craftCost > 0 && <Gold value={craftCost} />}
					</button>
				)}
			</div>
		</>
	)
}
