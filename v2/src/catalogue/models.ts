import * as THREE from 'three'
import * as buildings from '../render/buildings'
import { bars, boxed, GOLD, rings } from '../render/cargo'
import type { Builder } from '../render/builder'
import { BEASTS } from '../render/beastModel'
import { ANVIL, loadOf, RIM } from '../render/figures'
import { FIST, HANDLE, HANDS, HOLD, HOLDS, LIP, type Grip } from '../render/body'
import { forearm } from '../render/clothes'
import { loadFine } from '../render/fine'
import { bush, cropModel, flotsam, stump, tree, tuft, type CropId, type TreeId } from '../render/flora'
import type { SkinId } from '../render/islandSkin'
import type { ShipCategory } from '../render/shipModel'
import { towerGeometry } from '../render/towerModel'
import { CATEGORIES } from '../sim/data'
import type { GoodId } from '../sim/types'
import { bring } from './loaded'
import { man, woman, type Frame, type Land, type Stage } from './stage'

export interface Model {
	/** Il numero con cui parlarne: non cambia se se ne aggiungono altri in fondo al gruppo. */
	id: string
	name: string
	note: string
	make: (stage: Stage) => Frame | void
	/** Ciò che va scaricato prima di disegnarlo. */
	wait?: () => Promise<void>
}
export interface Group {
	letter: string
	title: string
	models: Model[]
}

const groups: Group[] = []
/** L'ultimo dato è ciò che va aspettato: una funzione, o i file dei modelli fatti con Blender. */
const group = (letter: string, title: string) => {
	const models: Model[] = []
	groups.push({ letter, title, models })
	return (name: string, note: string, make: Model['make'], wait?: Model['wait'] | string | string[]) => void models.push({ id: `${letter}${models.length + 1}`, name, note, make, wait: typeof wait === 'string' || Array.isArray(wait) ? async () => void (await Promise.all([wait].flat().map(loadFine))) : wait })
}
const FRONT = Math.PI / 4 - 0.6
const smith = { apron: 0x6a4a34, hat: null, beard: true } as const

const building = group('E', 'Edifici')
const built = (name: string, note: string, draw: (b: Builder) => void, land: Land = { top: 'grass', dirt: 0.72 }) => building(name, note, s => {
	s.land = land
	s.prop(draw, 0, 0, FRONT)
})
built('Magazzino', 'Magazzino dell’isola: qui si portano le merci di tutti i porti', buildings.warehouse)
built('Casa', 'Casa di chi vive in un porto tuo; ognuna ha misure diverse', b => buildings.house(b, 3, 'player'))
built('Casa nemica', 'La stessa casa in un porto nemico, col tetto rosso', b => buildings.house(b, 5, 'enemy'))
built('Torre di guardia', 'Torre in pietra del forte, con la bandiera del porto', buildings.watchtower)
building('Torre con i cannoni', 'Torre sugli scogli che spara alle navi nemiche', s => { s.land = { top: 'sea' }; s.tower(towerGeometry('player')) })
building('Molo', 'Pontile di legno dove attraccano le navi', s => { s.land = { top: 'sea' }; s.prop(b => buildings.pier(b, 1.4), 0, 0, Math.PI / 2 + 0.2) })
built('Scalo dei cantieri', 'Scheletro di una nave in costruzione, con i tronchi pronti', buildings.slipway, { top: 'sand' })
building('Mulino', 'Mulino a vento che macina il grano in farina', s => {
	s.prop(buildings.mill, 0, 0, FRONT)
	const arms = s.prop(buildings.millArms, Math.sin(FRONT) * buildings.MILL.out, Math.cos(FRONT) * buildings.MILL.out, FRONT, buildings.MILL.hub)
	arms.rotation.order = 'YXZ'
	return time => void (arms.rotation.z = time * 0.6)
})
built('Distilleria', 'Trasforma la canna da zucchero in rum: alambicchi di rame e barili', buildings.distillery)
built('Segheria', 'Tettoia dove i tronchi diventano assi, con la sega', buildings.sawmill)
building('Fonte', 'Laghetto d’acqua dolce con il pozzo', s => {
	s.prop(buildings.spring, 0, 0, FRONT)
	s.pond(FRONT)
})
built('Miniera di ferro', 'Ingresso scavato nella roccia, con binari e minerale', b => buildings.mine(b))
built('Miniera d’oro', 'Come quella di ferro, con mucchi d’oro grezzo', b => buildings.mine(b, true))
built('Fonderia', 'Altoforno che fonde il minerale; sotto la tettoia i lingotti', buildings.smelter)
built('Fonderia dei cannoni', 'Bottega con la forgia accesa, l’incudine e i cannoni finiti', buildings.arsenal)
built('Forno', 'Forno a cupola che cuoce le gallette, con i sacchi di farina', buildings.bakery)
built('Affumicatoio', 'Capanno dove si affumica il pesce per le razioni', buildings.smokehouse)
built('Tessitoria', 'Bottega dei tessitori: tele tinte stese ad asciugare', buildings.weavery)
built('Zecca', 'Edificio in pietra dove l’oro diventa lingotti', buildings.mint)
built('Gioielleria', 'Bottega elegante con la vetrina e il banco delle gemme', buildings.jeweller)
built('Deposito del legname', 'Cataste di tronchi e capanna dei boscaioli', buildings.lumberyard)
building('Faro', 'Faro con la casa del guardiano; di notte ruota il fascio', s => {
	s.land = { top: 'grass', dirt: 0.5 }
	s.prop(buildings.lighthouse, 0, 0, FRONT)
	s.beam(buildings.LAMP_HEIGHT)
})

