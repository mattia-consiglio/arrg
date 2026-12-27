/** Da che parte soffia il vento, lo stesso per tutto il mondo: x e z, lungo 1. */
export const WIND = { x: 0.8643, z: 0.5029 }
/** Lo stesso vento scritto per gli shader. */
export const WIND_GLSL = `vec2(${WIND.x}, ${WIND.z})`
