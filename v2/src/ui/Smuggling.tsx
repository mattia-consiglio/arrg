import type { Deal, Forecast } from '../sim/advice'
import { GOODS } from '../sim/data'
import { DUSK_HOUR, DAWN_HOUR } from '../sim/monsters'
import { DOSES, limitOf, nextStanding, offersOf, smuggledCost, smuggledPrice, standingOf, wantsOf, doseOf } from '../sim/smuggling'
import type { GoodId, Port, Stop } from '../sim/types'
import { IconButton } from './controls'
import { clock, decimal, listed } from './format'
import { Icon } from './Icon'
import { Select } from './Select'
import type { Session } from './session'

const lower = (id: GoodId) => GOODS[id].name.toLowerCase()
export const percent = (chance: number) => `${Math.round(chance * 100)}%`
const signed = (gold: number) => (gold < 0 ? `−${-gold}` : `+${gold}`)

/** Quanto si fida un porto nemico, e cosa cambia al gradino dopo. */
export function Trust({ port }: { port: Port }) {
	const now = standingOf(port)
	const next = nextStanding(port)
	const left = next && next.from - port.contact.trust
	return (
		<p className="trust">
			<b>Fiducia: {now.name}</b>
			<span>
				Compri a +{percent(now.markup)}, vendi a −{percent(now.discount)}. Tratta merce fino a {limitOf(port)} posti di stiva alla volta.
			</span>
			<small>
				{next ? `${left === 1 ? 'Manca 1 consegna riuscita' : `Mancano ${left} consegne riuscite`} per ${next.name}: +${percent(next.markup)} e −${percent(next.discount)}` : 'È il massimo. Se conquisti il porto, produrrà il 10% in più'}
			</small>
		</p>
	)
}

const DOSE_NAMES = ['Poco, un terzo', 'Metà', 'Tutto il possibile']

interface CautionProps {
	stop: Pick<Stop, 'dose' | 'dark'>
	/** Prima c'è un porto del giocatore, dove aspettare il buio. */
	canWait: boolean
	change: (patch: Pick<Stop, 'dose' | 'dark'>) => void
}

/** Le due scelte che cambiano il rischio: quanta merce, e a che ora. */
export function Caution({ stop, canWait, change }: CautionProps) {
	const dose = DOSES.reduce((best, d, i) => (Math.abs(d - doseOf(stop)) < Math.abs(DOSES[best] - doseOf(stop)) ? i : best), 0)
	return (
		<div className="caution">
			<label>
				Quanta merce
				<Select label="Quanta merce trattare" value={dose} options={DOSE_NAMES.map((label, value) => ({ value, label }))} change={i => change({ dose: DOSES[i] })} />
			</label>
			<label>
				Quando arriva
				<Select
					label="Quando arrivare nel porto nemico"
					value={stop.dark && canWait ? 'dark' : 'any'}
					options={[
						{ value: 'any', label: 'A qualsiasi ora' },
						...(canWait ? [{ value: 'dark', label: 'Solo di notte' }] : []),
					]}
					change={when => change({ dark: when === 'dark' })}
				/>
			</label>
		</div>
	)
}

/** I numeri di uno scambio: costo, ricavo e rischio. */
export function DealLines({ deal: { buys, sells, day, night }, dark }: { deal: Deal; dark: boolean }) {
	const atStake = [...sells, ...(buys ? [buys] : [])].reduce((sum, { units, price }) => sum + units * price, 0)
	return (
		<div className="deal-lines">
			{buys && (
				<span>
					<Icon name={buys.good} size={24} />
					<span>
						Compri {decimal(buys.units)} {lower(buys.good)} a {decimal(buys.price)}
					</span>
					<b className="bad">−{Math.ceil(buys.units * buys.price)} oro</b>
				</span>
			)}
			{sells.filter(s => s.units >= 1).map(({ good, units, price }) => (
				<span key={good}>
					<Icon name={good} size={24} />
					<span>
						Vendi {decimal(Math.floor(units))} {lower(good)} a {decimal(price)}
					</span>
					<b className="good">+{Math.floor(Math.floor(units) * price)} oro</b>
				</span>
			))}
			<span>
				<Icon name="danger" size={24} />
				<span>
					Rischio di essere scoperto
					<small>se succede perde circa {Math.round(atStake)} oro</small>
				</span>
				<b className={dark ? '' : 'bad'}>{dark ? `${percent(night)}, di notte` : `${percent(day)} di giorno, ${percent(night)} di notte`}</b>
			</span>
		</div>
	)
}

