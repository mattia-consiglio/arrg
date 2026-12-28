import { mix, smooth } from './sculpt'

/** Il passo: dove sta ogni piede mentre il corpo avanza. Le misure sono per una persona di taglia 1. */

/** Dall'anca al ginocchio, e dal ginocchio alla caviglia. */
export const THIGH = 0.41
export const SHIN = 0.39
/** Quanto sta alta la caviglia con il piede a terra, e quanto la punta le sta davanti. */
export const ANKLE = 0.09
const TOE = 0.17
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
	/** Quanto la punta guarda in giù. */
	tip: number
}

/** Un piede a un punto del suo giro: prima appoggia e va indietro quanto il corpo va avanti, poi si alza e torna davanti. */
export function footAt(turn: number, { reach, duty }: Pick<March, 'reach' | 'duty'>, out: Foot) {
	const s = ((turn % 1) + 1) % 1
	const pace = reach / REACH
	const rise = 0.56 * pace
	if (s < duty) {
		const k = s / duty
		// La punta resta ferma a terra: nell'ultimo tratto si alza solo il tallone.
		out.tip = rise * smooth(0.6, 1, k) - 0.22 * pace * (1 - smooth(0, 0.18, k))
		const toe = reach * (1 - 2 * k) + TOE
		if (out.tip >= 0) {
			out.z = toe - TOE * Math.cos(out.tip) + ANKLE * Math.sin(out.tip)
			out.y = TOE * Math.sin(out.tip) + ANKLE * Math.cos(out.tip)
		} else {
			// Si arriva di tallone.
			out.z = toe - TOE
			out.y = ANKLE
		}
		return out
	}
	const k = (s - duty) / (1 - duty)
	const from = -reach + TOE * (1 - Math.cos(rise)) + ANKLE * Math.sin(rise)
	out.z = mix(from, reach, smooth(0, 0.94, k))
	out.y = mix(TOE * Math.sin(rise) + ANKLE * Math.cos(rise), ANKLE, smooth(0, 1, k)) + Math.sin(Math.PI * k ** 0.7) * 0.055 * pace
	out.tip = mix(rise, -0.22 * pace, smooth(0.1, 0.9, k))
	return out
}

/** Quanto sta alta l'anca: camminando si sale sulla gamba dritta, correndo ci si affonda. */
export function hipAt({ phase, reach, duty }: Pick<March, 'phase' | 'reach' | 'duty'>) {
	const leg = THIGH + SHIN - 0.004
	const low = Math.sqrt(leg * leg - reach * reach) + ANKLE + 0.012 * (reach / REACH)
	const high = leg + ANKLE - 0.004 * (reach / REACH)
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
