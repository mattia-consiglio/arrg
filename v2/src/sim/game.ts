import {
	AGGRESSIVE_LEVEL,
	chaseSeconds,
	ENEMY_SPAWNS,
	ISLANDS,
	pointsFor,
	statsFor,
	WORLD_SIZE,
} from './data'
import { distance, Navigator, shoreDistance } from './path'
import type { EnemySpawn, Point, Ship, World } from './types'

const SHOT_SPEED = 34
const BARREL_LIFE = 90
const ENEMY_RESPAWN = 45
const PLAYER_RESPAWN = 4
/** Quota di vita al secondo in un porto amico. Alta apposta: è un prototipo. */
const DOCK_REPAIR = 0.05
const ARRIVE = 2.5

const TAU = Math.PI * 2
export const angleDelta = (from: number, to: number) => {
	const d = (((to - from) % TAU) + TAU) % TAU
	return d > Math.PI ? d - TAU : d
}
const headingTo = (a: Point, b: Point) => Math.atan2(b.x - a.x, b.z - a.z)

export interface SavedPlayer {
	x: number
	z: number
	heading: number
	hp: number
	gold: number
}

/**
 * Le regole del gioco, senza grafica né browser. Avanza con `step` e segnala
 * ciò che è successo in `world.events`, che la grafica legge e svuota.
 */
export class Game {
	readonly world: World
	private readonly navigator: Navigator

	constructor(seed = 1, saved?: SavedPlayer) {
		this.world = {
			time: 0,
			seed,
			nextId: 1,
			size: WORLD_SIZE,
			islands: ISLANDS,
			ships: [],
			shots: [],
			barrels: [],
			playerId: 0,
			respawns: [],
			playerRespawn: null,
			events: [],
		}
		this.navigator = new Navigator(ISLANDS, WORLD_SIZE)
		const home = this.homePort()
		const player = this.addShip('player', {
			category: 'flagship',
			level: 1,
			home: home.dock,
			roam: 0,
		})
		player.heading = home.dockHeading
		if (saved) {
			const at = this.navigator.nearestSea(saved)
			Object.assign(player, at, { heading: saved.heading, gold: saved.gold })
			player.hp = Math.max(1, Math.min(statsFor(player).maxHp, saved.hp))
		}
		this.world.playerId = player.id
		for (const spawn of ENEMY_SPAWNS) this.addShip('enemy', spawn)
	}

	get player(): Ship | undefined {
		return this.ship(this.world.playerId)
	}

	ship(id: number | null): Ship | undefined {
		return id === null ? undefined : this.world.ships.find(s => s.id === id)
	}

	// --- Comandi del giocatore ---

	/** Va in un punto. Un attacco in corso continua finché il bersaglio resta a tiro. */
	sailTo(to: Point) {
		const player = this.player
		if (!player) return
		player.chasing = false
		player.dockIsland = null
		player.docked = false
		player.path = this.navigator.find(player, to)
	}

	dockAt(islandId: number) {
		const island = this.world.islands.find(i => i.id === islandId)
		const player = this.player
		if (!island || !player) return
		this.sailTo(island.dock)
		player.dockIsland = islandId
	}

	attack(targetId: number) {
		const player = this.player
		if (!player || targetId === player.id || !this.ship(targetId)) return
		player.targetId = targetId
		player.chasing = true
		player.dockIsland = null
		player.docked = false
		player.repathLeft = 0
	}

	disengage() {
		const player = this.player
		if (!player) return
		player.targetId = null
		if (player.chasing) player.path = []
		player.chasing = false
	}

	// --- Avanzamento ---

	step(dt: number) {
		const { world } = this
		world.time += dt
		for (const ship of world.ships) {
			if (ship.owner === 'enemy') this.think(ship, dt)
			this.pursue(ship, dt)
			this.move(ship, dt)
			this.shoot(ship, dt)
		}
		this.separate()
		this.updateShots(dt)
		this.updateBarrels(dt)
		this.updateRespawns(dt)
	}

