import * as THREE from 'three'

const plain = THREE.Object3D.prototype.updateMatrixWorld

/**
 * Mette al loro posto solo i modelli accesi. Three.js rifà i conti a ogni fotogramma anche per quelli spenti, che con molte isole sono i tre quarti;
 * chi si riaccende viene ricalcolato al primo giro.
 */
export function settle(object: THREE.Object3D, force = false) {
	if (!object.visible) return
	// Chi ha un conto suo, come la camera, lo fa da sé.
	if (object.updateMatrixWorld !== plain && !(object instanceof THREE.Scene)) return object.updateMatrixWorld(force)
	if (object.matrixAutoUpdate) object.updateMatrix()
	if (object.matrixWorldNeedsUpdate || force) {
		if (object.parent) object.matrixWorld.multiplyMatrices(object.parent.matrixWorld, object.matrix)
		else object.matrixWorld.copy(object.matrix)
		object.matrixWorldNeedsUpdate = false
		force = true
	}
	for (const child of object.children) settle(child, force)
}
