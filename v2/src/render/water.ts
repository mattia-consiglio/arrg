import * as THREE from 'three'
import { shoreDistance } from '../sim/path'
import { GATE, GATE_GAP, PITCH, PORTS_EACH, WALL } from '../sim/chart'
import type { SeaInfo, SeaRule } from '../sim/seas'
import type { Island, Point, Port } from '../sim/types'
import { patched, SEA_NOISE, type Atmosphere, type Shader } from './materials'
import { BREAKERS, SURF } from './surfShader'
import type { Terrain } from './terrain'
import type { Step } from './quality'

const MAP = 1136
/** Ogni quanti punti si misura la distanza dalla costa dove non serve essere precisi. */
const LEAP = 8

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

/** Quante righe della texture si calcolano per volta. */
const ROWS = 16

/**
 * Distanza dalla costa in una texture: precisa vicino a riva, per l'acqua bassa e le onde, e grossolana al largo,
 * per il fondale. Poi quanto la costa è di scoglio. Si calcola a fette, per non fermare il gioco.
 */
function* shoreTexture(islands: Island[], terrains: Terrain[], center: Point) {
	const data = new Uint8Array(MAP * MAP * 4)
	const at = (i: number, j: number) => ({ x: center.x + (i / MAP - 0.5) * PITCH, z: center.z + (j / MAP - 0.5) * PITCH })
	// Al largo basta una distanza ogni tanto: in mezzo cambia in modo regolare.
	const wide = MAP / LEAP + 1
	const sparse = new Float32Array(wide * wide)
	for (let k = 0; k < sparse.length; k++) {
		sparse[k] = shoreDistance(islands, at((k % wide) * LEAP, Math.floor(k / wide) * LEAP))
		if (k % (wide * ROWS) === 0) yield
	}
	const roughly = (i: number, j: number) => {
		const [a, b] = [Math.floor(i / LEAP), Math.floor(j / LEAP)]
		const [u, v] = [i / LEAP - a, j / LEAP - b]
		const k = b * wide + a
		return (sparse[k] * (1 - u) + sparse[k + 1] * u) * (1 - v) + (sparse[k + wide] * (1 - u) + sparse[k + wide + 1] * u) * v
	}
	const byte = (v: number) => Math.max(0, Math.min(255, v))
	for (let j = 0; j < MAP; j++) {
		if (j % ROWS === 0) yield
		for (let i = 0; i < MAP; i++) {
			let shore = roughly(i + 0.5, j + 0.5)
			let [edge, rocky] = [shore, 0]
			if (Math.abs(shore) < 26) {
				const p = at(i + 0.5, j + 0.5)
				edge = shore = shoreDistance(islands, p)
				if (shore > -8 && shore < 12) {
					// Vicino a riva conta la costa vera, con le sue insenature, e dove è di scoglio.
					const nearest = terrains.reduce((a, b) => (shoreDistance([b.island], p) < shoreDistance([a.island], p) ? b : a))
					const { inland, cliff } = nearest.coast(p.x, p.z, shore)
					const far = Math.max(0, Math.min(1, (shore - 7) / 5))
					edge = -inland * (1 - far) + shore * far
					rocky = cliff
				}
			}
			const k = (j * MAP + i) * 4
			data[k] = byte(edge * 10 + 40)
			data[k + 1] = byte(shore * 2)
			data[k + 2] = rocky * 255
			data[k + 3] = 255
		}
	}
	return finished(new THREE.DataTexture(data, MAP, MAP, THREE.RGBAFormat))
}

function finished(texture: THREE.DataTexture) {
	texture.magFilter = THREE.LinearFilter
	texture.minFilter = THREE.LinearFilter
	texture.needsUpdate = true
	return texture
}

const STORY_TINTS: [number, number, number][] = [[1, 1, 1], [0.8, 1.12, 0.92], [1.25, 0.88, 1.12]]
const RULE_TINTS: Record<SeaRule, [number, number, number]> = { night: [0.9, 0.85, 1.25], dry: [1.7, 1.12, 0.85], beasts: [0.75, 1.02, 0.7] }

