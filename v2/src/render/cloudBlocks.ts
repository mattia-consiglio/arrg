import * as THREE from 'three'
import { FOG_SHAPE, FOG_TOP, fogUniforms, puffFor, VEILS } from './clouds'
import type { Atmosphere } from './materials'

/** Le colonne si rifanno solo quando lo schermo ne chiede di più: si arrotonda per non farlo a ogni zoom. */
const STEP = 24
/** Caselle visibili oltre cui ingrandire i cubetti. */
const MOST = 70_000
const TOP = FOG_TOP.toFixed(1)

const VERTEX = `
attribute vec2 aCell;
uniform vec2 uCell;
${FOG_SHAPE}
varying vec3 vAt;
varying float vLight;
void main() {
	vec2 cell = uCell + aCell;
	float h = heightAt(cell);
	vLight = normal.y > 0.5 ? 1.0 : normal.x != 0.0 ? 0.80 : 0.62;
	// Ombra dei banchi più alti, dalla parte del sole.
	if (normal.y > 0.5) {
		float above = max(heightAt(cell + vec2(1.0, 1.0)) - h - 1.0, heightAt(cell + vec2(1.0, 3.0)) - h - 2.4);
		vLight *= 1.0 - 0.22 * clamp(above / 2.4, 0.0, 1.0);
	}
	vAt = vec3((cell + position.xz) * uPuff, position.y * h).xzy;
	// Dove il mare è già stato visto la colonna si riduce a un punto e non si disegna.
	if (h <= 0.0) vAt = vec3(0.0);
	gl_Position = projectionMatrix * viewMatrix * vec4(vAt, 1.0);
}`

const FRAGMENT = `
uniform vec3 uDown;
${FOG_SHAPE}
varying vec3 vAt;
varying float vLight;
void main() {
	// Gli strati bassi sono azzurrini, quelli alti quasi bianchi.
	float level = clamp(vAt.y / ${TOP}, 0.0, 1.0);
	vec3 color = mix(vec3(0.40, 0.56, 0.69), vec3(0.94, 0.965, 0.98), smoothstep(0.0, 0.95, level)) * vLight;
	color *= 1.0 - 0.10 * veilAt(vAt.xz + vec2(3.0, 6.0));
	vec2 above = vAt.xz - uDown.xz * (${TOP} - vAt.y + ${VEILS.toFixed(1)});
	color = mix(color, vec3(1.0), 0.42 * veilAt(above));
	gl_FragColor = vec4(color, 1.0);
	#include <colorspace_fragment>
}`

/** Un cubo alto uno senza la base, con le normali che dicono quale faccia è. */
function column() {
	const box = new THREE.BoxGeometry(1, 1, 1).translate(0.5, 0.5, 0.5)
	const index = Array.from(box.getIndex()!.array)
	// L'ordine delle facce è +x, -x, +y, -y, +z, -z, sei vertici ciascuna.
	box.setIndex([...index.slice(0, 18), ...index.slice(24)])
	return box
}

/**
 * La stessa nebbia di `clouds.ts`, ma con vere colonne invece di cercarle punto per punto nello shader:
 * Chrome su Windows passa da Direct3D, che quello shader non riesce a compilarlo.
 */
export class CloudBlocks {
	readonly mesh: THREE.Mesh
	enabled = true
	private readonly uniforms
	private readonly geometry = new THREE.InstancedBufferGeometry()
	private size = [0, 0]
	private readonly corner = new THREE.Vector3()
	private readonly fromScreen = new THREE.Matrix4()

	constructor(atmosphere: Atmosphere) {
		this.uniforms = { ...fogUniforms(atmosphere), uDown: { value: new THREE.Vector3() }, uCell: { value: new THREE.Vector2() } }
		const box = column()
		for (const name of ['position', 'normal']) this.geometry.setAttribute(name, box.getAttribute(name))
		this.geometry.setIndex(box.getIndex())
		this.mesh = new THREE.Mesh(
			this.geometry,
			new THREE.ShaderMaterial({ name: 'nebbia a cubetti', uniforms: this.uniforms, vertexShader: VERTEX, fragmentShader: FRAGMENT }),
		)
		this.mesh.frustumCulled = false
		this.mesh.renderOrder = -10
	}

	update(camera: THREE.OrthographicCamera, span: number) {
		this.mesh.visible = this.enabled
		if (!this.enabled) return
		const { uDown, uCell, uPuff } = this.uniforms
		camera.getWorldDirection(uDown.value)
		uDown.value.divideScalar(-uDown.value.y)
		uPuff.value = this.puff(camera, span)
		this.fromScreen.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse).invert()
		// Lo schermo in caselle, lungo le due diagonali: la vista è girata di 45 gradi.
		let [left, right, near, far] = [Infinity, -Infinity, Infinity, -Infinity]
		for (const [sx, sy] of [[-1, -1], [1, -1], [-1, 1], [1, 1]])
			for (const y of [0, FOG_TOP]) {
				const at = this.corner.set(sx, sy, -1).applyMatrix4(this.fromScreen)
				const x = (at.x + uDown.value.x * (at.y - y)) / uPuff.value
				const z = (at.z + uDown.value.z * (at.y - y)) / uPuff.value
				left = Math.min(left, x - z)
				right = Math.max(right, x - z)
				near = Math.min(near, x + z)
				far = Math.max(far, x + z)
			}
		const [u, v] = [(left + right) / 2, (near + far) / 2]
		uCell.value.set(Math.round((v + u) / 2), Math.round((v - u) / 2))
		this.cover((right - left) / 2 + 4, (far - near) / 2 + 4)
	}

	/** Su uno schermo molto largo i cubetti raddoppiano prima, per non disegnarne mezzo milione. */
	private puff(camera: THREE.OrthographicCamera, span: number) {
		const wide = (span * (camera.right - camera.left)) / (camera.top - camera.bottom)
		const puff = puffFor(span)
		return (wide * span) / puff ** 2 > MOST ? puff * 2 : puff
	}

	private cover(across: number, along: number) {
		const size = [across, along].map(n => Math.ceil(n / STEP) * STEP)
		if (size[0] === this.size[0] && size[1] === this.size[1]) return
		this.size = size
		const cells: number[] = []
		// Prima le più vicine a chi guarda, così coprono quelle dietro e la scheda video lavora meno.
		for (let v = size[1]; v >= -size[1]; v--)
			for (let u = -size[0]; u <= size[0]; u++) if ((u + v) % 2 === 0) cells.push((v + u) / 2, (v - u) / 2)
		this.geometry.dispose()
		this.geometry.setAttribute('aCell', new THREE.InstancedBufferAttribute(new Float32Array(cells), 2))
		this.geometry.instanceCount = cells.length / 2
	}
}
