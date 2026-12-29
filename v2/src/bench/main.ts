import type * as THREE from 'three'
import { translated, webgl, webgpu, type Engine } from './engines'
import { raiseIsland, TRIALS, type Trial } from './scenes'
import './style.css'

/** Confronto tra WebGL e WebGPU sulle cose più pesanti del gioco: stesse scene, stessi materiali, stessa risoluzione. */

/** Secondi di ogni misura, dopo quelli per scaldarsi. */
const asked = new URLSearchParams(location.search)
const SECONDS = asked.has('corto') ? 0.4 : 3
/** Con `?solo=3,5` si provano solo quelle scene. */
const only = asked.get('solo')?.split(',').map(Number)
const trials = TRIALS.filter((_, i) => !only || only.includes(i + 1))
/** Con `?tsl` corre anche TSL tradotto per WebGL, nelle scene che sa fare. */
const third = asked.has('tsl')
const WARM = SECONDS / 4
/** Mandate alla scheda video prima di aspettarla: così non resta mai ferma. */
const AHEAD = 2
/**
 * Millisecondi di ogni mandata: dentro ci stanno più fotogrammi, se sono veloci. Il browser avvisa con un po' di ritardo
 * che la scheda video ha finito, e non con lo stesso ritardo per i due motori: così quel ritardo non pesa.
 */
const BATCH = 24
/** Sotto questa differenza le due misure sono pari: due giri uguali ballano già di tanto. */
const TIE = 0.03

interface Score {
	/** Millisecondi per fotogramma, al ritmo più alto che il dispositivo regge. */
	frame: number
	/** Di questi, quanti ne spende il processore a comandare. */
	work: number
	/** Il primo fotogramma, con la preparazione. */
	first: number
}

const make = <K extends keyof HTMLElementTagNameMap>(tag: K, props: Partial<HTMLElementTagNameMap[K]> = {}, ...kids: (Node | string)[]) => {
	const element = Object.assign(document.createElement(tag), props)
	element.append(...kids)
	return element
}
const now = make('p', { className: 'now', hidden: true })
const report = make('pre', { hidden: true })
const copy = make('button', { type: 'button', hidden: true, onclick: () => void navigator.clipboard.writeText(report.textContent ?? '').then(() => (copy.textContent = 'Copiato')) }, 'Copia il rapporto')
const start = make('button', { type: 'button', onclick: () => void go() }, 'Comincia')
const intro = make('p', {}, 'Disegna le stesse scene prima con WebGL e poi con WebGPU, e misura quanto ci mettono. Dove si può le ridisegna anche «a fondo», cioè nel modo che conviene di più a ognuno. Dura circa cinque minuti: tieni la pagina aperta e in primo piano. Meglio con il telefono carico e non caldo.')
document.body.append(make('div', { className: 'panel' }, now, make('h1', {}, 'WebGL contro WebGPU'), intro, start, copy, report))

async function measure(engine: Engine, build: Trial['build'], deep: boolean): Promise<Score> {
	const began = performance.now()
	const { scene, camera, step } = build(engine)
	const built = performance.now() - began
	engine.canvas.classList.add('shown')
	let n = 0
	const draw = () => {
		const from = performance.now()
		step(n++, engine)
		if (deep && engine.direct) engine.direct(scene, camera)
		else engine.render(scene, camera)
		return performance.now() - from
	}
	const run = async (seconds: number, batch = 1) => {
		const pending: Promise<void>[] = []
		let [work, frames] = [0, 0]
		const from = performance.now()
		while (performance.now() - from < seconds * 1000 || frames < 4) {
			for (let i = 0; i < batch; i++, frames++) work += draw()
			pending.push(engine.finished())
			if (pending.length >= AHEAD) await pending.shift()
		}
		await Promise.all(pending)
		return { frame: (performance.now() - from) / frames, work: work / frames }
	}
	draw()
	await engine.finished()
	const first = performance.now() - began - built
	// Un fotogramma vero, così chi guarda vede la scena.
	await new Promise(requestAnimationFrame)
	const { frame } = await run(WARM)
	const score = await run(SECONDS, Math.max(1, Math.min(40, Math.round(BATCH / frame))))
	engine.canvas.classList.remove('shown')
	if (engine.lost) throw new Error('scheda video persa')
	scene.traverse(thing => {
		// Tutto si ricarica a ogni giro: la memoria di un telefono non le reggerebbe insieme.
		const { geometry, material, isLight } = thing as unknown as Record<'geometry' | 'material', { dispose(): void } | undefined> & { isLight?: boolean }
		geometry?.dispose()
		material?.dispose()
		if (isLight) (thing as THREE.Light).dispose()
	})
	return { ...score, first }
}

const average = (scores: Score[]): Score => {
	const mean = (key: keyof Score) => scores.reduce((sum, s) => sum + s[key], 0) / scores.length
	return { frame: mean('frame'), work: mean('work'), first: scores[0].first }
}
const tell = ({ frame, work, first }: Score) => `${frame.toFixed(2)} ms (${Math.round(1000 / frame)} fps), processore ${work.toFixed(2)} ms, avvio ${Math.round(first)} ms`