/** I bordi delle coste sulla mappa: tela di vela per i porti del giocatore, vinaccia per quelli nemici. */
const EDGES = { player: 0xf8e6b8, enemy: 0x8a1f4a }
/** Quanto è largo il passaggio da un colore all'altro: differenza in metri tra i due porti più vicini. */
const BLEND = 22
const glsl = (hex: number) => `vec3(${new THREE.Color(hex).toArray().map(v => v.toFixed(4)).join(', ')})`

/** Ciò che l'acqua di tutti i mari ha in comune. */
export class Water {
	readonly time = { value: 0 }
	/** 0 nel gioco, 1 sulla mappa: da lontano le increspature sarebbero rumore. */
	readonly far = { value: 0 }
	private level: Step = 1
	private readonly seas: SeaWater[] = []
	private readonly waves = { value: waveTexture() }
	/** Mare aperto dappertutto, finché non si sa dove sono le coste. */
	private readonly open = finished(new THREE.DataTexture(new Uint8Array([255, 255, 0, 255]), 1, 1, THREE.RGBAFormat))
	/** Il mare oltre l'ultimo muro: sta appena più sotto, e si vede solo dove non ce n'è un altro. */
	readonly beyond: THREE.Mesh

	constructor(private readonly atmosphere: Atmosphere) {
		const plane = new THREE.PlaneGeometry(PITCH * 40, PITCH * 40)
		this.beyond = new THREE.Mesh(plane, patched(new THREE.MeshBasicMaterial({ name: 'mare lontano', color: 0x0c4a66 }), atmosphere.fog))
		this.beyond.rotation.x = -Math.PI / 2
		this.beyond.position.y = -0.3
	}

	/** Il mare di un quadrato del mondo. La costa arriva dopo, con `chart`. */
	sea(center: Point, ports: Port[], sea: SeaInfo) {
		const made = new SeaWater(center, ports, sea, this.atmosphere, { uTime: this.time, uFar: this.far, uWaves: this.waves }, this.open)
		made.setLevel(this.level)
		this.seas.push(made)
		return made
	}

	/** 0 semplice, 1 normale, 2 con creste di schiuma e riflessi del sole. */
	setLevel(level: Step) {
		this.level = level
		for (const sea of this.seas) sea.setLevel(level)
	}
}

/** Il mare: a riva onde che si rompono sull'acqua bassa, al largo onde fitte su un fondale sempre più scuro. */
export class SeaWater {
	readonly mesh: THREE.Mesh
	private readonly material: THREE.Material
	private readonly uniforms

	constructor(private readonly center: Point, private readonly ports: Port[], sea: SeaInfo, atmosphere: Atmosphere, common: Record<string, THREE.IUniform>, open: THREE.Texture) {
		this.uniforms = {
			uShore: { value: open },
			uCenter: { value: new THREE.Vector2(center.x, center.z) },
			/** Ogni mare ha la sua acqua, che verso le mura si fonde con quella accanto. */
			uTint: { value: new THREE.Vector3(...(sea.rule ? RULE_TINTS[sea.rule] : (STORY_TINTS[sea.number - 1] ?? STORY_TINTS[0]))) },
			/** Molo di ogni porto, e 1 se è del giocatore: sulla mappa la sua costa ha un alone. */
			uPorts: { value: ports.map(p => new THREE.Vector3(p.dock.x, p.dock.z, 0)) },
		}
		const material = patched(new THREE.MeshLambertMaterial({ name: 'mare' }), wavesOf({ ...common, ...this.uniforms }), atmosphere.fog)
		this.material = material
		this.mesh = new THREE.Mesh(new THREE.PlaneGeometry(PITCH, PITCH), material)
		this.mesh.rotation.x = -Math.PI / 2
		this.mesh.position.set(center.x, 0, center.z)
		this.mesh.receiveShadow = true
	}

	/** Il livello è scritto nello shader: ciò che non serve non viene nemmeno letto. */
	setLevel(level: Step) {
		if (this.material.defines?.SEA === level) return
		this.material.defines = { ...this.material.defines, SEA: level }
		this.material.needsUpdate = true
	}

