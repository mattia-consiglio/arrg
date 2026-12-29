import viteConfig from './vite.config'

export default {
	...viteConfig,
	test: {
		// Alcune prove simulano molti minuti di gioco e su macchine lente superano i 5 secondi predefiniti.
		testTimeout: 60_000,
		setupFiles: ['./vitest.setup.ts'],
	},
}