	private random() {
		// mulberry32: il gioco resta riproducibile a parità di seme.
		let t = (this.world.seed = (this.world.seed + 0x6d2b79f5) | 0)
		t = Math.imul(t ^ (t >>> 15), t | 1)
		t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
		return ((t ^ (t >>> 14)) >>> 0) / 4294967296
	}

	private homePort() {
		return this.world.islands.find(i => i.owner === 'player') ?? this.world.islands[0]
	}

	private addShip(owner: Ship['owner'], spawn: EnemySpawn): Ship {
		const at = this.navigator.nearestSea(spawn.home)
		const points = pointsFor(spawn.category, spawn.level)
		const ship: Ship = {
			id: this.world.nextId++,
			owner,
			category: spawn.category,
			level: spawn.level,
			points,
			hp: 0,
			...at,
			heading: this.random() * TAU,
			speed: 0,
			path: [],
			targetId: null,
			chasing: false,
			reloadLeft: 0,
			dockIsland: null,
			docked: false,
			home: spawn.home,
			roam: spawn.roam,
			aggro: 0,
			wait: this.random() * 3,
			gold: owner === 'enemy' ? 20 + points.hold * 6 + spawn.level * 10 : 0,
			repathLeft: 0,
		}
		ship.hp = statsFor(ship).maxHp
		this.world.ships.push(ship)
		return ship
	}

	private think(ship: Ship, dt: number) {
		const player = this.player
		if (
			player &&
			ship.level >= AGGRESSIVE_LEVEL &&
			ship.targetId === null &&
			distance(player, ship.home) < ship.roam + statsFor(ship).range
		) {
			this.provoke(ship, player.id)
		}
		if (ship.targetId !== null) {
			ship.aggro -= dt
			if (!this.ship(ship.targetId) || ship.aggro <= 0) {
				ship.targetId = null
				ship.chasing = false
				ship.path = this.navigator.find(ship, ship.home)
				this.world.events.push({ type: 'lostInterest', shipId: ship.id })
			}
			return
		}
		if (ship.path.length) return
		ship.wait -= dt
		if (ship.wait > 0) return
		ship.wait = 1 + this.random() * 4
		const angle = this.random() * TAU
		const r = Math.sqrt(this.random()) * ship.roam
		ship.path = this.navigator.find(ship, {
			x: ship.home.x + Math.sin(angle) * r,
			z: ship.home.z + Math.cos(angle) * r,
		})
	}

	private provoke(ship: Ship, targetId: number) {
		ship.targetId = targetId
		ship.chasing = true
		ship.aggro = chaseSeconds(ship.level)
	}

	private pursue(ship: Ship, dt: number) {
		const target = this.ship(ship.targetId)
		if (ship.targetId !== null && !target) {
			ship.targetId = null
			ship.chasing = false
		}
		if (!target || !ship.chasing) return
		ship.repathLeft -= dt
		if (ship.repathLeft > 0) return
		ship.repathLeft = 0.5
		const { range } = statsFor(ship)
		const d = distance(ship, target)
		if (d > range * 0.8) {
			ship.path = this.navigator.find(ship, target)
			return
		}
		// A tiro: gira attorno al bersaglio, così mostra il fianco con i cannoni.
		const around = headingTo(target, ship)
		const side = angleDelta(ship.heading, headingTo(ship, target)) > 0 ? -1 : 1
		const orbit = range * 0.6
		const next = {
			x: target.x + Math.sin(around - side * 0.6) * orbit,
			z: target.z + Math.cos(around - side * 0.6) * orbit,
		}
		ship.path = [this.navigator.nearestSea(next)]
	}

