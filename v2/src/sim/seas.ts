import { COMMON_IDS, FAR_GOODS, GOOD_IDS, GOODS, isAmmo, isSold, SUPPLY_IDS, WATER_PRICE } from './data'
import { BALLS_PER_INGOT } from './ammo'
import { buildsWith } from './materials'
import { DAY, isNight } from './monsters'
import { NIGHT_PACE } from './production'
import { nextRandom } from './random'
import { seaAt } from './chart'
import type { GoodId, Point, Port, RareId, Sea, Ship, Step, World } from './types'

/** La regola speciale di un mare: `night` è sempre notte, `dry` non ha quasi acqua dolce, `beasts` è pieno di mostri. */
export type SeaRule = 'night' | 'dry' | 'beasts'

export interface SeaInfo {
	number: number
	name: string
	/** Quanti livelli in più hanno nemici, difese e mostri rispetto al primo mare. */
	rise: number
	rule: SeaRule | null
	/** Cosa si trova di diverso, a parole. */
	about: string
	/** Merce che lasciano i mostri solo in questo mare. */
	rare: RareId | null
	/** Chi comanda. Batterlo apre il mare successivo. */
	admiral: string
}

/** I mari della campagna: battuto l'ultimo ammiraglio la storia finisce, e si aprono i mari ignoti. */
export const CAMPAIGN = 3
const RISE = 5
/** Oltre la campagna si sale più piano. */
const RISE_BEYOND = 3
/** Porti da possedere perché l'ammiraglio si faccia vedere. */
export const BOSS_PORTS = 8

const STORY: Pick<SeaInfo, 'name' | 'about' | 'admiral'>[] = [
	{ name: 'Mare di Casa', about: 'Da qui comincia tutto', admiral: 'Capitan Malora' },
	{ name: 'Mare dei Corsari', about: 'Nemici più forti. Qui crescono il cotone e si scava oro grezzo', admiral: 'la Vedova Scarlatta' },
	{ name: "Mare dell'Ammiraglio", about: "L'ultimo della campagna: chi lo prende comanda i sette mari", admiral: "l'Ammiraglio Teschio d'Oro" },
]
const RULES: Record<SeaRule, { names: string[]; about: string; rare: RareId }> = {
	night: { names: ['Mare senza Alba', 'Mare della Luna Ferma', 'Acque Nere'], about: 'È sempre notte: i mostri più forti non dormono mai', rare: 'moon' },
	dry: { names: ['Mare di Sale', 'Mare della Sete', 'Acque Amare'], about: "L'acqua dolce è rara e cara: parti con la stiva piena", rare: 'salt' },
	beasts: { names: ['Mare dei Leviatani', 'Fossa dei Mostri', 'Acque Affamate'], about: 'Covi di mostri ovunque: le rotte vanno scortate', rare: 'bone' },
}
const RULE_ORDER: SeaRule[] = ['night', 'dry', 'beasts']
const ADMIRALS = ['Ossa di Corallo', 'la Dama di Nebbia', 'Capitan Senzavento', 'il Gemello Affogato', 'Madre Tempesta', 'Barba di Sale']

export function seaOf(number: number): SeaInfo {
	const story = STORY[number - 1]
	if (story) return { number, ...story, rise: (number - 1) * RISE, rule: null, rare: null }
	const beyond = number - CAMPAIGN - 1
	const rule = RULE_ORDER[beyond % RULE_ORDER.length]
	const { names, about, rare } = RULES[rule]
	const lap = Math.floor(beyond / RULE_ORDER.length)
	return {
		number,
		name: lap < names.length ? names[lap] : `${names[lap % names.length]} ${lap + 1}`,
		rise: (CAMPAIGN - 1) * RISE + (beyond + 1) * RISE_BEYOND,
		rule,
		about,
		rare,
		admiral: ADMIRALS[beyond % ADMIRALS.length],
	}
}

/** La mappa di un mare nasce da quella del primo. */
export const mapOfSea = (from: number, number: number) => Math.floor(nextRandom({ seed: from * 31 + number * 7919 }) * 2 ** 31) | 0

/** L'ora che si vede in cielo: dove è sempre notte il tempo passa ma il sole non sorge. */
export const skyTime = (time: number, { rule }: Pick<SeaInfo, 'rule'>) => (rule === 'night' ? DAY * 0.82 : time)
export const nightIn = (time: number, sea: Pick<SeaInfo, 'rule'>) => isNight(skyTime(time, sea))

/** Il mare in cui sta un punto. Oltre i confini del mondo vale il primo. */
export const seaIn = ({ seas }: Pick<World, 'seas'>, p: Point): Sea => seas[seaAt(p) - 1] ?? seas[0]

/** Quanto si lavora a una certa ora. Dove il sole non sorge mai si fanno i turni, e il ritmo non cala. */
export const paceIn = (time: number, sea: Pick<SeaInfo, 'rule'>) => (sea.rule !== 'night' && nightIn(time, sea) ? NIGHT_PACE : 1)

