import { expect, it } from 'vitest'
import { wearOf } from './shipModel'

it('una nave si vede intatta, poi danneggiata, poi in fiamme, e riparata torna intatta', () => {
	expect([100, 67, 66, 34, 33, 1, 100].map(hp => wearOf(hp, 100))).toEqual([0, 0, 1, 1, 2, 2, 0])
})