/** Gli edifici ricavati dai modelli in alta definizione: stesse misure e stessi ingombri di quelli qui sopra. */
const fineBuilt = (name: string, note: string, file: string, land: Land = { top: 'grass', dirt: 0.72 }, more: (s: Stage) => void | Frame = () => {}) => building(`${name}, da Blender`, `Prova: ${note}`, s => {
	s.land = land
	s.fine(`edifici/${file}`, 0, 0, land.top === 'sea' && file === 'molo1' ? Math.PI / 2 + 0.2 : FRONT)
	return more(s)
}, file === 'mulino1' ? ['edifici/mulino1', 'edifici/pale1'] : `edifici/${file}`)
fineBuilt('Casa 2', 'scuri verdi e casse accanto alla porta', 'casa2')
fineBuilt('Casa 3', 'scuri azzurri e fiori sul davanzale', 'casa3')
fineBuilt('Casa nemica 2', 'tetto rosso, scuri blu', 'casa_nemica2')
fineBuilt('Pozzo', 'con la sua tettoia e il secchio appeso', 'pozzo1')
fineBuilt('Lampione', 'palo e lanterna per sentieri e moli', 'lampione1')
fineBuilt('Staccionata', 'due metri, da ripetere', 'staccionata1')
fineBuilt('Binario dritto', 'due metri di rotaie della miniera', 'binario1')
fineBuilt('Binario in curva', 'un ottavo di giro', 'binario2')
fineBuilt('Magazzino', 'tavole e coppi veri, i battenti aperti e la merce dentro', 'magazzino1')
fineBuilt('Casa', 'travi a vista, scuri e comignolo di pietra', 'casa1')
fineBuilt('Casa nemica', 'la stessa casa col tetto rosso', 'casa_nemica1')
fineBuilt('Torre di guardia', 'muro di pietre a filari, feritoie accese di notte', 'torre1')
fineBuilt('Torre con i cannoni', 'sugli scogli, con la bandiera nera', 'fortino1', { top: 'sea' })
fineBuilt('Molo', 'assi, pali legati con le cime e due lanterne', 'molo1', { top: 'sea' })
fineBuilt('Scalo dei cantieri', 'chiglia, ordinate doppie e fasciame a metà', 'scalo1', { top: 'sand' })
fineBuilt('Mulino', 'le pale sono di tela tesa sul graticcio', 'mulino1', undefined, s => {
	const arms = s.fine('edifici/pale1', Math.sin(FRONT) * buildings.MILL.out, Math.cos(FRONT) * buildings.MILL.out, FRONT)
	if (!arms) return
	arms.position.y = buildings.MILL.hub
	arms.rotation.order = 'YXZ'
	return time => void (arms.rotation.z = time * 0.6)
})
fineBuilt('Distilleria', 'mattoni e alambicchi di rame battuto', 'distilleria1')
fineBuilt('Segheria', 'tetto di scandole e un tronco segato a metà', 'segheria1')
fineBuilt('Fonte', 'lo specchio d’acqua fra i sassi, ninfee e il pozzo', 'fonte1', undefined, s => s.pond(FRONT))
fineBuilt('Miniera di ferro', 'l’altura è roccia vera da ogni lato', 'miniera1')
fineBuilt('Miniera d’oro', 'la stessa altura, con l’oro grezzo', 'miniera_oro1')
fineBuilt('Fonderia', 'altoforno di mattoni, la colata e i lingotti roventi', 'fonderia1')
fineBuilt('Fonderia dei cannoni', 'la forgia accesa, l’incudine e i cannoni sull’affusto', 'arsenale1')
fineBuilt('Forno', 'la cupola di mattoni e il pane sul banco', 'forno1')
fineBuilt('Affumicatoio', 'tavole scure e il pesce appeso', 'affumicatoio1')
fineBuilt('Tessitoria', 'i tini del colore e le tele stese', 'tessitoria1')
fineBuilt('Zecca', 'il portico di pietra chiara e i lingotti d’oro', 'zecca1')
fineBuilt('Gioielleria', 'la vetrina sporgente e il banco delle gemme', 'gioielleria1')
fineBuilt('Deposito del legname', 'cataste di tronchi con gli anelli', 'legname1')
fineBuilt('Faro', 'come l’attuale, a strisce; di notte ruota il fascio', 'faro1', { top: 'grass', dirt: 0.5 }, s => s.beam(buildings.LAMP_HEIGHT))
fineBuilt('Faro d’epoca', 'solo una proposta: pietra a vista e cupola di ferro, come nel primo Settecento', 'faro_epoca1', { top: 'grass', dirt: 0.5 }, s => s.beam(buildings.LAMP_HEIGHT))

const goods = group('M', 'Merci trasportate')
const carried: [GoodId, string, string][] = [
	['food', 'Frutta', 'Ananas, banane, arance, mango e cocco'], ['grain', 'Grano', 'Un covone in spalla'], ['cane', 'Canna da zucchero', 'Fusti a nodi, ciuffo verde'], ['cotton', 'Cotone', 'Batuffoli appena colti'],
	['flour', 'Farina', 'Sacco legato'], ['biscuit', 'Gallette', 'Gallette da mare, bucherellate'], ['ration', 'Razioni', 'Pesce secco, pane e una giara d’olio'], ['cloth', 'Tela', 'Tre rotoli legati'],
	['water', 'Acqua', 'Barile di legno chiaro'], ['rum', 'Rum', 'Barile di legno scuro'], ['wood', 'Legname', 'Tronchetti con la corteccia'], ['plank', 'Assi', 'Legate con la corda'],
	['iron', 'Minerale di ferro', 'Sassi spaccati'], ['nugget', 'Oro grezzo', 'Pepite e quarzo'], ['ingot', 'Lingotti di ferro', 'Impilati su due assi'], ['bullion', 'Lingotti d’oro', 'Impilati su due assi'],
	['cannon', 'Cannoni', 'La canna, senza affusto'], ['jewel', 'Gioielli', 'Scrigno aperto'], ['claw', 'Merci rare', 'Cassa chiusa, legata'],
]
for (const [i, [good, name, note]] of carried.entries()) goods(name, note, s => s.person(i % 2 ? woman() : man({ hat: null }), { load: loadOf(good), speed: 1.15 }))
for (const [i, [good, name]] of carried.entries()) if (i < 18) goods(name + ' sul carretto', 'La stessa merce caricata sul carretto tra due porti', s => s.wagon(loadOf(good)))
goods('Carrello con il ferro', 'Esce dalla miniera', s => { s.part('cart', 0); s.part('ore', 0, 0x9a7a66) })
goods('Carrello con l’oro', 'Esce dalla miniera d’oro', s => { s.part('cart', 0); s.part('ore', 0, 0xe6b840) })
/** Le stesse merci rifatte con Blender, a misura vera: il file in `render/fine/merci`, il nome, la nota. */
for (const [file, name, note] of [
	['covone', 'Covone di grano', 'legato con la sua stessa paglia'], ['canne', 'Canna da zucchero', 'fusti a nodi, tagliati con la roncola'], ['cesto', 'Cotone', 'i fiocchi appena colti in un cesto intrecciato'],
	['farina', 'Farina', 'sacco di tela stretto con la corda'], ['gallette', 'Gallette', 'gallette da mare bucherellate, in tre file'], ['razioni', 'Razioni', 'pesce secco, due pani e una giara d’olio con il tappo di sughero'],
	['tela', 'Tela', 'tre rotoli legati'], ['botte_acqua', 'Acqua', 'barile di doghe chiare'], ['botte', 'Rum', 'botte di quercia, diciotto doghe e sei cerchi'],
	['legname', 'Legname', 'sette tronchetti con la corteccia'], ['assi', 'Assi', 'sei assi segate e legate'], ['mucchio', 'Minerale di ferro', 'sassi spaccati in una cassetta'],
	['sassi_oro', 'Oro grezzo', 'pepite nel quarzo'], ['lingotti', 'Lingotti di ferro', 'pani colati, a strati incrociati'], ['lingotti_oro', 'Lingotti d’oro', 'su due assi'],
	['cannone', 'Cannone', 'la canna da un metro, con orecchioni e codone'], ['forziere', 'Gioielli', 'monete, perle e pietre nello scrigno di noce'], ['rare', 'Merci rare', 'cassa chiodata e legata in croce'],
] as const) goods(`${name}, da Blender`, `Prova: ${note}`, s => void s.fine(`merci/${file}`, 0, 0, 0.35), `merci/${file}`)
for (const [file, name] of [['carrello_ferro', 'Carrello con il ferro'], ['carrello_oro', 'Carrello con l’oro']] as const)
	goods(`${name}, da Blender`, 'Prova: cassa di assi, fasce e bulloni di ferro, ruote piccole con la gola. Misure stimate', s => void s.fine(`merci/${file}`, 0, 0, 0.35), `merci/${file}`)
