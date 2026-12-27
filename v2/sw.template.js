// Compilato da vite.config.ts: versione ed elenco dei file arrivano dalla build.
const CACHE = 'arrg2-__VERSION__'
const FILES = __FILES__

self.addEventListener('install', event => {
	event.waitUntil(
		caches
			.open(CACHE)
			.then(cache => cache.addAll(FILES.map(url => new Request(url, { cache: 'reload' }))))
			.then(() => self.skipWaiting()),
	)
})

self.addEventListener('activate', event => {
	event.waitUntil(
		caches
			.keys()
			.then(keys => {
				// La versione prima resta: una pagina già aperta può doverne ancora caricare i file.
				const old = keys.filter(k => k.startsWith('arrg2-') && k !== CACHE)
				return Promise.all(old.slice(0, -1).map(k => caches.delete(k)))
			})
			.then(() => self.clients.claim()),
	)
})

self.addEventListener('fetch', event => {
	const { request } = event
	if (request.method !== 'GET' || new URL(request.url).origin !== location.origin) return
	// La pagina viene sempre da questa versione. Il nome dei file cambia a ogni versione, quindi
	// si possono cercare in tutte, e l'intestazione Vary non conta.
	const found =
		request.mode === 'navigate'
			? caches.open(CACHE).then(cache => cache.match('/v2/'))
			: caches.match(request, { ignoreVary: true })
	event.respondWith(found.then(hit => hit ?? fetch(request)))
})
