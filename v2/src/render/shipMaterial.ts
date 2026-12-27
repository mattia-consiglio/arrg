import * as THREE from 'three'
import { patched, type Atmosphere, type Shader } from './materials'

/** La stessa pelle, piena o velata dalla nebbia. `base` è il materiale da cui parte. */
export const skins = (name: string, base: () => THREE.Material, ...patches: ((shader: Shader) => void)[]) => {
	const skin = (options: THREE.MaterialParameters) => {
		const material = patched(base(), ...patches)
		material.setValues({ shadowSide: THREE.FrontSide, ...options })
		return material
	}
	return {
		solid: skin({ name }),
		veiled: () => skin({ name: `${name} nella nebbia`, transparent: true }),
		/** Segna solo la profondità: così di una nave trasparente si vede il fuori e non l'interno. */
		hollow: skin({ name: `${name}, sagoma`, transparent: true, colorWrite: false, polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 1 }),
	}
}

/** Una nave o un mostro che svanisce tutto intero, con la stessa trasparenza dappertutto. */
export class Fading {
	/** 1 si vede bene, 0 è sparita. */
	share = 0
	private veiled: THREE.Material | null = null
	private hollow: THREE.Mesh | null = null

	constructor(
		private readonly mesh: THREE.Mesh,
		private readonly skin: ReturnType<typeof skins>,
	) {}

	set(share: number) {
		this.share = share
		const full = share > 0.99
		this.mesh.castShadow = share > 0.5
		if (!full && !this.hollow) {
			this.veiled = this.skin.veiled()
			this.hollow = new THREE.Mesh(this.mesh.geometry, this.skin.hollow)
			this.hollow.renderOrder = -1
			this.mesh.add(this.hollow)
		}
		this.mesh.material = full ? this.skin.solid : this.veiled!
		if (!this.hollow) return
		this.hollow.visible = !full
		this.hollow.geometry = this.mesh.geometry
		this.veiled!.opacity = share
	}

	dispose() {
		this.veiled?.dispose()
	}
}

/** Materiali di navi e torri, con la stoffa mossa dal vento anche nell'ombra. */
export const createShipMaterials = ({ wind }: Atmosphere) => ({
	...skins('navi', () => new THREE.MeshLambertMaterial({ vertexColors: true }), wind),
	/** Una torre scoperta non svanisce: fa parte dell'isola. */
	tower: patched(new THREE.MeshLambertMaterial({ name: 'torri', vertexColors: true, shadowSide: THREE.FrontSide }), wind),
	shadow: patched(new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, side: THREE.FrontSide }), wind),
})
