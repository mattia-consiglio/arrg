import type { GameEvent, Style } from '../sim/types'
import { ALARMS, another, BATTLE, CALM, frequencyOf, harmonyOf, hitsOf, lengthOf, melodyOf, pitchOf, RELIEFS, timesOf, type Bridge, type Drums, type Tune } from './tunes'

export interface Volumes {
	muted: boolean
	/** Musica ed effetti si spengono anche uno per volta. */
	noMusic?: boolean
	noEffects?: boolean
	/** Da 0 a 1. */
	music: number
	effects: number
}

/** Dove e quanto forte si sente un rumore. */
interface Place {
	gain: number
	pan: number
}

const CENTRE: Place = { gain: 1, pan: 0 }
/** Note preparate in anticipo, così la musica non inciampa quando il gioco rallenta. */
const AHEAD = 0.4
/** Secondi di calma prima che la musica di battaglia finisca: meno, e andrebbe avanti e indietro a ogni virata. */
const CALM_AFTER = 1.2
/** Rumori uguali più vicini di così si fondono in uno. */
const APART = 0.045

type Mood = 'calm' | 'battle'

/** Un pezzo di musica già in scena: un tema oppure un ponte. */
interface Playing {
	/** Che cosa sta suonando, o dove porta il ponte. */
	mood: Mood
	bridge: boolean
	out: GainNode
	start: number
	/** Quando comincia il pezzo dopo. */
	end: number
	/** Secondi tra due punti in cui si può interrompere senza inciampare. */
	step: number
	/** Tutto ciò che c'è da suonare, in ordine, in secondi dall'inizio. */
	score: { at: number; play: (when: number) => void }[]
	next: number
}

/** Mare, effetti e musica, tutti generati al momento: nessun file, e funzionano senza rete. */
export class Sound {
	private context: AudioContext | null = null
	private master!: GainNode
	private music!: GainNode
	private effects!: GainNode
	/** Ingresso dei colpi forti: li satura, così i bassi si sentono anche dalle casse di un telefono. */
	private heavy!: AudioNode
	private noise!: AudioBuffer
	private playing: Playing | null = null
	/** L'ultimo tema suonato per ogni umore: quello dopo è sempre un altro. */
	private readonly last = { calm: -1, battle: -1 }
	private fightLeft = 0
	private readonly heard = new Map<string, number>()

	constructor(private volumes: Volumes) {}

	/** I browser lasciano partire l'audio solo dopo un tocco: va chiamato da lì. */
	wake = () => {
		if (this.volumes.muted) return
		if (!this.context) this.build(new AudioContext())
		if (!document.hidden) void this.context!.resume()
	}

	/** Da muto o in secondo piano l'audio è fermo del tutto e non consuma batteria. */
	sleep = () => {
		if (this.context?.state === 'running') void this.context.suspend()
	}

	set(volumes: Volumes) {
		this.volumes = volumes
		if (volumes.muted) this.sleep()
		else this.wake()
		this.level()
	}

	dispose() {
		void this.context?.close()
		this.context = null
	}

	private level() {
		if (!this.context) return
		const now = this.context.currentTime
		this.music.gain.setTargetAtTime(this.volumes.noMusic ? 0 : this.volumes.music * 0.5, now, 0.05)
		this.effects.gain.setTargetAtTime(this.volumes.noEffects ? 0 : this.volumes.effects * 0.9, now, 0.05)
	}

