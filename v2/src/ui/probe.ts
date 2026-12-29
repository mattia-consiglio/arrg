import type { View } from '../render/view'
import { meter } from '../render/meter'

/** Millisecondi: un fotogramma più lungo di così si vede come uno scatto, e si scrive da dove viene. */
const JERK = 50
/** Ogni quanti fotogrammi si guarda che cosa si disegna: contare tutto sempre rallenterebbe la prova. */
const PEEK = 20
/** Quante voci di ogni elenco finiscono nel rapporto. */
const TOP = 6

/** Ciò che la scheda video ha ricevuto per la prima volta durante un fotogramma. */
export interface News {
	shaders: string[]
	shapes: number
	textures: number
	bytes: number
}

export interface Jerk {
	where: string
	/** Quanto è durato il fotogramma, e quanto di questo sono calcoli del gioco. */
	ms: number
	work: number
	laps: [name: string, ms: number][]
	news: News
}

/** Il valore di mezzo: uno scatto isolato non lo sposta. */
export const typical = (list: number[]) => [...list].sort((a, b) => a - b)[list.length >> 1] ?? 0
/** Il valore che solo un fotogramma su venti supera. */
export const peak = (list: number[]) => [...list].sort((a, b) => a - b)[Math.floor(list.length * 0.95)] ?? 0
const most = <T>(list: Iterable<[string, T]>, size: (value: T) => number) => [...list].sort((a, b) => size(b[1]) - size(a[1])).slice(0, TOP)

/** Racconta uno scatto in una riga: quanto è durato, chi ci ha messo di più e che cosa c'era di nuovo. */
export function tell({ where, ms, work, laps, news }: Jerk) {
	const slow = laps.filter(([, t]) => t >= 5).map(([name, t]) => `${name} ${Math.round(t)}`)
	const fresh = [
		news.shaders.length && `shader nuovi: ${news.shaders.join(', ')}`,
		news.shapes > 0 && `forme nuove: ${news.shapes}`,
		news.textures > 0 && `texture nuove: ${news.textures}`,
		news.bytes > 1e5 && `${(news.bytes / 1e6).toFixed(1)} MB caricati`,
	].filter(Boolean)
	// Il resto lo ha speso la scheda video, o il browser a fare pulizia della memoria.
	return `${Math.round(ms)} ms, ${where}: calcoli ${Math.round(work)}${slow.length ? ` (${slow.join(', ')})` : ''}, attesa ${Math.round(Math.max(0, ms - work))}${fresh.length ? `; ${fresh.join('; ')}` : ''}`
}

/**
 * Gli strumenti dello stress test: tempo per ogni parte dei calcoli, tempo della scheda video, che cosa si disegna
 * e da dove viene ogni scatto.
 */
export class Probe {
	readonly jerks: Jerk[] = []
	private readonly gl: WebGL2RenderingContext
	private readonly timer: { TIME_ELAPSED_EXT: number; GPU_DISJOINT_EXT: number } | null
	private readonly waiting: WebGLQuery[] = []
	private readonly known = new WeakSet<object>()
	private frames = 0
	private peeks = 0
	private laps = new Map<string, number>()
	private gpu: number[] = []
	private drawn = new Map<string, { triangles: number; calls: number }>()
	private bytes = 0
	private before = { shapes: 0, textures: 0 }
	/** L'ultimo fotogramma: quanto è durato davvero si sa solo quando comincia il prossimo. */
	private last: Omit<Jerk, 'ms'> | null = null
	private readonly undo: (() => void)[] = []

	constructor(private readonly view: View) {
		this.gl = view.renderer.getContext() as WebGL2RenderingContext
		this.timer = this.gl.getExtension('EXT_disjoint_timer_query_webgl2')
		for (const program of view.renderer.info.programs ?? []) this.known.add(program)
		this.weigh('bufferData')
		this.weigh('bufferSubData')
		meter.on = true
	}

	/** Conta quanti dati partono verso la scheda video. */
	private weigh(name: 'bufferData' | 'bufferSubData') {
		const gl = this.gl as unknown as Record<string, (...args: unknown[]) => unknown>
		const real = gl[name]
		gl[name] = (...args) => {
			const data = args.find(a => ArrayBuffer.isView(a)) as ArrayBufferView | undefined
			this.bytes += data?.byteLength ?? (typeof args[1] === 'number' && name === 'bufferData' ? args[1] : 0)
			return real.apply(this.gl, args)
		}
		this.undo.push(() => delete gl[name])
	}

