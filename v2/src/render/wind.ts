/** Da che parte soffia il vento, lo stesso per tutto il mondo: x e z, lungo 1. */
export const WIND = { x: 0.8643, z: 0.5029 }
/** Lo stesso vento scritto per gli shader. */
export const WIND_GLSL = `vec2(${WIND.x}, ${WIND.z})`
/** Quanto corre il fumo che porta con sé, in unità al secondo. */
export const DRIFT = 0.64
/** L'angolo attorno alla verticale di ciò che guarda sottovento. */
export const DOWNWIND = Math.atan2(WIND.x, WIND.z)
