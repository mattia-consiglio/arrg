import { expect, it } from 'vitest'
import { Easing, STEPS } from './easing'

/** Fa passare `seconds` secondi a tanti fotogrammi al secondo quanti ne dice `fps` per il gradino in uso. */
const play = (easing: Easing, seconds: number, fps: (step: number) => number) => {
	const steps: number[] = []
	for (let t = 0; t < seconds; ) {
		const dt = 1 / fps(easing.step)
		easing.feel(dt)
		t += dt
		if (steps.at(-1) !== easing.step) steps.push(easing.step)
	}
	return steps
}

it('finché regge, il dettaglio resta pieno, anche a 60 e a 120', () => {
	for (const fps of [56, 60, 120]) expect(play(new Easing(), 30, () => fps)).toEqual([0])
})

it('scende un gradino alla volta e si ferma appena basta', () => {
	expect(play(new Easing(), 10, step => [44, 48, 52, 56][step])).toEqual([0, 1, 2, 3])
})

it('risale un gradino alla volta quando torna il margine', () => {
	const easing = new Easing()
	play(easing, 5, () => 30)
	expect(easing.step).toBe(STEPS.length - 1)
	expect(play(easing, 30, () => 60)).toEqual([5, 4, 3, 2, 1, 0])
})

it('se risalendo ricade, ci riprova sempre più di rado', () => {
	const easing = new Easing()
	const steps = play(easing, 120, step => (step ? 60 : 50))
	expect(steps.length).toBeLessThan(16)
	// Un minuto dopo quasi tutto il tempo sta sul gradino che regge.
	let low = 0
	for (let i = 0; i < 60 * 60; i++) {
		easing.feel(easing.step ? 1 / 60 : 1 / 50)
		low += Number(!easing.step)
	}
	expect(low).toBeLessThan(200)
})

it('uno scatto isolato non toglie dettagli', () => {
	const easing = new Easing()
	for (let i = 0; i < 600; i++) easing.feel(i % 100 ? 1 / 60 : 0.8)
	expect(easing.step).toBe(0)
})

it('a 8 fotogrammi al secondo non sono scatti: è fatica', () => {
	expect(play(new Easing(), 10, () => 8).at(-1)).toBe(STEPS.length - 1)
})