	private move(ship: Ship, dt: number) {
		const stats = statsFor(ship)
		while (ship.path.length && distance(ship, ship.path[0]) < ARRIVE) ship.path.shift()
		const next = ship.path[0]
		let wanted = 0
		if (next) {
			const turn = angleDelta(ship.heading, headingTo(ship, next))
			const last = ship.path.length === 1 && !ship.chasing
			const calm = ship.owner === 'enemy' && ship.targetId === null ? 0.5 : 1
			wanted = stats.speed * calm * Math.max(0.25, Math.cos(turn))
			if (last) wanted = Math.min(wanted, distance(ship, next) * 0.9 + 0.8)
			const maxTurn = (1.5 - ship.level * 0.05) * dt
			ship.heading += Math.max(-maxTurn, Math.min(maxTurn, turn))
		} else if (ship.dockIsland !== null && !ship.docked) {
			ship.docked = true
			this.world.events.push({ type: 'docked', islandId: ship.dockIsland })
		}
		if (ship.docked) this.repairInPort(ship, stats.maxHp, dt)
		ship.speed += Math.max(-7 * dt, Math.min(4.5 * dt, wanted - ship.speed))
		ship.x += Math.sin(ship.heading) * ship.speed * dt
		ship.z += Math.cos(ship.heading) * ship.speed * dt
	}

	private repairInPort(ship: Ship, maxHp: number, dt: number) {
		const island = this.world.islands.find(i => i.id === ship.dockIsland)
		if (!island) return
		ship.heading += angleDelta(ship.heading, island.dockHeading) * Math.min(1, dt * 1.5)
		if (island.owner === ship.owner) ship.hp = Math.min(maxHp, ship.hp + maxHp * DOCK_REPAIR * dt)
	}

	/** Nessuna nave si sovrappone a un'altra o sale sulla terra. */
	private separate() {
		const { ships, islands, size } = this.world
		for (let pass = 0; pass < 2; pass++) {
			for (let i = 0; i < ships.length; i++)
				for (let j = i + 1; j < ships.length; j++) {
					const a = ships[i]
					const b = ships[j]
					const gap = statsFor(a).radius + statsFor(b).radius
					const d = distance(a, b)
					if (d >= gap) continue
					const nx = d > 0.001 ? (b.x - a.x) / d : 1
					const nz = d > 0.001 ? (b.z - a.z) / d : 0
					const push = (gap - d) / 2
					a.x -= nx * push
					a.z -= nz * push
					b.x += nx * push
					b.z += nz * push
				}
			for (const ship of ships) {
				for (const island of islands)
					for (const c of island.land) {
						const min = c.r + 2.5
						const d = distance(c, ship)
						if (d >= min) continue
						ship.x = c.x + ((ship.x - c.x) / (d || 1)) * min
						ship.z = c.z + ((ship.z - c.z) / (d || 1)) * min
					}
				const limit = size / 2 - 2
				ship.x = Math.max(-limit, Math.min(limit, ship.x))
				ship.z = Math.max(-limit, Math.min(limit, ship.z))
			}
		}
	}

	private shoot(ship: Ship, dt: number) {
		ship.reloadLeft = Math.max(0, ship.reloadLeft - dt)
		const target = this.ship(ship.targetId)
		if (!target || ship.reloadLeft > 0) return
		const stats = statsFor(ship)
		const d = distance(ship, target)
		if (d > stats.range) return
		ship.reloadLeft = stats.reload
		const flight = Math.max(0.35, d / SHOT_SPEED)
		for (let i = 0; i < stats.cannons; i++) {
			const spread = () => (this.random() + this.random() - 1) * (1.5 + d * 0.13)
			const delay = i * 0.13
			const lead = flight + delay
			this.world.shots.push({
				id: this.world.nextId++,
				fromId: ship.id,
				targetId: target.id,
				start: { x: ship.x, z: ship.z },
				end: {
					x: target.x + Math.sin(target.heading) * target.speed * lead + spread(),
					z: target.z + Math.cos(target.heading) * target.speed * lead + spread(),
				},
				delay,
				time: 0,
				flight,
				damage: stats.damage,
			})
		}
	}

