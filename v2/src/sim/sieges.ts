import { isBeast, statsFor } from './data'
import { idIn, PORTS_EACH } from './chart'
import { distance } from './path'
import type { CategoryId, EnemySpawn, Point, Port, Ship, World } from './types'

/** Ore vere in cui un porto appena conquistato non può essere attaccato. */
export const TRUCE_HOURS = 12
export const truceFrom = (now: number) => now + TRUCE_HOURS * 3_600_000
/** Secondi di gioco tra un assalto e il successivo, almeno e in più a caso. */
const RAID_EVERY = [540, 420]
/** Da quanto lontano arrivano gli assalitori. */
const RAID_FROM = 230
/** Dopo questo tempo rinunciano. */
const RAID_PATIENCE = 300
/** Secondi al molo, senza difese, per prendersi il porto. */
export const SEIZE_SECONDS = 25
/** Una torre distrutta si ricostruisce da sola dopo l'assalto. */
const REBUILD = 90
/** Fin dove una nave del giocatore impedisce lo sbarco. */
const GUARDED = 45
const RAIDERS: CategoryId[] = ['bomb', 'ward', 'flagship']

interface Realm {
	world: World
	random: () => number
	now: () => number
	spawn: (owner: Ship['owner'], spawn: EnemySpawn) => Ship
	/** Posti delle torri davanti al molo. */
	towerSpots: (port: Port) => Point[]
	/** Il punto navigabile più vicino, dalla stessa parte delle mura di `mate`. */
	nearestSea: (p: Point, mate: Point) => Point
	travel: (ship: Ship, to: Point) => void
	provoke: (ship: Ship, targetId: number) => void
	seen: (p: Point) => boolean
	/** Appena rinato il giocatore non è né un bersaglio né un ostacolo. */
	ignored: (ship: Ship) => boolean
	fall: (port: Port) => void
}

/** Le torri del giocatore e gli assalti nemici ai suoi porti. Succede tutto solo mentre si gioca. */
export class Sieges {
	private readonly rebuild = new Map<number, number>()
	private raidLeft: number

	constructor(private readonly realm: Realm) {
		this.raidLeft = this.pause()
		for (const port of realm.world.ports) if (port.owner === 'player') this.raise(port)
	}

	private pause() {
		return RAID_EVERY[0] + this.realm.random() * RAID_EVERY[1]
	}

	towersOf(port: Port) {
		return this.realm.world.ships.filter(s => s.category === 'tower' && s.guards === port.id && s.owner === 'player')
	}

	private raiders() {
		return this.realm.world.ships.filter(s => s.raids !== null)
	}

	/** Costruisce le torri che mancano. */
	raise(port: Port) {
		const level = port.levels.tower
		if (!level) return
		const standing = this.towersOf(port)
		for (const home of this.realm.towerSpots(port))
			if (!standing.some(tower => distance(tower, home) < 4))
				this.realm.spawn('player', { category: 'tower', level, home, roam: 0, guards: port.id })
		this.rebuild.delete(port.id)
	}

	/** Toglie le torri del giocatore da un porto che ha perso. */
	raze(port: Port) {
		const { world } = this.realm
		const towers = this.towersOf(port)
		world.ships = world.ships.filter(ship => !towers.includes(ship))
		this.rebuild.delete(port.id)
	}

	/** Il porto da cui si comincia un mare non si può perdere. */
	isHome(port: Port) {
		return port.id === idIn(port.sea, 1, PORTS_EACH)
	}

	exposed(port: Port) {
		return port.owner === 'player' && !this.isHome(port) && port.truceUntil <= this.realm.now()
	}

	/** Fa partire un assalto. */
	launch(port: Port) {
		const { world, random, spawn, nearestSea, seen } = this.realm
		const player = world.ships.find(s => s.id === world.playerId)
		const own = player?.level ?? 1
		// Anche un porto forte si assalta con navi alla portata del giocatore: dopo una sconfitta il suo livello è sceso.
		const level = Math.min(own, Math.max(port.defence.level, Math.round(own * 0.65)))
		// Vengono dal largo, da una direzione che nessuno sta guardando.
		let from: Point = port.dock
		for (let tries = 0; tries < 30; tries++) {
			const angle = port.dockHeading + (random() - 0.5) * (1 + tries * 0.15)
			from = nearestSea({ x: port.dock.x + Math.sin(angle) * RAID_FROM, z: port.dock.z + Math.cos(angle) * RAID_FROM }, port.dock)
			if (!seen(from) && distance(from, port.dock) > RAID_FROM * 0.6) break
		}
		const count = level >= 5 ? 3 : 2
		for (let i = 0; i < count; i++) {
			const home = nearestSea({ x: from.x + (i - 1) * 16, z: from.z + (i % 2) * 14 }, port.dock)
			spawn('enemy', { category: RAIDERS[Math.floor(random() * RAIDERS.length)], level, home, roam: 20 }).raids = port.id
		}
		world.siege = { portId: port.id, arrived: false, time: 0, seizing: 0 }
		world.events.push({ type: 'raid', portId: port.id })
	}

