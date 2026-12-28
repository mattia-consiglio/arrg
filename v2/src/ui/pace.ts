const mean = (list: number[]) => list.reduce((sum, v) => sum + v, 0) / (list.length || 1)

/** Il valore che solo una parte `share` dell'elenco supera. */
const worst = (list: number[], share: number) => {
	const sorted = [...list].sort((a, b) => a - b)
	return sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * (1 - share)))] ?? 0
}

/** Secondi: sopra questa durata il gioco sembra fermo. */
const FREEZE = 0.1

/** Misura quanto è fluido il gioco: la media da sola nasconde gli scatti. */
export class Pace {
	/** Secondi tra due fotogrammi dello schermo: 60 o più al secondo. Si impara guardando. */
	private beat = 1 / 60
	private times: number[] = []
	private work: number[] = []
	private shifts: number[] = []

	/** `shift` è di quanti pixel si è spostata la scena, 0 se era ferma, null se non si guarda. */
	frame(dt: number, shift: number | null) {
		this.times.push(dt)
		if (shift !== null) this.shifts.push(shift)
	}

	/** Millisecondi di calcolo del gioco in un fotogramma, senza il lavoro della scheda video. */
	worked(ms: number) {
		this.work.push(ms)
	}

	/** Racconta il pezzo finito e ricomincia. */
	take() {
		const { times, work, shifts } = this
		this.beat = Math.min(this.beat, Math.max(1 / 144, worst(times, 0.5) || 1 / 60))
		// Lo schermo mostra due volte la stessa immagine ogni volta che un fotogramma arriva tardi.
		const dropped = times.reduce((sum, t) => sum + Math.max(0, Math.round(t / this.beat) - 1), 0)
		const ms = (s: number) => Math.round(s * 1000)
		// Con un dito che va a velocità costante ogni passo dovrebbe essere uguale a quello prima.
		const jumps = shifts.slice(1).map((s, i) => Math.abs(s - shifts[i]))
		const step = mean(shifts)
		const report = [
			`${Math.round(1 / mean(times))} fps di media, ${Math.round(1 / worst(times, 0.01))} nell'1% peggiore`,
			`persi ${dropped} su ${times.length + dropped} (${Math.round((dropped / (times.length + dropped || 1)) * 100)}%)`,
			`fotogramma: medio ${ms(mean(times))} ms, 5% oltre ${ms(worst(times, 0.05))} ms, il più lento ${ms(Math.max(0, ...times))} ms`,
			`blocchi ${times.filter(t => t > FREEZE).length}`,
			`calcoli ${mean(work).toFixed(1)} ms, 5% oltre ${worst(work, 0.05).toFixed(1)} ms`,
			step > 0.5 && `movimento: passo ${step.toFixed(0)} px, irregolarità ${Math.round((mean(jumps) / step) * 100)}%`,
		]
		this.times = []
		this.work = []
		this.shifts = []
		return report.filter(Boolean).join('; ')
	}
}
