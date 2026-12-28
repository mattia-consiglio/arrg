import { useRef, type CSSProperties } from 'react'
import { rewardItems, type Reward } from '../sim/missions'
import { iconUrl, Icon } from './Icon'
import { Panel, type Props } from './Panels'
import type { Goal, Hud, Owed, Session } from './session'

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

/** Quante secondarie si vedono mentre si gioca: le altre stanno nell'elenco. */
const SIDES_SHOWN = 2

/** La missione principale, sempre in vista, e sotto le secondarie più vicine alla fine. Toccandolo la visuale va dove si compie. */
export function MissionCard({ hud, session, open }: { hud: Hud; session: Session; open: () => void }) {
	const { mission, sides, owed } = hud
	if (!mission && !sides.length && !owed.length) return null
	return (
		<section className="mission" aria-label="Missione">
			{mission && (
				<button key={mission.id} className="goal" onClick={() => session.showMission(mission.id)} aria-label={`Missione: ${mission.title}. ${mission.text}. Tocca per vedere dove`}>
					<Icon name={mission.icon} size={30} />
					<span>
						{mission.title}
						<small>{mission.text}</small>
						{mission.progress && (
							<i className="steps" style={{ '--hp': mission.progress[0] / mission.progress[1] } as CSSProperties}>
								<b>
									{mission.progress[0]}/{mission.progress[1]}
								</b>
							</i>
						)}
					</span>
				</button>
			)}
			<button className={owed.length ? 'square chest full' : 'square chest'} onClick={open} aria-label={owed.length ? `Premi da riscuotere: ${owed.length}` : 'Tutte le missioni'}>
				<Icon name="chest" size={30} />
				{owed.length > 0 && <em>{owed.length}</em>}
			</button>
			{sides.slice(0, SIDES_SHOWN).map(({ id, icon, title, progress }) => (
				<button key={id} className="side" onClick={() => session.showMission(id)} aria-label={`Missione secondaria: ${title}, ${progress?.join(' di ')}. Tocca per vedere dove`}>
					<Icon name={icon} size={20} />
					<span>{title}</span>
					<b>{progress?.join('/')}</b>
				</button>
			))}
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

/** I premi che aspettano e la missione in corso. */
export function MissionsPanel({ hud, session, close }: Props) {
	const { mission, sides, owed, missions } = hud
	const row = ({ id, icon, title, text, reward, progress }: Goal) => (
		<div className="row" key={id}>
			<Icon name={icon} size={32} />
			<span className="name">
				{title} {progress && <small className="inline">{progress.join(' di ')}</small>}
				<small>{text}</small>
				<Prizes reward={reward} />
			</span>
			<button
				onClick={() => {
					close()
					session.showMission(id)
				}}
			>
				Dove
			</button>
		</div>
	)
	return (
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
				{owed.length > 0 && <p className="lead">I premi ti aspettano: le merci entrano in stiva solo quando le riscuoti.</p>}
				<h3>Adesso{mission && `: ${mission.chapter.toLowerCase()}`}</h3>
				{mission ? row(mission) : (
					<p className="lead">Hai compiuto tutte le missioni principali. Il mare è tuo.</p>
				)}
				{sides.length > 0 && <h3>Intanto</h3>}
				{sides.map(row)}
			</>
		</Panel>
	)
}
