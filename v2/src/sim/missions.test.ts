import { describe, expect, it } from 'vitest'
import { PITCH } from './chart'
import { GOODS, NO_GOODS, pointsFor, statsFor } from './data'
import { enemyShips } from './finder'
import { Game, type SavedGame } from './game'
import { MISSIONS, type Mission } from './missions'
import { cargoUsed } from './progress'
import type { GoodId } from './types'

const run = (game: Game, seconds: number, each?: () => unknown) => {
	for (let t = 0; t < seconds; t += 1 / 30) {
		game.step(1 / 30)
		if (each?.() === true) return
	}
}
const mission = (id: string): Mission => MISSIONS.find(m => m.id === id)!
const ids = (list: Mission[]) => list.map(m => m.id)

/** Una partita di prima delle missioni, a un certo punto della storia. */
const old = (level: number, patch: Partial<SavedGame> = {}): SavedGame => {
	const { x, z, heading, hp, gold, xp, gear, cargo, mood, freeRespec } = new Game(1).player!
	return {
		map: 1, seas: [{ number: 1, map: 1, generated: true, beaten: false, lairs: [] }], routes: [],
		player: { x, z, heading, hp, gold, xp, gear, cargo, mood, freeRespec, level, points: pointsFor('flagship', level), dockPort: null },
		ports: [{ id: 1, chest: 0, stock: { ...NO_GOODS }, levels: { store: 1, work: 1 } }],
		...patch,
	}
}

