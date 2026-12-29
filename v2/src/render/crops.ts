import * as THREE from 'three'
import type { Point } from '../sim/types'
import { cropModel, FIELD, FURROW, sown, type Area, type CropId } from './flora'
import { gaze } from './gaze'
import type { IslandMaterials } from './islandSkin'
import { graded } from './lod'

/** Secondi perché una fila falciata torni alta. */
const REGROW = 240
/** Quanto resta in piedi dopo il taglio: la stoppia. */
const STUBBLE = { cane: 0.12, grain: 0.18, cotton: 0.72 }
/** Ogni quanti secondi si aggiorna ciò che ricresce. */
const EVERY = 1.5

interface Plant {
	/** Lungo il solco. */
	x: number
	mesh: THREE.InstancedMesh
	slot: number
	at: THREE.Vector3
	yaw: number
	size: number
	light: number
	/** Quando è stata tagliata. Null se è alta. */
	cut: number | null
}

/** Un campo vero: le piante si tagliano una a una e poi ricrescono. */
export class Crop {
	readonly group = new THREE.Group()
	/** Le piante di ogni solco. */
	readonly rows: Plant[][] = []
	private readonly stubble: number
	private readonly changing = new Set<Plant>()
	private wait = 0
	private readonly matrix = new THREE.Matrix4()
	private readonly turn = new THREE.Quaternion()
	private readonly up = new THREE.Vector3(0, 1, 0)
	private readonly scale = new THREE.Vector3()
	private readonly color = new THREE.Color()
	private readonly shade = new THREE.Color()
	private readonly sin: number
	private readonly cos: number

	constructor(readonly kind: CropId, readonly middle: Point, yaw: number, seed: number, base: number, lift: (x: number, z: number) => number, readonly area: Area, { solid, shadow }: IslandMaterials) {
		this.stubble = STUBBLE[kind]
		this.sin = Math.sin(yaw)
		this.cos = Math.cos(yaw)
		const plants = sown(kind, seed, lift, area)
		const meshes = [0, 1, 2].map(variant => {
			const mesh = graded(new THREE.InstancedMesh(cropModel(kind, variant), solid, Math.max(1, plants.filter(p => p.variant === variant).length)))
			mesh.count = 0
			mesh.customDepthMaterial = shadow
			mesh.castShadow = mesh.receiveShadow = true
			this.group.add(mesh)
			return mesh
		})
		for (const { row, x, y, z, variant, yaw: own, size, light } of plants) {
			const mesh = meshes[variant]
			const plant: Plant = { x, mesh, slot: mesh.count++, at: new THREE.Vector3(), yaw: yaw + own, size, light, cut: null }
			const spot = this.world(x, z)
			plant.at.set(spot.x, base + y, spot.z)
			;(this.rows[row] ??= []).push(plant)
			this.set(plant, 1)
		}
		for (const mesh of meshes) mesh.computeBoundingSphere()
	}

	/** La striscia libera tra il campo e la recinzione: `side` è -1 o 1, `z` la profondità, che se manca è fuori dal lato aperto. */
	margin(side: number, z = this.area.z1 + 1.4): Point {
		return { x: side < 0 ? this.area.x0 - 0.15 : this.area.x1 + 0.15, z }
	}

	/** Dal campo al mondo: `x` lungo il solco, `z` tra un solco e l'altro. */
	world(x: number, z: number): Point {
		return { x: this.middle.x + x * this.cos + z * this.sin, z: this.middle.z + z * this.cos - x * this.sin }
	}

	rowAt = (row: number) => -FIELD.z + (row + 0.5) * FURROW

	/** Vero se la fila è alta abbastanza da mietere. Nell'ultimo solco può non esserci niente. */
	ripe(row: number) {
		return (this.rows[row] ?? []).every(p => p.cut === null)
	}

	/** Taglia ciò che sta tra due punti di un solco. */
	reap(row: number, from: number, to: number, time: number) {
		for (const plant of this.rows[row] ?? []) {
			if (plant.cut !== null || plant.x < Math.min(from, to) || plant.x > Math.max(from, to)) continue
			plant.cut = time
			this.changing.add(plant)
			this.set(plant, this.stubble)
		}
	}

	/** Un campo già lavorato a metà: chi arriva non deve trovarlo sempre intatto. */
	started(row: number, time: number, ago: number) {
		for (const plant of this.rows[row] ?? []) {
			plant.cut = time - ago
			this.changing.add(plant)
			this.set(plant, Math.max(this.stubble, ago / REGROW))
		}
	}

	/** Il sole fa l'ombra solo ai campi che ne mandano dove si guarda. */
	castShade() {
		for (const mesh of this.group.children as THREE.InstancedMesh[]) mesh.castShadow = gaze.shades(mesh)
	}

	update(time: number, dt: number) {
		if ((this.wait -= dt) > 0) return
		this.wait = EVERY
		for (const plant of this.changing) {
			const grown = (time - plant.cut!) / REGROW
			this.set(plant, Math.max(this.stubble, Math.min(1, grown)))
			if (grown < 1) continue
			plant.cut = null
			this.changing.delete(plant)
		}
	}

	private set({ mesh, slot, at, yaw, size, light }: Plant, grown: number) {
		// Prima crescono in fretta di larghezza, poi si allungano.
		const wide = size * (0.55 + 0.45 * grown)
		mesh.setMatrixAt(slot, this.matrix.compose(at, this.turn.setFromAxisAngle(this.up, yaw), this.scale.set(wide, size * grown, wide)))
		// Appena tagliate sono paglia chiara, poi verdi, e tornano del loro colore quando sono pronte.
		this.color.setRGB(light, light, light)
		if (grown < 1) this.color.multiply(this.shade.setRGB(grown < this.stubble + 0.02 ? 1.05 : 0.72 + grown * 0.28, 1.02, 0.7 + grown * 0.3))
		mesh.setColorAt(slot, this.color)
		mesh.instanceMatrix.needsUpdate = true
		mesh.instanceColor!.needsUpdate = true
	}
}
