import { describe, expect, it } from 'vitest'
import { statsFor } from '../sim/data'
import { wearOf } from '../render/shipModel'
import { glide, Voyage, voyageGame } from './voyage'

/** Fa tutto il viaggio a tanti fotogrammi al secondo, o solo i primi `until` secondi. */
function sail(fps: number, until = Infinity) {
	const voyage = new Voyage(voyageGame())
	const { world } = voyage.game
	const seen = { wears: new Set<number>(), sunk: 0, lost: 0, far: 0, sights: [] as number[] }
	let last: { x: number; z: number } | null = null
	while (!voyage.done && voyage.time < until) {
		voyage.advance(1 / fps)
		for (const event of world.events) {
			if (event.type !== 'sunk') continue
			if (event.ship.id === world.playerId) seen.lost++
			else if (event.ship.owner === 'enemy') seen.sunk++
		}
		world.events.length = 0
		const { player } = voyage.game
		if (player) {
			seen.wears.add(wearOf(player.hp, statsFor(player).maxHp))
			if (last && !seen.lost) seen.far += Math.hypot(player.x - last.x, player.z - last.z)
			last = { x: player.x, z: player.z }
		}
		const { x, z, height } = voyage.shot
		seen.sights.push(x, z, height)
	}
	const ships = world.ships.map(({ id, x, z, hp }) => [id, x, z, hp])
	return { voyage, seen, ships }
}

describe('viaggio dello stress test', () => {
	it('naviga davvero, passa per tutti i danni, affonda una volta sola e finisce in porto', { timeout: 120_000 }, () => {
		const { voyage, seen } = sail(60)
		expect(seen.far).toBeGreaterThan(1500)
		expect([...seen.wears].sort()).toEqual([0, 1, 2])
		expect(seen.sunk).toBeGreaterThan(5)
		expect(seen.lost).toBe(1)
		expect(voyage.game.player?.docked).toBe(true)
		expect(seen.sights.every(Number.isFinite)).toBe(true)
	})

	it('va nello stesso modo a 60 e a 25 fotogrammi al secondo', { timeout: 60_000 }, () => {
		const [a, b] = [sail(60, 70), sail(25, 70)]
		// A frequenze diverse ci si può fermare a un passo di distanza: si riparte alla pari.
		for (const { voyage } of [a, b]) voyage.skip(71)
		const state = ({ voyage }: typeof a) => voyage.game.world.ships.map(({ id, x, z, hp }) => [id, x, z, hp])
		expect(a.voyage.time).toBeCloseTo(b.voyage.time, 5)
		expect(state(a)).toEqual(state(b))
	})

	it('la telecamera passa per le tappe senza superarle', () => {
		const at = (t: number) => glide([0, 1, 3], [10, 20, 20], t)
		expect([at(-1), at(0), at(1), at(2), at(9)]).toEqual([10, 10, 20, 20, 20])
		for (let t = 0; t <= 3; t += 0.05) expect(at(t)).toBeLessThanOrEqual(20 + 1e-9)
	})
})
