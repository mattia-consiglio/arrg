import * as THREE from 'three'
import { DirectRenderPipeline, WebGPURenderer } from 'three/webgpu'

/** Uno dei due modi di parlare con la scheda video, visto dalla prova. */
export interface Engine {
	name: 'WebGL' | 'WebGPU' | 'TSL su WebGL'
	canvas: HTMLCanvasElement
	card: string
	render(scene: THREE.Scene, camera: THREE.Camera): void
	/**
	 * Disegna subito sullo schermo. Di suo three.js, con WebGPU, disegna su una superficie intermedia a 16 bit e poi la ricopia:
	 * con WebGL non lo fa, e su un telefono quel passaggio pesa.
	 */
	direct?(scene: THREE.Scene, camera: THREE.Camera): void
	/** Si avvera quando la scheda video ha finito tutto ciò che le si è chiesto fin qui. */
	finished(): Promise<void>
	/** Disegna su un'immagine invece che sullo schermo. Solo WebGL: WebGPU quei conti li fa con `compute`. */
	paint?(scene: THREE.Scene, camera: THREE.Camera, target: THREE.WebGLRenderTarget): void
	/** Fa eseguire un calcolo alla scheda video. Solo WebGPU. */
	compute?(node: unknown): void
	faults: string[]
	/** La scheda video non risponde più: le misure da qui in poi non valgono. */
	lost: boolean
}

const place = () => {
	const canvas = document.createElement('canvas')
	document.body.prepend(canvas)
	return canvas
}

const SEA = 0x2f7f93

/** Le stesse regolazioni per tutti e due: quelle del gioco. */
function setUp(renderer: THREE.WebGLRenderer | WebGPURenderer) {
	renderer.setPixelRatio(Math.min(2, devicePixelRatio))
	renderer.setSize(innerWidth, innerHeight, false)
	renderer.shadowMap.enabled = true
	renderer.shadowMap.type = THREE.PCFShadowMap
	renderer.setClearColor(SEA)
}

/** Lascia respirare la pagina senza aspettare un fotogramma: i timer dei browser aspettano almeno 4 ms. */
const channel = new MessageChannel()
const waiting: (() => void)[] = []
channel.port1.onmessage = () => waiting.shift()?.()
const breathe = () => new Promise<void>(done => {
	waiting.push(done)
	channel.port2.postMessage(0)
})

async function finished(gl: WebGL2RenderingContext) {
	const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0)
	if (!sync) return
	gl.flush()
	while (gl.clientWaitSync(sync, 0, 0) === gl.TIMEOUT_EXPIRED) await breathe()
	gl.deleteSync(sync)
}

export function webgl(): Engine {
	const canvas = place()
	const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' })
	setUp(renderer)
	const gl = renderer.getContext() as WebGL2RenderingContext
	const faults: string[] = []
	const info = gl.getExtension('WEBGL_debug_renderer_info')
	const engine: Engine = {
		name: 'WebGL', canvas, faults, lost: false,
		card: String(gl.getParameter(info ? info.UNMASKED_RENDERER_WEBGL : gl.RENDERER)),
		render: (scene, camera) => renderer.render(scene, camera),
		paint(scene, camera, target) {
			renderer.setRenderTarget(target)
			renderer.render(scene, camera)
			renderer.setRenderTarget(null)
		},
		finished: () => finished(gl),
	}
	canvas.addEventListener('webglcontextlost', () => {
		engine.lost = true
		faults.push('scheda video persa')
	})
	return engine
}

interface Device {
	queue: { onSubmittedWorkDone(): Promise<void> }
	lost: Promise<{ message: string }>
	addEventListener(type: 'uncapturederror', act: (event: { error: { message: string } }) => void): void
	adapterInfo?: { vendor: string; architecture: string; description: string }
}

/** Null se questo browser non ha WebGPU: three.js userebbe WebGL di nascosto, e il confronto non direbbe niente. */
export async function webgpu(): Promise<Engine | null> {
	const gpu = (navigator as { gpu?: { requestAdapter(): Promise<unknown> } }).gpu
	if (!(await gpu?.requestAdapter().catch(() => null))) return null
	const canvas = place()
	const renderer = new WebGPURenderer({ canvas, antialias: true, powerPreference: 'high-performance' })
	await renderer.init()
	const backend = renderer.backend as unknown as { isWebGPUBackend?: boolean; device: Device }
	if (!backend.isWebGPUBackend) {
		canvas.remove()
		return null
	}
	setUp(renderer)
	const pipeline = new DirectRenderPipeline(renderer)
	const sea = new THREE.Color(SEA)
	// Disegnando subito sullo schermo nessuno converte lo sfondo: glielo si dà già convertito.
	const shown = new THREE.Color().copyLinearToSRGB(sea)
	const { device } = backend
	const faults: string[] = []
	device.addEventListener('uncapturederror', ({ error }) => faults.length < 5 && faults.push(error.message.split('\n')[0]))
	const { vendor = '', architecture = '', description = '' } = device.adapterInfo ?? {}
	const engine: Engine = {
		name: 'WebGPU', canvas, faults, lost: false,
		card: [description, vendor, architecture].filter(Boolean).join(' ') || 'sconosciuta',
		render(scene, camera) {
			renderer.setClearColor(sea)
			renderer.render(scene, camera)
		},
		direct(scene, camera) {
			renderer.setClearColor(shown)
			pipeline.render(scene, camera)
		},
		finished: () => device.queue.onSubmittedWorkDone(),
		compute: node => void renderer.compute(node as Parameters<typeof renderer.compute>[0]),
	}
	void device.lost.then(({ message }) => {
		engine.lost = true
		faults.push(`scheda video persa: ${message}`)
	})
	return engine
}

/** Il motore nuovo di three.js che traduce tutto per WebGL: è ciò che avrebbe chi non ha WebGPU, se il gioco passasse a TSL. */
export async function translated(): Promise<Engine> {
	const canvas = place()
	const renderer = new WebGPURenderer({ canvas, antialias: true, powerPreference: 'high-performance', forceWebGL: true })
	await renderer.init()
	setUp(renderer)
	const pipeline = new DirectRenderPipeline(renderer)
	// Anche qui si disegna subito sullo schermo, e lo sfondo va dato già convertito.
	renderer.setClearColor(new THREE.Color().copyLinearToSRGB(new THREE.Color(SEA)))
	const { gl } = renderer.backend as unknown as { gl: WebGL2RenderingContext }
	const engine: Engine = {
		name: 'TSL su WebGL', canvas, faults: [], lost: false, card: 'WebGL',
		render: (scene, camera) => pipeline.render(scene, camera),
		finished: () => finished(gl),
	}
	canvas.addEventListener('webglcontextlost', () => {
		engine.lost = true
		engine.faults.push('scheda video persa')
	})
	return engine
}
