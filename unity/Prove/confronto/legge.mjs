import { existsSync, readFileSync } from 'node:fs'
import { stripTypeScriptTypes } from 'node:module'
import { fileURLToPath, pathToFileURL } from 'node:url'
export async function resolve(name, context, next) {
	if (name.startsWith('.')) {
		const path = fileURLToPath(new URL(name + '.ts', context.parentURL))
		if (existsSync(path)) return { url: pathToFileURL(path).href, shortCircuit: true }
	}
	return next(name, context)
}
export async function load(url, context, next) {
	if (!url.endsWith('.ts')) return next(url, context)
	let code = stripTypeScriptTypes(readFileSync(fileURLToPath(url), 'utf8'), { mode: 'transform' })
	// L'elevamento a potenza passa da Math.pow, che è arrotondata.
	code = code.replace(/(Math\.max\(0, Math\.sin\(.*?TAU\)\)|\([^()]*\)|[\w.]+) \*\* (\((?:[^()]|\([^()]*\))*\)|this\.squadron\.mates\([^)]*\)\.length|[\w.]+)/g, 'Math.pow($1, $2)')
	if (url.includes('/sim/') && / \*\* /.test(code.replace(/\/\*[\s\S]*?\*\/|\/\/.*/g, ''))) throw new Error('potenza non tradotta in ' + url)
	return { format: 'module', source: code, shortCircuit: true }
}
