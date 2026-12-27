import * as THREE from 'three'
import type { BeastId } from '../sim/types'
import { BONES, LINKS, type BeastRig } from './beastRig'
import { patched, type Atmosphere, type Shader } from './materials'
import { skins } from './shipMaterial'

/** Come nuota un mostro lungo: quanto si piega, quante onde ha addosso e la metà della sua lunghezza. */
interface Swim {
	amp: number
	wave: number
	long: number
}

/** La pelle di un mostro: che rilievo ha, quanto è profondo, e di che colore sono le macchie. */
interface Hide {
	relief: 'scales' | 'warts' | 'creases'
	/** Quante volte si ripete il disegno in dieci unità di mondo. */
	fine: number
	depth: number
	spots: number
	/** Quante macchie ha, da 0 a 1. */
	spotted: number
	/** Cielo che si specchia sui bordi. */
	sheen: number
	swim?: Swim
}

const HIDES: Record<BeastId, Hide> = {
	crab: { relief: 'warts', fine: 1.05, depth: 1, spots: 0x6a1a10, spotted: 0.55, sheen: 0.2 },
	shark: { relief: 'creases', fine: 0.9, depth: 0.7, spots: 0x22333f, spotted: 0.6, sheen: 0.3, swim: { amp: 0.6, wave: 0.42, long: 6 } },
	octopus: { relief: 'warts', fine: 1.1, depth: 0.85, spots: 0x3c1140, spotted: 0.7, sheen: 0.3 },
	jelly: { relief: 'creases', fine: 0.7, depth: 0.15, spots: 0x9be8f4, spotted: 0.2, sheen: 0.85 },
	angler: { relief: 'warts', fine: 1.3, depth: 1, spots: 0x120d1c, spotted: 0.6, sheen: 0.35, swim: { amp: 0.4, wave: 0.4, long: 5 } },
	serpent: { relief: 'scales', fine: 1.25, depth: 0.95, spots: 0x0c3f38, spotted: 0.55, sheen: 0.3, swim: { amp: 0.75, wave: 0.62, long: 9 } },
	kraken: { relief: 'warts', fine: 0.75, depth: 1, spots: 0x2a070b, spotted: 0.75, sheen: 0.25 },
}

const SKIN = 256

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

export const fold = (v: number, n: number) => ((v % n) + n) % n

/** Altezza della pelle, da 0 a 1, che si ripete senza giunte. */
const RELIEFS: Record<Hide['relief'], () => (u: number, v: number) => number> = {
	/** Scaglie a file sfalsate, ognuna sopra quella sotto. */
	scales: () => {
		const [grain, n] = [repeating(64), 22]
		const tone = Array.from({ length: n * n }, Math.random)
		return (u, v) => {
			let high = 0
			for (const back of [0, 1]) {
				const row = Math.floor(v * n) - back
				const x = u * n + (fold(row, 2) ? 0.5 : 0)
				const [dx, dy] = [x - Math.floor(x) - 0.5, v * n - row]
				const inside = 1 - Math.hypot(dx * 1.75, dy * 0.72)
				if (inside <= 0) continue
				// Quella davanti copre, e il bordo libero è il più alto.
				high = 0.25 + Math.min(1, inside * 6) * (0.3 + 0.4 * dy * 0.7) + tone[fold(row, n) * n + fold(Math.floor(x), n)] * 0.14
				if (Math.abs(dx) < 0.07) high += 0.07
				break
			}
			return high + (grain(u, v) - 0.5) * 0.12
		}
	},
	/** Bitorzoli grandi e piccoli, fitti come sul dorso di un rospo. */
	warts: () => {
		const layers = [9, 23].map(n => ({ n, dots: Array.from({ length: n * n }, () => [Math.random(), Math.random(), Math.random()]) }))
		const [grain, folds] = [repeating(80), repeating(7)]
		return (u, v) => {
			let high = 0.25 + folds(u, v) * 0.2
			for (const { n, dots } of layers) {
				const [i, j] = [Math.floor(u * n), Math.floor(v * n)]
				for (let b = -1; b <= 1; b++)
					for (let a = -1; a <= 1; a++) {
						const [x, y, size] = dots[fold(j + b, n) * n + fold(i + a, n)]
						const r = 0.2 + size * 0.42
						const near = Math.hypot(u * n - i - a - x, v * n - j - b - y) / r
						if (near < 1) high = Math.max(high, 0.3 + Math.sqrt(1 - near * near) * (n < 12 ? 0.6 : 0.36))
					}
			}
			return high + (grain(u, v) - 0.5) * 0.12
		}
	},
	/** Pelle tesa, con pieghe lunghe e sottili. */
	creases: () => {
		const [wide, long, grain] = [repeating(6), repeating(14), repeating(96)]
		return (u, v) => {
			const bent = v + (wide(u, v) - 0.5) * 0.12
			const line = Math.abs(long(u, fold(bent * 3, 1)) - 0.5) * 2
			return 0.45 + Math.min(0.35, line * 1.5) + (grain(u, v) - 0.5) * 0.3
		}
	},
}

