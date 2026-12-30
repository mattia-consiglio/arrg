import * as THREE from 'three'
import { pictured } from './fine'
import { patched, type Atmosphere, type Shader } from './materials'
import { WIND_GLSL } from './wind'

/** Il vento piega ogni cosa di quanto dice `cloth.x`: i rami tutti insieme, le punte un po' per conto loro. */
const BENDING = `
attribute vec2 cloth;
uniform float uTime;
vec3 bending(vec3 p) {
	vec3 at = modelMatrix[3].xyz;
	float phase = at.x * 0.21 + at.z * 0.17;
	float gust = 0.55 + sin(uTime * 0.9 + phase) * 0.45 + sin(uTime * 2.3 + phase * 1.7) * 0.2;
	float flutter = sin(uTime * 4.1 + p.x * 2.3 + p.z * 1.9 + phase) * 0.35;
	vec2 way = (transpose(mat3(modelMatrix)) * vec3(${WIND_GLSL}, 0.0).xzy).xz;
	p.xz += way * cloth.x * (gust + flutter);
	p.y -= abs(cloth.x) * (0.3 * gust + flutter * 0.4);
	return p;
}`

/** Le foglie sono ritagliate dalla loro figura: da lontano la soglia scende, così la chioma non si svuota. */
const CUT = `
bool leafy(int kind) { return (kind > 7 && kind < 13) || kind == 26 || kind == 27; }
void cut(int kind, vec2 at) {
	if (!leafy(kind)) return;
	vec2 across = dFdx(at) * 512.0, down = dFdy(at) * 512.0;
	float far = max(0.0, 0.5 * log2(max(dot(across, across), dot(down, down))));
	if (texture(uReliefs, vec3(clamp(at, 0.002, 0.998), float(kind))).b * (1.0 + far * 0.28) < 0.42) discard;
}`
/** Un rametto visto quasi di taglio sarebbe una riga: sparisce, tanto dietro ce n'è un altro. */
const EDGEWISE = 'if ((kind == 8 || kind == 11 || kind == 27) && abs(normalize(cross(dFdx(vViewPosition), dFdy(vViewPosition))).z) < 0.26) discard;'

