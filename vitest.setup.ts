import { afterEach, beforeEach, expect } from 'vitest'

const real = Math.random

/**
 * Ogni prova parte sempre dagli stessi numeri casuali, presi dal suo nome:
 * se fallisce, fallisce di nuovo rilanciandola. SEED=altro ne prova di diversi.
 */
beforeEach(() => {
	let state = 2166136261
	for (const letter of `${process.env.SEED ?? ''}${expect.getState().currentTestName}`) state = Math.imul(state ^ letter.charCodeAt(0), 16777619)
	Math.random = () => {
		state = (state + 0x6d2b79f5) | 0
		let t = Math.imul(state ^ (state >>> 15), 1 | state)
		t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
		return ((t ^ (t >>> 14)) >>> 0) / 4294967296
	}
})

/** Lascia respirare il processo: senza pause Vitest perde i contatti e segna un errore anche se tutto passa. */
afterEach(async () => {
	Math.random = real
	await new Promise(resolve => setImmediate(resolve))
})
