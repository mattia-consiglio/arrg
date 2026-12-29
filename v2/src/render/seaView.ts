import { meter } from './meter'
import * as THREE from 'three'
import { originOf, PITCH } from '../sim/chart'
import { dayTime, isNight } from '../sim/monsters'
import type { Founding } from '../sim/founding'
import type { Point, Ship } from '../sim/types'
import { Buoys } from './buoys'
import { IslandLife } from './islandLife'
import { IslandMesh } from './islandMesh'
import type { IslandMaterials } from './islandSkin'
import type { Lights } from './lights'
import type { Atmosphere } from './materials'
import type { Particles } from './particles'
import { Surf } from './surf'
import { Terrain } from './terrain'
import type { SeaWater, Water } from './water'

/** Oltre questa distanza da un mare non si muove niente di ciò che ci vive: non si vedrebbe. */
const NEAR = 160

/** Ciò che serve per disegnare un mare, uguale per tutti. */
export interface Brushes {
	atmosphere: Atmosphere
	water: Water
	materials: IslandMaterials
	lamps: THREE.Material
	particles: Particles
}

/** Un mare disegnato: l'acqua, le isole con chi ci vive, la risacca e le boe. */
export class SeaView {
	readonly group = new THREE.Group()
	readonly water: SeaWater
	readonly islands: IslandMesh[] = []
	private life: IslandLife | null = null
	private surf: Surf | null = null
	private buoys: Buoys | null = null
	/** Quanto è costruito, da 0 a 1. */
	built = 0

	constructor(private readonly shore: Founding, private readonly brushes: Brushes) {
		this.water = brushes.water.sea(originOf(shore.sea.number), shore.ports, shore.sea)
		this.group.add(this.water.mesh)
	}

	/** Costruisce tutto un pezzo per volta: chi chiama decide quanti farne prima di tornare al gioco. */
	*raise() {
		const { islands, ports } = this.shore
		const { atmosphere, materials, lamps, particles } = this.brushes
		const terrains: Terrain[] = []
		for (const island of islands) {
			const terrain = new Terrain(island, ports)
			terrains.push(terrain)
			yield
			const mesh = new IslandMesh(terrain, materials, lamps)
			this.islands.push(mesh)
			this.group.add(mesh.group)
			yield* mesh.raise()
			this.built = this.islands.length / (islands.length + 1)
			yield
		}
		yield* this.water.chart(islands, terrains)
		const life = new IslandLife(terrains, materials, particles)
		yield
		yield* life.raise()
		this.life = life
		this.surf = new Surf(terrains, ports, atmosphere, particles)
		yield
		this.buoys = new Buoys(ports, islands, materials.tower, lamps)
		this.group.add(this.life.group, this.surf.mesh, this.buoys.group)
		this.built = 1
	}

	/** `clock` è l'ora del mondo. Dove è sempre notte si lavora a turni, e non ci si ferma mai. I riquadri di isola si costruiscono fino all'istante `until`; con `whole` se ne finisce comunque uno. */
	update(dt: number, time: number, focus: Point, detailed: boolean, dark: number, clock: number, frustum: THREE.Frustum, until: number, whole: boolean, sight: number, ships: Ship[], knows: (p: Point) => boolean) {
		const { x, z } = originOf(this.shore.sea.number)
		const lively = detailed && Math.max(Math.abs(focus.x - x), Math.abs(focus.z - z)) < PITCH / 2 + NEAR
		this.water.update()
		meter.mark('mare')
		const at = new THREE.Vector3(focus.x, 0, focus.z)
		for (const island of this.islands) island.update(frustum, at, detailed, until, whole, sight, knows)
		meter.mark('pezzi di isola')
		this.life?.update(time, dt, focus, lively, dark, { hour: dayTime(clock).hour, rest: this.shore.sea.rule !== 'night' && isNight(clock) }, lively ? ships : [], knows)
		meter.mark('abitanti')
		const ports = new Set(this.shore.ports.map(p => p.id))
		this.surf?.update(time, focus, lively, lively ? ships.filter(s => s.guards !== null && s.category === 'tower' && ports.has(s.guards)) : [], knows)
		this.buoys?.update(time, lively)
		meter.mark('onde e boe')
	}

	/** Accende le luci di ciò che si vede di questo mare. */
	shine(lights: Lights, frustum: THREE.Frustum, power: number, time: number, focus: Point, reach: number) {
		for (const island of this.islands) island.shine(lights, frustum, power, time)
		this.life?.shine(lights, power, focus, reach)
		this.buoys?.shine(lights, power, focus, reach)
	}

	settlement(portId: number) {
		return this.life?.settlement(portId)
	}

	/** Ridisegna un'isola quando cambia bandiera. */
	refresh(islandId: number) {
		this.islands.find(i => i.terrain.island.id === islandId)?.refresh()
	}
}