	/** Costruisce il mixer. Riceve il contesto, così le prove possono usarne uno che non suona. */
	build(context: AudioContext) {
		this.context = context
		const limiter = new DynamicsCompressorNode(context, { threshold: -14, ratio: 6, attack: 0.004, release: 0.2 })
		// I colpi più secchi passano prima che il limitatore reagisca: qui si arrotondano invece di gracchiare.
		const soften = (x: number) => Math.sign(x) * (Math.abs(x) < 0.6 ? Math.abs(x) : 0.6 + 0.36 * Math.tanh((Math.abs(x) - 0.6) / 0.36))
		const round = new WaveShaperNode(context, { curve: Float32Array.from({ length: 4097 }, (_, i) => soften((i / 2048 - 1) * 2)) })
		limiter.connect(new GainNode(context, { gain: 0.5 })).connect(round).connect(context.destination)
		this.master = new GainNode(context, { gain: 1.9 })
		this.master.connect(limiter)
		this.music = new GainNode(context, { gain: 0 })
		this.effects = new GainNode(context, { gain: 0 })
		this.music.connect(this.master)
		this.effects.connect(this.master)
		const drive = new WaveShaperNode(context, { curve: Float32Array.from({ length: 1025 }, (_, i) => Math.tanh((i / 512 - 1) * 5) * 0.62), oversample: '2x' })
		drive.connect(new BiquadFilterNode(context, { type: 'lowpass', frequency: 1500, Q: 0.3 })).connect(this.effects)
		this.heavy = drive
		this.noise = new AudioBuffer({ length: context.sampleRate * 4, sampleRate: context.sampleRate })
		const samples = this.noise.getChannelData(0)
		for (let i = 0; i < samples.length; i++) samples[i] = Math.random() * 2 - 1
		this.level()
		this.sea()
	}

	// --- Mare ---

	/** Due onde lente fuori tempo tra loro, così non si riconosce il giro. */
	private sea() {
		const context = this.context!
		for (const [frequency, period, gain, pan] of [
			[420, 9.3, 0.13, -0.35],
			[900, 13.7, 0.055, 0.4],
		]) {
			const source = new AudioBufferSourceNode(context, { buffer: this.noise, loop: true, playbackRate: 0.6 })
			const filter = new BiquadFilterNode(context, { type: 'lowpass', frequency, Q: 0.3 })
			const swell = new GainNode(context, { gain: gain * 0.6 })
			const wave = new OscillatorNode(context, { frequency: 1 / period })
			const depth = new GainNode(context, { gain: gain * 0.4 })
			wave.connect(depth).connect(swell.gain)
			source.connect(filter).connect(swell).connect(new StereoPannerNode(context, { pan })).connect(this.effects)
			source.start()
			wave.start()
		}
	}

	// --- Effetti ---

	/** `place` dice da dove arriva un punto del mare rispetto a ciò che si guarda, null se è troppo lontano. */
	handle(event: GameEvent, place: (at: { x: number; z: number }) => Place | null) {
		if (this.context?.state !== 'running') return
		const at = 'at' in event ? place(event.at) : CENTRE
		if (event.type === 'fire') {
			const from = place(event.shot.start)
			if (from && event.shot.look === 'ball') this.cannon(from)
			else if (from) this.burst('spit', from, 0.28, 0.3, 'bandpass', 700, 180, 2)
		}
		if (event.type === 'hit' && at) {
			if (event.look === 'ball') this.crack(at)
			else if (event.look === 'shock') this.zap(at)
			else if (event.look === 'venom') this.burst('sizzle', at, 0.5, 1.1, 'highpass', 3800, 1600, 0.6)
			else this.slam(at, event.look === 'claw' || event.look === 'bite')
		}
		if (event.type === 'assault' && at) this.growl(at, event.style)
		if (event.type === 'splash' && at) this.burst('splash', at, 0.2, 0.5, 'bandpass', 2600, 700, 0.7)
		if (event.type === 'sunk') {
			const from = place(event.ship)
			if (from) this.wreck(from)
		}
		if ((event.type === 'emerge' || event.type === 'dive') && at) this.burst('monster', at, 0.5, 1.6, 'lowpass', 900, 120, 1)
		if (event.type === 'pickup' || event.type === 'sold' || event.type === 'collected' || event.type === 'loot') this.coins()
		if (event.type === 'levelUp' || event.type === 'conquered') this.fanfare()
		if (event.type === 'docked') this.bell(1)
		if (event.type === 'raid' || event.type === 'raided') this.bell(4)
		if (event.type === 'dash') this.burst('dash', CENTRE, 0.3, 0.9, 'bandpass', 500, 1900, 0.8)
	}

