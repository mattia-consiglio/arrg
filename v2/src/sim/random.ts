/** mulberry32: numeri tra 0 e 1, sempre gli stessi per lo stesso seme. */
export function nextRandom(state: { seed: number }) {
	let t = (state.seed = (state.seed + 0x6d2b79f5) | 0)
	t = Math.imul(t ^ (t >>> 15), t | 1)
	t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
	return ((t ^ (t >>> 14)) >>> 0) / 4294967296
}

export function shuffled<T>(items: readonly T[], seed: number): T[] {
	const state = { seed }
	const out = [...items]
	for (let i = out.length - 1; i > 0; i--) {
		const j = Math.floor(nextRandom(state) * (i + 1))
		;[out[i], out[j]] = [out[j], out[i]]
	}
	return out
}