const textures = new Map<string, THREE.DataTexture>()

/** Pendenza nei due versi, altezza e macchie della pelle. */
function skinTexture(relief: Hide['relief']) {
	const known = textures.get(relief)
	if (known) return known
	const shape = RELIEFS[relief]()
	const height = Float32Array.from({ length: SKIN * SKIN }, (_, i) => shape((i % SKIN) / SKIN, Math.floor(i / SKIN) / SKIN))
	const at = (x: number, y: number) => height[(y & (SKIN - 1)) * SKIN + (x & (SKIN - 1))]
	const octaves = [5, 11, 24, 60].map((n, k) => ({ at: repeating(n), k: 0.55 ** k }))
	const whole = octaves.reduce((sum, o) => sum + o.k, 0)
	const data = new Uint8Array(SKIN * SKIN * 4)
	const byte = (v: number) => Math.max(0, Math.min(255, v * 255))
	for (let y = 0; y < SKIN; y++)
		for (let x = 0; x < SKIN; x++) {
			const spots = octaves.reduce((sum, o) => sum + o.at(x / SKIN, y / SKIN) * o.k, 0) / whole
			data.set([byte(0.5 + (at(x + 1, y) - at(x - 1, y)) * 1.1), byte(0.5 + (at(x, y + 1) - at(x, y - 1)) * 1.1), byte(at(x, y)), byte(spots)], (y * SKIN + x) * 4)
		}
	const texture = new THREE.DataTexture(data, SKIN, SKIN, THREE.RGBAFormat)
	texture.wrapS = texture.wrapT = THREE.RepeatWrapping
	// Come nel mare: da vicino si vedono i quadretti, piccoli, da lontano tutto si fonde.
	texture.magFilter = THREE.NearestFilter
	texture.minFilter = THREE.LinearMipmapLinearFilter
	texture.generateMipmaps = true
	texture.needsUpdate = true
	textures.set(relief, texture)
	return texture
}

const MOVES = `
attribute vec4 aRig;
attribute vec4 aCurve;
uniform mat4 uBones[${BONES}];
uniform highp sampler2D uArms;
vec3 linkAt(int row, int i) { return texelFetch(uArms, ivec2(clamp(i, 0, ${LINKS - 1}), row), 0).xyz; }
/** Bocche e chele girano sulle loro ossa, le braccia seguono la loro catena di punti. */
void pose(inout vec3 p, inout vec3 n) {
	bool arm = aRig.x > 0.5;
	if (arm) p = aCurve.yzw;
	if (aRig.z > 0.0) {
		mat4 bone = uBones[int(aRig.y + 0.5)];
		p = mix(p, (bone * vec4(p, 1.0)).xyz, aRig.z);
		n = normalize(mix(n, mat3(bone) * n, aRig.z));
	}
	if (aRig.w > 0.0) {
		p = mix(p, (uBones[0] * vec4(p, 1.0)).xyz, aRig.w);
		n = normalize(mix(n, mat3(uBones[0]) * n, aRig.w));
	}
	if (!arm) return;
	int row = int(aRig.x - 0.5) * 2;
	float s = aCurve.x * ${LINKS - 1}.0;
	int i = min(${LINKS - 2}, int(s));
	float u = s - float(i);
	vec3 a = linkAt(row, i - 1), b = linkAt(row, i), c = linkAt(row, i + 1), d = linkAt(row, i + 2);
	vec3 k1 = c - a, k2 = 2.0 * a - 5.0 * b + 4.0 * c - d, k3 = 3.0 * b - a - 3.0 * c + d;
	vec3 at = 0.5 * (2.0 * b + (k1 + (k2 + k3 * u) * u) * u);
	vec3 ahead = normalize(k1 + (2.0 * k2 + 3.0 * k3 * u) * u + vec3(0.0, 0.00001, 0.0));
	vec3 side = mix(linkAt(row + 1, i), linkAt(row + 1, i + 1), u);
	side = normalize(side - ahead * dot(side, ahead));
	vec3 back = cross(ahead, side);
	p = at + side * p.x + back * p.y + ahead * p.z;
	n = side * n.x + back * n.y + ahead * n.z;
}
attribute vec3 aStuff;
attribute vec3 aSway;
uniform float uTime;
uniform float uStroke;
uniform float uBend;
uniform float uPhase;
uniform vec3 uSwim;
varying vec3 vRest;
varying vec3 vRestNormal;
varying vec3 vStuff;
varying float vHigh;
/** Chi è lungo nuota dalla testa alla coda, gli arti si attorcigliano ognuno per conto suo, l'onda corre verso la punta. */
vec3 moved(vec3 p) {
	float tail = clamp(0.5 - p.z / uSwim.z * 0.5, 0.0, 1.0);
	float bow = p.z * uSwim.y + uStroke;
	vec2 out2 = normalize(p.xz + vec2(0.0001, 0.0));
	float beat = uTime * 0.9 + uPhase + aSway.y;
	float curl = sin(beat - aSway.z * 3.6) + 0.45 * sin(beat * 1.7 - aSway.z * 6.0);
	p.xz += vec2(-out2.y, out2.x) * curl * aSway.x;
	p.xz += out2 * sin(beat * 0.7 - aSway.z * 2.8 + 1.3) * aSway.x * 0.55;
	p.y += sin(beat * 0.8 - aSway.z * 3.2) * aSway.x * 0.6;
	p.x += sin(bow) * uSwim.x * (0.15 + tail) + uBend * tail * tail * uSwim.z;
	p.y += sin(p.z * uSwim.y * 0.8 + uStroke) * uSwim.x * 0.45 * tail;
	return p;
}`

