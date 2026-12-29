import { Position } from '../types'

/**
 * Generates a random integer between 0 (inclusive) and max (exclusive)
 */
export const randomInt = (max: number): number => {
	return Math.floor(Math.random() * max)
}

/**
 * Calculates the distance between two points.
 * Can be called either with Position objects or individual coordinates.
 */
export const calculateDistance = (
	fromX: number | Position,
	fromY: number | Position,
	toX?: number,
	toY?: number
): number => {
	// If called with Position objects
	if (typeof fromX === 'object' && typeof fromY === 'object') {
		const from = fromX as Position
		const to = fromY as Position
		return Math.floor(Math.sqrt(Math.pow(to.x - from.x, 2) + Math.pow(to.y - from.y, 2)))
	}

	// If called with individual coordinates
	if (
		typeof fromX === 'number' &&
		typeof fromY === 'number' &&
		typeof toX === 'number' &&
		typeof toY === 'number'
	) {
		return Math.floor(Math.sqrt(Math.pow(toX - fromX, 2) + Math.pow(toY - fromY, 2)))
	}

	throw new Error('Invalid arguments for calculateDistance')
}

/**
 * Checks if the device supports touch events
 */
export const isTouchDevice = (): boolean => {
	return 'ontouchstart' in window || navigator.maxTouchPoints > 0
}

/**
 * Creates a delay promise
 */
export const delay = (milliseconds: number): Promise<void> => {
	return new Promise(resolve => {
		setTimeout(resolve, milliseconds)
	})
}
