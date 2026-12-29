import { footShade } from './figures'
import * as THREE from 'three'
import { isBeast, knowsHow, shipLength, statsFor } from '../sim/data'
import type { Game } from '../sim/game'
import { TEMPO } from '../sim/assault'
import { darkness } from '../sim/monsters'
import { berthAt } from '../sim/quay'
import { seaIn, skyTime } from '../sim/seas'
import type { BeastId, Circle, GameEvent, HitLook, Lair, Point, Port, Route, Ship, Shot, ShotLook } from '../sim/types'
import { Acid, Bolts } from './assaults'
import { BeastRig, reachOf } from './beastRig'
import { createBeastMaterials, prepareSkin, type BeastMaterials } from './beastMaterial'
import { BEASTS, beastGeometry, beastScale, GLOWS, LURE } from './beastModel'
import { Diagnosis, nameOf, type Scene as TestScene } from './diagnosis'
import { gaze, SUN } from './gaze'
import { GraphicsTrail } from './trail'
import { HullWater } from './hullWater'
import { merge } from './islandLife'
import { createIslandMaterials, type IslandMaterials } from './islandSkin'
import { Atmosphere, patched } from './materials'
import { Clouds } from './clouds'
import { Lights, sourcesOf } from './lights'
import { building } from './islandMesh'
import { Easing, STEPS } from './easing'
import { graded, lod } from './lod'
import { meter } from './meter'
import { LIGHT, type Quality } from './quality'
import { settle } from './settle'
import { Surf } from './surf'
import { GLOW_ORDER, glowMesh, lampMaterial, Night } from './night'
import { Particles } from './particles'
import { towerGeometry, towerMuzzle } from './towerModel'
import { castleHeight, deckHeight, draftShip, shipBeam, shipHeight, muzzleOf, shipBuilt, shipGeometry, shipLights, wearOf, type ShipCategory } from './shipModel'
import { createShipMaterials, Fading } from './shipMaterial'
import { EDITOR_SHARE, isUpright } from './screen'
import { SeaView, type Brushes } from './seaView'
import { TapMarks } from './tapMarks'
import { Splashes } from './splashes'
import { Wakes } from './wakes'
import { Walls } from './walls'
import { Water } from './water'

const ISO_PITCH = Math.atan(1 / Math.SQRT2)
const ISO_YAW = Math.PI / 4
const TOP_PITCH = Math.PI / 2 - 0.001
const MIN_VIEW = 26
/** Sulle isole ci si avvicina molto di più, fino a vedere bene una persona. */
const CLOSEST = 6.5
const MAX_VIEW = 95
/** Quanto si vede almeno un nemico con cui si combatte, o appena entrato nella vista. */
const FIGHTING_SHARE = 0.12
/** Sulla mappa navi, mostri e torri crescono al massimo così: restano in proporzione con le isole. */
const LARGEST_ON_MAP = 1.5
const MIN_MAP = 260
/** Quanto bisogna insistere oltre il limite prima che si apra la mappa. */
const PULL = 1.12
/** Quanto bisogna allargare due dita, in un gesto solo, per tornare dalla mappa al gioco. */
const FULL_PINCH = 2.4
/** Punti disegnati a ogni fotogramma, al massimo. */
const MOST_PIXELS = 3_400_000
/** Prima il mare, poi ciò che ci sta sotto, poi il resto del mondo. */
const SEA_ORDER = -3
const SUNKEN_ORDER = -2
/** Da sdraiato sull'acqua a rivolto verso la visuale. */
const FACING = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), Math.PI / 2)
/** Secondi senza trascinare prima che la visuale torni sulla nave. */
const AUTO_CENTER_AFTER = 2.5
const SHADOW_SPAN = 70
/** Quanti punti dello schermo può essere grande un particolare che si lascia perdere: con pochi dettagli, normali, tutti. */
const SLACK = [4, 1.5, 0.45]
/** Quanta mezza mappa deve restare dentro il mondo da vicino: il resto può sporgere, così si arriva bene fino ai bordi. */
const INSIDE = 0.7
/** Millisecondi a fotogramma per costruire isole e mari: al massimo, quando un pezzo inquadrato manca ancora, e sempre. */
const BUILDING = { most: 6, seen: 3.5, least: 1.2 }
/** Millisecondi di calcoli oltre i quali un telefono comincia a perdere fotogrammi. */
const BUSY = 11
/** Secondi tra un modello e l'altro, per le navi nate fuori vista. */
const MODEL_EVERY = 0.4
/** Quanto in fretta cambia la luce passando in un mare dove è sempre notte. */
const DUSK = 0.6
const MAX_BALLS = 320
const MAX_DASHES = 220
const MAX_ROUTE_DASHES = 1600
const COURSE = 0xfff3cf
const ATTACK_COURSE = 0xff7a55
/** Sotto questa parte di vita una nave fuma e brucia. */
const SPIED_COURSE = new THREE.Color(0xff9a5c)
const SAFE_ROUTE = new THREE.Color(0xa8f0c0)
/** Colore di ciò che lancia ogni mostro. */
const SHOTS: Record<ShotLook, THREE.Color> = {
	ball: new THREE.Color(0x1b1c20),
	venom: new THREE.Color(0xa4e04a),
}
/** Quanto forte si sente un colpo, sulla nave e nell'inquadratura. */
const FORCE: Record<HitLook, number> = { ball: 1, venom: 0.7, spit: 0.7, shock: 0.5, claw: 1.1, bite: 1, ram: 1.6, slap: 1.7 }
const LAIR_COLOR = 0xb26bff
const HIDEOUT_COLOR = 0xe0402a
/** Fin dove arriva la luce di un mostro di livello 1. */
const GLOW_REACH = 10
const RISKY_ROUTE = new THREE.Color(0xff7a55)

/** Di quanto le bandiere spiegate escono dal modello di una nave o di una torre. */
const FLAGS = 6

interface ShipView {
	group: THREE.Group
	mesh: THREE.Mesh
	/** Le luci della nave, null per torri e mostri. */
	lights: THREE.Mesh | null
	level: number
	category: Ship['category']
	/** Rollio dato dalla bordata, torna a zero come una molla. */
	kick: number
	kickSpeed: number
	phase: number
	spray: number
	/** Inclinazione in curva e prua alzata in velocità, che cambiano con calma. */
	heel: number
	trim: number
	/** Quanto un mostro alza o abbassa il muso. */
	lean: number
	heading: number
	glow: ReturnType<typeof glowMesh> | null
	lure: THREE.MeshBasicMaterial | null
	/** Bracciate di un mostro, la sua pelle e il corpo che si intravede sott'acqua. */
	stroke: number
	hide: BeastMaterials | null
	rig: BeastRig | null
	sunken: THREE.Mesh | null
	/** Quanto lontano può arrivare un mostro dal suo centro, a grandezza 1. Zero per le navi. */
	reach: number
	fading: Fading
	/** 0 intatta, 1 danneggiata, 2 in fiamme. */
	wear: number
}

interface Sinking {
	group: THREE.Group
	ship: Ship
	age: number
}

/** Direzione da cui guarda una telecamera libera: attorno, in alto, e quanto è alto da terra ciò che inquadra. */
export interface Angle {
	yaw: number
	pitch: number
	lift: number
}

const ease = (t: number) => t * t * (3 - 2 * t)
const mix = (a: number, b: number, t: number) => a + (b - a) * t

/** Quanto è grande la palla d'acido di un drago. */
const ballSize = (level: number) => 0.72 * Math.sqrt(beastScale(level))

/** Disegna il mondo di `Game`. Non decide nulla: legge lo stato e gli eventi. */
export class View {
	readonly renderer: THREE.WebGLRenderer
	readonly camera = new THREE.OrthographicCamera(-1, 1, 1, -1, -500, 900)
	/** Centro della visuale e altezza di mare visibile. */
	readonly focus = { x: 0, z: 0 }
	viewHeight = 46
	following = true
	/** Nave propria inquadrata al posto di quella del giocatore. */
	watchedId: number | null = null
	/** Dopo un trascinamento la visuale torna da sola sulla nave. */
	autoCenter = true
	/** Un dito sta trascinando: la visuale resta dov'è. */
	dragging = false
	/** Da dove guarda la telecamera libera, null per quella del gioco. */
	private angle: Angle | null = null
	/** Navi da non disegnare: la telecamera libera ci passerebbe attraverso. */
	readonly absent = new Set<number>()
	/** Non abbassa mai la risoluzione, nemmeno se il dispositivo fatica. */
	steady = false
	private idle = 0
	mapOpen = false
	private pull = 1
	/** La mappa ha centro e zoom propri. */
	private readonly mapFocus = { x: 0, z: 0 }
	/** Il centro che si vede: da lontano la mappa resta sul mondo, e avvicinandola torna su `mapFocus`. */
	private readonly mapCentre = { x: 0, z: 0 }
	private mapHeight = 560
	selectedId: number | null = null
	/** Rotta aperta sulla mappa: mostra anche le zone di caccia. */
	editing: Route | null = null

	private readonly scene = new THREE.Scene()
	/** Quanto si vedono le ombre del sole: sulla mappa e di notte non ci sono, e non si calcolano. */
	private sunny = 1
	private readonly sun = new THREE.DirectionalLight(0xfff0d0, 2.4)
	private readonly water: Water
	private readonly particles = new Particles()
	private readonly hullWater = new HullWater()
	private readonly wakes = new Wakes()
	private readonly splashes = new Splashes()
	private readonly tapMarks = new TapMarks()
	private readonly bolts = new Bolts()
	private readonly acid = new Acid()
	private readonly facing = new THREE.Vector3()
	private readonly lights = new Lights()
	private readonly night = new Night(this.lights.map.texture)
	private readonly clouds: Clouds
	/** La rotta nel mare mai visto, disegnata sopra le nuvole. */
	private readonly blindDashes: THREE.InstancedMesh
	/** Da dove è partito ogni colpo in volo. */
	private readonly muzzles = new WeakMap<Shot, THREE.Vector3>()
	/** Finestre e fanali di tutte le navi. */
	private readonly lamps = lampMaterial()
	/** Vero finché l'immagine delle luci non è tornata nera. */
	private lit = true
	private readonly lairZones = new THREE.Group()
	private readonly balls: THREE.InstancedMesh
	private readonly dashes: THREE.InstancedMesh
	private readonly dashMaterial = new THREE.MeshBasicMaterial({ color: COURSE, transparent: true, opacity: 0.85 })
	private readonly material = new THREE.MeshLambertMaterial({ vertexColors: true })
	private readonly atmosphere: Atmosphere
	private readonly shipMaterials: ReturnType<typeof createShipMaterials>
	private readonly islandMaterials: IslandMaterials
	/** I mari disegnati finora, e quelli ancora da finire. */
	private readonly seas: SeaView[] = []
	private readonly building: Generator[] = []
	private readonly brushes: Brushes
	private readonly walls: Walls
	/** Quanto è buio adesso, da 0 a 1. */
	private dark: number
	private readonly frustum = new THREE.Frustum()
	private readonly ships = new Map<number, ShipView>()
	private readonly barrels = new Map<number, THREE.Mesh>()
	private readonly sinking: Sinking[] = []
	private readonly ring: THREE.Mesh
	private readonly rangeRing: THREE.LineSegments
	/** Attorno alla nave appena tornata in mare, finché nessuno può colpirla. */
	private readonly shelterRing: THREE.Mesh
	private readonly routeDashes: THREE.InstancedMesh
	private readonly dangerZones = new THREE.Group()
	private readonly zoneMaterial = new THREE.MeshBasicMaterial({ color: 0xff4a2a, transparent: true, opacity: 0.16, depthWrite: false })
	/** Le zone di mare in cui si nasconde chi si sta cercando. */
	hideouts: Circle[] = []
	private readonly hideoutZones = new THREE.Group()
	private readonly hideoutEdge = new THREE.MeshBasicMaterial({ color: HIDEOUT_COLOR, transparent: true, opacity: 0.9, depthWrite: false })
	private readonly hideoutFill = new THREE.MeshBasicMaterial({ color: HIDEOUT_COLOR, transparent: true, opacity: 0.2, depthWrite: false })
	private readonly lairFill = new THREE.MeshBasicMaterial({ color: LAIR_COLOR, transparent: true, opacity: 0.2, depthWrite: false })
	private readonly lairEdge = new THREE.MeshBasicMaterial({ color: LAIR_COLOR, transparent: true, opacity: 0.5, depthWrite: false })
	private readonly safeMaterial = new THREE.MeshBasicMaterial({ color: 0xf8e6b8, transparent: true, opacity: 0.4 })
	private readonly safeRings = new Map<number, THREE.Mesh>()
	private readonly barrelGeometry: THREE.BufferGeometry
	private readonly matrix = new THREE.Matrix4()
	/** I proiettili dei mostri sono più grossi di una palla di cannone. */
	private readonly raycaster = new THREE.Raycaster()
	/** Solo quando si cerca un problema della scheda video. */
	readonly diagnosis: Diagnosis | null = null
	/** Cosa la grafica ha appena cominciato a disegnare, da rileggere se la scheda video cade. */
	private readonly trail: GraphicsTrail | null = null
	/** Il caricamento è finito. */
	private ready = false
	/** Durante il caricamento nasconde i materiali non ancora accesi. */
	private veil: (() => void) | null = null
	private mapBlend = 0
	private time = 0
	private shake = 0
	/** Ai colpi di fila ci si abitua: ognuno scuote meno di quello prima, altrimenti la visuale non starebbe mai ferma. */
	private numb = 0
	private width = 1
	private height = 1
	private pixelRatio = 1
	private readonly easing = new Easing()

