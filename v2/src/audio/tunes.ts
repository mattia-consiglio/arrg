/**
 * Le musiche del gioco, scritte come testo: niente file da scaricare e
 * funzionano senza rete. Le durate sono in ottavi, le battute separate da `|`.
 */
/** Colpi per battuta: `x` forte, `o` piano, `.` niente. Ogni battuta si divide in tante parti quanti sono i segni. */
export type Drums = Partial<Record<'kick' | 'tom' | 'snare' | 'bells' | 'crash', string>>

export interface Tune {
	name: string
	/** Ottavi al minuto. */
	pace: number
	/** Ottavi per battuta. */
	bar: number
	/** Una nota è `La4:2`, scritta all'inglese: `A4:2`. Il trattino è una pausa. */
	melody: string
	/** Un accordo per battuta. */
	chords: string
	/** Quali note dell'accordo pizzicare a ogni ottavo, `.` per nessuna. */
	pluck: string
	drums?: Drums
	lead: 'concertina' | 'whistle' | 'brass'
	/** Il pizzicato resta un'ottava sotto. */
	low?: true
}

const often = (bar: string, times: number) => Array(times).fill(bar).join('|')

/**
 * I temi della navigazione si suonano uno dietro l'altro in qualunque ordine, senza pause.
 * Per questo cominciano tutti da Re minore o Fa e finiscono sospesi su Do o La, che portano lì.
 */