async function go() {
	start.hidden = true
	now.hidden = false
	document.body.classList.add('running')
	const say = (text: string) => (now.textContent = text)
	const lock = await navigator.wakeLock?.request('screen').catch(() => null)
	let away = 0
	const left = () => void (document.hidden && away++)
	document.addEventListener('visibilitychange', left)

	say('Costruisco l’isola')
	let rest = performance.now() + 24
	for (const _ of raiseIsland()) {
		if (performance.now() < rest) continue
		await new Promise(done => setTimeout(done, 0, _))
		rest = performance.now() + 24
	}
	const old = webgl()
	const fresh = await webgpu()
	const other = third ? await translated() : null
	const lines = [
		`WebGL contro WebGPU, terza versione, ${new Date().toLocaleString('it-IT')}`,
		`Browser: ${navigator.userAgent}`,
		`Scheda video: ${old.card}${fresh ? ` / ${fresh.card}` : ''}`,
		`Disegno: ${old.canvas.width}x${old.canvas.height}, ${navigator.hardwareConcurrency} processori`,
	]
	if (!fresh) lines.push('Questo browser non ha WebGPU, o non lo dà a questa scheda video: qui si può usare solo WebGL.')
	const gains: number[] = []
	for (const [i, trial] of trials.entries()) {
		const ways = (fresh ? [old, fresh] : [old]).flatMap(engine => {
			// WebGPU a fondo disegna sempre diretto, anche dove la scena è la stessa.
			if (trial.best) return [{ engine, name: `${engine.name} a fondo`, build: trial.build, deep: true, scores: [] as Score[] }]
			const deep = trial.deep?.[engine.name as 'WebGL' | 'WebGPU'] ?? (engine.direct && trial.build)
			const plain = { engine, name: engine.name as string, build: trial.build, deep: false, scores: [] as Score[] }
			return deep ? [plain, { engine, name: `${engine.name} a fondo`, build: deep, deep: true, scores: [] as Score[] }] : [plain]
		})
		if (other && !trial.best) ways.push({ engine: other, name: other.name, build: trial.build, deep: false, scores: [] })
		// Andata e ritorno: se il dispositivo si scalda, ci rimettono tutti allo stesso modo.
		for (const { engine, name, build, deep, scores } of [...ways, ...[...ways].reverse()]) {
			say(`${i + 1} di ${trials.length}: ${trial.name}, ${name}`)
			await new Promise(requestAnimationFrame)
			if (engine.lost) continue
			try {
				scores.push(await measure(engine, build, deep))
			} catch (error) {
				engine.faults.push(`${trial.name}, ${name}: ${error instanceof Error ? error.message : error}`)
				engine.canvas.classList.remove('shown')
			}
		}
		lines.push('', `${i + 1}. ${trial.name} (${trial.why})`)
		for (const { name, scores } of ways) if (scores.length) lines.push(`   ${name.padEnd(14)} ${tell(average(scores))}, giri ${scores.map(s => s.frame.toFixed(2)).join(' e ')}`)
		// Di ogni motore conta il modo migliore.
		const best = (engine: Engine | null) => Math.min(...ways.filter(w => w.engine === engine && w.scores.length).map(w => average(w.scores).frame))
		const gain = best(old) / best(fresh)
		if (!Number.isFinite(gain) || !gain) continue
		gains.push(gain)
		lines.push(`   ${Math.abs(gain - 1) < TIE ? 'Pari' : gain > 1 ? `Vince WebGPU: ${gain.toFixed(2)} volte più veloce` : `Vince WebGL: ${(1 / gain).toFixed(2)} volte più veloce`}`)
	}
	if (gains.length) {
		const total = Math.exp(gains.reduce((sum, g) => sum + Math.log(g), 0) / gains.length)
		lines.splice(4, 0, '', `IN MEDIA: ${Math.abs(total - 1) < TIE ? 'pari' : total > 1 ? `vince WebGPU, ${total.toFixed(2)} volte più veloce` : `vince WebGL, ${(1 / total).toFixed(2)} volte più veloce`}. Scene vinte: WebGPU ${gains.filter(g => g > 1 + TIE).length}, WebGL ${gains.filter(g => g < 1 / (1 + TIE)).length}, pari ${gains.filter(g => g <= 1 + TIE && g >= 1 / (1 + TIE)).length}`)
	}
	for (const { name, faults } of [old, fresh, other].filter(e => e !== null)) if (faults.length) lines.push('', `Errori di ${name}:`, ...faults.map(f => `   ${f}`))
	if (away) lines.push('', `Attenzione: la pagina è finita in secondo piano ${away} volte, i tempi non sono affidabili`)
	document.removeEventListener('visibilitychange', left)
	await lock?.release()
	document.body.classList.remove('running')
	now.hidden = true
	intro.hidden = true
	report.textContent = lines.join('\n')
	report.hidden = copy.hidden = false
	document.body.dataset.done = ''
}
