import { mix, smooth } from './sculpt'

/** Il passo: dove sta ogni piede mentre il corpo avanza. Le misure sono per una persona di taglia 1. */

/** Dall'anca al ginocchio, e dal ginocchio alla caviglia. */
export const THIGH = 0.41
export const SHIN = 0.39
/** Il piede visto dalla caviglia: quanto sta alta, dove finisce il tallone, dove si piegano le dita e quanto sono lunghe. */
export const ANKLE = 0.09
export const HEEL = 0.075
export const BALL = 0.1
export const TOES = 0.08
/** Metà di quanto un piede resta indietro mentre appoggia, al massimo: oltre, si corre e ci si stacca da terra. */
const REACH = 0.34
const DUTY = 0.62

/** Chi cammina. Il passo nasce dai metri fatti davvero, così il piede a terra resta dov'è. */
export class March {
	/** A che punto è il passo, in giri: due appoggi per giro. */
	phase = 0
	/** Quanto un piede arriva davanti all'anca: 0 da fermo. */
	reach = 0
	/** Parte del giro in cui un piede sta a terra. Sotto la metà si corre. */
	duty = DUTY
	private speed = 0

	/** `far` sono i metri fatti in questo istante. */
	step(far: number, dt: number, size: number) {
		if (dt <= 0) return
		const own = far / size
		this.speed += (own / dt - this.speed) * Math.min(1, dt * 12)
		// Più si va svelti, più il passo si allunga.
		const stride = 0.5 + 0.5 * this.speed
		this.duty = Math.min(DUTY, (REACH * 2) / stride)
		this.phase = (this.phase + own / stride) % 1
		const still = smooth(0.02, 0.2, this.speed)
		this.reach = ((stride * this.duty) / 2) * still
	}
}

export interface Foot {
	/** La caviglia: avanti rispetto all'anca, e da terra. */
	z: number
	y: number
	/** Quanto il piede guarda in giù: negativo se la punta sta su. */
	tip: number
	/** Quanto le dita sono piegate in su rispetto al piede. */
	bend: number
}

/**
 * Le misure vengono da camminate vere, registrate con sensori sulle scarpe (Dadashi e altri, Sensors 2014, più di mille adulti):
 * il tallone tocca terra con la punta su di 24 gradi, l'appoggio dura il 62% del giro, il tallone sale fino a 29 centimetri,
 * la punta sfiora il suolo a 2 centimetri a metà del volo e risale a 13 prima di toccare.
 */
const STRIKE = 0.42
const PUSH_OFF = 1.02
/** Fin qui le dita restano piatte a terra; poi si stacca anche la punta. */
const CURL = 0.68
/** Parti dell'appoggio: il piede si è appena steso, e il tallone comincia a salire. */
const FLAT = 0.16
const LIFT = 0.52
/** In volo: l'inclinazione del piede e l'aria sotto la suola, a tempi scelti sulle curve misurate. */
const PITCH: [number, number][] = [[0, PUSH_OFF], [0.1, 1.1], [0.28, 0.82], [0.46, 0.34], [0.62, -0.02], [0.8, -0.3], [0.92, -STRIKE], [1, -STRIKE]]
const CLEAR: [number, number][] = [[0, 0], [0.18, 0.052], [0.32, 0.055], [0.52, 0.026], [0.68, 0.03], [0.85, 0.028], [1, 0]]

/** Una curva liscia che passa da tutti i punti. */
function curve(keys: [number, number][], k: number) {
	let i = 0
	while (i < keys.length - 2 && k > keys[i + 1][0]) i++
	const slope = (j: number) => (j <= 0 || j >= keys.length - 1 ? 0 : (keys[j + 1][1] - keys[j - 1][1]) / (keys[j + 1][0] - keys[j - 1][0]))
	const [[a, from], [b, to]] = [keys[i], keys[i + 1]]
	return hermite(from, to, slope(i) * (b - a), slope(i + 1) * (b - a), (k - a) / (b - a))
}
const hermite = (a: number, b: number, va: number, vb: number, t: number) => a + (b - a) * t * t * (3 - 2 * t) + va * t * (1 - t) ** 2 - vb * t * t * (1 - t)