export const CALM: Tune[] = [
	{
		name: 'Bonaccia',
		pace: 204,
		bar: 6,
		lead: 'concertina',
		pluck: '0.2.3.',
		drums: { tom: 'o..o..' },
		chords: 'Dm | C | Dm | Am | F | C | Dm | Dm | F | C | G | Am | F | C | Am | Dm | A# | F | Gm | Dm | A# | C | Gm | A',
		melody: `A4:4 D5:2 | E5:3 D5:1 C5:2 | D5:4 A4:2 | C5:2 B4:2 A4:2 |
			A4:3 G4:1 F4:2 | G4:4 E4:2 | F4:2 E4:2 D4:2 | D4:5 -:1 |
			C5:4 A4:2 | G4:3 A4:1 C5:2 | B4:4 D5:2 | C5:2 B4:2 A4:2 |
			A4:3 G4:1 F4:2 | E4:2 G4:2 C5:2 | C5:2 A4:2 E4:2 | D4:5 -:1 |
			D5:3 C5:1 A#4:2 | C5:4 A4:2 | A#4:2 A4:2 G4:2 | A4:5 -:1 |
			F4:2 A#4:2 D5:2 | E5:3 D5:1 C5:2 | D5:2 A#4:2 G4:2 | A4:3 G4:1 E4:2`,
	},
	{
		name: 'Vento in poppa',
		pace: 216,
		bar: 8,
		lead: 'whistle',
		pluck: '0.23.23.',
		drums: { kick: 'o...o...', tom: '..o...oo', bells: 'o.x.o.xo' },
		chords: 'F | C | Dm | A# | F | C | A# | F | Dm | Am | A# | F | Gm | Dm | A# | F | A# | C | Am | Dm | A# | F | Gm | C',
		melody: `A4:3 G4:1 F4:2 C5:2 | C5:3 G4:1 G4:4 | F4:2 G4:1 A4:3 D5:2 | D5:3 C5:1 A#4:4 |
			A4:3 G4:1 F4:2 A4:2 | G4:3 E4:1 C4:4 | D4:2 F4:2 A#4:2 G4:2 | F4:7 -:1 |
			D5:3 C5:1 A4:4 | C5:3 A4:1 E4:4 | F4:2 A#4:2 D5:2 A#4:2 | C5:3 A4:1 F4:4 |
			A#4:2 A4:2 G4:4 | A4:2 F4:2 D4:4 | D4:2 F4:2 A#4:2 G4:2 | F4:7 -:1 |
			D5:3 C5:1 A#4:2 F4:2 | E5:3 D5:1 C5:2 G4:2 | C5:3 D5:1 E5:4 | F5:3 E5:1 D5:4 |
			D5:2 A#4:2 F4:2 D5:2 | C5:2 A4:2 F4:4 | G4:2 A#4:2 D5:2 A#4:2 | C5:4 G4:2 E4:2`,
	},
	{
		name: 'Luci sul molo',
		pace: 204,
		bar: 6,
		lead: 'concertina',
		pluck: '012321',
		drums: { kick: 'o.....', tom: '...o.o' },
		chords: 'Dm | A# | F | C | Dm | A# | A | Dm | F | C | Gm | Dm | A# | F | A | Dm | A# | C | F | Dm | Gm | F | A# | C',
		melody: `A4:4 F4:2 | D4:5 -:1 | C4:2 F4:2 A4:2 | G4:5 -:1 |
			F4:3 E4:1 D4:2 | A#3:2 D4:2 F4:2 | E4:4 C#4:2 | D4:5 -:1 |
			C4:2 F4:2 A4:2 | G4:4 E4:2 | A#4:3 A4:1 G4:2 | F4:4 D4:2 |
			D4:2 A#3:2 D4:2 | C4:4 A3:2 | A3:2 C#4:2 E4:2 | D4:5 -:1 |
			D5:3 C5:1 A#4:2 | C5:4 G4:2 | A4:2 C5:2 F5:2 | E5:3 D5:1 A4:2 |
			A#4:2 D5:2 G4:2 | A4:3 G4:1 F4:2 | F4:2 G4:2 A#4:2 | G4:4 E4:2`,
	},
	{
		name: 'Ciurma in festa',
		pace: 268,
		bar: 6,
		lead: 'whistle',
		pluck: '0.23.2',
		drums: { kick: 'o..o..', tom: '..o..o', bells: 'x.ox.o' },
		chords: 'Dm | C | Dm | Am | Dm | C | F | A | F | C | Dm | A# | F | C | Gm | A | Dm | C | Dm | Am | A# | C | Dm | Dm | A# | F | Gm | Dm | A# | C | Dm | A',
		melody: `D5:2 A4:1 D5:1 E5:1 F5:1 | E5:2 C5:1 G4:2 C5:1 | D5:2 A4:1 F5:1 E5:1 D5:1 | C5:2 A4:1 E4:2 A4:1 |
			D5:2 A4:1 D5:1 E5:1 F5:1 | G5:2 E5:1 C5:2 E5:1 | F5:1 E5:1 D5:1 C5:2 A4:1 | A4:3 C#5:2 E5:1 |
			A5:2 F5:1 C5:2 F5:1 | G5:2 E5:1 C5:2 E5:1 | F5:1 E5:1 D5:1 A4:2 D5:1 | D5:1 C5:1 A#4:1 F4:3 |
			A4:1 C5:1 F5:1 A5:2 F5:1 | G5:1 F5:1 E5:1 C5:3 | A#4:1 D5:1 G5:1 F5:1 E5:1 D5:1 | E5:2 C#5:1 A4:3 |
			D5:2 A4:1 D5:1 E5:1 F5:1 | E5:2 C5:1 G4:2 C5:1 | D5:2 A4:1 F5:1 E5:1 D5:1 | C5:2 A4:1 E4:2 A4:1 |
			F4:1 A#4:1 D5:1 F5:2 D5:1 | G5:1 E5:1 C5:1 G4:2 E5:1 | F5:1 E5:1 D5:1 A4:2 F4:1 | D4:5 -:1 |
			F5:2 D5:1 A#4:2 D5:1 | C5:2 A4:1 F4:2 A4:1 | G4:1 A4:1 A#4:1 D5:2 A#4:1 | A4:3 D4:3 |
			F4:1 A#4:1 D5:1 F5:2 D5:1 | E5:1 D5:1 C5:1 G4:3 | A4:1 D5:1 E5:1 F5:2 D5:1 | E5:1 D5:1 C#5:1 A4:3`,
	},
]

/**
 * Incalzanti: grancassa e tamburi che non si fermano mai, bassi al galoppo e ottoni che spingono in avanti.
 * Sono due, così anche uno scontro lungo non risente subito lo stesso.
 */
