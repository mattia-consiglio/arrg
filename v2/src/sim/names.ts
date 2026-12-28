import { shuffled } from './random'

/** Servono almeno tanti nomi quante sono le isole. */
const ISLAND_NAMES = [
	'Cala Teschio',
	'Punta Gabbiano',
	'Terra Bruciata',
	'Isola del Guercio',
	'Baia Smeralda',
	'Scoglio Nero',
	'Porto Malanno',
	'Isola Tartaruga',
	'Cala Perduta',
	'Capo Tempesta',
	'Isola dei Corvi',
	'Baia del Rum',
	'Punta Forca',
	'Isola Sirena',
	'Cala Moneta',
	'Dente di Squalo',
	'Isola Senza Luna',
	'Porto Sciacallo',
	'Baia Quieta',
	'Isola del Naufrago',
	'Capo Coltello',
	'Cala Corallo',
	'Isola Vedova',
	'Punta Ancora',
	'Isola delle Spezie',
	'Baia Nebbiosa',
	'Porto Fortuna',
	'Isola Tamarindo',
	'Capo Spettro',
	'Cala dei Sette',
	'Isola Bandiera',
	'Punta Bussola',
]

const PORT_NAMES = [
	'Porto Vecchio',
	'Molo Storto',
	'Approdo Rosso',
	'Darsena del Boia',
	'Porto Barile',
	'Molo dei Gatti',
	'Ancoraggio Salato',
	'Porto Polena',
	'Darsena Verde',
	'Molo Spezzato',
	'Porto Bombarda',
	'Approdo dei Folli',
	'Porto Conchiglia',
	'Molo Benedetto',
	'Darsena Muta',
	'Porto Randagio',
	'Approdo del Nostromo',
	'Porto Civetta',
	'Molo Lungo',
	'Porto Sestante',
]

/** Oltre il primo mare i nomi si compongono: ne servono sempre di nuovi. */
const LANDS = ['Isola', 'Cala', 'Baia', 'Capo', 'Punta', 'Scoglio', 'Rada']
const LAND_ENDS = [
	'del Corsaro', 'del Vento', 'della Lanterna', 'del Pellicano', 'della Balena', 'dei Relitti', 'del Timone', 'della Bonaccia', 'del Mezzomarinaio',
	'dei Granchi', 'della Mezzaluna', 'del Forziere', 'dei Giuramenti', 'del Cannone', 'della Marea', 'del Pappagallo', 'dei Fuochi', 'del Silenzio',
]
const HARBOURS = ['Porto', 'Molo', 'Approdo', 'Darsena', 'Ancoraggio', 'Banchina', 'Scalo']
const HARBOUR_ENDS = [
	'del Nocchiero', 'della Gomena', 'dei Contrabbandieri', 'del Mozzo', 'della Vela Nera', 'del Gancio', 'dei Tre Barili', 'della Vedetta', 'del Calafato',
	'del Riscatto', 'della Rete', 'dei Disertori', 'del Doblone', 'della Prua', 'dei Bucanieri', 'del Sartiame', 'della Campana', 'del Vecchio Lupo',
]

/** I nomi di un mare lontano: tutti i mari pescano dallo stesso mazzo, così nel mondo non ce ne sono due uguali. */
function farNames(starts: string[], ends: string[], seed: number, sea: number, count: number) {
	const deck = shuffled(starts.flatMap(start => ends.map(end => `${start} ${end}`)), seed)
	return Array.from({ length: count }, (_, i) => {
		const at = (sea - 2) * count + i
		const lap = Math.floor(at / deck.length)
		return deck[at % deck.length] + (lap ? ` ${lap + 1}` : '')
	})
}
export const farIslandNames = (seed: number, sea: number, count: number) => farNames(LANDS, LAND_ENDS, seed, sea, count)
export const farPortNames = (seed: number, sea: number, count: number) => farNames(HARBOURS, HARBOUR_ENDS, seed + 1, sea, count)

/** Gli stessi nomi per lo stesso seme, mai due uguali. */
export const islandNames = (seed: number, count: number) =>
	shuffled(ISLAND_NAMES, seed).slice(0, count)

export const portNames = (seed: number, count: number) => shuffled(PORT_NAMES, seed).slice(0, count)
