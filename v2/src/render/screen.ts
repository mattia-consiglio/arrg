/** Un telefono tenuto in verticale: la stessa condizione di `ui/portrait.css`. */
const portrait = matchMedia('(orientation: portrait) and (max-width: 600px)')

export const isUpright = () => portrait.matches

/** Parte dello schermo coperta in basso dalla scelta di una rotta, in verticale. */
export const EDITOR_SHARE = 0.5
