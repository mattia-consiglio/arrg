import '@fontsource/jersey-20/latin-400.css'
import { createRoot } from 'react-dom/client'
import { App } from './ui/App'
import './ui/style.css'

createRoot(document.getElementById('root')!).render(<App />)

if (import.meta.env.PROD && 'serviceWorker' in navigator)
	window.addEventListener('load', () => {
		navigator.serviceWorker.register('/v2/sw.js', { scope: '/v2/' }).catch(console.error)
		// Chiede al browser di non cancellare la partita se manca spazio.
		void navigator.storage?.persist?.()
	})
