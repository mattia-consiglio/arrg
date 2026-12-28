/** La schermata di caricamento sta in `index.html`, così si vede prima ancora che arrivi il gioco. */
const screen = document.getElementById('loading')

/** Quanta parte della barra è passata quando il codice del gioco comincia a girare. */
const DOWNLOADED = 0.12

/** `share` va da 0 a 1 e conta il lavoro fatto davvero: isole, navi e materiali. */
export function report(what: string, share: number) {
	screen?.dispatchEvent(new CustomEvent('progress', { detail: { what, share: DOWNLOADED + share * (1 - DOWNLOADED) } }))
}

export function finish() {
	if (!screen || screen.classList.contains('done')) return
	screen.classList.add('done')
	setTimeout(() => screen.remove(), 500)
}
