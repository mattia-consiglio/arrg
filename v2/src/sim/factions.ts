import { distance, type Navigator } from './path'
import type { CategoryId, EnemySpawn, FactionId, Point, Ship, World } from './types'

export const FACTIONS: Record<FactionId, { name: string }> = {
	navy: { name: 'Marina' },
	bucs: { name: 'Bucanieri' },
}
/** Livello, contato dal primo mare, da cui una nave ha una bandiera e il giocatore incontra battaglie altrui. */
export const FLAG_LEVEL = 4
/** Secondi tra una battaglia e la successiva, almeno e in più a caso. */
const EVERY = [200, 160]
/** Quanto lontano dal giocatore comincia: abbastanza da sentire i cannoni senza esserci in mezzo. */
const NEAR = [155, 195]
/** Quanto dura al massimo. */
const PATIENCE = 120
/** Probabilità che chi si combatteva si allei contro il giocatore che si mette in mezzo. */
const UNITED = 0.4
const CREWS: CategoryId[] = ['flagship', 'bomb', 'ward']

interface Waters {
	world: World
	navigator: Navigator
	random: () => number
	spawn: (spawn: EnemySpawn) => Ship
	provoke: (ship: Ship, targetId: number) => void
	/** Mare libero, lontano da covi e porti. */
	open: (p: Point) => boolean
	seen: (p: Point) => boolean
	busy: () => boolean
}

/** Marina e Bucanieri si danno battaglia da soli. I barili di chi affonda sono di chi li prende. */
export class Factions {
	private left: number
	private time = 0
	private meddled = false

	constructor(private readonly waters: Waters) {
		this.left = this.pause()
	}

	private pause() {
		return EVERY[0] + this.waters.random() * EVERY[1]
	}

	private get fighters() {
		return this.waters.world.ships.filter(s => s.brawler)
	}

	step(dt: number) {
		const { world } = this.waters
		const player = world.ships.find(s => s.id === world.playerId)
		const { fighters } = this
		if (fighters.length) {
			this.time += dt
			this.fight(fighters, player)
			return
		}
		if (!player || player.level < FLAG_LEVEL || world.siege || this.waters.busy()) return
		this.left -= dt
		if (this.left > 0) return
		this.left = this.launch(player) ? this.pause() : 5
	}

	/** Fa cominciare una battaglia vicino al giocatore, dove non sta guardando. */
	launch(player: Ship) {
		const { random, spawn, open, seen, world } = this.waters
		for (let tries = 0; tries < 30; tries++) {
			const angle = random() * Math.PI * 2
			const far = NEAR[0] + random() * (NEAR[1] - NEAR[0])
			const at = { x: player.x + Math.sin(angle) * far, z: player.z + Math.cos(angle) * far }
			if (!open(at) || seen(at)) continue
			const level = Math.max(FLAG_LEVEL, player.level - 2 + Math.floor(random() * 3))
			for (const [side, faction] of (['navy', 'bucs'] as const).entries())
				for (let i = 0; i < 2; i++) {
					const home = { x: at.x + (side ? 14 : -14), z: at.z + (i ? 9 : -9) }
					const ship = spawn({ category: CREWS[Math.floor(random() * CREWS.length)], level, home, roam: 25, fierce: false })
					Object.assign(ship, { faction, brawler: true })
				}
			this.time = 0
			this.meddled = false
			world.events.push({ type: 'brawl', at })
			return true
		}
		return false
	}

	private fight(fighters: Ship[], player: Ship | undefined) {
		const { world, provoke, seen } = this.waters
		const foes = (ship: Ship) => fighters.filter(s => s.faction !== ship.faction)
		// Finita la battaglia chi resta se ne va, e sparisce quando nessuno lo vede.
		const over = this.time > PATIENCE || fighters.every(s => !foes(s).length)
		for (const ship of fighters) {
			if (ship.targetId !== null) continue
			const rival = over ? undefined : foes(ship).sort((a, b) => distance(a, ship) - distance(b, ship))[0]
			if (rival) provoke(ship, rival.id)
			else if (!seen(ship) && (!player || distance(player, ship) > 60)) world.ships = world.ships.filter(s => s !== ship)
		}
	}

	/** Il giocatore ha colpito uno dei due schieramenti: a volte l'altro approfitta, a volte si mettono d'accordo. */
	meddle(victim: Ship, byId: number) {
		if (!victim.brawler || this.meddled) return
		this.meddled = true
		if (this.waters.random() >= UNITED) return
		for (const ship of this.fighters) this.waters.provoke(ship, byId)
		this.waters.world.events.push({ type: 'united' })
	}
}
