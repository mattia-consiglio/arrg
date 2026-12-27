import { drawIcon, ICON_SIZE, type IconName } from './iconModels'

export type { IconName }

/** Ogni icona si disegna una volta sola, la prima volta che serve. */
const images = new Map<IconName, string>()
function imageOf(name: IconName) {
	let url = images.get(name)
	if (url === undefined) {
		const canvas = document.createElement('canvas')
		canvas.width = canvas.height = ICON_SIZE
		const context = canvas.getContext('2d')!
		const image = context.createImageData(ICON_SIZE, ICON_SIZE)
		drawIcon(name).forEach((color, i) => {
			if (color >= 0) image.data.set([color >> 16, (color >> 8) & 255, color & 255, 255], i * 4)
		})
		context.putImageData(image, 0, 0)
		url = canvas.toDataURL()
		images.set(name, url)
	}
	return url
}

export const Icon = ({ name, size = 28 }: { name: IconName; size?: number }) => (
	<img className="icon" src={imageOf(name)} width={size} height={size} alt="" draggable={false} />
)
