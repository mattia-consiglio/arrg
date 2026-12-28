import { Pace } from './pace'
import { Probe, tell } from './probe'
import { isBeast, pointsFor, statsFor } from '../sim/data'
import type { Game } from '../sim/game'
import type { Point, Ship } from '../sim/types'
import type { View } from '../render/view'
import { LIGHT, presetOf, type Quality } from '../render/quality'

/** La legge anche `public/diagnosi.html`. */
const REPORT_KEY = 'arrg2.stress'
const ROUNDS = 3
/** Navi e mostri attorno al giocatore nelle battaglie. */
const CROWD = 26

interface Stage {
	name: string
	seconds: number
	begin?: () => void
	/** A ogni fotogramma: `t` va da 0 a 1, `dt` è in secondi. */
	each?: (t: number, dt: number) => void
	/** La visuale scorre a velocità costante: si misura se il movimento è regolare. */
	pans?: boolean
	/** Tante volte al secondo. */
	beat?: [times: number, act: (n: number) => void]
	/** Solo nell'ultimo giro: quanto costa questa voce della grafica, contro la prova `against`. */
	against?: string
	once?: boolean
}

/** Scatti e parti più lente in cima al rapporto. */
const WORST = 8

/**
 * Stress test: il gioco si guida da solo, su una copia che non si salva, e fa di seguito tutto ciò
 * che pesa. Il rapporto si scrive prima di ogni parte, quindi dopo una caduta l'ultima riga dice dov'era.
 */
export class Stress {
	private readonly stages: Stage[]
	private readonly about: string[]
	private readonly lines: string[] = []
	private readonly began = performance.now()
	private round = 1
	private at = -1
	private time = 0
	private beats = 0
	private readonly pace = new Pace()
	private readonly probe: Probe
	private readonly costs = new Map<string, { gpu: number | null; work: number }>()
	private readonly works: number[] = []
	/** La grafica scelta da chi gioca, da rimettere alla fine. */
	private readonly chosen: Quality
	/** Il punto di mare al centro dello schermo nel fotogramma prima. */
	private middle: Point | null = null
	private written = 0
	private outcome = ''
	/** Chi combatte contro il giocatore, senza mai arrendersi. */
	private crowd: Ship[] = []
	/** Com'era chi è stato chiamato in battaglia, per rimetterlo al suo posto. */
	private readonly before = new Map<Ship, Pick<Ship, 'x' | 'z' | 'home' | 'level' | 'points' | 'guards'>>()

	constructor(private readonly game: Game, private readonly view: View, card: string) {
		this.about = [
			card,
			`Browser: ${navigator.userAgent}`,
			`Stress test del ${new Date().toLocaleString('it-IT')}, versione ${import.meta.url.split('/').pop()}`,
			`Grafica: ${presetOf(view.graphics) ?? 'su misura'} (${Object.entries(view.graphics).map(([key, value]) => `${key} ${Number(value)}`).join(', ')})`,
			`Finestra: ${innerWidth}x${innerHeight}, pixel per punto ${devicePixelRatio}, ${navigator.hardwareConcurrency} processori${'deviceMemory' in navigator ? `, ${navigator.deviceMemory} GB di memoria o più` : ''}`,
		]
		this.chosen = view.graphics
		this.probe = new Probe(view)
		game.setTrials({ heal: true, hold: false, supplies: true, clock: false })
		game.setLevel(10)
		this.stages = this.plan()
		view.renderer.domElement.addEventListener('webglcontextlost', () => this.end(`SCHEDA VIDEO PERSA durante: ${this.where}`))
		this.next()
	}

