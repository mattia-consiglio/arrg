export const decimal = (n: number) => n.toLocaleString('it', { maximumFractionDigits: 1 })

/** Minuti e secondi. */
export const clock = (seconds: number) => `${Math.floor(Math.round(seconds) / 60)}:${String(Math.round(seconds) % 60).padStart(2, '0')}`
/** Un elenco a parole: "a, b e c". */
export const listed = (words: string[]) => (words.length < 2 ? words.join('') : `${words.slice(0, -1).join(', ')} e ${words[words.length - 1]}`)

/** Con la prima lettera maiuscola. */
export const upper = (text: string) => text.charAt(0).toUpperCase() + text.slice(1)
