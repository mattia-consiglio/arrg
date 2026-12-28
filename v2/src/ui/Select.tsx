import { useEffect, useLayoutEffect, useRef, useState, type KeyboardEvent } from 'react'
import { createPortal } from 'react-dom'
import { Icon, type IconName } from './Icon'

export interface Option<T> {
	value: T
	label: string
	icon?: IconName
}

interface SelectProps<T> {
	label: string
	value: T
	options: Option<T>[]
	change: (value: T) => void
}

const ROW = 48
const MARGIN = 8

/** Menu a tendina disegnato come il resto del gioco, con dito, mouse e tastiera. */
export function Select<T extends string | number>({ label, value, options, change }: SelectProps<T>) {
	const button = useRef<HTMLButtonElement>(null)
	const [open, setOpen] = useState(false)
	const current = options.find(o => o.value === value) ?? options[0]
	const close = () => {
		setOpen(false)
		button.current?.focus({ preventScroll: true })
	}
	return (
		<>
			<button
				ref={button}
				className="select"
				aria-label={`${label}: ${current.label}`}
				aria-haspopup="listbox"
				aria-expanded={open}
				onClick={() => setOpen(!open)}
			>
				{current.icon && <Icon name={current.icon} />}
				<span>{current.label}</span>
				<i aria-hidden="true" />
			</button>
			{open && (
				<Menu
					anchor={button.current!}
					label={label}
					value={value}
					options={options}
					close={close}
					pick={next => {
						close()
						if (next !== value) change(next)
					}}
				/>
			)}
		</>
	)
}

interface MenuProps<T> {
	anchor: HTMLElement
	label: string
	value: T
	options: Option<T>[]
	pick: (value: T) => void
	close: () => void
}

/** Sta fuori dal pannello, che altrimenti la taglierebbe ai bordi. */
function Menu<T extends string | number>({ anchor, label, value, options, pick, close }: MenuProps<T>) {
	const list = useRef<HTMLUListElement>(null)
	const latest = useRef(close)
	useEffect(() => {
		latest.current = close
	})

	useLayoutEffect(() => {
		const el = list.current!
		const at = anchor.getBoundingClientRect()
		const height = Math.min(options.length * ROW + 12, innerHeight - MARGIN * 2)
		const under = at.bottom + height <= innerHeight - MARGIN
		// Se non c'è posto né sotto né sopra copre il pulsante, ma si vede tutta.
		const top = under ? at.bottom : Math.max(MARGIN, at.top - height)
		const width = Math.max(at.width, el.offsetWidth)
		Object.assign(el.style, {
			maxHeight: `${height}px`,
			minWidth: `${at.width}px`,
			left: `${Math.max(MARGIN, Math.min(at.left, innerWidth - width - MARGIN))}px`,
			top: `${top}px`,
		})
		el.querySelector<HTMLElement>('[aria-selected=true]')?.focus()
	}, [anchor, options.length])

	useEffect(() => {
		const outside = (e: Event) => {
			const at = e.target as Node
			if (!list.current?.contains(at) && !anchor.contains(at)) latest.current()
		}
		const resize = () => latest.current()
		document.addEventListener('pointerdown', outside, true)
		document.addEventListener('scroll', outside, true)
		window.addEventListener('resize', resize)
		return () => {
			document.removeEventListener('pointerdown', outside, true)
			document.removeEventListener('scroll', outside, true)
			window.removeEventListener('resize', resize)
		}
	}, [anchor])

	const keys = (e: KeyboardEvent) => {
		const items = [...list.current!.children] as HTMLElement[]
		const at = items.indexOf(document.activeElement as HTMLElement)
		const last = items.length - 1
		const to = { ArrowDown: Math.min(last, at + 1), ArrowUp: Math.max(0, at - 1), Home: 0, End: last }[e.key]
		if (to !== undefined) items[to].focus()
		else if (e.key === 'Enter' || e.key === ' ') pick(options[at].value)
		else if (e.key === 'Escape' || e.key === 'Tab') close()
		else return
		e.preventDefault()
	}

	return createPortal(
		<ul ref={list} className="menu" role="listbox" aria-label={label} onKeyDown={keys}>
			{options.map(option => (
				<li
					key={option.value}
					role="option"
					tabIndex={-1}
					aria-selected={option.value === value}
					onClick={() => pick(option.value)}
				>
					{option.icon && <Icon name={option.icon} />}
					{option.label}
				</li>
			))}
		</ul>,
		anchor.closest('.hud')!,
	)
}