	private plan(): Stage[] {
		const { game, view, chosen } = this
		const { ports, lairs } = game.world
		const swing = (speed: number) => (t: number, dt: number) => view.zoomBy(Math.exp(Math.cos(t * Math.PI * 2 * speed) * dt * 2.4))
		/** Come un dito che gira in tondo, `speed` schermi al secondo. */
		const drag = (speed: number) => (t: number, dt: number) => {
			const [w, h] = [innerWidth / 2, innerHeight / 2]
			const far = Math.min(w, h) * 2 * speed * dt
			view.panBetween({ x: w, y: h }, { x: w + Math.sin(t * 25) * far, y: h + Math.cos(t * 25) * far })
		}
		const visit = (places: Point[]) => (n: number) => {
			if (game.teleport(places[n % places.length])) view.leap()
		}
		const details = (n: number) => {
			view.setQuality(n % 2 ? chosen : { ...LIGHT, cubeFog: n % 4 < 2 })
		}
		const plain = () => {
			view.setQuality(chosen)
			view.mapOpen = false
			this.dismiss()
			game.setHour(12)
			view.center()
		}
		// Ogni giro parte dallo stesso posto, così i numeri dei tre giri si possono confrontare.
		const home = () => {
			plain()
			visit([ports[0].dock])(0)
		}
		/** Una voce della grafica cambiata da sola, con la visuale ferma sul porto. */
		const alone = (name: string, change: Partial<Quality>, night = false): Stage[] =>
			Object.entries(change).every(([key, value]) => chosen[key as keyof Quality] === value)
				? []
				: [{ name, seconds: 4, once: true, against: night ? 'tutto acceso, di notte' : 'tutto acceso, di giorno', begin: () => { still(night)(); view.setQuality({ ...chosen, ...change }) } }]
		const still = (night: boolean) => () => {
			home()
			if (night) game.setHour(23)
		}
		const [{ dock, dockHeading }] = ports
		return [
			{ name: 'zoom avanti e indietro', seconds: 8, begin: home, each: swing(4) },
			{
				name: 'vicinissimo alle case', seconds: 10, pans: true,
				begin: () => { home(); view.gaze({ x: dock.x - Math.sin(dockHeading) * 22, z: dock.z - Math.cos(dockHeading) * 22 }) },
				each: (t, dt) => { view.zoomBy(Math.exp(-dt * 2)); drag(0.5)(t, dt) },
			},
			{ name: 'mappa aperta e chiusa', seconds: 9, beat: [1.2, () => view.toggleMap()] },
			{ name: 'zoom della mappa', seconds: 6, begin: () => void (view.mapOpen = true), each: (t, dt) => (view.mapOpen ? view.zoomBy(Math.exp(Math.cos(t * 18) * dt * 1.8)) : view.toggleMap()) },
			{ name: 'visuale trascinata nella nebbia', seconds: 8, begin: plain, pans: true, each: drag(2.5) },
			{ name: 'salto da un porto all’altro', seconds: 12, begin: plain, beat: [1, visit(ports.map(p => p.dock))] },
			{ name: 'salto da un covo all’altro', seconds: 8, beat: [1, visit(lairs)] },
			{ name: 'dettagli accesi e spenti', seconds: 10, begin: plain, beat: [1.5, details] },
			{ name: 'battaglia affollata di giorno', seconds: 14, begin: () => { plain(); this.gather(false) } },
			{ name: 'visuale trascinata sopra la battaglia', seconds: 8, pans: true, each: drag(1) },
			{ name: 'mappa trascinata sopra la battaglia', seconds: 8, begin: () => void (view.mapOpen = true), pans: true, each: drag(0.6) },
			{ name: 'tutti i mostri insieme, di notte', seconds: 12, begin: () => { plain(); game.setHour(23); this.gather(true) } },
			{ name: 'navi danneggiate e in fiamme', seconds: 10, begin: () => { plain(); this.gather(false); for (const ship of this.crowd) ship.hp = statsFor(ship).maxHp * 0.25 } },
			{ name: 'un giorno intero in pochi secondi', seconds: 8, begin: plain, beat: [12, n => game.setHour((n / 4) % 24)] },
			{
				name: 'tutto insieme: battaglia, zoom, mappa, dettagli e notte', seconds: 20,
				begin: () => { plain(); this.gather(false) },
				each: swing(6),
				beat: [2, n => {
					if (n % 5 === 4) view.toggleMap()
					if (n % 3 === 2) details(n)
					game.setHour((n * 2) % 24)
				}],
			},
			{ name: 'tutto acceso, di giorno', seconds: 4, once: true, begin: still(false) },
			...alone('dettagli pochi', { detail: 0 }),
			...alone('ombre semplici', { shadows: 1 }),
			...alone('ombre spente', { shadows: 0 }),
			...alone('mare semplice', { sea: 0 }),
			...alone('nitidezza bassa', { sharp: false }),
			...alone('nebbia piatta', { cubeFog: false }),
			{ name: 'tutto acceso, di notte', seconds: 4, once: true, begin: still(true) },
			...alone('ombre delle lampade spente', { lampShadows: false }, true),
		]
	}

