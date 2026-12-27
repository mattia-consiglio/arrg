import * as THREE from 'three'
import { shoreDistance } from '../sim/path'
import type { SeaInfo, SeaRule } from '../sim/seas'
import type { Island, Port } from '../sim/types'
import { patched, SEA_NOISE, type Atmosphere, type Shader } from './materials'

const MAP = 1024

/** Le onde muovono il bordo delle ombre. Una unità di mare è 1/140 della mappa delle ombre. */
const WAVY_SHADOW = THREE.ShaderChunk.lights_fragment_begin.replace(
	'vDirectionalShadowCoord[ i ]',
	'(vDirectionalShadowCoord[ i ] + vec4(shadowWave, 0.0, 0.0))',
)

const WAVES = 256
/** Quanti giri fa ogni onda, per il lungo e per il largo, dentro la texture: numeri interi, così si ripete senza giunte. */
const TRAINS = [
	[2, 3], [3, 1], [-1, 4], [5, 2], [1, 6], [5, 6], [-3, 7], [9, 2], [4, 10], [10, 8], [-5, 13], [15, 3], [8, 17], [18, 12], [-7, 22], [25, 6],
].map(([x, z]) => ({ x, z, phase: Math.random() * 6.28, high: 1 / Math.hypot(x, z) ** 1.05 }))

/** Le onde del mare aperto, mosse dal vento: pendenza nei due versi e altezza. */
function waveTexture() {
	const height = new Float32Array(WAVES * WAVES)
	const turn = (Math.PI * 2) / WAVES
	for (let j = 0; j < WAVES; j++)
		for (let i = 0; i < WAVES; i++) {
			// Le creste ondeggiano invece di correre dritte come righe.
			const [x, z] = [i * turn + 0.13 * Math.sin(j * turn * 2), j * turn + 0.13 * Math.sin(i * turn * 3 + 1)]
			// Punte strette e cavi larghi, come nell'acqua vera.
			for (const w of TRAINS) height[j * WAVES + i] += w.high * (1 - 2 * Math.abs(Math.sin((x * w.x + z * w.z + w.phase) / 2)) ** 1.6)
		}
	const [low, high] = height.reduce(([l, h], v) => [Math.min(l, v), Math.max(h, v)], [Infinity, -Infinity])
	const at = (i: number, j: number) => (height[(j & (WAVES - 1)) * WAVES + (i & (WAVES - 1))] - low) / (high - low)
	const slope = (d: number) => Math.max(0, Math.min(255, 127.5 + d * 1100))
	const data = new Uint8Array(WAVES * WAVES * 4)
	for (let j = 0; j < WAVES; j++)
		for (let i = 0; i < WAVES; i++)
			data.set([slope(at(i + 1, j) - at(i - 1, j)), slope(at(i, j + 1) - at(i, j - 1)), at(i, j) * 255, 255], (j * WAVES + i) * 4)
	const texture = new THREE.DataTexture(data, WAVES, WAVES, THREE.RGBAFormat)
	texture.wrapS = texture.wrapT = THREE.RepeatWrapping
	// Da vicino si vedono i quadretti, piccoli. Da lontano le onde si fondono invece di sfarfallare.
	texture.magFilter = THREE.NearestFilter
	texture.minFilter = THREE.LinearMipmapLinearFilter
	texture.generateMipmaps = true
	texture.needsUpdate = true
	return texture
}

/** Distanza dalla costa in una texture: precisa vicino a riva, per l'acqua bassa e la schiuma, e grossolana al largo, per il fondale. */
function shoreTexture(islands: Island[], size: number) {
	const data = new Uint8Array(MAP * MAP * 2)
	for (let j = 0; j < MAP; j++)
		for (let i = 0; i < MAP; i++) {
			const p = { x: ((i + 0.5) / MAP - 0.5) * size, z: ((j + 0.5) / MAP - 0.5) * size }
			const shore = shoreDistance(islands, p)
			data[(j * MAP + i) * 2] = Math.max(0, Math.min(255, shore * 10 + 40))
			data[(j * MAP + i) * 2 + 1] = Math.max(0, Math.min(255, shore * 2))
		}
	const texture = new THREE.DataTexture(data, MAP, MAP, THREE.RGFormat)
	texture.magFilter = THREE.LinearFilter
	texture.minFilter = THREE.LinearFilter
	texture.needsUpdate = true
	return texture
}

const STORY_TINTS: [number, number, number][] = [[1, 1, 1], [0.8, 1.12, 0.92], [1.25, 0.88, 1.12]]
const RULE_TINTS: Record<SeaRule, [number, number, number]> = { night: [0.9, 0.85, 1.25], dry: [1.7, 1.12, 0.85], beasts: [0.75, 1.02, 0.7] }