	/** Falso se lo stesso rumore è appena partito. */
	private fresh(kind: string) {
		const now = this.context!.currentTime
		if (now - (this.heard.get(kind) ?? -1) < APART) return false
		this.heard.set(kind, now)
		return true
	}

	private out({ gain, pan }: Place, volume: number, into: AudioNode = this.effects) {
		const out = new GainNode(this.context!, { gain: gain * volume })
		out.connect(new StereoPannerNode(this.context!, { pan })).connect(into)
		return out
	}

	/** Un soffio di rumore il cui colore scivola da una frequenza all'altra. */
	private burst(kind: string, place: Place, volume: number, seconds: number, type: BiquadFilterType, from: number, to: number, Q: number, delay = 0) {
		if (!this.fresh(kind)) return
		const context = this.context!
		const now = context.currentTime + delay
		const source = new AudioBufferSourceNode(context, { buffer: this.noise })
		const filter = new BiquadFilterNode(context, { type, frequency: from, Q })
		filter.frequency.setValueAtTime(from, now)
		filter.frequency.exponentialRampToValueAtTime(to, now + seconds)
		const shape = new GainNode(context, { gain: 0 })
		shape.gain.setValueAtTime(0, now)
		shape.gain.linearRampToValueAtTime(1, now + 0.008)
		shape.gain.exponentialRampToValueAtTime(0.001, now + seconds)
		source.connect(filter).connect(shape).connect(this.out(place, volume))
		source.start(now, Math.random() * 2, seconds)
	}

	private thump(place: Place, volume: number, from: number, to: number, seconds: number, delay = 0) {
		const context = this.context!
		const now = context.currentTime + delay
		const tone = new OscillatorNode(context, { frequency: from })
		tone.frequency.setValueAtTime(from, now)
		tone.frequency.exponentialRampToValueAtTime(to, now + seconds * 0.7)
		const shape = new GainNode(context, { gain: 1 })
		shape.gain.setValueAtTime(1, now)
		shape.gain.exponentialRampToValueAtTime(0.001, now + seconds)
		tone.connect(shape).connect(this.out(place, volume, this.heavy))
		tone.start(now)
		tone.stop(now + seconds)
	}

	/** Il botto, la fiammata e il rimbombo che si spegne sul mare. */
	private cannon(place: Place) {
		if (!this.fresh('cannon')) return
		const tune = 0.9 + Math.random() * 0.2
		this.thump(place, 0.5, 150 * tune, 44, 0.16)
		this.thump(place, 0.5, 96 * tune, 40, 0.8)
		this.burst('blast', place, 1.5, 0.75, 'lowpass', 1200, 110, 0.4)
		this.rumble(place, 0.3)
	}

	/** Una palla che sfonda una fiancata: colpo sordo, fasciame che si spezza e schegge. */
	private crack(place: Place) {
		if (!this.fresh('crack')) return
		const tune = 0.9 + Math.random() * 0.2
		this.thump(place, 0.65, 135 * tune, 46, 0.6)
		this.thump(place, 0.45, 230 * tune, 70, 0.18)
		this.burst('wood', place, 2.6, 0.55, 'bandpass', 780, 230, 0.7)
		for (let i = 0; i < 4; i++) {
			const delay = 0.05 + i * 0.07 + Math.random() * 0.05
			this.burst(`splinter${i}`, place, 0.9 - i * 0.12, 0.09, 'bandpass', 700 + Math.random() * 900, 300, 3, delay)
		}
		this.rumble(place, 0.4)
	}

	/** Un colpo dato con il corpo: tonfo profondo, legno che geme e acqua che ricade. Chele e denti schioccano. */
	private slam(place: Place, snap: boolean) {
		if (!this.fresh('slam')) return
		const tune = 0.9 + Math.random() * 0.2
		this.thump(place, 0.85, 105 * tune, 34, 0.8)
		this.burst('wood', place, 2, 0.5, 'bandpass', 620, 190, 0.7)
		this.burst('wash', place, 0.45, 1.4, 'lowpass', 2200, 300, 0.4, 0.1)
		if (snap) this.burst('snap', place, 1.1, 0.07, 'bandpass', 1900, 900, 2.5)
		this.rumble(place, 0.4)
	}

