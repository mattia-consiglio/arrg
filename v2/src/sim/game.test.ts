import { describe, expect, it } from 'vitest'
import { ISLANDS, pointsFor, statsFor, totalPoints, WORLD_SIZE } from './data'
import { Game } from './game'
import { distance, Navigator, shoreDistance } from './path'
import type { CategoryId } from './types'

const run = (game: Game, seconds: number, each?: () => void) => {
	for (let t = 0; t < seconds; t += 1 / 30) {
		game.step(1 / 30)
		each?.()
	}
}

describe('punti statistica', () => {
	it('ogni categoria spende tutti i punti del livello', () => {
		for (const category of ['flagship', 'cargo', 'bomb', 'ward'] as CategoryId[])
			for (let level = 1; level <= 12; level++) {
				const p = pointsFor(category, level)
				expect(p.life + p.attack + p.hold).toBe(totalPoints(level))
			}
	})
})

describe('navigazione', () => {
	it('aggira le isole senza toccare terra', () => {
		const navigator = new Navigator(ISLANDS, WORLD_SIZE)
		const from = { x: 45, z: -150 }
		const path = navigator.find(from, { x: 45, z: 0 })
		expect(path.length).toBeGreaterThan(1)
		let at = from
		for (const next of path) {
			for (let t = 0; t <= 1; t += 0.02)
				expect(
					shoreDistance(ISLANDS, {
						x: at.x + (next.x - at.x) * t,
						z: at.z + (next.z - at.z) * t,
					}),
				).toBeGreaterThan(2.5)
			at = next
		}
	})

	it('un tocco sulla terra porta al mare vicino', () => {
		const navigator = new Navigator(ISLANDS, WORLD_SIZE)
		expect(shoreDistance(ISLANDS, navigator.nearestSea({ x: 45, z: -92 }))).toBeGreaterThan(4)
	})

	it('ogni molo è in acqua e raggiungibile', () => {
		const game = new Game()
		for (const island of ISLANDS) expect(shoreDistance(ISLANDS, island.dock)).toBeGreaterThan(4)
		game.dockAt(4)
		run(game, 60)
		expect(game.player?.docked).toBe(true)
	})
})

describe('gioco', () => {
	it('le navi non si sovrappongono e non salgono sulla terra', () => {
		const game = new Game(7)
		game.attack(game.world.ships[2].id)
		run(game, 60, () => {
			const { ships } = game.world
			for (let i = 0; i < ships.length; i++) {
				expect(shoreDistance(ISLANDS, ships[i])).toBeGreaterThan(1)
				for (let j = i + 1; j < ships.length; j++)
					expect(distance(ships[i], ships[j])).toBeGreaterThan(
						(statsFor(ships[i]).radius + statsFor(ships[j]).radius) * 0.9,
					)
			}
		})
	})

	it('chi non viene attaccato resta pacifico', () => {
		const game = new Game(3)
		const enemy = game.world.ships.find(s => s.owner === 'enemy' && s.level === 1)!
		Object.assign(game.player!, { x: enemy.x + 12, z: enemy.z })
		run(game, 20)
		expect(game.world.shots).toHaveLength(0)
		expect(game.player!.hp).toBe(statsFor(game.player!).maxHp)
	})

	it('una nave attaccata risponde, affonda e lascia barili da raccogliere', () => {
		const game = new Game(5)
		const enemy = game.world.ships.find(s => s.owner === 'enemy' && s.category === 'cargo')!
		game.attack(enemy.id)
		let answered = false
		for (let t = 0; t < 90 && game.ship(enemy.id); t += 1 / 30) {
			game.step(1 / 30)
			answered ||= enemy.targetId === game.world.playerId
		}
		expect(answered).toBe(true)
		expect(game.ship(enemy.id)).toBeUndefined()
		expect(game.world.barrels.length).toBeGreaterThan(0)
		while (game.world.barrels.length && game.world.time < 200) {
			game.sailTo(game.world.barrels[0])
			run(game, 2)
		}
		expect(game.player!.gold).toBe(enemy.gold)
	})

	it('una nave di livello alto insegue più a lungo', () => {
		const chase = (level: number) => {
			const game = new Game(2)
			const enemy = game.world.ships.find(s => s.owner === 'enemy' && s.level === level)!
			game.attack(enemy.id)
			for (let t = 0; t < 120 && enemy.targetId === null; t += 1 / 30) game.step(1 / 30)
			return enemy.aggro
		}
		expect(chase(4)).toBeGreaterThan(chase(1))
	})

	it('chi muore riparte dal porto con metà oro', () => {
		const game = new Game(4)
		const player = game.player!
		player.gold = 101
		player.hp = 1
		const boss = game.world.ships.find(s => s.level === 9)!
		Object.assign(player, { x: boss.x + 14, z: boss.z })
		for (let t = 0; t < 60 && game.player; t += 1 / 30) game.step(1 / 30)
		expect(game.player).toBeUndefined()
		run(game, 5)
		expect(game.player!.gold).toBe(50)
		expect(game.player!.hp).toBe(statsFor(player).maxHp)
		expect(game.world.barrels.reduce((sum, b) => sum + b.gold, 0)).toBe(51)
	})
})
