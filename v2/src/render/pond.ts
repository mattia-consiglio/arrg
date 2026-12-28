import * as THREE from 'three'
import { SKIN, SPAN, type IslandMaterials } from './islandSkin'

/** Il laghetto di una sorgente: attorno all'origine, più largo lungo `x`. */
export const POND = {
	/** Quanto dista la riva dal centro in una direzione. */
	shore: (a: number) => 4.4 + Math.sin(a * 2 + 1) * 0.6 + Math.sin(a * 3) * 0.45,
	wide: 1.15,
	/** Il pelo dell'acqua, appena sopra il prato: i sassi della riva lo contengono. */
	level: 0.2,
}
const AROUND = 56
const RINGS = 5

let shape: THREE.BufferGeometry | null = null
function surface() {
	if (shape) return shape
	const positions = [0, POND.level, 0]
	const index: number[] = []
	for (let r = 1; r <= RINGS; r++)
		for (let i = 0; i < AROUND; i++) {
			const a = (i / AROUND) * Math.PI * 2
			// L'orlo finisce sotto i sassi.
			const far = POND.shore(a) * (r / RINGS) * 1.03
			positions.push(Math.sin(a) * far * POND.wide, POND.level, Math.cos(a) * far)
			const [here, next] = [i, (i + 1) % AROUND].map(k => 1 + (r - 1) * AROUND + k)
			if (r === 1) index.push(0, here, next)
			else index.push(here - AROUND, here, next, here - AROUND, next, next - AROUND)
		}
	shape = new THREE.BufferGeometry()
	shape.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
	shape.setAttribute('normal', new THREE.Float32BufferAttribute(positions.map((_, i) => (i % 3 === 1 ? 1 : 0)), 3))
	shape.setIndex(index)
	return shape
}

/** L'acqua del laghetto. Il fondale non esiste: è disegnato più in basso della superficie, spostato di quanto la luce si piega. */
export const POND_VERTEX = {
	common: 'varying vec2 vPond;\nvarying vec3 vEye;',
	begin: `vPond = position.xz;
	// La camera è lontana e ortogonale: guarda ogni punto dalla stessa parte.
	vEye = normalize(transpose(mat3(modelMatrix)) * vec3(viewMatrix[0][2], viewMatrix[1][2], viewMatrix[2][2]));`,
}

const layer = (name: 'gravel' | 'sand', at: string, size: number) => `texture(uRelief, vec3((${at}) * ${(size / SPAN[name]).toFixed(3)}, ${SKIN[name].toFixed(1)}))`

export const POND_COMMON = `
varying vec2 vPond;
varying vec3 vEye;
/** Da 0 sulla riva a 1 dove è più fondo. */
float hollow(vec2 p) {
	p.x /= ${POND.wide.toFixed(2)};
	float a = atan(p.x, p.y);
	float shore = 4.4 + sin(a * 2.0 + 1.0) * 0.6 + sin(a * 3.0) * 0.45;
	float k = length(p) / shore;
	return smoothstep(1.0, 0.25, k) * 0.8 + 0.2 * smoothstep(1.0, 0.8, k);
}
/** Cerchi che si allargano da un punto e si spengono: pendenza nei due versi. \`t\` va da 0 a 1. */
vec2 ring(vec2 p, vec2 from, float t, float reach) {
	vec2 d = p - from;
	float r = length(d);
	float front = r - t * reach;
	return d / max(r, 0.05) * sin(front * 11.0) * exp(-front * front * 5.0) * (1.0 - t) * smoothstep(0.0, 0.08, t);
}
/** Una rete di luce che si muove, come quella che il sole disegna sul fondo. */
float caustic(vec2 p, float t) {
	vec2 q = p + vec2(seaNoise(p * 1.1 + t * 0.35), seaNoise(p * 1.1 - t * 0.3 + 7.0)) * 1.1;
	float a = abs(seaNoise(q * 1.7 + t * 0.22) - 0.5), b = abs(seaNoise(q * 1.7 - t * 0.2 + 13.0) - 0.5);
	return pow(1.0 - min(1.0, min(a, b) * 4.5), 3.0);
}
/** Un pesce che nuota in tondo: 1 dentro la sua sagoma. */
float fish(vec2 p, float t, vec2 middle, vec2 round, float size) {
	vec2 at = middle + vec2(sin(t), cos(t * 0.83)) * round;
	vec2 way = normalize(vec2(cos(t), -0.83 * sin(t * 0.83)) * round + 0.001);
	vec2 d = p - at;
	float along = dot(d, way) / size;
	// La coda ondeggia più della testa.
	float across = dot(d, vec2(-way.y, way.x)) / size + sin(t * 22.0 + along * 4.0) * 0.09 * (0.5 - along);
	float body = 0.21 * sqrt(max(0.0, 1.0 - along * along)) * smoothstep(-1.2, 0.2, along);
	float tail = step(-1.35, along) * step(along, -0.75) * (-0.7 - along) * 0.45;
	float wide = max(body, tail);
	return smoothstep(0.0, 0.05, wide) * (1.0 - smoothstep(-0.03, 0.03, abs(across) - wide));
}`

