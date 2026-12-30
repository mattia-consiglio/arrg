// Fa leggere a node le regole del browser così come sono, senza installare nulla. Seno e simili si arrotondano come in C#.
import { register } from 'node:module'
const f = Math.fround
for (const name of ['sin', 'cos', 'atan2', 'exp', 'pow']) { const real = Math[name]; Math[name] = (...a) => f(real(...a)) }
Math.hypot = (x, z) => Math.sqrt(x * x + z * z)
globalThis.__now = 1.8e12
Date.now = () => globalThis.__now
register(new URL('./legge.mjs', import.meta.url))