goods('Contrabbando, da Blender', 'Prova: il telo tirato a metà e il gufo, il segno dei contrabbandieri', s => void s.fine('merci/contrabbando1', 0, 0, 0.35), 'merci/contrabbando1')
goods('Palla di cannone, da Blender', 'Prova: ghisa colata, venti centimetri', s => { const ball = s.fine('merci/palla1'); if (ball) ball.position.y += 0.1 }, 'merci/palla1')
goods('Palla incatenata, da Blender', 'Prova: due mezze palle e la catena, per tagliare gli alberi', s => { const shot = s.fine('merci/catena_tiro1'); if (shot) shot.position.y += 0.1 }, 'merci/catena_tiro1')
goods('Carretto vuoto, da Blender', 'Prova: assi di quercia, ruote a dodici raggi cerchiate di ferro; senza la bestia poggia su due gambe', s => void s.fine('merci/carretto', 0, 0, 0.35), 'merci/carretto')
/** Merci aperte in cima: non si possono impilare. */
const OPEN = new Set<string>(['cesto', 'razioni', 'mucchio', 'forziere'])
for (const [file, name] of [
	['botte', 'Rum'], ['botte_acqua', 'Acqua'], ['farina', 'Farina'], ['cesto', 'Cotone'], ['razioni', 'Razioni'], ['tela', 'Tela'], ['legname', 'Legname'], ['assi', 'Assi'], ['canne', 'Canna da zucchero'], ['covone', 'Grano'],
	['mucchio', 'Minerale di ferro'], ['lingotti', 'Lingotti di ferro'], ['lingotti_oro', 'Lingotti d’oro'], ['cannone', 'Cannoni'], ['forziere', 'Gioielli'], ['rare', 'Merci rare'],
] as const) goods(`${name} sul carretto, da Blender`, 'Prova: le merci a misura vera nel cassone del carretto', s => s.fineCart(`merci/${file}`, OPEN.has(file) ? 'attrezzi/cassa' : undefined), ['merci/carretto', 'attrezzi/cassa', `merci/${file}`])
goods('Covone nel campo', 'Aspetta chi lo porta via', s => s.part('sheaf', 0.5))

const things = group('O', 'Attrezzi e oggetti')
for (const [part, name, note] of [['pick', 'Piccone', 'Una punta e uno scalpello'], ['axe', 'Ascia', 'Dei boscaioli'], ['hammer', 'Mazza', 'Di fabbri e carpentieri'], ['scythe', 'Falce', 'Per grano e canne'], ['broom', 'Scopa', 'Di saggina'], ['can', 'Annaffiatoio', 'Per i fiori delle case'], ['ladle', 'Mestolo da fonditore', 'Per il ferro fuso'], ['rod', 'Canna da pesca', 'Sul molo']] as const)
	things(name, note, s => s.part(part, 1.1, undefined, 0, 0, { x: 0, y: -Math.PI / 4 }))
/** Gli attrezzi rifatti con Blender: il file in `render/fine/attrezzi`, il nome, la nota, e quanto si alza da terra. */
for (const [file, name, note] of [
	['piccone', 'Piccone', 'una punta e uno scalpello'], ['ascia', 'Ascia', 'manico curvo di frassino'], ['martello', 'Martello', 'da fabbro'], ['tenaglie', 'Tenaglie', 'da fabbro, con il perno'], ['falce', 'Falce fienaia', 'per il grano, con le due manopole'],
	['roncola', 'Roncola', 'lama corta a una mano, per la canna'], ['sega', 'Sega a due', 'si tira in due, uno per parte'], ['scopa', 'Scopa', 'di saggina legata'], ['annaffiatoio', 'Annaffiatoio', 'di rame battuto'], ['mestolo', 'Mestolo da fonditore', 'per il ferro fuso'],
	['canna_pesca', 'Canna da pesca', 'sottile in punta'], ['sciabola', 'Sciabola da abbordaggio', 'lama curva di 62 centimetri e coccia di ferro'], ['incudine', 'Ceppo con incudine', 'il ceppo è cerchiato di ferro'], ['secchio', 'Secchio', 'doghe, cerchi e acqua'],
	['giogo', 'Giogo', 'si porta sulle spalle, con due secchi'], ['carriola', 'Carriola', 'tutta di legno, la ruota cerchiata'], ['cassa', 'Cassa', 'assi e chiodi'], ['sacco', 'Sacco', 'di iuta, piegato a sella sulla spalla'], ['fiori', 'Vaso di fiori', 'per le case'], ['lanterna', 'Lanterna', 'latta e vetro, con la candela accesa'],
] as const) things(`${name}, da Blender`, `Prova: ${note}`, s => void s.fine(`attrezzi/${file}`, 0, 0, 0.35), `attrezzi/${file}`)
things('Ceppo con incudine', 'Davanti alle botteghe', s => s.part('block', 0.2))
things('Cesta', 'Di vimini', s => s.part('basket', 0.1))
things('Botte', 'Doghe e cerchi di ferro', s => void s.prop(b => buildings.cask(b, [0, 0, 0])))
things('Cassa', 'Assi inchiodate', s => void s.prop(b => buildings.crate(b, [0, 0, 0], 0.8), 0, 0, 0.3))
things('Sacco', 'Di iuta', s => void s.prop(b => buildings.sack(b, [0, 0, 0], 3)))
things('Lanterna', 'Moli, magazzini e miniere', s => void s.prop(b => {
	buildings.lantern(b, [0, 0.05, 0])
	b.lamp([0, 0.09, 0.1], 0.16, 0.2)
	b.at(0, 0, 0, Math.PI / 2, () => b.lamp([0, 0.09, 0.1], 0.16, 0.2))
}))
things('Pila di lingotti d’oro', 'Davanti alla zecca', s => void s.prop(b => bars(b, [0, 0, 0], 4, GOLD), 0, 0, 0.3))
things('Lingotto appena colato', 'Si raffredda nella forma', s => s.part('casting', 0.02, 0xff9a40, 0, 0, { x: 0, y: 0.3 }))
things('Boa di giorno', 'Lanterna spenta', s => s.buoy(0))
things('Boa di notte', 'Lanterna accesa', s => s.buoy(1))
things('Staccionata', 'Attorno ai campi', s => void s.prop(b => buildings.fence(b, [-1.5, 0, 0], [1.5, 0, 0]), 0, 0, 0.4))
things('Carretto vuoto', 'Fa la spola tra due porti', s => s.wagon(null))

