import { useEffect, useRef, type ReactNode } from 'react'
import { ENDLESS_HOLD, GOOD_IDS, GOODS } from '../sim/data'
import { NO_TRADE, unitsOf, type Trade } from '../sim/progress'
import type { Goods } from '../sim/types'
import { Icon, type IconName } from './Icon'

export const Gold = ({ value }: { value: number | string }) => (
	<span className="coins">
		<Icon name="gold" size={20} /> {value}
	</span>
)

interface TabsProps<T extends string> {
	tabs: Record<T, { label: string; icon: IconName }>
	value: T
	change: (tab: T) => void
}

export const Tabs = <T extends string>({ tabs, value, change }: TabsProps<T>) => (
	<div className="tabs" role="tablist">
		{(Object.keys(tabs) as T[]).map(name => (
			<button key={name} className="with-icon" role="tab" data-tab={name} aria-selected={value === name} onClick={() => change(name)}>
				<Icon name={tabs[name].icon} size={24} /> {tabs[name].label}
			</button>
		))}
	</div>
)

interface IconButtonProps {
	icon: IconName
	label: string
	act: () => void
	disabled?: boolean
	fire?: boolean
	children?: ReactNode
}

export const IconButton = ({ icon, label, act, disabled, fire, children }: IconButtonProps) => (
	<button
		className={fire ? 'with-icon fire' : 'with-icon'}
		aria-label={label}
		title={label}
		disabled={disabled}
		onClick={act}
	>
		<Icon name={icon} />
		{children}
	</button>
)

/** La stiva intera: ogni merce ha il suo colore, più chiaro ciò che si sta comprando. */
export function HoldBar({ cargo, hold: room, trade = NO_TRADE }: { cargo: Goods; hold: number; trade?: Trade }) {
	// Una stiva senza fine si mostra piena a metà: resta leggibile che cosa contiene.
	const hold = room < ENDLESS_HOLD ? room : Math.max(50, GOOD_IDS.reduce((sum, id) => sum + (cargo[id] + Math.max(0, trade[id])) * GOODS[id].size, 0) * 2)
	return (
		<div className="hold-bar" aria-hidden="true">
			{GOOD_IDS.map(id => {
				const { size } = GOODS[id]
				const held = unitsOf(cargo, id)
				const kept = held + Math.min(0, trade[id])
				return (
					<span key={id} className={id}>
						<i style={{ width: `${((kept * size) / hold) * 100}%` }} />
						<i className="new" style={{ width: `${((Math.max(0, trade[id]) * size) / hold) * 100}%` }} />
					</span>
				)
			})}
		</div>
	)
}

interface StepperProps {
	label: string
	/** Con una scritta invece di un segno. */
	wide?: boolean
	disabled: boolean
	/** Riceve quante unità aggiungere: di più se si tiene premuto a lungo. */
	act: (step: number) => void
	children: ReactNode
}

const FIRST_REPEAT = 350
const REPEAT = 80

/** Pulsante − o +: un tocco vale 1, tenendolo premuto accelera. */
export function Stepper({ label, disabled, wide = false, act, children }: StepperProps) {
	const latest = useRef(act)
	const timer = useRef(0)
	useEffect(() => {
		latest.current = act
	})
	const stop = () => window.clearTimeout(timer.current)
	useEffect(() => stop, [])
	useEffect(() => {
		if (disabled) stop()
	}, [disabled])

	const start = () => {
		// Un pulsante disabilitato non riceve clic, ma il tocco del dito sì.
		if (disabled) return
		stop()
		let count = 0
		const again = () => {
			latest.current(count < 12 ? 1 : count < 30 ? 5 : 25)
			timer.current = window.setTimeout(again, count++ ? REPEAT : FIRST_REPEAT)
		}
		again()
	}

	return (
		<button
			className={wide ? '' : 'square'}
			aria-label={label}
			disabled={disabled}
			onPointerDown={e => e.button === 0 && start()}
			onPointerUp={stop}
			onPointerLeave={stop}
			onPointerCancel={stop}
			onContextMenu={e => e.preventDefault()}
			// Da tastiera non c'è un puntatore: arriva solo il clic.
			onClick={e => e.detail === 0 && act(1)}
		>
			{children}
		</button>
	)
}
