import { expect, it } from 'vitest'
import { meter } from '../render/meter'
import { tell } from './probe'

const quiet = { shaders: [], shapes: 0, textures: 0, bytes: 0 }

it('uno scatto dice chi ci ha messo di più e che cosa c’era di nuovo', () => {
	const line = tell({ where: 'giro 1, battaglia', ms: 450, work: 400, laps: [['disegno', 380], ['navi', 15], ['mare', 1]], news: { shaders: ['mostri'], shapes: 23, textures: 0, bytes: 34.2e6 } })
	expect(line).toBe('450 ms, giro 1, battaglia: calcoli 400 (disegno 380, navi 15), attesa 50; shader nuovi: mostri; forme nuove: 23; 34.2 MB caricati')
})

it('uno scatto senza calcoli né novità è tutto attesa', () => {
	expect(tell({ where: 'giro 2, mappa', ms: 120, work: 4, laps: [['disegno', 3]], news: quiet })).toBe('120 ms, giro 2, mappa: calcoli 4, attesa 116')
})

it('il cronometro spento non misura, acceso divide il fotogramma tra i nomi', () => {
	meter.begin()
	meter.mark('spento')
	expect(meter.laps.size).toBe(0)
	meter.on = true
	try {
		meter.begin()
		meter.mark('a')
		meter.mark('b')
		meter.mark('a')
		expect([...meter.laps.keys()]).toEqual(['a', 'b'])
	} finally {
		meter.on = false
	}
})