type PortPlan = Omit<Port, 'far' | 'sea' | 'name' | 'chest' | 'stock' | 'levels' | 'truceUntil' | 'garrison' | 'share' | 'crafts' | 'refit' | 'shelf' | 'goal' | 'workshop' | 'pace' | 'quality' | 'buys' | 'sells'>

/** Dal secondo mare in poi alcuni porti lavorano cotone e oro invece della canna da zucchero. */
const FAR_PORTS: Record<number, Partial<PortPlan>> = {
	10: {
		specialty: { name: 'Cotonificio', effect: 'Campi di cotone, da tessere in tela sul posto' },
		prices: {},
		makes: { good: 'cotton', perMinute: 14 },
		step: { from: { cotton: 2 }, to: 'cloth', perMinute: 3.5 },
	},
	4: {
		specialty: { name: "Faro e miniera d'oro", effect: "Zona sicura più grande, e un filone d'oro grezzo" },
		makes: { good: 'nugget', perMinute: 4 },
		turns: null,
		step: { from: { nugget: 2 }, to: 'bullion', perMinute: 1.6 },
		storeSize: 120,
	},
	9: {
		specialty: { name: 'Gioielleria', effect: "I lingotti d'oro diventano gioielli, che valgono una fortuna" },
		prices: {},
		turns: { from: 'bullion', to: 'jewel', ratio: 2, perMinute: 1.2 },
	},
}

/**
 * Cosa compra e cosa vende un porto. Le provviste girano ovunque, e i trofei dei mostri trovano sempre un
 * collezionista. Per il resto compra ciò che lavora, i materiali per crescere e ciò che la sua gente chiede, e vende ciò che produce.
 */
function marketOf(plan: Pick<Port, 'makes' | 'turns' | 'step' | 'demand' | 'far'>): Pick<Port, 'buys' | 'sells'> {
	const { makes, turns, step, demand } = plan
	const own = [makes?.good, turns?.to, step?.to]
	const building = buildsWith(plan).filter(id => !own.includes(id))
	const inputs = [turns?.from, ...(step ? (Object.keys(step.from) as GoodId[]) : [])]
	const made = [makes?.good, turns?.to]
	return {
		buys: GOOD_IDS.filter(id => SUPPLY_IDS.includes(id) || isAmmo(id) || GOODS[id].rare || inputs.includes(id) || building.includes(id) || demand.includes(id)),
		sells: GOOD_IDS.filter(id => SUPPLY_IDS.includes(id) || id === 'ball' || (isSold(id) && made.includes(id))),
	}
}

/** Ciò che un porto può imparare a fare come seconda lavorazione, oltre a quella con cui nasce. */
const BALLS: Step = { from: { ingot: 1 / BALLS_PER_INGOT }, to: 'ball', perMinute: 48 }
const GUNS: Step = { from: { ingot: 4 }, to: 'cannon', perMinute: 0.5 }
const BISCUITS: Step = { from: { flour: 1 }, to: 'biscuit', perMinute: 3 }

/** Le palle di cannone si possono fare ovunque arrivino lingotti, i cannoni solo dove c'è un cantiere, le gallette dove nasce la farina. */
function craftsOf({ step, turns, shipyard }: PortPlan): Step[] {
	const main = turns?.to
	const more = [BALLS, ...(shipyard && main !== 'cannon' ? [GUNS] : []), ...(main === 'flour' ? [BISCUITS] : [])]
	return [...(step ? [step] : []), ...more]
}

/** Cambia la seconda lavorazione di un porto, e con lei ciò che compra. */
export function learn(port: Port, step: Step) {
	port.step = step
	Object.assign(port, marketOf(port))
}

/** Un porto come si presenta in un certo mare. */
export function portInSea(port: PortPlan, { number, rise, rule }: SeaInfo): PortPlan & Pick<Port, 'far' | 'buys' | 'sells' | 'crafts'> {
	const plan = { ...port, far: number > 1, ...(number > 1 ? FAR_PORTS[port.id] : {}) }
	if (rule === 'dry') {
		const spring = plan.makes?.good === 'water'
		plan.prices = { ...plan.prices, water: WATER_PRICE * (spring ? 3 : 6) }
		if (spring) {
			plan.makes = { good: 'water', perMinute: 3 }
			plan.specialty = { name: 'Ultima sorgente', effect: "L'unica acqua dolce di questo mare, e ne esce poca" }
		}
	}
	return {
		...plan,
		...marketOf(plan),
		crafts: craftsOf(plan),
		defence: { ...plan.defence, level: plan.defence.level + rise },
		income: Math.round(plan.income * (1 + rise / 10)),
		chestSize: Math.round(plan.chestSize * (1 + rise / 10)),
	}
}

/** Le merci che si possono comprare o produrre nei mari aperti. */
export const goodsIn = (world: World): GoodId[] =>
	COMMON_IDS.filter(id => world.seas.some(s => s.open && s.number > 1) || !FAR_GOODS.includes(id))

/** Le navi al servizio dell'ammiraglio stanno attorno a lui. */
export const inSuite = (ship: Ship, boss: Ship) => ship.owner === 'enemy' && ship.guards === null && Math.hypot(ship.home.x - boss.home.x, ship.home.z - boss.home.z) < 40