	private zap(place: Place) {
		if (!this.fresh('zap')) return
		for (let i = 0; i < 5; i++) this.burst(`arc${i}`, place, 0.4, 0.05 + Math.random() * 0.05, 'bandpass', 2600 + Math.random() * 3000, 900, 5, i * 0.045 + Math.random() * 0.02)
		this.thump(place, 0.3, 90, 55, 0.3)
	}

	/** Prima di colpire il mostro si fa sentire: un gorgoglio cupo, più acuto per chi è piccolo. */
	private growl(place: Place, style: Style) {
		if (!this.fresh('growl')) return
		if (style === 'shock') return this.burst('charge', place, 0.16, 1.4, 'bandpass', 900, 4200, 6)
		const low = style === 'slap' ? 0.75 : style === 'spit' ? 1.15 : 1
		this.thump(place, 0.3, 82 * low, 46 * low, 0.9)
		this.burst('breath', place, 0.42, 0.9, 'bandpass', 260 * low, 620 * low, 1.4)
	}

	/** Coda bassa e lunga. In una bordata basta una ogni tanto, altrimenti copre tutto. */
	private rumble(place: Place, volume: number) {
		const now = this.context!.currentTime
		if (now - (this.heard.get('rumble') ?? -1) < 0.35) return
		this.burst('rumble', place, volume, 1.9, 'lowpass', 260, 45, 0.7, 0.05)
	}

	private wreck(place: Place) {
		this.thump(place, 0.8, 95, 26, 1.6)
		this.burst('wreck', place, 0.6, 2.2, 'lowpass', 1400, 70, 0.6)
	}

	/** Il tocco su un pulsante: un colpetto di legno. */
	tap = () => {
		if (this.context?.state !== 'running' || !this.fresh('tap')) return
		this.chime(74, 0, 0.07, 0.07, 'triangle')
		this.burst('knock', CENTRE, 0.16, 0.05, 'bandpass', 900, 500, 2)
	}

	private chime(pitch: number, delay: number, volume: number, seconds: number, type: OscillatorType = 'sine') {
		const context = this.context!
		const start = context.currentTime + delay
		const tone = new OscillatorNode(context, { frequency: frequencyOf(pitch), type })
		const shape = new GainNode(context, { gain: 0 })
		shape.gain.setValueAtTime(0, start)
		shape.gain.linearRampToValueAtTime(volume, start + 0.006)
		shape.gain.exponentialRampToValueAtTime(0.0005, start + seconds)
		tone.connect(shape).connect(this.effects)
		tone.start(start)
		tone.stop(start + seconds)
	}

	private coins() {
		if (!this.fresh('coins')) return
		this.chime(88, 0, 0.09, 0.25)
		this.chime(93, 0.07, 0.09, 0.4)
	}

	/** Il colpo del timbro, poi tre note che salgono. */
	missionDone() {
		if (this.context?.state !== 'running') return
		this.burst('stamp', CENTRE, 0.5, 0.35, 'lowpass', 420, 70, 1)
		;[72, 76, 79].forEach((pitch, i) => this.chime(pitch, 0.25 + i * 0.12, 0.11, i === 2 ? 1.2 : 0.5, 'triangle'))
		this.chime(84, 0.61, 0.07, 1.4)
	}
	/** Un premio riscosso arriva a bordo. */
	rewarded() {
		if (this.context?.state !== 'running') return
		for (let i = 0; i < 5; i++) this.chime(84 + i * 2, 0.5 + i * 0.07, 0.07, 0.25)
	}

	private fanfare() {
		;[67, 71, 74, 79, 83].forEach((pitch, i) => {
			this.chime(pitch, i * 0.11, 0.12, 0.9, 'triangle')
			this.chime(pitch + 12, i * 0.11, 0.04, 0.6)
		})
	}

