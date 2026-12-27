import * as THREE from 'three'
import { patched, type Atmosphere } from './materials'

/** Materiali di navi e torri, con la stoffa mossa dal vento anche nell'ombra. */
export const createShipMaterials = ({ wind }: Atmosphere) => ({
	solid: patched(new THREE.MeshLambertMaterial({ vertexColors: true, shadowSide: THREE.FrontSide }), wind),
	shadow: patched(new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, side: THREE.FrontSide }), wind),
})
