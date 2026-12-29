import * as THREE from 'three'
import { foam } from './foam'
import { pictured } from './fine'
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
		private skin: ReturnType<typeof skins>,
	) {}

	/** Cambia pelle, per esempio quando una nave si rovina. */
	wear(skin: ReturnType<typeof skins>) {
		if (skin === this.skin) return
		this.skin = skin
		this.veiled?.dispose()
		if (this.hollow) {
			this.veiled = skin.veiled()
			this.hollow.material = skin.hollow
		}
		this.set(this.share)
	}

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

/** Il teschio con le ossa, in ellissi. Restituisce quanto colore c'è e quanto è chiaro. */
const JOLLY = `
float blot(vec2 p, vec2 c, vec2 r, float turn, float soft) {
	p -= c;
	float s = sin(turn), k = cos(turn);
	p = vec2(p.x * k + p.y * s, p.y * k - p.x * s) / r;
	return 1.0 - smoothstep(-soft, soft, (length(p) - 1.0) * min(r.x, r.y));
}
vec2 jollyRoger(vec2 p, float soft) {
	float ink = max(blot(p, vec2(0.0, -0.34), vec2(1.05, 0.15), 0.5, soft), blot(p, vec2(0.0, -0.34), vec2(1.05, 0.15), -0.5, soft));
	ink = max(ink, max(blot(p, vec2(0.0, 0.20), vec2(0.56, 0.52), 0.0, soft), blot(p, vec2(0.0, -0.30), vec2(0.32, 0.26), 0.0, soft)));
	vec2 q = vec2(abs(p.x), p.y);
	float holes = max(blot(q, vec2(0.22, 0.14), vec2(0.15, 0.16), 0.0, soft), blot(p, vec2(0.0, -0.10), vec2(0.06, 0.09), 0.0, soft));
	holes = max(holes, max(blot(q, vec2(0.12, -0.38), vec2(0.025, 0.12), 0.0, soft), blot(p, vec2(0.0, -0.38), vec2(0.025, 0.12), 0.0, soft)));
	return vec2(ink, holes);
}`

