import { expect, it } from 'vitest'
import { drawIcon, ICON_NAMES, ICON_SIZE } from './iconModels'

it('ogni icona riempie il suo quadrato e resta dentro', () => {
	for (const name of ICON_NAMES) {
		const icon = drawIcon(name)
		const used = [...icon.keys()].filter(i => icon[i] >= 0)
		const spread = (values: number[]) => Math.max(...values) - Math.min(...values) + 1
		const width = spread(used.map(i => i % ICON_SIZE))
		const height = spread(used.map(i => Math.floor(i / ICON_SIZE)))
		expect(Math.max(width, height), name).toBeGreaterThanOrEqual(ICON_SIZE - 2)
	}
})