	constructor(
		canvas: HTMLCanvasElement,
		private readonly game: Game,
		private quality: Quality,
		testing = false,
		/** Dopo due cadute di fila: niente bordi levigati e niente effetti sull'acqua. */
		bare = false,
	) {
		this.renderer = new THREE.WebGLRenderer({
			canvas,
			antialias: !bare && quality.smoothing > 0,
			powerPreference: bare ? 'default' : 'high-performance',
		})
		this.renderer.shadowMap.type = THREE.PCFShadowMap
		this.scene.background = new THREE.Color(0x0a3550)

		this.scene.add(new THREE.HemisphereLight(0xdcecff, 0x8a7a68, 1.6))
		this.sun.shadow.mapSize.set(1536, 1536)
		this.sun.shadow.bias = -0.0008
		this.sun.shadow.normalBias = 0.12
		const s = this.sun.shadow.camera
		s.left = s.bottom = -SHADOW_SPAN
		s.right = s.top = SHADOW_SPAN
		s.near = 1
		s.far = 320
		this.scene.add(this.sun, this.sun.target)

		this.atmosphere = new Atmosphere(game.vision, this.outlines, game.shores.length)
		this.clouds = new Clouds(this.atmosphere)
		this.shipMaterials = createShipMaterials(this.atmosphere)
		this.water = new Water(this.atmosphere)
		this.water.beyond.renderOrder = SEA_ORDER + 0.5
		this.islandMaterials = createIslandMaterials(this.atmosphere)
		this.brushes = { atmosphere: this.atmosphere, water: this.water, materials: this.islandMaterials, lamps: this.lamps, particles: this.particles }
		this.walls = new Walls(this.islandMaterials, this.lamps, (a, b) => [a, b].every(n => game.world.seas[n - 1]?.open))
		this.dark = this.darkOutside
		this.scene.updateMatrixWorld = force => settle(this.scene, force)
		this.scene.add(this.water.beyond, this.walls.group, this.wakes.mesh, this.hullWater.mesh, this.splashes.mesh, ...this.particles.meshes, this.tapMarks.mesh, this.bolts.mesh, this.acid.mesh)

		this.balls = new THREE.InstancedMesh(
			new THREE.SphereGeometry(0.27, 14, 10),
			// Ghisa ruvida e opaca: la luce la schiarisce appena.
			new THREE.MeshPhongMaterial({ shininess: 8, specular: 0x20242a, flatShading: true }),
			MAX_BALLS,
		)
		this.balls.castShadow = true
		for (let i = 0; i < MAX_BALLS; i++) this.balls.setColorAt(i, SHOTS.ball)
		this.dashes = new THREE.InstancedMesh(
			new THREE.BoxGeometry(0.5, 0.12, 0.5),
			this.dashMaterial,
			MAX_DASHES,
		)
		this.blindDashes = new THREE.InstancedMesh(
			this.dashes.geometry,
			patched(new THREE.MeshBasicMaterial({ color: BLIND_COURSE, transparent: true, depthTest: false }), this.atmosphere.unknown),
			MAX_DASHES,
		)
		this.blindDashes.renderOrder = 3
		this.blindDashes.instanceMatrix = this.dashes.instanceMatrix
		this.routeDashes = new THREE.InstancedMesh(
			new THREE.BoxGeometry(1, 0.12, 1),
			new THREE.MeshBasicMaterial({ color: 0xffffff }),
			MAX_ROUTE_DASHES,
		)
		this.routeDashes.setColorAt(0, SAFE_ROUTE)
		this.dangerZones.visible = false
		this.scene.add(this.dangerZones)
		this.scene.add(this.hideoutZones, this.lairZones, this.night.mesh, this.lights.haze, this.clouds.mesh)
		for (const m of [this.balls, this.dashes, this.blindDashes, this.routeDashes]) {
			m.frustumCulled = false
			m.count = 0
			this.scene.add(m)
		}

		this.ring = new THREE.Mesh(
			new THREE.RingGeometry(0.93, 1, 4, 1, Math.PI / 4),
			new THREE.MeshBasicMaterial({ color: 0xffc94a, side: THREE.DoubleSide, transparent: true }),
		)
		this.ring.rotation.x = -Math.PI / 2
		this.ring.renderOrder = 2
		this.ring.visible = false
		// Due spicchi ai lati della nave: da prua e da poppa non si spara.
		const arcs = [1, -1].flatMap(side => {
			const rim = Array.from({ length: 25 }, (_, i) => {
				const a = side * (Math.PI / 4 + (i / 24) * (Math.PI / 2))
				return new THREE.Vector3(Math.sin(a), 0, Math.cos(a))
			})
			const outline = [rim[0].clone().multiplyScalar(0.3), ...rim, rim[24].clone().multiplyScalar(0.3)]
			return outline.slice(1).flatMap((p, i) => [outline[i], p])
		})
		this.rangeRing = new THREE.LineSegments(
			new THREE.BufferGeometry().setFromPoints(arcs),
			new THREE.LineBasicMaterial({ color: 0xfff3cf, transparent: true, opacity: 0.45 }),
		)
		this.rangeRing.visible = false
		this.shelterRing = new THREE.Mesh(
			new THREE.RingGeometry(0.86, 1, 48),
			new THREE.MeshBasicMaterial({ color: 0x9fe8ff, side: THREE.DoubleSide, transparent: true, opacity: 0.75 }),
		)
		this.shelterRing.rotation.x = -Math.PI / 2
		this.shelterRing.renderOrder = 2
		this.shelterRing.visible = false
		this.scene.add(this.ring, this.rangeRing, this.shelterRing)

		this.barrelGeometry = barrelGeometry()
		this.layOut()
		this.setQuality(quality)
		if (bare) for (const mesh of [this.wakes.mesh, this.hullWater.mesh, this.splashes.mesh, ...this.particles.meshes]) mesh.layers.disableAll()
		if (testing) this.diagnosis = new Diagnosis(this.renderer, this.scene, this.testScenes())
		else this.trail = new GraphicsTrail(this.renderer, () => this.situation(bare))
		this.resize()
		const player = game.player
		if (player) Object.assign(this.focus, { x: player.x, z: player.z })
	}

	/** Una riga per il diario: cosa c'è adesso sullo schermo. */
	private situation(bare: boolean) {
		const { world, player } = this.game
		const { mapBlend, pixelRatio, clouds, ships, balls } = this
		return [
			bare ? 'grafica minima' : this.renderer.shadowMap.enabled ? 'effetti ricchi' : 'effetti ridotti',
			`dettagli ${this.quality.detail}`,
			clouds.enabled ? 'nebbia' : 'senza nebbia',
			mapBlend > 0.5 ? 'mappa' : 'gioco',
			`livello ${player?.level ?? '-'}`,
			`mari ${world.seas.length}`,
			`navi ${ships.size}`,
			`palle ${balls.count}`,
			`risoluzione ${pixelRatio.toFixed(2)}`,
			`geometria semplificata di ${this.easing.step}`,
			`buio ${this.dark.toFixed(1)}`,
		].join(', ')
	}

	/** Le situazioni della prova guidata: succedono in una copia della partita che non si salva. */
	private testScenes(): TestScene[] {
		const { game } = this
		const smoke = () => {
			const at = game.player ?? this.focus
			for (let i = 0; i < 20; i++) {
				this.particles.muzzle(at.x + i * 0.3 - 3, 1.5, at.z, 1, 0)
				this.particles.impact(at.x + 6, 1.5, at.z + i * 0.3 - 3, -1, 0)
			}
		}
		const hurt = (share: number) => () => {
			for (const ship of game.world.ships) ship.hp = Math.max(1, statsFor(ship).maxHp * share)
		}
		const near = () => {
			const { player } = game
			const others = game.world.ships.filter(s => s !== player && s.category !== 'tower')
			const kinds = [...new Set(others.map(s => s.category))]
			if (player) kinds.forEach((kind, i) => Object.assign(others.find(s => s.category === kind)!, { x: player.x + Math.sin(i) * 14, z: player.z + Math.cos(i) * 14 }))
		}
		return [
			{ name: 'cannonate, fumo e schegge', frames: 90, begin: smoke },
			{ name: 'una nave o un mostro di ogni tipo', frames: 90, begin: near },
			{ name: 'navi danneggiate', frames: 60, begin: hurt(0.5) },
			{ name: 'navi in fiamme', frames: 90, begin: hurt(0.2) },
			{ name: 'notte', frames: 60, begin: () => game.setHour(23) },
			{ name: 'nebbia', frames: 90, begin: () => this.setQuality({ ...this.quality, cubeFog: true }) },
			{ name: 'mappa', frames: 150, begin: () => (this.mapOpen = true) },
			{ name: 'ritorno al gioco', frames: 150, begin: () => (this.mapOpen = false) },
			{ name: 'effetti ridotti', frames: 60, begin: () => this.setQuality(LIGHT) },
		]
	}

	stopTrail() {
		this.trail?.dispose()
	}

	/** Le isole di tutti i mari, anche di quelli chiusi: nella nebbia se ne vede la sagoma. */
	private get outlines() {
		return this.game.shores.flatMap(shore => shore.islands.map(({ center, radius }) => ({ ...center, r: radius })))
	}

	/** Quanto è buio nel mare che si guarda. */
	private get darkOutside() {
		return darkness(skyTime(this.game.world.time, seaIn(this.game.world, this.game.player ?? this.focus)))
	}

	/** Mette al loro posto i mari nuovi, che poi si costruiscono un po' per volta: per primo quello del giocatore. */
	private layOut() {
		const { shores, world, player } = this.game
		const here = player && seaIn(world, player).number
		for (const shore of shores.slice(this.seas.length)) {
			const sea = new SeaView(shore, this.brushes)
			sea.water.mesh.renderOrder = SEA_ORDER
			this.seas.push(sea)
			this.scene.add(sea.group)
			this.walls.surround(shore.sea.number)
			const work = sea.raise()
			if (shore.sea.number === here) this.building.unshift(work)
			else this.building.push(work)
		}
	}

	/**
	 * Tutto ciò che serve per il primo fotogramma, un pezzo per volta: a ogni passo dice cosa sta facendo e
	 * quanto ne è fatto. Gli shader si accendono uno alla volta, così la scheda video non riceve tutto insieme.
	 */
	*prepare(bare = false): Generator<{ what: string; share: number }> {
		const { player, world } = this.game
		const here = this.seas[player ? seaIn(world, player).number - 1 : 0]
		const first = this.building[0]
		while (!first.next().done) yield { what: 'Alzo le isole dal mare', share: here.built * 0.35 }
		this.building.shift()
		// Tutti subito: scolpirne uno a gioco avviato lo fermerebbe per un attimo.
		for (const [i, kind] of BEASTS.entries()) {
			beastGeometry(kind)
			prepareSkin(kind)
			yield { what: 'Sveglio i mostri', share: 0.35 + ((i + 1) / BEASTS.length) * 0.15 }
		}
		let made = 0
		for (const ship of world.ships) {
			this.ships.set(ship.id, this.makeShip(ship))
			yield { what: 'Varo le navi', share: 0.5 + (++made / world.ships.length) * 0.15 }
		}
		if (!this.diagnosis) {
			yield* this.lightUp()
			if (!bare) yield* this.warmUp()
		}
		this.ready = true
	}