const swayed = (time: { value: number }) => (shader: Shader) => {
	shader.uniforms.uTime = time
	shader.vertexShader = shader.vertexShader
		.replace('#include <common>', `#include <common>\n${BENDING}\nattribute vec3 aGrain;\nvarying vec2 vGrain;\nflat varying float vKind;`)
		.replace('#include <begin_vertex>', 'vec3 transformed = bending(position);\nvGrain = aGrain.xy;\nvKind = aGrain.z;')
}
/** Ciò che è vivo legge i suoi posti dalla figura dei movimenti. `x` è il momento del passo da 0 a 1, `y` quanto cammina. */
export interface Living { moves: THREE.DataTexture; step: { value: THREE.Vector2 } }
const lively = ({ moves, step }: Living) => (shader: Shader) => {
	Object.assign(shader.uniforms, { uMoves: { value: moves }, uStep: step })
	const frames = moves.image.height / 2 - 1
	shader.vertexShader = shader.vertexShader
		.replace(
			'#include <common>',
			`#include <common>
			attribute vec3 aGrain;
			varying vec2 vGrain;
			flat varying float vKind;
			uniform highp sampler2D uMoves;
			uniform vec2 uStep;
			/** \`from\` è 0 per i posti, poi vengono le normali. */
			vec3 moment(int from) {
				float at = fract(uStep.x) * ${frames.toFixed(1)};
				int first = int(at), next = (first + 1) % ${frames};
				vec3 going = mix(texelFetch(uMoves, ivec2(gl_VertexID, from + first), 0).xyz, texelFetch(uMoves, ivec2(gl_VertexID, from + next), 0).xyz, fract(at));
				return mix(texelFetch(uMoves, ivec2(gl_VertexID, from + ${frames}), 0).xyz, going, uStep.y);
			}`,
		)
		.replace('#include <beginnormal_vertex>', `vec3 objectNormal = normalize(moment(${frames + 1}));`)
		.replace('#include <begin_vertex>', 'vec3 transformed = moment(0);\nvGrain = aGrain.xy;\nvKind = aGrain.z;')
}
const silhouette = (shader: Shader) => {
	pictured(shader)
	shader.fragmentShader = shader.fragmentShader
		.replace('#include <common>', `#include <common>\nvarying vec2 vGrain;\nflat varying float vKind;`)
		.replace('void main() {', `${CUT}\nvoid main() {\nint kind = int(vKind + 0.5);\n// 30 è la pelle tesa delle pinne, 31 le squame cangianti, 32 l'osso opaco del ventre: la figura è quella della pelle e delle squame. 33 è la testa di un tronco segato, che qui resta liscia.\nbool iridescent = kind == 31;\nkind = kind == 30 || kind == 32 ? 29 : iridescent ? 25 : kind == 33 ? 0 : kind;\ncut(kind, vGrain);`)
}
const surface = (shader: Shader) => {
	silhouette(shader)
	shader.fragmentShader = shader.fragmentShader
		.replace('#include <clipping_planes_fragment>', `${EDGEWISE}\n#include <clipping_planes_fragment>`)
		.replace(
			'#include <color_fragment>',
			`#include <color_fragment>
			bool leaf = leafy(kind);
			vec3 tileAt = vec3(leaf ? clamp(vGrain, 0.002, 0.998) : vGrain / SPANS[kind], float(kind));
			vec4 board = texture(uTones, tileAt);
			vec3 relief = texture(uReliefs, tileAt).rgb;
			// Una macchia larga, perché il disegno che si ripete non si riconosca.
			float large = texture(uTones, vec3(vGrain * vec2(0.055, 0.041) + 0.37, 2.0)).g * 2.0;
			diffuseColor.rgb *= board.rgb * 2.0 * (leaf ? 1.0 : mix(1.0, large * large, 0.6));`,
		)
		.replace('#include <specularmap_fragment>', 'bool metal = kind == 6 || kind == 4;\nfloat specularStrength = leaf ? 0.03 : relief.b * (metal ? 1.0 : 0.8);')
		// Una foglia prende la luce come la chioma intera: la normale non si gira mai.
		.replace('#include <normal_fragment_begin>', 'vec3 normal = normalize(vNormal);\nvec3 nonPerturbedNormal = normal;')
		.replace(
			'#include <normal_fragment_maps>',
			`vec2 slope = relief.rg - 0.5;
			vec3 dpx = dFdx(-vViewPosition), dpy = dFdy(-vViewPosition);
			vec2 dgx = dFdx(vGrain), dgy = dFdy(vGrain);
			vec3 r1 = cross(dpy, normal), r2 = cross(normal, dpx);
			float area = dot(dpx, r1);
			vec3 tilt = sign(area) * (dot(slope, dgx) * r1 + dot(slope, dgy) * r2);
			// Una foglia è larga quanto la sua figura: la pendenza si misura su quella, non sui metri.
			float turned = length(tilt) / max(abs(area), 1e-9);
			tilt *= leaf ? 1.1 * length(slope) / max(turned, 1e-6) : kind == 5 ? 0.25 : 1.5;
			normal = normalize(abs(area) * normal - tilt + vec3(0.0, 0.0, 1e-9));`,
		)
		.replace(
			'#include <lights_phong_fragment>',
			`#include <lights_phong_fragment>
			// La squama è azzurra, il riflesso metallico è verde, verde acqua dove la pelle gira via. Il ventre, meno verde, non brilla.
			if (iridescent) {
				float away = 1.0 - abs(normal.z);
				vec3 hue = mix(vec3(0.12, 1.0, 0.36), vec3(0.05, 0.90, 0.50), smoothstep(0.2, 0.6, away));
				hue = mix(hue, vec3(0.05, 0.60, 0.80), smoothstep(0.6, 0.95, away));
				material.specularColor = mix(material.specularColor, hue * 1.5, smoothstep(0.55, 0.40, vColor.r / max(vColor.g, 1e-4)));
				material.specularShininess = 14.0;
			}`,
		)
		.replace(
			'#include <emissivemap_fragment>',
			`float rim = 1.0 - abs(normal.z);
			totalEmissiveRadiance += vec3(0.34, 0.50, 0.62) * rim * rim * rim * (kind == 4 ? 0.5 : kind == 3 || kind == 25 || kind == 29 ? 0.06 + relief.b * 0.5 : 0.0);
			if (kind == 6) {
				vec3 bounce = reflect(-normalize(vViewPosition), normal);
				float upward = dot(bounce, normalize((viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz));
				totalEmissiveRadiance += diffuseColor.rgb * mix(vec3(0.05, 0.10, 0.12), vec3(0.95, 1.0, 1.05), smoothstep(-0.25, 0.9, upward)) * relief.b * 0.75;
			}`,
		)
}

/** Ciò che fa luce da sé su un corpo che si muove: segue gli stessi momenti e sta sopra il velo della notte. */
export const createGlowMaterial = (living: Living) =>
	patched(new THREE.MeshBasicMaterial({ name: 'luci vive', vertexColors: true, transparent: true, opacity: 0, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 }), lively(living))

/** Le pelli di ciò che sta sulle isole ed è fatto con Blender: piante, bestie, rocce, edifici. */
export const createLandMaterials = ({ time }: Atmosphere, living?: Living) => {
	const sway = living ? lively(living) : swayed(time)
	return {
		solid: patched(new THREE.MeshPhongMaterial({ name: 'cose fini', vertexColors: true, side: THREE.DoubleSide, shadowSide: THREE.DoubleSide, shininess: 30, specular: 0x9aa4a8 }), sway, surface),
		shadow: patched(new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, side: THREE.DoubleSide }), sway, silhouette),
	}
}