	private bell(times: number) {
		if (!this.fresh('bell')) return
		// I suoni di una campana non sono multipli esatti: è ciò che la fa sembrare di metallo.
		for (let i = 0; i < times; i++)
			for (const [pitch, volume] of [[76, 0.1], [83.2, 0.05], [90.7, 0.03]]) this.chime(pitch, i * 0.32, volume, 1.5)
	}

	// --- Musica ---

	/** Da chiamare a ogni fotogramma. */
	step(dt: number, fighting: boolean) {
		const context = this.context
		if (!context || context.state !== 'running') return
		this.fightLeft = fighting ? CALM_AFTER : Math.max(0, this.fightLeft - dt)
		const wanted: Mood = this.fightLeft > 0 ? 'battle' : 'calm'
		const now = context.currentTime
		let playing = (this.playing ??= this.piece(wanted, now + 0.1))
		if (!playing.bridge && playing.mood !== wanted) {
			// Si aggancia al primo battito utile, anche a metà del tema.
			const beat = playing.start + Math.ceil((now + 0.06 - playing.start) / playing.step) * playing.step
			if (beat < playing.end - 0.01) this.cut(playing, Math.max(beat, now + 0.06))
		}
		this.perform(playing, now)
		if (now < playing.end - AHEAD) return
		// Il pezzo dopo attacca esattamente dove finisce questo: nessun silenzio e nessuna dissolvenza.
		const from = Math.max(playing.end, now + 0.03)
		const old = playing
		window.setTimeout(() => old.out.disconnect(), 6000)
		playing = this.playing = playing.bridge || playing.mood === wanted ? this.piece(playing.bridge ? playing.mood : wanted, from) : this.passage(wanted, from)
		this.perform(playing, now)
	}

	/** Prepara le note che stanno per arrivare. */
	private perform(playing: Playing, now: number) {
		for (;;) {
			const note = playing.score[playing.next]
			if (!note) return
			const when = playing.start + note.at
			if (when > now + AHEAD || when >= playing.end - 0.005) return
			// Dopo una pausa le note vecchie si saltano, non partono tutte insieme.
			if (when > now - 0.05) note.play(Math.max(when, now))
			playing.next++
		}
	}

	/** Interrompe un tema su un battito: le code si smorzano sotto il primo colpo del ponte. */
	private cut(playing: Playing, at: number) {
		playing.end = at
		playing.out.gain.setValueAtTime(1, at)
		playing.out.gain.exponentialRampToValueAtTime(0.001, at + 0.16)
	}

	private stage() {
		const out = new GainNode(this.context!, { gain: 1 })
		out.connect(this.music)
		return out
	}

	/** Il prossimo tema, intero. */
	private piece(mood: Mood, start: number): Playing {
		const tunes = mood === 'battle' ? BATTLE : CALM
		this.last[mood] = another(tunes.length, this.last[mood])
		const tune = tunes[this.last[mood]]
		const out = this.stage()
		const eighth = 60 / tune.pace
		const { pluck, bass } = harmonyOf(tune)
		const score: Playing['score'] = []
		const add = (at: number, play: (when: number) => void) => score.push({ at: at * eighth, play })
		for (const { at, pitch, length } of melodyOf(tune)) {
			add(at, when => this.lead(tune.lead, pitch, when, length * eighth, out))
			// In battaglia la melodia ha sotto la sua ottava grave.
			if (mood === 'battle') add(at, when => this.lead(tune.lead, pitch - 12, when, length * eighth, out))
		}
		for (const { at, pitch } of pluck) add(at, when => this.string(pitch, when, mood === 'battle' ? 0.17 : 0.16, mood === 'battle' ? 0.28 : 0.9, out))
		for (const { at, length, pitch } of bass) {
			add(at, when => this.string(pitch, when, 0.26, Math.min(2.4, length * eighth * 1.1), out))
			// Un violoncello tiene la nota grave sotto il pizzicato, con la sua ottava perché si senta anche in piccolo.
			const deep = mood === 'battle' ? 0.1 : 0.14
			add(at, when => this.bow(pitch, when, length * eighth, deep, out))
			add(at, when => this.bow(pitch + 12, when, length * eighth, 0.1, out))
			if (mood === 'calm') add(at + length / 2, when => this.string(pitch + 7, when, 0.2, 1.1, out))
		}
		const loud = mood === 'battle' ? 1 : 0.5
		for (const part of ['kick', 'tom', 'snare', 'bells', 'crash'] as const)
			for (const { at, strong } of hitsOf(tune, part)) add(at, when => this.beat(part, when, (strong ? 1 : 0.5) * loud, out))
		score.sort((a, b) => a.at - b.at)
		return { mood, bridge: false, out, start, end: start + lengthOf(tune) * eighth, step: (tune.bar / 2) * eighth, score, next: 0 }
	}

