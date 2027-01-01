import * as THREE from 'three'

const SIZE = 256
/** Quante unità di mare copre un giro del disegno. */
export const FOAM_SPAN = 11

/**
 * La schiuma vera è una rete: bolle che si aprono, con i bordi bianchi. Rosso è la rete larga,
 * verde quella fitta, blu un rumore morbido. Si ripete senza giunte.
 */
function foamTexture() {
	// Sempre lo stesso caso: con un rumore diverso a ogni apertura, le vele strappate a volte restavano quasi nude.
	let seed = 11
	const chance = () => {
		seed = (seed + 0x6d2b79f5) | 0
		let t = Math.imul(seed ^ (seed >>> 15), 1 | seed)
		t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
		return ((t ^ (t >>> 14)) >>> 0) / 4294967296
	}
	const cells = (n: number) => {
		const dots = Array.from({ length: n * n }, () => [chance(), chance()])
		const fold = (v: number) => ((v % n) + n) % n
		return (u: number, v: number) => {
			const [i, j] = [Math.floor(u * n), Math.floor(v * n)]
			let [first, second] = [9, 9]
			for (let b = -1; b <= 1; b++)
				for (let a = -1; a <= 1; a++) {
					const [x, y] = dots[fold(j + b) * n + fold(i + a)]
					const d = Math.hypot(u * n - i - a - x, v * n - j - b - y)
					if (d < first) [first, second] = [d, first]
					else if (d < second) second = d
				}
			// Vale 1 sul confine tra due bolle, 0 in mezzo.
			return 1 - Math.min(1, second - first)
		}
	}
	const soft = (n: number) => {
		const values = Array.from({ length: n * n }, chance)
		return (u: number, v: number) => {
			const [x, y] = [u * n, v * n]
			const [i, j] = [Math.floor(x), Math.floor(y)]
			const [a, b] = [x - i, y - j].map(t => t * t * (3 - 2 * t))
			const at = (p: number, q: number) => values[(q % n) * n + (p % n)]
			return (at(i, j) * (1 - a) + at(i + 1, j) * a) * (1 - b) + (at(i, j + 1) * (1 - a) + at(i + 1, j + 1) * a) * b
		}
	}
	const [wide, tight, slow, quick] = [cells(9), cells(26), soft(5), soft(17)]
	const data = new Uint8Array(SIZE * SIZE * 4)
	const turn = Math.PI * 2
	for (let y = 0; y < SIZE; y++)
		for (let x = 0; x < SIZE; x++) {
			const [u, v] = [x / SIZE, y / SIZE]
			// Le bolle sono stirate e storte, mai tonde e in fila.
			const [bu, bv] = [(u + 0.03 * Math.sin(v * turn * 2) + 0.012 * Math.sin(v * turn * 7) + 1) % 1, (v + 0.03 * Math.sin(u * turn * 3 + 1) + 0.012 * Math.sin(u * turn * 6) + 1) % 1]
			const cloud = slow(u, v) * 0.6 + quick(u, v) * 0.4
			data.set([wide(bu, bv) * 255, tight(bu, bv) * 255, cloud * 255, 255], (y * SIZE + x) * 4)
		}
	const texture = new THREE.DataTexture(data, SIZE, SIZE, THREE.RGBAFormat)
	texture.wrapS = texture.wrapT = THREE.RepeatWrapping
	texture.magFilter = THREE.LinearFilter
	texture.minFilter = THREE.LinearMipmapLinearFilter
	texture.generateMipmaps = true
	texture.needsUpdate = true
	return texture
}

let shared: THREE.DataTexture | null = null
export const foam = () => (shared ??= foamTexture())

/**
 * Funzioni comuni a scie e acqua attorno agli scafi. `lace` dice quanta schiuma c'è in un punto
 * del mare, `lightOf` come prende la luce una superficie d'acqua che sale e scende.
 */
export const FOAM_FIELD = `
uniform sampler2D uFoam;
uniform float uTime;
/** Schiuma: amount 0 niente, 1 bianco pieno. In mezzo la rete si apre e si consuma. */
float lace(vec2 sea, float amount) {
	vec3 a = texture2D(uFoam, sea / ${FOAM_SPAN.toFixed(1)} + vec2(uTime * 0.012, -uTime * 0.009)).rgb;
	vec3 b = texture2D(uFoam, sea.yx / ${(FOAM_SPAN * 0.61).toFixed(1)} + vec2(-uTime * 0.017, uTime * 0.013)).rgb;
	float net = a.r * 0.46 + b.g * 0.30 + a.b * 0.24;
	float at = 1.02 - clamp(amount, 0.0, 1.3) * 0.88;
	return smoothstep(at, at + 0.16, net) * step(0.001, amount);
}
/** Pendenza sul mare di un'altezza calcolata punto per punto. */
vec2 slopeOf(float high, vec2 sea) {
	vec2 dx = dFdx(sea), dy = dFdy(sea);
	float area = dx.x * dy.y - dx.y * dy.x;
	vec2 d = vec2(dFdx(high), dFdy(high));
	return vec2(d.x * dy.y - d.y * dx.y, d.y * dx.x - d.x * dy.x) / (abs(area) < 1.0e-9 ? 1.0e-9 : area);
}
/** Il versante verso il sole specchia il cielo, l'altro si fa scuro. */
vec4 lightOf(vec2 slope) {
	float lit = -dot(slope, vec2(0.42, 0.90));
	float up = clamp(lit * 1.5, 0.0, 0.85), down = clamp(-lit * 1.3, 0.0, 0.7);
	return up > down ? vec4(0.200, 0.400, 0.460, up) : vec4(0.004, 0.045, 0.110, down);
}
/** Stende un colore sopra un altro, trasparenza compresa. */
vec4 over(vec4 under, vec4 top) {
	float a = top.a + under.a * (1.0 - top.a);
	return vec4((top.rgb * top.a + under.rgb * under.a * (1.0 - top.a)) / max(a, 0.0001), a);
}`
