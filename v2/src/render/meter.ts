/**
 * Dove va il tempo di un fotogramma. Si usa come un cronometro coi giri: `mark` assegna a un nome il tempo passato
 * dall'ultima volta che è stato chiamato. Spento, non misura nulla: lo accende lo stress test.
 */
export const meter = {
	on: false,
	last: 0,
	laps: new Map<string, number>(),

	/** Comincia un fotogramma. */
	begin() {
		if (!this.on) return
		this.laps.clear()
		this.last = performance.now()
	},

	mark(name: string) {
		if (!this.on) return
		const now = performance.now()
		this.laps.set(name, (this.laps.get(name) ?? 0) + now - this.last)
		this.last = now
	},
}