	/** Il ponte tra navigazione e battaglia: poco più di un secondo che porta il passo dall'una all'altra. */
	private passage(mood: Mood, start: number): Playing {
		const up = mood === 'battle'
		const bridges = up ? ALARMS : RELIEFS
		const bridge: Bridge = bridges[Math.floor(Math.random() * bridges.length)]
		const { times, seconds } = timesOf(bridge, up)
		const out = this.stage()
		const score: Playing['score'] = []
		const [bass, lead] = [bridge.bass.split(' '), bridge.lead.split(' ')]
		times.forEach((at, i) => {
			const length = (times[i + 1] ?? seconds) - at
			const near = (i + 1) / times.length
			if (bass[i] !== '-') {
				const pitch = pitchOf(bass[i])
				score.push({ at, play: when => this.bow(pitch, when, length, 0.16, out) }, { at, play: when => this.string(pitch, when, 0.24, length * 1.3, out) })
			}
			if (lead[i] !== '-') score.push({ at, play: when => this.lead(up ? 'brass' : 'concertina', pitchOf(lead[i]), when, length, out) })
			for (let k = 0; k < bridge.roll; k++) {
				const hit = at + (length * k) / bridge.roll
				if (up) score.push({ at: hit, play: when => this.beat('snare', when, 0.25 + near * 0.6, out) }, { at: hit, play: when => this.beat('tom', when, 0.3 + near * 0.6, out) })
				else score.push({ at: hit, play: when => this.beat('tom', when, 0.9 - near * 0.6, out) })
			}
		})
		score.push({ at: 0, play: when => this.beat('kick', when, 1, out) })
		if (up) score.push({ at: 0, play: when => this.swell(when, seconds, out) })
		else score.push({ at: 0, play: when => this.beat('crash', when, 0.7, out) })
		score.sort((a, b) => a.at - b.at)
		return { mood, bridge: true, out, start, end: start + seconds, step: seconds, score, next: 0 }
	}

	/** Una corda grave suonata con l'archetto: entra morbida e riempie la battuta. */
	private bow(pitch: number, when: number, seconds: number, volume: number, out: AudioNode) {
		const context = this.context!
		const frequency = frequencyOf(pitch)
		const filter = new BiquadFilterNode(context, { type: 'lowpass', frequency: Math.max(220, frequency * 3), Q: 0.4 })
		const shape = new GainNode(context, { gain: 0 })
		shape.gain.setValueAtTime(0, when)
		shape.gain.linearRampToValueAtTime(volume, when + seconds * 0.22)
		shape.gain.linearRampToValueAtTime(volume * 0.6, when + seconds * 0.8)
		shape.gain.linearRampToValueAtTime(0, when + seconds * 1.08)
		filter.connect(shape).connect(out)
		for (const [type, detune] of [['triangle', 0], ['sawtooth', 6]] as const) {
			const tone = new OscillatorNode(context, { type, frequency, detune })
			tone.connect(filter)
			tone.start(when)
			tone.stop(when + seconds * 1.1)
		}
	}