const people = group('P', 'Persone e azioni')
people('Uomo che cammina', 'Il tallone si alza e il piede si piega', s => s.person(man({ vest: 0x4a3526, hat: null }), { speed: 1.35 }))
people('Donna che cammina', 'La gonna segue il passo', s => s.person(woman(), { speed: 1.3 }))
people('Bambino che corre', 'Gioca per il villaggio', s => s.person(man({ size: 0.65, broad: 1.1, shirt: 0x627f52, hat: null }), { speed: 2.4 }))
people('Minatore', 'Piccone', s => s.person(man({ beard: true, hat: 'scarf', hatColor: 0x6b5638, vest: 0x5b3b32 }), { gesture: 'pick', turn: 0.6 }))
people('Boscaiolo', 'Ascia', s => s.person(man({ beard: true, hat: null, vest: 0x3c4a3e }), { gesture: 'axe', turn: 0.6 }))
people('Fabbro', 'Batte il ferro rovente sull’incudine', s => { s.person(man(smith), { gesture: 'hammer', z: -ANVIL.ahead / 2, turn: -Math.PI / 4 }); s.part('block', 0, undefined, 0, ANVIL.ahead / 2) })
people('Fonditore', 'Mestolo del ferro fuso', s => s.person(man(smith), { gesture: 'ladle', turn: 0.6 }))
people('Mietitore', 'Falce', s => s.person(man(), { gesture: 'scythe', turn: -0.3 }))
people('Chi spazza', 'Davanti alle case', s => s.person(woman({ apron: 0xd8cdb8 }), { gesture: 'broom', turn: 0.4 }))
people('Chi annaffia', 'I fiori sotto le finestre', s => s.person(woman(), { gesture: 'can', turn: 0.5 }))
people('Chi raccoglie', 'Nei campi, china a terra', s => s.person(woman({ hat: 'straw' }), { gesture: 'gather', turn: 0.5 }))
people('Pescatore', 'In fondo al molo', s => s.person(man(), { gesture: 'rod', turn: 0.5 }))
people('Chi solleva', 'Prende e posa i carichi', s => s.person(man({ hat: null }), { gesture: 'lift', turn: 0.5 }))
people('Chi chiacchiera', 'Due vicini', s => { s.person(woman(), { gesture: 'talk', x: -0.4, z: 0.4, turn: Math.PI / 2 }); s.person(man({ vest: 0x3d3f52 }), { gesture: 'talk', x: 0.4, z: -0.4, turn: -Math.PI / 2 }) })
people('Chi aspetta', 'Mani sui fianchi', s => s.person(man({ manner: 0.8 }), { gesture: 'wait' }))
people('Chi spinge il carrello', 'Dalla miniera al deposito', s => { s.person(man({ hat: 'scarf', hatColor: 0x6b5638, beard: true }), { gesture: 'push', speed: 0.8, x: 0, z: -0.92 - RIM.ahead + 0.04, turn: -Math.PI / 4 }); s.part('cart', 0); s.part('ore', 0, 0x9a7a66) })
people('Chi porta la cesta a due mani', 'Una mano per lato', s => s.person(man({ hat: null, manner: 0.2 }), { load: loadOf('food'), speed: 1.1 }))
people('Mani', 'Distesa, a riposo, su un manico, sotto una cassa, sull’orlo di una cesta', s => {
	s.land = { top: 'plank' }
	const row = (['open', 'rest', 'fist', 'crate', 'basket'] as Grip[]).map((grip, i) => ({ grip, x: (i - 2) * 0.19, hold: HOLDS[`${grip}R`] }))
	/** Le mani stanno in su: ciò che pende dal polso qui sale. */
	const raised = (b: Builder, x: number, draw: () => void) => b.at(x, 0.36, 0, 0, draw, [0, Math.PI])
	const skin = new THREE.Color(0xc98f66)
	const { geometry } = s.prop(b => { for (const { grip, x } of row) raised(b, x, () => { forearm(b, 1); HANDS[`${grip}R`](b) }) }, 0, 0, Math.PI / 4)
	const tint = geometry.getAttribute('color')
	for (let i = 0; i < tint.count; i++) tint.setXYZ(i, tint.getX(i) * skin.r, tint.getY(i) * skin.g, tint.getZ(i) * skin.b)
	s.prop(b => {
		const [, , fist, crate, basket] = row
		const [x, y] = [-FIST.out - fist.hold.out, fist.hold.down - FIST.down]
		raised(b, fist.x, () => b.tube([[x, y, -0.16], [x, y, 0.16]], () => HANDLE, 10, 1, { skin: 'plank', color: 0x8a6238 }))
		raised(b, crate.x, () => b.box([-HOLD.out - crate.hold.out - 0.06, crate.hold.down - HOLD.up - 0.022, 0], [0.12, 0.2, 0.2], { skin: 'plank', color: 0xb08a58 }, 'y', true))
		const rim = [-LIP.out - basket.hold.out, basket.hold.down - LIP.down]
		raised(b, basket.x, () => b.tube([[rim[0], rim[1], -0.14], [rim[0], rim[1], 0.14]], () => 0.022, 10, 1, { skin: 'bark', color: 0xcaa062 }))
	}, 0, 0, Math.PI / 4)
})
/** Persone fatte con Blender: la cartella in `render/people`, il nome, la nota. */
const fromBlender: [string, string, string][] = [
	['portatrice', 'Portatrice di frutta', 'Prova nata da Blender: corpo vero, gonna e camicia simulate, una mano sull’orlo'],
	['lavoratore', 'Uomo da lavoro', 'Prova nata da Blender: gilet, calzoni larghi al ginocchio, calze e scarpe con la fibbia'],
	['fabbro', 'Fabbro', 'Prova nata da Blender: grembiule di cuoio, tiene il ferro rovente con le tenaglie e lo batte sull’incudine; di notte il ferro fa luce'],
	['lanternaio', 'Uomo con la lanterna', 'Prova nata da Blender: tricorno e gilet; di notte cammina nella luce della sua lanterna'],
	['facchino', 'Facchino', 'Prova nata da Blender: solleva una cassa da terra piegando le ginocchia'],
	['minatore', 'Minatore', 'Prova nata da Blender: colpisce la roccia con il piccone, fazzoletto in testa'],
	['mietitore', 'Mietitore', 'Prova nata da Blender: cappello di paglia e falce fienaia, tagliata bassa da destra a sinistra'],
	['boscaiolo', 'Boscaiolo', 'Prova nata da Blender: taglia un tronco con l’ascia, tenuta a due mani'],
	['tagliacanna', 'Tagliatore di canna', 'Prova nata da Blender: lama corta in una mano, l’altra tiene le canne'],
	['segatore', 'Segatore', 'Prova nata da Blender: tira la sega lunga, senza gilet perché le braccia passano davanti al petto'],
	['fonditore', 'Fonditore', 'Prova nata da Blender: versa il metallo con il mestolo lungo; di notte il metallo fa luce'],
	['pescatore', 'Pescatore', 'Prova nata da Blender: tiene la canna e aspetta'],
	['giogo', 'Uomo con il giogo', 'Prova nata da Blender: due secchi d’acqua appesi al giogo, le mani sulle corde'],
	['sacco', 'Uomo con il sacco', 'Prova nata da Blender: porta un sacco di farina sulla spalla'],
	['cassa', 'Uomo con la cassa', 'Prova nata da Blender: porta una cassa davanti a sé'],
	['carriola', 'Uomo con la carriola', 'Prova nata da Blender: spinge la carriola di assi'],
	['carrellante', 'Uomo del carrello', 'Prova nata da Blender: spinge il carrello della miniera'],
	['capitano', 'Capitano', 'Prova nata da Blender: in guardia con la sciabola, tricorno e gilet rosso'],
	['pirata', 'Pirata', 'Prova nata da Blender: in guardia con la sciabola, fazzoletto in testa'],
	['attesa', 'Uomo fermo', 'Prova nata da Blender: sta in piedi e si guarda intorno'],
	['chiacchierone', 'Uomo che parla', 'Prova nata da Blender: parla muovendo le mani'],
	['bambino', 'Bambino che corre', 'Prova nata da Blender: proporzioni vere di un bambino, calzoni al ginocchio'],
	['donna', 'Donna che cammina', 'Prova nata da Blender: gonna, camicia e corpetto allacciato'],
	['comare', 'Donna che parla', 'Prova nata da Blender: grembiule e fazzoletto, una mano sul fianco'],
	['spazzina', 'Donna che spazza', 'Prova nata da Blender: scopa di saggina a due mani'],
	['annaffiatrice', 'Donna che annaffia', 'Prova nata da Blender: versa l’acqua sui fiori con l’annaffiatoio'],
	['raccoglitrice', 'Raccoglitrice di cotone', 'Prova nata da Blender: coglie i fiocchi dalla pianta, con la cesta accanto'],
	['timoniere', 'Timoniere', 'Prova nata da Blender: alla ruota del timone, la gira di poco da una parte e dall’altra senza lasciarla'],
	['cannoniere', 'Cannoniere', 'Prova nata da Blender: abbassa il buttafuoco sul cannone e lo rialza; di notte la miccia è accesa'],
	['vedetta', 'Vedetta', 'Prova nata da Blender: scruta il mare con il cannocchiale all’occhio'],
]
for (const [folder, name, note] of fromBlender) people(`${name}, da Blender`, note, s => s.walker(folder), () => bring(folder))
people('Carrettiere, da Blender', 'Prova nata da Blender: seduto a cassetta con le redini in mano, i piedi sull’asse tra le stanghe', s => {
	s.fine('merci/carretto')
	s.walker('carrettiere', 0, 0.771, 1.25)
}, async () => void (await Promise.all([bring('carrettiere'), loadFine('merci/carretto')])))

