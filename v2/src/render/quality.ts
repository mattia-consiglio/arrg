/** Bordi morbidi: spenti, normali, massimi. */
export type Smoothing = 0 | 1 | 2
/** Tre gradini, dal più leggero al più ricco. */
export type Step = 0 | 1 | 2

/** Tutto ciò che si può regolare della grafica. */
export interface Quality {
	/** Quanti particolari hanno le cose piccole sullo schermo o ai suoi bordi. */
	detail: Step
	/** Spente, semplici, precise. */
	shadows: Step
	/** Mare semplice, normale, o con creste di schiuma e riflessi del sole. */
	sea: Step
	/** Di notte persone, case e alberi fermano la luce di ogni lampada. */
	lampShadows: boolean
	/** Tanti punti quanti ne ha lo schermo, fino a due per ogni punto della pagina. */
	sharp: boolean
	smoothing: Smoothing
	/** Nebbia a strati sul mare mai visto, invece di un velo piatto. */
	cubeFog: boolean
	/** Fumo, schegge e scintille in quantità. */
	richEffects: boolean
}

export const LIGHT: Quality = { detail: 0, shadows: 0, sea: 0, lampShadows: false, sharp: false, smoothing: 0, cubeFog: false, richEffects: false }
export const NORMAL: Quality = { detail: 1, shadows: 2, sea: 1, lampShadows: true, sharp: true, smoothing: 1, cubeFog: true, richEffects: true }
export const FULL: Quality = { detail: 2, shadows: 2, sea: 2, lampShadows: true, sharp: true, smoothing: 2, cubeFog: true, richEffects: true }

/** Scelte pronte. Ogni voce resta regolabile da sola. */
export const PRESETS: { name: string; set: Quality }[] = [
	{ name: 'Leggera', set: LIGHT },
	{ name: 'Media', set: { ...NORMAL, detail: 0, shadows: 1, lampShadows: false } },
	{ name: 'Normale', set: NORMAL },
	{ name: 'Massima', set: FULL },
]

const KEYS = Object.keys(NORMAL) as (keyof Quality)[]

/** Le sole voci della grafica, prese da impostazioni che ne hanno anche altre. */
export const qualityOf = (from: Quality) => Object.fromEntries(KEYS.map(key => [key, from[key]])) as unknown as Quality

/** Il nome della scelta pronta in uso, null se qualche voce è stata cambiata a mano. */
export const presetOf = (quality: Quality) => PRESETS.find(({ set }) => KEYS.every(key => quality[key] === set[key]))?.name ?? null

/** Chi aveva già scelto la grafica quando le voci erano meno ritrova la stessa. */
export function fromOlder(saved: Partial<Quality>): Partial<Quality> {
	if (saved.detail !== undefined || saved.richEffects === undefined) return {}
	const { detail, shadows, sea, lampShadows, sharp } = !saved.richEffects ? LIGHT : saved.smoothing === 2 ? FULL : NORMAL
	return { detail, shadows, sea, lampShadows, sharp }
}
