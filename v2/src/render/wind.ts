import * as THREE from 'three'

/** Il vento soffia dalla stessa parte per tutto il mondo: fumo, bandiere, chiome e mulini. `x` e `y` sono i versi `x` e `z` del mondo. */
export const WIND = new THREE.Vector2(0.55, 0.32).normalize()
/** Quanto corre il fumo portato dal vento, in unità al secondo. */
export const DRIFT = 0.64
/** L'angolo attorno alla verticale di ciò che guarda sottovento. */
export const DOWNWIND = Math.atan2(WIND.x, WIND.y)

const at = ({ x, y }: THREE.Vector2) => `vec2(${x.toFixed(4)}, ${y.toFixed(4)})`
export const WIND_GLSL = at(WIND)