const nature = group('A', 'Animali e piante')
nature('Cavallo', 'Cavallo da tiro con i finimenti', s => s.beast({ horse: true, coat: 0x7a4a2c, size: 1.14 }))
nature('Cavallo grigio', 'Lo stesso cavallo con un altro mantello', s => s.beast({ horse: true, coat: 0xd8cbb8, size: 1.14 }))
nature('Asino', 'Asino da tiro: più piccolo, orecchie lunghe', s => s.beast({ horse: false, coat: 0x8f857b, size: 0.96 }))
nature('Gabbiano', 'Gabbiano in volo sopra i moli', s => { s.part('gull', 1); s.part('wing', 1); s.mirrored('wing', 1) })
for (const [id, name] of [['palm', 'Palma'], ['pine', 'Abete'], ['broad', 'Latifoglia']] as [TreeId, string][]) nature(name, 'Albero delle isole; ognuno ha misure diverse', s => void s.prop(b => tree(b, id, 0, 0, 0, 0.3, true)))
for (const [draw, name, note] of [[bush, 'Cespugli', 'Alcuni in fiore'], [tuft, 'Ciuffi d’erba', 'Sparsi nei prati'], [flotsam, 'Resti sulla riva', 'Sassi, conchiglie, legni']] as const) nature(name, note, s => void s.prop(b => { for (let i = 0; i < 6; i++) draw(b, (i % 3) * 1.1 - 1.1, 0, i > 2 ? 0.6 : -0.6, 0.13 + i * 0.151) }))
nature('Ceppo', 'Ciò che resta di un albero tagliato, con le radici', s => void s.prop(b => stump(b, 0, 0, 0, 0.3)))
for (const [id, name] of [['cane', 'Canna da zucchero'], ['grain', 'Grano'], ['cotton', 'Cotone']] as [CropId, string][])
	nature(name + ' nel campo', 'Piante coltivate, pronte da raccogliere', s => { for (let i = 0; i < 12; i++) s.add(new THREE.Mesh(cropModel(id, i % 3), s.materials.solid), (i % 4) * 0.5 - 0.75, Math.floor(i / 4) * 0.6 - 0.6, i * 1.7) })

