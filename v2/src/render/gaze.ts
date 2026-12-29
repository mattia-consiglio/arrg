import * as THREE from 'three'

/** Di quanto scende la luce del sole per ogni metro in orizzontale, nelle due direzioni: il sole sta sempre dalla stessa parte. */
export const SUN = { x: 35, y: 105, z: 75 }
/** Sotto questa quota il mare copre tutto, ombre comprese. */
const LOWEST = -1
/** Le ombre semplici si rifanno un fotogramma sì e uno no: intanto chi cammina fa poca strada, e la visuale scorre. */
const SLACK = 0.5

/**
 * Che cosa rientra nell'inquadratura di questo fotogramma. Chi disegna molte cose in un colpo solo lo chiede qui, una per una:
 * ciò che non si vede, e la cui ombra non arriva dove si guarda, non serve mandarlo alla scheda video.
 */
class Gaze {
	private readonly planes = new Float64Array(24)
	/** Finché nessuno dice dove si guarda si disegna tutto: così fanno il catalogo, il caricamento e le prove. */
	private open = true
	private shadows = true
	private readonly middle = new THREE.Vector3()

	/** Si guarda qui: vale per tutto il fotogramma. Senza `shadows`, di notte e sulla mappa, il sole non fa ombre. */
	at({ planes }: THREE.Frustum, shadows: boolean) {
		planes.forEach(({ normal, constant }, i) => this.planes.set([normal.x, normal.y, normal.z, constant], i * 4))
		this.open = false
		this.shadows = shadows
	}

	/** Tutto è in vista. */
	everywhere() {
		this.open = true
	}

	/** Si vede una sfera, o l'ombra che fa? Nel dubbio sì. */
	meets(x: number, y: number, z: number, r: number) {
		if (this.open) return true
		const { planes } = this
		// L'ombra è la sfera che scivola lungo la luce fino a terra.
		const fall = this.shadows ? Math.max(0, y + r - LOWEST) / SUN.y : 0
		const [dx, dy, dz] = [-SUN.x * fall, -SUN.y * fall, -SUN.z * fall]
		const wide = r + SLACK
		for (let i = 0; i < 24; i += 4) {
			const here = planes[i] * x + planes[i + 1] * y + planes[i + 2] * z + planes[i + 3]
			if (here >= -wide) continue
			if (here + planes[i] * dx + planes[i + 1] * dy + planes[i + 2] * dz < -wide) return false
		}
		return true
	}

	/**
	 * Serve l'ombra di questo modello? Three.js la calcola per tutto ciò che sta sotto il sole, anche se cade lontano da dove si guarda.
	 * Va chiesto quando il modello è già al suo posto. `flags` è quanto si aprono le bandiere, che nel modello sono arrotolate.
	 */
	shades(mesh: THREE.Mesh, flags = 0) {
		if (this.open) return true
		const { boundingSphere } = mesh as THREE.Mesh & { boundingSphere?: THREE.Sphere | null }
		const { geometry } = mesh
		if (!boundingSphere && !geometry.boundingSphere) geometry.computeBoundingSphere()
		const { center, radius } = boundingSphere ?? geometry.boundingSphere!
		mesh.updateWorldMatrix(true, false)
		const { x, y, z } = this.middle.copy(center).applyMatrix4(mesh.matrixWorld)
		return this.meets(x, y, z, (radius + flags) * mesh.matrixWorld.getMaxScaleOnAxis())
	}

	/** Lo stesso per una forma messa al suo posto da una matrice. */
	holds({ boundingSphere }: THREE.BufferGeometry, matrix: THREE.Matrix4) {
		if (this.open || !boundingSphere) return true
		const { x, y, z } = this.middle.copy(boundingSphere.center).applyMatrix4(matrix)
		return this.meets(x, y, z, boundingSphere.radius * matrix.getMaxScaleOnAxis())
	}
}

export const gaze = new Gaze()