	/** Una corda pizzicata: attacco netto e note alte che si spengono prima. */
	private string(pitch: number, when: number, volume: number, seconds: number, out: AudioNode) {
		const context = this.context!
		const frequency = frequencyOf(pitch)
		const tone = new OscillatorNode(context, { type: 'triangle', frequency })
		const bright = new OscillatorNode(context, { type: 'sawtooth', frequency })
		const edge = new GainNode(context, { gain: 0.25 })
		const filter = new BiquadFilterNode(context, { type: 'lowpass', frequency: frequency * 7 })
		filter.frequency.setValueAtTime(frequency * 7, when)
		filter.frequency.exponentialRampToValueAtTime(frequency * 1.6, when + seconds * 0.5)
		const shape = new GainNode(context, { gain: 0 })
		shape.gain.setValueAtTime(0, when)
		shape.gain.linearRampToValueAtTime(volume, when + 0.005)
		shape.gain.exponentialRampToValueAtTime(0.0008, when + seconds)
		tone.connect(filter)
		bright.connect(edge).connect(filter)
		filter.connect(shape).connect(out)
		for (const source of [tone, bright]) {
			source.start(when)
			source.stop(when + seconds)
		}
	}

	/** Concertina, flauto o ottoni: cambia la forma dell'onda e quanto vibra. */
	private lead(kind: Tune['lead'], pitch: number, when: number, seconds: number, out: AudioNode) {
		const context = this.context!
		const frequency = frequencyOf(pitch)
		const look = {
			concertina: { type: 'sawtooth', detune: 9, cut: 3.2, volume: 0.075, attack: 0.05, vibrato: 0 },
			whistle: { type: 'triangle', detune: 0, cut: 5, volume: 0.17, attack: 0.04, vibrato: 9 },
			// Le note alte si aprono di colpo e si richiudono: è ciò che le fa sembrare di ottone.
			brass: { type: 'sawtooth', detune: 5, cut: 4.6, volume: 0.2, attack: 0.022, vibrato: 0 },
		}[kind]
		const filter = new BiquadFilterNode(context, { type: 'lowpass', frequency: frequency * look.cut, Q: 0.6 })
		if (kind === 'brass') {
			filter.frequency.setValueAtTime(frequency * 1.5, when)
			filter.frequency.linearRampToValueAtTime(frequency * look.cut, when + 0.05)
			filter.frequency.exponentialRampToValueAtTime(frequency * 2.2, when + seconds)
		}
		const shape = new GainNode(context, { gain: 0 })
		const end = when + seconds * (kind === 'brass' ? 0.8 : 0.94)
		shape.gain.setValueAtTime(0, when)
		shape.gain.linearRampToValueAtTime(look.volume, when + look.attack)
		shape.gain.linearRampToValueAtTime(look.volume * 0.7, Math.max(when + look.attack, end - 0.06))
		shape.gain.linearRampToValueAtTime(0, end + 0.05)
		filter.connect(shape).connect(out)
		for (const detune of look.detune ? [-look.detune, look.detune] : [0]) {
			const tone = new OscillatorNode(context, { type: look.type as OscillatorType, frequency, detune })
			if (look.vibrato) {
				const wobble = new OscillatorNode(context, { frequency: 5.2 })
				const depth = new GainNode(context, { gain: 0 })
				// Il vibrato entra solo sulle note lunghe.
				depth.gain.setValueAtTime(0, when + 0.18)
				depth.gain.linearRampToValueAtTime(look.vibrato, when + 0.4)
				wobble.connect(depth).connect(tone.detune)
				wobble.start(when)
				wobble.stop(end + 0.06)
			}
			tone.connect(filter)
			tone.start(when)
			tone.stop(end + 0.06)
		}
	}

