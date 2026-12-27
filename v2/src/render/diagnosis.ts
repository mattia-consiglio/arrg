import * as THREE from 'three'

const REPORT_KEY = 'arrg2.diagnosis'
/** L'ultima diagnosi fatta, anche in un'apertura precedente. */
export const lastReport = () => localStorage.getItem(REPORT_KEY)

interface Draw {
	name: string
	ms: number
	trouble: string
}

/** Cerca quale disegno mette in difficoltà la scheda video: dopo il primo disegno di ogni materiale chiede se è andato bene. */
export class Diagnosis {
	private readonly draws: Draw[] = []
	private readonly known = new Set<string>()
	private readonly hooked = new WeakSet<THREE.Object3D>()
	private readonly gl: WebGLRenderingContext | WebGL2RenderingContext
	private readonly about: string[]
	private last = 0
	private frames = 0
	private lost = false

	constructor(
		private readonly renderer: THREE.WebGLRenderer,
		private readonly scene: THREE.Scene,
	) {
		const gl = (this.gl = renderer.getContext())
		const info = gl.getExtension('WEBGL_debug_renderer_info')
		this.about = [
			`Scheda video: ${info ? gl.getParameter(info.UNMASKED_RENDERER_WEBGL) : 'sconosciuta'}`,
			`Browser: ${navigator.userAgent}`,
			`Fatta il ${new Date().toLocaleString('it-IT')}`,
			`Finestra: ${innerWidth}x${innerHeight}, pixel per punto ${devicePixelRatio}`,
		]
	}

	/** Da chiamare prima di ogni fotogramma: le navi e gli edifici arrivano un po' alla volta. */
	before() {
		this.scene.traverse(object => {
			if (this.hooked.has(object) || !('material' in object)) return
			this.hooked.add(object)
			object.onAfterRender = (_r, _s, _c, _g, material) => this.check(material, '')
			object.onAfterShadow = (_r, _s, _c, _l, _g, material) => this.check(material, 'ombra ')
		})
		this.last = performance.now()
	}

	after() {
		this.frames++
		if (!this.lost && this.frames % 30 === 0) this.ask('fotogramma intero')
	}

	private check(material: THREE.Material, kind: string) {
		const name = `${kind}${material.name || material.type} (${material.type})`
		if (this.lost || this.known.has(name)) return
		this.known.add(name)
		this.ask(name)
	}

	private ask(name: string) {
		const { gl } = this
		// La risposta arriva solo quando la scheda video ha finito tutto quello che le è stato chiesto.
		const errors: string[] = []
		for (let e = gl.getError(); e !== gl.NO_ERROR && errors.length < 4; e = gl.getError()) errors.push(`0x${e.toString(16)}`)
		this.lost = gl.isContextLost()
		const now = performance.now()
		const trouble = [errors.length ? `errore ${errors.join(' ')}` : '', this.lost ? 'SCHEDA VIDEO PERSA QUI' : ''].filter(Boolean).join(', ')
		if (name !== 'fotogramma intero' || trouble) this.draws.push({ name, ms: Math.round(now - this.last), trouble })
		this.last = now
		// Resta anche se la pagina si blocca del tutto.
		localStorage.setItem(REPORT_KEY, this.report())
	}

	report() {
		const programs = this.renderer.info.programs ?? []
		const failed = programs.filter(p => (p as { diagnostics?: { runnable: boolean } }).diagnostics?.runnable === false)
		return [
			...this.about,
			`Risoluzione scelta: ${this.renderer.getPixelRatio().toFixed(2)}, fotogrammi: ${this.frames}, shader: ${programs.length}, falliti: ${failed.length}`,
			this.lost || this.gl.isContextLost() ? 'Esito: la scheda video si è interrotta' : 'Esito: nessuna interruzione finora',
			...this.draws.map(d => `${d.trouble ? '!!' : 'ok'} ${d.name} ${d.ms} ms${d.trouble ? ` ${d.trouble}` : ''}`),
		].join('\n')
	}
}
