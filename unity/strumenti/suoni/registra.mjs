// node registra.mjs <v2/src/audio> <cartella dei suoni>: fa suonare al codice del browser ogni effetto e ogni musica, più in fretta del tempo vero, e li salva come WAV.
import { createServer } from 'node:http'
import { readFileSync, writeFileSync, mkdirSync, mkdtempSync } from 'node:fs'
import { stripTypeScriptTypes } from 'node:module'
import { spawn } from 'node:child_process'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
const [, , da, a] = process.argv, notizie = {}
mkdirSync(a, { recursive: true })
const js = f => stripTypeScriptTypes(readFileSync(join(da, f), 'utf8'), { mode: 'transform' }).replaceAll("'./tunes'", "'./tunes.js'")
const pagina = `<script type="module">
import { Sound } from './sound.js'
import { BATTLE, CALM, ALARMS, RELIEFS, lengthOf } from './tunes.js'
const HZ = 48000, QUI = { gain: 1, pan: 0 }
Sound.prototype.sea = Sound.prototype.level = () => {}
const eco = Sound.prototype.rumble
Sound.prototype.rumble = () => {}
async function registra(nome, secondi, uscita, suona, altro = {}, salta = 0) {
	const c = new OfflineAudioContext(1, Math.ceil(secondi * HZ), HZ), s = new Sound({ music: 1, effects: 1, muted: false })
	s.build(c); s[uscita].disconnect(); s[uscita].gain.value = 1; s[uscita].connect(c.destination)
	const di = suona(s, c) ?? {}
	const x = (await c.startRendering()).getChannelData(0).subarray(salta * HZ | 0)
	let punta = 0; for (const v of x) punta = Math.max(punta, Math.abs(v))
	const w = new Int16Array(x.length); for (let i = 0; i < w.length; i++) w[i] = Math.max(-1, Math.min(1, x[i] * .25)) * 32767
	await fetch('/salva?' + new URLSearchParams({ nome, dati: JSON.stringify({ punta: +punta.toFixed(2), ...altro, ...di }) }), { method: 'POST', body: w.buffer })
}
try {
	const lavori = []
	const fx = (nome, sec, volte, suona) => { for (let i = 1; i <= volte; i++) lavori.push(registra(nome + i, sec, 'effects', s => { suona(s) })) }
	fx('cannone', .9, 5, s => s.cannon(QUI)); fx('schianto', .9, 5, s => s.crack(QUI)); fx('rimbombo', 2, 2, s => eco.call(s, QUI, 1))
	fx('tonfo', 1.6, 3, s => s.slam(QUI, false)); fx('morso', 1.6, 3, s => s.slam(QUI, true)); fx('scossa', .5, 4, s => s.zap(QUI))
	fx('sputo', .35, 2, s => s.burst('a', QUI, .28, .3, 'bandpass', 700, 180, 2)); fx('acido', 1.2, 2, s => s.burst('a', QUI, .5, 1.1, 'highpass', 3800, 1600, .6))
	fx('acqua', .55, 4, s => s.burst('a', QUI, .2, .5, 'bandpass', 2600, 700, .7)); fx('mostro', 1.7, 2, s => s.burst('a', QUI, .5, 1.6, 'lowpass', 900, 120, 1))
	fx('scatto', 1, 1, s => s.burst('a', QUI, .3, .9, 'bandpass', 500, 1900, .8)); fx('naufragio', 2.3, 2, s => s.wreck(QUI))
	fx('verso_shock', 1.5, 1, s => s.growl(QUI, 'shock')); fx('verso_slap', 1, 2, s => s.growl(QUI, 'slap')); fx('verso_spit', 1, 2, s => s.growl(QUI, 'spit')); fx('verso', 1, 2, s => s.growl(QUI, 'ram'))
	fx('monete', .5, 1, s => s.coins()); fx('festa', 1.4, 1, s => s.fanfare());
	fx('missione', 2.1, 1, s => { s.burst('stamp', QUI, .5, .35, 'lowpass', 420, 70, 1); [72, 76, 79].forEach((p, i) => s.chime(p, .25 + i * .12, .11, i === 2 ? 1.2 : .5, 'triangle')); s.chime(84, .61, .07, 1.4) }); fx('premio', 1.1, 1, s => { for (let i = 0; i < 5; i++) s.chime(84 + i * 2, .5 + i * .07, .07, .25) }); fx('campana', 1.6, 1, s => s.bell(1)); fx('allarme', 2.6, 1, s => s.bell(4))
	const vicino = { currentTime: 0 }
	lavori.push(registra('tocco1', .12, 'effects', s => { s.chime(74, 0, .07, .07, 'triangle'); s.burst('knock', QUI, .16, .05, 'bandpass', 900, 500, 2) }))
	for (const [i, frequency] of [420, 900].entries()) lavori.push(registra('mare' + (i + 1), 4 / .6 * 2, 'effects', (s, c) => {
		const f = new AudioBufferSourceNode(c, { buffer: s.noise, loop: true, playbackRate: .6 }); f.connect(new BiquadFilterNode(c, { type: 'lowpass', frequency, Q: .3 })).connect(s.effects); f.start()
	}, {}, 4 / .6))
	const musica = (nome, secondi, fai) => lavori.push(registra(nome, secondi, 'music', s => { const p = fai(s); for (const n of p.score) if (n.at < p.end - .005) n.play(n.at); return { fine: p.end, passo: p.step } }))
	for (const [umore, temi] of [['calm', CALM], ['battle', BATTLE]]) temi.forEach((t, i) => musica((umore === 'calm' ? 'calma' : 'battaglia') + (i + 1), lengthOf(t) * 60 / t.pace + 2.6, s => { const r = Math.random; s.last[umore] = i - 1; Math.random = () => i ? 0 : 0; if (i === 0) s.last[umore] = -1; const p = s.piece(umore, 0); Math.random = r; return p }))
	for (const [umore, ponti] of [['battle', ALARMS], ['calm', RELIEFS]]) ponti.forEach((_, i) => musica((umore === 'battle' ? 'ponte_su' : 'ponte_giu') + (i + 1), 4.2, s => { const r = Math.random; Math.random = () => (i + .5) / 3; const p = s.passage(umore, 0); Math.random = r; return p }))
	await Promise.all(lavori); await fetch('/fine')
} catch (e) { await fetch('/fine?' + encodeURIComponent(e.stack)) }
</script>`
const server = createServer((q, r) => {
	const u = new URL(q.url, 'http://x')
	if (u.pathname.endsWith('.js')) return r.writeHead(200, { 'content-type': 'text/javascript' }).end(js(u.pathname.slice(1).replace('.js', '.ts')))
	if (u.pathname === '/') return r.writeHead(200, { 'content-type': 'text/html' }).end(pagina)
	if (u.pathname === '/fine') {
		r.end()
		if (u.search) console.log(decodeURIComponent(u.search))
		writeFileSync(join(a, 'suoni.json'), JSON.stringify({ suoni: Object.entries(notizie).map(([nome, n]) => ({ nome, fine: 0, passo: 0, ...n })) }))
		console.log(Object.keys(notizie).length, 'suoni, i più forti:', Object.entries(notizie).sort((x, y) => y[1].punta - x[1].punta).slice(0, 5).map(([k, n]) => k + ' ' + n.punta).join(', '))
		browser.kill(); server.close(); setTimeout(() => process.exit(), 300); return
	}
	if (u.pathname !== '/salva') return r.writeHead(404).end()
	const pezzi = []
	q.on('data', d => pezzi.push(d)).on('end', () => {
		const dati = Buffer.concat(pezzi), t = Buffer.alloc(44)
		t.write('RIFF'); t.writeUInt32LE(36 + dati.length, 4); t.write('WAVEfmt ', 8); t.writeUInt32LE(16, 16); t.writeUInt16LE(1, 20); t.writeUInt16LE(1, 22); t.writeUInt32LE(48000, 24); t.writeUInt32LE(96000, 28); t.writeUInt16LE(2, 32); t.writeUInt16LE(16, 34); t.write('data', 36); t.writeUInt32LE(dati.length, 40)
		writeFileSync(join(a, u.searchParams.get('nome') + '.wav'), Buffer.concat([t, dati])); notizie[u.searchParams.get('nome')] = JSON.parse(u.searchParams.get('dati')); r.end()
	})
})
let browser
server.listen(0, '127.0.0.1', () => {
	browser = spawn('C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', ['--headless=new', '--no-first-run', '--disable-gpu', '--user-data-dir=' + mkdtempSync(join(tmpdir(), 'suoni-')), `http://127.0.0.1:${server.address().port}/`], { stdio: 'ignore' })
	setTimeout(() => { console.log('troppo tempo'); browser.kill(); process.exit(1) }, 90000)
})