	private dismiss() {
		for (const [ship, was] of this.before) Object.assign(ship, was, { path: [], targetId: null, chasing: false, hp: Math.min(ship.hp, statsFor({ ...ship, ...was }).maxHp) })
		this.before.clear()
		this.crowd = []
	}

	/** Raduna navi o mostri di ogni tipo attorno al giocatore, lontano dai porti, tutti contro di lui. */
	private gather(beasts: boolean) {
		const { game } = this
		const { world } = game
		const { player } = game
		if (!player) return
		const alone = (p: Point) => Math.min(...world.ports.map(port => Math.hypot(port.dock.x - p.x, port.dock.z - p.z)))
		const [spot] = world.lairs.filter(l => l.sea === world.lairs[0].sea).sort((a, b) => alone(b) - alone(a))
		if (spot && game.teleport(spot)) this.view.leap()
		const enemies = world.ships.filter(s => s.owner === 'enemy' && s.category !== 'tower')
		// Prima quelli chiesti, poi gli altri fino a riempire.
		this.crowd = enemies.sort((a, b) => Number(isBeast(b.category) === beasts) - Number(isBeast(a.category) === beasts)).slice(0, CROWD)
		this.crowd.forEach((ship, i) => {
			const { x, z, home, level: was, points, guards } = ship
			this.before.set(ship, { x, z, home, level: was, points, guards })
			const angle = i * 2.4
			const far = 12 + Math.sqrt(i) * 7
			const level = isBeast(ship.category) ? ship.level : 1 + (i % 10)
			const at = { x: player.x + Math.sin(angle) * far, z: player.z + Math.cos(angle) * far }
			Object.assign(ship, at, { home: at, level, points: pointsFor(ship.category, level), path: [], guards: null })
			ship.hp = statsFor(ship).maxHp
		})
	}

	private get where() {
		return `giro ${this.round}, ${this.stages[this.at].name}, dopo ${Math.round((performance.now() - this.began) / 1000)} secondi`
	}

	get running() {
		return !this.outcome
	}

	/** Prima di ogni fotogramma del gioco. */
	step(dt: number) {
		if (this.outcome) return
		const stage = this.stages[this.at]
		const { player } = this.game
		if (player) {
			player.hp = statsFor(player).maxHp
			for (const ship of this.crowd) if (ship.hp > 0) Object.assign(ship, { targetId: player.id, chasing: true, aggro: 60 })
			if (this.crowd.length && player.targetId === null) player.targetId = this.crowd.find(s => s.hp > 0 && this.game.ship(s.id))?.id ?? null
		}
		this.probe.frame(dt * 1000)
		this.pace.frame(dt, stage.pans ? this.shift() : null)
		this.time += dt
		stage.each?.(Math.min(1, this.time / stage.seconds), Math.min(dt, 0.05))
		if (stage.beat) for (; this.beats < this.time * stage.beat[0]; this.beats++) stage.beat[1](this.beats)
		if (this.time >= stage.seconds) this.next()
		// Ogni tanto si riscrive, così si sa da quanto durava la parte in corso.
		else if (performance.now() - this.written > 1000) this.write()
	}

