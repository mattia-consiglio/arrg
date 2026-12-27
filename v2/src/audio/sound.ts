import type { GameEvent } from '../sim/types'
import { BATTLE, CALM, frequencyOf, harmonyOf, lengthOf, melodyOf, type Tune } from './tunes'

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
/** Silenzio tra una musica e l'altra, resta il mare. */
const REST = 7
/** Secondi dopo l'ultimo colpo prima di tornare alla calma. */
const CALM_AFTER = 7
/** Rumori uguali più vicini di così si fondono in uno. */
const APART = 0.045

interface Playing {
	tune: Tune
	out: GainNode
	start: number
	/** Tutto ciò che c'è da suonare, in ordine. */
	score: { at: number; play: (when: number, eighth: number) => void }[]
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
	private calm: Playing | null = null
	private battle: Playing | null = null
	private turn = Math.floor(Math.random() * CALM.length)
	private fightLeft = 0
	private readonly last = new Map<string, number>()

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
		limiter.connect(context.destination)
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
		if (event.type === 'hit' && at) this.crack(at)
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
		if (now - (this.last.get(kind) ?? -1) < APART) return false
		this.last.set(kind, now)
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

	/** Coda bassa e lunga. In una bordata basta una ogni tanto, altrimenti copre tutto. */
	private rumble(place: Place, volume: number) {
		const now = this.context!.currentTime
		if (now - (this.last.get('rumble') ?? -1) < 0.35) return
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
		const now = context.currentTime
		if (this.fightLeft > 0) {
			this.calm = this.fade(this.calm)
			this.battle ??= this.begin(BATTLE, now + 0.1, 0.5)
		} else {
			this.battle = this.fade(this.battle, 1.3)
			this.calm ??= this.begin(CALM[this.turn++ % CALM.length], now + 2.5, 1.4)
		}
		const playing = this.battle ?? this.calm!
		const eighth = 60 / playing.tune.pace
		for (;;) {
			const note = playing.score[playing.next]
			if (!note) break
			const when = playing.start + note.at * eighth
			if (when > now + AHEAD) return
			// Dopo una pausa le note vecchie si saltano, non partono tutte insieme.
			if (when > now - 0.05) note.play(Math.max(when, now), eighth)
			playing.next++
		}
		const end = playing.start + lengthOf(playing.tune) * eighth
		if (playing === this.battle) {
			if (now > end - AHEAD) Object.assign(playing, { start: Math.max(end, now), next: playing.score.findIndex(n => n.at >= 0) })
		} else if (now > end + REST) this.calm = this.fade(this.calm)
	}

	/** Si spegne poco per volta: `slow` sono i secondi in cui scende a un terzo. */
	private fade(playing: Playing | null, slow = 0.8) {
		if (playing) {
			const now = this.context!.currentTime
			playing.out.gain.cancelScheduledValues(now)
			playing.out.gain.setTargetAtTime(0, now, slow)
			setTimeout(() => playing.out.disconnect(), slow * 7000)
		}
		return null
	}

	/** Entra poco per volta. Con il tamburo una battuta di soli colpi, sempre più forti, prepara il tema. */
	private begin(tune: Tune, start: number, slow: number): Playing {
		const out = new GainNode(this.context!, { gain: 0 })
		out.gain.setTargetAtTime(1, start, slow)
		out.connect(this.music)
		const { pluck, bass } = harmonyOf(tune)
		const score: Playing['score'] = [
			...melodyOf(tune).map(n => ({ at: n.at, play: (when: number, eighth: number) => this.lead(tune.lead, n.pitch, when, n.length * eighth, out) })),
			...pluck.map(n => ({ at: n.at, play: (when: number) => this.string(n.pitch, when, 0.16, 0.9, out) })),
			...bass.map(n => ({ at: n.at, play: (when: number, eighth: number) => this.string(n.pitch, when, 0.26, Math.min(2.4, n.length * eighth * 1.1), out) })),
		]
		if (tune.drum)
			for (let at = 0; at < lengthOf(tune); at++) {
				const beat = tune.drum[at % tune.bar]
				if (beat !== '.') score.push({ at, play: when => this.drum(when, beat === 'x' ? 0.5 : 0.18, out) })
			}
		for (const { at, length, pitch } of bass) {
			// Un violoncello tiene la nota grave sotto il pizzicato, con la sua ottava perché si senta anche in piccolo.
			score.push({ at, play: (when, eighth) => this.bow(pitch, when, length * eighth, 0.2, out) })
			score.push({ at, play: (when, eighth) => this.bow(pitch + 12, when, length * eighth, 0.1, out) })
			if (!tune.drum) score.push({ at: at + length / 2, play: when => this.string(pitch + 7, when, 0.2, 1.1, out) })
		}
		if (tune.drum) {
			for (let at = -tune.bar; at < 0; at++) score.push({ at, play: when => this.drum(when, 0.5 + at / tune.bar / 2.6, out) })
			start += (tune.bar * 60) / tune.pace
		}
		return { tune, out, start, score: score.sort((a, b) => a.at - b.at), next: 0 }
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

	/** Concertina, flauto o violoncello: cambia la forma dell'onda e quanto vibra. */
	private lead(kind: Tune['lead'], pitch: number, when: number, seconds: number, out: AudioNode) {
		const context = this.context!
		const frequency = frequencyOf(pitch)
		const look = {
			concertina: { type: 'sawtooth', detune: 9, cut: 3.2, volume: 0.075, attack: 0.05, vibrato: 0 },
			whistle: { type: 'triangle', detune: 0, cut: 5, volume: 0.17, attack: 0.04, vibrato: 9 },
			cello: { type: 'sawtooth', detune: 7, cut: 3.4, volume: 0.13, attack: 0.09, vibrato: 11 },
		}[kind]
		const filter = new BiquadFilterNode(context, { type: 'lowpass', frequency: frequency * look.cut, Q: 0.6 })
		const shape = new GainNode(context, { gain: 0 })
		const end = when + seconds * 0.94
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

	private drum(when: number, volume: number, out: AudioNode) {
		const context = this.context!
		const skin = new OscillatorNode(context, { frequency: 96 })
		skin.frequency.setValueAtTime(96, when)
		skin.frequency.exponentialRampToValueAtTime(42, when + 0.16)
		const shape = new GainNode(context, { gain: 0 })
		shape.gain.setValueAtTime(volume, when)
		shape.gain.exponentialRampToValueAtTime(0.001, when + 0.4)
		const tap = new AudioBufferSourceNode(context, { buffer: this.noise })
		const filter = new BiquadFilterNode(context, { type: 'bandpass', frequency: 900, Q: 0.8 })
		const snap = new GainNode(context, { gain: 0 })
		snap.gain.setValueAtTime(volume * 0.35, when)
		snap.gain.exponentialRampToValueAtTime(0.001, when + 0.07)
		skin.connect(shape).connect(out)
		tap.connect(filter).connect(snap).connect(out)
		skin.start(when)
		skin.stop(when + 0.42)
		tap.start(when, Math.random() * 3, 0.08)
	}
}
