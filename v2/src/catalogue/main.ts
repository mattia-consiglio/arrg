import * as THREE from 'three'
import { groups, type Model } from './models'
import { GAME_VIEW, Stage } from './stage'
import './style.css'

/** Il catalogo di tutti i modelli del gioco: si guardano in fila, e uno per volta si girano e si ingrandiscono. */

const THUMB = 420
/** Quanto si può abbassare lo sguardo: quasi a filo del terreno, mai sotto. */
const LOWEST = 0.05
const make = <K extends keyof HTMLElementTagNameMap>(tag: K, props: Partial<HTMLElementTagNameMap[K]> = {}, ...kids: (Node | string)[]) => {
	const element = Object.assign(document.createElement(tag), props)
	element.append(...kids)
	return element
}

const canvas = make('canvas')
const stage = new Stage(canvas)
const all = groups.flatMap(g => g.models)
const ratio = Math.min(2, devicePixelRatio)

// Giorno e notte valgono per tutto il catalogo: la scelta si ricorda tornando alle schede.
const switches: HTMLButtonElement[] = []
function daylight(night: boolean) {
	stage.dark = night ? 1 : 0
	document.body.classList.toggle('night', night)
	for (const button of switches) {
		button.textContent = night ? 'Vedi di giorno' : 'Vedi di notte'
		button.setAttribute('aria-pressed', String(night))
	}
	// Le schede già disegnate si rifanno, quando tornano in vista.
	for (const card of cards.keys()) {
		seen.unobserve(card)
		seen.observe(card)
	}
}
const lantern = () => {
	const button = make('button', { type: 'button', className: 'light', onclick: () => daylight(!stage.dark) }, 'Vedi di notte')
	switches.push(button)
	return button
}

/** Disegna un modello com'è nel gioco, in un quadrato. */
function portrait(model: Model, size: number) {
	stage.size(size, size)
	stage.show(model.make)
	stage.look(GAME_VIEW, 1)
	stage.render()
	return canvas
}

// Le schede, disegnate quando stanno per comparire.
const waiting = new Set<HTMLElement>()
const seen = new IntersectionObserver(entries => entries.forEach(({ isIntersecting, target }) => (isIntersecting ? waiting.add(target as HTMLElement) : waiting.delete(target as HTMLElement))), { rootMargin: '600px' })
const cards = new Map<HTMLElement, { model: Model; picture: HTMLCanvasElement }>()
const nav = make('nav')
const list = make('main')
for (const { letter, title, models } of groups) {
	nav.append(make('a', { href: `#${letter}` }, title))
	const grid = make('div', { className: 'grid' })
	for (const model of models) {
		const picture = make('canvas', { width: THUMB, height: THUMB })
		const card = make('button', { type: 'button', className: 'card' }, picture, make('b', {}, make('i', {}, model.id), ` ${model.name}`), make('span', {}, model.note))
		card.addEventListener('click', () => (location.hash = model.id))
		cards.set(card, { model, picture })
		seen.observe(card)
		grid.append(card)
	}
	list.append(make('section', { id: letter }, make('h2', {}, title, make('small', {}, ` ${models.length}`)), grid))
}

// Il visore.
const name = make('b')
const note = make('span')
const save = make('button', { type: 'button' }, 'Salva immagine')
const pause = make('button', { type: 'button' }, 'Ferma')
const back = make('button', { type: 'button' }, 'Vista del gioco')
const close = make('button', { type: 'button' }, 'Chiudi')
const [prev, next] = [make('button', { type: 'button', ariaLabel: 'Precedente' }, '‹'), make('button', { type: 'button', ariaLabel: 'Successivo' }, '›')]
const frame = make('div', { className: 'frame' }, canvas)
const viewer = make('div', { className: 'viewer', hidden: true }, frame, make('footer', {}, prev, make('p', {}, name, note), next, lantern(), pause, back, save, close))
nav.append(lantern())
document.body.append(make('header', {}, make('h1', {}, 'Catalogo di Arrg 2'), make('p', {}, 'Ogni modello ha una sigla: usala per dire cosa correggere. Tocca una scheda per girarla e ingrandirla.'), nav), list, viewer)

let open: Model | null = null
let moving = true
const view = { yaw: Math.PI / 4, pitch: Math.asin(GAME_VIEW.y), zoom: 1, pan: { x: 0, y: 0 } }
const home = () => Object.assign(view, { yaw: Math.PI / 4, pitch: Math.asin(GAME_VIEW.y), zoom: 1, pan: { x: 0, y: 0 } })

