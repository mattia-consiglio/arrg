import { shuffled } from './random'

/** Nomi propri delle isole. Servono almeno tanti nomi quante sono le isole. */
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

/** Gli stessi nomi per lo stesso seme, mai due uguali. */
export const islandNames = (seed: number, count: number) =>
	shuffled(ISLAND_NAMES, seed).slice(0, count)
