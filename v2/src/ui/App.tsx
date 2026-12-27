import { useEffect, useRef, useState, useSyncExternalStore } from 'react'
import { Session, type Hud } from './session'

const HINT_KEY = 'arrg2.hint'

export function App() {
	const canvas = useRef<HTMLCanvasElement>(null)
	const overlay = useRef<HTMLDivElement>(null)
	const [session, setSession] = useState<Session | null>(null)
	const [failed, setFailed] = useState(false)

	useEffect(() => {
		let created: Session
		try {
			created = new Session(canvas.current!, overlay.current!)
		} catch (error) {
			console.error(error)
			setFailed(true)
			return
		}
		// Per provare il gioco dalla console durante lo sviluppo.
		if (import.meta.env.DEV) Object.assign(window, { arrg: created })
		setSession(created)
		return () => created.dispose()
	}, [])

	return (
		<>
			<canvas ref={canvas} className="sea" />
			<div ref={overlay} className="tags" aria-hidden="true" />
			{session && <Panels session={session} />}
			{failed && (
				<p className="failure" role="alert">
					Questo browser non riesce ad avviare la grafica 3D. Prova con Chrome aggiornato.
				</p>
			)}
		</>
	)
}

function Panels({ session }: { session: Session }) {
	const hud = useSyncExternalStore(session.subscribe, session.snapshot)
	return (
		<div className="hud">
			<Status hud={hud} />
			<nav className="tools">
				<button onClick={session.toggleMap} aria-pressed={hud.mapOpen}>
					{hud.mapOpen ? 'Chiudi mappa' : 'Mappa'}
				</button>
				{!hud.following && !hud.mapOpen && <button onClick={session.center}>Centra</button>}
				<button onClick={session.goHome}>Porto</button>
				<button className="quiet" onClick={session.toggleEffects}>
					Effetti: {hud.richEffects ? 'alti' : 'bassi'}
				</button>
			</nav>
			<Target hud={hud} session={session} />
			<div className="messages" role="status">
				{hud.message && <p key={hud.message.id}>{hud.message.text}</p>}
				{hud.sunk && <p className="lost">La tua nave è affondata</p>}
				{hud.port && (
					<p>
						{hud.port.friendly
							? hud.hp < hud.maxHp
								? `Porto di ${hud.port.name}: riparazione in corso`
								: `Sei nel porto di ${hud.port.name}`
							: `${hud.port.name} è un'isola nemica`}
					</p>
				)}
			</div>
			<Hint />
			<p className="rotate">Ruota il telefono in orizzontale per vedere più mare</p>
		</div>
	)
}

function Status({ hud }: { hud: Hud }) {
	return (
		<section className="status" aria-label="La tua nave">
			<div className="bar" style={{ '--hp': hud.hp / hud.maxHp } as React.CSSProperties}>
				<span>
					Vita {hud.hp}/{hud.maxHp}
				</span>
			</div>
			<p className="gold">{hud.gold} oro</p>
			<p className="detail">
				Liv {hud.level} · {hud.stats.cannons} cannoni da {hud.stats.damage} · stiva {hud.stats.hold}
			</p>
		</section>
	)
}

function Target({ hud, session }: { hud: Hud; session: Session }) {
	const { target } = hud
	if (!target) return null
	return (
		<section className="target" aria-label="Nave selezionata">
			<div>
				<h2>
					{target.name} <small>Liv {target.level}</small>
				</h2>
				<div className="bar enemy" style={{ '--hp': target.hp / target.maxHp } as React.CSSProperties}>
					<span>
						{target.engaged ? (target.inRange ? 'A tiro' : 'Fuori tiro') : 'Selezionata'}
					</span>
				</div>
			</div>
			{!target.engaged && (
				<button className="fire" onClick={session.attack}>
					Attacca
				</button>
			)}
			<button onClick={session.release}>{target.engaged ? 'Ritirati' : 'Lascia'}</button>
		</section>
	)
}

function Hint() {
	const [open, setOpen] = useState(() => localStorage.getItem(HINT_KEY) === null)
	if (!open) return null
	const close = () => {
		localStorage.setItem(HINT_KEY, 'seen')
		setOpen(false)
	}
	return (
		<section className="hint" role="dialog" aria-label="Come si gioca">
			<h1>Arrg 2</h1>
			<ul>
				<li>Tocca il mare per navigare, un'isola per attraccare.</li>
				<li>Tocca una nave per selezionarla. Doppio tocco per attaccarla.</li>
				<li>Trascina per spostare la vista, due dita per lo zoom.</li>
			</ul>
			<button className="fire" onClick={close}>
				Salpa
			</button>
		</section>
	)
}