const SKIN_FIELD = `
varying vec3 vRest;
varying vec3 vRestNormal;
varying vec3 vStuff;
varying float vHigh;
uniform sampler2D uSkin;
uniform vec4 uHide;
uniform vec3 uSpots;
uniform mat3 normalMatrix;
uniform float uSeaTime;`

/** Il corpo sotto il pelo dell'acqua: si vede attraverso il mare, sempre meno verso il fondo. */
const SUNKEN = `
	#include <opaque_fragment>
	float deep = max(0.0, -vHigh);
	gl_FragColor.rgb = mix(gl_FragColor.rgb * vec3(0.45, 0.85, 0.95), vec3(0.010, 0.120, 0.190), 1.0 - exp(-deep * 0.75));
	float ring = 1.0 - smoothstep(0.10, 0.22, deep + (sideY.a - 0.5) * 0.9 + 0.08 * sin(uSeaTime * 1.8 + vRest.x * 1.1));
	gl_FragColor.rgb = mix(gl_FragColor.rgb, vec3(0.62, 0.86, 0.88), ring * 0.7);
	gl_FragColor.a = opacity * max(smoothstep(0.0, 0.12, deep) * 0.78 * exp(-deep * 0.38), ring * 0.8);`

export const prepareSkin = (kind: BeastId) => void skinTexture(HIDES[kind].relief)