function fill() {
	stage.size(frame.clientWidth, frame.clientHeight, ratio)
}
function enter(model: Model | null) {
	open = model
	viewer.hidden = !model
	document.body.classList.toggle('open', !!model)
	if (!model) return
	home()
	fill()
	stage.show(model.make)
	name.textContent = `${model.id} ${model.name}`
}
const go = (step: number) => open && location.replace(`#${all[(all.indexOf(open) + step + all.length) % all.length].id}`)
const follow = () => enter(all.find(m => m.id === location.hash.slice(1)) ?? null)
addEventListener('hashchange', follow)
addEventListener('resize', () => open && fill())
addEventListener('keydown', ({ key }) => open && (key === 'n' ? daylight(!stage.dark) : key === 'Escape' ? close.click() : key === 'ArrowLeft' ? go(-1) : key === 'ArrowRight' && go(1)))
prev.onclick = () => go(-1)
next.onclick = () => go(1)
back.onclick = home
close.onclick = () => {
	history.replaceState(null, '', `#${open?.id[0] ?? ''}`)
	enter(null)
}
pause.onclick = () => {
	moving = !moving
	pause.textContent = moving ? 'Ferma' : 'Muovi'
}
save.onclick = () => {
	if (!open) return
	const link = make('a', { download: `${open.id}-${open.name}.png`.replace(/\s+/g, '-').toLowerCase(), href: canvas.toDataURL('image/png') })
	link.click()
}

// Un dito gira, due ingrandiscono e spostano; con il mouse la rotella, e il tasto destro sposta.
const fingers = new Map<number, { x: number; y: number }>()
const spread = () => {
	const [a, b] = [...fingers.values()]
	return { far: Math.hypot(a.x - b.x, a.y - b.y), x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }
}
const zoom = (by: number) => (view.zoom = Math.max(0.5, Math.min(14, view.zoom * by)))
const slide = (dx: number, dy: number) => {
	const half = Math.min(frame.clientWidth, frame.clientHeight) / 2
	view.pan.x += dx / half
	view.pan.y += dy / half
}
canvas.addEventListener('contextmenu', e => e.preventDefault())
canvas.addEventListener('pointerdown', e => {
	canvas.setPointerCapture(e.pointerId)
	fingers.set(e.pointerId, { x: e.clientX, y: e.clientY })
})
for (const type of ['pointerup', 'pointercancel'] as const) canvas.addEventListener(type, e => fingers.delete(e.pointerId))
canvas.addEventListener('pointermove', e => {
	const was = fingers.get(e.pointerId)
	if (!was) return
	const before = fingers.size === 2 ? spread() : null
	const [dx, dy] = [e.clientX - was.x, e.clientY - was.y]
	fingers.set(e.pointerId, { x: e.clientX, y: e.clientY })
	if (before) {
		const after = spread()
		zoom(after.far / (before.far || 1))
		slide(after.x - before.x, after.y - before.y)
	} else if (e.buttons & 6 || e.shiftKey) slide(dx, dy)
	else {
		view.yaw -= dx * 0.01
		view.pitch = Math.max(LOWEST, Math.min(1.5, view.pitch + dy * 0.01))
	}
})
canvas.addEventListener('wheel', e => {
	e.preventDefault()
	zoom(Math.exp(-e.deltaY * 0.0012))
}, { passive: false })

const from = new THREE.Vector3()
let last = performance.now()
function loop(now: number) {
	const dt = Math.min(0.05, (now - last) / 1000)
	last = now
	if (open) {
		if (moving) stage.tick(dt)
		from.setFromSphericalCoords(1, Math.PI / 2 - view.pitch, view.yaw)
		stage.look(from, view.zoom, view.pan)
		stage.render()
		note.textContent = `${open.note} · ${Math.round(stage.triangles / 100) / 10} mila triangoli`
	} else {
		const [card] = waiting
		if (card) {
			waiting.delete(card)
			seen.unobserve(card)
			const { model, picture } = cards.get(card)!
			picture.getContext('2d')!.drawImage(portrait(model, THUMB), 0, 0)
			card.classList.add('ready')
		}
	}
	requestAnimationFrame(loop)
}
requestAnimationFrame(loop)
follow()

/** Per fare le tavole di confronto senza aprire la pagina a mano: si può cambiare angolo, ingrandimento e momento del gesto. */
function shoot(id: string, size: number, { yaw = Math.PI / 4, pitch = Math.asin(GAME_VIEW.y), zoom = 1, pan = { x: 0, y: 0 }, secs = 0, night = false } = {}) {
	const was = stage.dark
	stage.dark = night ? 1 : 0
	portrait(all.find(m => m.id === id)!, size)
	for (let t = 0; t < secs; t += 1 / 30) stage.tick(1 / 30)
	stage.look(from.setFromSphericalCoords(1, Math.PI / 2 - pitch, yaw), zoom, pan)
	stage.render()
	stage.dark = was
	return canvas.toDataURL('image/png')
}
Object.assign(window, { catalogue: { groups: groups.map(g => ({ title: g.title, models: g.models.map(({ id, name, note }) => ({ id, name, note })) })), shoot } })
