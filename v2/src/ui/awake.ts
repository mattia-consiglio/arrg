/**
 * Tiene acceso lo schermo finché `wanted` dice di sì. Il telefono toglie il permesso ogni volta che la pagina
 * si nasconde, quindi si richiede quando torna visibile. Dove non si può, per esempio col risparmio energetico, pazienza.
 */
export function keepAwake(wanted: () => boolean) {
	let lock: WakeLockSentinel | null = null
	let asking = false
	const check = async () => {
		if (!wanted()) {
			clearInterval(timer)
			document.removeEventListener('visibilitychange', check)
			void lock?.release().catch(() => {})
			lock = null
			return
		}
		if (asking || document.hidden || (lock && !lock.released) || !('wakeLock' in navigator)) return
		asking = true
		lock = await navigator.wakeLock.request('screen').catch(() => null)
		asking = false
	}
	const timer = setInterval(check, 3000)
	document.addEventListener('visibilitychange', check)
	void check()
}
