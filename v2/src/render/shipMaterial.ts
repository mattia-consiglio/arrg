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

/** Rumore che si ripete ogni `n` caselle. */
function repeating(n: number) {
	const values = Array.from({ length: n * n }, Math.random)
	const ease = (t: number) => t * t * (3 - 2 * t)
	return (u: number, v: number) => {
		const [x, y] = [u * n, v * n]
		const [i, j] = [Math.floor(x), Math.floor(y)]
		const [a, b] = [ease(x - i), ease(y - j)]
		const at = (p: number, q: number) => values[(q % n) * n + (p % n)]
		return (at(i, j) * (1 - a) + at(i + 1, j) * a) * (1 - b) + (at(i, j + 1) * (1 - a) + at(i + 1, j + 1) * a) * b
	}
}

const GRAIN = 256
/** Assi in un giro del disegno, e quante unità di mondo copre il disegno per il lungo. */
const BOARDS = 16
const BOARD = 0.15
const RUN = 4.8

/**
 * La grana di quello che c'è a bordo, che si ripete senza giunte. Rosso e verde sono la
 * pendenza delle assi, blu quanto è chiaro il legno, alfa le macchie usate anche da tela e ferro.
 */
function grainTexture() {
	const tones = Array.from({ length: BOARDS }, () => [Math.random(), Math.random(), Math.random()])
	const [veins, dust, blots, wide] = [repeating(64), repeating(128), repeating(18), repeating(6)]
	const shape = (u: number, v: number) => {
		const row = Math.floor(v * BOARDS)
		const across = v * BOARDS - row
		const [tone, start, other] = tones[row]
		// Ogni fila è fatta di due assi, con il giunto in un punto diverso.
		const along = (u + start) % 1
		const second = along > 0.55
		const seam = Math.min(across, 1 - across) < 0.07
		const butt = Math.min(along, 1 - along, Math.abs(along - 0.55)) < 0.006
		const nail = [0.02, 0.98, 0.53, 0.57].some(a => Math.abs(along - a) < 0.006) && Math.abs(Math.abs(across - 0.5) - 0.22) < 0.09
		const vein = veins((u * 2 + row * 0.31) % 1 * 0.0625, (v + 1 + 0.004 * Math.sin(u * 4 * Math.PI + row)) % 1)
		return {
			high: seam || butt ? 0 : 0.8 + 0.2 * Math.sin(across * Math.PI) - (nail ? 0.35 : 0),
			tone: (seam || butt ? 0.22 : nail ? 0.3 : 0.52 + (second ? other : tone) * 0.26 + (vein - 0.5) * 0.36 + (dust(u, v) - 0.5) * 0.12),
		}
	}
	const grid = Array.from({ length: GRAIN * GRAIN }, (_, i) => shape((i % GRAIN) / GRAIN, Math.floor(i / GRAIN) / GRAIN))
	const at = (x: number, y: number) => grid[(y & (GRAIN - 1)) * GRAIN + (x & (GRAIN - 1))].high
	const data = new Uint8Array(GRAIN * GRAIN * 4)
	const byte = (v: number) => Math.max(0, Math.min(255, v * 255))
	for (let y = 0; y < GRAIN; y++)
		for (let x = 0; x < GRAIN; x++) {
			const [u, v] = [x / GRAIN, y / GRAIN]
			const blot = wide(u, v) * 0.5 + blots(u, v) * 0.32 + dust(u, v) * 0.18
			data.set([byte(0.5 + (at(x + 1, y) - at(x - 1, y)) * 0.45), byte(0.5 + (at(x, y + 1) - at(x, y - 1)) * 0.45), byte(grid[y * GRAIN + x].tone), byte(blot)], (y * GRAIN + x) * 4)
		}
	const texture = new THREE.DataTexture(data, GRAIN, GRAIN, THREE.RGBAFormat)
	texture.wrapS = texture.wrapT = THREE.RepeatWrapping
	texture.magFilter = THREE.NearestFilter
	texture.minFilter = THREE.LinearMipmapLinearFilter
	texture.generateMipmaps = true
	texture.anisotropy = 4
	texture.needsUpdate = true
	return texture
}