const fineNature = (name: string, note: string, file: string | string[], make: Model['make'] = s => void s.fine([file].flat()[0])) => nature(`${name}, da Blender`, note, make, file)
for (const [id, name, note] of [['palma', 'Palma', 'le fronde pesano e si piegano da sole'], ['abete', 'Abete', 'palchi di rami che scendono e rialzano la punta'], ['latifoglia', 'Latifoglia', 'i rami sono cresciuti cercando la luce']])
	for (const i of [1, 2, 3]) fineNature(`${name} ${i}`, `Prova: ${note}`, `natura/${id}${i}`)
for (const [i, name, note] of [[1, 'Cespuglio tondo', 'fitto, con il buio tra i rami'], [2, 'Cespuglio fiorito', 'fiori a cinque petali'], [3, 'Cespuglio sciolto', 'foglie lunghe e rami che spuntano']] as const) fineNature(name, `Prova: ${note}`, `natura/cespuglio${i}`)
const tufts = [1, 2, 3, 4, 5]
fineNature('Ciuffi d’erba', 'Prova: fili veri, qualcuno in fiore', tufts.map(i => `natura/ciuffo${i}`), s => { for (const [k, i] of tufts.entries()) s.fine(`natura/ciuffo${i}`, (k % 3) * 0.7 - 0.7, k > 2 ? 0.45 : -0.45, k) })
for (const [i, note] of [[1, 'sassi e capesante'], [2, 'una stella marina tra le conchiglie'], [3, 'un legno portato dal mare'], [4, 'una noce di cocco e una cima']] as const) fineNature(`Resti sulla riva ${i}`, `Prova: ${note}`, `natura/riva${i}`, s => { s.land = { top: 'sand' }; s.fine(`natura/riva${i}`) })
fineNature('Ceppo', 'Prova: gli anelli degli anni e le schegge del taglio', 'natura/ceppo1')
for (const [id, name, near] of [['canna', 'Canna da zucchero', 0.5], ['grano', 'Grano', 0.4], ['cotone', 'Cotone', 0.6]] as const)
	fineNature(`${name} nel campo`, 'Prova: tre piante diverse, copiate girate', [1, 2, 3].map(i => `natura/${id}${i}`), s => { for (let i = 0; i < 12; i++) s.fine(`natura/${id}${(i % 3) + 1}`, ((i % 4) - 1.5) * near, (Math.floor(i / 4) - 1) * 0.6, i * 1.7) })
for (const i of [1, 2]) fineNature(`Pino dei Caraibi ${i}`, 'Prova: il pino che cresce davvero in queste isole, con gli aghi lunghi a ciuffi', `natura/pino${i}`)
for (const [name, note, file, stride] of [['Cavallo', 'baio, con collare, sella, tirelle e briglia', 'cavallo1', 1.34], ['Cavallo grigio', 'pomellato', 'cavallo2', 1.34], ['Asino', 'orecchie lunghe, criniera dritta, la croce scura sulle spalle', 'asino1', 0.985]] as const) fineNature(name, `Prova: ${note}`, `natura/${file}`, s => s.fineBeast(`natura/${file}`, stride))
fineNature('Gabbiano', 'Prova: il gabbiano dei Caraibi, testa nera e becco rosso; ingrandito due volte e mezzo, come nel gioco', 'natura/gabbiano1', s => s.fineBird('natura/gabbiano1', 1, 2.5))

const ships = group('N', 'Navi')
for (const [category, note] of [['flagship', 'La nave che guidi; cambia forma con il livello'], ['cargo', 'Nave da carico: stiva grande, pochi cannoni'], ['bomb', 'Nave da attacco con i mortai sul ponte'], ['ward', 'Nave da difesa: tanta vita, è lenta']] as const)
	for (const level of category === 'flagship' ? [1, 3, 5, 7, 10] : [2, 6]) ships(`${CATEGORIES[category].name}, livello ${level}`, note, s => s.ship(category, level))
ships('Ammiraglia nemica', 'Vele rosse', s => s.ship('flagship', 5, 0, 'enemy'))
ships('Ammiraglio nemico', 'Vele nere', s => s.ship('boss', 9, 0, 'enemy'))
ships('Marina', 'Vele bianche, banda blu', s => s.ship('flagship', 5, 0, 'enemy', 'navy'))
ships('Bucanieri', 'Vele viola', s => s.ship('flagship', 5, 0, 'enemy', 'bucs'))
ships('Nave danneggiata', 'Sotto due terzi della vita', s => s.ship('flagship', 5, 1))
ships('Nave molto danneggiata', 'Sotto un terzo; nel gioco brucia', s => s.ship('flagship', 5, 2))

const fineShips = (name: string, note: string, category: ShipCategory, level: number, ...rest: [number?, ('player' | 'enemy')?, ('navy' | 'bucs' | null)?]) => ships(`${name}, da Blender`, note, s => s.fineShip(category, level, ...rest), `navi/${category}${level}`)
for (const level of [1, 3, 5, 7, 9, 10]) fineShips(`${CATEGORIES.flagship.name}, livello ${level}`, 'Prova: scafo, vele simulate e materie dal modello in alta definizione', 'flagship', level)
for (const [category, note] of [['cargo', 'Prova: la stiva grande, con il carico legato sul ponte'], ['bomb', 'Prova: i mortai sui loro affusti girevoli'], ['ward', 'Prova: le piastre di ferro lungo i fianchi']] as const)
	for (const level of [2, 6]) fineShips(`${CATEGORIES[category].name}, livello ${level}`, note, category, level)
fineShips('Ammiraglia nemica', 'Prova: vele rosse', 'flagship', 5, 0, 'enemy')
fineShips('Ammiraglio nemico', 'Prova: vele nere', 'boss', 9, 0, 'enemy')
fineShips('Marina', 'Prova: vele bianche, banda blu', 'flagship', 5, 0, 'enemy', 'navy')
fineShips('Bucanieri', 'Prova: vele viola', 'flagship', 5, 0, 'enemy', 'bucs')
fineShips('Nave danneggiata', 'Prova: sotto due terzi della vita; vele strappate, fori di palla e un filo di fumo', 'flagship', 5, 1)
fineShips('Nave molto danneggiata', 'Prova: sotto un terzo; le fiamme vengono da un fuoco simulato', 'flagship', 5, 2)

