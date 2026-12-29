import { useState } from 'react'
import { CATEGORIES, isBeast } from '../sim/data'
import type { CategoryId, Trials } from '../sim/types'
import { IconButton, Stepper } from './controls'
import { beastUrl, Icon } from './Icon'
import type { Hud, Session } from './session'

const HELPS: [Exclude<keyof Trials, 'least' | 'lookouts'>, string, string][] = [
	['heal', 'Vita infinita', 'Tutta la vita torna ogni secondo'],
	['hold', 'Stiva infinita', 'Spegnendola il carico resta a bordo'],
	['supplies', 'Provviste ferme', 'Cibo, acqua e rum non calano'],
]
const TOP_LEVEL = 30
/** Le ore in cui cambia qualcosa: alba, mezzogiorno, tramonto, notte fonda. */
const HOURS = [6, 12, 20, 0]
const HOME_PORT = 1
const BEASTS = (Object.keys(CATEGORIES) as CategoryId[]).filter(isBeast)

/** Gli strumenti di prova: una finestra piccola sulla destra, che resta aperta mentre si gioca. */
export function Bench({ hud, session }: { hud: Hud; session: Session }) {
	const { trials } = hud.settings
	const { hour, endless } = hud.day
	const [wanted, setWanted] = useState(hud.level)
	const [giving, setGiving] = useState<number | null>(null)
	const move = (by: number) => setWanted(Math.max(1, Math.min(TOP_LEVEL, wanted + by)))
	const help = (patch: Partial<Trials>) => session.change({ trials: { ...trials, ...patch } })
	return (
		<section className="bench" aria-label="Strumenti di prova">
			<header>
				<h2>Prove</h2>
				<IconButton icon="close" label="Chiudi" act={() => session.change({ bench: false })} />
			</header>
			<button className={`with-icon ${hud.leaping ? 'fire' : ''}`} aria-pressed={hud.leaping} onClick={session.leap}>
				<Icon name="center" size={22} /> {hud.leaping ? 'Tocca il mare o la mappa' : 'Teletrasporto'}
			</button>
			<h3>Fai comparire un mostro</h3>
			{hud.lair === null ? (
				<small>Entra in una zona viola: con il teletrasporto e la mappa ci arrivi subito.</small>
			) : (
				<div className="beasts">
					{BEASTS.map(kind => (
						<button key={kind} aria-label={CATEGORIES[kind].name} title={CATEGORIES[kind].name} onClick={() => session.call(kind)}>
							<img src={beastUrl(kind)} width={44} height={44} alt="" draggable={false} />
						</button>
					))}
				</div>
			)}
			<div className="hours">
				<span>
					<Icon name="clock" size={20} /> {endless ? 'Qui è sempre notte' : `Ora: ${Math.floor(hour)}:${String(Math.floor((hour % 1) * 60)).padStart(2, '0')}`}
				</span>
				<input
					type="range"
					aria-label="Ora del giorno"
					disabled={endless}
					min={0}
					max={23.75}
					step={0.25}
					value={hour}
					style={{ '--fill': `${(hour / 23.75) * 100}%` } as React.CSSProperties}
					onChange={e => session.setHour(Number(e.target.value))}
				/>
				<p>
					{HOURS.map(h => (
						<button key={h} disabled={endless} onClick={() => session.setHour(h)}>
							{h}:00
						</button>
					))}
				</p>
				<label>
					Ferma l'ora
					<input type="checkbox" checked={trials.clock} disabled={endless} onChange={e => help({ clock: e.target.checked })} />
				</label>
			</div>
			{HELPS.map(([id, name, effect]) => (
				<label key={id}>
					<span>
						{name}
						<small>{effect}</small>
					</span>
					<input type="checkbox" checked={trials[id]} onChange={e => help({ [id]: e.target.checked })} />
				</label>
			))}
			<div className="level">
				<span>
					Livello {wanted}
					<small>Punti già distribuiti</small>
				</span>
				<Stepper label="Abbassa il livello" disabled={wanted <= 1} act={step => move(-step)}>
					−
				</Stepper>
				<Stepper label="Alza il livello" disabled={wanted >= TOP_LEVEL} act={move}>
					+
				</Stepper>
				<IconButton icon="check" label="Imposta il livello" fire disabled={wanted === hud.level} act={() => session.setLevel(wanted)} />
			</div>
			<h3>Diagnosi della grafica</h3>
			<small>Cosa stava disegnando il gioco se la scheda video è caduta, da copiare.</small>
			<button onClick={() => window.location.assign('/diagnosi.html')}>Apri la diagnosi</button>
			<button onClick={() => window.location.assign('/v2/?prova')}>Prova la grafica un pezzo alla volta</button>
			<button onClick={() => window.location.assign('/v2/?stress')}>Stress test</button>
			<h3>Ridai un porto al nemico</h3>
			{hud.ports.every(p => p.id === HOME_PORT) && <small>Hai solo il porto di partenza, che non si può perdere.</small>}
			{hud.ports
				.filter(p => p.id !== HOME_PORT)
				.map(port => (
					<button
						key={port.id}
						className={giving === port.id ? 'fire' : ''}
						onClick={() => {
							if (giving === port.id) session.surrender(port.id)
							setGiving(giving === port.id ? null : port.id)
						}}
					>
						{giving === port.id ? `Conferma: magazzino e torri persi` : port.name}
					</button>
				))}
		</section>
	)
}
