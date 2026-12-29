import { Pace } from './pace'
import { peak, Probe, tell, typical } from './probe'
import { Director, type Pose } from './director'
import { Voyage } from './voyage'
import type { Game } from '../sim/game'
import type { Point } from '../sim/types'
import type { View } from '../render/view'
import { presetOf } from '../render/quality'

/** La legge anche `public/diagnosi.html`. */
const REPORT_KEY = 'arrg2.stress'
/** Scatti e scene più pesanti in cima al rapporto. */
const WORST = 10
/** Secondi di ogni passo dell'andamento. */
const STRIDE = 10

interface Measure {
	name: string
	/** Vista dalla telecamera libera, non come si vede giocando. */
	cinema: boolean
	fps: number
	/** Millisecondi di un fotogramma tipico: calcoli del gioco e scheda video. */
	work: number
	gpu: number | null
	/** Il più lento tra calcoli e scheda video, nel fotogramma più pesante su venti: è il limite che la scena può reggere. */
	limit: number
}

/** Fotogrammi al secondo a cui si punta: 60 è il minimo, 120 l'ideale. */
const GOALS = [60, 70, 120]
const holds = ({ limit }: Measure, goal: number) => limit <= 1000 / goal

const load = ({ work, gpu }: Measure) => Math.max(work, gpu ?? 0)
/** Quanto margine resta: lo schermo non mostra più fotogrammi dei suoi, ma il tempo speso dice quanti ne reggerebbe il gioco. */
const room = (m: Measure) => `reggerebbe ${Math.min(999, Math.floor(1000 / m.limit))} fps (${GOALS.map(goal => `${goal} ${holds(m, goal) ? 'sì' : 'no'}`).join(', ')})`
const cost = ({ work, gpu }: Measure) => `calcoli ${work.toFixed(1)} ms${gpu === null ? '' : `, scheda video ${gpu.toFixed(1)} ms`}`

/**
 * Stress test: un viaggio filmato sempre uguale, con la grafica al massimo, che passa per tutto ciò che pesa.
 * Il viaggio lo decide `Voyage`, qui si muove la telecamera e si misura. Il rapporto si riscrive ogni secondo,
 * quindi dopo una caduta l'ultima riga dice dov'era.
 */
export class Stress {
	private readonly voyage: Voyage
	private readonly director: Director
	/** L'inquadratura della telecamera libera, null se si guarda come nel gioco. */
	private pose: Pose | null = null
	private readonly about: string[]
	private readonly lines: string[] = []
	private readonly measures: Measure[] = []
	private readonly pace = new Pace()
	private readonly probe: Probe
	private scene = 0
	/** Secondi veri e calcoli dei fotogrammi della scena in corso. */
	private times: number[] = []
	private works: number[] = []
	/** Fotogrammi e secondi veri di ogni passo dell'andamento. */
	private readonly strides: { frames: number; seconds: number }[] = []
	/** Il punto di mare al centro dello schermo nel fotogramma prima. */
	private middle: Point | null = null
	private written = 0
	private outcome = ''
	/** Quante volte la pagina è finita in secondo piano: quel tempo non conta. */
	private hidden = 0
	private away = false

	constructor(game: Game, private readonly view: View, card: string, hertz: number, from = 0) {
		this.voyage = new Voyage(game)
		this.voyage.skip(from)
		this.scene = this.voyage.scene
		this.director = new Director(this.voyage, view)
		this.probe = new Probe(view)
		view.steady = true
		view.autoCenter = false
		this.about = [
			card,
			`Browser: ${navigator.userAgent}`,
			`Stress test del ${new Date().toLocaleString('it-IT')}, versione ${import.meta.url.split('/').pop()}`,
			`Viaggio: partita apposta, sempre la stessa, ${this.voyage.scenes.length} scene in ${this.voyage.seconds} secondi`,
			...(from ? [`Cominciato dal secondo ${from}: non è un viaggio intero`] : []),
			`Grafica: ${presetOf(view.graphics) ?? 'su misura'} (${Object.entries(view.graphics).map(([key, value]) => `${key} ${Number(value)}`).join(', ')}), risoluzione ${view.renderer.getPixelRatio().toFixed(2)} fissa`,
			`Schermo: ${hertz} fotogrammi al secondo, di più non se ne possono vedere`,
			`Finestra: ${innerWidth}x${innerHeight}, pixel per punto ${devicePixelRatio}, ${navigator.hardwareConcurrency} processori${'deviceMemory' in navigator ? `, ${navigator.deviceMemory} GB di memoria o più` : ''}`,
		]
		view.renderer.domElement.addEventListener('webglcontextlost', () => this.end(`SCHEDA VIDEO PERSA durante: ${this.where}`))
		document.addEventListener('visibilitychange', this.vanished)
		this.film()
		this.write()
	}

