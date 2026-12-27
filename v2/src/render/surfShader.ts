/** Metri tra un'onda e la successiva, e quante ne arrivano al secondo. */
const APART = 7.5
export const PACE = 0.15

/**
 * Le onde che arrivano a riva. È la stessa formula per il mare, la battigia e gli spruzzi, così
 * l'onda che si vede arrivare è quella che sale sulla sabbia e che sbatte sugli scogli.
 * `surfTurn` cresce di uno a ogni onda che tocca la costa in quel punto.
 */
export const SURF = `
float surfTurn(vec2 p, float time) { return time * ${PACE.toFixed(3)} + seaNoise(p * 0.021) * 3.0 + seaNoise(p * 0.09) * 0.4; }
/** Quanto è salita l'acqua sulla riva: arriva di slancio e torna giù piano. */
float surfRun(float turn) { return smoothstep(0.0, 0.2, turn) * (1.0 - smoothstep(0.24, 0.96, turn)); }
/** Non tutte le onde sono grandi uguali, e nemmeno tutto il fronte. */
float surfSize(vec2 p, float wave) { return 0.45 + 0.55 * smoothstep(0.25, 0.65, seaNoise(p * 0.055 + wave * 5.3)); }
/** La schiuma si apre in una rete di bolle, sempre più rada. */
float surfLace(vec2 p, float left) {
	vec2 q = p + vec2(seaNoise(p * 0.8), seaNoise(p * 0.8 + 9.0)) * 1.3;
	float web = min(abs(seaNoise(q * 1.05) - 0.5), abs(seaNoise(q * 2.3 + 4.0) - 0.5) * 1.3);
	return smoothstep(0.02 + left * 0.17, left * 0.17 - 0.03, web) * smoothstep(0.0, 0.15, left);
}`

/** Le onde sul mare vicino alla costa. Usa `shore`, la distanza dalla riva, e `rocky`, quanto è di scoglio. */
export const BREAKERS = `
	float turn = shore / ${APART.toFixed(1)} + surfTurn(vSea, uTime);
	float wave = floor(turn);
	float back = turn - wave;
	float size = surfSize(vSea, wave);
	// L'onda nasce al largo, si alza dove il fondo sale e lì si rompe.
	float swelling = smoothstep(17.0, 6.0, shore) * smoothstep(-0.5, 0.6, shore) * size;
	float breaking = smoothstep(7.5, 3.2, shore + (ripple - 0.5) * 3.5) * smoothstep(0.35, 0.75, size);
	float face = smoothstep(0.80, 1.0, back);
	float crestLine = max(smoothstep(0.90, 0.99, back), 1.0 - smoothstep(0.0, 0.12, back));
	float trough = smoothstep(0.58, 0.80, back) * (1.0 - face);`
