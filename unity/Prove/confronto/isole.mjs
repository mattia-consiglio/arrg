// Confronta la forma delle isole: node isole.mjs <cartella v2/src del browser> <file>. Case e piante non servono, quindi i loro moduli sono finti.
import { register } from 'node:module'
import { writeFileSync } from 'node:fs'
import { pathToFileURL } from 'node:url'
const stubs = {
	three: 'export class Color{constructor(){this.r=this.g=this.b=0}}; export class Vector3{}; export class BufferGeometry{}; export class Mesh{}',
	'./buildings': 'export const PIER={long:17.8,half:1.62}; export const CRAFTS={}; export const ROOFS={}',
	'./flora': 'export const FIELD={x:7.2,z:5.4}, FURROW=0.9',
	'./builder': 'export class Builder{}',
	'./beastRig': 'export const frameAt=0',
}
const loader = `
const stubs = ${JSON.stringify(stubs)}
export async function resolve(name, context, next) {
	if (stubs[name]) return { url: 'data:text/javascript,' + encodeURIComponent(stubs[name]), shortCircuit: true }
	return next(name, context)
}`
register(new URL('./legge.mjs', import.meta.url))
register('data:text/javascript,' + encodeURIComponent(loader))
const src = pathToFileURL(process.argv[2] + '/').href
const { Terrain } = await import(src + 'render/terrain.ts')
const { ISLANDS, PORTS } = await import(src + 'sim/data.ts')
const lines = []
const n = v => (Number.isFinite(v) ? v.toFixed(4) : 'x')
for (const island of ISLANDS) {
	const t = new Terrain(island, PORTS)
	lines.push(`isola ${island.id} ${t.quarters.length} ${t.roads.length} ${t.depots.length}`)
	for (const q of t.quarters) lines.push(`paese ${n(q.site.x)} ${n(q.site.z)} ${n(q.slip)} ${q.annex ? n(q.annex.spot.x) + ' ' + n(q.annex.spot.z) : '-'}`)
	for (const d of t.depots) lines.push(`magazzino ${n(d.spot.x)} ${n(d.spot.z)} ${n(d.yaw)}`)
	for (const q of t.quarters) for (const p of t.plots(q)) lines.push(`campo ${n(p.area.x0)} ${n(p.area.x1)} ${n(p.area.z0)} ${n(p.area.z1)}`)
	const r = island.radius
	for (let i = 0; i < 3000; i++) {
		const x = island.center.x + (((i * 0.7548776662) % 1) * 2 - 1) * r, z = island.center.z + (((i * 0.5698402910) % 1) * 2 - 1) * r
		const s = t.surface(x, z)
		lines.push(['y', s.y, s.sand, s.soil, s.cliff, s.inland].map((v, k) => (k ? n(v) : v)).join(' '))
	}
}
writeFileSync(process.argv[3], lines.join('\n'))