	/** Tenuti da parte: uno shader si butta quando nessun materiale lo usa più, e andrebbe rifatto. */
	private readonly warm: THREE.Material[] = []

	/**
	 * Prepara gli shader di ciò che ancora non si vede: mostri, danni, fumo, notte. Fatti al primo incontro
	 * fermerebbero il gioco. Uno per volta, come in `lightUp`, dietro la schermata di caricamento.
	 */
	private *warmUp() {
		const { player } = this.game
		const at = new THREE.Vector3(this.focus.x, 0, this.focus.z)
		const kind = BEASTS[0]
		const rig = new BeastRig(kind)
		const hide = createBeastMaterials(this.atmosphere, kind, 0, rig)
		const hull = player && this.geometryOf(player)
		const skinned = [
			...(hull ? this.shipMaterials.map(skin => ({ geometry: hull, skin })) : []),
			{ geometry: beastGeometry(kind), skin: hide },
		]
		const jobs: (() => void)[] = []
		const show = (geometry: THREE.BufferGeometry, material: THREE.Material, shadow?: THREE.Material) =>
			jobs.push(() => {
				this.warm.push(material)
				const mesh = new THREE.Mesh(geometry, material)
				mesh.position.copy(at)
				mesh.frustumCulled = false
				mesh.receiveShadow = true
				mesh.castShadow = !!shadow
				if (shadow) mesh.customDepthMaterial = shadow
				this.scene.add(mesh)
				this.renderer.render(this.scene, this.camera)
				this.scene.remove(mesh)
			})
		for (const { geometry, skin } of skinned) {
			show(geometry, skin.solid, skin.shadow)
			show(geometry, skin.veiled())
			show(geometry, skin.hollow)
		}
		show(beastGeometry(kind), hide.sunken)
		// Gli aloni di mostri e incendi nascono solo quando servono.
		for (const through of [false, true]) {
			const { mesh, material } = glowMesh(0xffffff, 1, through)
			show(mesh.geometry, material)
		}
		// Shader uguali, ma pelle e forma sono di ognuno: caricarle sulla scheda video richiede tempo.
		for (const other of BEASTS.slice(1)) show(beastGeometry(other), createBeastMaterials(this.atmosphere, other, 0, new BeastRig(other)).solid)
		// I barili usano l'ombra di serie di Three.js: gliela prepara un barile vero.
		jobs.push(() => {
			const barrel = new THREE.Mesh(this.barrelGeometry, this.material)
			barrel.position.copy(at)
			barrel.castShadow = true
			this.scene.add(barrel)
			this.renderer.render(this.scene, this.camera)
			this.scene.remove(barrel)
		})
		jobs.push(() => {
			this.lights.begin()
			this.lights.add({ ...at, floor: 0, reach: 1, color: new THREE.Color(0), power: 1 })
			this.lights.render(this.renderer, this.camera)
			this.lights.begin()
		})
		const seen = new Set<string>()
		this.scene.traverse(o => {
			const { material, geometry } = o as THREE.Mesh
			if (!material) return
			// Lo stesso materiale ha uno shader diverso secondo ciò che la forma porta con sé.
			const key = [(material as THREE.Material).uuid, (o as THREE.InstancedMesh).isInstancedMesh, ...Object.keys(geometry?.attributes ?? {}).sort()].join()
			if (seen.has(key)) return
			seen.add(key)
			jobs.push(() => {
				const many = (o as THREE.InstancedMesh).isInstancedMesh ? (o as THREE.InstancedMesh) : null
				this.renderer.compile(o, this.camera, this.scene)
				if (!many?.castShadow) return
				// L'ombra si prepara solo disegnandola: ne basta uno, grande zero.
				const { count, frustumCulled, visible } = many
				const first = new THREE.Matrix4()
				many.getMatrixAt(0, first)
				many.setMatrixAt(0, new THREE.Matrix4().makeScale(0, 0, 0))
				many.instanceMatrix.needsUpdate = true
				Object.assign(many, { count: 1, frustumCulled: false, visible: true })
				this.renderer.render(this.scene, this.camera)
				many.setMatrixAt(0, first)
				many.instanceMatrix.needsUpdate = true
				Object.assign(many, { count, frustumCulled, visible })
			})
		})
		for (const [i, job] of jobs.entries()) {
			job()
			yield { what: 'Preparo mostri e battaglie', share: 0.9 + ((i + 1) / jobs.length) * 0.1 }
		}
	}

	/** Disegna fotogrammi con un materiale in più alla volta, finché si vede tutto. */
	private *lightUp() {
		const on = new Set<string>()
		const off = new Set<THREE.Object3D>()
		const names = () => {
			const seen = new Set<string>()
			this.scene.traverseVisible(o => {
				const name = nameOf(o)
				if (name) seen.add(name)
			})
			return seen
		}
		// Subito prima di disegnare: così resta spento anche ciò che è nato in questo fotogramma.
		this.veil = () =>
			this.scene.traverse(o => {
				const name = nameOf(o)
				if (!name || on.has(name) || !o.layers.mask) return
				o.layers.mask = 0
				off.add(o)
			})
		for (;;) {
			const { tilesLeft } = this
			this.render(0)
			const all = names()
			const next = [...all].find(name => !on.has(name))
			if (!next && this.tilesLeft === 0) break
			// Senza più materiali nuovi restano solo i riquadri di isola inquadrati.
			if (!next && tilesLeft === this.tilesLeft) break
			if (next) {
				this.trail?.announce(next)
				on.add(next)
				for (const o of off)
					if (nameOf(o) === next) {
						o.layers.mask = 1
						off.delete(o)
					}
			}
			yield { what: 'Accendo luci, acqua e colori', share: 0.65 + (on.size / (all.size + this.tilesLeft + 1)) * 0.25 }
		}
		this.veil = null
		for (const o of off) o.layers.mask = 1
	}

	/** Riquadri di isola inquadrati e non ancora costruiti da vicino. */
	private get tilesLeft() {
		return this.seas.reduce((sum, sea) => sum + sea.islands.reduce((n, island) => n + island.waiting, 0), 0)
	}

	/** Millisecondi di calcoli per fotogramma, in media, senza contare le costruzioni. */
	private busy = BUSY

	/** Quanto si può costruire in questo fotogramma: tutto il tempo che il resto lascia libero, e poco se non ne lascia. */
	private get spare() {
		const least = this.tilesLeft > 0 && this.mapBlend < 0.5 ? BUILDING.seen : BUILDING.least
		return Math.max(least, Math.min(BUILDING.most, BUSY - this.busy))
	}

	/** I mari lontani si costruiscono dopo i pezzi di isola vicini, se avanza tempo. */
	private build(until: number) {
		const began = performance.now()
		// Prima le navi: chi arriva si deve vedere presto, quindi avanzano sempre di almeno un passo.
		for (const [look, work] of this.drafts) {
			do if (work.next().done) this.drafts.delete(look)
			while (this.drafts.has(look) && performance.now() < until)
			if (performance.now() >= until) break
		}
		while (this.building.length && performance.now() < until) if (this.building[0].next().done) this.building.shift()
		building.spent += performance.now() - began
	}

	/** Cambia la grafica. Costa un attimo solo se si accendono o spengono le ombre: gli shader del mondo vanno rifatti. */
	setQuality(quality: Quality) {
		const { shadow } = this.sun
		const { detail, shadows, sea, lampShadows, smoothing, cubeFog, richEffects } = quality
		this.quality = quality
		this.shade = shadows === 1 ? 0.25 : detail === 2 ? 0 : 0.15
		this.clouds.enabled = cubeFog
		this.particles.setRich(richEffects)
		this.lights.casting = lampShadows
		this.water.setLevel(sea)
		this.wakes.swell = Surf.spraying = sea > 0

		const size = shadows === 1 ? 1024 : [1536, 2048, 3072][smoothing]
		// Più è leggera, meno punti ha: la sfumatura si misura in punti, quindi si stringe.
		shadow.radius = [0.5, 1.8, 2.6][smoothing] * (shadows === 1 ? 0.6 : 1)
		if (shadow.mapSize.x !== size) {
			shadow.mapSize.setScalar(size)
			// La mappa vecchia ha la misura sbagliata: three la rifà da sé.
			shadow.map?.dispose()
			shadow.map = null
		}
		const on = shadows > 0
		// Senza le ombre vere, sotto ai piedi ne resta una leggera: nessuno sembra volare.
		footShade.visible = !on
		if (this.renderer.shadowMap.enabled !== on || this.sun.castShadow !== on) {
			this.renderer.shadowMap.enabled = this.sun.castShadow = on
			this.scene.traverse(o => {
				if (o instanceof THREE.Mesh) o.material.needsUpdate = true
			})
		}
		this.pixelRatio = this.mostRatio
		this.resize()
	}

	/** Quanto sono semplici le ombre con la visuale normale, in metri. */
	private shade = 0

	/** La grafica in uso. */
	get graphics() {
		return this.quality
	}

	private get mostRatio() {
		return this.quality.sharp ? 2 : 1.25
	}

	resize() {
		this.width = window.innerWidth
		this.height = window.innerHeight
		// Su uno schermo molto grande si disegnano meno punti, e il browser li ingrandisce.
		this.pixelRatio = Math.min(this.pixelRatio, window.devicePixelRatio * (this.quality.smoothing === 2 ? 1.5 : 1), this.mostRatio, Math.max(0.75, Math.sqrt((MOST_PIXELS * (this.quality.smoothing === 2 ? 2 : 1)) / (this.width * this.height))))
		this.renderer.setPixelRatio(this.pixelRatio)
		this.renderer.setSize(this.width, this.height, false)
	}

	// --- Visuale ---

	/** Lo zoom misura il lato corto dello schermo: girando il telefono le navi restano grandi uguali. */
	private get stretch() {
		return Math.max(1, this.height / this.width)
	}

	/** Altezza visibile in uso, tra gioco e mappa. */
	private get span() {
		return mix(this.viewHeight * this.stretch, Math.min(this.whole, this.mapHeight), ease(this.mapBlend))
	}

	/** Altezza da cui si vede tutto il mondo. */
	private get whole() {
		const { width, depth } = this.game.world.bounds
		return Math.max(depth, (width * this.height) / this.width) * 1.04
	}

	/** Ingrandimento degli oggetti piccoli, che sulla mappa sarebbero puntini. */
	private onMap(share: number) {
		return mix(1, this.mapHeight * share, ease(this.mapBlend))
	}

	/** Navi, mostri e torri sulla mappa. */
	private get shipScale() {
		return Math.min(LARGEST_ON_MAP, this.onMap(1 / 180))
	}

	/** Quanto è lunga una nave sullo schermo, in pixel. */
	lengthOf(ship: Ship) {
		return (shipLength(ship.level) * this.shipScale * this.height) / this.span
	}

	toggleMap() {
		this.mapOpen = !this.mapOpen
		this.pull = 1
		if (!this.mapOpen) return
		// Chi l'ha chiusa avvicinandola non la ritrova al limite.
		this.mapHeight = Math.max(this.mapHeight, MIN_MAP * 1.8)
		this.recenter()
	}

	/** Torna sulla nave del giocatore. */
	center() {
		this.watchedId = null
		this.recenter()
	}

	/** La nave è già altrove: ci va anche la visuale, senza attraversare il mare. */
	leap() {
		const { player } = this.game
		if (player) Object.assign(this.focus, { x: player.x, z: player.z })
		this.mapOpen = false
		this.center()
	}

	watch(id: number) {
		this.watchedId = id
		this.following = true
		this.mapOpen = false
	}

	private recenter() {
		this.following = true
		const { player } = this.game
		if (player) Object.assign(this.mapFocus, { x: player.x, z: player.z })
	}

	/** Dal gioco alla mappa, restando sul punto che si stava guardando. */
	private climb() {
		this.pull = 1
		this.mapOpen = true
		this.mapHeight = MIN_MAP * 1.2
		Object.assign(this.mapFocus, { x: this.focus.x, z: this.focus.z })
	}

