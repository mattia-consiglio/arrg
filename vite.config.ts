import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { defineConfig, normalizePath, type Plugin } from 'vite'
import react from '@vitejs/plugin-react-swc'

const V2_PAGE = 'v2/index.html'
const V2_STATIC = ['/v2/manifest.webmanifest', '/v2/icon-192.png', '/v2/icon-512.png']

/**
 * Scrive /v2/sw.js con l'elenco esatto dei file della versione 2, così il gioco
 * funziona offline già dopo la prima apertura.
 */
function offlineV2(): Plugin {
	return {
		name: 'offline-v2',
		apply: 'build',
		enforce: 'post',
		generateBundle(_options, bundle) {
			const files = new Set<string>()
			const visit = (name: string) => {
				const chunk = bundle[name]
				if (!chunk || files.has(name)) return
				files.add(name)
				if (chunk.type !== 'chunk') return
				chunk.imports.forEach(visit)
				chunk.dynamicImports.forEach(visit)
				chunk.viteMetadata?.importedCss.forEach(visit)
				chunk.viteMetadata?.importedAssets.forEach(visit)
			}
			for (const [name, chunk] of Object.entries(bundle))
				if (chunk.type === 'chunk' && chunk.isEntry && chunk.facadeModuleId && normalizePath(chunk.facadeModuleId).endsWith(V2_PAGE))
					visit(name)
			if (!files.size) this.error('pagina della versione 2 non trovata')

			const urls = ['/v2/', ...V2_STATIC, ...[...files].map(f => `/${f}`)]
			const hash = createHash('sha256').update(urls.join())
			const page = bundle[V2_PAGE]
			if (page?.type === 'asset') hash.update(page.source)
			for (const file of V2_STATIC) hash.update(readFileSync(`public${file}`))
			const source = readFileSync('v2/sw.template.js', 'utf8')
				.replace('__VERSION__', hash.digest('hex').slice(0, 12))
				.replace('__FILES__', JSON.stringify(urls))
			this.emitFile({ type: 'asset', fileName: 'v2/sw.js', source })
		},
	}
}

// https://vite.dev/config/
export default defineConfig({
	plugins: [react(), offlineV2()],
	build: {
		// Three.js da solo supera la soglia predefinita.
		chunkSizeWarningLimit: 800,
		rollupOptions: { input: ['index.html', V2_PAGE, 'catalogo.html', 'confronto.html'] },
	},
})