	/** Un colpo della batteria. `volume` va da 0 a 1. */
	private beat(part: keyof Drums, when: number, volume: number, out: AudioNode) {
		// Due colpi identici di fila suonano finti.
		const v = volume * (0.9 + Math.random() * 0.2)
		if (part === 'kick') {
			// Grancassa: un tonfo profondo, con il colpo del mazzuolo perché si senta anche dal telefono.
			this.skin(when, v * 0.62, 118, 44, 0.34, out)
			this.skin(when, v * 0.35, 210, 85, 0.12, out)
			this.hiss(when, v * 0.16, 'lowpass', 500, 0.05, out)
		}
		if (part === 'tom') {
			const tune = Math.random() < 0.5 ? 1 : 1.18
			this.skin(when, v * 0.34, 165 * tune, 92 * tune, 0.24, out)
			this.hiss(when, v * 0.1, 'bandpass', 700, 0.05, out)
		}
		if (part === 'snare') {
			this.skin(when, v * 0.2, 235, 165, 0.1, out)
			this.hiss(when, v * 0.34, 'bandpass', 2300, 0.14, out)
			this.hiss(when, v * 0.14, 'highpass', 5200, 0.09, out)
		}
		if (part === 'bells') this.jingle(when, v, out)
		if (part === 'crash') this.hiss(when, v * 0.3, 'highpass', 4200, 1.5, out)
	}

	/** Una pelle percossa: il suono scende appena colpita. */
	private skin(when: number, volume: number, from: number, to: number, seconds: number, out: AudioNode) {
		const context = this.context!
		const tone = new OscillatorNode(context, { frequency: from })
		tone.frequency.setValueAtTime(from, when)
		tone.frequency.exponentialRampToValueAtTime(to, when + seconds * 0.35)
		const shape = new GainNode(context, { gain: 0 })
		shape.gain.setValueAtTime(volume, when)
		shape.gain.exponentialRampToValueAtTime(0.001, when + seconds)
		tone.connect(shape).connect(out)
		tone.start(when)
		tone.stop(when + seconds)
	}

	private hiss(when: number, volume: number, type: BiquadFilterType, frequency: number, seconds: number, out: AudioNode) {
		const context = this.context!
		const source = new AudioBufferSourceNode(context, { buffer: this.noise })
		const shape = new GainNode(context, { gain: 0 })
		shape.gain.setValueAtTime(volume, when)
		shape.gain.exponentialRampToValueAtTime(0.001, when + seconds)
		source.connect(new BiquadFilterNode(context, { type, frequency, Q: 0.7 })).connect(shape).connect(out)
		source.start(when, Math.random() * 2, seconds)
	}

	/** Il tamburello: i sonagli non battono tutti nello stesso istante. */
	private jingle(when: number, volume: number, out: AudioNode) {
		const context = this.context!
		this.hiss(when, volume * 0.13, 'highpass', 7000, 0.13, out)
		for (const [i, frequency] of [5230, 6870, 8410, 9650].entries()) {
			const at = when + i * 0.007 + Math.random() * 0.006
			const tone = new OscillatorNode(context, { type: 'square', frequency: frequency * (0.985 + Math.random() * 0.03) })
			const shape = new GainNode(context, { gain: 0 })
			shape.gain.setValueAtTime(volume * 0.022, at)
			shape.gain.exponentialRampToValueAtTime(0.0004, at + 0.16)
			tone.connect(shape).connect(out)
			tone.start(at)
			tone.stop(at + 0.17)
		}
	}

	/** Un piatto che cresce fino al primo colpo della battaglia. */
	private swell(when: number, seconds: number, out: AudioNode) {
		const context = this.context!
		const source = new AudioBufferSourceNode(context, { buffer: this.noise })
		const shape = new GainNode(context, { gain: 0 })
		shape.gain.setValueAtTime(0.002, when)
		shape.gain.exponentialRampToValueAtTime(0.16, when + seconds)
		shape.gain.exponentialRampToValueAtTime(0.001, when + seconds + 0.2)
		source.connect(new BiquadFilterNode(context, { type: 'highpass', frequency: 3600, Q: 0.4 })).connect(shape).connect(out)
		source.start(when, 0, seconds + 0.25)
	}
}