	private dive() {
		const { player } = this.game
		const { x, z } = this.mapCentre
		this.pull = 1
		this.mapOpen = false
		this.watchedId = null
		this.following = !!player && Math.hypot(player.x - x, player.z - z) < MAX_VIEW * 0.5
		if (!this.following) Object.assign(this.focus, { x, z })
		this.idle = 0
		this.viewHeight = MAX_VIEW
	}

	/** Il porto amico toccato mentre si sceglie una rotta: va bene anche vicino al molo o al suo nome. */
	stopAt(px: number, py: number, reach = 52): number | null {
		const near = this.game.world.ports
			.filter(p => this.game.vision.knows(p.dock))
			.map(p => ({ id: p.id, at: this.toScreen(p.dock) }))
			.map(({ id, at }) => ({ id, d: Math.hypot(at.x - px, at.y - py) }))
			.sort((a, b) => a.d - b.d)[0]
		return near && near.d < reach ? near.id : this.portAt(px, py)
	}

	/** La mappa è abbastanza vicina da leggere i nomi dei porti. */
	get mapClose() {
		return this.mapHeight < 520 * this.stretch
	}

	get mapProgress() {
		return this.mapBlend
	}

	/** Un pannello sta accanto alla mappa anche senza una rotta da modificare. */
	beside = false
	/** Di quanti pixel il pannello scosta la vista: cambia a poco a poco, così aprirlo o chiuderlo non dà scatti. */
	private readonly shift = { x: 0, y: 0 }

	/** Guarda un punto del gioco da vicino, lasciando la nave dov'è. */
	gaze({ x, z }: Point) {
		this.following = false
		Object.assign(this.focus, { x, z })
	}

	/** Una telecamera guidata: guarda un punto dall'altezza che vuole, anche da vicino sul mare. */
	film({ x, z }: Point, height: number, angle: Angle | null = null) {
		this.gaze({ x, z })
		this.idle = 0
		this.angle = angle
		this.viewHeight = angle ? height : Math.max(CLOSEST, Math.min(MAX_VIEW, height))
	}

	/** Uno stacco: la luce è subito quella dell'ora che è. */
	cut() {
		this.dark = this.darkOutside
	}

	/** Il paese di un porto, per inquadrare chi ci lavora. Manca finché l'isola non è costruita. */
	settlement(portId: number) {
		for (const sea of this.seas) {
			const found = sea.settlement(portId)
			if (found) return found
		}
	}

	/** Porta la mappa su un punto, abbastanza vicina da riconoscerlo, o da vedere `height` metri di mare. */
	lookAt({ x, z }: Point, height = Math.min(this.mapHeight, 480)) {
		Object.assign(this.mapFocus, { x, z })
		this.mapHeight = height
	}

	/** Pixel per metro di mare. */
	get scale() {
		return this.height / this.span
	}

	/** Parte dello schermo a sinistra coperta da un pannello mentre si sceglie una rotta. */
	private get covered() {
		return (this.editing || this.beside) && !isUpright() ? Math.min(410, this.width * 0.5) : 0
	}

	/** Lo stesso pannello, in verticale, copre invece la parte bassa. */
	private get coveredBelow() {
		return (this.editing || this.beside) && isUpright() ? this.height * EDITOR_SHARE : 0
	}

	/** Porta la mappa a inquadrare tutti i punti, lasciando spazio ai pannelli. */
	showRoute(points: Point[]) {
		const xs = points.map(p => p.x)
		const zs = points.map(p => p.z)
		const [left, right] = [Math.min(...xs), Math.max(...xs)]
		const [top, bottom] = [Math.min(...zs), Math.max(...zs)]
		Object.assign(this.mapFocus, { x: (left + right) / 2, z: (top + bottom) / 2 })
		const [tall, wide] = isUpright() ? [1 - EDITOR_SHARE, 1] : [1, 0.48]
		const fit = Math.max(((bottom - top) * 1.5) / tall, ((right - left) * 1.5 * this.height) / (this.width * wide))
		this.mapHeight = Math.max(MIN_MAP, Math.min(this.whole, fit))
	}

	/** `at` è il punto dello schermo che deve restare fermo: il puntatore, o il centro tra le due dita. */
	zoomBy(factor: number, at?: { x: number; y: number }) {
		if (this.mapOpen) {
			// Un gesto lento arriva a piccoli passi: oltre il limite si sommano.
			const wanted = this.mapHeight * (this.mapHeight <= MIN_MAP ? this.pull : 1) * factor
			this.pull = this.editing ? 1 : Math.min(1, wanted / MIN_MAP)
			// Avvicinando ancora la mappa si entra nel gioco, nel punto che si stava guardando.
			if (this.pull < 1 / PULL) this.dive()
			else this.mapHeight = Math.max(MIN_MAP, Math.min(this.whole, wanted))
			return
		}
		// Allontanando ancora, oltre il limite, si apre la mappa.
		const wanted = this.viewHeight * (this.viewHeight >= MAX_VIEW ? this.pull : 1) * factor
		this.pull = Math.max(1, wanted / MAX_VIEW)
		if (this.pull > PULL) return this.climb()
		const close = wanted < MIN_VIEW && (this.viewHeight < MIN_VIEW || !!this.landAt(at?.x ?? this.width / 2, at?.y ?? this.height / 2))
		// Per guardare un'isola da vicino si lascia la nave.
		if (close) this.following = false
		const held = !this.following && at && this.seaAt(at.x, at.y)
		this.viewHeight = Math.max(close ? CLOSEST : MIN_VIEW, Math.min(MAX_VIEW, wanted))
		if (!held) return
		this.placeCamera(0)
		const now = this.seaAt(at.x, at.y)
		if (now) this.lookFrom(held, now)
	}

	/** Quanto conta allargare le dita: più la mappa è lontana più avvicina, così basta sempre un gesto per uscirne. */
	get pinchGain() {
		if (!this.mapOpen || this.editing) return 1
		return Math.max(1, Math.log((Math.min(this.whole, this.mapHeight) * PULL) / MIN_MAP) / Math.log(FULL_PINCH))
	}

	panBetween(from: { x: number; y: number }, to: { x: number; y: number }) {
		const a = this.seaAt(from.x, from.y)
		const b = this.seaAt(to.x, to.y)
		if (!a || !b) return
		if (!this.mapOpen) this.following = false
		this.lookFrom(a, b)
	}

	/** Sposta la vista di quanto `a` dista da `b`, senza uscire dal mondo. */
	private lookFrom(a: Point, b: Point) {
		const { x, z, width, depth } = this.game.world.bounds
		const focus = this.mapOpen ? Object.assign(this.mapFocus, this.mapCentre) : this.focus
		focus.x = Math.max(x, Math.min(x + width, focus.x + a.x - b.x))
		focus.z = Math.max(z, Math.min(z + depth, focus.z + a.z - b.z))
		this.placeCamera(0)
	}

	private aim(px: number, py: number) {
		this.raycaster.setFromCamera(
			new THREE.Vector2((px / this.width) * 2 - 1, 1 - (py / this.height) * 2),
			this.camera,
		)
	}

	seaAt(px: number, py: number): Point | null {
		this.aim(px, py)
		const hit = this.raycaster.ray.intersectPlane(new THREE.Plane(new THREE.Vector3(0, 1, 0), 0), new THREE.Vector3())
		return hit && { x: hit.x, z: hit.z }
	}

	/** Il punto dell'isola sotto il dito, se è già stata esplorata. */
	private landAt(px: number, py: number) {
		this.aim(px, py)
		const hit = this.raycaster.intersectObjects(this.seas.flatMap(sea => sea.islands.flatMap(i => i.targets)), false)[0]
		return hit && this.game.vision.knows(hit.point) ? hit : null
	}

	/** Toccando un'isola si sceglie il suo porto più vicino al dito. */
	portAt(px: number, py: number): number | null {
		const hit = this.landAt(px, py)
		if (!hit) return null
		const away = (p: Point) => Math.hypot(p.x - hit.point.x, p.z - hit.point.z)
		// I porti di un mare ancora chiuso non ci sono.
		const [first, ...others] = this.game.world.ports.filter(p => p.islandId === hit.object.userData.islandId)
		return first ? others.reduce((a, b) => (away(b.dock) < away(a.dock) ? b : a), first).id : null
	}

	/** Segna il punto toccato: schizzi sull'acqua, zolle del colore del terreno sulle isole. */
	markTap(px: number, py: number) {
		const land = this.landAt(px, py)
		const sea = this.seaAt(px, py)
		const at = land?.point ?? (sea && new THREE.Vector3(sea.x, 0, sea.z))
		// Sullo schermo è grande sempre uguale, da vicino e da lontano.
		if (!at) return
		const colors = land && (land.object as THREE.Mesh).geometry.getAttribute('color')
		const ground = colors && land.face ? new THREE.Color().fromBufferAttribute(colors, land.face.a) : null
		this.tapMarks.add(at, this.span / 46, ground)
		if (this.mapBlend < 0.5) this.particles.drops(at.x, at.y, at.z, ground?.getHex())
	}

	toScreen(p: Point, y = 0) {
		const v = new THREE.Vector3(p.x, y, p.z).project(this.camera)
		return { x: ((v.x + 1) / 2) * this.width, y: ((1 - v.y) / 2) * this.height }
	}

	/** La nave più vicina al dito, nemica o mercantile proprio, con un margine comodo per il touch. */
	shipAt(px: number, py: number): Ship | null {
		const unit = this.height / this.span
		let best: Ship | null = null
		let bestDistance = Infinity
		for (const ship of this.game.world.ships) {
			if (ship.id === this.game.world.playerId || !this.game.sees(ship)) continue
			const at = this.toScreen(ship, this.mapBlend > 0.5 ? 0 : 2.5)
			const d = Math.hypot(at.x - px, at.y - py)
			if (d < Math.max(30, shipLength(ship.level) * 0.62 * unit) && d < bestDistance) {
				best = ship
				bestDistance = d
			}
		}
		return best
	}

	/** Più la mappa è lontana, più il mondo sta in mezzo allo schermo invece di lasciare mezza vista al vuoto. */
	private keepWorldInView() {
		const { x, z, width, depth } = this.game.world.bounds
		const half = Math.min(this.whole, this.mapHeight) / 2
		const inside = mix(INSIDE, 1, Math.max(0, (half * 2 - MIN_MAP) / (this.whole - MIN_MAP)))
		const within = (v: number, from: number, long: number, reach: number) => {
			const slack = Math.max(0, long / 2 - reach * inside)
			return Math.max(from + long / 2 - slack, Math.min(from + long / 2 + slack, v))
		}
		this.mapCentre.x = within(this.mapFocus.x, x, width, (half * this.width) / this.height)
		this.mapCentre.z = within(this.mapFocus.z, z, depth, half)
	}