/** Un piede a un punto del suo giro. A terra rotola: tallone, pianta, dita; intanto va indietro quanto il corpo va avanti. */
export function footAt(turn: number, { reach, duty }: Pick<March, 'reach' | 'duty'>, out: Foot) {
	const s = ((turn % 1) + 1) % 1
	const pace = Math.min(1, reach / REACH)
	if (s < duty) return stand(s / duty, reach, pace, out)
	const k = (s - duty) / (1 - duty)
	// Si parte e si arriva alla velocità che il piede ha a terra: niente strappi quando si stacca e quando tocca.
	const from = stand(1, reach, pace, out).z
	const speed = ((from - stand(0.98, reach, pace, out).z) / 0.02 / duty) * (1 - duty)
	const to = stand(0, reach, pace, out).z
	out.z = hermite(from, to, speed, -2 * reach * (1 - duty) / duty * 0.6, k)
	out.tip = curve(PITCH, k) * pace
	out.bend = CURL * pace * (1 - smooth(0, 0.35, k))
	out.y = curve(CLEAR, k) * pace + ankleOver(out)
	return out
}

/** Quanto sta alta la caviglia se il punto più basso della suola tocca terra. */
function ankleOver({ tip, bend }: Foot) {
	const [sin, cos] = [Math.sin(tip), Math.cos(tip)]
	const ball = ANKLE * cos + BALL * sin
	return Math.max(ANKLE * cos - HEEL * sin, ball, ball + TOES * Math.sin(tip - bend))
}

/** L'appoggio, da 0 quando tocca il tallone a 1 quando si stacca la punta. */
function stand(k: number, reach: number, pace: number, out: Foot) {
	const lift = smooth(LIFT, 1.04, k)
	out.tip = k < LIFT ? -STRIKE * pace * (1 - smooth(-0.04, FLAT, k)) : PUSH_OFF * pace * lift * 1.02
	out.bend = Math.max(0, Math.min(out.tip, CURL * pace))
	const [sin, cos] = [Math.sin(out.tip), Math.cos(out.tip)]
	const middle = reach * (1 - 2 * k)
	// Prima si gira sul tallone, poi sulla pianta, e alla fine sulla punta delle dita.
	if (out.tip < 0) out.z = middle - HEEL + HEEL * cos - ANKLE * sin
	else out.z = middle + BALL + TOES * (1 - Math.cos(out.tip - out.bend)) - BALL * cos + ANKLE * sin
	out.y = ankleOver(out)
	return out
}

/** Quanto sta alta l'anca: camminando si sale sulla gamba dritta, correndo ci si affonda. */
export function hipAt({ phase, reach, duty }: Pick<March, 'phase' | 'reach' | 'duty'>) {
	const leg = THIGH + SHIN - 0.004
	const pace = Math.min(1, reach / REACH)
	// Con un tallone già a terra davanti e la punta che spinge dietro non serve scendere molto; a metà passo il ginocchio cede appena.
	const low = Math.sqrt(leg * leg - reach * reach * 0.96) + ANKLE + 0.024 * pace
	const high = leg + ANKLE - 0.012 * pace
	const run = smooth(0.54, 0.44, duty)
	return mix(low, high, 0.5) - 0.02 * run + ((high - low) / 2) * (1 - 2 * run) * Math.cos(4 * Math.PI * (phase - duty / 2))
}

/** Le gambe di una bestia fanno lo stesso, ma tutte d'un pezzo: `lean` è l'angolo, `long` quanto si allunga o si piega. */
export const HOOF_REACH = 0.34
const HOOF_DUTY = 0.64
/** Metri per un giro completo delle zampe, per una bestia di taglia 1. */
export const TROT = (HOOF_REACH * 2) / HOOF_DUTY
export function hoofAt(turn: number, leg: number, gait: number) {
	const s = ((turn % 1) + 1) % 1
	const down = s < HOOF_DUTY
	const k = down ? s / HOOF_DUTY : (s - HOOF_DUTY) / (1 - HOOF_DUTY)
	const z = HOOF_REACH * gait * (down ? 1 - 2 * k : 2 * smooth(0, 1, k) - 1)
	const y = leg - (down ? 0 : Math.sin(Math.PI * k) * 0.14 * gait)
	return { lean: Math.atan2(z, y), long: Math.hypot(z, y) / leg }
}
