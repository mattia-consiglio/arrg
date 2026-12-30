// Salva con il gioco del browser e rilegge ciò che ha salvato il C#.
// salva.mjs scrivi <seme> <cartella>: gioca, salva in <seme>.browser.json e scrive lo stato della partita ripresa.
// salva.mjs leggi <seme> <cartella>: riprende <seme>.cs.json, scritto dal C#, e ne scrive lo stato.
import { readFileSync, writeFileSync } from 'node:fs'
globalThis.localStorage = { map: new Map(), getItem(k) { return this.map.get(k) ?? null }, setItem(k, v) { this.map.set(k, v) }, removeItem(k) { this.map.delete(k) } }
const [, , mode, seed, dir] = process.argv
process.argv = [process.argv[0], process.argv[1], seed, '240', '-']
const { game: played, dumpTo, Game } = await import('./traccia.mjs')
const save = await import((process.env.ARRG_V2 ? new URL(`file:///${process.env.ARRG_V2.replace(/\/*$/, '/')}ui/save.ts`) : new URL('../../../v2/src/ui/save.ts', import.meta.url)).href)
let text
if (mode === 'scrivi') {
	while (!played.player) played.step(1 / 30)
	save.writeSave(played, played.player)
	text = save.saveText()
	writeFileSync(`${dir}/${seed}.browser.json`, text)
} else text = readFileSync(`${dir}/${seed}.cs.json`, 'utf8')
const found = save.parseSave(JSON.parse(text).save)
if (!found) throw new Error('il browser non legge la partita')
const again = new Game(1, found.game)
const ticks = []
dumpTo(ticks, again, 0)
for (let i = 1; i <= 900; i++) { again.step(1 / 30); if (i % 15 === 0) dumpTo(ticks, again, i) }
writeFileSync(`${dir}/${seed}.${mode}.js.bin`, Buffer.from(new Float64Array(ticks).buffer))
