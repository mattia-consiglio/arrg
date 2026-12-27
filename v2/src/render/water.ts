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

/** Distanza dalla costa in una texture: serve per l'acqua bassa e la schiuma. */
function shoreTexture(islands: Island[], size: number) {
	const data = new Uint8Array(MAP * MAP)
	for (let j = 0; j < MAP; j++)
		for (let i = 0; i < MAP; i++) {
			const p = { x: ((i + 0.5) / MAP - 0.5) * size, z: ((j + 0.5) / MAP - 0.5) * size }
			data[j * MAP + i] = Math.max(0, Math.min(255, shoreDistance(islands, p) * 10 + 40))
		}
	const texture = new THREE.DataTexture(data, MAP, MAP, THREE.RedFormat)
	texture.magFilter = THREE.LinearFilter
	texture.minFilter = THREE.LinearFilter
	texture.needsUpdate = true
	return texture
}

const STORY_TINTS: [number, number, number][] = [[1, 1, 1], [0.8, 1.12, 0.92], [1.25, 0.88, 1.12]]
const RULE_TINTS: Record<SeaRule, [number, number, number]> = { night: [0.9, 0.85, 1.25], dry: [1.7, 1.12, 0.85], beasts: [0.75, 1.02, 0.7] }

/** Il mare: tessere piccole come i cubetti, che cambiano tono con le onde. */
export function createWater(islands: Island[], ports: Port[], size: number, atmosphere: Atmosphere, sea: SeaInfo) {
	const uniforms = {
		uTime: { value: 0 },
		uShore: { value: shoreTexture(islands, size) },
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
				uniform vec3 uPorts[${ports.length}];
				${SEA_NOISE}`,
			)
			.replace(
				'#include <color_fragment>',
				`vec2 tile = floor(vSea / 0.6) * 0.6;
				float swell = seaNoise(tile * 0.055 + vec2(uTime * 0.12, uTime * 0.07));
				float ripple = seaNoise(tile * 0.32 + vec2(-uTime * 0.35, uTime * 0.28));
				float shore = (texture2D(uShore, tile / uSize + 0.5).r * 255.0 - 40.0) / 10.0;
				if (abs(tile.x) > uSize * 0.5 || abs(tile.y) > uSize * 0.5) shore = 20.0;
				vec3 deep = mix(vec3(0.020, 0.170, 0.300), vec3(0.030, 0.260, 0.400), floor(swell * 6.0) / 6.0);
				vec3 shallow = vec3(0.110, 0.560, 0.560);
				float near = 1.0 - smoothstep(0.0, 13.0, shore + ripple * 3.0);
				vec3 sea = mix(deep, shallow, floor(near * 6.0) / 6.0) * uTint;
				sea += step(0.86, ripple * 0.72 + swell * 0.38) * (1.0 - uFar) * vec3(0.035, 0.090, 0.105);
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