export function createBeastMaterials(atmosphere: Atmosphere, kind: BeastId, phase: number, rig: BeastRig) {
	const { relief, fine, depth, spots, spotted, sheen, swim } = HIDES[kind]
	const uniforms = {
		uTime: atmosphere.time,
		uSeaTime: atmosphere.time,
		uBones: { value: rig.bones },
		uArms: { value: rig.arms },
		uStroke: { value: 0 },
		uBend: { value: 0 },
		uPhase: { value: phase },
		uSwim: { value: swim ? new THREE.Vector3(swim.amp, swim.wave, swim.long) : new THREE.Vector3(0, 0, 10) },
		uSkin: { value: skinTexture(relief) },
		uHide: { value: new THREE.Vector4(fine / 10, depth, spotted, sheen) },
		uSpots: { value: new THREE.Color(spots) },
	}
	const move = (shader: Shader) => {
		Object.assign(shader.uniforms, uniforms)
		shader.vertexShader = shader.vertexShader
			.replace('#include <common>', `#include <common>\n${MOVES}`)
			.replace('#include <beginnormal_vertex>', 'vec3 objectNormal = normal; { vec3 there = position; pose(there, objectNormal); }')
			.replace(
				'#include <begin_vertex>',
				`vec3 transformed = position;
				vec3 aside = normal;
				pose(transformed, aside);
				transformed = moved(transformed);
				vRest = aRig.x > 0.5 ? aCurve.yzw + vec3(0.0, 0.0, aCurve.x * 9.0 + aRig.x * 3.7) : position;
				vRestNormal = normal;
				vStuff = aStuff;
				vHigh = (modelMatrix * vec4(transformed, 1.0)).y;`,
			)
	}
	const hide = (shader: Shader) => {
		shader.fragmentShader = shader.fragmentShader
			.replace('#include <common>', `#include <common>\n${SKIN_FIELD}`)
			.replace(
				'#include <color_fragment>',
				`#include <color_fragment>
				// Lo stesso disegno steso dai tre lati, così non si stira mai.
				vec3 facing = pow(abs(normalize(vRestNormal)), vec3(4.0));
				facing /= facing.x + facing.y + facing.z;
				vec4 sideX = texture2D(uSkin, vRest.zy * uHide.x);
				vec4 sideY = texture2D(uSkin, vRest.xz * uHide.x);
				vec4 sideZ = texture2D(uSkin, vRest.xy * uHide.x);
				vec4 pelt = sideX * facing.x + sideY * facing.y + sideZ * facing.z;
				float spot = smoothstep(0.50, 0.60, pelt.a + (uHide.z - 0.5) * 0.25) * min(1.0, vStuff.x * 1.5) * uHide.z;
				diffuseColor.rgb = mix(diffuseColor.rgb, uSpots, spot * 0.75);
				diffuseColor.rgb *= mix(1.0, 0.34 + pelt.b * 1.25, min(1.0, uHide.y * vStuff.x));
				// Vicino all'acqua la pelle è bagnata: più scura e più lucida.
				float wet = 1.0 - smoothstep(0.1, 1.5, vHigh + (pelt.a - 0.5) * 1.2);
				diffuseColor.rgb *= 1.0 - wet * 0.32;
				// La schiuma sale e scende lungo il corpo.
				float lap = vHigh - 0.10 - 0.16 * sin(uSeaTime * 1.8 + vRest.x * 1.1 + vRest.z * 0.8) - (sideY.a - 0.5) * 1.3;
				float froth = 1.0 - smoothstep(0.0, 0.10, lap);
				diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.72, 0.90, 0.90), froth * 0.8 * step(0.0, vHigh));`,
			)
			.replace('#include <specularmap_fragment>', 'float specularStrength = vStuff.y * mix(0.8, 0.06 + pelt.b * pelt.b * 0.85, min(1.0, vStuff.x)) * (1.0 + wet * 0.7) * (1.0 - spot * 0.6) * (1.0 - froth);')
			.replace(
				'#include <normal_fragment_maps>',
				`vec3 rough = vec3(0.0, sideX.y - 0.5, sideX.x - 0.5) * facing.x + vec3(sideY.x - 0.5, 0.0, sideY.y - 0.5) * facing.y + vec3(sideZ.x - 0.5, sideZ.y - 0.5, 0.0) * facing.z;
				normal = normalize(normal - normalMatrix * rough * 2.6 * uHide.y * vStuff.x);`,
			)
			.replace(
				'#include <emissivemap_fragment>',
				`float rim = 1.0 - abs(normal.z);
				totalEmissiveRadiance += vec3(0.34, 0.56, 0.68) * rim * rim * rim * uHide.w * min(1.2, vStuff.y + 0.3);
				totalEmissiveRadiance += diffuseColor.rgb * vStuff.z;`,
			)
	}
	const sink = (shader: Shader) => {
		shader.vertexShader = shader.vertexShader.replace(
			'#include <project_vertex>',
			`// L'acqua che si muove spezza i contorni di ciò che copre.
			transformed.xz += vec2(sin(position.z * 2.6 + uTime * 1.7), cos(position.x * 2.6 + uTime * 1.4)) * 0.09 * smoothstep(0.0, -0.8, vHigh);
			#include <project_vertex>`,
		)
		shader.fragmentShader = shader.fragmentShader.replace('#include <opaque_fragment>', SUNKEN)
	}
	const wet = () => new THREE.MeshPhongMaterial({ vertexColors: true, shininess: 46, specular: 0x8398a2 })
	const sunken = patched(wet(), move, hide, sink)
	// Si disegna dopo il mare e prima di tutto il resto, solo dove il mare gli sta davanti.
	Object.assign(sunken, { name: 'mostri sott\'acqua', blending: THREE.CustomBlending, depthFunc: THREE.GreaterDepth, depthWrite: false })
	return {
		...skins('mostri', wet, move, hide),
		sunken,
		shadow: patched(new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, side: THREE.FrontSide }), move),
		uniforms,
	}
}
export type BeastMaterials = ReturnType<typeof createBeastMaterials>