	private placeCamera(dt: number) {
		const target = this.mapOpen ? 1 : 0
		const change = dt / 0.55
		this.mapBlend += Math.max(-change, Math.min(change, target - this.mapBlend))
		const t = ease(this.mapBlend)
		const watched = this.game.ship(this.watchedId)
		if (!watched) this.watchedId = null
		const subject = watched ?? this.game.player
		this.idle = this.dragging ? 0 : this.idle + dt
		// Chi guarda un'isola da vicino ci resta finché vuole.
		if (this.autoCenter && this.idle > AUTO_CENTER_AFTER && this.viewHeight >= MIN_VIEW) this.following = true
		// Tornando alla nave si torna anche alla distanza giusta per guidarla.
		if (this.following && this.viewHeight < MIN_VIEW) this.viewHeight = Math.min(MIN_VIEW, this.viewHeight + (MIN_VIEW * 1.05 - this.viewHeight) * (1 - Math.exp(-dt * 5)))
		if (this.following && subject) {
			const k = 1 - Math.exp(-dt * 5)
			// In combattimento si inquadra anche il bersaglio, che altrimenti finirebbe fuori dallo schermo.
			const foe = watched ? undefined : this.game.ship(subject.targetId)
			const share = foe && Math.hypot(foe.x - subject.x, foe.z - subject.z) < this.viewHeight ? 0.4 : 0
			const x = mix(subject.x, foe?.x ?? subject.x, share)
			const z = mix(subject.z, foe?.z ?? subject.z, share)
			this.focus.x += (x - this.focus.x) * k
			this.focus.z += (z - this.focus.z) * k
		}
		if (this.mapOpen) {
			if (this.covered || this.coveredBelow) Object.assign(this.mapCentre, this.mapFocus)
			else this.keepWorldInView()
		}
		const pitch = mix(this.angle?.pitch ?? ISO_PITCH, TOP_PITCH, t)
		const yaw = mix(this.angle?.yaw ?? ISO_YAW, 0, t)
		const lift = this.angle?.lift ?? 0
		// Onde e non salti a caso: a ogni fotogramma un posto diverso si vedrebbe come uno scatto.
		const jolt = this.shake * (1 - t) * 0.5
		const settle = 1 - Math.exp(-dt * 8)
		this.shift.x += (this.covered / 2 - this.shift.x) * settle
		this.shift.y += (this.coveredBelow / 2 - this.shift.y) * settle
		const aside = (this.shift.x / this.height) * this.span
		const cx = mix(this.focus.x, this.mapCentre.x - aside, t) + Math.sin(this.time * 33) * jolt
		const below = (this.shift.y / this.height) * this.span
		const cz = mix(this.focus.z, this.mapCentre.z + below, t) + Math.sin(this.time * 41 + 1) * jolt
		const flat = Math.cos(pitch) * 200
		this.camera.position.set(cx + Math.sin(yaw) * flat, lift + Math.sin(pitch) * 200, cz + Math.cos(yaw) * flat)
		this.camera.lookAt(cx, lift, cz)
		const half = this.span / 2
		const wide = (half * this.width) / this.height
		Object.assign(this.camera, { left: -wide, right: wide, top: half, bottom: -half })
		this.camera.updateProjectionMatrix()
		this.camera.updateMatrixWorld()

		// L'ombra segue la visuale a passi interi, così non trema.
		// Da vicino la stessa ombra copre meno terra, ed è più nitida.
		const { shadow } = this.sun
		// Da più in basso si vede più lontano, e l'ombra deve arrivarci.
		const deep = this.angle ? (this.viewHeight * Math.sin(ISO_PITCH)) / Math.sin(pitch) : this.viewHeight
		const reach = deep < 13 ? SHADOW_SPAN / 3 : deep < MIN_VIEW ? SHADOW_SPAN / 1.75 : SHADOW_SPAN
		if (shadow.camera.right !== reach) {
			Object.assign(shadow.camera, { left: -reach, right: reach, top: reach, bottom: -reach })
			shadow.camera.updateProjectionMatrix()
			shadow.normalBias = 0.03 + (0.09 * reach) / SHADOW_SPAN
		}
		// Un'ombra più nitida mostra più particolari.
		lod.shade = (this.shade * reach) / SHADOW_SPAN
		const step = (reach * 2) / shadow.mapSize.x
		const sx = Math.round(cx / step) * step
		const sz = Math.round(cz / step) * step
		this.sun.position.set(sx + SUN.x, SUN.y, sz + SUN.z)
		this.sun.target.position.set(sx, 0, sz)
		// Di notte il sole non c'è: le ombre le fanno le lampade.
		this.sunny = (1 - t) * (1 - this.dark)
		this.sun.shadow.intensity = this.sunny
	}

	// --- Fotogramma ---

	render(dt: number) {
		this.time += dt
		// Chi guarda altrove non sente i colpi sulla nave.
		this.shake = Math.max(0, this.shake - dt * (this.following ? 2.4 : 12))
		this.numb = Math.max(0, this.numb - dt / 3)
		this.placeCamera(dt)
		this.water.time.value = this.time
		const began = performance.now()
		building.spent = 0
		this.atmosphere.update(dt)
		this.clouds.update(this.camera, this.span)
		meter.mark('visuale e nebbia')
		this.syncIslands(dt)
		this.water.far.value = ease(this.mapBlend)
		this.hullWater.begin(this.time)
		this.camera.getWorldDirection(this.facing)
		this.bolts.clear()
		this.acid.begin(this.time)
		this.splashes.update(this.time)
		meter.mark('mare')
		this.syncShips(dt)
		meter.mark('navi e mostri')
		this.syncBarrels()
		this.bolts.flush()
		this.syncShots()
		this.syncLairs(dt)
		this.syncMarkers()
		this.updateSinking(dt)
		this.hullWater.end()
		this.wakes.update(this.time, 1 - ease(this.mapBlend))
		this.particles.update(dt)
		this.tapMarks.update(dt, this.facing)
		meter.mark('colpi, scie e fumo')
		this.shine()
		meter.mark('luci')
		this.diagnosis?.before()
		this.veil?.()
		// Durante il caricamento sempre, così gli shader delle ombre sono pronti anche se si comincia di notte.
		const moving = this.sunny > 0.01 && (this.quality.shadows === 2 || ++this.shadowTurn % 2 === 0)
		this.renderer.shadowMap.autoUpdate = moving || !this.ready || !this.sun.shadow.map
		this.renderer.render(this.scene, this.camera)
		this.renderer.shadowMap.autoUpdate = true
		meter.mark('disegno')
		this.busy += (performance.now() - began - building.spent - this.busy) * 0.05
		this.diagnosis?.after()
		this.trail?.after(dt)
		this.ease(dt)
	}

	/** Le ombre semplici si rifanno un fotogramma sì e uno no: non si nota, e costano la metà. */
	private shadowTurn = 0

	/** Di notte ogni lampada rischiara ciò che ha vicino. */
	private shine() {
		const { lights } = this
		// Sulla mappa le case sono troppo piccole: le luci si spengono piano.
		const power = this.lamps.opacity * (1 - ease(this.mapBlend))
		lights.haze.visible = false
		if (power < 0.01 && !this.lit) return
		this.lit = power >= 0.01
		lights.begin()
		if (this.lit) {
			const reach = this.span * 1.6
			for (const sea of this.seas) sea.shine(lights, this.frustum, power, this.time, this.focus, reach)
			this.walls.shine(lights, power, this.time, this.focus, reach)
			for (const { group, lights: panes, glow, fading } of this.ships.values()) {
				if (!group.visible) continue
				if (panes) {
					panes.updateWorldMatrix(true, false)
					lights.addSources(sourcesOf(panes.geometry), panes.matrixWorld, 0.1, power * fading.share * 0.8, this.time)
				}
				if (glow) {
					const { position: { x, y, z }, scale } = glow.mesh
					lights.add({ x, y, z, floor: 0, reach: scale.x * 1.5, color: glow.material.color, power: Math.min(1, glow.material.opacity * 1.3) })
				}
			}
		}
		lights.render(this.renderer, this.camera)
	}

	/** I covi si vedono dove il mare è esplorato: pieni sulla mappa, solo il bordo da vicino. */
	private syncLairs(dt: number) {
		// Sulla mappa la notte è più leggera, per leggerla bene.
		this.dark += (this.darkOutside - this.dark) * (1 - Math.exp(-dt * DUSK))
		this.night.update(this.dark * (1 - 0.6 * ease(this.mapBlend)))
		this.lamps.opacity = this.dark
		this.lamps.visible = this.lamps.opacity > 0.01
		this.game.world.lairs.forEach((lair, i) => {
			const zone = this.lairZones.children[i] ?? this.addLairZone(lair)
			zone.visible = this.game.vision.knows(lair)
			zone.children[0].visible = this.mapBlend > 0.3
			if (zone.visible && lair.shipId !== null && this.inSight(lair) && Math.random() < dt * 5) {
				const angle = Math.random() * Math.PI * 2
				const far = Math.sqrt(Math.random()) * lair.r
				this.particles.bubbles(lair.x + Math.sin(angle) * far, lair.z + Math.cos(angle) * far)
			}
		})
	}

	private addLairZone({ x, z, r }: Lair) {
		const zone = new THREE.Group()
		zone.add(new THREE.Mesh(new THREE.CircleGeometry(r, 48), this.lairFill), new THREE.Mesh(new THREE.RingGeometry(r - 0.6, r, 48), this.lairEdge))
		zone.rotation.x = -Math.PI / 2
		zone.position.set(x, 0.14, z)
		this.lairZones.add(zone)
		return zone
	}