	private updateShots(dt: number) {
		const { world } = this
		world.shots = world.shots.filter(shot => {
			if (shot.delay > 0) {
				shot.delay -= dt
				if (shot.delay > 0) return true
				const from = this.ship(shot.fromId)
				if (!from) return false
				shot.start = { x: from.x, z: from.z }
				world.events.push({ type: 'fire', shipId: from.id, shot })
			}
			shot.time += dt
			if (shot.time < shot.flight) return true
			const target = this.ship(shot.targetId)
			if (target && distance(target, shot.end) < statsFor(target).radius * 1.05)
				this.damage(target, shot.damage, shot.fromId, shot.end)
			else world.events.push({ type: 'splash', at: shot.end })
			return false
		})
	}

	private damage(ship: Ship, amount: number, fromId: number, at: Point) {
		ship.hp -= amount
		this.world.events.push({ type: 'hit', shipId: ship.id, at, damage: amount })
		if (ship.owner === 'enemy' && this.ship(fromId)) this.provoke(ship, fromId)
		if (ship.hp <= 0) this.sink(ship)
	}

	private sink(ship: Ship) {
		const { world } = this
		world.ships = world.ships.filter(s => s !== ship)
		world.events.push({ type: 'sunk', ship })
		const lost = ship.owner === 'player' ? Math.ceil(ship.gold / 2) : ship.gold
		const count = lost > 0 ? Math.min(3, 1 + Math.floor(ship.level / 2)) : 0
		for (let i = 0; i < count; i++) {
			const angle = this.random() * TAU
			const at = { x: ship.x + Math.sin(angle) * 3, z: ship.z + Math.cos(angle) * 3 }
			const sea = shoreDistance(world.islands, at) > 3 ? at : this.navigator.nearestSea(at)
			world.barrels.push({
				id: world.nextId++,
				...sea,
				gold: Math.floor(lost / count) + (i < lost % count ? 1 : 0),
				life: BARREL_LIFE,
			})
		}
		if (ship.owner === 'player') {
			ship.gold -= lost
			this.fallen = ship
			world.playerRespawn = PLAYER_RESPAWN
		} else {
			const { category, level, home, roam } = ship
			world.respawns.push({ spawn: { category, level, home, roam }, left: ENEMY_RESPAWN })
		}
	}

	private fallen: Ship | null = null

	private updateBarrels(dt: number) {
		const { world } = this
		const player = this.player
		world.barrels = world.barrels.filter(barrel => {
			barrel.life -= dt
			if (barrel.life <= 0) return false
			if (!player || distance(player, barrel) > statsFor(player).radius + 2) return true
			player.gold += barrel.gold
			world.events.push({ type: 'pickup', at: { x: barrel.x, z: barrel.z }, gold: barrel.gold })
			return false
		})
	}

	private updateRespawns(dt: number) {
		const { world } = this
		world.respawns = world.respawns.filter(r => {
			r.left -= dt
			const player = this.player
			// Non riappare davanti agli occhi del giocatore.
			if (r.left > 0 || (player && distance(player, r.spawn.home) < 60)) return true
			this.addShip('enemy', r.spawn)
			return false
		})
		if (world.playerRespawn === null) return
		world.playerRespawn -= dt
		if (world.playerRespawn > 0 || !this.fallen) return
		const port = this.homePort()
		const ship = this.fallen
		Object.assign(ship, this.navigator.nearestSea(port.dock), {
			hp: statsFor(ship).maxHp,
			heading: port.dockHeading,
			speed: 0,
			path: [],
			targetId: null,
			chasing: false,
			dockIsland: null,
			docked: false,
		})
		world.ships.push(ship)
		this.fallen = null
		world.playerRespawn = null
		world.events.push({ type: 'respawn' })
	}
}
