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
			.then(keys =>
				Promise.all(keys.filter(k => k.startsWith('arrg2-') && k !== CACHE).map(k => caches.delete(k))),
			)
			.then(() => self.clients.claim()),
	)
})

self.addEventListener('fetch', event => {
	const { request } = event
	if (request.method !== 'GET' || new URL(request.url).origin !== location.origin) return
	const key = request.mode === 'navigate' ? '/v2/' : request
	// Il nome dei file cambia a ogni versione, quindi l'intestazione Vary non conta.
	event.respondWith(caches.match(key, { ignoreVary: true }).then(hit => hit ?? fetch(request)))
})