describe('missioni', () => {
	it('una partita nuova comincia dalla prima, e uscendo dal porto la compie', () => {
		const game = new Game(3)
		run(game, 1)
		expect(game.missions.current?.id).toBe('salpa')
		expect(game.missions.owed).toEqual([])
		game.sailTo(game.missions.current!.aim!(game)!.at)
		run(game, 30, () => game.missions.current?.id !== 'salpa')
		expect(ids(game.missions.owed)).toEqual(['salpa'])
		expect(game.world.events).toContainEqual({ type: 'mission', id: 'salpa' })
	})

	it('il premio arriva solo riscuotendolo, e una volta sola', () => {
		const game = new Game(3)
		game.missions.log.met.push('salpa')
		run(game, 2)
		expect(game.player!.gold).toBe(0)
		expect(game.missions.claim('salpa')).toEqual(mission('salpa').reward)
		expect(game.player!.gold).toBe(mission('salpa').reward.gold)
		expect(game.missions.claim('salpa')).toBeNull()
		expect(game.missions.claim('affonda')).toBeNull()
	})

	it('senza posto in stiva il premio aspetta tutto intero', () => {
		const game = new Game(3)
		const player = game.player!
		game.missions.log.met.push('conquista')
		player.cargo = { ...NO_GOODS, food: statsFor(player).hold - 15 }
		expect(game.missions.problem(mission('conquista'))).toEqual({ kind: 'hold', need: 16, free: 15 })
		expect(game.missions.claim('conquista')).toBeNull()
		expect(player.gold).toBe(0)
		player.cargo.food--
		expect(game.missions.claim('conquista')).not.toBeNull()
		expect(player.cargo.plank).toBe(8)
		expect(cargoUsed(player.cargo)).toBe(statsFor(player).hold)
	})

	it('il cannone in regalo si monta sulla nave, senza superarne il livello', () => {
		const game = new Game(3)
		const player = game.player!
		game.missions.log.met.push('livello-2')
		player.gear.guns = 1
		expect(game.missions.problem(mission('livello-2'))).toEqual({ kind: 'gear', level: 2 })
		game.setLevel(2)
		const { damage } = statsFor(player)
		game.missions.claim('livello-2')
		expect(player.gear.guns).toBe(2)
		expect(statsFor(player).damage).toBeGreaterThan(damage)
	})

	it('chi ha già vinto un mare non riceve missioni da principiante, né i loro premi', () => {
		const beaten = [{ number: 1, map: 1, generated: true, beaten: true, lairs: [] }]
		const game = new Game(1, old(14, { seas: beaten }))
		const before = game.player!.gold
		run(game, 2)
		expect(game.missions.current?.id).toBe('altro-mare')
		expect(game.missions.owed).toEqual([])
		expect(game.player!.gold - before).toBeLessThan(30)
		// Di là c'è già un porto amico, ma la missione vale quando ci si arriva.
		game.teleport(game.missions.current!.aim!(game)!.at)
		run(game, 1)
		expect(ids(game.missions.owed)).toEqual(['altro-mare'])
		expect(game.missions.current?.id).toBe('isola-lontana')
	})

	it('una partita appena cominciata riprende da ciò che le manca', () => {
		const game = new Game(1, old(3, { tally: { seconds: 9, sunk: 4, beasts: 0, conquered: 0, lost: 0 } }))
		run(game, 1)
		expect(game.missions.current?.id).toBe('salpa')
		expect(game.missions.log.claimed).toEqual(expect.arrayContaining(['affonda', 'livello-2', 'punti']))
		expect(game.missions.owed).toEqual([])
		expect(new Game(1, old(5)).missions.current?.id).toBe('conquista')
	})

	it('ciò che è compiuto o da riscuotere resta anche riaprendo, e chi perde livelli non torna indietro', () => {
		const log = { met: ['salpa', 'affonda', 'livello-2', 'una-tolta-dal-gioco'], claimed: ['salpa'], counts: { barrels: 1 }, known: MISSIONS.map(m => m.id) }
		const game = new Game(1, old(1, { missions: log }))
		expect(ids(game.missions.owed)).toEqual(['affonda', 'livello-2'])
		run(game, 1)
		expect(game.missions.log.met).toContain('livello-2')
		expect(ids(game.missions.owed)).toContain('bottino')
	})

	it('ogni missione ha un testo, un premio che entra in una stiva vuota e una meta dentro il mare', () => {
		for (const seed of [1, 2, 3]) {
			const game = new Game(seed)
			run(game, 1)
			for (const { id, text, reward, progress, aim } of MISSIONS) {
				expect(text(game), id).not.toMatch(/undefined|null/)
				const size = Object.entries(reward.goods ?? {}).reduce((sum, [good, n]) => sum + n * GOODS[good as GoodId].size, 0)
				expect(size, id).toBeLessThanOrEqual(statsFor({ level: 1, category: 'flagship', points: pointsFor('flagship', 1) }).hold)
				if (progress) expect(progress(game).every(Number.isFinite), id).toBe(true)
				const at = aim?.(game)?.at
				if (at) expect(Math.max(Math.abs(at.x), Math.abs(at.z)), id).toBeLessThan(PITCH / 2)
			}
		}
	})

	it('una quantità corre accanto alla principale, e la prima nave conta già', () => {
		const game = new Game(3)
		const sink = (level: number) => {
			const ship = game.world.ships.find(s => s.owner === 'enemy' && !s.guards && s.category === 'cargo' && s.level === level)!
			Object.assign(game.player!, { gold: 0 })
			ship.hp = 0.1
			game.teleport({ x: ship.x + 12, z: ship.z })
			game.attack(ship.id)
			const before = game.world.tally.sunk
			run(game, 60, () => game.world.tally.sunk > before)
			expect(game.world.tally.sunk).toBe(before + 1)
			run(game, 0.5)
		}
		game.setTrials({ heal: true, hold: false, supplies: true, clock: true })
		run(game, 1)
		expect(game.missions.sides).toEqual([])
		sink(1)
		// Si affianca solo quando il giocatore la accetta.
		expect(game.missions.sides).toEqual([])
		expect(game.missions.stateOf(mission('cinque-1'))).toBe('free')
		expect(game.missions.accept('cinque-1')).toBe(true)
		expect(ids(game.missions.sides)).toEqual(['cinque-1'])
		expect(mission('cinque-1').progress!(game)).toEqual([1, 5])
		game.missions.log.counts['sunk-1'] = 5
		run(game, 1)
		expect(ids(game.missions.owed)).toContain('cinque-1')
		expect(ids(game.missions.sides)).not.toContain('cinque-1')
		expect(game.missions.accept('dieci-2')).toBe(false)
	})

	it('una missione a scelta si accetta solo con tutti i requisiti, e lasciandola non si perde il conto', () => {
		const game = new Game(2)
		const { missions } = game
		const beast = mission('mostro')
		expect(missions.needsOf(beast)).toEqual([{ text: 'Compi «Conquista un porto»', ok: false }, { text: 'Nave al livello 4', ok: false }])
		missions.log.met.push('conquista')
		expect(missions.stateOf(beast)).toBe('locked')
		game.setLevel(4)
		expect(missions.stateOf(beast)).toBe('free')
		game.world.tally.beasts = 1
		run(game, 1)
		expect(missions.log.met).not.toContain('mostro')
		missions.accept('mostro')
		missions.leave('mostro')
		run(game, 1)
		expect(missions.log.met).not.toContain('mostro')
		missions.accept('mostro')
		run(game, 1)
		expect(missions.stateOf(beast)).toBe('done')
	})

	it('si segnalano come nuove solo quelle da accettare che non si sono ancora viste', () => {
		const { missions } = new Game(2)
		expect(missions.fresh).toBe(0)
		missions.log.met.push('conquista')
		expect(missions.fresh).toBe(2)
		missions.markSeen()
		expect(missions.fresh).toBe(0)
	})

	it('nelle partite di quando partivano da sole, quelle in corso restano accettate', () => {
		const log = { met: ['salpa', 'affonda', 'bottino'], claimed: [], counts: {}, known: MISSIONS.map(m => m.id) }
		expect(ids(new Game(1, old(2, { missions: log })).missions.sides)).toEqual(['cinque-1', 'dieci-barili'])
		expect(new Game(1, old(2, { missions: { ...log, taken: [] } })).missions.sides).toEqual([])
	})

	it('ogni requisito è una missione che esiste, e da nessuna si resta fuori per sempre', () => {
		const done = MISSIONS.filter(m => !m.needs).map(m => m.id)
		for (let grew = true; grew; ) {
			const next = MISSIONS.filter(m => !done.includes(m.id) && m.needs!.done.every(id => done.includes(id)))
			done.push(...next.map(m => m.id))
			grew = next.length > 0
		}
		expect(done.sort()).toEqual(MISSIONS.map(m => m.id).sort())
	})

	it('una missione aggiunta al gioco non torna a chi l\'ha già superata, ma arriva a chi no', () => {
		const known = MISSIONS.map(m => m.id).filter(id => id !== 'affonda-2')
		const met = ['salpa', 'affonda']
		const log = { met, claimed: met, counts: {}, known }
		expect(new Game(1, old(14, { seas: [{ number: 1, map: 1, generated: true, beaten: true, lairs: [] }], missions: { ...log, met: known, claimed: known } })).missions.current).toBeUndefined()
		const young = new Game(1, old(2, { missions: log })).missions
		expect(young.log.met).toEqual(met)
	})

	it('il premio del ritorno in porto basta per il primo rinforzo', () => {
		const game = new Game(3)
		const player = game.player!
		game.missions.log.met.push('salpa', 'affonda', 'bottino', 'porto')
		for (const id of ['salpa', 'affonda', 'porto']) expect(game.missions.claim(id), id).not.toBeNull()
		const port = game.nearestPort()
		game.teleport(port.dock)
		game.dockAt(port.id)
		run(game, 20, () => !!game.port && player.docked)
		const bill = game.quote('hull')
		expect(bill.ready).toBe(true)
		expect(player.gold).toBeGreaterThanOrEqual(bill.cost)
	})

	it('la prima nave da affondare è in vista dal porto, è la prima che si trova cercando, e si batte', () => {
		for (const seed of [1, 2, 3, 4, 5, 6]) {
			const game = new Game(seed)
			game.missions.log.met.push('salpa')
			run(game, 1)
			const [first] = enemyShips(game).filter(f => f.level === 1)
			expect(first.seen, `mappa ${seed}`).toBe(true)
			expect(first.far, `mappa ${seed}`).toBeLessThan(90)
			game.hunt(first)
			run(game, 120, () => game.world.tally.sunk > 0 || !game.player)
			expect(game.world.tally.sunk, `mappa ${seed}`).toBe(1)
			expect(game.player!.hp / statsFor(game.player!).maxHp, `mappa ${seed}`).toBeGreaterThan(0.3)
		}
	})

	it('conquistando porti si compiono le missioni di conquista', () => {
		const game = new Game(2)
		const { log } = game.missions
		log.met.push(...MISSIONS.slice(0, MISSIONS.indexOf(mission('conquista'))).map(m => m.id))
		for (const port of game.world.ports) port.owner = 'player'
		run(game, 2)
		// Una alla volta: si ferma alla prima che chiede altro.
		expect(log.met.slice(-2)).toEqual(['conquista', 'cantiere'])
		log.met.push('mercantile', 'livello-4', 'livello-8')
		run(game, 2)
		expect(log.met).toEqual(expect.arrayContaining(['isola', 'due-isole']))
		expect(game.missions.log.met).not.toContain('ammiraglio')
	})
})