const UNDER_FIRE: Tune = {
	name: 'Sotto tiro',
	pace: 344,
	bar: 8,
	lead: 'brass',
	low: true,
	pluck: '00300303',
	drums: {
		kick: `${often('x..x..x...x..x..', 7)}|x...x...x.x.x.x.`,
		snare: `${often('....x..o....x.oo', 7)}|x.xxx.xxx.xxxxxx`,
		tom: `${often('o.o..o.oo.o..o.o', 7)}|................`,
		crash: 'x.......|........|........|........|o.......|........|........|........',
	},
	chords: 'Dm | Dm | A# | C | Dm | Dm | A# | A | Dm | C | A# | A | Gm | Dm | A# | A | Dm | A# | F | C | Gm | A# | A | A',
	melody: `D5:1 D5:1 F5:2 E5:1 D5:1 A4:2 | D5:1 D5:1 F5:2 G5:1 F5:1 E5:2 | F5:3 D5:1 A#4:2 D5:2 | E5:3 C5:1 G4:2 C5:2 |
		D5:1 D5:1 F5:2 E5:1 D5:1 A4:2 | D5:1 E5:1 F5:1 G5:1 A5:4 | A#5:2 A5:1 G5:1 F5:2 D5:2 | E5:2 C#5:2 A4:2 C#5:2 |
		A5:3 F5:1 D5:2 F5:2 | G5:3 E5:1 C5:2 E5:2 | F5:3 D5:1 A#4:2 D5:2 | E5:1 F5:1 E5:1 D5:1 C#5:2 A4:2 |
		G4:1 A4:1 A#4:2 D5:2 G5:2 | F5:1 E5:1 D5:2 A4:4 | A#4:1 C5:1 D5:2 F5:2 A#5:2 | A5:4 E5:2 C#5:2 |
		D5:2 -:1 D5:1 D5:2 A4:2 | D5:2 -:1 D5:1 F5:2 D5:2 | C5:2 -:1 C5:1 F5:2 A5:2 | G5:4 E5:2 C5:2 |
		A#4:1 D5:1 G5:2 F5:1 D5:1 A#4:2 | A#4:1 D5:1 F5:2 E5:1 D5:1 A#4:2 | A4:1 C#5:1 E5:1 G5:1 A5:2 G5:2 | F5:1 E5:1 D5:1 C#5:1 E5:2 A4:2`,
}

const BOARDING: Tune = {
	name: 'Arrembaggio',
	pace: 344,
	bar: 8,
	lead: 'brass',
	low: true,
	pluck: '03030033',
	drums: {
		kick: `${often('x.....x.x.x.....', 3)}|x...x...x...x.x.`,
		snare: `${often('....x..o..o.x...', 7)}|x..x..x.x.xxxxxx`,
		tom: `${often('o.oo.oo.o.oo.ooo', 7)}|................`,
		crash: 'x.......|........|........|........|........|........|........|........',
	},
	chords: 'Dm | A# | Gm | A | Dm | F | Gm | A | A# | C | Am | Dm | A# | C | A | A | Dm | Dm | C | C | A# | Gm | A | A',
	melody: `D5:3 E5:1 F5:2 A5:2 | A#5:3 A5:1 F5:2 D5:2 | G5:3 F5:1 D5:2 A#4:2 | C#5:2 E5:2 A4:4 |
		D5:1 E5:1 F5:1 D5:1 A5:4 | C6:3 A5:1 F5:2 C5:2 | A#5:2 G5:1 F5:1 D5:2 G5:2 | A5:2 E5:2 C#5:2 E5:2 |
		F5:2 D5:1 F5:1 A#5:4 | G5:2 E5:1 G5:1 C6:4 | A5:2 E5:1 A5:1 C6:2 A5:2 | F5:2 E5:2 D5:4 |
		D5:1 F5:1 A#5:2 A5:1 F5:1 D5:2 | E5:1 G5:1 C6:2 G5:1 E5:1 C5:2 | C#5:2 E5:2 G5:2 A5:2 | A5:3 G5:1 E5:2 C#5:2 |
		D5:1 A4:1 D5:1 F5:1 E5:1 D5:1 A4:2 | D5:1 A4:1 D5:1 F5:1 A5:4 | C5:1 G4:1 C5:1 E5:1 D5:1 C5:1 G4:2 | C5:1 G4:1 C5:1 E5:1 G5:4 |
		A#4:1 D5:1 F5:1 A#5:1 A5:2 F5:2 | G4:1 A#4:1 D5:1 G5:1 F5:2 D5:2 | E5:1 E5:1 G5:2 F5:1 E5:1 C#5:2 | A4:1 C#5:1 E5:1 G5:1 A5:4`,
}

export const BATTLE: Tune[] = [UNDER_FIRE, BOARDING]

/**
 * I ponti tra navigazione e battaglia. Stanno su La, da cui si torna a casa in Re minore, quindi si
 * attaccano a qualunque punto di qualunque tema. `bass` e `lead` sono note a intervalli che si stringono o si allargano.
 */
export interface Bridge {
	bass: string
	lead: string
	/** Colpi per ogni nota del basso. */
	roll: number
}

