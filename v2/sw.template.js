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

/** Se manca tutto, almeno una pagina che dice cosa fare: la navigazione non deve mai fallire e basta. */
const LOST_PAGE = `<!doctype html><html lang="it"><meta charset="UTF-8"><meta name="viewport" content="width=device-width"><title>Arrg 2</title>
<body style="font:18px/1.5 sans-serif;background:#0a3550;color:#fff;padding:24px"><h1>Il gioco non si carica</h1>
<p>La partita è al sicuro su questo dispositivo. Controlla la rete e riprova.</p>
<p><a style="color:#ffd76a" href="/v2/">Riprova</a> · <a style="color:#ffd76a" href="/diagnosi.html">Apri la diagnosi</a></p>`

/** La pagina di questa versione, poi dalla rete, poi quella di una versione prima. */
async function page(request) {
	const own = await (await caches.open(CACHE)).match('/v2/')
	if (own) return own
	return fetch(request).catch(
		async () => (await caches.match('/v2/')) ?? new Response(LOST_PAGE, { headers: { 'Content-Type': 'text/html; charset=utf-8' } }),
	)
}

self.addEventListener('fetch', event => {
	const { request } = event
	const { origin, searchParams } = new URL(request.url)
	if (request.method !== 'GET' || origin !== location.origin) return
	if (request.mode === 'navigate')
		// La diagnosi sta fuori da qui apposta: si apre anche quando questo file ha un problema.
		return event.respondWith(searchParams.has('diagnosi') ? Response.redirect('/diagnosi.html') : page(request))
	// Il nome dei file cambia a ogni versione, quindi si possono cercare in tutte, e l'intestazione Vary non conta.
	event.respondWith(caches.match(request, { ignoreVary: true }).then(hit => hit ?? fetch(request)))
})
