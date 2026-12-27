import * as THREE from 'three'

const MAX = 420
const GRAVITY = 15

const VERTEX = `
attribute vec4 aFrom;
attribute vec4 aVel;
attribute vec4 aShape;
attribute vec4 aTint;
uniform float uTime;
varying vec3 vColor;
mat3 spin(vec3 a, float t) {
	float s = sin(t), c = cos(t), o = 1.0 - c;
	return mat3(o * a.x * a.x + c, o * a.x * a.y + a.z * s, o * a.z * a.x - a.y * s, o * a.x * a.y - a.z * s, o * a.y * a.y + c, o * a.y * a.z + a.x * s, o * a.z * a.x + a.y * s, o * a.y * a.z - a.x * s, o * a.z * a.z + c);
}
void main() {
	float t = uTime - aFrom.w;
	float life = aVel.w;
	if (t < 0.0 || t >= life) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
	// Quando tocca l'acqua smette di volare: il legno galleggia, si adagia e poi affonda.
	float fall = (aVel.y + sqrt(aVel.y * aVel.y + ${(2 * GRAVITY).toFixed(1)} * max(aFrom.y, 0.0))) / ${GRAVITY.toFixed(1)};
	float air = min(t, fall);
	float wet = max(0.0, t - fall);
	vec3 p = aFrom.xyz + vec3(aVel.x * air, aVel.y * air - ${(GRAVITY / 2).toFixed(1)} * air * air, aVel.z * air);
	p.xz += aVel.xz * 0.12 * (1.0 - exp(-wet * 3.0));
	p.y += wet > 0.0 ? 0.05 + sin(uTime * 2.4 + aShape.w * 9.0) * 0.05 - smoothstep(life - 0.9, life, t) * 0.5 : 0.0;
	float angle = aShape.w * 6.283;
	vec3 axis = normalize(vec3(sin(angle * 3.0), cos(angle * 5.0) * 0.6, cos(angle * 2.0)));
	mat3 turn = spin(axis, angle + air * (6.0 + aShape.w * 9.0));
	mat3 flat3 = spin(vec3(0.0, 1.0, 0.0), angle + wet * 0.2);
	float rest = smoothstep(0.0, 0.35, wet);
	vec3 local = position * aShape.xyz;
	// Le estremità sono spezzate: un capo è più sottile dell'altro.
	local.yz *= mix(1.0, 0.45, step(0.0, position.x));
	p += mix(turn * local, flat3 * local, rest);
	vec3 n = normalize(mix(turn * normal, flat3 * normal, rest));
	vColor = aTint.rgb * (0.50 + 0.75 * max(0.0, dot(n, normalize(vec3(0.27, 0.80, 0.55))))) * mix(1.0, 0.62, rest);
	gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
}`

/** Schegge e tavole che saltano da una nave colpita, girano in aria e restano un poco a galla. */
export class Shards {
	readonly mesh: THREE.Mesh
	private readonly parts: Record<'aFrom' | 'aVel' | 'aShape' | 'aTint', THREE.InstancedBufferAttribute>
	private readonly time = { value: 0 }
	private readonly tint = new THREE.Color()
	private next = 0
	private until = -1

	constructor() {
		const make = () => new THREE.InstancedBufferAttribute(new Float32Array(MAX * 4), 4).setUsage(THREE.DynamicDrawUsage) as THREE.InstancedBufferAttribute
		this.parts = { aFrom: make(), aVel: make(), aShape: make(), aTint: make() }
		const box = new THREE.BoxGeometry(1, 1, 1)
		const geometry = new THREE.InstancedBufferGeometry()
		geometry.setAttribute('position', box.getAttribute('position'))
		geometry.setAttribute('normal', box.getAttribute('normal'))
		geometry.setIndex(box.getIndex())
		for (const [name, part] of Object.entries(this.parts)) geometry.setAttribute(name, part)
		for (let i = 0; i < MAX; i++) this.parts.aFrom.setW(i, -1e4)
		geometry.instanceCount = MAX
		this.mesh = new THREE.Mesh(
			geometry,
			new THREE.ShaderMaterial({ name: 'schegge', vertexShader: VERTEX, fragmentShader: 'varying vec3 vColor;\nvoid main() {\n\tgl_FragColor = vec4(vColor, 1.0);\n\t#include <colorspace_fragment>\n}', uniforms: { uTime: this.time } }),
		)
		this.mesh.frustumCulled = false
		this.mesh.visible = false
	}

	/** `long` è la lunghezza del pezzo, `delay` quanto aspetta a partire. */
	add(at: [number, number, number], speed: [number, number, number], long: number, thick: number, life: number, color: number, delay = 0) {
		const i = this.next
		this.next = (i + 1) % MAX
		const born = this.time.value + delay
		this.parts.aFrom.setXYZW(i, ...at, born)
		this.parts.aVel.setXYZW(i, ...speed, life)
		this.parts.aShape.setXYZW(i, long, thick * 0.55, thick, Math.random())
		this.tint.setHex(color)
		this.parts.aTint.setXYZW(i, this.tint.r, this.tint.g, this.tint.b, 1)
		for (const part of Object.values(this.parts)) part.needsUpdate = true
		this.until = Math.max(this.until, born + life)
	}

	update(dt: number) {
		this.time.value += dt
		this.mesh.visible = this.time.value < this.until
	}
}
