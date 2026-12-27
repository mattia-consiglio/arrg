import { beastVoxels } from '../render/beastModel'
import type { BeastId } from '../sim/types'
import { drawIcon, drawSolid, ICON_SIZE, type IconName } from './iconModels'

export type { IconName }

/** I mostri hanno molti dettagli: la loro icona è più fitta. */
const BEAST_SIZE = 56

/** Ogni icona si disegna una volta sola, la prima volta che serve. */
const images = new Map<string, string>()
function draw(key: string, size: number, pixels: () => Int32Array) {
	let url = images.get(key)
	if (url === undefined) {
		const canvas = document.createElement('canvas')
		canvas.width = canvas.height = size
		const context = canvas.getContext('2d')!
		const image = context.createImageData(size, size)
		pixels().forEach((color, i) => {
			if (color >= 0) image.data.set([color >> 16, (color >> 8) & 255, color & 255, 255], i * 4)
		})
		context.putImageData(image, 0, 0)
		url = canvas.toDataURL()
		images.set(key, url)
	}
	return url
}

export const iconUrl = (name: IconName) => draw(name, ICON_SIZE, () => drawIcon(name))

/** Il ritratto di un mostro, preso dal suo stesso modello. */
export const beastUrl = (kind: BeastId) =>
	draw(`beast-${kind}`, BEAST_SIZE, () => {
		const v = beastVoxels(kind)
		return drawSolid([v.w, v.d, v.h], (x, y, z) => {
			const color = v.get(x, z, y)
			return color ? color & 0xffffff : -1
		}, BEAST_SIZE)
	})

export const Icon = ({ name, size = 28 }: { name: IconName; size?: number }) => (
	<img className="icon" src={iconUrl(name)} width={size} height={size} alt="" draggable={false} />
)
