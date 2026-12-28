import * as THREE from 'three'
import { describeCard } from './trail'

/** La legge anche `public/diagnosi.html`. */
const REPORT_KEY = 'arrg2.diagnosis'
/** Fotogrammi in cui ogni parte resta da sola prima di accendere la prossima. */
const FRAMES_EACH = 12

/** Il nome del materiale con cui si disegna, null se non si disegna nulla. */
export const nameOf = (o: THREE.Object3D) => {
	const { material } = o as THREE.Mesh
	const one = Array.isArray(material) ? material[0] : material
	return one ? `${one.name || one.type}${(o as THREE.InstancedMesh).isInstancedMesh ? ' (tanti)' : ''}` : null
}

/** Una situazione di gioco da provare dopo aver acceso ogni parte. */
export interface Scene {
	name: string
	frames: number
	begin: () => void
}

/**
 * Prova guidata: parte da uno schermo vuoto e accende un materiale alla volta. Scrive il nome PRIMA di
 * disegnarlo e poi aspetta che la scheda video abbia finito, quindi l'ultima riga è quella colpevole.
 */
export class Diagnosis {
	private readonly on = new Set<string>()
	private readonly lines: string[] = []
	private readonly about: string[]
	private readonly gl: WebGLRenderingContext | WebGL2RenderingContext
	private readonly pixel = new Uint8Array(4)
	private frames = 0
	private began = performance.now()
	private slowest = 0
	private current = 'schermo vuoto'
	private lost = false
	done = false

	constructor(
		renderer: THREE.WebGLRenderer,
		private readonly scene: THREE.Scene,
		private readonly scenes: Scene[],
	) {
		this.gl = renderer.getContext()
		this.about = [
			describeCard(this.gl),
			`Browser: ${navigator.userAgent}`,
			`Prova fatta il ${new Date().toLocaleString('it-IT')}, versione ${import.meta.url.split('/').pop()}`,
			`Finestra: ${innerWidth}x${innerHeight}, pixel per punto ${devicePixelRatio}`,
		]
		renderer.domElement.addEventListener('webglcontextlost', () => this.fall())
		this.write()
	}

	/** Prima di ogni fotogramma: ciò che non è ancora stato acceso non si disegna, nemmeno nell'ombra. */
	before() {
		this.scene.traverse(o => {
			const name = nameOf(o)
			if (name) o.layers.mask = this.on.has(name) ? 1 : 0
		})
	}

	after() {
		if (this.lost || this.done) return
		const started = performance.now()
		// Leggere un punto obbliga ad aspettare che tutto il disegno sia finito davvero.
		this.gl.readPixels(0, 0, 1, 1, this.gl.RGBA, this.gl.UNSIGNED_BYTE, this.pixel)
		const error = this.gl.getError()
		if (this.gl.isContextLost()) return this.fall()
		this.slowest = Math.max(this.slowest, performance.now() - started)
		if (error) this.lines.push(`!! ${this.current}: errore 0x${error.toString(16)}`)
		const length = this.waiting?.frames ?? FRAMES_EACH
		if (++this.frames < length) return
		this.lines.push(`ok ${this.current}, ${Math.round((performance.now() - this.began) / this.frames)} ms a fotogramma, il più lento ${Math.round(this.slowest)}`)
		this.next()
	}

	private waiting: Scene | null = null

	private next() {
		const fresh = this.fresh()
		this.waiting = null
		if (fresh) this.on.add((this.current = fresh))
		else {
			this.waiting = this.scenes.shift() ?? null
			if (this.waiting) {
				this.current = this.waiting.name
				this.waiting.begin()
			} else this.done = true
		}
		this.frames = this.slowest = 0
		this.began = performance.now()
		this.write()
	}

	/** Il prossimo materiale che si vedrebbe e non è ancora acceso. */
	private fresh() {
		let found: string | null = null
		this.scene.traverseVisible(o => {
			const name = nameOf(o)
			if (!found && name && !this.on.has(name)) found = name
		})
		return found
	}

	private fall() {
		if (this.lost) return
		this.lost = true
		this.write()
	}

	/** Si scrive subito: resta anche se la pagina si blocca del tutto. */
	private write() {
		try {
			localStorage.setItem(REPORT_KEY, this.report())
		} catch {
			// Memoria piena: il rapporto resta comunque sullo schermo.
		}
	}

	report() {
		return [
			...this.about,
			this.lost ? `Esito: SCHEDA VIDEO PERSA durante: ${this.current}` : this.done ? 'Esito: tutto acceso, nessuna interruzione' : `In prova adesso: ${this.current}`,
			...this.lines,
		].join('\n')
	}
}