	/** Un fotogramma comincia: `ms` è quanto è durato quello prima. */
	frame(ms: number) {
		if (this.last && ms > JERK) this.jerks.push({ ...this.last, ms })
		this.last = null
		meter.begin()
		const { memory } = this.view.renderer.info
		this.before = { shapes: memory.geometries, textures: memory.textures }
		this.bytes = 0
	}

	/** Attorno al disegno: misura la scheda video e, ogni tanto, chi disegna che cosa. */
	draw(render: () => void) {
		const { gl, timer, view } = this
		this.collect()
		const query = timer && this.waiting.length < 8 ? gl.createQuery() : null
		if (query) gl.beginQuery(timer!.TIME_ELAPSED_EXT, query)
		const { renderer } = view
		const real = renderer.renderBufferDirect
		if (this.frames % PEEK === 0) {
			this.peeks++
			renderer.renderBufferDirect = (camera, scene, geometry, material, object, group) => {
				const was = renderer.info.render.triangles
				real.call(renderer, camera, scene, geometry, material, object, group)
				const name = camera !== view.camera ? 'ombre e luci' : material.name || material.type
				const sum = this.drawn.get(name) ?? { triangles: 0, calls: 0 }
				sum.triangles += renderer.info.render.triangles - was
				sum.calls++
				this.drawn.set(name, sum)
			}
		}
		try {
			render()
		} finally {
			renderer.renderBufferDirect = real
			if (query) {
				gl.endQuery(timer!.TIME_ELAPSED_EXT)
				this.waiting.push(query)
			}
		}
	}

	/** La scheda video risponde qualche fotogramma dopo. */
	private collect() {
		const { gl, timer, waiting } = this
		if (!timer) return
		while (waiting.length && gl.getQueryParameter(waiting[0], gl.QUERY_RESULT_AVAILABLE)) {
			const query = waiting.shift()!
			// Se la scheda video ha cambiato velocità nel frattempo la misura non vale.
			if (!gl.getParameter(timer.GPU_DISJOINT_EXT)) this.gpu.push(gl.getQueryParameter(query, gl.QUERY_RESULT) / 1e6)
			gl.deleteQuery(query)
		}
	}

	/** Il fotogramma è finito, dopo `work` millisecondi di calcoli. */
	worked(where: string, work: number) {
		this.frames++
		const laps = [...meter.laps]
		for (const [name, t] of laps) this.laps.set(name, (this.laps.get(name) ?? 0) + t)
		const { memory, programs } = this.view.renderer.info
		const shaders = (programs ?? []).filter(p => !this.known.has(p))
		for (const program of shaders) this.known.add(program)
		this.last = {
			where, work, laps: laps.sort((a, b) => b[1] - a[1]),
			news: { shaders: shaders.map(p => p.name || 'senza nome'), shapes: memory.geometries - this.before.shapes, textures: memory.textures - this.before.textures, bytes: this.bytes },
		}
	}

	/** Millisecondi della scheda video in un fotogramma tipico, null se il browser non li dice. */
	get gpuTime() {
		return this.gpu.length ? typical(this.gpu) : null
	}

	/** Lo stesso, nel fotogramma più pesante su venti. */
	get gpuPeak() {
		return this.gpu.length ? peak(this.gpu) : null
	}

	/** Racconta la parte finita e ricomincia. */
	take() {
		const { frames, peeks, gpuTime } = this
		// Solo Chrome la dice.
		const heap = (performance as Performance & { memory?: { usedJSHeapSize: number } }).memory
		const lines = [
			`tempi: ${most(this.laps, t => t).map(([name, t]) => `${name} ${(t / (frames || 1)).toFixed(1)}`).join(', ')} ms${gpuTime === null ? '' : `; scheda video ${gpuTime.toFixed(1)} ms, 5% oltre ${peak(this.gpu).toFixed(1)}`}${heap ? `; memoria ${Math.round(heap.usedJSHeapSize / 1e6)} MB` : ''}`,
			`disegnato: ${most(this.drawn, d => d.triangles).map(([name, d]) => `${name} ${Math.round(d.triangles / peeks / 1000)} mila in ${Math.round(d.calls / peeks)}`).join(', ')}`,
		]
		this.frames = this.peeks = 0
		this.laps = new Map()
		this.gpu = []
		this.drawn = new Map()
		return lines
	}

	stop() {
		meter.on = false
		for (const undo of this.undo.splice(0)) undo()
	}
}
