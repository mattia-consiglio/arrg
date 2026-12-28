import '@fontsource/jersey-20/latin-400.css'
import { createRoot } from 'react-dom/client'
import { App } from './ui/App'
import './ui/style.css'
import './ui/portrait.css'

createRoot(document.getElementById('root')!).render(<App />)

if (import.meta.env.PROD && 'serviceWorker' in navigator)
	window.addEventListener('load', () => {
		// Una versione nuova appena scaricata parte subito, ma solo se si è appena aperto il gioco.
		const opened = performance.now()
		if (navigator.serviceWorker.controller)
			navigator.serviceWorker.addEventListener(
				'controllerchange',
				() => {
					if (performance.now() - opened < 20_000) return location.reload()
					// Altrimenti si aggiorna appena si lascia la finestra, senza interrompere la partita.
					document.addEventListener('visibilitychange', () => document.hidden && location.reload())
				},
				{ once: true },
			)
		navigator.serviceWorker.register('/v2/sw.js', { scope: '/v2/' }).catch(console.error)
		// Chiede al browser di non cancellare la partita se manca spazio.
		void navigator.storage?.persist?.()
	})
