import type * as THREE from 'three'

/** Le stesse chiavi sono lette da `public/diagnosi.html`, che si apre anche quando il gioco non parte. */
const TRAIL_KEY = 'arrg2.trail'
const LOSSES_KEY = 'arrg2.losses'
const KEEP_NOTES = 120
const KEEP_LOSSES = 4
/** Secondi tra una riga di stato e l'altra. */
const EVERY = 10

interface Trail {
	/** Scheda video, browser e versione del gioco. */
	about: string[]
	notes: string[]
	/** Chiusa come si deve: se manca, la pagina si è fermata di colpo. */
	closed?: boolean
}

export interface Loss {
	at: number
	why: string
	trail: Trail
}

const read = <T>(key: string, fallback: T): T => {
	try {
		return JSON.parse(localStorage.getItem(key) ?? 'null') ?? fallback
	} catch {
		return fallback
	}
}
const write = (key: string, value: unknown) => {
	try {
		localStorage.setItem(key, JSON.stringify(value))
	} catch {
		// Memoria piena: si gioca lo stesso, senza annotare.
	}
}

export const losses = () => read<Loss[]>(LOSSES_KEY, [])

const keepLoss = (loss: Loss) => write(LOSSES_KEY, [...losses(), loss].slice(-KEEP_LOSSES))

export const describeCard = (gl: WebGLRenderingContext | WebGL2RenderingContext) => {
	const info = gl.getExtension('WEBGL_debug_renderer_info')
	return `Scheda video: ${info ? gl.getParameter(info.UNMASKED_RENDERER_WEBGL) : 'sconosciuta'}`
}

/**
 * Il diario della grafica: mentre si gioca annota cosa ha appena cominciato a disegnare. Se la scheda
 * video cade, le ultime righe restano da parte, e i tentativi falliti dopo non le cancellano.
 */
export class GraphicsTrail {
	private readonly trail: Trail
	private readonly began = performance.now()
	private seen = 0
	private frames = 0
	private left = EVERY
	private slowest = 0
	private lost = false

	constructor(
		private readonly renderer: THREE.WebGLRenderer,
		private readonly state: () => string,
	) {
		const before = read<Trail | null>(TRAIL_KEY, null)
		if (before && !before.closed) keepLoss({ at: Date.now(), why: 'la pagina si è fermata di colpo, oppure era aperta in un\'altra finestra (ora del riavvio)', trail: before })
		this.trail = {
			about: [
				describeCard(renderer.getContext()),
				`Browser: ${navigator.userAgent}`,
				`Versione: ${import.meta.url.split('/').pop()}`,
				`Avviata il ${new Date().toLocaleString('it-IT')}, finestra ${innerWidth}x${innerHeight}, pixel per punto ${devicePixelRatio}`,
			],
			notes: [],
		}
		this.note(`si parte: ${state()}`)
		renderer.domElement.addEventListener('webglcontextlost', this.contextLost)
		window.addEventListener('pagehide', this.close)
		window.addEventListener('pageshow', this.reopen)
		document.addEventListener('visibilitychange', this.visibility)
	}

	note(text: string) {
		const { notes } = this.trail
		notes.push(`${((performance.now() - this.began) / 1000).toFixed(1)}s ${text}`)
		if (notes.length > KEEP_NOTES) notes.splice(1, notes.length - KEEP_NOTES)
		write(TRAIL_KEY, this.trail)
	}

	/** Durante il caricamento gli shader si annotano uno per uno, prima di usarli. */
	announce(name: string) {
		this.note(`accendo: ${name}`)
	}

	/** Dopo ogni fotogramma. Chiede qualcosa alla scheda video solo quando c'è uno shader nuovo. */
	after(dt: number) {
		if (this.lost) return
		this.frames++
		this.slowest = Math.max(this.slowest, dt)
		const programs = this.renderer.info.programs ?? []
		if (programs.length > this.seen) {
			const names = programs.slice(this.seen).map(p => p.name || (p as unknown as { type: string }).type)
			this.seen = programs.length
			this.note(`nuovi: ${names.join(', ')}`)
			const gl = this.renderer.getContext()
			const asked = performance.now()
			const error = gl.getError()
			const ms = Math.round(performance.now() - asked)
			if (error && !gl.isContextLost()) this.note(`errore 0x${error.toString(16)}`)
			if (ms > 100) this.note(`pronti in ${ms} ms`)
		} else this.seen = programs.length
		this.left -= dt
		if (this.left > 0) return
		const { render, memory } = this.renderer.info
		this.note(`${Math.round(this.frames / (EVERY - this.left))} fps, il più lento ${Math.round(this.slowest * 1000)} ms, ${render.calls} disegni, ${Math.round(render.triangles / 1000)} mila triangoli, ${memory.geometries} forme, ${memory.textures} texture; ${this.state()}`)
		this.left = EVERY
		this.frames = this.slowest = 0
	}

	private readonly contextLost = () => {
		this.lost = true
		this.note(`SCHEDA VIDEO PERSA: ${this.state()}`)
		keepLoss({ at: Date.now(), why: 'la scheda video si è interrotta', trail: this.trail })
		this.close()
	}
	private readonly close = () => {
		this.trail.closed = true
		write(TRAIL_KEY, this.trail)
	}
	private readonly reopen = () => {
		if (!this.lost) this.trail.closed = false
	}
	private readonly visibility = () => this.note(document.hidden ? 'finestra nascosta' : 'finestra di nuovo visibile')

	dispose() {
		this.renderer.domElement.removeEventListener('webglcontextlost', this.contextLost)
		window.removeEventListener('pagehide', this.close)
		window.removeEventListener('pageshow', this.reopen)
		document.removeEventListener('visibilitychange', this.visibility)
		this.close()
	}
}