	/** Disegna la costa delle isole. */
	*chart(islands: Island[], terrains: Terrain[]) {
		this.uniforms.uShore.value = yield* shoreTexture(islands, terrains, this.center)
	}

	update() {
		this.ports.forEach((port, i) => (this.uniforms.uPorts.value[i].z = port.owner === 'player' ? 1 : 0))
	}
}

const wavesOf = (uniforms: Record<string, THREE.IUniform>) => {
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
				uniform vec2 uCenter;
				uniform float uFar;
				uniform vec3 uTint;
				uniform sampler2D uShore;
				uniform sampler2D uWaves;
				uniform vec3 uPorts[${PORTS_EACH}];
				${SEA_NOISE}
				${SURF}`,
			)
			.replace(
				'#include <color_fragment>',
				`vec2 tile = floor(vSea / 0.6) * 0.6;
				float swell = seaNoise(tile * 0.055 + vec2(uTime * 0.12, uTime * 0.07));
				float ripple = seaNoise(vSea * 0.32 + vec2(-uTime * 0.35, uTime * 0.28));
				vec3 coast = texture2D(uShore, (vSea - uCenter) / ${PITCH.toFixed(1)} + 0.5).rgb;
				float land = (coast.r * 255.0 - 40.0) / 10.0;
				float depth = coast.g * 127.5;
				float rocky = coast.b;
				// Contro le mura l'acqua sbatte come sugli scogli, tranne in mezzo ai varchi.
				vec2 across = abs(vSea - uCenter);
				float brim = ${(PITCH / 2).toFixed(1)} - max(across.x, across.y);
				float wall = max(brim - ${WALL.toFixed(1)}, 0.0);
				float along = min(across.x, across.y);
				float aside = ${GATE.toFixed(1)} - min(along, abs(along - ${GATE_GAP.toFixed(1)}));
				if (aside > 0.0) wall = length(vec2(wall, aside));
				float shore = min(land, wall);
				rocky = max(rocky, step(wall, land));
				vec3 tint = mix(vec3(1.0), uTint, smoothstep(0.0, 70.0, brim));
				// Tre treni di onde che si incrociano: lunghe, medie e increspature.
				vec3 roll = texture2D(uWaves, (vSea + vec2(uTime * 1.5, uTime * 1.0)) / 83.0).rgb;
				vec3 chop = texture2D(uWaves, (vSea.yx * vec2(1.0, -1.0) + vec2(-uTime * 0.9, uTime * 1.3)) / 37.0).rgb;
				#if SEA > 0
				vec3 fine = texture2D(uWaves, (vSea + vec2(uTime * 0.6, -uTime * 0.9)) / 17.0).rgb;
				#else
				vec3 fine = vec3(0.5);
				#endif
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
				vec3 sea = deep * tint;
				#if SEA > 1
				// Con il vento le creste più alte si rompono in schiuma, a chiazze.
				float gusty = smoothstep(0.42, 0.75, swell);
				float cap = smoothstep(0.735, 0.80, crest + (ripple - 0.5) * 0.10) * gusty * open * calm;
				sea = mix(sea, vec3(0.80, 0.91, 0.90), cap * (0.45 + 0.45 * smoothstep(0.35, 0.65, seaNoise(vSea * 2.3 + uTime * 0.3))));
				// Il sole si specchia solo dove l'onda è inclinata nel modo giusto: luccichii che si accendono e si spengono.
				vec2 off = slope - vec2(0.24, 0.40);
				float glint = exp(-dot(off, off) * 70.0) * smoothstep(0.55, 0.85, seaNoise(vSea * 3.1 + vec2(uTime * 1.7, -uTime * 1.3)));
				sea += vec3(0.95, 0.88, 0.68) * glint * 0.75 * open * calm;
				#endif
				if (shore < 19.0) {
					${BREAKERS}
					// Sotto riva il fondo sale: prima turchese, poi verde chiaro, poi si vede la sabbia.
					float seabed = seaNoise(vSea * 0.21) * 0.6 + seaNoise(vSea * 0.55 + 3.0) * 0.4;
					float near = 1.0 - smoothstep(0.0, 14.0, shore + (seabed - 0.5) * 5.0);
					vec3 shallow = mix(vec3(0.050, 0.400, 0.450), vec3(0.150, 0.590, 0.560), smoothstep(0.35, 0.85, near));
					shallow = mix(shallow, vec3(0.420, 0.640, 0.500), smoothstep(0.80, 1.0, near) * (1.0 - rocky));
					shallow = mix(shallow, vec3(0.045, 0.250, 0.270), rocky * 0.6 * smoothstep(0.3, 0.6, seabed));
					// La luce che passa tra le increspature balla sul fondo.
					shallow *= 1.0 + clamp(lit * 0.55 + (crest - 0.5) * 0.7, -0.3, 0.45) * calm;
					sea = mix(deep, shallow, smoothstep(0.0, 1.0, near)) * tint;
					float lively = swelling * calm;
					sea *= 1.0 - trough * lively * 0.26;
					// Il fronte in piedi è sottile: il sole lo attraversa.
					sea = mix(sea, vec3(0.150, 0.660, 0.620) * tint, face * lively * 0.55);
					float spread = max(1.0 - back * 1.5, 0.0);
					float foam = breaking * max(crestLine * (0.55 + 0.45 * smoothstep(0.3, 0.6, seaNoise(vSea * 1.7 - uTime * 0.2))), surfLace(vSea, spread) * 0.8);
					foam = max(foam, crestLine * lively * smoothstep(0.55, 0.8, ripple) * 0.45);
					// L'acqua non sta mai ferma contro la riva, e contro gli scogli ribolle.
					float hit = 1.0 - fract(surfTurn(vSea, uTime));
					float edge = shore - rocky * (0.5 + 1.6 * hit) + (seaNoise(vSea * 1.4 + vec2(uTime * 0.3, -uTime * 0.2)) - 0.5) * 1.1;
					foam = max(foam, smoothstep(0.75, 0.15, edge) * 0.9);
					foam = max(foam, surfLace(vSea + vec2(uTime * 0.12, 0.0), 0.35 + 0.35 * hit) * smoothstep(3.4, 1.0, shore - rocky) * 0.75);
					sea = mix(sea, vec3(0.80, 0.91, 0.90), foam * (0.9 - uFar * 0.35));
				}
				diffuseColor.rgb = sea;
				if (uFar > 0.0) {
					float ours = 1.0e9, theirs = 1.0e9;
					for (int i = 0; i < ${PORTS_EACH}; i++) {
						float d = distance(vSea, uPorts[i].xy);
						if (uPorts[i].z > 0.5) ours = min(ours, d);
						else theirs = min(theirs, d);
					}
					// Dove le due coste si toccano un colore sfuma nell'altro.
					vec3 halo = mix(${glsl(EDGES.enemy)}, ${glsl(EDGES.player)}, smoothstep(-${BLEND.toFixed(1)}, ${BLEND.toFixed(1)}, theirs - ours));
					// A riva il colore è più pieno, ma il mare si vede sempre attraverso.
					float glow = (1.0 - smoothstep(3.0, 17.0, land)) * 0.55 + (1.0 - smoothstep(4.2, 5.8, land)) * 0.21;
					// Mescolati come li vede l'occhio: altrimenti il mare schiarirebbe la vinaccia più della tela.
					vec3 blended = mix(sqrt(diffuseColor.rgb), sqrt(halo), glow * uFar);
					diffuseColor.rgb = blended * blended;
				}
				vec2 fleck = floor(vSea / 0.25) * 0.25;
				vec2 shadowWave = (vec2(
					seaNoise(fleck * 0.9 + vec2(uTime * 0.9, 0.0)),
					seaNoise(fleck * 0.9 + vec2(7.0, uTime * 0.8))
				) - 0.5) * 1.3 / 140.0;`,
			)
			.replace('#include <lights_fragment_begin>', WAVY_SHADOW)
	}
	return waves
}
