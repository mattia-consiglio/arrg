import { openSave, saveText, type FoundSave } from './save'

/** Numero pubblico dell'app su Google: non è un segreto, vale solo per gli indirizzi autorizzati. Vuoto finché non c'è. */
const CLIENT_ID: string = import.meta.env.VITE_GOOGLE_CLIENT_ID ?? ''
/** Solo la cartella nascosta dell'app: il gioco non può vedere gli altri file di Drive. */
const SCOPE = 'https://www.googleapis.com/auth/drive.appdata'
const FILE = 'arrg2-partita.json'
const API = 'https://www.googleapis.com'
const SEEN_KEY = 'arrg2.cloud'

interface TokenReply {
	access_token?: string
	expires_in?: number | string
}
interface GoogleAuth {
	accounts: {
		oauth2: {
			initTokenClient(options: {
				client_id: string
				scope: string
				callback: (reply: TokenReply) => void
				error_callback: () => void
			}): { requestAccessToken(options: { prompt: string }): void }
		}
	}
}

export const cloudReady = CLIENT_ID !== ''

/** `clash`: su Drive c'è una partita scritta da un altro dispositivo, e deve scegliere il giocatore. */
export type SyncResult = { type: 'saved' } | { type: 'clash'; found: FoundSave; mark: string } | { type: 'failed'; why: string }

/** La copia della partita su Google Drive. Senza un server nostro, Google chiede di nuovo il permesso ogni ora. */
export class Cloud {
	private token = ''
	private until = 0
	private loading: Promise<GoogleAuth> | null = null

	get connected() {
		return Date.now() < this.until
	}

	/** Prepara la finestra di Google prima del tocco, altrimenti il browser la bloccherebbe. */
	prepare() {
		return (this.loading ??= new Promise((resolve, reject) => {
			const script = document.createElement('script')
			script.src = 'https://accounts.google.com/gsi/client'
			script.onload = () => resolve((window as unknown as { google: GoogleAuth }).google)
			script.onerror = () => {
				this.loading = null
				reject(new Error('Google non risponde: sei in linea?'))
			}
			document.head.append(script)
		}))
	}

	private async connect() {
		if (this.connected) return
		const google = await this.prepare()
		await new Promise<void>((resolve, reject) => {
			const client = google.accounts.oauth2.initTokenClient({
				client_id: CLIENT_ID,
				scope: SCOPE,
				callback: ({ access_token, expires_in }) => {
					if (!access_token) return reject(new Error("Google non ha dato l'accesso"))
					this.token = access_token
					this.until = Date.now() + (Number(expires_in) - 60) * 1000
					resolve()
				},
				error_callback: () => reject(new Error('Accesso a Google annullato')),
			})
			client.requestAccessToken({ prompt: '' })
		})
	}

	private async call(path: string, init: RequestInit = {}) {
		const reply = await fetch(API + path, { ...init, headers: { ...init.headers, Authorization: `Bearer ${this.token}` } })
		if (reply.status === 401) this.until = 0
		if (!reply.ok) throw new Error(`Google Drive ha risposto ${reply.status}`)
		return reply
	}

	private async remote(): Promise<{ id: string; md5Checksum: string } | undefined> {
		const query = new URLSearchParams({ spaces: 'appDataFolder', q: `name='${FILE}'`, fields: 'files(id,md5Checksum)', orderBy: 'modifiedTime desc' })
		return (await (await this.call(`/drive/v3/files?${query}`)).json()).files[0]
	}

	private async upload(id?: string) {
		const edge = 'arrg2-confine'
		const about = id ? {} : { name: FILE, parents: ['appDataFolder'] }
		const body = [`--${edge}`, 'Content-Type: application/json; charset=UTF-8', '', JSON.stringify(about), `--${edge}`, 'Content-Type: application/json', '', saveText(), `--${edge}--`].join('\r\n')
		const reply = await this.call(`/upload/drive/v3/files${id ? `/${id}` : ''}?uploadType=multipart&fields=id,md5Checksum`, {
			method: id ? 'PATCH' : 'POST',
			headers: { 'Content-Type': `multipart/related; boundary=${edge}` },
			body,
		})
		this.accept((await reply.json()).md5Checksum)
	}

	/** `mark` è l'impronta della partita su Drive che questo dispositivo ha scritto o preso per ultima. */
	accept(mark: string) {
		localStorage.setItem(SEEN_KEY, mark)
	}

	/** Manda la partita su Drive, a meno che nel frattempo non l'abbia scritta un altro dispositivo. */
	async sync(force = false): Promise<SyncResult> {
		try {
			await this.connect()
			const file = await this.remote()
			if (file && !force && file.md5Checksum !== localStorage.getItem(SEEN_KEY)) {
				const found = openSave(await (await this.call(`/drive/v3/files/${file.id}?alt=media`)).text())
				if (typeof found === 'string') return { type: 'failed', why: found }
				return { type: 'clash', found, mark: file.md5Checksum }
			}
			await this.upload(file?.id)
			return { type: 'saved' }
		} catch (error) {
			return { type: 'failed', why: error instanceof TypeError ? 'Google Drive non risponde: sei in linea?' : (error as Error).message }
		}
	}
}
