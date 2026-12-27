import * as THREE from 'three'
import { patched, type Atmosphere, type Shader } from './materials'

/** La stessa pelle, piena o velata dalla nebbia. */
const skins = (name: string, ...patches: ((shader: Shader) => void)[]) => {
	const skin = (options: THREE.MeshLambertMaterialParameters) =>
		patched(new THREE.MeshLambertMaterial({ vertexColors: true, shadowSide: THREE.FrontSide, ...options }), ...patches)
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
	private veiled: THREE.MeshLambertMaterial | null = null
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
	...skins('navi', wind),
	/** Una torre scoperta non svanisce: fa parte dell'isola. */
	tower: patched(new THREE.MeshLambertMaterial({ name: 'torri', vertexColors: true, shadowSide: THREE.FrontSide }), wind),
	shadow: patched(new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, side: THREE.FrontSide }), wind),
})

/** Come nuota un mostro lungo: quanto si piega, quante onde ha addosso e la metà della sua lunghezza. */
export interface Swim {
	amp: number
	wave: number
	long: number
}

/** Il corpo ondeggia dalla testa alla coda, che nelle curve resta indietro. Ogni mostro ha il suo passo. */
export function createSwimMaterials({ wind }: Atmosphere, { amp, wave, long }: Swim) {
	const uniforms = { uStroke: { value: 0 }, uBend: { value: 0 }, uSwim: { value: new THREE.Vector3(amp, wave, long) } }
	const swim = (shader: Shader) => {
		Object.assign(shader.uniforms, uniforms)
		shader.vertexShader = shader.vertexShader
			.replace('#include <common>', '#include <common>\nuniform float uStroke; uniform float uBend; uniform vec3 uSwim;')
			.replace(
				'vec3 transformed = windy(position);',
				`vec3 transformed = windy(position);
				float tail = clamp(0.5 - position.z / uSwim.z * 0.5, 0.0, 1.0);
				transformed.x += sin(position.z * uSwim.y + uStroke) * uSwim.x * (0.15 + tail) + uBend * tail * tail * uSwim.z;
				transformed.y += sin(position.z * uSwim.y * 0.8 + uStroke) * uSwim.x * 0.45 * tail;`,
			)
	}
	return {
		...skins('mostri', wind, swim),
		shadow: patched(new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, side: THREE.FrontSide }), wind, swim),
		uniforms,
	}
}