/** Legno, tela, ferro e vetro: un solo materiale, `aGrain.z` dice quale. */
const grained = (time: { value: number }) => {
	const grain = { value: grainTexture() }
	return (shader: Shader) => {
		shader.uniforms.uGrain = grain
		shader.uniforms.uSeaTime = time
		shader.vertexShader = shader.vertexShader
			.replace('#include <common>', '#include <common>\nattribute vec3 aGrain;\nattribute vec2 aEmblem;\nattribute vec4 aInk;\nvarying vec2 vEmblem;\nvarying vec3 vInk;\nvarying vec3 vGrain;\nvarying float vHigh;')
			.replace('#include <project_vertex>', '#include <project_vertex>\nvGrain = aGrain;\nvEmblem = aEmblem;\nvInk = pow(aInk.rgb, vec3(2.2));\nvHigh = (modelMatrix * vec4(transformed, 1.0)).y;')
		shader.fragmentShader = shader.fragmentShader
			.replace('#include <common>', `#include <common>\nuniform sampler2D uGrain;\nuniform float uSeaTime;\nvarying vec3 vGrain;\nvarying float vHigh;\nvarying vec2 vEmblem;\nvarying vec3 vInk;\n${JOLLY}`)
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
				// Il disegno sta sotto cuciture e macchie, come tinta nella tela. I buchi sono chiari, o scuri se il teschio è chiaro.
				vec2 paint = jollyRoger(vEmblem, max(0.004, 0.45 * length(fwidth(vEmblem))));
				vec3 holes = dot(vInk, vec3(0.33)) < 0.25 ? vec3(0.90, 0.82, 0.65) : vec3(0.02);
				diffuseColor.rgb = mix(diffuseColor.rgb, mix(vInk, holes, paint.y), paint.x * isCloth);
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

/** Le navi fatte con Blender: le stesse regole, con le materie prese dalle immagini, più la corda e la doratura. */
const fineGrain = (time: { value: number }) => (shader: Shader) => {
	pictured(shader)
	shader.uniforms.uSeaTime = time
	shader.vertexShader = shader.vertexShader
		.replace('#include <common>', '#include <common>\nattribute vec3 aGrain;\nattribute vec2 aEmblem;\nattribute vec4 aInk;\nvarying vec2 vEmblem;\nflat varying vec3 vInk;\nvarying vec2 vGrain2;\nflat varying float vKind;\nvarying vec3 vAt;')
		.replace('#include <project_vertex>', '#include <project_vertex>\nvGrain2 = aGrain.xy;\nvKind = aGrain.z;\nvEmblem = aEmblem;\nvInk = pow(aInk.rgb, vec3(2.2));\nvAt = (modelMatrix * vec4(transformed, 1.0)).xyz;')
	shader.fragmentShader = shader.fragmentShader
		.replace('#include <common>', `#include <common>\nuniform float uSeaTime;\nvarying vec2 vGrain2;\nflat varying float vKind;\nvarying vec3 vAt;\nvarying vec2 vEmblem;\nflat varying vec3 vInk;`)
		.replace(
			'#include <color_fragment>',
			`#include <color_fragment>
			int kind = int(vKind + 0.5);
			vec3 vGrain = vec3(vGrain2, vKind);
			float isWood = kind == 1 ? 1.0 : 0.0, isCloth = kind == 2 ? 1.0 : 0.0, isIron = kind == 3 ? 1.0 : 0.0, isGlass = kind == 4 ? 1.0 : 0.0, isGold = kind == 6 ? 1.0 : 0.0;
			vec3 tileAt = vec3(vGrain2 / SPANS[kind], float(kind));
			vec4 board = texture(uTones, tileAt);
			vec3 relief = texture(uReliefs, tileAt).rgb;
			float large = texture(uTones, vec3(vGrain2 * vec2(0.055, 0.041) + 0.37, 2.0)).g * 2.0;
			diffuseColor.rgb *= board.rgb * 2.0;
			diffuseColor.rgb *= mix(1.0, large * large, isWood * 0.7);
			// Il teschio è dipinto nella tela: segue ogni piega, e fuori dal suo riquadro non c'è.
			vec2 face = clamp(vEmblem / 2.6 + 0.5, 0.004, 0.996);
			vec2 paint = texture(uTones, vec3(face, 7.0)).rg;
			vec3 holes = dot(vInk, vec3(0.33)) < 0.25 ? vec3(0.90, 0.82, 0.65) : vec3(0.02);
			diffuseColor.rgb = mix(diffuseColor.rgb, mix(vInk, holes, paint.y) * (0.75 + 0.5 * board.g), paint.x * isCloth);
			// Vicino all'acqua il legno è bagnato, con un filo d'alghe.
			float wet = (1.0 - smoothstep(0.02, 0.42, vAt.y + (board.g - 0.5) * 0.6 + 0.05 * sin(uSeaTime * 1.6 + vGrain2.x))) * (1.0 - isGlass);
			diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(0.46, 0.54, 0.50), wet);`,
		)
		.replace('#include <specularmap_fragment>', 'float specularStrength = relief.b * (isIron + isGold + isGlass > 0.5 ? 1.0 : 0.8) + wet * 0.25;')
		.replace(
			'#include <normal_fragment_maps>',
			`vec2 slope = relief.rg - 0.5;
			vec3 dpx = dFdx(-vViewPosition), dpy = dFdy(-vViewPosition);
			vec2 dgx = dFdx(vGrain2), dgy = dFdy(vGrain2);
			vec3 r1 = cross(dpy, normal), r2 = cross(normal, dpx);
			float area = dot(dpx, r1);
			vec3 tilt = sign(area) * (dot(slope, dgx) * r1 + dot(slope, dgy) * r2);
			normal = normalize(abs(area) * normal - tilt * (kind == 5 ? 0.25 : 1.5) + vec3(0.0, 0.0, 1e-9));`,
		)
		.replace(
			'#include <emissivemap_fragment>',
			`totalEmissiveRadiance += diffuseColor.rgb * isCloth * 0.10;
			float rim = 1.0 - abs(normal.z);
			totalEmissiveRadiance += vec3(0.34, 0.50, 0.62) * rim * rim * rim * (isGlass * 0.5 + isIron * 0.25 + wet * 0.12);
			// La foglia d'oro riflette il cielo in alto e il mare in basso.
			vec3 bounce = reflect(-normalize(vViewPosition), normal);
			float upward = dot(bounce, normalize((viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz));
			totalEmissiveRadiance += diffuseColor.rgb * mix(vec3(0.05, 0.10, 0.12), vec3(0.95, 1.0, 1.05), smoothstep(-0.25, 0.9, upward)) * isGold * relief.b * 0.75;`,
		)
}

/** Gli alberi di una nave rovinata pendono, ognuno per conto suo, e i pennoni sono storti. Lo scafo resta dritto. */
const crooked = (hurt: number) => {
	const value = { value: hurt }
	return (shader: Shader) => {
		shader.uniforms.uHurt = value
		shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nuniform float uHurt;').replace(
			'#include <project_vertex>',
			`float aloft = max(0.0, position.y - 2.2);
			float bent = aloft * aloft / (aloft + 4.0) * uHurt;
			transformed.x += bent * 0.17 * sin(position.z * 1.1 + 2.0);
			transformed.z -= bent * 0.05;
			transformed.y += position.x * sin(position.z * 0.9 + 0.6) * 0.13 * uHurt * smoothstep(0.8, 3.0, aloft);
			#include <project_vertex>`,
		)
	}
}

/** Vele bucate e bruciate, fori di palla con il legno scheggiato attorno, fuliggine. */
const battered = (shader: Shader) => {
	shader.uniforms.uFoam = { value: foam() }
	shader.vertexShader = shader.vertexShader
		.replace('#include <common>', '#include <common>\nvarying vec3 vBody;\nvarying vec3 vFace;')
		.replace('#include <project_vertex>', '#include <project_vertex>\nvBody = position;\nvFace = abs(normal);')
	shader.fragmentShader = shader.fragmentShader
		.replace(
			'#include <common>',
			`#include <common>
			uniform sampler2D uFoam;
			uniform float uHurt;
			varying vec3 vBody;
			varying vec3 vFace;
			float dice(vec2 p) { p = fract(p * vec2(0.1031, 0.1030)); p += dot(p, p.yx + 33.33); return fract((p.x + p.y) * p.x); }`,
		)
		.replace(
			'#include <specularmap_fragment>',
			`// La stoffa: strappi dal bordo bruciato.
			vec2 torn = vGrain.xy * 0.085 + vec2(vBody.z * 0.021, vBody.y * 0.012);
			float rip = texture2D(uFoam, torn).b * 0.62 + texture2D(uFoam, torn * 3.7).b * 0.38 - mix(0.70, 0.545, uHurt);
			if (isCloth > 0.5 && rip > 0.0) discard;
			diffuseColor.rgb *= mix(1.0, mix(0.12, 1.0, smoothstep(0.0, 0.05 + uHurt * 0.05, -rip)), isCloth);
			// Il legno: ogni riquadro dello scafo può avere un foro, in un punto a caso.
			vec2 side = vFace.y > 0.7 ? vBody.xz + 40.0 : vFace.z > 0.7 ? vBody.xy + 80.0 : vec2(vBody.z, vBody.y + sign(vBody.x) * 30.0);
			vec2 cell = floor(side / 1.25);
			vec2 spot = (cell + 0.3 + 0.4 * vec2(dice(cell + 3.0), dice(cell + 17.0))) * 1.25;
			float ragged = texture2D(uFoam, side * 0.31).b * 0.7 + texture2D(uFoam, side * 1.1).b * 0.3 - 0.5;
			float far = length((side - spot) * vec2(0.8, 1.15)) + ragged * 0.34 + (1.0 - step(dice(cell), mix(0.18, 0.62, uHurt))) * 9.0;
			float soot = 1.0 - smoothstep(0.12, 0.62, far);
			float grime = smoothstep(mix(0.66, 0.46, uHurt), 0.86, texture2D(uFoam, side * 0.045).b * 0.6 + texture2D(uFoam, side * 0.17).b * 0.4 + 0.08);
			diffuseColor.rgb *= mix(1.0, mix(1.0, 0.22, max(soot * 0.85, grime * uHurt)), isWood);
			float splint = smoothstep(0.13, 0.16, far) * (1.0 - smoothstep(0.19, 0.25, far));
			diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.46, 0.27, 0.13) * (0.5 + board.b), splint * isWood * 0.8);
			diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.008, 0.006, 0.005), (1.0 - smoothstep(0.12, 0.15, far)) * isWood);
			#include <specularmap_fragment>`,
		)
}

/** Materiali delle navi, con la stoffa mossa dal vento anche nell'ombra. */
export const createShipMaterials = ({ wind, time }: Atmosphere, fine = false) => {
	const make = (name: string, before: ((shader: Shader) => void)[] = [], after: ((shader: Shader) => void)[] = []) => ({
		...skins(name, () => new THREE.MeshPhongMaterial({ vertexColors: true, shininess: 38, specular: 0x9aa4a8 }), wind, ...before, ...after),
		shadow: patched(new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, side: THREE.FrontSide }), wind, ...before),
	})
	const grain = (fine ? fineGrain : grained)(time)
	const hurt = (name: string, amount: number) => make(name, [crooked(amount)], [battered, grain])
	/** Intatta, danneggiata, messa molto male. Solo le navi rovinate pagano il costo dei loro danni. */
	return [make('navi', [], [grain]), hurt('navi danneggiate', 0.4), hurt('navi in fiamme', 1)]
}
