import { useEffect, useRef, type CSSProperties } from 'react'
import { rewardItems, type MissionState, type Reward } from '../sim/missions'
import { iconUrl, Icon } from './Icon'
import { Panel, type Props } from './Panels'
import type { Hud, Listed, Owed, Session } from './session'

/** I premi in fila: icona e quantità. */
const Prizes = ({ reward, size = 24, names = false }: { reward: Reward; size?: number; names?: boolean }) => (
	<ul className="prizes" aria-label="Premio">
		{rewardItems(reward).map(({ icon, name, amount }) => (
			<li key={icon} title={name} aria-label={`${amount} ${name}`}>
				<Icon name={icon} size={size} /> {icon === 'gold' ? amount : `+${amount}`}
				{names && icon !== 'gold' && <small>{name}</small>}
			</li>
		))}
	</ul>
)

/** Una missione sola in vista, su una riga: toccandola si apre l'elenco di tutte. */
export function MissionCard({ hud, open }: { hud: Hud; open: () => void }) {
	const { mission, owed, missions } = hud
	const { done, all, fresh } = missions
	if (done === all && !owed.length) return null
	const { title, icon, progress, now } = mission ?? { title: 'Missioni', icon: 'star' as const, progress: null, now: null }
	const news = fresh ? `. Nuove da accettare: ${fresh}` : ''
	return (
		<section className="mission" aria-label="Missione">
			<button key={title} className="goal" onClick={open} aria-label={`Missione: ${title}${progress ? `, ${progress.join(' di ')}` : ''}${news}. Apri l'elenco`}>
				<Icon name={icon} size={24} />
				<span>
					{title}
					{now && <small>{now}</small>}
				</span>
				{progress && <b>{progress.join('/')}</b>}
				{fresh > 0 && <em>{fresh}</em>}
			</button>
			{owed.length > 0 && (
				<button className="square chest full" onClick={open} aria-label={`Premi da riscuotere: ${owed.length}`}>
					<Icon name="chest" size={26} />
					<em>{owed.length}</em>
				</button>
			)}
		</section>
	)
}

/** Il pulsante per riscuotere. I premi volano verso il loro contatore. */
function Claim({ prize, session, after }: { prize: Owed; session: Session; after?: () => void }) {
	const button = useRef<HTMLButtonElement>(null)
	return (
		<button
			ref={button}
			className="fire claim"
			disabled={!!prize.problem}
			onClick={() => {
				const from = button.current!.getBoundingClientRect()
				if (!session.claim(prize.id)) return
				if (session.partying) fly(prize.reward, from)
				after?.()
			}}
		>
			Riscuoti
		</button>
	)
}

const FLIGHT = 750

/** Le icone partono dal pulsante e arrivano al contatore, che sobbalza. Di pezzi uguali ne volano al massimo otto. */
function fly(reward: Reward, from: DOMRect) {
	if (matchMedia('(prefers-reduced-motion: reduce)').matches) return
	// Il contatore può essere nascosto da un pannello che si sta chiudendo.
	requestAnimationFrame(() => {
		for (const { icon, amount } of rewardItems(reward)) {
			const counter = document.querySelector(`.status [aria-label="${icon === 'gold' ? 'Oro' : icon === 'guns' ? 'Attacco' : 'Stiva occupata'}"]`)
			const to = counter?.getBoundingClientRect()
			if (!counter || !to?.width) continue
			const pieces = Math.min(8, icon === 'gold' ? 8 : amount)
			for (let i = 0; i < pieces; i++) {
				const img = new Image(26, 26)
				img.src = iconUrl(icon)
				img.className = 'flying'
				document.body.append(img)
				const [x, y] = [from.left + from.width / 2 - 13, from.top + from.height / 2 - 13]
				const [side, up] = [(Math.random() - 0.5) * 130, -30 - Math.random() * 50]
				const flight = img.animate(
					[
						{ transform: `translate(${x}px, ${y}px) scale(0.4)`, opacity: 0 },
						{ transform: `translate(${x + side}px, ${y + up}px) scale(1.15)`, opacity: 1, offset: 0.35, easing: 'ease-in' },
						{ transform: `translate(${to.left}px, ${to.top}px) scale(0.8)`, opacity: 1 },
					],
					{ duration: FLIGHT, delay: i * 45, fill: 'both', easing: 'ease-out' },
				)
				flight.onfinish = () => {
					img.remove()
					counter.animate([{ transform: 'scale(1)' }, { transform: 'scale(1.35)' }, { transform: 'scale(1)' }], 180)
				}
			}
		}
	})
}

