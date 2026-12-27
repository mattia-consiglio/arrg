import * as THREE from 'three'
import { patched, type Atmosphere, type Shader } from './materials'

/** Materiali di navi e torri, con la stoffa mossa dal vento anche nell'ombra. */
export const createShipMaterials = ({ wind, fading }: Atmosphere) => ({
	solid: patched(new THREE.MeshLambertMaterial({ name: 'navi', vertexColors: true, shadowSide: THREE.FrontSide }), wind, fading),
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
export function createSwimMaterials({ wind, fading }: Atmosphere, { amp, wave, long }: Swim) {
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
		solid: patched(new THREE.MeshLambertMaterial({ name: 'mostri', vertexColors: true, shadowSide: THREE.FrontSide }), wind, swim, fading),
		shadow: patched(new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, side: THREE.FrontSide }), wind, swim),
		uniforms,
	}
}