export const pondColor = () => `
	vec2 slope = vec2(0.0);
	float calm = uTime * 0.6;
	// Un filo di vento, e i cerchi: la sorgente che ribolle, chi attinge, un pesce che viene a galla.
	vec4 airA = ${layer('sand', 'vPond + vec2(calm * 0.42, calm * 0.2)', 2.6)};
	vec4 airB = ${layer('sand', 'vPond.yx * vec2(1.0, -1.0) - vec2(calm * 0.24, -calm * 0.3) + 3.7', 1.7)};
	float breeze = smoothstep(0.25, 0.75, seaNoise(vPond * 0.32 - uTime * 0.09));
	slope += (airA.xy - 0.5 + (airB.yx - 0.5)) * (0.25 + 0.75 * breeze);
	slope += (vec2(seaNoise(vPond * 2.3 + calm), seaNoise(vPond * 2.3 - calm + 5.0)) - 0.5) * 0.35;
	slope += ring(vPond, vec2(-2.9, -1.6), fract(uTime * 0.45), 1.9) * 0.55 + ring(vPond, vec2(-2.9, -1.6), fract(uTime * 0.45 + 0.5), 1.9) * 0.55;
	float turn = floor(uTime * 0.19);
	slope += ring(vPond, (vec2(seaHash(vec2(turn, 3.0)), seaHash(vec2(turn, 8.0))) - 0.5) * vec2(6.0, 4.6), fract(uTime * 0.19), 3.2) * 0.9;

	// Il raggio entra nell'acqua, si piega e tocca il fondo più in là: due passi bastano a trovarlo.
	vec2 lean = -vEye.xz / max(vEye.y, 0.3) * 0.62 + slope * 0.35;
	float deep = hollow(vPond) * 1.5;
	deep = hollow(vPond + lean * deep) * 1.5;
	#ifdef USE_SHADOWMAP
	deep = (deep + hollow(vPond + lean * deep) * 1.5) * 0.5;
	#endif
	vec2 bed = vPond + lean * deep;
	vec4 gravel = ${layer('gravel', 'bed', 3.4)}, silt = ${layer('sand', 'bed + 1.3', 5.0)};
	float weed = smoothstep(0.5, 0.72, seaNoise(bed * 0.85 + 2.0) + (gravel.a - 0.5) * 0.4) * smoothstep(0.15, 0.6, deep);
	vec3 pebble = mix(vec3(0.40, 0.33, 0.22), vec3(0.26, 0.27, 0.25), smoothstep(0.35, 0.65, seaNoise(bed * 5.0))) * (0.35 + gravel.b * 1.25);
	vec3 floorColor = mix(pebble, vec3(0.34, 0.29, 0.17) * (0.6 + silt.b * 0.8), smoothstep(0.35, 1.0, deep) * 0.75);
	floorColor = mix(floorColor, vec3(0.085, 0.15, 0.045) * (0.5 + gravel.b), weed * 0.8);
	// Più si va giù, più l'acqua si mangia il rosso.
	float path = deep * 1.35;
	#ifdef USE_SHADOWMAP
	float shade = fish(bed + vec2(0.18, 0.22), uTime * 0.31, vec2(0.6, 0.2), vec2(2.4, 1.7), 0.42) + fish(bed + vec2(0.18, 0.22), uTime * 0.24 + 2.0, vec2(-0.6, 0.5), vec2(2.0, 1.9), 0.36);
	floorColor *= 1.0 - 0.45 * min(shade, 1.0);
	floorColor *= 1.0 + caustic(bed, uTime) * 1.5 * smoothstep(0.02, 0.25, deep) * exp(-deep * 0.7);
	#endif
	vec3 through = exp(-path * vec3(1.75, 0.52, 0.62));
	vec3 water = floorColor * through + vec3(0.008, 0.090, 0.098) * (1.0 - exp(-path * 1.1));
	#ifdef USE_SHADOWMAP
	// I pesci nuotano a mezz'acqua, sopra la loro ombra.
	vec2 mid = vPond + lean * min(deep, 0.45);
	water = mix(water, vec3(0.42, 0.15, 0.035), 0.8 * fish(mid, uTime * 0.31, vec2(0.6, 0.2), vec2(2.4, 1.7), 0.42));
	water = mix(water, vec3(0.05, 0.075, 0.06), 0.75 * fish(mid, uTime * 0.24 + 2.0, vec2(-0.6, 0.5), vec2(2.0, 1.9), 0.36));
	water = mix(water, vec3(0.30, 0.29, 0.24), 0.7 * fish(mid, -uTime * 0.27 + 4.0, vec2(0.2, -0.5), vec2(2.9, 1.5), 0.34));
	#endif
	// Il cielo e le nuvole riflessi, rotti dalle increspature. Verso la riva lontana si specchiano erba e sassi.
	vec2 mirror = vPond * 0.24 + slope * 0.7 - uTime * vec2(0.014, 0.008);
	float cloud = smoothstep(0.42, 0.78, seaNoise(mirror) * 0.7 + seaNoise(mirror * 2.7 + 4.0) * 0.3);
	float edge = 1.0 - hollow(vPond);
	float behind = smoothstep(0.35, 0.85, dot(normalize(vPond + 0.001), -normalize(vEye.xz))) * smoothstep(0.35, 0.85, edge + slope.y * 0.5);
	vec3 sky = mix(vec3(0.17, 0.40, 0.56), vec3(0.74, 0.82, 0.85), cloud);
	sky = mix(sky, vec3(0.055, 0.11, 0.035), behind * 0.85);
	float gloss = clamp(0.09 + 0.20 * cloud + dot(slope, -vEye.xz) * 0.55, 0.04, 0.6);
	diffuseColor.rgb = mix(water, sky, gloss);
	// Sulla riva l'acqua è un velo: sassi bagnati e un orlo chiaro che va e viene.
	float lap = hollow(vPond) + (airA.b - 0.5) * 0.03 + sin(uTime * 1.3 + vPond.x * 1.7 + vPond.y) * 0.008;
	diffuseColor.rgb = mix(pebble * 0.55, diffuseColor.rgb, smoothstep(0.02, 0.07, lap));
	diffuseColor.rgb += vec3(0.30, 0.36, 0.34) * smoothstep(0.03, 0.0, abs(lap - 0.07)) * smoothstep(0.3, 0.75, seaNoise(vPond * 1.6 + uTime * 0.25)) * 0.8;`

/** Lo specchio d'acqua di un porto. Riceve ombre, luci, notte e nebbia come il resto dell'isola. */
export function pondMesh({ pond }: IslandMaterials) {
	const mesh = new THREE.Mesh(surface(), pond)
	mesh.receiveShadow = true
	return mesh
}