	private readonly vanished = () => {
		if (!document.hidden) return
		this.hidden++
		this.away = true
	}

	private get where() {
		const { voyage, pose } = this
		const at = voyage.mapOpen ? voyage.mapShot : pose ?? voyage.shot
		return `${voyage.scenes[voyage.scene].name}, secondo ${voyage.into.toFixed(1)}, ${voyage.mapOpen ? 'mappa ' : ''}${voyage.tell(at)}`
	}

	/** Che scena è e quanto manca, per chi guarda. */
	get caption() {
		const { scenes, seconds, time } = this.voyage
		const left = Math.max(0, Math.ceil(seconds - time))
		return `Stress test ${this.scene + 1}/${scenes.length}: ${scenes[this.scene].name}, ancora ${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}`
	}

	get running() {
		return !this.outcome
	}

	/** Prima di ogni fotogramma del gioco, coi secondi veri dall'ultimo: manda avanti il viaggio e la telecamera. */
	step(real: number) {
		if (this.outcome) return
		const { voyage } = this
		if (this.away) {
			// Il primo fotogramma dopo una pausa dura quanto la pausa.
			this.away = false
			this.middle = null
			this.probe.frame(0)
		} else {
			this.probe.frame(real * 1000)
			this.pace.frame(real, voyage.scenes[this.scene].pans && !voyage.mapOpen ? this.shift() : null)
			this.times.push(real)
			const stride = (this.strides[Math.floor(voyage.time / STRIDE)] ??= { frames: 0, seconds: 0 })
			stride.frames++
			stride.seconds += real
			voyage.advance(real)
		}
		if (voyage.scene !== this.scene) {
			this.close()
			const { film, cut } = voyage.scenes[voyage.scene]
			if (film || cut) this.view.cut()
		}
		if (voyage.done) {
			this.close()
			return this.end('viaggio finito, nessuna interruzione')
		}
		this.film()
		if (performance.now() - this.written > 1000) this.write()
	}

	private film() {
		const { view, voyage } = this
		if (view.mapOpen !== voyage.mapOpen) view.toggleMap()
		if (voyage.mapOpen) view.lookAt(voyage.mapShot, voyage.mapShot.height)
		this.pose = this.director.pose()
		const { shot } = voyage
		if (this.pose) view.film(this.pose, this.pose.height, this.pose)
		else {
			view.absent.clear()
			view.film(shot, shot.height)
		}
	}

	/** Di quanti pixel si è spostata la scena dall'ultimo fotogramma. */
	private shift() {
		const { view, middle } = this
		const [x, y] = [innerWidth / 2, innerHeight / 2]
		const was = middle && view.toScreen(middle)
		this.middle = view.seaAt(x, y)
		return was ? Math.hypot(was.x - x, was.y - y) : null
	}

	worked(ms: number) {
		if (this.outcome) return
		this.pace.worked(ms)
		this.works.push(ms)
		this.probe.worked(this.where, ms)
	}

	/** Disegna, misurando la scheda video. */
	draw(render: () => void) {
		if (this.outcome) render()
		else this.voyage.between(() => this.probe.draw(render))
	}

	/** Una scena è finita: si scrive quanto è costata. */
	private close() {
		const { name } = this.voyage.scenes[this.scene]
		const seconds = this.times.reduce((sum, t) => sum + t, 0)
		const measure = { name, cinema: !!this.voyage.scenes[this.scene].film, fps: this.times.length / (seconds || 1), work: typical(this.works), gpu: this.probe.gpuTime, limit: Math.max(0.1, peak(this.works), this.probe.gpuPeak ?? 0) }
		this.measures.push(measure)
		const { render, memory, programs } = this.view.renderer.info
		this.lines.push(
			`${this.scene + 1}. ${name}${measure.cinema ? ' (cinematografica)' : ''}: ${this.pace.take()}; ${render.calls} disegni, ${Math.round(render.triangles / 1000)} mila triangoli, ${memory.geometries} forme, ${memory.textures} texture, ${programs?.length ?? 0} shader`,
			...this.probe.take().map(line => `   ${line}`),
		)
		this.times = []
		this.works = []
		this.middle = null
		this.scene = this.voyage.scene
	}