/** Il mare: a riva tessere piccole come i cubetti, al largo onde fitte su un fondale sempre più scuro. */
export function createWater(islands: Island[], ports: Port[], size: number, atmosphere: Atmosphere, sea: SeaInfo) {
	const uniforms = {
		uTime: { value: 0 },
		uShore: { value: shoreTexture(islands, size) },
		uWaves: { value: waveTexture() },
		uSize: { value: size },
		/** 0 nel gioco, 1 sulla mappa: da lontano le increspature sarebbero rumore. */
		uFar: { value: 0 },
		/** Ogni mare ha la sua acqua. */
		uTint: { value: new THREE.Vector3(...(sea.rule ? RULE_TINTS[sea.rule] : (STORY_TINTS[sea.number - 1] ?? STORY_TINTS[0]))) },
		/** Molo di ogni porto, e 1 se è del giocatore: sulla mappa la sua costa ha un alone. */
		uPorts: { value: ports.map(p => new THREE.Vector3(p.dock.x, p.dock.z, 0)) },
	}
	const waves = (shader: Shader) => {
		Object.assign(shader.uniforms, uniforms)
		shader.vertexShader = shader.vertexShader
			.replace('#include <common>', '#include <common>\nvarying vec2 vSea;')
			.replace('#include <begin_vertex>', '#include <begin_vertex>\nvSea = (modelMatrix * vec4(position, 1.0)).xz;')
		shader.fragmentShader = shader.fragmentShader
			.replace(
				'#include <common>',
				`#include <common>
				varying vec2 vSea;
				uniform float uTime;
				uniform float uSize;
				uniform float uFar;
				uniform vec3 uTint;
				uniform sampler2D uShore;
				uniform sampler2D uWaves;
				uniform vec3 uPorts[${ports.length}];
				${SEA_NOISE}`,
			)
			.replace(
				'#include <color_fragment>',
				`vec2 tile = floor(vSea / 0.6) * 0.6;
				float swell = seaNoise(tile * 0.055 + vec2(uTime * 0.12, uTime * 0.07));
				float ripple = seaNoise(tile * 0.32 + vec2(-uTime * 0.35, uTime * 0.28));
				float shore = (texture2D(uShore, tile / uSize + 0.5).r * 255.0 - 40.0) / 10.0;
				float depth = texture2D(uShore, vSea / uSize + 0.5).g * 127.5;
				if (abs(tile.x) > uSize * 0.5 || abs(tile.y) > uSize * 0.5) { shore = 20.0; depth = 127.5; }
				// Tre treni di onde che si incrociano: lunghe, medie e increspature.
				vec3 roll = texture2D(uWaves, (vSea + vec2(uTime * 1.5, uTime * 1.0)) / 83.0).rgb;
				vec3 chop = texture2D(uWaves, (vSea.yx * vec2(1.0, -1.0) + vec2(-uTime * 0.9, uTime * 1.3)) / 37.0).rgb;
				vec3 fine = texture2D(uWaves, (vSea + vec2(uTime * 0.6, -uTime * 0.9)) / 17.0).rgb;
				vec2 slope = (roll.xy - 0.5) * 1.0 + (vec2(-chop.y, chop.x) - vec2(-0.5, 0.5)) * 0.8 + (fine.xy - 0.5) * 0.4;
				float crest = roll.z * 0.5 + chop.z * 0.32 + fine.z * 0.18;
				float open = smoothstep(5.0, 24.0, shore + depth * 0.2);
				float calm = 1.0 - uFar * 0.75;
				// Il versante verso il sole è chiaro, quello opposto lascia vedere il fondo.
				float lit = dot(slope, vec2(0.42, 0.90));
				vec3 deep = mix(vec3(0.026, 0.225, 0.355), vec3(0.008, 0.085, 0.190), smoothstep(8.0, 85.0, depth + (swell - 0.5) * 14.0));
				deep *= 1.0 + clamp(lit * 1.25 + (crest - 0.5) * 0.9, -0.5, 0.8) * open * calm;
				// Dove l'onda è sottile la luce la attraversa, sulle pendenze giuste si specchia il cielo.
				deep += vec3(0.010, 0.085, 0.090) * smoothstep(0.52, 0.80, crest) * open * calm;
				deep += vec3(0.24, 0.35, 0.39) * smoothstep(0.36, 0.80, lit) * open * calm;
				vec3 shallow = vec3(0.110, 0.560, 0.560);
				float near = 1.0 - smoothstep(0.0, 13.0, shore + ripple * 3.0);
				vec3 sea = mix(deep, shallow, floor(near * 6.0) / 6.0) * uTint;
				float wave = sin(shore * 1.5 - uTime * 1.3 + swell * 5.0);
				float foam = step(shore, 4.2) * step(0.72, wave + ripple * 0.35);
				foam = max(foam, step(shore + ripple * 1.6, 1.4));
				diffuseColor.rgb = mix(sea, vec3(0.86, 0.95, 0.93), foam * 0.8);
				if (uFar > 0.0) {
					float nearest = 1.0e9, mine = 0.0;
					for (int i = 0; i < ${ports.length}; i++) {
						float d = distance(tile, uPorts[i].xy);
						if (d < nearest) { nearest = d; mine = uPorts[i].z; }
					}
					vec3 halo = mix(vec3(0.75, 0.10, 0.05), vec3(0.10, 0.85, 0.22), mine);
					float glow = (1.0 - smoothstep(3.0, 17.0, shore)) * 0.55 + step(shore, 5.0) * 0.35;
					diffuseColor.rgb = mix(diffuseColor.rgb, halo, glow * uFar);
				}
				vec2 fleck = floor(vSea / 0.25) * 0.25;
				vec2 shadowWave = (vec2(
					seaNoise(fleck * 0.9 + vec2(uTime * 0.9, 0.0)),
					seaNoise(fleck * 0.9 + vec2(7.0, uTime * 0.8))
				) - 0.5) * 1.3 / 140.0;`,
			)
			.replace('#include <lights_fragment_begin>', WAVY_SHADOW)
	}
	const material = patched(new THREE.MeshLambertMaterial(), waves, atmosphere.fog)
	const mesh = new THREE.Mesh(new THREE.PlaneGeometry(size * 3, size * 3), material)
	mesh.rotation.x = -Math.PI / 2
	mesh.receiveShadow = true
	return { mesh, uniforms }
}