/** Verso la battaglia: i colpi accelerano fino al suo passo. */
export const ALARMS: Bridge[] = [
	{ bass: 'A2 A2 C#3 E3 G3 A3', lead: '- - - A4 C#5 E5', roll: 2 },
	{ bass: 'A3 G3 F3 E3 C#3 A2', lead: '- - A4 A#4 A4 C#5', roll: 2 },
	{ bass: 'A2 A#2 A2 C#3 E3 C#3', lead: '- - E5 - G5 E5', roll: 3 },
]
/** Verso la calma: un ultimo colpo, poi il passo rallenta. */
export const RELIEFS: Bridge[] = [
	{ bass: 'D3 - A2 C3', lead: 'A4 G4 F4 E4', roll: 1 },
	{ bass: 'D3 - G2 C3', lead: 'D5 A#4 G4 E4', roll: 1 },
	{ bass: 'D3 - A#2 A2', lead: 'F4 G4 F4 E4', roll: 1 },
]
const BRIDGE_SECONDS = { up: 1.35, down: 1.7 }

/** Quando cade ogni nota di un ponte, in secondi, e quanto dura tutto. */
export function timesOf({ bass }: Bridge, up: boolean) {
	const count = bass.split(' ').length
	const steps = Array.from({ length: count }, (_, i) => (up ? 1.5 - i / count : 0.75 + (i / count) * 0.7))
	const whole = steps.reduce((a, b) => a + b, 0)
	const seconds = up ? BRIDGE_SECONDS.up : BRIDGE_SECONDS.down
	let at = 0
	const times = steps.map(step => {
		const start = at
		at += (step / whole) * seconds
		return start
	})
	return { times, seconds }
}

/** Un altro tema a caso, mai quello appena suonato. */
export const another = (count: number, last: number) => (last < 0 ? Math.floor(Math.random() * count) : (last + 1 + Math.floor(Math.random() * (count - 1))) % count)

/** I colpi di uno strumento a percussione, in ottavi dall'inizio. */
export function hitsOf(tune: Tune, part: keyof Drums) {
	const pattern = tune.drums?.[part]
	if (!pattern) return []
	const loop = pattern.split('|')
	return Array.from({ length: lengthOf(tune) / tune.bar }, (_, i) => {
		const bar = loop[i % loop.length]
		return [...bar].flatMap((hit, k) => (hit === '.' ? [] : [{ at: (i + k / bar.length) * tune.bar, strong: hit === 'x' }]))
	}).flat()
}

export interface Note {
	/** In ottavi dall'inizio. */
	at: number
	length: number
	/** Numero MIDI. */
	pitch: number
}

const STEPS: Record<string, number> = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 }

export function pitchOf(name: string) {
	const [, letter, sharp, octave] = /^([A-G])(#?)(\d)$/.exec(name)!
	return 12 * (Number(octave) + 1) + STEPS[letter] + (sharp ? 1 : 0)
}

export const frequencyOf = (pitch: number) => 440 * 2 ** ((pitch - 69) / 12)

const bars = (text: string) => text.split('|').map(bar => bar.trim())

/** Le note della melodia. */
export function melodyOf({ melody }: Tune): Note[] {
	let at = 0
	const notes: Note[] = []
	for (const token of bars(melody).flatMap(bar => bar.split(/\s+/))) {
		const [name, length] = token.split(':')
		if (name !== '-') notes.push({ at, length: Number(length), pitch: pitchOf(name) })
		at += Number(length)
	}
	return notes
}

/** Fondamentale, terza, quinta e ottava, nel registro basso. */
export function chordOf(name: string) {
	const root = 48 + ((STEPS[name[0]] + (name[1] === '#' ? 1 : 0) + 7) % 12) - 7
	return [root, root + (name.endsWith('m') ? 3 : 4), root + 7, root + 12]
}

/** L'accompagnamento pizzicato e i bassi. */
export function harmonyOf(tune: Tune) {
	const pluck: Note[] = []
	const bass: Note[] = []
	bars(tune.chords).forEach((name, i) => {
		const chord = chordOf(name)
		const start = i * tune.bar
		bass.push({ at: start, length: tune.bar, pitch: chord[0] - 12 })
		;[...tune.pluck].forEach((step, k) => {
			if (step !== '.') pluck.push({ at: start + k, length: 2, pitch: chord[Number(step)] + (tune.low ? 0 : 12) })
		})
	})
	return { pluck, bass }
}

export const lengthOf = (tune: Tune) => bars(tune.chords).length * tune.bar