/** Il giro intero in una riga: spesa, incasso e ciò che resta. */
function Total({ told: { paid, earned, later } }: { told: Forecast }) {
	return (
		<p className="total">
			<Icon name="gold" size={24} />
			<span>
				A ogni giro circa <b className={earned < paid ? 'bad' : 'good'}>{signed(earned - paid)} oro</b>
				{later > 0 && <small>più circa {later} quando il tuo porto avrà lavorato la merce</small>}
				{earned + later < paid && <small>Spendi più di quanto incassi: conviene per avere la merce, non per l'oro</small>}
			</span>
		</p>
	)
}

/** Prima di far partire il contrabbando: tutto ciò che costa, rende e può andare storto. */
export function DealSheet({ session }: { session: Session }) {
	const offer = session.offer
	if (!offer) return null
	const { good, port, from, to, stop, canWait, told, seconds, chance, chases } = offer
	const dark = !!stop.dark && canWait
	return (
		<>
			<p className="lead">
				<b>
					{GOODS[good].name}: {from.name} ► {to.name}
				</b>
				<br />
				{port.name} è nemico: il mercantile {port === from ? 'compra' : 'vende'} di nascosto, in una cala lontana dal molo.
			</p>
			{told.deals.map(deal => (
				<DealLines key={deal.portId} deal={deal} dark={deal.portId === port.id && dark} />
			))}
			{!told.deals.length && <p className="lead bad">Con le altre tappe di questa rotta lo scambio non avviene.</p>}
			<Total told={told} />
			<p className="lead with-icon">
				<Icon name="clock" size={22} /> {clock(seconds)} a giro, {percent(chance)} senza attacchi in mare
			</p>
			<Caution stop={stop} canWait={canWait} change={session.setCaution} />
			<p className="peril">
				<b>Se lo scoprono</b> perde il carico e l'oro speso: fino a circa {told.stake} oro. La fiducia cala
				{chases ? ' e le navi di guardia lo inseguono: di solito scappa, ma può prendere colpi' : ''}.
			</p>
			<div className="actions stay">
				<IconButton icon="check" label="Conferma il contrabbando" fire act={session.confirmOffer} disabled={!told.deals.length}>
					Conferma
				</IconButton>
				<IconButton icon="close" label="Lascia la rotta com'era" act={() => session.startPick(null)}>
					Annulla
				</IconButton>
			</div>
			<Trust port={port} />
			<p className="lead">
				Dopo ogni scambio il mercantile lascia al porto il tempo di rifornirsi, prima di tornare. Carichi piccoli e di notte (dalle {DUSK_HOUR} alle {DAWN_HOUR}) si notano meno. Se attacchi il porto la fiducia si azzera. A gioco chiuso il contrabbando si ferma.
			</p>
		</>
	)
}

/** Cosa vende e cosa compra di nascosto un porto nemico, con i suoi prezzi. */
export function Bazaar({ port, session }: { port: Port; session: Session }) {
	const known = (list: GoodId[]) => list.filter(id => session.goods.includes(id))
	return (
		<p className="lead">
			Vende {listed(known(offersOf(port)).map(id => `${lower(id)} a ${decimal(smuggledCost(id, port))}`))}. Compra {listed(known(wantsOf(port)).map(id => `${lower(id)} a ${decimal(smuggledPrice(id, port))}`))}.
		</p>
	)
}