	/** Di quanti pixel si è spostata la scena dall'ultimo fotogramma. */
	private shift() {
		const { view, middle } = this
		const [x, y] = [innerWidth / 2, innerHeight / 2]
		const was = middle && view.toScreen(middle)
		this.middle = view.seaAt(x, y)
		return was ? Math.hypot(was.x - x, was.y - y) : null
	}

	worked(ms: number) {
		if (this.outcome) return
		this.pace.worked(ms)
		this.works.push(ms)
		this.probe.worked(`giro ${this.round}, ${this.stages[this.at].name}`, ms)
	}

	/** Disegna, misurando la scheda video. */
	draw(render: () => void) {
		if (this.outcome) render()
		else this.probe.draw(render)
	}

	private next() {
		if (this.at >= 0) {
			const { name, once } = this.stages[this.at]
			if (once) this.costs.set(name, { gpu: this.probe.gpuTime, work: this.works.reduce((sum, v) => sum + v, 0) / (this.works.length || 1) })
			this.works.length = 0
			const { render, memory, programs } = this.view.renderer.info
			this.lines.push(
				`ok giro ${this.round}, ${name}: ${this.pace.take()}; ${render.calls} disegni, ${Math.round(render.triangles / 1000)} mila triangoli, ${memory.geometries} forme, ${memory.textures} texture, ${programs?.length ?? 0} shader, risoluzione ${this.view.renderer.getPixelRatio().toFixed(2)}`,
				...this.probe.take().map(line => `   ${line}`),
			)
		}
		do this.at++
		while (this.round < ROUNDS && this.stages[this.at]?.once)
		if (this.at >= this.stages.length) {
			if (this.round === ROUNDS) {
				this.at--
				return this.end(`tutti i ${ROUNDS} giri finiti, nessuna interruzione`)
			}
			this.round++
			this.at = 0
		}
		this.time = this.beats = 0
		this.middle = null
		// Prima si scrive e poi si comincia: se cade subito, il nome c'è già.
		this.write()
		this.view.dragging = !!this.stages[this.at].pans
		this.stages[this.at].begin?.()
	}

	stop = () => this.end(`fermata a mano: ${this.where}`)

	private end(outcome: string) {
		if (this.outcome) return
		this.outcome = outcome
		this.probe.stop()
		// Dopo una caduta non c'è più niente da rimettere a posto.
		if (!this.view.renderer.getContext().isContextLost()) this.view.setQuality(this.chosen)
		this.view.dragging = false
		this.write()
	}

	private write() {
		this.written = performance.now()
		try {
			localStorage.setItem(REPORT_KEY, this.report())
		} catch {
			// Memoria piena: il rapporto resta comunque sullo schermo.
		}
	}

	/** Quanto fa risparmiare ogni voce della grafica, spegnendola da sola. */
	private savings() {
		const gain = (more: number, less: number) => `${(more - less).toFixed(1)} ms`
		return this.stages.flatMap(({ name, against }) => {
			const [cost, full] = [this.costs.get(name), this.costs.get(against ?? '')]
			if (!cost || !full) return []
			return `${name}: risparmia ${gain(full.work, cost.work)} di calcoli${cost.gpu === null || full.gpu === null ? '' : ` e ${gain(full.gpu, cost.gpu)} di scheda video`}`
		})
	}

	report = () => {
		const { jerks } = this.probe
		const worst = [...jerks].sort((a, b) => b.ms - a.ms).slice(0, WORST)
		const part = (title: string, lines: string[]) => (lines.length ? ['', title, ...lines] : [])
		return [
			...this.about,
			this.outcome ? `Esito: ${this.outcome}` : `In corso adesso: ${this.where}`,
			...part(`== SCATTI PEGGIORI (${jerks.length} oltre 50 ms) ==`, worst.map(tell)),
			...part('== QUANTO COSTA OGNI VOCE DELLA GRAFICA ==', this.savings()),
			...part('== UNA PARTE ALLA VOLTA ==', this.lines),
		].join('\n')
	}
}