	step(dt: number) {
		const { world, seen } = this.realm
		for (const port of world.ports) this.repair(port, dt)
		const { siege } = world
		if (!siege) {
			// Chi si ritira sparisce appena nessuno lo vede più.
			for (const ship of this.raiders())
				if (!seen(ship) && ship.targetId === null) world.ships = world.ships.filter(s => s !== ship)
			this.raidLeft -= dt
			if (this.raidLeft > 0 || world.playerRespawn !== null) return
			this.raidLeft = this.pause()
			const open = world.ports.filter(port => this.exposed(port))
			if (open.length) this.launch(open[Math.floor(this.realm.random() * open.length)])
			return
		}
		const port = world.ports.find(p => p.id === siege.portId)!
		const raiders = this.raiders()
		siege.time += dt
		if (!raiders.length || siege.time > RAID_PATIENCE) {
			world.siege = null
			port.garrison.losses = 0
			world.events.push({ type: 'repelled', portId: port.id })
			for (const ship of raiders) {
				ship.targetId = null
				ship.chasing = false
				this.realm.travel(ship, ship.home)
			}
			return
		}
		siege.arrived ||= raiders.some(ship => distance(ship, port.dock) < port.safeRadius + statsFor(ship).range)
		const landing = raiders.some(ship => distance(ship, port.dock) < 16)
		const defended =
			this.towersOf(port).length > 0 ||
			world.ships.some(s => s.owner === 'player' && s.category !== 'cargo' && !this.realm.ignored(s) && distance(s, port.dock) < GUARDED)
		siege.seizing = landing && !defended ? siege.seizing + dt : 0
		if (siege.seizing < SEIZE_SECONDS) return
		world.siege = null
		world.ships = world.ships.filter(s => s.raids === null)
		this.realm.fall(port)
	}

	private repair(port: Port, dt: number) {
		if (port.owner !== 'player' || !port.levels.tower || this.realm.world.siege?.portId === port.id) return
		if (this.towersOf(port).length >= this.realm.towerSpots(port).length) return
		const left = (this.rebuild.get(port.id) ?? REBUILD) - dt
		this.rebuild.set(port.id, left)
		if (left <= 0) this.raise(port)
	}

	/** Un assalitore abbatte prima le torri, poi chi difende, poi sbarca. */
	guide(ship: Ship) {
		const { world, travel, provoke, ignored } = this.realm
		const port = world.ports.find(p => p.id === ship.raids)!
		if (!world.siege || ship.targetId !== null) return
		const foes = world.ships.filter(
			s => s.owner === 'player' && s.category !== 'cargo' && !ignored(s) && (s.guards === port.id || distance(s, port.dock) < GUARDED),
		)
		const near = foes.sort((a, b) => distance(a, ship) - distance(b, ship))[0]
		if (near && distance(near, ship) < statsFor(ship).range * 2) provoke(ship, near.id)
		else if (!ship.path.length && distance(ship, port.dock) > 14) travel(ship, port.dock)
	}

	/** Una torre propria spara a chi assalta, a chi combatte e alle navi da guerra che entrano in porto. */
	threat(tower: Ship): Ship | undefined {
		const { world } = this.realm
		const port = world.ports.find(p => p.id === tower.guards)!
		const { range } = statsFor(tower)
		return world.ships
			.filter(
				s =>
					s.owner === 'enemy' &&
					s.category !== 'tower' &&
					distance(s, tower) < range &&
					(s.raids !== null || s.targetId !== null || (s.category !== 'cargo' && !isBeast(s.category) && distance(s, port.dock) < port.safeRadius)),
			)
			.sort((a, b) => distance(a, tower) - distance(b, tower))[0]
	}
}
