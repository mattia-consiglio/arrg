import * as THREE from 'three'
import sheet from './fine/fuoco.webp'
import { GLOW_ORDER } from './night'

/** Il fuoco di un focolare e quello di un incendio: le due metà del foglio. */
export type FireKind = 'hearth' | 'blaze'
export interface Fire { x: number; y: number; z: number; wide: number; tall: number; kind: FireKind }

/** Come il foglio è stato fotografato: gli stessi numeri stanno in v2/blender/comune/fogli.py. */
const SHOT = { hearth: { base: 0.95, field: 1.3, row: 0 }, blaze: { base: 1.7, field: 2.7, row: 4 } }
const [COLUMNS, ROWS, FRAMES, PACE] = [8, 8, 32, 12]
/** Dopo quanti secondi le fiamme ricominciano, senza stacco. */
export const FIRE_LOOP = FRAMES / PACE

let picture: Promise<THREE.Texture> | null = null
let flames: THREE.Texture | null = null
/** Il foglio si scarica una volta sola, quando serve il primo fuoco. */
export const loadFlames = () =>
	(picture ??= new THREE.TextureLoader().loadAsync(sheet).then(texture => {
		texture.colorSpace = THREE.SRGBColorSpace
		texture.generateMipmaps = false
		texture.minFilter = THREE.LinearFilter
		return (flames = texture)
	}))

/**
 * Le fiamme simulate in Blender, ridotte a un foglio di figurine: ogni fuoco è un solo rettangolo voltato verso chi guarda,
 * e tutti i fuochi insieme si disegnano in un colpo. Il fuoco fa luce da sé, perciò sta sopra il velo della notte.
 */
export function fireMesh(fires: Fire[], time: { value: number }) {
	const geometry = new THREE.InstancedBufferGeometry()
	geometry.setAttribute('position', new THREE.Float32BufferAttribute([-0.5, 0, 0, 0.5, 0, 0, 0.5, 1, 0, -0.5, 1, 0], 3))
	geometry.setIndex([0, 1, 2, 0, 2, 3])
	const at: number[] = []
	const size: number[] = []
	fires.forEach(({ x, y, z, wide, tall, kind }, i) => {
		const { base, field, row } = SHOT[kind]
		at.push(x, y - 0.06 * tall, z, (i * 11) % FRAMES)
		size.push((wide / base) * field * (i % 2 ? -1 : 1), field * tall, row)
	})
	geometry.setAttribute('aAt', new THREE.InstancedBufferAttribute(new Float32Array(at), 4))
	geometry.setAttribute('aSize', new THREE.InstancedBufferAttribute(new Float32Array(size), 3))
	geometry.instanceCount = fires.length
	const material = new THREE.ShaderMaterial({
		name: 'fiamme simulate',
		uniforms: { uTime: time, uSheet: { value: flames } },
		vertexShader: `
		attribute vec4 aAt;
		attribute vec3 aSize;
		uniform float uTime;
		varying vec4 vFrames;
		varying float vMix;
		vec2 cell(float i, vec2 q) { return vec2((mod(i, ${COLUMNS}.0) + q.x) / ${COLUMNS}.0, 1.0 - (floor(i / ${COLUMNS}.0) + aSize.z + 1.0 - q.y) / ${ROWS}.0); }
		void main() {
			float frame = uTime * ${PACE}.0 + aAt.w;
			vec2 q = vec2(position.x + 0.5, position.y);
			vFrames = vec4(cell(mod(floor(frame), ${FRAMES}.0), q), cell(mod(floor(frame) + 1.0, ${FRAMES}.0), q));
			vMix = fract(frame);
			vec3 across = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]);
			vec4 world = modelMatrix * vec4(aAt.xyz, 1.0);
			world.xyz += across * position.x * aSize.x;
			world.y += position.y * aSize.y;
			gl_Position = projectionMatrix * viewMatrix * world;
		}`,
		fragmentShader: `
		uniform sampler2D uSheet;
		varying vec4 vFrames;
		varying float vMix;
		void main() {
			vec3 flame = mix(texture2D(uSheet, vFrames.xy).rgb, texture2D(uSheet, vFrames.zw).rgb, vMix);
			// Di giorno la fiamma deve anche coprire un poco ciò che ha dietro, o sul chiaro sparirebbe.
			gl_FragColor = vec4(flame * 1.15, smoothstep(0.0, 0.7, flame.r) * 0.75);
			#include <colorspace_fragment>
		}`,
		transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
	})
	const mesh = new THREE.Mesh(geometry, material)
	mesh.renderOrder = GLOW_ORDER + 5
	mesh.frustumCulled = false
	return mesh
}
