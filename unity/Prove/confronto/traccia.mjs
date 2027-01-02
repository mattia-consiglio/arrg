// Gioca una partita con comandi a caso e scrive lo stato, un numero dopo l'altro. Traccia.cs fa lo stesso: i due file devono essere uguali.
// node --import ./carica.mjs traccia.mjs <seme> <secondi> <file>
import { writeFileSync } from 'node:fs'
// Le regole del browser da confrontare: ARRG_V2 indica un'altra cartella `v2/src`, per esempio quella con le funzioni non ancora unite.
const sim = new URL('sim/', process.env.ARRG_V2 ? new URL(`file:///${process.env.ARRG_V2.replace(/\/*$/, '/')}`) : new URL('../../../v2/src/', import.meta.url))
const load = name => import(new URL(name + '.ts', sim).href)
const [{ Game }, data, { nextRandom }, fleetMod] = await Promise.all([load('game'), load('data'), load('atlas').then(async a => (a.nextRandom ? a : load('random').catch(() => load('path')))), load('itinerary')])
const [seed, seconds, file] = [Number(process.argv[2]), Number(process.argv[3]), process.argv[4]]
const GOODS = Object.keys(data.GOODS), CATS = ['boss', 'flagship', 'cargo', 'bomb', 'ward', 'tower', 'crab', 'shark', 'octopus', 'jelly', 'angler', 'serpent', 'kraken']
const WORKS = ['store', 'work', 'step', 'tower'], GEAR = ['hull', 'guns', 'sails', 'armour'], KINDS = ['follow', 'guard', 'escort']
const REASONS = ['stopped', 'build', 'arms', 'full', 'works', 'sell']
const { suggestRoutes, forecast } = await load('advice')
const { offersOf } = await load('smuggling')
const { loadsAt } = await load('itinerary')
const out = []
const dice = { seed: seed * 101 + 5 }
const r = () => nextRandom(dice)
const pick = list => list[Math.floor(r() * list.length)]
const n = v => (v === null || v === undefined ? -1 : v === true ? 1 : v === false ? 0 : v)

const dump = (game, tick) => dumpTo(out, game, tick)
export { Game }
export function dumpTo(out, game, tick) {
	const w = game.world
	const o = [tick, w.time, w.seed | 0, w.nextId, n(w.siege?.portId), n(w.playerRespawn), w.seas.length, w.lairs.length, game.vision.explored.reduce((a, b) => a + b, 0), w.respawns.length, w.ships.length]
	for (const s of w.ships) {
		let cargo = 0
		GOODS.forEach((id, i) => (cargo += s.cargo[id] * (i + 1)))
		o.push(s.id, CATS.indexOf(s.category), n(s.owner === 'enemy'), s.level, s.x, s.z, s.heading, s.speed, s.hp, s.gold, s.xp, s.mood, cargo, n(s.targetId), n(s.chasing), s.path.length, s.aggro, s.reloadLeft, n(s.dockPort), n(s.docked), n(s.guards), n(s.raids), s.dash, s.ammo ? GOODS.indexOf(s.ammo) : -1, n(!!s.stripping))
	}
	o.push(w.shots.length)
	for (const s of w.shots) o.push(s.id, s.time, s.delay, s.end.x, s.end.z, s.damage)
	o.push(w.barrels.length)
	for (const b of w.barrels) o.push(b.id, b.x, b.z, b.life, b.gold, b.good?.amount ?? 0)
	o.push(w.ports.length)
	for (const p of w.ports) {
		let stock = 0
		GOODS.forEach((id, i) => (stock += p.stock[id] * (i + 1)))
		o.push(p.id, n(p.owner === 'enemy'), p.chest, stock, p.levels.store * 1000 + p.levels.work * 100 + p.levels.step * 10 + p.levels.tower, p.dock.x, p.dock.z, p.dockHeading, p.refit, p.shelf, p.goal, p.contact.trust, p.contact.bought, p.contact.sold, p.welcome, p.step ? GOODS.indexOf(p.step.to) : -1)
	}
	for (const l of w.lairs) o.push(l.id, l.x, l.z, l.level, l.left, n(l.shipId))
	o.push(w.routes.length)
	for (const t of w.routes) o.push(t.id, t.shipId, t.next, n(t.waiting), t.earned, t.losses, t.stops.length, t.stops.length > 1 ? game.fleet.plan(t).seconds : 0, game.fleet.lingers(t))
	// I consigli per una rotta, con una merce diversa ogni volta.
	const asked = w.routes[Math.floor(w.time) % Math.max(1, w.routes.length)], good = GOODS[Math.floor(w.time / 5) % GOODS.length]
	if (asked && game.fleet.shipOf(asked)) {
		const mine = w.ports.filter(p => p.owner === 'player' && loadsAt(p).includes(good)), theirs = w.ports.filter(p => game.smuggles(p.id) && offersOf(p).includes(good))
		for (const x of suggestRoutes(game, asked, good, [...mine, ...theirs])) o.push(x.from, x.to, x.served, x.seconds, x.chance, x.gold, x.caught, n(x.later), x.back ? GOODS.indexOf(x.back) : -1, ...x.reasons.flatMap(y => [REASONS.indexOf(y.kind), y.port.id, y.amount]))
		if (asked.stops.length > 1) { const f = forecast(game, game.fleet.shipOf(asked), asked.stops, 200); o.push(f.paid, f.earned, f.later, f.stake, f.caught, f.deals.length) }
	}
	const { log, current } = game.missions, aim = current?.aim?.(game), how = current?.progress?.(game)
	o.push(log.met.length, log.claimed.length, log.taken.length, Object.values(log.counts).reduce((a, b) => a + b, 0), n(aim?.at.x), n(aim?.at.z), n(how?.[0]), n(how?.[1]), game.missions.fresh)
	o.push(w.events.length)
	w.events.length = 0
	out.push(o.length, ...o)
}