	/** Prepara i riquadri di isola inquadrati, uno per fotogramma, e fa muovere chi ci abita. */
	private syncIslands(dt: number) {
		const { camera } = this
		lod.grain = (this.height * this.pixelRatio) / this.span
		// Dal centro all'angolo dell'inquadratura, misurato sul mare che si vede di sbieco.
		const sight = (this.span / 2) * Math.hypot(this.width / this.height, 1 / Math.sin(this.angle?.pitch ?? ISO_PITCH))
		this.frustum.setFromProjectionMatrix(new THREE.Matrix4().multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse))
		// Mentre si carica si disegna tutto, così la scheda video ha già visto ogni cosa quando si comincia.
		if (this.ready) gaze.at(this.frustum, this.sunny > 0.01)
		else gaze.everywhere()
		const detailed = this.mapBlend < 0.5
		const knows = (p: Point) => this.game.vision.knows(p)
		const until = performance.now() + this.spare
		for (const sea of this.seas) sea.update(dt, this.time, this.focus, detailed, this.lamps.opacity, this.game.world.time, this.frustum, until, !!this.veil, sight, this.game.world.ships, knows)
		this.build(until)
		meter.mark('mari lontani')
		this.walls.update(dt, detailed, Math.max(1, Math.min(4, this.span / 420)), knows, at => this.particles.bubbles(at.x, at.z))
	}

	/** Se il telefono fatica, semplifica un po' la geometria. La nitidezza resta sempre piena. */
	private ease(dt: number) {
		if (this.steady) this.easing.reset()
		else if (this.ready) this.easing.feel(dt)
		const { centre, edge } = STEPS[this.easing.step]
		lod.slack = SLACK[this.quality.detail] * centre
		lod.edge = edge / centre
	}

	private geometryOf(ship: Ship) {
		if (ship.category === 'tower') return towerGeometry(ship.owner)
		return isBeast(ship.category) ? beastGeometry(ship.category) : shipGeometry(ship)
	}

	private makeShip(ship: Ship): ShipView {
		const rig = isBeast(ship.category) ? new BeastRig(ship.category) : null
		const hide = rig && isBeast(ship.category) ? createBeastMaterials(this.atmosphere, ship.category, ship.id * 1.7, rig) : null
		const skin = hide ?? this.shipMaterials[0]
		const mesh = graded(new THREE.Mesh(this.geometryOf(ship), ship.category === 'tower' ? this.islandMaterials.tower : skin.solid))
		mesh.customDepthMaterial = ship.category === 'tower' ? this.islandMaterials.shadow : skin.shadow
		mesh.castShadow = mesh.receiveShadow = true
		const group = new THREE.Group()
		group.add(mesh)
		group.rotation.order = 'YXZ'
		this.scene.add(group)
		const arms = isBeast(ship.category) ? reachOf(ship.category, mesh.geometry) : null
		const sunken = hide && graded(new THREE.Mesh(mesh.geometry, hide.sunken))
		if (sunken) {
			sunken.renderOrder = SUNKEN_ORDER
			// I tentacoli arrivano ben oltre la sagoma a riposo, e la forma la decide lo shader: la misura si dà a mano.
			Object.assign(mesh, { boundingSphere: arms })
			Object.assign(sunken, { boundingSphere: arms })
			group.add(sunken)
		}
		const light = isBeast(ship.category) && GLOWS[ship.category]
		const glow = light ? glowMesh(light, GLOW_REACH, ship.category === 'jelly') : null
		if (glow) this.scene.add(glow.mesh)
		const lure = glow && isBeast(ship.category) && LURE[ship.category]
		const lureLight = lure ? glow.material.clone() : null
		if (lure && lureLight) {
			lureLight.depthTest = false
			// Un secondo alone, girato verso chi guarda, attorno alla lanterna.
			const lamp = new THREE.Mesh(glow.mesh.geometry, lureLight)
			lamp.position.set(...lure)
			lamp.scale.setScalar(4)
			lamp.renderOrder = GLOW_ORDER
			lamp.onBeforeRender = (_, __, camera) => void lamp.quaternion.copy(group.quaternion).invert().multiply(camera.quaternion).multiply(FACING)
			group.add(lamp)
		}
		const lights = !isBeast(ship.category) && ship.category !== 'tower' ? new THREE.Mesh(shipLights(ship), this.lamps) : null
		if (lights) {
			lights.renderOrder = GLOW_ORDER
			group.add(lights)
		}
		return { group, mesh, lights, level: ship.level, category: ship.category, kick: 0, kickSpeed: 0, phase: ship.id * 1.7, spray: 0, heel: 0, trim: 0, lean: 0, heading: ship.heading, glow, lure: lureLight, stroke: ship.id * 1.7, hide, rig, sunken, reach: arms?.radius ?? 0, fading: new Fading(mesh, skin), wear: 0 }
	}

	/** Quando si può preparare il prossimo modello di chi non si vede. */
	private nextModel = 0
	/** Le navi in cantiere: i modelli mai visti si costruiscono un pezzo per volta. */
	private readonly drafts = new Map<string, Generator>()

	/** Il modello di una nave è pronto? Se no lo si mette in cantiere. Durante il caricamento si costruisce subito. */
	private afloat(ship: Ship) {
		if (!this.ready || ship.category === 'tower' || isBeast(ship.category) || shipBuilt(ship)) return true
		const look = `${ship.faction ?? ship.owner} ${ship.category} ${ship.level}`
		if (!this.drafts.has(look)) this.drafts.set(look, draftShip(ship))
		return false
	}

	private syncShips(dt: number) {
		const alive = new Set<number>()
		for (const ship of this.game.world.ships) {
			alive.add(ship.id)
			let view = this.ships.get(ship.id)
			// Un modello nuovo costa vari fotogrammi: chi è ancora nella nebbia aspetta il suo turno.
			if (!view && !this.game.sees(ship)) {
				if (this.time < this.nextModel) continue
				this.nextModel = this.time + MODEL_EVERY
			}
			if (!view) {
				if (!this.afloat(ship)) continue
				this.ships.set(ship.id, (view = this.makeShip(ship)))
			}
			view.group.visible = this.game.sees(ship) || (ship.category === 'tower' && this.game.vision.knows(ship))
			if (this.absent.has(ship.id)) view.group.visible = false
			if (view.glow) view.glow.mesh.visible = view.group.visible
			if (!view.group.visible) continue
			if (ship.category === 'tower') {
				view.group.position.set(ship.x, 0, ship.z)
				view.group.rotation.y = this.game.world.ports.find(i => i.id === ship.guards)?.dockHeading ?? 0
				view.group.scale.setScalar(this.shipScale)
				view.mesh.castShadow = gaze.shades(view.mesh, FLAGS)
				continue
			}
			// Finché il modello nuovo non è pronto la nave tiene quello vecchio.
			const changed = view.level !== ship.level || view.category !== ship.category
			if (changed && this.afloat(ship)) {
				view.level = ship.level
				view.category = ship.category
				view.mesh.geometry = this.geometryOf(ship)
				if (view.lights) view.lights.geometry = shipLights(ship)
			}
			if (!isBeast(ship.category)) this.weather(view, wearOf(ship.hp, statsFor(ship).maxHp))
			this.fade(ship, view, dt)
			view.kickSpeed += (-view.kick * 60 - view.kickSpeed * 5) * dt
			view.kick += view.kickSpeed * dt
			if (isBeast(ship.category)) {
				this.syncBeast(ship, ship.category, view, dt)
				continue
			}
			const turning = dt > 0 ? Math.sin(ship.heading - view.heading) / dt : 0
			view.heading = ship.heading
			const settle = 1 - Math.exp(-dt * 2.5)
			view.heel += (Math.max(-0.11, Math.min(0.11, turning * ship.speed * 0.022)) - view.heel) * settle
			view.trim += (Math.min(1, ship.speed / 9) * 0.045 - view.trim) * settle
			const swell = this.time * 1.3 + view.phase
			view.group.position.set(ship.x, Math.sin(swell) * 0.13, ship.z)
			view.group.rotation.set(
				Math.sin(swell * 0.8) * 0.035 - view.trim,
				ship.heading,
				Math.sin(swell * 0.9 + 1) * 0.045 + view.kick + view.heel,
			)
			view.group.scale.setScalar(this.shipScale)
			view.mesh.castShadow &&= gaze.shades(view.mesh, FLAGS)
			if (!this.inSight(ship)) continue
			this.addHullWater(ship, view.fading.share)
			this.leaveWake(ship, view, dt)
			this.smoulder(ship, view, dt)
		}
		for (const [id, view] of this.ships)
			if (!alive.has(id)) {
				this.scene.remove(view.group)
				if (view.glow) this.scene.remove(view.glow.mesh)
				view.fading.dispose()
				view.rig?.dispose()
				view.hide?.solid.dispose()
				view.hide?.hollow.dispose()
				view.hide?.shadow.dispose()
				view.hide?.sunken.dispose()
				this.ships.delete(id)
			}
	}

	/** Cambia l'aspetto di una nave con la vita che le resta. Riparata, torna come nuova. */
	private weather(view: ShipView, wear: number) {
		if (view.wear === wear) return
		view.wear = wear
		view.fading.wear(this.shipMaterials[wear])
		view.mesh.customDepthMaterial = this.shipMaterials[wear].shadow
		// L'incendio rischiara il mare attorno.
		if (wear === 2) {
			view.glow = glowMesh(0xff7a2a, 1, false)
			this.scene.add(view.glow.mesh)
		} else if (view.glow) {
			this.scene.remove(view.glow.mesh)
			view.glow = null
		}
	}

	/** Fumo di una nave danneggiata, fiamme di una messa molto male. */
	private smoulder(ship: Ship, view: ShipView, dt: number) {
		const { wear, glow, group } = view
		if (!wear) return
		const length = shipLength(ship.level) * this.shipScale
		if (glow) {
			// A filo d'acqua: più in alto taglierebbe il fianco con una riga dritta.
			glow.mesh.position.set(ship.x, 0.1, ship.z)
			glow.mesh.scale.setScalar(length * 0.95)
			glow.material.opacity = this.dark * (0.5 + Math.sin(this.time * 9 + view.phase) * 0.06 + Math.sin(this.time * 23) * 0.04) * (1 - ease(this.mapBlend)) * view.fading.share
		}
		if (view.fading.share < 0.4 || this.mapBlend > 0.5) return
		const size = Math.max(0.6, Math.min(1.25, length / 14))
		const beam = shipBeam(ship.category as ShipCategory, ship.level)
		// I focolai stanno sempre negli stessi punti della nave.
		const spots = wear === 2 ? BLAZES : BLAZES.slice(0, 1)
		const drift = ship.speed * 0.9
		for (const [along, across] of spots) {
			const burns = wear === 2 && Math.random() < dt * 17
			const smokes = Math.random() < dt * (wear === 2 ? 3.4 : 2)
			if (!burns && !smokes) continue
			const at = new THREE.Vector3(across * beam, deckHeight(ship.level) + (along < -0.16 ? castleHeight(ship.level) : 0) + 0.1, along * shipLength(ship.level))
			group.updateMatrixWorld()
			view.mesh.localToWorld(at)
			if (burns) this.particles.flames(at.x, at.y, at.z, size, Math.sin(ship.heading) * drift, Math.cos(ship.heading) * drift)
			if (smokes) this.particles.smoulder(at.x, at.y + (wear === 2 ? 1.1 : 0.2) * size, at.z, size, wear === 2)
		}
	}

	/** Chi si allontana nella nebbia sfuma a poco a poco, chi combatte con noi non sparisce mai del tutto. */
	private fade(ship: Ship, { fading, lights }: ShipView, dt: number) {
		const clear = ship.owner === 'player' ? 1 : Math.max(FIGHTING_SHARE, this.game.vision.clarity(ship))
		const share = ship.owner === 'player' ? 1 : fading.share + (clear - fading.share) * (1 - Math.exp(-dt * 5))
		fading.set(share)
		if (lights) lights.visible = share > 0.6
	}

	/** Quanto si vede una nave, per sfumare anche la sua scritta. */
	shareOf(id: number) {
		const view = this.ships.get(id)
		return view && view.mesh.material !== this.islandMaterials.tower ? view.fading.share : 1
	}

	/** Ogni mostro si muove a modo suo: chi nuota di traverso, chi pulsa, chi ondeggia. */
	private syncBeast(ship: Ship, kind: BeastId, view: ShipView, dt: number) {
		const { group } = view
		const t = this.time + view.phase
		const size = beastScale(ship.level) * this.shipScale
		// Le bracciate si sommano un po' alla volta: più è veloce più sono fitte, senza mai saltare.
		view.stroke += dt * (1.4 + ship.speed * 0.45)
		const turning = dt > 0 ? Math.sin(ship.heading - view.heading) / dt : 0
		view.heading = ship.heading
		view.heel += (Math.max(-0.5, Math.min(0.5, turning * 0.9)) - view.heel) * (1 - Math.exp(-dt * 2))
		if (view.hide && view.sunken) {
			view.hide.uniforms.uStroke.value = view.stroke
			view.hide.uniforms.uBend.value = view.heel
			view.hide.sunken.opacity = view.fading.share * (1 - ease(this.mapBlend))
			view.sunken.visible = view.hide.sunken.opacity > 0.02
			view.sunken.geometry = view.mesh.geometry
		}
		const phase = ship.assault?.phase
		const sway = phase === 'charge' ? 0 : Math.sin(t * 0.7) * 0.05
		// Chi morde scuote la testa con la preda in bocca, chi carica abbassa il muso.
		view.lean += ((phase === 'charge' ? 0.07 : phase === 'aim' ? -0.09 : 0) - view.lean) * (1 - Math.exp(-dt * 7))
		const shake = phase === 'hold' ? Math.sin(this.time * 26) * 0.08 : 0
		// Lo slancio del colpo: si tira indietro, si butta sulla nave e affonda un poco nell'acqua.
		const { thrust, roll } = view.rig ?? { thrust: 0, roll: 0 }
		const lunge = thrust * (kind === 'jelly' ? 0.1 : 0.45) * size
		group.position.set(ship.x + Math.sin(ship.heading) * lunge, Math.sin(t * 1.1) * 0.35 - Math.max(0, thrust) * 0.12 * size, ship.z + Math.cos(ship.heading) * lunge)
		group.rotation.set(Math.sin(t * 0.8) * 0.04 + view.lean + view.kick + thrust * 0.1, ship.heading + sway + shake, Math.sin(t * 0.9 + 1) * 0.05 + shake - roll * 0.1)
		const pulse = (kind === 'jelly' ? Math.sin(t * 2.4) * 0.07 : 0) + thrust * 0.03
		group.scale.set(size * (1 + pulse), size * (1 - pulse), size * (1 + pulse))
		const target = this.game.ship(ship.targetId)
		const prey = target && !isBeast(target.category) && target.category !== 'tower' ? { ship: target, deck: deckHeight(target.level) * this.shipScale, top: shipHeight(target.level) * this.shipScale, beam: shipBeam(target.category, target.level) * this.shipScale, length: shipLength(target.level) * this.shipScale, castle: castleHeight(target.level) * this.shipScale } : null
		// Chi attacca può arrivare più lontano del solito: finché combatte si disegna sempre.
		view.mesh.frustumCulled = !ship.assault
		if (view.sunken) view.sunken.frustumCulled = !ship.assault
		view.mesh.castShadow &&= !!ship.assault || gaze.shades(view.mesh)
		const { x, y, z } = group.position
		view.rig?.update(dt, t, ship, prey, group, gaze.meets(x, y, z, view.reach * size * 1.1))
		if (prey && view.rig?.tips.length) this.discharge(ship, prey.ship, view.rig.tips)
		if (this.mapBlend < 0.5)
			for (const { at, power } of view.rig?.splashes ?? []) {
				this.splashes.add(at.x, at.z, power)
				this.particles.crash(at.x, at.z, power)
			}
		const brew = view.rig?.brewing(ship) ?? 0
		if (brew > 0 && this.mapBlend < 0.5) {
			// Prima ribolle piccola, poi si gonfia e trema finché non parte.
			const wide = ballSize(ship.level) * (0.12 + 0.88 * brew ** 1.5) * (1 + 0.06 * Math.sin(this.time * 37) * brew)
			const at = view.rig!.mouth(group, new THREE.Vector3())
			this.acid.add(-ship.id, at.x, at.y, at.z, wide, null)
			if (brew < 0.92) this.particles.gather(at.x, at.y, at.z, wide)
		}
		if (phase === 'charge' && this.inSight(ship)) {
			const reach = 5 * size
			for (const k of [-1, 1]) this.particles.spray(ship.x + Math.sin(ship.heading) * reach + Math.cos(ship.heading) * k, ship.z + Math.cos(ship.heading) * reach - Math.sin(ship.heading) * k, Math.cos(ship.heading) * k * 1.6, -Math.sin(ship.heading) * k * 1.6)
		}
		if (view.lure && view.glow) view.lure.opacity = Math.min(1, view.glow.material.opacity * 2.4)
		if (view.glow) {
			view.glow.mesh.position.set(ship.x, 0.5, ship.z)
			view.glow.mesh.scale.setScalar(GLOW_REACH * size)
		}
		if (view.glow) view.glow.material.opacity = this.dark * (0.42 + Math.sin(t * 3) * 0.07) * (1 - ease(this.mapBlend)) * view.fading.share
		if (this.inSight(ship)) this.leaveWake(ship, view, 0, kind === 'jelly' || kind === 'octopus' || kind === 'kraken' ? 0.45 : 1)
	}

	/** Le punte dei tentacoli scaricano sulla nave e tra di loro. */
	private discharge(beast: Ship, ship: Ship, tips: THREE.Vector3[]) {
		const { age } = beast.assault!
		const { first, apart } = TEMPO.shock
		// Prima solo qualche scintilla, poi una scarica per ogni colpo.
		const since = age - first
		const beat = since < 0 ? 0.25 : 1 - 0.7 * ((since / apart) % 1)
		const [sin, cos] = [Math.sin(ship.heading), Math.cos(ship.heading)]
		const goal = new THREE.Vector3()
		const heart = new THREE.Vector3()
		tips.forEach((tip, i) => {
			// La corrente nasce nella campana e corre fino alle punte.
			if (Math.random() < beat * 0.6) {
				const [dx, dz] = [tip.x - beast.x, tip.z - beast.z]
				const rim = (3.4 * beastScale(beast.level) * this.shipScale) / (Math.hypot(dx, dz) || 1)
				this.bolts.add(heart.set(beast.x + dx * rim, 1.4 * beastScale(beast.level) * this.shipScale, beast.z + dz * rim), tip, this.facing, beat * 0.8)
			}
			if (Math.random() < beat) {
				const at = (Math.random() - 0.5) * shipLength(ship.level) * 0.7
				goal.set(ship.x + sin * at, deckHeight(ship.level) + Math.random() * (since < 0 ? 0.5 : shipHeight(ship.level) * 0.5), ship.z + cos * at)
				this.bolts.add(tip, goal, this.facing, beat)
				if (since >= 0 && Math.random() < 0.12) this.particles.zap(goal.x, goal.y, goal.z)
			}
			if (Math.random() < beat * 0.5) this.bolts.add(tip, tips[(i + 1) % tips.length], this.facing, beat * 0.7)
		})
	}

	/** Ingombro sull'acqua: un mostro è tondo, una nave è lunga. */
	private hullOf(ship: Ship) {
		if (isBeast(ship.category)) {
			const { radius } = statsFor(ship)
			return { length: radius * 1.5, beam: radius * 0.5 }
		}
		return { length: shipLength(ship.level), beam: shipBeam(ship.category as ShipCategory, ship.level) }
	}

	/** Vero se il punto è inquadrato, con un margine per la scia. */
	private inSight(p: Point) {
		const reach = this.span * Math.max(1, this.width / this.height) * 0.5 + 25
		return this.mapBlend < 1 && Math.hypot(p.x - this.focus.x, p.z - this.focus.z) < reach * 1.3
	}

	private addHullWater(ship: Ship, share: number) {
		this.hullWater.add({
			x: ship.x,
			z: ship.z,
			heading: ship.heading,
			...this.hullOf(ship),
			speed: ship.speed / 8,
			phase: (ship.id * 1.7) % 20,
			fade: share * (1 - ease(this.mapBlend)),
		})
	}

	/** Segna la scia sul mare e alza gli spruzzi di prua. */
	private leaveWake(ship: Ship, view: ShipView, dt: number, share = 1) {
		const { length, beam } = this.hullOf(ship)
		this.wakes.follow(ship.id, ship.x, ship.z, ship.heading, Math.max(0, ship.speed) * share, length, beam, this.time, view.fading.share)
		view.spray -= dt * ship.speed
		if (view.spray > 0 || ship.speed < 3.6) return
		// Quando la prua cade nell'onda ne alza di più.
		const plunge = Math.max(0, Math.sin((this.time * 1.3 + view.phase) * 0.8 + 0.6))
		view.spray = 0.75 - plunge * 0.4
		const force = Math.min(1.8, (ship.speed / 8) * (0.6 + beam * 0.18) * (0.6 + plunge))
		const sin = Math.sin(ship.heading)
		const cos = Math.cos(ship.heading)
		for (const side of [-1, 1])
			this.particles.spray(
				ship.x + sin * length * 0.42 + cos * side * beam * 0.5,
				ship.z + cos * length * 0.42 - sin * side * beam * 0.5,
				cos * side,
				-sin * side,
				force,
			)
	}

	private syncBarrels() {
		const alive = new Set<number>()
		for (const barrel of this.game.world.barrels) {
			alive.add(barrel.id)
			let mesh = this.barrels.get(barrel.id)
			if (!mesh) {
				mesh = new THREE.Mesh(this.barrelGeometry, this.material)
				mesh.castShadow = true
				this.scene.add(mesh)
				this.barrels.set(barrel.id, mesh)
			}
			// Negli ultimi secondi il barile va lentamente a fondo.
			const sink = Math.max(0, 1 - barrel.life / 8) * 1.8
			mesh.position.set(barrel.x, Math.sin(this.time * 2 + barrel.id) * 0.18 - sink, barrel.z)
			mesh.rotation.set(Math.sin(this.time * 1.4 + barrel.id) * 0.2, barrel.id, 0)
			mesh.scale.setScalar(Math.min(LARGEST_ON_MAP * 2, this.onMap(1 / 150)))
			this.hullWater.add({
				x: barrel.x,
				z: barrel.z,
				heading: 0,
				length: 1.2,
				beam: 0.6,
				speed: 0,
				phase: barrel.id % 20,
				fade: (1 - sink / 1.8) * (1 - ease(this.mapBlend)),
			})
		}
		for (const [id, mesh] of this.barrels)
			if (!alive.has(id)) {
				this.scene.remove(mesh)
				this.barrels.delete(id)
			}
	}

	private syncShots() {
		let n = 0
		for (const shot of this.game.world.shots) {
			if (shot.delay > 0 || n >= MAX_BALLS) continue
			const t = Math.min(1, shot.time / shot.flight)
			const from = this.muzzles.get(shot) ?? { ...shot.start, y: 1.4 }
			const x = mix(from.x, shot.end.x, t)
			const y = from.y * (1 - t) + Math.sin(t * Math.PI) * (shot.look === 'venom' ? shot.flight * 0.7 : 1.5 + shot.flight * 3.2) + 0.4 * t
			const z = mix(from.z, shot.end.z, t)
			this.matrix.makeTranslation(x, y, z)
			if (shot.look === 'venom') {
				const beast = this.game.ship(shot.fromId)
				if (this.mapBlend < 0.5) this.acid.add(shot.id, x, y, z, ballSize(beast?.level ?? 8), this.particles)
				continue
			}
			if (this.mapBlend < 0.5) this.particles.trail(x, y, z)
			this.balls.setMatrixAt(n++, this.matrix)
		}
		this.acid.end()
		this.balls.count = n
		this.balls.instanceColor!.needsUpdate = true
		this.balls.instanceMatrix.needsUpdate = true
	}

	private syncMarkers() {
		const player = this.game.player
		const selected = this.game.ship(this.selectedId)
		this.ring.visible = !!selected
		if (selected) {
			const r = shipLength(selected.level) * (0.78 + Math.sin(this.time * 5) * 0.03) * Math.max(this.shipScale, this.onMap(1 / 420))
			this.ring.position.set(selected.x, 0.25, selected.z)
			this.ring.scale.setScalar(r)
			this.ring.rotation.z = selected.heading
			const engaged = player?.targetId === selected.id
			;(this.ring.material as THREE.MeshBasicMaterial).color.setHex(selected.owner === 'player' ? 0x8be0a0 : engaged ? 0xff5a3c : 0xffc94a)
		}
		const { shelter } = this.game
		// Negli ultimi secondi lampeggia: la protezione sta per finire.
		this.shelterRing.visible = !!player && shelter > 0 && (shelter > 8 || this.time % 0.5 < 0.32)
		if (player && this.shelterRing.visible) {
			this.shelterRing.position.set(player.x, 0.24, player.z)
			this.shelterRing.scale.setScalar(shipLength(player.level) * (0.85 + Math.sin(this.time * 3) * 0.04) * Math.max(this.shipScale, this.onMap(1 / 420)))
		}
		this.rangeRing.visible = selected?.owner === 'enemy' && !!player
		if (player) {
			this.rangeRing.position.set(player.x, 0.2, player.z)
			this.rangeRing.scale.setScalar(statsFor(player).range)
			this.rangeRing.rotation.y = player.heading
		}

		for (const port of this.game.world.ports)
			// Un porto nemico senza più difensori mostra fin dove bisogna arrivare per prenderlo.
			this.safeRing(port).visible = port.owner === 'player' || (this.game.isPrize(port) && this.game.vision.knows(port.dock))

		this.syncHideouts()
		this.syncRoutes()

		// La rotta è una fila di trattini che scorre verso la meta.
		let n = 0
		const prey = player?.chasing ? this.game.ship(player.targetId) : undefined
		// Durante l'attacco la linea porta al nemico, e sparisce quando è a tiro.
		const inRange = !!player && !!prey && Math.hypot(player.x - prey.x, player.z - prey.z) <= statsFor(player).range
		this.dashMaterial.color.setHex(prey ? ATTACK_COURSE : COURSE)
		if (player && player.path.length && !inRange) {
			const gap = mix(1.9, this.mapHeight / 54, ease(this.mapBlend))
			const size = this.onMap(1 / 84)
			let at: Point = player
			let offset = gap - ((this.time * 2.5) % gap)
			// Chi va ad attraccare vede la rotta fino al posto accanto al molo, non solo fin dove comincia la manovra.
			const port = this.game.world.ports.find(p => p.id === player.dockPort)
			for (const next of port ? [...player.path, berthAt(this.game.world.islands, port, player)] : player.path) {
				const length = Math.hypot(next.x - at.x, next.z - at.z)
				for (; offset < length && n < MAX_DASHES - 5; offset += gap) {
					const t = offset / length
					this.matrix.makeScale(size, 1, size)
					this.matrix.setPosition(mix(at.x, next.x, t), 0.15, mix(at.z, next.z, t))
					this.dashes.setMatrixAt(n++, this.matrix)
				}
				offset -= length
				at = next
			}
			if (!prey) for (const [dx, dz] of [[0, 0], [1, 1], [-1, -1], [1, -1], [-1, 1]]) {
				this.matrix.makeScale(size, 1, size)
				this.matrix.setPosition(at.x + dx * 0.5 * size, 0.2, at.z + dz * 0.5 * size)
				this.dashes.setMatrixAt(n++, this.matrix)
			}
		}
		this.dashes.count = this.blindDashes.count = n
		this.dashes.instanceMatrix.needsUpdate = true
	}

	private syncHideouts() {
		const { children } = this.hideoutZones
		while (children.length < this.hideouts.length) {
			const zone = new THREE.Group()
			const edge = (inner: number) => new THREE.Mesh(new THREE.RingGeometry(inner, 1, 96), this.hideoutEdge)
			// Il bordo spesso serve solo sulla mappa, dove il cerchio è piccolo.
			zone.add(new THREE.Mesh(new THREE.CircleGeometry(1, 96), this.hideoutFill), edge(0.99), edge(0.96))
			zone.rotation.x = -Math.PI / 2
			// Sopra la nebbia, che altrimenti la coprirebbe.
			for (const part of zone.children) part.renderOrder = 3
			this.hideoutZones.add(zone)
		}
		for (const [i, zone] of children.entries()) {
			const area = this.hideouts[i]
			zone.visible = !!area
			if (!area) continue
			zone.position.set(area.x, 0.2, area.z)
			zone.scale.set(area.r, area.r, 1)
			zone.children[1].visible = this.mapBlend <= 0.5
			zone.children[2].visible = this.mapBlend > 0.5
		}
	}

	private safeRing({ id, dock, safeRadius }: Port) {
		const known = this.safeRings.get(id)
		if (known) return known
		const ring = new THREE.Mesh(new THREE.RingGeometry(safeRadius - 0.5, safeRadius, 96), this.safeMaterial)
		ring.rotation.x = -Math.PI / 2
		ring.position.set(dock.x, 0.2, dock.z)
		this.scene.add(ring)
		this.safeRings.set(id, ring)
		return ring
	}

	/** Le zone dove girano i nemici: crescono con i mari aperti. */
	private layDangers() {
		for (const { x, z, r } of this.game.fleet.dangers.slice(this.dangerZones.children.length)) {
			const zone = new THREE.Mesh(new THREE.CircleGeometry(r, 40), this.zoneMaterial)
			zone.rotation.x = -Math.PI / 2
			zone.position.set(x, 0.15, z)
			this.dangerZones.add(zone)
		}
	}

	/** Le rotte dei mercantili: verdi dove è sicuro, arancioni dove si rischia. Nel gioco sono più sottili che sulla mappa. */
	private syncRoutes() {
		const map = this.mapBlend > 0.4
		this.dangerZones.visible = !!this.editing && map
		this.layDangers()
		for (const zone of this.dangerZones.children) zone.visible = this.game.vision.knows({ x: zone.position.x, z: zone.position.z })
		const size = map ? this.mapHeight / 130 : 0.26
		const gap = map ? size * 2.4 : 1.7
		let n = 0
		for (const route of this.game.world.routes) {
			if (route.stops.length < 2 || (this.editing && this.editing !== route)) continue
			const { legs } = this.game.fleet.plan(route)
			let at = legs[legs.length - 1].at(-1)!
			// Con due tappe andata e ritorno coincidono.
			for (const leg of legs.length === 2 ? legs.slice(0, 1) : legs) {
				let offset = 0
				for (const next of leg) {
					const length = Math.hypot(next.x - at.x, next.z - at.z)
					for (; offset < length && n < MAX_ROUTE_DASHES; offset += gap) {
						const t = offset / length
						const p = { x: mix(at.x, next.x, t), z: mix(at.z, next.z, t) }
						if (!map && !this.inSight(p)) continue
						this.matrix.makeScale(size, 1, size)
						this.matrix.setPosition(p.x, map ? 0.3 : 0.1, p.z)
						this.routeDashes.setMatrixAt(n, this.matrix)
						this.routeDashes.setColorAt(n++, this.game.fleet.risky(p) ? RISKY_ROUTE : SAFE_ROUTE)
					}
					offset -= length
					at = next
				}
			}
		}
		// Chi è abbastanza esperto indovina la rotta del nemico che ha toccato.
		const spied = this.game.ship(this.selectedId)
		if (spied?.owner === 'enemy' && this.game.player && knowsHow(this.game.player, 'course')) {
			let at: Point = spied
			for (const next of spied.path) {
				const length = Math.hypot(next.x - at.x, next.z - at.z)
				for (let d = gap; d < length && n < MAX_ROUTE_DASHES; d += gap) {
					this.matrix.makeScale(size, 1, size)
					this.matrix.setPosition(mix(at.x, next.x, d / length), map ? 0.3 : 0.1, mix(at.z, next.z, d / length))
					this.routeDashes.setMatrixAt(n, this.matrix)
					this.routeDashes.setColorAt(n++, SPIED_COURSE)
				}
				at = next
			}
		}
		this.routeDashes.count = n
		this.routeDashes.instanceMatrix.needsUpdate = true
		this.routeDashes.instanceColor!.needsUpdate = true
	}

	private updateSinking(dt: number) {
		for (let i = this.sinking.length - 1; i >= 0; i--) {
			const s = this.sinking[i]
			s.age += dt
			s.group.position.y -= dt * (0.4 + s.age * 0.75)
			s.group.rotation.x = -Math.min(0.75, s.age * 0.2)
			s.group.rotation.z = Math.min(0.5, s.age * 0.13)
			if (Math.random() < dt * 14)
				this.particles.splash(
					s.group.position.x + (Math.random() - 0.5) * 6,
					s.group.position.z + (Math.random() - 0.5) * 6,
				)
			this.addHullWater(s.ship, Math.max(0, 1 - s.age / 4))
			if (s.age < 6) continue
			this.scene.remove(s.group)
			this.sinking.splice(i, 1)
		}
	}

	/** Scintille d'oro attorno alla nave del giocatore. */
	celebrate() {
		const { player } = this.game
		if (player) this.particles.celebrate(player.x, player.z, shipLength(player.level))
	}

	/** Da dove si sente un rumore rispetto a ciò che si guarda, null se è troppo lontano. */
	earshot = (at: { x: number; z: number }) => {
		const d = Math.hypot(at.x - this.focus.x, at.z - this.focus.z)
		if (d > EARSHOT) return null
		// La visuale è girata di 45 gradi: la destra dello schermo è verso +x e -z.
		const right = (at.x - this.focus.x - (at.z - this.focus.z)) * Math.SQRT1_2
		return { gain: (1 - d / EARSHOT) ** 1.5, pan: Math.max(-0.8, Math.min(0.8, right / 60)) }
	}

	handle(event: GameEvent) {
		if (event.type === 'fire') {
			const { start, end, look } = event.shot
			const length = Math.hypot(end.x - start.x, end.z - start.z) || 1
			const dx = (end.x - start.x) / length
			const dz = (end.z - start.z) / length
			const ship = this.game.ship(event.shipId)
			const view = this.ships.get(event.shipId)
			if (!ship || !view) return
			const side = dx * Math.cos(ship.heading) - dz * Math.sin(ship.heading) > 0 ? 1 : -1
			// La palla parte dalla bocca di un cannone vero, dovunque stia sul modello mentre la nave ondeggia.
			const from = new THREE.Vector3(start.x, 1.1, start.z)
			if (ship.category === 'tower') view.mesh.localToWorld(from.copy(towerMuzzle(Math.atan2(dx, dz) - view.group.rotation.y)))
			else if (isBeast(ship.category)) view.rig?.mouth(view.group, from)
			else {
				const gun = muzzleOf(ship, side, event.shot.along)
				view.group.updateMatrixWorld()
				view.mesh.localToWorld(from.set(gun.x, gun.y, gun.z))
			}
			this.muzzles.set(event.shot, from)
			if (look === 'ball') this.particles.muzzle(from.x, from.y, from.z, dx, dz, ship.category === 'tower' ? 1.1 : Math.min(1.2, 0.7 + ship.level * 0.05), shareOf(ship))
			else this.particles.gush(from.x, from.y, from.z, dx, dz)
			if (!isBeast(ship.category)) view.kickSpeed += side * 0.5 * shareOf(ship)
		}
		if (event.type === 'hit') {
			const { at, look } = event
			const force = FORCE[look] * (look === 'ball' ? shareOf(this.game.ship(event.fromId)) : 1)
			const view = this.ships.get(event.shipId)
			const ship = this.game.ship(event.shipId)
			if (look === 'ball') {
				const from = this.game.ship(event.fromId)
				if (ship && from && ship.category !== 'tower' && !isBeast(ship.category)) {
					// La palla entra dal fianco rivolto a chi ha sparato, e il legno salta da quella parte.
					const [sin, cos] = [Math.sin(ship.heading), Math.cos(ship.heading)]
					const side = (from.x - ship.x) * cos - (from.z - ship.z) * sin > 0 ? 1 : -1
					const along = Math.max(-0.4, Math.min(0.4, ((at.x - ship.x) * sin + (at.z - ship.z) * cos) / shipLength(ship.level))) * shipLength(ship.level)
					const beam = shipBeam(ship.category, ship.level) * 0.9 * side
					this.particles.impact(ship.x + sin * along + cos * beam, 0.4 + Math.random() * deckHeight(ship.level), ship.z + cos * along - sin * beam, cos * side, -sin * side, shareOf(from))
				} else this.particles.impact(at.x, 1.6, at.z, 0, 0, shareOf(from))
			}
			else if (look === 'venom') this.particles.corrode(at.x, 1.8, at.z)
			else if (look === 'shock') this.particles.zap(at.x, 2, at.z)
			else this.particles.slam(at.x, 1.3, at.z, force)
			// Un mostro spinge la nave dalla parte opposta, una palla la scuote e basta.
			const push = ship && look !== 'ball' ? Math.sign((at.x - ship.x) * Math.cos(ship.heading) - (at.z - ship.z) * Math.sin(ship.heading)) * (look === 'claw' ? -1 : 1) : Math.random() - 0.5
			if (view) view.kickSpeed += push * 1.6 * force
			const beast = look === 'ram' && this.ships.get(event.fromId)
			if (beast) beast.kickSpeed += 2.2
			if (event.shipId === this.game.world.playerId) this.jolt(0.35 * force)
		}
		if (event.type === 'emerge' || event.type === 'dive') this.particles.upheaval(event.at.x, event.at.z)
		if (event.type === 'splash') {
			this.particles.splash(event.at.x, event.at.z)
			this.splashes.add(event.at.x, event.at.z, 0.45)
		}
		if (event.type === 'sunk') {
			const view = this.ships.get(event.ship.id)
			if (!view) return
			this.ships.delete(event.ship.id)
			if (!isBeast(event.ship.category) && event.ship.category !== 'tower') this.weather(view, 2)
			if (view.glow) this.scene.remove(view.glow.mesh)
			this.sinking.push({ group: view.group, ship: { ...event.ship, speed: 0 }, age: 0 })
			const { x, z, heading, level, category } = event.ship
			if (isBeast(category)) this.particles.upheaval(x, z)
			else this.particles.wreck(x, z, Math.sin(heading), Math.cos(heading), shipLength(level))
			// Da lontano un affondamento non si sente.
			if (Math.hypot(x - this.focus.x, z - this.focus.z) < this.span) this.jolt(0.6)
		}
		if (event.type === 'conquered') {
			// Bandiera e tetti cambiano colore: il modello si ricostruisce.
			this.redraw(event.port)
		}
		if (event.type === 'lost') {
			this.redraw(this.game.world.ports.find(p => p.id === event.portId)!)
		}
		if (event.type === 'opened') {
			// Il mondo si allarga: spunta il mare successivo, e in quello aperto c'è già un porto amico.
			this.atmosphere.stretch(this.outlines, this.game.shores.length)
			this.layOut()
			for (const port of this.game.shores[event.sea - 1].ports) if (port.owner === 'player') this.redraw(port)
		}
		if (event.type === 'respawn') this.following = true
	}

	private jolt(power: number) {
		if (!this.following) return
		this.shake = Math.min(1.1, this.shake + power * (1 - this.numb))
		this.numb = Math.min(0.9, this.numb + power * 0.4)
	}

	private redraw({ sea, islandId }: Port) {
		this.seas[sea - 1].refresh(islandId)
	}
}