const CONFETTI = Array.from({ length: 26 }, (_, i) => {
	const angle = (i / 26) * Math.PI * 2 + (i % 3) * 0.3
	const far = 90 + ((i * 37) % 70)
	return { '--x': `${Math.round(Math.cos(angle) * far)}px`, '--y': `${Math.round(Math.sin(angle) * far * 0.6 - 30)}px`, '--spin': `${((i * 97) % 5) - 2}turn`, '--late': `${(i % 5) * 0.03}s` } as CSSProperties
})

/** Missione compiuta: un timbro con raggi e coriandoli, oppure solo un avviso se le feste sono spente. */
export function Party({ prize, session }: { prize: Owed; session: Session }) {
	const grand = session.partying
	return (
		<section className={grand ? 'party' : 'party plain'} role="status" aria-label={`Missione compiuta: ${prize.title}`}>
			{grand && <i className="rays" aria-hidden="true" />}
			{grand && (
				<div className="confetti" aria-hidden="true">
					{CONFETTI.map((style, i) => (
						<i key={i} style={style} />
					))}
				</div>
			)}
			<p className="stamp">Missione compiuta</p>
			<div className="won">
				<h2>{prize.title}</h2>
				<Prizes reward={prize.reward} size={grand ? 40 : 24} names={grand} />
				{prize.problem && <small className="why">{prize.problem}</small>}
				<div className="choice">
					<button onClick={session.closeParty}>Più tardi</button>
					<Claim prize={prize} session={session} after={session.closeParty} />
				</div>
			</div>
		</section>
	)
}

/** L'elenco di tutte le missioni, davanti al gioco: premi, in corso, da accettare, bloccate e compiute. */
export function MissionsPanel({ hud, session, close }: Props) {
	const { mission, owed, missions } = hud
	const box = useRef<HTMLDivElement>(null)
	useEffect(() => {
		box.current?.focus()
		session.sawMissions()
	}, [session])
	const all = session.listMissions()
	const of = (state: MissionState) => all.filter(m => m.state === state)
	const [story, chosen] = [of('taken').filter(m => m.story), of('taken').filter(m => !m.story)]
	const go = (id: string) => {
		close()
		session.showMission(id)
	}
	const row = ({ id, icon, title, text, reward, progress, state, story, needs }: Listed) => (
		<div className={`row ${state}`} key={id}>
			<Icon name={state === 'locked' ? 'lock' : icon} size={32} />
			<span className="name">
				{title} {progress && state !== 'locked' && <small className="inline">{progress.join(' di ')}</small>}
				{state === 'locked' ? (
					needs.map(({ text, ok }) => (
						<small key={text} className={ok ? 'need ok' : 'need'}>
							<Icon name={ok ? 'check' : 'close'} size={14} /> {text}
						</small>
					))
				) : (
					<small>{text}</small>
				)}
				<Prizes reward={reward} />
			</span>
			<span className="acts">
				{state === 'taken' && (
					<button className={mission?.id === id ? 'fire' : ''} onClick={() => go(id)} aria-label={`Portami lì: ${title}`}>
						Portami lì
					</button>
				)}
				{state === 'taken' && !story && (
					<button onClick={() => session.leaveMission(id)} aria-label={`Lascia: ${title}`}>
						Lascia
					</button>
				)}
				{state === 'free' && (
					<button className="fire" onClick={() => session.acceptMission(id)} aria-label={`Accetta: ${title}`}>
						Accetta
					</button>
				)}
			</span>
		</div>
	)
	const group = (title: string, list: Listed[]) =>
		list.length > 0 && (
			<>
				<h3>{title}</h3>
				{list.map(row)}
			</>
		)
	return (
		<div className="board" ref={box} tabIndex={-1} onClick={e => e.target === e.currentTarget && close()} onKeyDown={e => e.key === 'Escape' && close()}>
			<Panel title={<>Missioni <small>{missions.done} di {missions.all}</small></>} name="Missioni" close={close}>
				<>
					{owed.length > 0 && <h3>Premi da riscuotere</h3>}
					{owed.map(prize => (
						<div className="row" key={prize.id}>
							<Icon name={prize.icon} size={32} />
							<span className="name">
								{prize.title}
								<Prizes reward={prize.reward} />
								{prize.problem && <small className="bad">{prize.problem}</small>}
							</span>
							<Claim prize={prize} session={session} />
						</div>
					))}
					{group('Principale', story)}
					{group('Accettate', chosen)}
					{group('Da accettare', of('free'))}
					{group('Bloccate', of('locked'))}
					{missions.done > 0 && <h3>Compiute</h3>}
					{of('done').map(({ id, title }) => (
						<p className="with-icon achieved" key={id}>
							<Icon name="check" size={18} /> {title}
						</p>
					))}
				</>
			</Panel>
		</div>
	)
}