	stop = () => this.end(`fermato a mano: ${this.where}`)

	private end(outcome: string) {
		if (this.outcome) return
		this.outcome = outcome
		this.probe.stop()
		document.removeEventListener('visibilitychange', this.vanished)
		this.write()
	}

	private write() {
		this.written = performance.now()
		try {
			localStorage.setItem(REPORT_KEY, this.report())
		} catch {
			// Memoria piena: il rapporto resta comunque sullo schermo.
		}
	}

	/** La prima e l'ultima scena sono la stessa: se la seconda volta è più lenta, il dispositivo si è scaldato. */
	private heat() {
		const { measures } = this
		if (measures.length < this.voyage.scenes.length) return []
		const [cold, hot] = [measures[0], measures[measures.length - 1]]
		const slower = Math.round((load(hot) / load(cold) - 1) * 100)
		return [
			`all'inizio: ${Math.round(cold.fps)} fps, ${cost(cold)}`,
			`alla fine: ${Math.round(hot.fps)} fps, ${cost(hot)}`,
			`${Math.abs(slower) < 10 ? 'non rallenta scaldandosi' : slower > 0 ? `rallenta del ${slower}%` : `alla fine è più veloce del ${-slower}%`}`,
		]
	}

	private goals() {
		const played = this.measures.filter(m => !m.cinema)
		const blind = played.some(m => m.gpu === null) ? ['(il browser non dice il tempo della scheda video: contano solo i calcoli)'] : []
		return played.length ? [...GOALS.map(goal => `${goal} fps stabili: ${played.filter(m => holds(m, goal)).length} scene su ${played.length}`), ...blind] : []
	}

	report = () => {
		const { jerks } = this.probe
		const worst = [...jerks].sort((a, b) => b.ms - a.ms).slice(0, WORST)
		const heavy = (cinema: boolean) => this.measures.filter(m => m.cinema === cinema).sort((a, b) => b.limit - a.limit).map(m => `${m.limit.toFixed(1)} ms, ${m.name}: ${Math.round(m.fps)} fps, ${room(m)}; di solito ${cost(m)}`)
		const part = (title: string, lines: string[]) => (lines.length ? ['', title, ...lines] : [])
		return [
			...this.about,
			this.outcome ? `Esito: ${this.outcome}` : `In corso adesso: ${this.where}`,
			...(this.hidden ? [`Attenzione: la pagina è finita in secondo piano ${this.hidden} volte`] : []),
			...part('== OBIETTIVI, SOLO SCENE COME NEL GIOCO ==', this.goals()),
			...part('== SCENE COME NEL GIOCO, DALLA PIÙ PESANTE (16,7 ms = 60 fps, 14,3 = 70, 8,3 = 120) ==', heavy(false)),
			...part('== SCENE CINEMATOGRAFICHE, DALLA PIÙ PESANTE (angoli e distanze che giocando non si vedono) ==', heavy(true)),
			...part(`== SCATTI PEGGIORI (${jerks.length} oltre 50 ms) ==`, worst.map(tell)),
			...part('== LA STESSA SCENA A FREDDO E A CALDO ==', this.heat()),
			...part(`== FPS OGNI ${STRIDE} SECONDI DI VIAGGIO ==`, this.strides.length ? [Array.from(this.strides, s => (s ? Math.round(s.frames / (s.seconds || 1)) : '-')).join(' ')] : []),
			...part('== UNA SCENA ALLA VOLTA ==', this.lines),
		].join('\n')
	}
}

/** Quanti fotogrammi al secondo mostra lo schermo, misurati senza disegnare nulla. */
export async function refreshRate() {
	const beats: number[] = []
	let last = 0
	for (let i = 0; i < 45 && !document.hidden; i++) {
		const now = await new Promise<number>(done => requestAnimationFrame(done))
		if (last) beats.push(now - last)
		last = now
	}
	return beats.length ? Math.round(1000 / typical(beats)) : 60
}