/** Legno, tela, ferro e vetro: un solo materiale, `aGrain.z` dice quale. */
const grained = (time: { value: number }) => {
	const grain = { value: grainTexture() }
	return (shader: Shader) => {
		shader.uniforms.uGrain = grain
		shader.uniforms.uSeaTime = time
		shader.vertexShader = shader.vertexShader
			.replace('#include <common>', '#include <common>\nattribute vec3 aGrain;\nvarying vec3 vGrain;\nvarying float vHigh;')
			.replace('#include <project_vertex>', '#include <project_vertex>\nvGrain = aGrain;\nvHigh = (modelMatrix * vec4(transformed, 1.0)).y;')
		shader.fragmentShader = shader.fragmentShader
			.replace('#include <common>', '#include <common>\nuniform sampler2D uGrain;\nuniform float uSeaTime;\nvarying vec3 vGrain;\nvarying float vHigh;')
			.replace(
				'#include <color_fragment>',
				`#include <color_fragment>
				float isWood = 1.0 - step(0.5, abs(vGrain.z - 1.0));
				float isCloth = 1.0 - step(0.5, abs(vGrain.z - 2.0));
				float isIron = 1.0 - step(0.5, abs(vGrain.z - 3.0));
				float isGlass = 1.0 - step(0.5, abs(vGrain.z - 4.0));
				vec2 boardAt = vGrain.xy / vec2(${RUN.toFixed(1)}, ${(BOARD * BOARDS).toFixed(1)});
				vec4 board = texture2D(uGrain, boardAt);
				vec4 stain = texture2D(uGrain, vGrain.xy * 0.21 + 0.37);
				diffuseColor.rgb *= mix(1.0, (0.30 + board.b * 1.12) * (0.80 + stain.a * 0.40), isWood);
				// La tela: ferzi cuciti, trama e macchie di sole e di sale.
				float seam = abs(fract(vGrain.x) - 0.5) * 2.0;
				diffuseColor.rgb *= mix(1.0, (1.0 - 0.20 * smoothstep(0.90, 0.97, seam)) * (0.84 + stain.a * 0.30), isCloth);
				diffuseColor.rgb *= mix(1.0, 0.75 + stain.a * 0.5, isIron);
				// Vicino all'acqua il legno è bagnato, con un filo d'alghe.
				float wet = (1.0 - smoothstep(0.02, 0.42, vHigh + (stain.a - 0.5) * 0.5 + 0.05 * sin(uSeaTime * 1.6 + vGrain.x))) * (1.0 - isGlass);
				diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(0.46, 0.54, 0.50), wet);`,
			)
			.replace('#include <specularmap_fragment>', 'float specularStrength = 0.05 + isWood * (0.10 * board.b + wet * 0.25) + isIron * 0.75 + isGlass * 1.0;')
			.replace(
				'#include <normal_fragment_maps>',
				`// Le assi sporgono appena e la tela fa le grinze: la pendenza segue la superficie, non lo schermo.
				vec2 slope = (board.rg - 0.5) * isWood;
				vec3 dpx = dFdx(-vViewPosition), dpy = dFdy(-vViewPosition);
				vec2 dgx = dFdx(vGrain.xy), dgy = dFdy(vGrain.xy);
				vec3 r1 = cross(dpy, normal), r2 = cross(normal, dpx);
				float area = dot(dpx, r1);
				vec3 tilt = sign(area) * (dot(slope, dgx) * r1 + dot(slope, dgy) * r2);
				normal = normalize(abs(area) * normal - tilt * 1.5 + vec3(0.0, 0.0, 1e-9));`,
			)
			.replace(
				'#include <emissivemap_fragment>',
				`// La luce passa un poco attraverso la tela, e il cielo si specchia nei vetri.
				totalEmissiveRadiance += diffuseColor.rgb * isCloth * 0.10;
				float rim = 1.0 - abs(normal.z);
				totalEmissiveRadiance += vec3(0.34, 0.50, 0.62) * rim * rim * rim * (isGlass * 0.5 + isIron * 0.25 + wet * 0.12);`,
			)
	}
}

/** Materiali di navi e torri, con la stoffa mossa dal vento anche nell'ombra. */
export const createShipMaterials = ({ wind, time }: Atmosphere) => ({
	...skins('navi', () => new THREE.MeshPhongMaterial({ vertexColors: true, shininess: 38, specular: 0x9aa4a8 }), wind, grained(time)),
	/** Una torre scoperta non svanisce: fa parte dell'isola. */
	tower: patched(new THREE.MeshLambertMaterial({ name: 'torri', vertexColors: true, shadowSide: THREE.FrontSide }), wind),
	shadow: patched(new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, side: THREE.FrontSide }), wind),
})
