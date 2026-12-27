/**
 * Le musiche del gioco, scritte come testo: niente file da scaricare e
 * funzionano senza rete. Le durate sono in ottavi, le battute separate da `|`.
 */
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
	/** Tamburo: `x` forte, `o` piano. Solo in battaglia. */
	drum?: string
	lead: 'concertina' | 'whistle' | 'cello'
	/** Il pizzicato resta un'ottava sotto. */
	low?: true
}

export const CALM: Tune[] = [
	{
		name: 'Bonaccia',
		pace: 176,
		bar: 6,
		lead: 'concertina',
		pluck: '0.2.3.',
		chords: 'Dm | C | Dm | Am | F | C | Dm | Dm | F | C | G | Am | F | C | Am | Dm',
		melody: `A4:4 D5:2 | E5:3 D5:1 C5:2 | D5:4 A4:2 | C5:2 B4:2 A4:2 |
			A4:3 G4:1 F4:2 | G4:4 E4:2 | F4:2 E4:2 D4:2 | D4:5 -:1 |
			C5:4 A4:2 | G4:3 A4:1 C5:2 | B4:4 D5:2 | C5:2 B4:2 A4:2 |
			A4:3 G4:1 F4:2 | E4:2 G4:2 C5:2 | C5:2 A4:2 E4:2 | D4:5 -:1`,
	},
	{
		name: 'Vento in poppa',
		pace: 168,
		bar: 8,
		lead: 'whistle',
		pluck: '0.23.23.',
		chords: 'G | D | Em | C | G | D | C | G | Em | Bm | C | G | Am | Em | C | G',
		melody: `B4:3 A4:1 G4:2 D5:2 | D5:3 A4:1 A4:4 | G4:2 A4:1 B4:3 E5:2 | E5:3 D5:1 C5:4 |
			B4:3 A4:1 G4:2 B4:2 | A4:3 F#4:1 D4:4 | E4:2 G4:2 C5:2 A4:2 | G4:7 -:1 |
			E5:3 D5:1 B4:4 | D5:3 B4:1 F#4:4 | G4:2 C5:2 E5:2 C5:2 | D5:3 B4:1 G4:4 |
			C5:2 B4:2 A4:4 | B4:2 G4:2 E4:4 | E4:2 G4:2 C5:2 A4:2 | G4:7 -:1`,
	},
	{
		name: 'Luci sul molo',
		pace: 150,
		bar: 6,
		lead: 'concertina',
		pluck: '012321',
		chords: 'Am | F | C | G | Am | F | E | Am | C | G | Dm | Am | F | C | E | Am',
		melody: `E5:4 C5:2 | A4:5 -:1 | G4:2 C5:2 E5:2 | D5:5 -:1 |
			C5:3 B4:1 A4:2 | F4:2 A4:2 C5:2 | B4:4 G#4:2 | A4:5 -:1 |
			G4:2 C5:2 E5:2 | D5:4 B4:2 | F5:3 E5:1 D5:2 | C5:4 A4:2 |
			A4:2 F4:2 A4:2 | G4:4 E4:2 | E4:2 G#4:2 B4:2 | A4:5 -:1`,
	},
]

/** Tesa, non eroica: un battito basso che non si ferma e una melodia che torna sempre a mezzo tono dalla nota di casa. */
export const BATTLE: Tune = {
	name: 'Sotto tiro',
	pace: 304,
	bar: 8,
	lead: 'cello',
	low: true,
	pluck: '00010002',
	drum: 'x..o..xo',
	chords: 'Dm | Dm | D# | Dm | Dm | Gm | A# | A | Dm | D# | Dm | Cm | A# | D# | A | A',
	melody: `D4:6 D#4:2 | D4:8 | G4:3 F4:1 D#4:4 | D4:6 -:2 |
		D4:2 F4:2 A4:4 | A#4:6 A4:2 | G4:4 F4:4 | E4:4 C#4:4 |
		A4:6 A#4:2 | A4:2 G4:2 D#4:4 | F4:4 E4:2 D4:2 | D#4:6 D4:2 |
		D4:2 F4:2 A#4:4 | A#4:2 G4:2 D#4:4 | C#4:4 E4:4 | A4:6 -:2`,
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
