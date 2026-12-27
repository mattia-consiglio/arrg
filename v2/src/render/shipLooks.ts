/** Come cambia una nave livello per livello. Aggiungere un aspetto vuol dire aggiungere una riga. */

/** Quadra di traverso, aurica dietro l'albero, latina a triangolo su un'antenna inclinata. */
export type Rig = 'square' | 'gaff' | 'lateen'

export interface Mast {
	/** Posto lungo la nave, 0 a poppa e 1 a prua. */
	at: number
	/** Altezza rispetto alla lunghezza dello scafo. */
	height: number
	rig: Rig
	/** Vele quadre una sopra l'altra. */
	sails: number
}

export interface Look {
	name: string
	hull: { wood: number; plank: number; band: number; trim: number }
	/** Altezza del fianco in cubetti. */
	depth: number
	/** Piani del castello di poppa e di prua. */
	stern: number
	bow: number
	gunRows: number
	masts: Mast[]
	/** Fiocchi tra il primo albero e il bompresso. */
	jibs: number
	/** Una vela anche sotto il bompresso. */
	spritsail?: true
	nest?: true
	rigging?: true
	/** Oblò lungo lo scafo, accesi di notte. */
	portholes?: true
	/** Gallerie sporgenti ai lati della poppa. */
	galleries?: true
	figurehead?: true
	/** Una lancia sul ponte. */
	boat?: true
	lanterns: number
	pattern: 'patched' | 'plain' | 'striped' | 'bordered'
}

const RAW = { wood: 0xa8703f, plank: 0x925e33, band: 0xc28a52, trim: 0xc99a62 }
const OAK = { wood: 0x8a5230, plank: 0x7a4729, band: 0, trim: 0xd9a441 }
const TAR = { wood: 0x6a4028, plank: 0x5a3521, band: 0, trim: 0xe0cfa4 }
const NAVY = { wood: 0x3b5570, plank: 0x314860, band: 0xe9e2cc, trim: 0xe9e2cc }
const RED = { wood: 0x7a3226, plank: 0x692a20, band: 0xe0b04a, trim: 0xf0c04a }
const BLACK = { wood: 0x34302f, plank: 0x2a2726, band: 0xd9a63f, trim: 0xf0c04a }
const ROYAL = { wood: 0x2b2733, plank: 0x231f2a, band: 0xa3262f, trim: 0xffd05a }

export const SHIP_LOOKS: Look[] = [
	{
		name: 'Barca', hull: RAW, depth: 7, stern: 0, bow: 0, gunRows: 1, jibs: 0, lanterns: 0, pattern: 'patched',
		masts: [{ at: 0.56, height: 0.66, rig: 'lateen', sails: 1 }],
	},
	{
		name: 'Sloop', hull: RAW, depth: 7.5, stern: 1, bow: 0, gunRows: 1, jibs: 1, lanterns: 1, pattern: 'plain',
		masts: [{ at: 0.6, height: 0.86, rig: 'gaff', sails: 1 }],
	},
	{
		name: 'Goletta', hull: OAK, depth: 7, stern: 1, bow: 0, gunRows: 1, jibs: 2, lanterns: 1, pattern: 'plain',
		masts: [{ at: 0.34, height: 0.82, rig: 'gaff', sails: 1 }, { at: 0.68, height: 0.74, rig: 'gaff', sails: 1 }],
	},
	{
		name: 'Brigantino', hull: OAK, depth: 8, stern: 1, bow: 1, gunRows: 1, jibs: 1, rigging: true, lanterns: 1, pattern: 'striped',
		masts: [{ at: 0.3, height: 0.72, rig: 'gaff', sails: 1 }, { at: 0.68, height: 0.76, rig: 'square', sails: 2 }],
	},
	{
		name: 'Brigantino da guerra', hull: TAR, depth: 10, stern: 2, bow: 1, gunRows: 1, jibs: 2, rigging: true, nest: true, lanterns: 1, pattern: 'plain',
		masts: [{ at: 0.32, height: 0.8, rig: 'square', sails: 3 }, { at: 0.68, height: 0.72, rig: 'square', sails: 3 }],
	},
	{
		name: 'Caravella', hull: OAK, depth: 11, stern: 3, bow: 2, gunRows: 1, jibs: 0, rigging: true, nest: true, portholes: true, lanterns: 1, pattern: 'striped',
		masts: [
			{ at: 0.16, height: 0.52, rig: 'lateen', sails: 1 },
			{ at: 0.46, height: 0.74, rig: 'square', sails: 2 },
			{ at: 0.76, height: 0.58, rig: 'square', sails: 2 },
		],
	},
	{
		name: 'Fregata', hull: NAVY, depth: 13, stern: 2, bow: 1, gunRows: 2, jibs: 3, rigging: true, nest: true, portholes: true, boat: true, figurehead: true, lanterns: 2, pattern: 'plain',
		masts: [
			{ at: 0.2, height: 0.62, rig: 'square', sails: 3 },
			{ at: 0.48, height: 0.8, rig: 'square', sails: 4 },
			{ at: 0.75, height: 0.7, rig: 'square', sails: 3 },
		],
	},
	{
		name: 'Galeone', hull: RED, depth: 14, stern: 5, bow: 2, gunRows: 2, jibs: 0, spritsail: true, rigging: true, nest: true, portholes: true, boat: true, figurehead: true, lanterns: 2, pattern: 'striped',
		masts: [
			{ at: 0.12, height: 0.44, rig: 'lateen', sails: 1 },
			{ at: 0.3, height: 0.5, rig: 'lateen', sails: 1 },
			{ at: 0.54, height: 0.72, rig: 'square', sails: 3 },
			{ at: 0.79, height: 0.6, rig: 'square', sails: 2 },
		],
	},
	{
		name: 'Vascello di linea', hull: BLACK, depth: 18, stern: 3, bow: 1, gunRows: 3, jibs: 3, rigging: true, nest: true, portholes: true, galleries: true, boat: true, figurehead: true, lanterns: 3, pattern: 'bordered',
		masts: [
			{ at: 0.18, height: 0.6, rig: 'square', sails: 4 },
			{ at: 0.47, height: 0.78, rig: 'square', sails: 5 },
			{ at: 0.76, height: 0.68, rig: 'square', sails: 4 },
		],
	},
	{
		name: 'Regina dei mari', hull: ROYAL, depth: 19, stern: 6, bow: 3, gunRows: 3, jibs: 2, spritsail: true, rigging: true, nest: true, portholes: true, galleries: true, boat: true, figurehead: true, lanterns: 3, pattern: 'bordered',
		masts: [
			{ at: 0.1, height: 0.42, rig: 'lateen', sails: 1 },
			{ at: 0.3, height: 0.62, rig: 'square', sails: 4 },
			{ at: 0.54, height: 0.78, rig: 'square', sails: 5 },
			{ at: 0.79, height: 0.64, rig: 'square', sails: 4 },
		],
	},
]
