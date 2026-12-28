import { describe, expect, it } from 'vitest'
import { Game } from './game'
import { distance } from './path'
import type { Point } from './types'

/** La nave del giocatore, grande e veloce, con le sole torri dei porti attorno. */
const setup = (towers: boolean) => {
	const game = new Game(1)
	game.setLevel(14)
	game.setTrials({ heal: true, hold: false, supplies: true, clock: true })
	const player = game.player!
	player.gear.sails = 5
	for (const port of game.world.ports) port.owner = 'player'
	game.world.ships = [player, ...game.world.ships.filter(s => towers && s.category === 'tower').map(s => Object.assign(s, { owner: 'player' }))]
	return { game, player }
}
const around = (c: Point, angle: number, r: number) => ({ x: c.x + Math.sin(angle) * r, z: c.z + Math.cos(angle) * r })

/** Naviga fino in fondo, e dice quanti giri su se stessa ha fatto la nave. */
const sail = (game: Game) => {
	const player = game.player!
	let turned = 0
	for (let t = 0; t < 40 && (player.dockPort === null ? player.path.length : !player.docked); t += 1 / 30) {
		const before = player.heading
		game.step(1 / 30)
		turned += Math.abs(player.heading - before)
	}
	return turned / (Math.PI * 2)
}

describe('virate', () => {
	it('una nave grande e veloce raggiunge anche una meta vicinissima, senza girarle attorno', () => {
		const { game, player } = setup(false)
		const { dock, dockHeading } = game.world.ports[3]
		const start = around(dock, dockHeading, 60)
		for (const r of [4, 6, 8, 12, 18])
			for (let angle = 0; angle < 6.2; angle += 0.52) {
				Object.assign(player, start, { heading: 0, speed: 10, path: [] })
				game.sailTo(around(start, angle, r))
				expect(sail(game)).toBeLessThan(1.2)
				expect(player.path).toHaveLength(0)
			}
	})

	it('vicino a un porto con le torri arriva sempre, qualunque punto si tocchi', () => {
		const { game, player } = setup(true)
		for (const port of game.world.ports)
			for (let k = 0; k < 10; k++) {
				Object.assign(player, game.navigator.nearestSea(around(port.dock, k * 2.4, 6 + ((k * 7) % 34))), {
					heading: k * 1.7, speed: 0, path: [], docked: false, dockPort: null,
				})
				if (k % 2) game.dockAt(port.id)
				else game.sailTo(around(port.dock, k * 1.3 + 1, 4 + ((k * 5) % 30)))
				expect(sail(game)).toBeLessThan(2)
				expect(player.docked || !player.path.length).toBe(true)
			}
	})

	it('chi conquista un porto mentre va verso il molo poi ci attracca', () => {
		const { game, player } = setup(false)
		const port = game.world.ports[3]
		port.owner = 'enemy'
		Object.assign(player, around(port.dock, port.dockHeading, 26))
		game.sailTo(around(port.dock, port.dockHeading, 14))
		expect(player.dockPort).toBeNull()
		expect(game.conquer()).toBe(true)
		expect(player.dockPort).toBe(port.id)
		sail(game)
		expect(player.docked).toBe(true)
		expect(distance(player, port.dock)).toBeLessThan(40)
	})
})