/** Quanto pesa un colpo solo nella sua bordata: con venti cannoni ognuno fa meno fumo, schegge e scossoni che con cinque. */
const shareOf = (ship: Ship | undefined) => (ship ? Math.min(1, 6 / statsFor(ship).cannons) : 1)

/** I focolai di una nave che brucia: quanto avanti sulla sua lunghezza, quanto di lato. Il primo fuma già quando è solo danneggiata. */
const BLAZES = [[0.06, 0.35], [-0.26, -0.2], [0.27, -0.25]]

/** Fin dove si sente un rumore. */
const EARSHOT = 130
/** La rotta sulle nuvole chiare deve essere scura. */
const BLIND_COURSE = 0x2b5f7a

function barrelGeometry() {
	const parts: THREE.BufferGeometry[] = []
	const colors = [0x9a5f34, 0x3a3c42, 0xa86a3b, 0x3a3c42, 0x9a5f34]
	const color = new THREE.Color()
	colors.forEach((hex, i) => {
		const bulge = 0.5 + (i === 2 ? 0.12 : i % 2 ? 0.08 : 0)
		const g = new THREE.BoxGeometry(bulge * 2, 0.34, bulge * 2).toNonIndexed()
		g.translate(0, (i - 1.6) * 0.34 + 0.1, 0)
		const n = g.getAttribute('position').count
		const data = new Float32Array(n * 3)
		for (let k = 0; k < n; k++) color.setHex(hex).toArray(data, k * 3)
		g.setAttribute('color', new THREE.BufferAttribute(data, 3))
		parts.push(g)
	})
	return merge(parts)
}