const monsters = group('B', 'Mostri')
for (const kind of BEASTS) monsters(CATEGORIES[kind].name, 'Mostro marino, qui a riposo', s => s.monster(kind))
for (const [kind, name, loop, note] of [
	['crab', 'granchio', 4, 'la corazza granulosa, le chele che si aprono e i balani sul dorso'],
	['shark', 'squalo', 2.4, 'nuota piegando tutto il corpo, dalla testa alla coda'],
	['octopus', 'polpo', 6, 'otto braccia con le ventose, e il mantello che respira'],
	['jelly', 'medusa', 4, 'la campana pulsa e di notte rischiara il mare'],
	['angler', 'pescatrice', 4, 'l’esca dondola e di notte è una lanterna'],
	['serpent', 'serpente', 4, 'le spire scorrono e la testa ondeggia'],
	['kraken', 'kraken', 7, 'dieci braccia, pinne e occhi che di notte ardono'],
] as const) monsters(`${CATEGORIES[kind].name} da Blender`, `Prova: ${note}`, s => s.fineMonster(`mostri/${name}1`, kind, loop), [`mostri/${name}1`])

const lands = group('I', 'Terreno delle isole')
for (const [id, name, note, top] of [
	['scoglio1', 'Scogli', 'spuntano dal mare a gruppi, con le alghe fino alla riga dell’acqua', 'sea'],
	['scoglio2', 'Scogli sparsi', 'gli stessi, in un altro gruppo', 'sea'],
	['masso1', 'Masso', 'mezzo affondato nel prato, con il muschio in cima', 'grass'],
	['masso2', 'Masso piccolo', 'più basso e più scuro', 'grass'],
	['masso3', 'Masso grande', 'il più alto dei tre', 'grass'],
	['scogliera1', 'Scogliera', 'la roccia a picco sul mare, il prato in cima e i massi caduti ai piedi', 'sea'],
	['scogliera2', 'Scogliera 2', 'un’altra parete, per non ripetere sempre la stessa', 'sea'],
	['scogliera3', 'Scogliera 3', 'la terza parete', 'sea'],
	['isoletta1', 'Isoletta', 'spiaggia, prato, sentiero, scogliera, palme e cespugli in un pezzo solo', 'sea'],
] as const) lands(`${name}, da Blender`, `Prova: ${note}`, s => { s.land = { top }; s.fine(`terreno/${id}`, 0, 0, id === 'isoletta1' || id.startsWith('scogliera') ? 0.35 : 0) }, `terreno/${id}`)

/** Quello che sta in mare: boe, carico alla deriva e le mura fra un mare e l'altro. */
for (const [file, name, note] of [
	['mare/boa1', 'Boa', 'legno bianco e rosso, gabbia e lanterna'],
	['mare/barile1', 'Barile alla deriva', 'il bottino di chi affonda'],
	['mare/cassa1', 'Cassa alla deriva', 'legno bagnato e cime'],
	['mare/muro1', 'Mura', 'un tratto di pietra squadrata con i cannoni; i capi combaciano'],
	['mare/muro2', 'Mura rovinate', 'merli rotti e casse sul camminamento'],
	['mare/muro_angolo1', 'Torre delle mura', 'copre la giuntura fra due tratti e gli angoli'],
	['mare/varco1', 'Torrione del varco', 'il braciere in cima si vede da lontano'],
	['mare/varco_chiuso1', 'Sbarramento del varco', 'tronchi, catene e punte di ferro: per aprirsi si cala sott’acqua'],
	['navi/relitto_prua1', 'Relitto, la prua', 'mezza nave spezzata, con le ordinate a vista'],
	['navi/relitto_poppa1', 'Relitto, la poppa', 'l’altra metà: messe insieme combaciano'],
] as const) lands(`${name}, da Blender`, `Prova: ${note}`, s => { s.land = { top: 'sea' }; s.fine(file, 0, 0, 0.35) }, file)