function command(game) {
	const w = game.world, p = game.player
	const own = w.ports.filter(q => q.owner === 'player')
	const mine = w.ships.filter(s => s.owner === 'player' && s.id !== w.playerId && s.category !== 'tower')
	const c = Math.floor(r() * 54)
	if (!p) return
	if (c === 0) game.sailTo({ x: p.x + (r() - 0.5) * 300, z: p.z + (r() - 0.5) * 300 })
	else if (c === 1) game.dockAt(pick(own).id)
	else if (c === 2) { const near = w.ships.filter(s => s.owner === 'enemy' && Math.hypot(s.x - p.x, s.z - p.z) < 200); if (near.length) game.attack(pick(near).id) }
	else if (c === 3) game.disengage()
	else if (c === 4) game.conquer()
	else if (c === 5) { const t = Object.fromEntries(GOODS.map(g => [g, 0])); t.food = 5; t.water = 5; t.rum = 2; game.trade(t) }
	else if (c === 6) game.buyGear(GEAR[Math.floor(r() * 4)])
	else if (c === 7) game.upgrade(WORKS[Math.floor(r() * 4)])
	else if (c === 8) { game.teleport(own[0].dock); game.dockAt(own[0].id) }
	else if (c === 9) { game.buyTrader(); game.buyWarship(r() < 0.5 ? 'ward' : 'bomb') }
	else if (c === 10) { if (mine.length) { const s = pick(mine), k = KINDS[Math.floor(r() * 3)]; game.order(s.id, { kind: k, id: k === 'follow' ? 0 : k === 'guard' ? pick(own).id : (w.routes[0]?.id ?? 0) }) } }
	else if (c === 11 || c === 12) {
		if (w.routes.length) {
			const t = pick(w.routes)
			// Una rotta già scelta di solito si lascia lavorare.
			if (t.stops.length > 1 && r() < 0.8) return
			const a = pick(own).id, b = pick(own).id, k = Math.floor(r() * 3)
			t.renew = true
			game.setStops(t.id, k === 0 ? game.fleet.between(a, b) : k === 1 ? game.fleet.collection(a) : game.fleet.distribution(pick(GOODS), a))
		}
	}
	else if (c === 13) { if (w.routes.length) game.upgradeTrader(pick(w.routes).id) }
	else if (c === 14) { if (mine.length) game.upgradeWarship(pick(mine).id) }
	else if (c === 15) { if (mine.length) { const s = pick(mine); game.refit(s.id, ['cargo', 'ward', 'bomb'][Math.floor(r() * 3)]) } }
	else if (c === 16) { if (mine.length && r() < 0.3) game.sellShip(pick(mine).id) }
	else if (c === 17) { if (w.routes.length && r() < 0.3) game.putOnSale(pick(w.routes).id) }
	else if (c === 18) { game.repairNow(); game.dash() }
	else if (c === 19) game.teleport(pick(w.ports).dock)
	else if (c === 20 || c === 21 || c === 22) {
		const foes = w.ports.filter(q => q.owner === 'enemy')
		if (foes.length) { const q = pick(foes); w.ships = w.ships.filter(s => s.guards !== q.id); game.teleport(q.dock); game.conquer(); game.dockAt(q.id) }
	}
	else if (c === 23) { game.setLevel(1 + Math.floor(r() * 20)); p.gold += 5000 }
	else if (c === 24) { if (r() < 0.5) game.hunt({ lairId: pick(w.lairs).id }); else { const foes = w.ships.filter(s => s.owner === 'enemy'); game.hunt({ shipId: pick(foes).id }, r() < 0.5) } }
	else if (c === 25) { if (mine.length) game.escort(pick(mine).id) }
	else if (c === 26) { const l = pick(w.lairs); game.teleport(l); game.call(CATS[6 + Math.floor(r() * 7)]) }
	else if (c === 27) game.setHour(Math.floor(r() * 24))
	else if (c === 28) game.moveGoods(pick(GOODS), Math.floor(r() * 20) - 10)
	else if (c === 29) { const a = Math.floor(r() * p.level), b = Math.floor(r() * p.level); game.assignPoints({ life: a, attack: b, hold: p.points.life + p.points.attack + p.points.hold - a - b }) }
	else if (c === 30) { if (r() < 0.3) game.surrender(pick(own).id); game.setShare(r()) }
	else if (c === 31) { if (r() < 0.5) { if (own.length > 1) game.sieges.launch(pick(own.slice(1))) } else game.factions.launch(p) }
	else if (c === 32) { for (const q of own) for (const g of GOODS) q.stock[g] += 10; game.away(900) }
	else if (c === 33) { const boss = w.ships.find(s => s.category === 'boss'); if (boss) { boss.hp = 1; game.teleport(boss); game.attack(boss.id) } }
	else if (c === 34) { if (!game.strip(true)) for (const g of ['ball', 'bound', 'scrap']) p.cargo[g] = 0 }
	else if (c === 35) game.scrap(pick(GOODS), 1 + Math.floor(r() * 9))
	else if (c === 36) game.prefer([undefined, 'ball', 'bound', 'scrap'][Math.floor(r() * 4)])
	else if (c === 37) game.setQuota(Math.floor(r() * 20))
	else if (c === 38) { if (game.port) game.chooseCraft(pick(game.port.crafts).to) }
	else if (c === 39) { const q = pick(own); game.setArms(q.id, { goal: Math.floor(r() * 300) }); game.setArms(q.id, { workshop: [null, 'wood', 'iron', 'both'][Math.floor(r() * 4)] }) }
	else if (c >= 40 && c <= 42) {
		const foes = w.ports.filter(q => q.owner === 'enemy' && game.smuggles(q.id))
		if (w.routes.length && foes.length) {
			const t = pick(w.routes)
			if (t.stops.length > 1 && r() < 0.8) return
			const a = pick(foes), b = pick(own), load = pick(GOODS), back = [a.makes?.good, a.turns?.to, a.step?.to].find(g => g) ?? null
			for (const g of GOODS) b.stock[g] += 20
			const there = { portId: a.id, deliver: 'auto', load: r() < 0.7 ? back : null, dose: [1 / 3, 1 / 2, 1][Math.floor(r() * 3)], dark: r() < 0.5, via: [] }
			const here = { portId: b.id, deliver: 'auto', load, least: r() < 0.5 ? 10 : 0, via: [] }
			game.setStops(t.id, r() < 0.5 ? [there, here] : [here, there])
		}
	}
	else if (c === 43) { const m = game.missions; for (const x of m.owed) m.claim(x.id) }
	else if (c === 44) { const m = game.missions, all = ['cinque-1', 'dieci-barili', 'dieci-2', 'tre-porti', 'migliora', 'guerra', 'mostro', 'cinque-mostri']; for (const id of all) if (r() < 0.6) m.accept(id); if (r() < 0.2) m.leave(pick(all)); m.markSeen() }
	else if (c === 45) { const t = Object.fromEntries(GOODS.map(g => [g, 0])); t.ball = Math.floor(r() * 60) - 20; game.trade(t); game.moveGoods('ball', Math.floor(r() * 80) - 40) }
	else if (c >= 49) {
		// Un contrabbandiere già arrivato: a piedi ci vorrebbero troppi minuti.
		for (const t of w.routes) {
			const i = t.stops.findIndex(x => w.ports.find(q => q.id === x.portId).owner === 'enemy'), ship = w.ships.find(x => x.id === t.shipId)
			if (i < 0 || !ship) continue
			const at = game.fleet.berth(w.ports.find(q => q.id === t.stops[i].portId), t)
			Object.assign(ship, { x: at.x, z: at.z, path: [] })
			Object.assign(t, { next: i, waiting: null })
			const load = t.stops[(i + 1) % t.stops.length].load
			if (load) ship.cargo[load] += 5
		}
	}
	else if (c >= 46) {
		// Navi nuove, da un cantiere che ha tutto ciò che serve.
		const yard = own.find(q => q.shipyard)
		if (!yard) return
		game.teleport(yard.dock)
		Object.assign(p, { dockPort: yard.id, docked: true })
		p.gold += 5000
		for (const g of GOODS) yard.stock[g] += 40
		for (let i = 0; i < 4; i++) game.buyTrader()
		game.buyWarship(r() < 0.5 ? 'ward' : 'bomb')
	}
}

export const game = new Game(seed)
dump(game, 0)
const ticks = Math.floor(seconds * 30)
const start = performance.now()
for (let i = 1; i <= ticks; i++) {
	game.step(1 / 30)
	if (i % 45 === 0) command(game)
	if (i % 15 === 0) dump(game, i)
}
console.log('browser', Math.round(performance.now() - start), 'ms, livello', game.player?.level, 'porti', game.world.ports.filter(p => p.owner === 'player').length, 'mari', game.world.seas.length)
if (file !== '-') writeFileSync(file, Buffer.from(new Float64Array(out).buffer))