const scenes = group('C', 'Composizioni')
scenes('Merci accatastate', 'Casse, botti e sacchi uno sull’altro', s => {
	s.land = { top: 'grass', dirt: 0.53 }
	s.prop(b => {
		for (const [x, y, z, size, yaw] of [[-1, 0, -0.4, 0.8, 0.1], [-0.1, 0, -0.5, 0.85, -0.08], [-0.6, 0.83, -0.42, 0.7, 0.35], [-1.2, 0, 0.55, 0.6, 0.5]]) buildings.crate(b, [x, y, z], size, yaw)
		for (const [x, y, z] of [[0.9, 0, -0.5], [1.55, 0, -0.35], [1.2, 0, 0.2]] as const) buildings.cask(b, [x, y, z])
		buildings.cask(b, [1.22, 0.82, -0.2], 0.85)
		for (const [i, [x, y, z]] of ([[0, 0, 0.6], [0.55, 0, 0.85], [-0.5, 0, 0.8], [0.05, 0.42, 0.75], [-0.6, 1.52, -0.42]] as const).entries()) buildings.sack(b, [x, y, z], i, i % 2 ? 0xb89a68 : 0xd8c8a4)
	})
	s.part('basket', 0.06, undefined, 1.7, 0.9)
	s.part('fruit', 0.06, undefined, 1.7, 0.9)
})
scenes('Davanti al magazzino', 'Chi porta, chi parla, il carretto che parte', s => {
	s.land = { top: 'grass', dirt: 0.56 }
	s.prop(buildings.warehouse, 0, -3, 0)
	for (const [i, good] of (['food', 'rum', 'cloth', 'flour'] as const).entries()) s.person(i % 2 ? man({ hat: null }) : woman(), { load: loadOf(good), speed: 1.1, x: -3.4 + i * 1.5, z: 2.6 + (i % 2), turn: Math.PI })
	s.person(man({ hat: null, vest: 0x3d3f52 }), { gesture: 'talk', x: 4.2, z: 1.4 })
	s.person(woman({ apron: 0xd8cdb8 }), { gesture: 'talk', x: 5, z: 2.2, turn: Math.PI })
	s.wagon(loadOf('water'), 3, 4)
	s.beast({ horse: true, coat: 0x7a4a2c, size: 1.14 }, 3, 6.6, 0, 0)
})
scenes('Al lavoro in miniera', 'Picconi, carrello e chi porta via il minerale', s => {
	s.land = { top: 'grass', dirt: 0.4 }
	s.prop(b => buildings.mine(b), 0, -3)
	s.part('cart', 0.1, undefined, 0, 2.6)
	s.part('ore', 0.1, 0x9a7a66, 0, 2.6)
	const miner = { hat: 'scarf', hatColor: 0x6b5638, beard: true } as const
	for (const x of [-0.35, 0.35]) s.person(man(miner), { gesture: 'push', speed: 0.8, x, z: 1.05, turn: -Math.PI / 4 })
	s.person(man({ ...miner, vest: 0x5b3b32 }), { gesture: 'pick', x: 5.6, z: 0.2, turn: Math.PI * 0.95 })
	s.person(man({ hat: null }), { load: loadOf('iron'), speed: 1, x: -3, z: 4, turn: -1.8 })
})
scenes('Fonderia accesa', 'Ferro colato, fabbro e lingotti', s => {
	s.land = { top: 'grass', dirt: 0.49 }
	s.prop(b => { buildings.smelter(b); buildings.fire(b); buildings.pour(b) }, 0, -2)
	for (const [i, x] of buildings.MOLDS.entries()) s.part('casting', 0.16, [0xffb050, 0xe8702a, 0x9a4a34, 0x6a6a70][i], x, 3.4)
	s.person(man(smith), { gesture: 'ladle', x: -4.9, z: 3, turn: 1.2 })
	s.part('block', 0, undefined, 2.6, 3.4)
	s.person(man(smith), { gesture: 'hammer', x: 2.6, z: 3.4 + ANVIL.ahead, turn: Math.PI * 0.75 })
	s.person(man({ hat: null }), { load: loadOf('ingot'), speed: 1, x: 5, z: 3.5, turn: 0.4 })
})
scenes('Mietitura', 'Grano in piedi, stoppie e covoni', s => {
	s.land = { top: 'grass' }
	for (let row = 0; row < 7; row++)
		for (let i = 0; i < 20; i++) {
			const cut = row > 4 || (row > 2 && i > 11)
			s.add(new THREE.Mesh(cropModel('grain', (i + row) % 3), s.materials.solid), i * 0.4 - 3.8, row * 0.9 - 3.2, i * 1.7 + row).scale.set(1, cut ? 0.16 : 1, 1)
		}
	s.person(man(), { gesture: 'scythe', x: 1.5, z: 0.4, turn: -1.9 })
	s.person(woman({ hat: 'straw' }), { gesture: 'gather', x: 2.6, z: 1.9 })
	for (const [x, z] of [[-1.5, 2.4], [-0.2, 2.6]]) s.part('sheaf', 0.2, undefined, x, z, { x: Math.PI / 2, y: x })
	s.person(woman(), { load: loadOf('grain'), speed: 1.1, x: -3.2, z: 2.6, turn: 2 })
})
scenes('Casa con giardino', 'Tetto, intonaco, legno, piante e fiori insieme', s => {
	s.land = { top: 'grass', dirt: 0.27 }
	s.prop(b => buildings.house(b, 3, 'player'), 0, -1.4)
	s.prop(b => { for (let i = 0; i < 5; i++) { bush(b, 3.4, 0, -3 + i * 1.1, 0.12 + i * 0.17, 0.8); tuft(b, -4 + i * 1.7, 0, 3.4, 0.2 + i * 0.13) } tree(b, 'broad', -4, 0, -3.2, 0.4, true); buildings.fence(b, [-5, 0, 4.4], [5, 0, 4.4]) })
	s.person(woman({ apron: 0xd8cdb8 }), { gesture: 'broom', x: 0.6, z: 2.2, turn: 0.8 })
	s.person(woman(), { gesture: 'can', x: 2, z: 0.4, turn: 1 })
})
scenes('Tronchi, assi e casse', 'Lo stesso legno in quattro lavorazioni', s => {
	s.land = { top: 'grass' }
	s.prop(b => {
		for (const [x, y] of [[-1.4, 0.2], [-1, 0.2], [-1.2, 0.54]]) { b.tube([[x, y, -1.2], [x, y, 0], [x, y, 1.2]], () => 0.2, 12, 4, { skin: 'bark', color: 0x7d5e40 }); rings(b, [x, y, 1.2], 0.2); rings(b, [x, y, -1.2], 0.2, -1) }
		for (let i = 0; i < 6; i++) b.box([0 + (i % 2) * 0.04, i * 0.09, 0], [0.7, 0.07, 2.2], { skin: 'plank', color: i % 2 ? 0xd2aa74 : 0xc39a64 }, 'z', true)
		b.at(1.2, 0, 0.3, 0.2, () => boxed(b, 0.9, 0.7, 0.7, false))
		stump(b, 1.5, 0, -1, 0.3)
	})
})

const skins = group('T', 'Texture applicate')
const swatches: [SkinId, string, string, number][] = [
	['stone', 'Pietra murata', 'Muri e fondamenta', 0xaaa397], ['block', 'Pietre squadrate', 'Torri e comignoli', 0xaaa397], ['rock', 'Roccia', 'Coste e miniere', 0x9a948a], ['gravel', 'Terra battuta', 'Sentieri e piazzole', 0xa58a66], ['soil', 'Terra', 'Campi', 0x77512f],
	['sand', 'Sabbia', 'Spiagge', 0xe2c890], ['grass', 'Erba', 'Prati', 0x7f9a4a], ['plank', 'Assi', 'Pareti, casse e moli', 0xb58a5a], ['bark', 'Corteccia', 'Tronchi e travi', 0x7d5e40], ['tile', 'Tegole', 'Tetti', 0x86503a], ['plaster', 'Intonaco', 'Case', 0xe8dfca],
	['leaf', 'Fogliame', 'Chiome lontane', 0x5f8a3c], ['iron', 'Ferro', 'Cannoni, attrezzi e cerchi', 0x6a6e76], ['copper', 'Rame', 'Alambicchi', 0xc8733f], ['cloth', 'Stoffa', 'Vestiti e sacchi', 0xb89a68], ['hide', 'Cuoio', 'Cinture, finimenti, scarponi', 0x8a5a38], ['flesh', 'Pelle', 'Visi e mani', 0xc98f66], ['coat', 'Pelo', 'Cavalli e asini', 0x7a4a2c], ['molten', 'Ferro fuso', 'Fonderie', 0xff8a2a],
]
for (const [skin, name, note, color] of swatches) {
	// Le materie minute si vedono su un pezzo piccolo, quelle dei muri su uno grande.
	const size = skin === 'cloth' || skin === 'flesh' || skin === 'hide' ? 0.35 : skin === 'iron' || skin === 'copper' || skin === 'coat' ? 0.8 : 2
	skins(name, note, s => void s.prop(b => {
		b.box([-size * 0.75, 0, 0], [size, size, size], { skin, color })
		b.blob([size * 0.75, size * 0.55, 0], [size * 0.55, size * 0.55, size * 0.55], 4, 0, 1, { skin, color })
	}, 0, 0, Math.PI / 4))
}

export { groups }
